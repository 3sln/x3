// @3sln/audiobook/sw: streaming for a service worker. The page's <audio> points at a stable same-origin URL,
// `/stream/<book>/<file>`; the worker answers each (Range) request:
//
//   1. from a download on this device, with Range support, before the network is considered at all;
//   2. else straight from the bucket with a presigned URL it keeps fresh. A URL in its last quarter is still used
//      while a new one is fetched in the background, so renewal is never on a range request's critical path. If the
//      bucket refuses one anyway (clock skew, a revoked key), the request is re-signed and retried once inside the
//      same fetch event: the element sees a slow answer, not an error, and playback does not stall on an expiry.
//
// Dependency-free: a worker gets no import map, so the app bundles this into its worker.
//
//   const s = streamer({sign: id => fetch(`/api/books/${id}/play`).then(r => r.json()), owner: () => currentOwner()});
//   self.addEventListener('fetch', e => { const m = s.match(e.request.url); if (m) e.respondWith(s.handle(e.request, m.id, m.index)); });
//   self.addEventListener('message', e => { if (e.data?.type === 'signed') s.remember(e.data.id, e.data.info); });
import {rangeResponse} from './range.js';
import {renewAt} from './urls.js';
import {MEDIA_CACHE, offlineKey} from './keys.js';

export {rangeResponse} from './range.js';
export {offlineKey, MEDIA_CACHE} from './keys.js';

const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];
const REFUSED = [400, 401, 403];

/**
 * @param {object} o
 * @param {(id) => Promise<{issuedAt, expiresAt, files: [{url}]}>} o.sign
 * @param {() => Promise<string|null>|string|null} [o.owner]   whose downloads to serve (none: downloads are not served)
 * @param {CacheStorage} [o.caches]  @param {typeof fetch} [o.fetch]  @param {() => number} [o.clock]
 * @param {string} [o.prefix]  the stream URL path prefix, default '/stream/'
 */
export function streamer({sign, owner = () => null, caches = globalThis.caches, fetch = globalThis.fetch?.bind(globalThis), clock = Date.now, cacheName = MEDIA_CACHE, prefix = '/stream/'}) {
  const signed = new Map(), inflight = new Map();
  const refresh = id => {
    if (inflight.has(id)) return inflight.get(id);
    const p = Promise.resolve().then(() => sign(id)).then(info => { signed.set(id, info); return info; }).finally(() => inflight.delete(id));
    inflight.set(id, p);
    return p;
  };
  const signedFor = (id, force) => {
    const have = signed.get(id);
    if (!force && have && clock() < renewAt(have)) return have;
    // nearly expired but still valid: use it now, renew behind it
    if (!force && have && clock() < have.expiresAt - 30_000) { refresh(id).catch(() => {}); return have; }
    return refresh(id);
  };
  const local = async (id, index, request) => {
    const who = await owner();
    if (!who || !caches) return null;
    const hit = await (await caches.open(cacheName)).match(offlineKey(id, index, who));
    return hit ? rangeResponse(await hit.blob(), request.headers.get('range'), hit.headers.get('content-type') || undefined) : null;
  };
  const upstream = async (info, index, request) => {
    const file = info.files?.[index];
    if (!file?.url) return new Response('No such file', {status: 404});
    const range = request.headers.get('range');
    return fetch(file.url, {headers: range ? {range} : {}, mode: 'cors', credentials: 'omit'});
  };
  const rewrap = res => {
    const headers = new Headers();
    for (const h of PASS) { const v = res.headers.get(h); if (v) headers.set(h, v); }
    headers.set('cache-control', 'no-store');
    return new Response(res.body, {status: res.status, statusText: res.statusText, headers});
  };
  return {
    /** {id, index} when `url` is a stream URL of this origin's prefix, else null. */
    match(url) {
      const u = new URL(url, globalThis.location?.href);
      if (globalThis.location && u.origin !== globalThis.location.origin) return null;
      if (!u.pathname.startsWith(prefix)) return null;
      const m = /^([^/]+)\/(\d+)$/.exec(u.pathname.slice(prefix.length));
      return m ? {id: decodeURIComponent(m[1]), index: Number(m[2])} : null;
    },
    /** The answer to a stream request; a 503 when nothing can serve it. */
    async handle(request, id, index) {
      try {
        const mine = await local(id, index, request);
        if (mine) return mine;
        let res = await upstream(await signedFor(id), index, request);
        if (REFUSED.includes(res.status)) res = await upstream(await signedFor(id, true), index, request);
        return rewrap(res);
      } catch {
        return new Response('Stream unavailable', {status: 503});
      }
    },
    /** A signature the page already has (from `signedUrls`' onSigned): saves the worker a request. */
    remember: (id, info) => void signed.set(id, info),
    /** Drop every signature (the person changed). */
    forget() { signed.clear(); inflight.clear(); },
  };
}

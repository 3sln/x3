// Presigned URLs, renewed before they expire. A URL that dies under a playing book costs a stall at best, so it is
// renewed in the last quarter of its life (never later than ten minutes before it expires): early enough that a
// throttled background tab, with one timer a minute, still gets there in time.
//
// sign(id) -> Promise<{issuedAt, expiresAt, files: [{url, ...}]}> (ms timestamps): the app's call to its server.

/** When to renew `info`. */
export const renewAt = info => info.expiresAt - Math.max(10 * 60_000, Math.max(0, info.expiresAt - info.issuedAt) * 0.25);

/**
 * @param {(id) => Promise<object>} sign
 * @param {object} [o]  {clock, timers, onSigned(id, info)}: onSigned hears every signature (to tell a service worker)
 */
export function signedUrls(sign, {clock = Date.now, timers = globalThis, onSigned = () => {}} = {}) {
  const cache = new Map(), inflight = new Map(), armed = new Map();
  const fresh = info => !!info && clock() < renewAt(info);
  const get = (id, {force = false} = {}) => {
    const have = cache.get(id);
    if (!force && fresh(have)) return Promise.resolve(have);
    // two callers at once (the player and a download) share one request
    if (inflight.has(id)) return inflight.get(id);
    const p = Promise.resolve()
      .then(() => sign(id))
      .then(info => { cache.set(id, info); onSigned(id, info); return info; })
      .finally(() => inflight.delete(id));
    inflight.set(id, p);
    return p;
  };
  const stop = id => { timers.clearTimeout(armed.get(id)); armed.delete(id); };
  return {
    get, fresh, stop,
    peek: id => cache.get(id) ?? null,
    /** Keep `id`'s URLs fresh while something needs them; `onRenew(info)` hears each renewal. Returns a stop function. */
    keepFresh(id, onRenew = () => {}) {
      stop(id);
      let on = true;
      const arm = () => {
        const info = cache.get(id), ms = info ? Math.max(5_000, renewAt(info) - clock()) : 60_000;
        armed.set(id, timers.setTimeout(async () => {
          if (!on) return;
          try { onRenew(await get(id, {force: true})); } catch { /* offline, most likely: try again soon; the player recovers meanwhile */ }
          if (on) arm();
        }, Math.min(ms, 2 ** 31 - 1)));
      };
      arm();
      return () => { on = false; stop(id); };
    },
  };
}

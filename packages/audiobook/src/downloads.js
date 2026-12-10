// Downloads: a book's files straight into Cache Storage. Cache Storage and not IndexedDB because `cache.put` takes a
// stream, so a 900 MB file goes to disk as it arrives instead of being assembled in memory (on a phone, the
// difference between working and the tab being killed). A service worker serves them back with Range support
// (sw.js), and the player gets them as disk-backed Blobs (`blobFor`).
//
// One book at a time, one file at a time, each file freshly signed (a slow book can outlive a URL). A cancelled or
// failed book resumes at its first unfinished file.
//
// A record: {id, title, status, files: [{index, size, done}], total, received, error, createdAt, completedAt}
// status: queued | downloading | paused (cancelled, or interrupted by a reload) | error | done | evicted
// (the browser cleared the bytes: no persistent storage was granted).
import {cell} from './cell.js';
import {MEDIA_CACHE, offlineKey} from './keys.js';

/** Records kept in memory; an app passes its own (IndexedDB) store with the same three methods. */
export function memoryRecords() {
  const m = new Map();
  return {all: async () => [...m.values()], put: async r => void m.set(r.id, r), delete: async id => void m.delete(id)};
}

/**
 * @param {object} [o]
 * @param {CacheStorage} [o.caches]      default: the global one (feature detected: `supported`)
 * @param {typeof fetch} [o.fetch]
 * @param {object} [o.records]           {all(), put(record), delete(id)}: where records persist (default: memory)
 * @param {(id, book) => Promise<{files: [{url, type?, size?}]}>} [o.sign]   fresh URLs per file (default: the book's own)
 * @param {string} [o.owner]             whose downloads these are (the service worker answers only for them)
 * @param {StorageManager} [o.storage]   asked to persist on the first download (default: navigator.storage, if any)
 */
export function createDownloads({caches = globalThis.caches, fetch = globalThis.fetch?.bind(globalThis), records = memoryRecords(), sign, owner = null, cacheName = MEDIA_CACHE, storage = globalThis.navigator?.storage, clock = Date.now} = {}) {
  const state = cell(new Map());
  const books = new Map(); // id -> the book given to add(), for the default signer
  let queue = [], running = null, abort = null, asked = false;
  const get = id => state.getValue().get(id) ?? null;
  const key = (id, i) => offlineKey(id, i, owner);
  const set = r => { const m = new Map(state.getValue()); if (r.deleted) m.delete(r.id); else m.set(r.id, r); state.setValue(m); };
  const save = async r => { set(r); await records.put(r); };
  const urls = async id => (sign ? sign(id, books.get(id)) : books.get(id));

  const run = async id => {
    let r = get(id);
    if (!r || r.status === 'done') return;
    const ac = new AbortController();
    abort = {id, ac};
    await save(r = {...r, status: 'downloading', error: null});
    try {
      const cache = await caches.open(cacheName);
      for (const f of r.files) {
        if (f.done) continue;
        const info = await urls(id), signed = info?.files?.[f.index];
        if (!signed?.url) throw new Error(`no URL for file ${f.index}`);
        const res = await fetch(signed.url, {signal: ac.signal, mode: 'cors', credentials: 'omit'});
        if (!res.ok) throw new Error(`the download was refused (${res.status})`);
        const base = get(id).received;
        let got = 0, told = 0;
        // count the bytes on their way to disk; report at most every 250 ms
        const counted = res.body.pipeThrough(new TransformStream({
          transform(chunk, ctl) {
            got += chunk.byteLength;
            const now = clock();
            if (now - told > 250) { told = now; set({...get(id), received: base + got}); }
            ctl.enqueue(chunk);
          },
        }));
        await cache.put(key(id, f.index), new Response(counted, {headers: {
          'content-type': res.headers.get('content-type') || signed.type || 'application/octet-stream',
          'content-length': res.headers.get('content-length') || String(signed.size || f.size || ''),
        }}));
        r = get(id);
        await save(r = {...r, received: base + (got || f.size || 0), files: r.files.map(x => (x.index === f.index ? {...x, done: true} : x))});
      }
      await save({...get(id), status: 'done', received: r.total || r.received, completedAt: clock()});
    } catch (err) {
      const cancelled = ac.signal.aborted, now = get(id);
      if (now) await save({...now, status: cancelled ? 'paused' : 'error', error: cancelled ? null : String(err?.message || err)});
    } finally {
      if (abort?.id === id) abort = null;
    }
  };
  const pump = () => {
    if (running) return;
    const next = queue.shift();
    if (next) running = run(next).finally(() => { running = null; pump(); });
  };
  const cancel = (id = null) => {
    if (id) queue = queue.filter(x => x !== id);
    else queue = [];
    if (abort && (!id || abort.id === id)) abort.ac.abort();
  };

  return {
    /** A cell of Map(id -> record). */
    state,
    get,
    isDone: id => get(id)?.status === 'done',
    get supported() { return !!caches && !!fetch; },
    /** Read the stored records: a half-done one comes back paused, a done one whose bytes are gone, evicted. */
    async load() {
      const m = new Map();
      const cache = caches ? await caches.open(cacheName) : null;
      for (const r of await records.all()) {
        if (r.status === 'done' && !(await cache?.match(key(r.id, 0)))) r.status = 'evicted';
        if (r.status === 'downloading' || r.status === 'queued') r.status = 'paused';
        m.set(r.id, r);
      }
      state.setValue(m);
    },
    /** Queue `book` (resuming a paused, failed or evicted one). Resolves once queued, not when done. */
    async add(book) {
      if (!caches || !fetch) throw new Error('This browser cannot keep downloads.');
      books.set(book.id, book);
      const had = get(book.id);
      if (had?.status === 'done') return had;
      const keep = had?.status !== 'evicted';
      const files = book.files.map((f, index) => ({index, size: f.size || 0, done: (keep && had?.files?.[index]?.done) || false}));
      const r = {
        id: book.id, title: book.title ?? '', status: 'queued', files, error: null,
        total: files.reduce((n, f) => n + f.size, 0), received: files.reduce((n, f) => n + (f.done ? f.size : 0), 0),
        createdAt: had?.createdAt ?? clock(), completedAt: null,
      };
      await save(r);
      if (!queue.includes(book.id)) queue.push(book.id);
      // ask once that the browser keep what we store (Chromium decides silently; Firefox asks the person)
      if (!asked && storage?.persist) { asked = true; storage.persisted?.().then(p => p || storage.persist()).catch(() => {}); }
      pump();
      return r;
    },
    cancel,
    /** Forget a book's bytes and record. */
    async remove(id) {
      const active = abort?.id === id;
      cancel(id);
      if (active) await running?.catch(() => {});
      const r = get(id);
      if (caches) {
        const cache = await caches.open(cacheName);
        await Promise.all((r?.files ?? [{index: 0}]).map(f => cache.delete(key(id, f.index))));
      }
      set({id, deleted: true});
      await records.delete(id);
    },
    /** A downloaded file as a (disk-backed) Blob, or null. */
    async blobFor(id, index) {
      if (!caches || !get(id)?.files?.[index]?.done) return null;
      const res = await (await caches.open(cacheName)).match(key(id, index));
      return res ? res.blob() : null;
    },
  };
}

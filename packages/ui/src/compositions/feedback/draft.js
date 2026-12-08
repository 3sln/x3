// The feedback draft store: one draft per app in IndexedDB (attachments are Files, which localStorage cannot hold),
// named by ui's per-app scheme (`x3ui:v1:app:<app>:feedback`). Where IndexedDB is missing or fails (private modes), the
// draft lives in memory for the page and everything still works. Writes are serialised.
//
// A draft is `{type, message, attachments: [{kind, file, name, src?}], updated}`.

export function createDraftStore(win, name) {
  let db = null, mem = null, idb = !!win.indexedDB, queue = Promise.resolve();
  const open = () => (db ??= new Promise((resolve, reject) => {
    try {
      const r = win.indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('draft');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    } catch (e) { reject(e); }
  }));
  const tx = (mode, fn) => open().then(d => new Promise((resolve, reject) => {
    const t = d.transaction('draft', mode), req = fn(t.objectStore('draft'));
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error);
  }));
  // try IndexedDB; on any failure switch to memory for good
  const guard = async (job, fallback) => {
    if (idb) try { return await job(); } catch { idb = false; }
    return fallback();
  };
  const later = fn => (queue = queue.then(fn, fn));
  return {
    /** Whether the draft is being kept in IndexedDB (false: memory only). */
    get persistent() { return idb; },
    load: () => later(() => guard(() => tx('readonly', s => s.get('draft')).then(d => d ?? null), () => mem)),
    save(draft) { mem = draft; return later(() => guard(() => tx('readwrite', s => s.put(draft, 'draft')), () => {})); },
    clear() { mem = null; return later(() => guard(() => tx('readwrite', s => s.delete('draft')), () => {})); },
    /** Finish pending writes and release the connection. */
    close: () => later(async () => { const d = await db?.catch(() => null); d?.close(); db = null; }),
  };
}

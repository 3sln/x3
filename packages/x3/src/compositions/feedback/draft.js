// The feedback draft store: one draft per app, or per account, in IndexedDB (including attachment bytes),
// named by ui's per-app scheme (`x3:v1:app:<app>:feedback`, `…:feedback:account:<id>`). Where IndexedDB is missing or fails (private modes), the
// draft lives in memory for the page and everything still works. Writes are serialised.
//
// A draft is `{type, message, attachments: [{id, kind, file, name, src?}], updated}`; `id` names an attachment across tabs.

export function createDraftStore(win, name) {
  let db = null, mem = null, idb = !!win.indexedDB, queue = Promise.resolve();
  // Store independent bytes because WebKit can lose File-backed records on navigation.
  const fileBytes = new WeakMap();
  async function encode(draft) {
    const attachments = await Promise.all(draft.attachments.map(async ({ file, ...attachment }) => {
      if (!fileBytes.has(file)) fileBytes.set(file, file.arrayBuffer());
      return { ...attachment, bytes: await fileBytes.get(file), fileName: file.name, mime: file.type, modified: file.lastModified };
    }));
    return { ...draft, attachments };
  }
  function decode(draft) {
    if (!draft) return null;
    const attachments = draft.attachments.map(attachment => {
      const { bytes, fileName, mime, modified, ...metadata } = attachment;
      if (!bytes) return attachment;
      const file = new win.File([bytes], fileName, { type: mime, lastModified: modified });
      fileBytes.set(file, Promise.resolve(bytes));
      return { ...metadata, file };
    });
    return { ...draft, attachments };
  }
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
    load: () => later(() => guard(() => tx('readonly', s => s.get('draft')).then(decode), () => mem)),
    save(draft) {
      mem = draft;
      return later(() => guard(async () => {
        const stored = await encode(draft);
        return tx('readwrite', s => s.put(stored, 'draft'));
      }, () => {}));
    },
    /**
     * A send went through: in one transaction, take the entries `ids` out of whatever draft is stored now (another tab may
     * have added files or typed since), clear the message only if it is still `message`, and resolve to the draft that remains.
     */
    reconcile(ids, message, type) {
      const apply = d => {
        if (!d) return null;
        const attachments = (d.attachments ?? []).filter(a => !ids.includes(a.id));
        const same = d.message === message;
        const next = {...d, attachments, message: same ? '' : d.message, type: same ? type : d.type, updated: Date.now()};
        return next.message.trim() || attachments.length ? next : null;
      };
      return later(() => guard(async () => {
        const d = await open();
        return new Promise((resolve, reject) => {
          const t = d.transaction('draft', 'readwrite'), s = t.objectStore('draft'), get = s.get('draft');
          let out = null;
          get.onsuccess = () => { out = apply(get.result); out ? s.put(out, 'draft') : s.delete('draft'); };
          t.oncomplete = () => resolve(mem = decode(out));
          t.onerror = t.onabort = () => reject(t.error);
        });
      }, () => (mem = apply(mem))));
    },
    clear() { mem = null; return later(() => guard(() => tx('readwrite', s => s.delete('draft')), () => {})); },
    /** Finish pending writes and release the connection. */
    close: () => later(async () => { const d = await db?.catch(() => null); d?.close(); db = null; }),
  };
}

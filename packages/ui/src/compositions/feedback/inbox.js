// The share inbox: files a service worker received from the system share sheet, waiting for the page to move them into
// the feedback draft. One IndexedDB database per app (`x3ui:v1:app:<app>:feedback-inbox`). Runs in a window and in a
// service worker: no DOM, no ui. `idb` is the IDBFactory.

export const MARKER = 'x3ui-feedback';
export const inboxName = app => `x3ui:v1:app:${app}:feedback-inbox`;

function run(idb, name, mode, job) {
  return new Promise((resolve, reject) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', {autoIncrement: true});
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result, t = db.transaction('files', mode);
      const req = job(t.objectStore('files'));
      t.oncomplete = () => { db.close(); resolve(req.result); };
      t.onerror = t.onabort = () => { db.close(); reject(t.error); };
    };
  });
}

/** Add files to the inbox, in order. */
export async function putShared(idb, name, files) {
  await run(idb, name, 'readwrite', s => { for (const file of files) s.add({file, at: Date.now()}); return {}; });
}

/** Remove and return every file in the inbox. One transaction reads then clears it, so each file is taken once, by one caller. */
export async function takeShared(idb, name) {
  let all;
  await run(idb, name, 'readwrite', s => { all = s.getAll(); all.onsuccess = () => s.clear(); return all; });
  return all.result.map(r => r.file);
}

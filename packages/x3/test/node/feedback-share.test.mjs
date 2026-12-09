import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleShare, shareTarget, storeShared, inboxName} from '../../src/compositions/feedback/share.js';
import {takeShared} from '../../src/compositions/feedback/inbox.js';

// A just-enough IDBFactory: named databases with autoIncrement stores; transactions run in a microtask and complete
// after their requests, one at a time (like a real readwrite transaction).
function fakeIdb() {
  const dbs = new Map();
  let chain = Promise.resolve();
  return {
    open(name) {
      const req = {};
      queueMicrotask(() => {
        let rows = dbs.get(name);
        const fresh = !rows;
        if (fresh) dbs.set(name, rows = []);
        const db = {
          close() {},
          createObjectStore() { return {}; },
          transaction() {
            const t = {};
            const store = {
              add(v) { rows.push(v); const r = {}; return r; },
              getAll() { const r = {result: null}; queueMicrotask(() => { r.result = [...rows]; r.onsuccess?.(); }); return r; },
              clear() { rows.length = 0; return {}; },
            };
            chain = chain.then(() => new Promise(done => setTimeout(() => { t.oncomplete(); done(); }, 0)));
            t.objectStore = () => store;
            return t;
          },
        };
        req.result = db;
        if (fresh) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

const post = (url, form) => new Request(url, {method: 'POST', body: form});
const event = request => { const e = {request, responded: null, respondWith(p) { e.responded = p; }}; return e; };
const png = name => new File([new Uint8Array([1, 2, 3])], name, {type: 'image/png'});

test('shareTarget is the manifest member for a POST of image files', () => {
  assert.deepEqual(shareTarget(), {action: '/share', method: 'POST', enctype: 'multipart/form-data', params: {files: [{name: 'media', accept: ['image/*']}]}});
  assert.deepEqual(shareTarget({action: '/x', name: 'shot', accept: ['image/png']}).params.files, [{name: 'shot', accept: ['image/png']}]);
});

test('handleShare leaves other requests alone', () => {
  const idb = fakeIdb();
  for (const r of [new Request('https://app.test/share'), post('https://app.test/other', new FormData()), post('https://other.test/share', new FormData())]) {
    const e = event(r);
    assert.equal(handleShare(e, {action: 'https://app.test/share', app: 'a', indexedDB: idb}), false);
    assert.equal(e.responded, null);
  }
});

test('handleShare stores the files for the app and redirects with the marker', async () => {
  const idb = fakeIdb();
  const form = new FormData();
  form.append('media', png('one.png')); form.append('media', png('two.png')); form.append('title', 'ignored');
  const e = event(post('https://app.test/share', form));
  assert.equal(handleShare(e, {action: '/share', app: 'notes', redirect: '/home?x=1', indexedDB: idb}), true);
  const res = await e.responded;
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), 'https://app.test/home?x=1&x3ui-feedback=shared');
  const files = await takeShared(idb, inboxName('notes'));
  assert.deepEqual(files.map(f => f.name), ['one.png', 'two.png']);
  assert.deepEqual(await takeShared(idb, inboxName('notes')), []); // taken once
  assert.equal(inboxName('notes'), 'x3ui:v1:app:notes:feedback-inbox');
});

test('a second taker gets nothing of what the first took', async () => {
  const idb = fakeIdb();
  await storeShared(idb, 'n', [png('a.png'), png('b.png')]);
  const [x, y] = await Promise.all([takeShared(idb, 'n'), takeShared(idb, 'n')]);
  assert.equal(x.length + y.length, 2);
});

test('without IndexedDB, with a failing store, or without files the app opens with no marker', async () => {
  const form = new FormData(); form.append('media', png('a.png'));
  const none = event(post('https://app.test/share', form));
  assert.equal(handleShare(none, {indexedDB: null, redirect: '/'}), true);
  assert.equal((await none.responded).headers.get('location'), 'https://app.test/');

  const broken = event(post('https://app.test/share', form));
  handleShare(broken, {indexedDB: {open() { throw new Error('no'); }}, redirect: '/'});
  assert.equal((await broken.responded).headers.get('location'), 'https://app.test/');

  const empty = event(post('https://app.test/share', new FormData()));
  handleShare(empty, {indexedDB: fakeIdb(), redirect: '/'});
  assert.equal((await empty.responded).headers.get('location'), 'https://app.test/');
});

test('the worker scope is the default redirect, and a relative action resolves against the request', async () => {
  globalThis.registration = {scope: 'https://app.test/sub/'};
  try {
    const e = event(post('https://app.test/sub/share', new FormData()));
    assert.equal(handleShare(e, {action: 'share', indexedDB: null}), true);
    assert.equal((await e.responded).headers.get('location'), 'https://app.test/sub/');
  } finally { delete globalThis.registration; }
});

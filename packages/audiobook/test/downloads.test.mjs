import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDownloads, memoryRecords, offlineKey, MEDIA_CACHE} from '../src/index.js';
import {fakeCaches, fakeFetch, flush, bytes} from './fakes.mjs';

const book = () => ({id: 'b/1', title: 'Book', files: [{url: 'f0', size: 4}, {url: 'f1', size: 6}]});
const settled = async d => { for (let i = 0; i < 50 && ['queued', 'downloading'].includes(d.get('b/1')?.status); i++) await flush(); };

test('a book downloads file by file into Cache Storage, under its owner', async () => {
  const caches = fakeCaches(), fetch = fakeFetch({f0: bytes(4, 7), f1: bytes(6, 9)}), records = memoryRecords();
  const d = createDownloads({caches, fetch, records, owner: 'ann', storage: null});
  const seen = [];
  d.state.onDirty(() => seen.push(d.get('b/1')?.status));
  await d.add(book());
  await settled(d);
  const r = d.get('b/1');
  assert.equal(r.status, 'done');
  assert.equal(r.received, 10);
  assert.ok(seen.includes('downloading'));
  assert.ok(d.isDone('b/1'));
  const store = caches.stores.get(MEDIA_CACHE).m;
  assert.deepEqual([...store.keys()], [offlineKey('b/1', 0, 'ann'), offlineKey('b/1', 1, 'ann')]);
  assert.equal(offlineKey('b/1', 1, 'ann'), '/offline/ann/b%2F1/1');
  assert.deepEqual([...new Uint8Array(await (await d.blobFor('b/1', 1)).arrayBuffer())], [9, 9, 9, 9, 9, 9]);
  assert.equal((await records.all())[0].status, 'done', 'the record persists');
});

test('a failed book resumes at its first unfinished file, with a fresh signature per file', async () => {
  const caches = fakeCaches(), table = {f0: bytes(4), f1: 500};
  const fetch = fakeFetch(table);
  let signs = 0;
  const sign = async (id, b) => { signs++; return {files: b.files}; };
  const d = createDownloads({caches, fetch, sign, storage: null});
  await d.add(book());
  await settled(d);
  assert.equal(d.get('b/1').status, 'error');
  assert.match(d.get('b/1').error, /500/);
  assert.deepEqual(d.get('b/1').files.map(f => f.done), [true, false]);
  table.f1 = bytes(6);
  await d.add(book());
  await settled(d);
  assert.equal(d.get('b/1').status, 'done');
  assert.deepEqual(fetch.calls.map(c => c.url), ['f0', 'f1', 'f1'], 'f0 is not fetched again');
  assert.equal(signs, 3);
});

test('cancel pauses the running book; remove forgets bytes and record', async () => {
  const caches = fakeCaches(), records = memoryRecords();
  let abortSeen = false;
  const fetch = fakeFetch({f0: init => new Promise((_, reject) => init.signal.addEventListener('abort', () => { abortSeen = true; reject(new DOMException('aborted', 'AbortError')); }))});
  const d = createDownloads({caches, fetch, records, storage: null});
  await d.add(book());
  await flush();
  assert.equal(d.get('b/1').status, 'downloading');
  d.cancel('b/1');
  await settled(d);
  assert.ok(abortSeen);
  assert.equal(d.get('b/1').status, 'paused');
  assert.equal(d.get('b/1').error, null);
  await d.remove('b/1');
  assert.equal(d.get('b/1'), null);
  assert.deepEqual(await records.all(), []);
  assert.equal(await d.blobFor('b/1', 0), null);
});

test('load: a half-done book comes back paused, a done one whose bytes are gone evicted', async () => {
  const caches = fakeCaches(), records = memoryRecords();
  await records.put({id: 'a', status: 'downloading', files: [{index: 0, done: false}]});
  await records.put({id: 'b', status: 'done', files: [{index: 0, done: true}]});
  await records.put({id: 'c', status: 'done', files: [{index: 0, done: true}]});
  await (await caches.open(MEDIA_CACHE)).put(offlineKey('c', 0), new Response('x'));
  const d = createDownloads({caches, fetch: fakeFetch({}), records, storage: null});
  await d.load();
  assert.deepEqual(['a', 'b', 'c'].map(id => d.get(id).status), ['paused', 'evicted', 'done']);
});

test('an evicted book downloads again from the start', async () => {
  const caches = fakeCaches(), records = memoryRecords();
  await records.put({id: 'b/1', status: 'done', files: [{index: 0, size: 4, done: true}, {index: 1, size: 6, done: true}]});
  const fetch = fakeFetch({f0: bytes(4), f1: bytes(6)});
  const d = createDownloads({caches, fetch, records, storage: null});
  await d.load();
  await d.add(book());
  await settled(d);
  assert.deepEqual(fetch.calls.map(c => c.url), ['f0', 'f1']);
});

test('persistent storage is asked for once, on the first download; no Cache Storage means unsupported', async () => {
  let asked = 0;
  const storage = {persisted: async () => false, persist: async () => { asked++; return true; }};
  const d = createDownloads({caches: fakeCaches(), fetch: fakeFetch({f0: bytes(4), f1: bytes(6)}), storage});
  await d.add(book());
  await d.add({...book(), id: 'two'});
  await flush();
  assert.equal(asked, 1);
  const none = createDownloads({caches: null, fetch: fakeFetch({})});
  assert.equal(none.supported, false);
  await assert.rejects(none.add(book()));
});

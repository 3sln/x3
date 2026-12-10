import {test} from 'node:test';
import assert from 'node:assert/strict';
import {streamer, offlineKey, MEDIA_CACHE} from '../src/sw.js';
import {fakeCaches, fakeFetch, fakeTimers, flush, bytes} from './fakes.mjs';

const H = 3_600_000;
const req = range => new Request('https://app.test/stream/b1/0', {headers: range ? {range} : {}});

test('match: stream URLs under the prefix', () => {
  const s = streamer({sign: async () => ({})});
  assert.deepEqual(s.match('https://app.test/stream/a%2Fb/3'), {id: 'a/b', index: 3});
  assert.equal(s.match('https://app.test/streams/a/3'), null);
  assert.equal(s.match('https://app.test/stream/a/x'), null);
});

test('a download on this device answers first, with Range support', async () => {
  const caches = fakeCaches(), fetch = fakeFetch({});
  await (await caches.open(MEDIA_CACHE)).put(offlineKey('b1', 0, 'ann'), new Response(new Uint8Array([0, 1, 2, 3, 4, 5]), {headers: {'content-type': 'audio/mp4'}}));
  const s = streamer({caches, fetch, owner: async () => 'ann', sign: async () => { throw new Error('not needed'); }});
  const res = await s.handle(req('bytes=2-3'), 'b1', 0);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-type'), 'audio/mp4');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [2, 3]);
  assert.equal(fetch.calls.length, 0);
  // someone else's device: not served from the cache
  const other = streamer({caches, fetch: fakeFetch({}), owner: () => 'bob', sign: async () => ({issuedAt: 0, expiresAt: 0, files: []})});
  assert.equal((await other.handle(req(), 'b1', 0)).status, 404);
});

test('otherwise the bucket, with the Range forwarded and only safe headers passed on', async () => {
  const t = fakeTimers(0);
  const fetch = fakeFetch({'https://bucket/b1-0?sig=1': init => new Response(bytes(2), {status: 206, headers: {'content-range': 'bytes 0-1/9', 'x-amz-id': 'secret', 'content-type': 'audio/mpeg'}})});
  const s = streamer({fetch, clock: t.clock, sign: async () => ({issuedAt: 0, expiresAt: 6 * H, files: [{url: 'https://bucket/b1-0?sig=1'}]})});
  const res = await s.handle(req('bytes=0-1'), 'b1', 0);
  assert.equal(res.status, 206);
  assert.equal(fetch.calls[0].init.headers.range, 'bytes=0-1');
  assert.equal(res.headers.get('content-range'), 'bytes 0-1/9');
  assert.equal(res.headers.get('x-amz-id'), null);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('a refused URL is re-signed and retried once, inside the same request', async () => {
  let n = 0;
  const fetch = fakeFetch({'u?1': 403, 'u?2': bytes(3)});
  const s = streamer({fetch, sign: async () => ({issuedAt: Date.now(), expiresAt: Date.now() + 6 * H, files: [{url: `u?${++n}`}]})});
  const res = await s.handle(req(), 'b1', 0);
  assert.equal(res.status, 200);
  assert.deepEqual(fetch.calls.map(c => c.url), ['u?1', 'u?2']);
});

test('a URL in its last quarter is used now and renewed behind it; a known one saves a request', async () => {
  const t = fakeTimers(0);
  let n = 0;
  const fetch = fakeFetch({'u?0': bytes(1), 'u?1': bytes(1)});
  const s = streamer({fetch, clock: t.clock, sign: async () => ({issuedAt: t.clock(), expiresAt: t.clock() + 4 * H, files: [{url: `u?${++n}`}]})});
  s.remember('b1', {issuedAt: 0, expiresAt: 4 * H, files: [{url: 'u?0'}]});
  await s.handle(req(), 'b1', 0);
  assert.equal(n, 0, 'the remembered signature');
  await t.advance(3.5 * H);
  await s.handle(req(), 'b1', 0);
  assert.deepEqual(fetch.calls.map(c => c.url), ['u?0', 'u?0'], 'still the old URL');
  await flush();
  assert.equal(n, 1, 'renewed in the background');
  await s.handle(req(), 'b1', 0);
  assert.equal(fetch.calls.at(-1).url, 'u?1');
});

test('nothing can serve it: a 503', async () => {
  const s = streamer({fetch: fakeFetch({}), sign: async () => { throw new Error('offline'); }});
  assert.equal((await s.handle(req(), 'b1', 0)).status, 503);
});

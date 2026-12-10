import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signedUrls, renewAt} from '../src/index.js';
import {fakeTimers} from './fakes.mjs';

const H = 3_600_000;

test('renew in the last quarter of a URL\'s life, never later than 10 minutes before it expires', () => {
  assert.equal(renewAt({issuedAt: 0, expiresAt: 6 * H}), 4.5 * H);
  assert.equal(renewAt({issuedAt: 0, expiresAt: 20 * 60_000}), 10 * 60_000);
});

test('get reuses a fresh signature, shares one request between callers, and force re-signs', async () => {
  const t = fakeTimers(0);
  let n = 0;
  const heard = [];
  const urls = signedUrls(async id => ({id, n: ++n, issuedAt: t.clock(), expiresAt: t.clock() + 6 * H}), {clock: t.clock, timers: t, onSigned: (id, i) => heard.push(i.n)});
  const [a, b] = await Promise.all([urls.get('x'), urls.get('x')]);
  assert.equal(a, b);
  assert.equal(n, 1);
  assert.equal(await urls.get('x'), a);
  await t.advance(4.5 * H);
  assert.equal((await urls.get('x')).n, 2, 'due for renewal');
  assert.equal((await urls.get('x', {force: true})).n, 3);
  assert.deepEqual(heard, [1, 2, 3]);
  assert.equal(urls.peek('x').n, 3);
});

test('keepFresh renews before expiry, re-arms, survives a failed renewal, and stops', async () => {
  const t = fakeTimers(0);
  let n = 0, fail = false;
  const urls = signedUrls(async () => { if (fail) throw new Error('offline'); return {n: ++n, issuedAt: t.clock(), expiresAt: t.clock() + 4 * H}; }, {clock: t.clock, timers: t});
  await urls.get('x');
  const got = [];
  const stop = urls.keepFresh('x', i => got.push(i.n));
  await t.advance(3 * H);
  assert.deepEqual(got, [2]);
  fail = true;
  await t.advance(3 * H);
  assert.deepEqual(got, [2], 'offline: nothing, but it keeps trying');
  fail = false;
  await t.advance(10_000);
  assert.deepEqual(got, [2, 3]);
  stop();
  await t.advance(10 * H);
  assert.deepEqual(got, [2, 3]);
  assert.equal(t.pending(), 0);
});

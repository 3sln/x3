import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rangeResponse} from '../src/index.js';

const blob = new Blob([new Uint8Array(100).map((_, i) => i)], {type: 'audio/mpeg'});
const body = async r => [...new Uint8Array(await r.arrayBuffer())];

test('no range: the whole file, with accept-ranges', async () => {
  const r = rangeResponse(blob, null);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-length'), '100');
  assert.equal(r.headers.get('accept-ranges'), 'bytes');
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
});

test('bytes=a-b, bytes=a- and a suffix', async () => {
  let r = rangeResponse(blob, 'bytes=10-19');
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 10-19/100');
  assert.deepEqual(await body(r), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  r = rangeResponse(blob, 'bytes=95-');
  assert.equal(r.headers.get('content-range'), 'bytes 95-99/100');
  assert.equal(r.headers.get('content-length'), '5');
  r = rangeResponse(blob, 'bytes=-3');
  assert.deepEqual(await body(r), [97, 98, 99]);
  r = rangeResponse(blob, 'bytes=90-500');
  assert.equal(r.headers.get('content-range'), 'bytes 90-99/100', 'an end past the file is clamped');
});

test('an unsatisfiable range is a 416; several ranges get the whole file', () => {
  const r = rangeResponse(blob, 'bytes=100-');
  assert.equal(r.status, 416);
  assert.equal(r.headers.get('content-range'), 'bytes */100');
  assert.equal(rangeResponse(blob, 'bytes=0-1,5-6').status, 200);
});

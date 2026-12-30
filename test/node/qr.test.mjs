// The QR encoder. The digests are of codes that were compared square by square with another encoder (qrcode-generator), for 106 lengths
// over the versions 1 to 40, each with its mask.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {encode} from '../../src/compositions/qr/encode.js';

const KNOWN = [ // text (a number: that many x), mask, size, digest
  ["A", 0, 21, 'f1a072eaca3472e0'],
  ["https://app.example/#join=abababababababababababababababababababababababab", 3, 37, '6d8a2298baa79bab'],
  ["é日本 & more", 6, 25, '20ada346aa5e0aba'],
  [200, 5, 57, '1aa748ff4f605e52'],
  [1200, 1, 133, '2a4cece208c31a24'],
  [2331, 7, 177, 'cc7754a06acec027'],
];
const digest = m => createHash('sha256').update(m.map(r => r.map(Number).join('')).join()).digest('hex').slice(0, 16);

test('known codes, from the smallest to the largest', () => {
  for (const [t, mask, size, want] of KNOWN) {
    const m = encode(typeof t === 'number' ? 'x'.repeat(t) : t, mask);
    assert.deepEqual([m.length, digest(m)], [size, want]);
  }
});
test('it picks one of the eight masks, and refuses what no code can hold', () => {
  const all = Array.from({length: 8}, (_, k) => digest(encode('hello', k)));
  assert.equal(new Set(all).size, 8);
  assert.ok(all.includes(digest(encode('hello'))));
  assert.throws(() => encode('x'.repeat(2332)), RangeError);
});

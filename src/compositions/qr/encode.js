// A QR code's squares, DOM-free: `encode(text)` -> rows of booleans, true for dark. Bytes (UTF-8), error correction level M, the smallest
// version that holds the text, the mask with the least penalty (ISO/IEC 18004). No quiet edge: whoever draws it adds that.

// level M, by version: error correction codewords in a block, and blocks
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

/** Modules for data and error correction in version `v`. */
function raw(v) {
  let n = (16 * v + 128) * v + 64;
  if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; }
  return n;
}
const room = v => Math.floor(raw(v) / 8) - ECC[v - 1] * BLOCKS[v - 1];

const times = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisor(n) {
  const r = Array(n - 1).fill(0).concat(1);
  for (let i = 0, root = 1; i < n; i++, root = times(root, 2)) for (let j = 0; j < n; j++) r[j] = times(r[j], root) ^ (r[j + 1] ?? 0);
  return r;
}
function remainder(data, by) {
  const r = by.map(() => 0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); by.forEach((c, i) => { r[i] ^= times(c, f); }); }
  return r;
}

const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => (x * y) % 2 + (x * y) % 3, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2];

/** `text` as a square of booleans. `mask` (0 to 7) is for tests. Throws a RangeError for more than 2331 bytes. */
export function encode(text, mask = -1) {
  const bytes = new TextEncoder().encode(text);
  let v = 1;
  const bits = () => 4 + (v < 10 ? 8 : 16) + 8 * bytes.length;
  while (v <= 40 && bits() > room(v) * 8) v++;
  if (v > 40) throw new RangeError('QR code: too much text');
  // the data: mode, length, bytes, an end and padding
  const cap = room(v), code = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) code.push((x >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - code.length));
  put(0, (8 - code.length % 8) % 8);
  for (let p = 0xec; code.length < cap * 8; p ^= 0xec ^ 0x11) put(p, 8);
  const data = Array.from({length: cap}, (_, i) => code.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0));
  // in blocks, each with its correction, interleaved
  const n = BLOCKS[v - 1], ec = ECC[v - 1], all = Math.floor(raw(v) / 8), short = n - all % n, len = Math.floor(all / n) - ec, by = divisor(ec), blocks = [];
  for (let i = 0, k = 0; i < n; i++) { const d = data.slice(k, k += len + (i < short ? 0 : 1)); blocks.push([d, remainder(d, by)]); }
  const out = [];
  for (let i = 0; i <= len; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < ec; i++) for (const [, e] of blocks) out.push(e[i]);

  // the fixed parts
  const size = v * 4 + 17, m = Array.from({length: size}, () => Array(size).fill(false)), fixed = m.map(r => r.map(() => false));
  const set = (x, y, on) => { m[y][x] = !!on; fixed[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
    if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
  }
  const marks = [];
  if (v > 1) {
    const k = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (k * 2 - 2)) * 2;
    for (let i = 0, at = size - 7; i < k - 1; i++, at -= step) marks.unshift(at);
    marks.unshift(6);
  }
  marks.forEach((x, i) => marks.forEach((y, j) => {
    const e = marks.length - 1;
    if ((!i && !j) || (!i && j === e) || (i === e && !j)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = k => { // level M is 0
    let r = k;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((k << 10) | r) ^ 0x5412, bit = i => (f >>> i) & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);
  };
  format(0);
  if (v > 6) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const f = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, b = Math.floor(i / 3); set(a, b, (f >>> i) & 1); set(b, a, (f >>> i) & 1); }
  }
  // the data, up and down in columns of two from the right
  let i = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - k : k;
      if (!fixed[y][x] && i < out.length * 8) { m[y][x] = !!((out[i >>> 3] >>> (7 - (i & 7))) & 1); i++; }
    }
  }
  const flip = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && !MASKS[k](x, y)) m[y][x] = !m[y][x]; };
  if (mask < 0) {
    let least = Infinity;
    for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(m); if (p < least) { least = p; mask = k; } flip(k); }
  }
  flip(mask); format(mask);
  return m;
}

/** How hard the pattern is to read: long runs, blocks, look-alikes of the corner marks, and too much of one colour. */
function penalty(m) {
  const size = m.length, cols = m.map((_, x) => m.map(r => r[x]));
  let p = 0, dark = 0;
  for (const line of [...m, ...cols]) {
    let run = 1;
    for (let i = 1; i <= size; i++) { if (i < size && line[i] === line[i - 1]) { run++; continue; } if (run > 4) p += run - 2; run = 1; }
    const s = line.map(Number).join('');
    for (const like of ['00001011101', '10111010000']) for (let i = s.indexOf(like); i >= 0; i = s.indexOf(like, i + 1)) p += 40;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    dark += m[y][x];
    if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3;
  }
  return p + Math.floor(Math.abs(dark / size / size * 20 - 10)) * 10;
}

/* Colour math: OKLCH <-> sRGB, gamut mapping, WCAG 2 contrast. Pure and DOM-free. */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return {l: L, c: Math.hypot(A, B), h};
}
function oklchToLin({l, c, h}) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}
/** `top` at `alpha` composited over `base`, in gamma sRGB as a browser does (the colour of a hover tint on a surface). */
export function over(top, alpha, base) {
  const rgb = c => oklchToLin(gamut(parseColor(c))).map(v => clamp(toGam(clamp(v, 0, 1)), 0, 1));
  const t = rgb(top), b = rgb(base);
  return rgbToOklch(t.map((v, i) => v * alpha + b[i] * (1 - alpha)));
}
const inGamut = lin => lin.every(v => v >= -1e-4 && v <= 1 + 1e-4);
/** Map into sRGB by reducing chroma only (hue and lightness are the design intent). */
export function gamut(col) {
  const l = clamp(col.l, 0, 1);
  if (inGamut(oklchToLin({...col, l}))) return {...col, l};
  let lo = 0, hi = col.c;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLin({l, c: mid, h: col.h}))) lo = mid; else hi = mid;
  }
  return {l, c: lo, h: col.h};
}
export function parseColor(input) {
  if (input && typeof input === 'object') return input;
  const s = String(input).trim();
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let hex = m[1];
    if (hex.length === 3) hex = [...hex].map(x => x + x).join('');
    const n = parseInt(hex, 16);
    return rgbToOklch([(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255));
  }
  m = s.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/i);
  if (m) return {l: m[2] ? m[1] / 100 : +m[1], c: +m[3], h: +m[4]};
  throw new Error(`x3: unsupported colour "${input}" (use #hex or oklch())`);
}
export function luminance(col) {
  const [r, g, b] = oklchToLin(gamut(col)).map(v => clamp(v, 0, 1));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG 2.x contrast ratio. (APCA is reported as advisory later; see Q4.) */
export function contrast(a, b) {
  const ya = luminance(parseColor(a)), yb = luminance(parseColor(b));
  return (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);
}
export function toHex(col) {
  return '#' + oklchToLin(gamut(parseColor(col))).map(v => Math.round(clamp(toGam(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
export function fmt(col, alpha) {
  const g = gamut(col);
  const a = alpha == null ? '' : ` / ${+alpha.toFixed(3)}`;
  return `oklch(${(g.l * 100).toFixed(1)}% ${g.c.toFixed(3)} ${g.h.toFixed(1)}${a})`;
}
/** What actually ships: the colour as re-parsed from its emitted (rounded) string. */
export const emitted = col => gamut(parseColor(fmt(col)));
/**
 * Find the lightness closest to `ground` (moving in `dir`) that meets `target`
 * against EVERY ground in `grounds`, measured on the emitted string (so rounding
 * can never drop a value below its floor). Returns {col, ok}.
 */
export const solve = (grounds, {c, h}, target, dir, from) => solveAll([{grounds, c, h}], target, dir, from);
/**
 * solve() over variants [{grounds, c, h}]: one lightness that meets `target` for every
 * variant (the token at that variant's chroma and hue, against that variant's grounds).
 * A ground seed solves over sampled grounds this way, so its lightnesses hold for any hue.
 */
export function solveAll(variants, target, dir, from) {
  const ys = variants.map(v => v.grounds.map(g => luminance(parseColor(g))));
  const ok = L => variants.every(({c, h}, i) => {
    const y = luminance(emitted({l: L, c, h}));
    return ys[i].every(g => (Math.max(y, g) + 0.05) / (Math.min(y, g) + 0.05) >= target);
  });
  const ls = variants.flatMap(v => v.grounds.map(g => parseColor(g).l));
  const start = from ?? (dir < 0 ? Math.max(0, ...ls) : Math.min(1, ...ls));
  const {c, h} = variants[0];
  let near = start, far = dir < 0 ? 0 : 1;
  if (!ok(far)) return {col: {l: far, c, h}, ok: false};
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2;
    if (ok(mid)) far = mid; else near = mid;
  }
  let L = far;
  for (let i = 0; i < 40 && !ok(L); i++) L = clamp(L + dir * 0.001, 0, 1); // rounding guard
  return {col: {l: L, c, h}, ok: ok(L)};
}
export const minContrast = (col, grounds) => Math.min(...grounds.map(g => contrast(emitted(col), emitted(g))));

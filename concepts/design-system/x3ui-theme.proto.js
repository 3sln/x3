/*
 * x3ui theme — CONCEPT PROTOTYPE of `@3sln/ui/theme`: the pure theme generator.
 *
 * Seeds (+ overrides) -> palette, semantic tokens, contrast report, CSS text.
 * ZERO DOM dependencies and no top-level browser APIs: it runs in a page, a Worker
 * (storia), Node/Bun build scripts and tests. The runtime (`@3sln/ui`, x3ui.proto.js)
 * never imports it — the default token sheet ships precomputed.
 *
 * Built two ways from one source: x3ui-theme.proto.mjs (ESM: `import {themeCss} ...`)
 * and x3ui-theme.proto.js (classic script for file:// pages: globalThis.X3Theme).
 */
(() => {
'use strict';
/* ===================================================================== *
 * 1. Colour math (OKLCH <-> sRGB, WCAG 2 contrast)                       *
 * ===================================================================== */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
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
const inGamut = lin => lin.every(v => v >= -1e-4 && v <= 1 + 1e-4);
/** Map into sRGB by reducing chroma only (hue and lightness are the design intent). */
function gamut(col) {
  const l = clamp(col.l, 0, 1);
  if (inGamut(oklchToLin({...col, l}))) return {...col, l};
  let lo = 0, hi = col.c;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLin({l, c: mid, h: col.h}))) lo = mid; else hi = mid;
  }
  return {l, c: lo, h: col.h};
}
function parseColor(input) {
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
  throw new Error(`x3ui: unsupported colour "${input}" (use #hex or oklch())`);
}
function luminance(col) {
  const [r, g, b] = oklchToLin(gamut(col)).map(v => clamp(v, 0, 1));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG 2.x contrast ratio. (APCA is reported as advisory later; see Q4.) */
function contrast(a, b) {
  const ya = luminance(parseColor(a)), yb = luminance(parseColor(b));
  return (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);
}
function toHex(col) {
  return '#' + oklchToLin(gamut(parseColor(col))).map(v => Math.round(clamp(toGam(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
function fmt(col, alpha) {
  const g = gamut(col);
  const a = alpha == null ? '' : ` / ${+alpha.toFixed(3)}`;
  return `oklch(${(g.l * 100).toFixed(1)}% ${g.c.toFixed(3)} ${g.h.toFixed(1)}${a})`;
}
/** What actually ships: the colour as re-parsed from its emitted (rounded) string. */
const emitted = col => gamut(parseColor(fmt(col)));
/**
 * Find the lightness closest to `ground` (moving in `dir`) that meets `target`
 * against EVERY ground in `grounds`, measured on the emitted string (so rounding
 * can never drop a value below its floor). Returns {col, ok}.
 */
function solve(grounds, {c, h}, target, dir, from) {
  const ok = L => grounds.every(g => contrast(emitted({l: L, c, h}), g) >= target);
  const start = from ?? grounds.reduce((a, g) => (dir < 0 ? Math.max(a, g.l) : Math.min(a, g.l)), dir < 0 ? 0 : 1);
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
const minContrast = (col, grounds) => Math.min(...grounds.map(g => contrast(emitted(col), emitted(g))));


/* ===================================================================== *
 * 2. Derivation: seeds -> tokens; overrides; validation                   *
 * ===================================================================== */
const STATUS = {danger: [27, 0.18], warning: [70, 0.15], success: [152, 0.14], info: [245, 0.13]};
const DEFAULT_SEEDS = {
  light: {bg: 'oklch(98.6% 0.004 75)', accent: 'oklch(57% 0.15 42)'},
  dark: {bg: 'oklch(18.5% 0.006 75)', accent: 'oklch(72% 0.13 48)'},
};
const FLOORS = {
  normal: {fg: 7, fgTarget: 13, muted: 4.5, subtle: 3, line: 1.3, lineStrong: 3, accentText: 4.5, focus: 3, graphic: 3, ink: 4.5, status: 4.5, inverse: 7},
  more: {fg: 12, fgTarget: 16, muted: 7, subtle: 4.5, line: 1.6, lineStrong: 4.5, accentText: 7, focus: 4.5, graphic: 4.5, ink: 7, status: 7, inverse: 12},
};
const MARGIN = 0.03;
const SURF = ['--x3-bg', '--x3-surface-1', '--x3-surface-2', '--x3-surface-3', '--x3-surface-float'];
/** Every guarantee, as data: [name, token, ground tokens, floor key, use]. Overrides are checked by the same table. */
const CHECKS = [
  ['fg', '--x3-fg', SURF, 'fg', 'body text'],
  ['fg-muted', '--x3-fg-muted', SURF, 'muted', 'secondary text, meta, times'],
  ['fg-subtle (tertiary)', '--x3-fg-subtle', SURF, 'subtle', 'tertiary text: counts, times, numbering, dividers, placeholders'],
  ['line-strong', '--x3-line-strong', SURF, 'lineStrong', 'field boundaries'],
  ['fg-inverse', '--x3-fg-inverse', ['--x3-surface-inverse'], 'inverse', 'tooltip, toast'],
  ['accent-ink', '--x3-accent-ink', ['--x3-accent'], 'ink', 'primary button label'],
  ['accent-text', '--x3-accent-text', SURF, 'accentText', 'links, accent text'],
  ['accent-graphic', '--x3-accent-graphic', SURF, 'graphic', 'scrubbers, progress, rings, accent-color'],
  ['focus', '--x3-focus', SURF, 'focus', 'focus ring'],
  ['accent-soft-ink', '--x3-accent-soft-ink', ['--x3-accent-soft'], 'accentText', 'selected chips, rows'],
  ...Object.keys(STATUS).map(n => [`${n}-text`, `--x3-${n}-text`, [...SURF, `--x3-${n}-soft`], 'status', '']),
  ['danger-ink', '--x3-danger-ink', ['--x3-danger'], 'ink', 'destructive button label'],
];

/** Accepts the full form {seeds, overrides, contrast, fixOverrides} or bare seeds {bg, accent} (+ {contrast} as 2nd arg). */
function normalize(input, opts = {}) {
  if (input && input.seeds) return {overrides: {}, contrast: 'normal', fixOverrides: false, ...opts, ...input};
  return {seeds: input, overrides: {}, contrast: 'normal', fixOverrides: false, ...opts};
}
const pick = (o, scheme) => (o && (o.light || o.dark) ? o[scheme] || {} : o || {});

/**
 * deriveTheme({seeds: {bg, accent}, overrides?, contrast?, fixOverrides?}) -> {scheme, tokens, ramps, report}
 *   seeds:     {bg, accent} — one fixed scheme. ({light, dark} pairs: use themeCss, or call per scheme.)
 *   overrides: {'--x3-accent-text': '#…', …, ramps: {accent: ['#…', …]}} — re-validated, never trusted.
 *   contrast:  'normal' | 'more' (prefers-contrast level)
 *   fixOverrides: true => a failing override is replaced by the solver's nearest passing value.
 */
function deriveTheme(input, opts) {
  const {seeds, overrides, contrast: level, fixOverrides} = normalize(input, opts);
  if (seeds.light || seeds.dark) {
    const scheme = s => deriveTheme({seeds: seeds[s] || DEFAULT_SEEDS[s], overrides: pick(overrides, s), contrast: level, fixOverrides});
    return {scheme: 'light-dark', light: scheme('light'), dark: scheme('dark')};
  }
  const F = FLOORS[level] || FLOORS.normal;
  const groundIn = parseColor(seeds.bg);
  const acc = parseColor(seeds.accent);
  const white = {l: 1, c: 0, h: 0}, black = {l: 0, c: 0, h: 0};
  const R = {pairs: [], warnings: [], groundAdjusted: false, overridden: []};
  let g = groundIn;
  const best = x => Math.max(contrast(white, x), contrast(black, x));
  if (seeds.guard !== false && best(g) < 9) {
    const snaps = {light: {...g, l: Math.max(g.l, 0.9)}, dark: {...g, l: Math.min(g.l, 0.25)}};
    const toLight = contrast(black, g) >= contrast(white, g);
    g = snaps[toLight ? 'light' : 'dark'];
    R.groundAdjusted = true;
    R.groundAlternatives = {light: fmt(snaps.light), dark: fmt(snaps.dark), chosen: toLight ? 'light' : 'dark'};
    R.warnings.push(`Ground ${toHex(groundIn)} can't carry readable text; snapped to ${toHex(g)} (alternative: ${toHex(snaps[toLight ? 'dark' : 'light'])}).`);
  }
  const dark = contrast(white, g) > contrast(black, g);
  const dir = dark ? 1 : -1;
  const nh = g.c > 0.003 ? g.h : acc.h;
  const nc = clamp(g.c * 0.8, 0.006, 0.022);
  const N = {c: nc, h: nh};
  const at = dl => ({l: clamp(g.l + dir * dl, 0, 1), c: Math.max(g.c, nc * 0.6), h: nh});
  const T = {};
  const set = (k, col, alpha) => { T[k] = fmt(col, alpha); return emitted(col); };

  const bg = set('--x3-bg', g);
  const s1 = set('--x3-surface-1', at(0.028));
  const s2 = set('--x3-surface-2', at(0.058));
  const s3 = set('--x3-surface-3', at(0.095));
  const fl = set('--x3-surface-float', dark ? {l: g.l + 0.065, c: g.c, h: g.h} : {l: Math.min(1, g.l + 0.04), c: g.c * 0.5, h: g.h});
  const surf = [bg, s1, s2, s3, fl];
  let fgCol = solve(surf, {c: nc * 1.3, h: nh}, F.fgTarget, dir);
  if (!fgCol.ok) fgCol = solve(surf, {c: nc * 1.3, h: nh}, F.fg + MARGIN, dir);
  const fg = set('--x3-fg', fgCol.col);
  set('--x3-fg-muted', solve(surf, N, F.muted + MARGIN, dir).col);
  set('--x3-fg-subtle', solve(surf, N, F.subtle + MARGIN, dir).col);
  set('--x3-line', solve([bg], N, F.line, dir).col);
  set('--x3-line-strong', solve(surf, N, F.lineStrong + MARGIN, dir).col);
  set('--x3-state-hover', fg, dark ? 0.08 : 0.055);
  set('--x3-state-press', fg, dark ? 0.14 : 0.1);
  const inv = set('--x3-surface-inverse', {l: dark ? 0.93 : 0.25, c: nc, h: nh});
  set('--x3-fg-inverse', solve([inv], N, 12, dark ? -1 : 1).col);
  set('--x3-fg-inverse-muted', solve([inv], N, F.muted + 1 + MARGIN, dark ? -1 : 1).col);
  const inkLight = {l: 0.995, c: 0.003, h: acc.h}, inkDark = {l: 0.2, c: 0.02, h: acc.h};
  const lightInk = contrast(inkLight, acc) >= contrast(inkDark, acc);
  const ink = lightInk ? inkLight : inkDark;
  let fillCol = acc;
  if (minContrast(acc, [ink]) < F.ink + MARGIN) fillCol = solve([ink], {c: acc.c, h: acc.h}, F.ink + MARGIN, lightInk ? -1 : 1, acc.l).col;
  set('--x3-accent', fillCol);
  set('--x3-accent-hover', {...fillCol, l: fillCol.l + (lightInk ? -0.045 : 0.045)});
  set('--x3-accent-ink', ink);
  R.accentNudged = fillCol !== acc;
  const onAll = floor => (minContrast(acc, surf) >= floor + MARGIN ? acc : solve(surf, {c: acc.c, h: acc.h}, floor + MARGIN, dir).col);
  const accText = set('--x3-accent-text', onAll(F.accentText));
  set('--x3-accent-graphic', onAll(F.graphic));
  set('--x3-focus', onAll(F.focus));
  R.accentTextNudged = T['--x3-accent-text'] !== fmt(acc);
  const soft = set('--x3-accent-soft', {l: g.l + dir * (dark ? 0.09 : 0.06), c: clamp(acc.c * 0.45, 0.02, 0.07), h: acc.h});
  set('--x3-accent-soft-ink', minContrast(accText, [soft]) >= F.accentText + MARGIN ? accText : solve([soft], {c: acc.c, h: acc.h}, F.accentText + MARGIN, dir).col);
  for (const [name, [h, c]] of Object.entries(STATUS)) {
    const sft = set(`--x3-${name}-soft`, {l: g.l + dir * (dark ? 0.08 : 0.05), c: c * 0.28, h});
    set(`--x3-${name}-text`, solve([...surf, sft], {c, h}, F.status + MARGIN, dir).col);
  }
  const danger = {l: 0.56, c: 0.19, h: STATUS.danger[0]};
  set('--x3-danger', minContrast(danger, [inkLight]) >= F.ink + MARGIN ? danger : solve([inkLight], {c: 0.19, h: STATUS.danger[0]}, F.ink + MARGIN, -1, danger.l).col);
  set('--x3-danger-ink', inkLight);
  set('--x3-shadow-color', {l: 0.18, c: nc * 1.5, h: nh}, dark ? 1 : 0.55);
  set('--x3-scrim', {l: 0.12, c: nc, h: nh}, dark ? 0.62 : 0.36);
  set('--x3-edge-light', {l: 1, c: 0, h: 0}, dark ? 0.07 : 0.6);

  // Overrides: applied as given, then validated by the same CHECKS as derived values.
  const {ramps: rampOverrides, ...tokenOverrides} = overrides || {};
  for (const [k, v] of Object.entries(tokenOverrides)) {
    if (!k.startsWith('--x3-')) { R.warnings.push(`Override "${k}" ignored: only --x3-* tokens can be overridden.`); continue; }
    const [colPart, alpha] = String(v).split('/').map(x => x.trim());
    let parsed; try { parsed = parseColor(colPart); } catch { R.warnings.push(`Override ${k}: "${v}" is not a colour (#hex or oklch()).`); continue; }
    T[k] = alpha ? fmt(parsed, parseFloat(alpha)) : fmt(parsed);
    R.overridden.push(k);
  }

  // Validation: every pair, on the final (possibly overridden) emitted strings.
  const col = k => gamut(parseColor(T[k]));
  for (const [name, token, grounds, floorKey, use] of CHECKS) {
    const floor = F[floorKey];
    const ratios = grounds.map(gk => [gk, contrast(col(token), col(gk))]);
    const [on, min] = ratios.reduce((w, x) => (x[1] < w[1] ? x : w));
    const entry = {name, token, min: +min.toFixed(2), floor, on: on.replace('--x3-', ''), pass: min >= floor, use, overridden: R.overridden.includes(token) || grounds.some(gk => R.overridden.includes(gk))};
    if (!entry.pass) {
      const v = col(token), tdir = luminance(v) < luminance(col(on)) ? -1 : 1;
      const fix = solve(grounds.map(col), {c: v.c, h: v.h}, floor + MARGIN, tdir);
      if (fix.ok) entry.suggestion = fmt(fix.col);
      R.warnings.push(entry.overridden
        ? `Override fails: ${name} is ${entry.min}:1 on ${entry.on} (floor ${floor}).${entry.suggestion ? ` Nearest passing: ${entry.suggestion}${fixOverrides ? ' (applied)' : ''}.` : ''}`
        : `${name}: ${entry.min}:1 on ${entry.on} (floor ${floor}) — the seeds make this unreachable.`);
      if (fixOverrides && entry.overridden && entry.suggestion && R.overridden.includes(token)) { T[token] = entry.suggestion; entry.fixed = true; }
    }
    R.pairs.push(entry);
  }
  const fillVsBg = contrast(col('--x3-accent'), col('--x3-bg'));
  R.fillVsGround = +fillVsBg.toFixed(2);
  if (fillVsBg < 1.4) R.warnings.push(`Accent fill is ${fillVsBg.toFixed(2)}:1 against the ground: primary buttons read by their label only. Progress and toggles use --x3-accent-graphic instead.`);
  const by = n => R.pairs.find(p => p.name === n)?.min;
  Object.assign(R, {fg: by('fg'), muted: by('fg-muted'), accentText: by('accent-text'), graphic: by('accent-graphic'), focus: by('focus'), accentInk: by('accent-ink')});

  // Primitive ramps (for charts; emitted only on request). Overridable, not contrast-checked.
  const ramps = {
    neutral: ramp({l: 0.55, c: 0.02, h: nh}), accent: ramp(acc),
    ...Object.fromEntries(Object.entries(STATUS).map(([n, [h, c]]) => [n, ramp({l: 0.6, c, h})])),
  };
  for (const [n, list] of Object.entries(rampOverrides || {})) ramps[n] = list.map(x => fmt(parseColor(x)));
  return {scheme: dark ? 'dark' : 'light', tokens: T, ramps, report: R, level, seeds: {bg: fmt(groundIn), accent: fmt(acc)}, ground: fmt(g)};
}

function ramp(seed, steps = [0.97, 0.93, 0.86, 0.77, 0.67, 0.58, 0.5, 0.42, 0.34, 0.26, 0.19]) {
  const s = parseColor(seed);
  return steps.map(l => {
    const edge = Math.abs(l - 0.6) / 0.4;
    return fmt({l, c: s.c * (1 - 0.55 * edge ** 2) + 0.004, h: s.h + (l > 0.6 ? -4 : 4) * edge});
  });
}

/** Normal and more-contrast values for every token (pair seeds folded into light-dark()). */
function tokenValues(input, level) {
  const t = deriveTheme({...normalize(input), contrast: level});
  if (t.scheme === 'light-dark') {
    const L = t.light.tokens, D = t.dark.tokens;
    return {theme: t, scheme: 'light dark', values: Object.fromEntries(Object.keys(L).map(k => [k, `light-dark(${L[k]},${D[k]})`]))};
  }
  return {theme: t, scheme: t.scheme, values: t.tokens};
}
/**
 * Declarations for one scope. Contrast is a NUMBER, not a second block: each colour is
 * color-mix(normal, more, var(--x3-contrast) * 100%), so --x3-contrast: 0 is the normal
 * solve and 1 is the prefers-contrast: more solve (both exact; between is interpolation).
 * var() in a custom property resolves where it is declared, so --x3-contrast is read
 * per theme scope (it inherits from :root, where prefers-contrast or the user sets it).
 */
function themeDecls(input) {
  const n = tokenValues(input, 'normal'), m = tokenValues(input, 'more');
  const decls = Object.keys(n.values).map(k => {
    const a = n.values[k], b = m.values[k];
    return `${k}:${a === b ? a : `color-mix(in oklch,${a},${b} calc(var(--x3-contrast,0) * 100%))`};`;
  }).join('');
  return {css: `color-scheme:${n.scheme};${decls}`, theme: n.theme};
}
function rampDecls(t) {
  const r = t.scheme === 'light-dark' ? t.light.ramps : t.ramps;
  return Object.entries(r).map(([n, list]) => list.map((c, i) => `--x3-ramp-${n}-${i + 1}:${c};`).join('')).join('');
}

/**
 * themeCss(input, selector = ':root', {ramps = false, icons, diff = false} = {}) -> string
 * A theme is just a stylesheet setting --x3-* on a scope. Unlayered, so it beats the
 * runtime's x3.tokens defaults. Contrast follows --x3-contrast (prefers-contrast sets it).
 */
function themeCss(input, selector = ':root', {ramps = false, icons, diff = false} = {}) {
  const d = themeDecls(input);
  // diff: emit only the declarations that differ from the shipped default theme — an
  // accent-only app adjustment becomes a dozen lines instead of the whole palette.
  if (diff) {
    const base = new Set(themeDecls(DEFAULT_SEEDS).css.split(';'));
    d.css = d.css.split(';').filter(x => x && !base.has(x)).map(x => x + ';').join('');
  }
  // icons: an icon-set chain for this scope, e.g. ['storia-brand', 'material'] -> --x3-icons
  const chain = icons ? `--x3-icons:${[].concat(icons).join(', ')};` : '';
  return `${selector}{${d.css}${chain}${ramps ? rampDecls(d.theme) : ''}}`;
}
/** Seeds for both schemes from one accent (the common app case). */
function schemesFor(accent) {
  if (!accent) return DEFAULT_SEEDS;
  const a = parseColor(accent);
  return {
    light: {bg: DEFAULT_SEEDS.light.bg, accent: fmt(a)},
    dark: {bg: DEFAULT_SEEDS.dark.bg, accent: fmt({l: Math.max(a.l, 0.72), c: Math.min(a.c, 0.14), h: a.h})},
  };
}
/** The runtime's precomputed default token declarations (what the build bakes in). */
function defaultDecls() { return themeDecls(DEFAULT_SEEDS).css; }


globalThis.X3Theme = Object.freeze({deriveTheme, themeCss, ramp, schemesFor, contrast, parseColor, fmt, toHex, DEFAULT_SEEDS, FLOORS, CHECKS, defaultDecls});
})();

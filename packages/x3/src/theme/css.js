/* CSS generation: token declarations, themeCss, schemesFor. Pure and DOM-free. */
import {parseColor, fmt} from './color.js';
import {DEFAULT_SEEDS, BRAND_GRADIENT, deriveTheme, normalize} from './derive.js';

/** Normal and more-contrast values for every token (pair seeds folded into light-dark()). */
function tokenValues(input, level) {
  const t = deriveTheme({...normalize(input), contrast: level});
  if (t.scheme === 'light-dark') {
    const L = t.light.css, D = t.dark.css;
    return {theme: t, scheme: 'light dark', values: Object.fromEntries(Object.keys(L).map(k => [k, `light-dark(${L[k]},${D[k]})`]))};
  }
  return {theme: t, scheme: t.scheme, values: t.css};
}
/** A ground seed's two numbers, which the neutrals read through var(). */
function groundDecls(t) {
  const g = (t.scheme === 'light-dark' ? t.light.seeds.ground || t.dark.seeds.ground : t.seeds.ground);
  return g ? `--x3-ground-hue:${+g.h.toFixed(1)};--x3-ground-chroma:${+g.c.toFixed(4)};` : '';
}
/**
 * Declarations for one scope. Contrast is a NUMBER, not a second block: each colour is
 * color-mix(normal, more, var(--x3-contrast) * 100%), so --x3-contrast: 0 is the normal
 * solve and 1 is the prefers-contrast: more solve (both exact; between is interpolation).
 * var() in a custom property resolves where it is declared, so --x3-contrast is read
 * per theme scope (it inherits from :root, where prefers-contrast or the user sets it).
 */
export function themeDecls(input) {
  const n = tokenValues(input, 'normal'), m = tokenValues(input, 'more');
  const decls = Object.keys(n.values).map(k => {
    const a = n.values[k], b = m.values[k];
    return `${k}:${a === b ? a : `color-mix(in oklch,${a},${b} calc(var(--x3-contrast,0) * 100%))`};`;
  }).join('');
  return {css: `color-scheme:${n.scheme};${groundDecls(n.theme)}${decls}`, theme: n.theme};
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
export function themeCss(input, selector = ':root', {ramps = false, icons, diff = false} = {}) {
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
/**
 * Seeds for both schemes from one accent (the common app case), on the default ground or on
 * `ground` ({h, c}: hue and chroma, e.g. GROUNDS.warm).
 */
export function schemesFor(accent, ground = DEFAULT_SEEDS.ground) {
  if (!accent) return {...DEFAULT_SEEDS, ground};
  const a = parseColor(accent);
  return {
    ground,
    light: {accent: fmt(a)},
    dark: {accent: fmt({l: Math.max(a.l, 0.72), c: Math.min(a.c, 0.14), h: a.h})},
  };
}
/** The runtime's precomputed default token declarations (what the build bakes in), with the brand gradient. */
export function defaultDecls() { return `${themeDecls(DEFAULT_SEEDS).css}--x3-brand-gradient:${BRAND_GRADIENT};`; }


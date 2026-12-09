/* Derivation: seeds -> tokens, overrides, validation report. Pure and DOM-free. */
import {clamp, parseColor, contrast, toHex, fmt, gamut, luminance, emitted, solve, minContrast, over} from './color.js';

/** Status hues and chromas. Info sits at 220 so it stays 40° or more from every blue-to-violet accent (262-300). */
export const STATUS = {danger: [27, 0.18], warning: [70, 0.15], success: [152, 0.14], info: [220, 0.13]};
/** The default theme: cool slate neutrals and an indigo accent, from the 3sln logo. */
export const DEFAULT_SEEDS = {
  light: {bg: 'oklch(98.6% 0.004 265)', accent: 'oklch(52% 0.2 275)'},
  dark: {bg: 'oklch(18.5% 0.006 265)', accent: 'oklch(72% 0.13 275)'},
};
/** The logo's gradient (sky, blue, violet), for a brand mark or a hero; never on controls. */
export const BRAND_GRADIENT = 'linear-gradient(#38bdf8,#3b82f6,#8b5cf6)';
export const FLOORS = {
  normal: {fg: 7, fgTarget: 13, muted: 4.5, subtle: 3, line: 1.3, lineStrong: 3, accentText: 4.5, focus: 3, graphic: 3, progress: 2, ink: 4.5, status: 4.5, inverse: 7},
  more: {fg: 12, fgTarget: 16, muted: 7, subtle: 4.5, line: 1.6, lineStrong: 4.5, accentText: 7, focus: 4.5, graphic: 4.5, progress: 2.5, ink: 7, status: 7, inverse: 12},
};
const MARGIN = 0.03;
/**
 * A ground must leave room for the text solve on its darkest-from-the-text surface
 * (surface-3 sits ~0.095 L toward the text) at the more-contrast floor (12:1).
 * Tuned on random seeds (see test/node/theme.test.mjs): GROUND_MIN is the best black-or-white
 * contrast a ground needs; SNAP is the lightness a failing ground snaps to.
 * One guard for both levels, so normal and more share a ground and --x3-contrast
 * interpolates colours, never grounds.
 */
const GROUND_MIN = 17;
const SNAP = {light: 0.94, dark: 0.2};
const SURF = ['--x3-bg', '--x3-surface-1', '--x3-surface-2', '--x3-surface-3', '--x3-surface-float'];
/** Each surface under the hover tint (the fill of a hovered or focused menu row, list row or quiet button): virtual grounds, named `<surface>+hover`. */
const HOVER = SURF.map(k => k + '+hover');
/** Every guarantee, as data: [name, token, ground tokens, floor key, use]. Overrides are checked by the same table. */
export const CHECKS = [
  ['fg', '--x3-fg', SURF, 'fg', 'body text'],
  ['fg-muted', '--x3-fg-muted', [...SURF, ...HOVER], 'muted', 'secondary text, meta, times, also on a hovered or focused row'],
  ['fg-subtle (tertiary)', '--x3-fg-subtle', SURF, 'subtle', 'tertiary text: counts, times, numbering, dividers, placeholders'],
  ['line-strong', '--x3-line-strong', SURF, 'lineStrong', 'field boundaries'],
  ['fg-inverse', '--x3-fg-inverse', ['--x3-surface-inverse'], 'inverse', 'tooltip, toast'],
  ['accent-ink', '--x3-accent-ink', ['--x3-accent'], 'ink', 'primary button label'],
  ['accent-text', '--x3-accent-text', SURF, 'accentText', 'links, accent text'],
  ['accent-graphic', '--x3-accent-graphic', SURF, 'graphic', 'scrubbers, progress, rings, accent-color'],
  ['accent-progress', '--x3-accent-progress', ['--x3-line-strong'], 'progress', 'the played fill and knob of a scrubber or progress bar, beside its unplayed rail'],
  ['focus', '--x3-focus', SURF, 'focus', 'focus ring'],
  ['accent-soft-ink', '--x3-accent-soft-ink', ['--x3-accent-soft'], 'accentText', 'selected chips, rows'],
  ...Object.keys(STATUS).map(n => [`${n}-text`, `--x3-${n}-text`, [...SURF, `--x3-${n}-soft`], 'status', '']),
  ['danger-ink', '--x3-danger-ink', ['--x3-danger'], 'ink', 'destructive button label'],
];

/** Accepts the full form {seeds, overrides, contrast, fixOverrides} or bare seeds {bg, accent} (+ {contrast} as 2nd arg). */
export function normalize(input, opts = {}) {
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
export function deriveTheme(input, opts) {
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
  if (seeds.guard !== false && best(g) < GROUND_MIN) {
    const snaps = {light: {...g, l: Math.max(g.l, SNAP.light)}, dark: {...g, l: Math.min(g.l, SNAP.dark)}};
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
  const hovered = surf.map(s => emitted(over(fg, dark ? 0.08 : 0.055, s))); // what a hover tint makes of each surface
  set('--x3-fg-muted', solve([...surf, ...hovered], N, F.muted + MARGIN, dir).col);
  set('--x3-fg-subtle', solve(surf, N, F.subtle + MARGIN, dir).col);
  set('--x3-line', solve([bg], N, F.line, dir).col);
  const rail = set('--x3-line-strong', solve(surf, N, F.lineStrong + MARGIN, dir).col);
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
  set('--x3-accent-progress', solve([rail], {c: acc.c, h: acc.h}, F.progress + MARGIN, dir).col); // past the rail in lightness, so progress reads without hue
  set('--x3-focus', onAll(F.focus));
  R.accentTextNudged = T['--x3-accent-text'] !== fmt(acc);
  const soft = set('--x3-accent-soft', {l: g.l + dir * (dark ? 0.09 : 0.06), c: clamp(acc.c * 0.25, 0.02, 0.05), h: acc.h}); // quiet: a selected row is a tint, not a second accent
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
  const hov = Object.fromEntries(SURF.map((k, i) => [k + '+hover', hovered[i]]));
  const col = k => gamut(parseColor(T[k] ?? hov[k]));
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
  if (fillVsBg < 1.4) R.warnings.push(`Accent fill is ${fillVsBg.toFixed(2)}:1 against the ground: primary buttons read by their label only. Toggles use --x3-accent-graphic and progress fills --x3-accent-progress instead.`);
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

export function ramp(seed, steps = [0.97, 0.93, 0.86, 0.77, 0.67, 0.58, 0.5, 0.42, 0.34, 0.26, 0.19]) {
  const s = parseColor(seed);
  return steps.map(l => {
    const edge = Math.abs(l - 0.6) / 0.4;
    return fmt({l, c: s.c * (1 - 0.55 * edge ** 2) + 0.004, h: s.h + (l > 0.6 ? -4 : 4) * edge});
  });
}

/* Derivation: seeds -> tokens, overrides, validation report. Pure and DOM-free. */
import {clamp, parseColor, contrast, toHex, fmt, gamut, luminance, emitted, solve, solveAll, minContrast, over} from './color.js';

/** Status hues and chromas. Info sits at 220 so it stays 40° or more from every blue-to-violet accent (262-300). */
export const STATUS = {danger: [27, 0.18], warning: [70, 0.15], success: [152, 0.14], info: [220, 0.13]};
/** The default theme: a cool slate ground (a ground seed: hue and chroma) and an indigo accent, from the 3sln logo. */
export const DEFAULT_SEEDS = {
  ground: {h: 265, c: 0.004},
  light: {scheme: 'light', accent: 'oklch(52% 0.2 275)'},
  dark: {scheme: 'dark', accent: 'oklch(72% 0.13 275)'},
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
/**
 * A ground seed {h, c}: the neutrals' hue and chroma, at fixed lightnesses (the default's).
 * c is the light ground's chroma, 0 to GROUND_CHROMA_MAX (the most every hue keeps in sRGB at
 * L 0.986); the dark ground takes 1.5 c. The other neutrals' chromas are fixed multiples of c
 * (GROUND_K), so CSS can write them as calc(var(--x3-ground-chroma) * k).
 */
export const GROUND_CHROMA_MAX = 0.006;
const GROUND_L = {light: 0.986, dark: 0.185};
const GROUND_K = {light: {ground: 1, float: 0.5, ink: 1.5, fg: 1.95, shadow: 2.25}, dark: {ground: 1.5, float: 1.5, ink: 1.5, fg: 1.95, shadow: 2.25}};
/** Ground presets for a pair seed's `ground`. Warm is the default ground before the P5.78 palette. */
export const GROUNDS = {slate: {h: 265, c: 0.004}, warm: {h: 75, c: 0.004}, neutral: {h: 265, c: 0}};
const groundSeed = x => ({h: ((+x.h % 360) + 360) % 360 || 0, c: clamp(+x.c || 0, 0, GROUND_CHROMA_MAX), scheme: x.scheme === 'dark' ? 'dark' : 'light'});
/** A ground and its surfaces: the solver's grounds for one hue and chroma. ch: each neutral's chroma. */
function sample(g, h, ch, dark) {
  const dir = dark ? 1 : -1, at = dl => ({l: clamp(g.l + dir * dl, 0, 1), c: ch.surf, h});
  const cols = [g, at(0.028), at(0.058), at(0.095), dark ? {l: g.l + 0.065, c: g.c, h: g.h} : {l: Math.min(1, g.l + 0.04), c: g.c * 0.5, h: g.h}];
  return {g, h, ch, cols, surf: cols.map(emitted)};
}
function groundSample(h, c, dark) {
  const k = GROUND_K[dark ? 'dark' : 'light'], gc = c * k.ground;
  return sample({l: GROUND_L[dark ? 'dark' : 'light'], c: gc, h}, h, {surf: gc, ink: c * k.ink, fg: c * k.fg, shadow: c * k.shadow}, dark);
}
/** What a ground seed solves over: grey, and the hue circle every 15 degrees at the maximum chroma. */
const SAMPLES = Object.fromEntries(['light', 'dark'].map(s => [s, [groundSample(0, 0, s === 'dark'), ...Array.from({length: 24}, (_, i) => groundSample(i * 15, GROUND_CHROMA_MAX, s === 'dark'))]]));
const SURF = ['--x3-bg', '--x3-surface-1', '--x3-surface-2', '--x3-surface-3', '--x3-surface-float'];
/** Each surface under the hover tint (the fill of a hovered or focused menu row, list row or quiet button): virtual grounds, named `<surface>+hover`. */
const HOVER = SURF.map(k => k + '+hover');
/** Every guarantee, as data: [name, token, ground tokens, floor key, use]. Overrides are checked by the same table. */
export const CHECKS = [
  ['fg', '--x3-fg', [...SURF, ...Object.keys(STATUS).map(n => `--x3-${n}-soft`)], 'fg', 'body text'],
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
  ['selection', '--x3-fg', ['--x3-selection', '--x3-found'], 'fg', 'text on the selection and on what a search found'],
  ['found-current', '--x3-fg', ['--x3-found-current'], 'muted', 'text on the found place the search is at'],
  ...['ok', 'high', 'over'].map(n => [`meter-${n}`, `--x3-meter-${n}`, ['--x3-surface-3'], 'graphic', 'meter fill']),
  ...[1, 2, 3].map(n => [`chart-${n}`, `--x3-chart-${n}`, SURF, 'graphic', 'chart series: lines, bars, markers']),
  ['chart-axis', '--x3-chart-axis', SURF, 'lineStrong', 'a chart\'s baseline and crosshair'],
];
/** A chart's second series hue: teal, or magenta when the accent is within 60° of teal (D627). */
export const chartHue = h => (Math.abs((((h - 195) % 360) + 540) % 360 - 180) < 60 ? 320 : 195);

const apart = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
/** The hue of selected text (blue) and of a found place (yellow), each kept 40° or more from the accent; danger is far from all of them. */
export const selectionHue = h => [230, 175, 300].find(x => apart(h, x) >= 40);
export const foundHue = h => [98, 140, 330].find(x => apart(h, x) >= 40);

/** Accepts the full form {seeds, overrides, contrast, fixOverrides} or bare seeds {bg, accent} (+ {contrast} as 2nd arg). */
export function normalize(input, opts = {}) {
  if (input && input.seeds) return {overrides: {}, contrast: 'normal', fixOverrides: false, ...opts, ...input};
  return {seeds: input, overrides: {}, contrast: 'normal', fixOverrides: false, ...opts};
}
const pick = (o, scheme) => (o && (o.light || o.dark) ? o[scheme] || {} : o || {});

/**
 * deriveTheme({seeds: {bg, accent}, overrides?, contrast?, fixOverrides?}) -> {scheme, tokens, css, ramps, report}
 *   seeds:     {bg, accent} — one fixed scheme on that ground; or {scheme, accent, ground?} — a ground seed
 *              ({h, c}, default DEFAULT_SEEDS.ground) at the scheme's lightness; or a pair
 *              {ground?, light: {accent} | {bg, accent}, dark: …}.
 *   tokens: concrete values; css: the same as written (a ground seed's neutrals read var(--x3-ground-*)).
 *   overrides: {'--x3-accent-text': '#…', …, ramps: {accent: ['#…', …]}} — re-validated, never trusted.
 *   contrast:  'normal' | 'more' (prefers-contrast level)
 *   fixOverrides: true => a failing override is replaced by the solver's nearest passing value.
 */
export function deriveTheme(input, opts) {
  const {seeds, overrides, contrast: level, fixOverrides} = normalize(input, opts);
  if (seeds.light || seeds.dark) {
    const scheme = s => {
      const own = seeds[s] || DEFAULT_SEEDS[s];
      return deriveTheme({seeds: own.bg ? own : {ground: seeds.ground, ...own, scheme: s}, overrides: pick(overrides, s), contrast: level, fixOverrides});
    };
    return {scheme: 'light-dark', light: scheme('light'), dark: scheme('dark')};
  }
  const F = FLOORS[level] || FLOORS.normal;
  const acc = parseColor(seeds.accent);
  const white = {l: 1, c: 0, h: 0}, black = {l: 0, c: 0, h: 0};
  const R = {pairs: [], warnings: [], groundAdjusted: false, overridden: []};
  const gs = seeds.bg == null && groundSeed({...(seeds.ground || DEFAULT_SEEDS.ground), scheme: seeds.scheme});
  let groundIn, g, dark, ref, S;
  if (gs) {
    // A ground seed: hue and chroma at the scheme's lightness. Every lightness below is solved
    // over SAMPLES (the whole hue circle, chroma 0 to the maximum), not this seed, so it holds
    // for any ground: the CSS writes the neutrals with var(--x3-ground-*) and a sheet that
    // changes the ground restates only those two numbers.
    dark = gs.scheme === 'dark';
    ref = groundSample(gs.h, gs.c, dark);
    S = SAMPLES[dark ? 'dark' : 'light'];
    groundIn = g = ref.g;
  } else {
    groundIn = g = parseColor(seeds.bg);
    const best = x => Math.max(contrast(white, x), contrast(black, x));
    if (seeds.guard !== false && best(g) < GROUND_MIN) {
      const snaps = {light: {...g, l: Math.max(g.l, SNAP.light)}, dark: {...g, l: Math.min(g.l, SNAP.dark)}};
      const toLight = contrast(black, g) >= contrast(white, g);
      g = snaps[toLight ? 'light' : 'dark'];
      R.groundAdjusted = true;
      R.groundAlternatives = {light: fmt(snaps.light), dark: fmt(snaps.dark), chosen: toLight ? 'light' : 'dark'};
      R.warnings.push(`Ground ${toHex(groundIn)} can't carry readable text; snapped to ${toHex(g)} (alternative: ${toHex(snaps[toLight ? 'dark' : 'light'])}).`);
    }
    dark = contrast(white, g) > contrast(black, g);
    const nc = clamp(g.c * 0.8, 0.006, 0.022);
    ref = sample(g, g.c > 0.003 ? g.h : acc.h, {surf: Math.max(g.c, nc * 0.6), ink: nc, fg: nc * 1.3, shadow: nc * 1.5}, dark);
    S = [ref];
  }
  const dir = dark ? 1 : -1;
  const T = {}, G = {};
  // kc: the token's chroma as a multiple of the ground chroma (a ground seed's neutrals are written relative to it)
  const set = (k, col, alpha, kc) => {
    T[k] = fmt(col, alpha);
    if (gs && kc != null) G[k] = col.l >= 0.999 ? fmt(white, alpha) : `oklch(${(col.l * 100).toFixed(1)}% ${kc === 1 ? 'var(--x3-ground-chroma)' : `calc(var(--x3-ground-chroma)*${kc})`} var(--x3-ground-hue)${alpha == null ? '' : ` / ${+alpha.toFixed(3)}`})`;
    return emitted(col);
  };
  const K = gs ? GROUND_K[dark ? 'dark' : 'light'] : {};
  const tok = (key, l) => ({l, c: ref.ch[key], h: ref.h});
  // every variant: the token at each sample's chroma and hue, against that sample's grounds
  const V = (key, grounds) => S.map(s => ({grounds: grounds(s), c: s.ch[key], h: s.h}));
  const accV = grounds => S.map(s => ({grounds: grounds(s), c: acc.c, h: acc.h}));

  SURF.forEach((k, i) => set(k, ref.cols[i], null, i < 4 ? K.ground : K.float));
  let fgL = solveAll(V('fg', s => s.surf), F.fgTarget, dir);
  if (!fgL.ok) fgL = solveAll(V('fg', s => s.surf), F.fg + MARGIN, dir);
  fgL = fgL.col.l;
  const fg = set('--x3-fg', tok('fg', fgL), null, K.fg);
  const hoverA = dark ? 0.08 : 0.055;
  const HV = new Map();
  for (const s of new Set([...S, ref])) HV.set(s, s.surf.map(x => emitted(over(emitted({l: fgL, c: s.ch.fg, h: s.h}), hoverA, x)))); // what a hover tint makes of each surface
  const hovered = HV.get(ref);
  const ink = (k, grounds, target, d = dir) => set(k, tok('ink', solveAll(V('ink', grounds), target, d).col.l), null, K.ink);
  ink('--x3-fg-muted', s => [...s.surf, ...HV.get(s)], F.muted + MARGIN);
  ink('--x3-fg-subtle', s => s.surf, F.subtle + MARGIN);
  ink('--x3-line', s => [s.surf[0]], F.line);
  const railL = solveAll(V('ink', s => s.surf), F.lineStrong + MARGIN, dir).col.l;
  set('--x3-line-strong', tok('ink', railL), null, K.ink);
  const rail = s => emitted({l: railL, c: s.ch.ink, h: s.h});
  set('--x3-state-hover', fg, hoverA, K.fg);
  set('--x3-state-press', fg, dark ? 0.14 : 0.1, K.fg);
  const invL = dark ? 0.93 : 0.25;
  set('--x3-surface-inverse', tok('ink', invL), null, K.ink);
  const inv = s => [emitted({l: invL, c: s.ch.ink, h: s.h})];
  ink('--x3-fg-inverse', inv, 12, -dir);
  ink('--x3-fg-inverse-muted', inv, F.muted + 1 + MARGIN, -dir);
  const inkLight = {l: 0.995, c: 0.003, h: acc.h}, inkDark = {l: 0.2, c: 0.02, h: acc.h};
  const lightInk = contrast(inkLight, acc) >= contrast(inkDark, acc);
  const accInk = lightInk ? inkLight : inkDark;
  let fillCol = acc;
  if (minContrast(acc, [accInk]) < F.ink + MARGIN) fillCol = solve([accInk], {c: acc.c, h: acc.h}, F.ink + MARGIN, lightInk ? -1 : 1, acc.l).col;
  set('--x3-accent', fillCol);
  set('--x3-accent-hover', {...fillCol, l: fillCol.l + (lightInk ? -0.045 : 0.045)});
  set('--x3-accent-ink', accInk);
  R.accentNudged = fillCol !== acc;
  const allSurf = S.flatMap(s => s.surf);
  const onAll = floor => (minContrast(acc, allSurf) >= floor + MARGIN ? acc : solveAll(accV(s => s.surf), floor + MARGIN, dir).col);
  const accText = set('--x3-accent-text', onAll(F.accentText));
  set('--x3-accent-graphic', onAll(F.graphic));
  const progress = solveAll(accV(s => [rail(s)]), F.progress + MARGIN, dir).col;
  set('--x3-accent-progress', progress); // past the rail in lightness, so progress reads without hue
  set('--x3-focus', onAll(F.focus));
  R.accentTextNudged = T['--x3-accent-text'] !== fmt(acc);
  const soft = set('--x3-accent-soft', {l: g.l + dir * (dark ? 0.09 : 0.06), c: clamp(acc.c * 0.25, 0.02, 0.05), h: acc.h}); // quiet: a selected row is a tint, not a second accent
  set('--x3-accent-soft-ink', minContrast(accText, [soft]) >= F.accentText + MARGIN ? accText : solve([soft], {c: acc.c, h: acc.h}, F.accentText + MARGIN, dir).col);
  const statusText = {};
  for (const [name, [h, c]] of Object.entries(STATUS)) {
    const sft = set(`--x3-${name}-soft`, {l: g.l + dir * (dark ? 0.08 : 0.05), c: c * 0.28, h});
    set(`--x3-${name}-text`, statusText[name] = solveAll(S.map(s => ({grounds: [...s.surf, sft], c, h})), F.status + MARGIN, dir).col);
  }
  const danger = {l: 0.56, c: 0.19, h: STATUS.danger[0]};
  set('--x3-danger', minContrast(danger, [inkLight]) >= F.ink + MARGIN ? danger : solve([inkLight], {c: 0.19, h: STATUS.danger[0]}, F.ink + MARGIN, -1, danger.l).col);
  set('--x3-danger-ink', inkLight);
  // marks in a text: a fill under --x3-fg, moved toward the ground until the text on it holds its floor
  const inks = S.map(s => emitted({l: fgL, c: s.ch.fg, h: s.h}));
  const mark = (k, l, c, h, floor) => {
    let col = {l, c, h};
    while (minContrast(emitted(col), inks) < floor + MARGIN && col.l > 0.05 && col.l < 0.99) col = {...col, l: col.l - dir * 0.01};
    set(k, col);
  };
  mark('--x3-selection', dark ? 0.4 : 0.86, dark ? 0.075 : 0.065, selectionHue(acc.h), F.fg);
  mark('--x3-found', dark ? 0.38 : 0.93, dark ? 0.06 : 0.09, foundHue(acc.h), F.fg);
  mark('--x3-found-current', dark ? 0.5 : 0.84, dark ? 0.1 : 0.16, foundHue(acc.h), F.muted);
  // a meter's three regions (D608): good is the progress fill, near the limit the warning tone, at or past it the attention tone.
  // Written as references (W), so they follow the scope's own values and an override of the token they name; checked as values.
  const W = {'--x3-meter-ok': '--x3-accent-progress', '--x3-meter-high': '--x3-warning-text', '--x3-meter-over': '--x3-danger-text'};
  set('--x3-meter-ok', progress);
  set('--x3-meter-high', statusText.warning);
  set('--x3-meter-over', statusText.danger);
  // chart series and lines (D627): 1 the accent graphic, 2 a second hue at the graphic floor on every surface, 3 the muted
  // ink; the gridlines are the hairline and the baseline the field boundary. References (W) but the second hue.
  Object.assign(W, {'--x3-chart-1': '--x3-accent-graphic', '--x3-chart-3': '--x3-fg-muted', '--x3-chart-grid': '--x3-line', '--x3-chart-axis': '--x3-line-strong'});
  T['--x3-chart-1'] = T['--x3-accent-graphic'];
  set('--x3-chart-2', solveAll(S.map(s => ({grounds: s.surf, c: 0.12, h: chartHue(acc.h)})), F.graphic + MARGIN, dir).col);
  for (const k of ['--x3-chart-3', '--x3-chart-grid', '--x3-chart-axis']) T[k] = T[W[k]];
  set('--x3-shadow-color', tok('shadow', 0.18), dark ? 1 : 0.55, K.shadow);
  set('--x3-scrim', tok('ink', 0.12), dark ? 0.62 : 0.36, K.ink);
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

  for (const k in W) if (!R.overridden.includes(k)) T[k] = T[W[k]]; // a reference follows an override of what it names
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
    neutral: ramp({l: 0.55, c: 0.02, h: ref.h}), accent: ramp(acc),
    ...Object.fromEntries(Object.entries(STATUS).map(([n, [h, c]]) => [n, ramp({l: 0.6, c, h})])),
  };
  for (const [n, list] of Object.entries(rampOverrides || {})) ramps[n] = list.map(x => fmt(parseColor(x)));
  // css: the declarations as written, a ground seed's neutrals relative to var(--x3-ground-hue) and var(--x3-ground-chroma)
  const css = Object.fromEntries(Object.keys(T).map(k => [k, R.overridden.includes(k) ? T[k] : W[k] ? `var(${W[k]})` : G[k] || T[k]]));
  return {scheme: dark ? 'dark' : 'light', tokens: T, css, ramps, report: R, level, seeds: {bg: fmt(groundIn), accent: fmt(acc), ...(gs && {ground: {h: gs.h, c: gs.c}})}, ground: fmt(g)};
}

export function ramp(seed, steps = [0.97, 0.93, 0.86, 0.77, 0.67, 0.58, 0.5, 0.42, 0.34, 0.26, 0.19]) {
  const s = parseColor(seed);
  return steps.map(l => {
    const edge = Math.abs(l - 0.6) / 0.4;
    return fmt({l, c: s.c * (1 - 0.55 * edge ** 2) + 0.004, h: s.h + (l > 0.6 ? -4 : 4) * edge});
  });
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  deriveTheme, themeCss, ramp, schemesFor, contrast, parseColor, fmt, toHex,
  DEFAULT_SEEDS, GROUNDS, GROUND_CHROMA_MAX, FLOORS, CHECKS, BRAND_GRADIENT, defaultDecls,
} from '../../src/theme/index.js';
import {over} from '../../src/theme/color.js';

// Deterministic PRNG so a failure names a reproducible seed.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randomSeeds = r => ({
  bg: `oklch(${(r() * 100).toFixed(1)}% ${(r() * 0.08).toFixed(3)} ${(r() * 360).toFixed(0)})`,
  accent: `oklch(${(20 + r() * 70).toFixed(1)}% ${(r() * 0.3).toFixed(3)} ${(r() * 360).toFixed(0)})`,
});

test('contrast is a WCAG 2 ratio', () => {
  assert.equal(+contrast('#000', '#fff').toFixed(2), 21);
  assert.equal(+contrast('#fff', '#fff').toFixed(2), 1);
  assert.ok(Math.abs(contrast('#777', '#fff') - 4.48) < 0.05);
});

test('parseColor / fmt / toHex round-trip', () => {
  assert.equal(toHex('#c8581f'), '#c8581f');
  assert.equal(toHex('#abc'), '#aabbcc');
  assert.match(fmt(parseColor('#c8581f')), /^oklch\(\d+\.\d% 0\.\d{3} \d+\.\d\)$/);
  assert.equal(fmt({l: 0.5, c: 0.1, h: 40}, 0.5), 'oklch(50.0% 0.100 40.0 / 0.5)');
  assert.throws(() => parseColor('rebeccapurple'), /unsupported colour/);
});

test('0 contrast failures over 400 random seeds, every surface, both levels', {timeout: 60_000}, () => {
  const r = rng(0x3512);
  for (let i = 0; i < 400; i++) {
    const seeds = randomSeeds(r);
    for (const level of ['normal', 'more']) {
      const t = deriveTheme({seeds, contrast: level});
      const bad = t.report.pairs.filter(p => !p.pass);
      assert.deepEqual(bad.map(p => `${p.name} ${p.min}<${p.floor} on ${p.on}`), [],
        `seeds #${i} ${JSON.stringify(seeds)} (${level})`);
    }
  }
}); // explicit timeout: bun's default is 5 s and this takes ~4.6 s unloaded
test('fg-muted holds its floor on every surface under the hover tint (a hovered or focused menu row)', () => {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lum = c => { const l = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const level of ['normal', 'more']) {
    const t = deriveTheme({seeds: DEFAULT_SEEDS, contrast: level});
    for (const scheme of [t.light, t.dark]) {
      const T = scheme.tokens, fg = rgb(toHex(T['--x3-fg'])), alpha = parseFloat(T['--x3-state-hover'].split('/')[1]);
      for (const surf of ['bg', 'surface-1', 'surface-2', 'surface-3', 'surface-float']) {
        const base = rgb(toHex(T[`--x3-${surf}`])), tint = base.map((v, i) => fg[i] * alpha + v * (1 - alpha));
        // 0.05 slack: the tint is rounded to 8-bit sRGB by the browser, the generator measures it unrounded
        assert.ok(ratio(rgb(toHex(T['--x3-fg-muted'])), tint) >= FLOORS[level].muted - 0.05, `${level} ${scheme.scheme} on ${surf}+hover`);
      }
    }
  }
});
test('floors hold on the default theme, light and dark, normal and more', () => {
  for (const level of ['normal', 'more']) {
    const t = deriveTheme({seeds: DEFAULT_SEEDS, contrast: level});
    for (const scheme of [t.light, t.dark]) {
      assert.equal(scheme.report.pairs.length, CHECKS.length);
      for (const p of scheme.report.pairs) assert.ok(p.pass && p.min >= p.floor, `${level} ${scheme.scheme} ${p.name}`);
      assert.ok(scheme.report.fg >= FLOORS[level].fg);
    }
  }
  assert.ok(FLOORS.more.fg > FLOORS.normal.fg);
});

// The three accents taken from the logo (P5.78): indigo (the default), its blue, its violet.
const LOGO_ACCENTS = {
  indigo: DEFAULT_SEEDS,
  blue: {light: {accent: 'oklch(54% 0.19 262)'}, dark: {accent: 'oklch(72% 0.13 262)'}},
  violet: {light: {accent: 'oklch(53% 0.21 293)'}, dark: {accent: 'oklch(73% 0.13 293)'}},
};
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
test('accent and status colours are 40° of hue or more apart, for each logo accent, both schemes and levels', () => {
  const accentTokens = ['--x3-accent', '--x3-accent-hover', '--x3-accent-text', '--x3-accent-graphic', '--x3-accent-progress', '--x3-focus', '--x3-accent-soft', '--x3-accent-soft-ink'];
  for (const [name, seeds] of Object.entries(LOGO_ACCENTS)) for (const level of ['normal', 'more']) {
    const t = deriveTheme({seeds, contrast: level});
    for (const scheme of [t.light, t.dark]) {
      assert.deepEqual(scheme.report.pairs.filter(p => !p.pass).map(p => p.name), [], `${name} ${level} ${scheme.scheme}`);
      const status = Object.keys(scheme.tokens).filter(k => /^--x3-(danger|warning|success|info)(-text|-soft)?$/.test(k));
      assert.equal(status.length, 9);
      for (const a of accentTokens) for (const s of status) {
        const gap = hueGap(parseColor(scheme.tokens[a]).h, parseColor(scheme.tokens[s]).h);
        assert.ok(gap >= 40, `${name} ${level} ${scheme.scheme}: ${a} and ${s} are ${gap.toFixed(1)}° apart`);
      }
    }
  }
});
test('default palette: slate neutrals, indigo accent, a quiet selection tint (P5.78 values, P5.93 ground solve)', () => {
  const t = deriveTheme({seeds: DEFAULT_SEEDS});
  const hex = (s, k) => toHex(t[s].tokens[k]);
  assert.deepEqual(
    ['--x3-bg', '--x3-fg', '--x3-line', '--x3-accent', '--x3-accent-text', '--x3-accent-soft', '--x3-info-text'].map(k => [hex('light', k), hex('dark', k)]),
    [['#f9fafd', '#111315'], ['#14161a', '#eff2f8'], ['#dbdde1', '#292a2d'], ['#4d53d9', '#8d9df5'], ['#494ed3', '#8d9df5'], ['#dfe5ff', '#232638'], ['#006980', '#009dbe']]);
  for (const s of ['light', 'dark']) {
    for (const k of ['--x3-bg', '--x3-surface-1', '--x3-surface-2', '--x3-surface-3', '--x3-line']) {
      const c = parseColor(t[s].tokens[k]);
      assert.ok(c.c <= 0.008 && c.h >= 255 && c.h <= 265, `${s} ${k} is a cool grey: ${t[s].tokens[k]}`);
    }
    assert.ok(parseColor(t[s].tokens['--x3-accent-soft']).c <= 0.05, `${s} accent-soft is a tint`);
  }
});
// A ground seed's declarations as the browser resolves them for one --x3-ground-hue and --x3-ground-chroma.
// a token written as a reference to another (the meter regions) resolves to that token's CSS first
const expand = (css, h, c) => Object.fromEntries(Object.entries(css).map(([k, v]) => [k, parseColor((css[v.match(/^var\((--x3-[\w-]+)\)$/)?.[1]] ?? v)
  .replace(/calc\(var\(--x3-ground-chroma\)\*([\d.]+)\)/g, (_, f) => (c * f).toFixed(6))
  .replace(/var\(--x3-ground-chroma\)/g, c.toFixed(6)).replace(/var\(--x3-ground-hue\)/g, String(h)))]));
test('ground seeds: every floor holds as the CSS resolves, any hue, chroma 0 to the maximum, light and dark, normal and more', {timeout: 60_000}, () => {
  const fails = [];
  for (const accent of ['#4d53d9', '#c8581f', '#a34a37', '#3b82f6']) for (const level of ['normal', 'more']) {
    const t = deriveTheme({seeds: schemesFor(accent, GROUNDS.warm), contrast: level});
    for (const s of ['light', 'dark']) {
      for (let h = 0; h < 360; h += 3) for (const c of [0, GROUND_CHROMA_MAX / 2, GROUND_CHROMA_MAX]) {
        const col = expand(t[s].css, h, c);
        for (const k of ['--x3-bg', '--x3-surface-1', '--x3-surface-2', '--x3-surface-3', '--x3-surface-float']) col[k + '+hover'] = over(col['--x3-fg'], s === 'dark' ? 0.08 : 0.055, col[k]);
        for (const [name, token, grounds, floorKey] of CHECKS) {
          const min = Math.min(...grounds.map(g => contrast(col[token], col[g])));
          if (min < FLOORS[level][floorKey]) fails.push(`${accent} ${level} ${s} h${h} c${c}: ${name} ${min.toFixed(2)}`);
        }
      }
    }
  }
  assert.deepEqual(fails, []);
});
test('ground seeds: neutral CSS matches the solved tokens', () => {
  const t = deriveTheme({seeds: DEFAULT_SEEDS});
  assert.match(t.light.css['--x3-bg'], /^oklch\(98\.6% var\(--x3-ground-chroma\) var\(--x3-ground-hue\)\)$/);
  assert.match(t.dark.css['--x3-fg-muted'], /calc\(var\(--x3-ground-chroma\)\*1\.5\) var\(--x3-ground-hue\)/);
  assert.doesNotMatch(t.light.css['--x3-accent-text'], /ground/);
  assert.match(defaultDecls(), /^color-scheme:light dark;--x3-ground-hue:265;--x3-ground-chroma:0\.004;/);
  // the CSS at the seed's own numbers is what the generator derived for it
  for (const s of ['light', 'dark']) {
    const col = expand(t[s].css, 265, 0.004);
    for (const k of Object.keys(t[s].tokens)) assert.ok(contrast(col[k], t[s].tokens[k]) < 1.01, `${s} ${k}`);
  }
});
for (const [name, ground, declarations] of [
  ['slate', GROUNDS.slate, ''],
  ['warm', GROUNDS.warm, '--x3-ground-hue:75;'],
  ['neutral', GROUNDS.neutral, '--x3-ground-chroma:0;'],
  ['clamped', {h: 140, c: 1}, `--x3-ground-hue:140;--x3-ground-chroma:${GROUND_CHROMA_MAX};`],
]) {
  test(`ground seeds: ${name} changes only the ground declarations`, () => {
    assert.equal(themeCss({seeds: {...DEFAULT_SEEDS, ground}}, ':root', {diff: true}), `:root{${declarations}}`);
  });
}
test('ground seeds: a new accent leaves the neutral tokens alone', () => {
  // an accent on a ground: the accent's tokens and the ground's numbers, never a neutral token
  const tomo = themeCss({seeds: schemesFor('#c8581f', GROUNDS.warm)}, ':root', {diff: true});
  assert.match(tomo, /--x3-ground-hue:75;/);
  assert.doesNotMatch(tomo, /--x3-(bg|surface-[\w-]+|fg(-[\w-]+)?|line(-strong)?|state-\w+|shadow-color|scrim):/);
  assert.equal(tomo, themeCss({seeds: schemesFor('#c8581f', GROUNDS.warm)}, ':root', {diff: true}), 'deterministic');
});
test('ground seeds: warm reproduces the previous default', () => {
  // warm: the pre-P5.78 default ground (hue 75)
  const warm = deriveTheme({seeds: schemesFor(null, GROUNDS.warm)});
  assert.deepEqual([warm.light.tokens['--x3-bg'], warm.dark.tokens['--x3-bg']], ['oklch(98.6% 0.004 75.0)', 'oklch(18.5% 0.006 75.0)']);
});
test('ground seeds: an explicit background keeps literal values', () => {
  // a seed with its own bg keeps the full solve and writes literal values
  const own = deriveTheme({seeds: {light: {bg: '#fbf7ee', accent: '#2a6f97'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}});
  assert.equal(own.light.css['--x3-bg'], own.light.tokens['--x3-bg']);
  assert.doesNotMatch(themeCss({seeds: {bg: '#fbf7ee', accent: '#2a6f97'}}), /ground/);
});
test('the brand gradient: the logo\'s three stops, baked with the default theme only', () => {
  assert.equal(BRAND_GRADIENT, 'linear-gradient(#38bdf8,#3b82f6,#8b5cf6)');
  assert.ok(defaultDecls().endsWith(`--x3-brand-gradient:${BRAND_GRADIENT};`));
  assert.doesNotMatch(themeCss({seeds: DEFAULT_SEEDS}), /brand-gradient/);
});

test('mid-grey grounds snap, and the report offers both directions', () => {
  const t = deriveTheme({seeds: {bg: '#808080', accent: '#c8581f'}});
  assert.equal(t.report.groundAdjusted, true);
  assert.ok(['light', 'dark'].includes(t.report.groundAlternatives.chosen));
  assert.ok(t.report.groundAlternatives.light && t.report.groundAlternatives.dark);
  assert.match(t.report.warnings[0], /can't carry readable text; snapped to/);
  assert.equal(t.report.pairs.filter(p => !p.pass).length, 0);
  const clean = deriveTheme({seeds: DEFAULT_SEEDS.light});
  assert.equal(clean.report.groundAdjusted, false);
});

test('overrides are re-validated; failures carry the nearest pass', () => {
  const seeds = {bg: '#fbf7ee', accent: '#2a6f97'};
  const t = deriveTheme({seeds, overrides: {'--x3-accent-text': '#e9b949'}});
  const p = t.report.pairs.find(x => x.name === 'accent-text');
  assert.equal(p.pass, false);
  assert.equal(p.overridden, true);
  assert.ok(p.suggestion);
  assert.match(t.report.warnings.join('\n'), /Override fails: accent-text/);
  assert.equal(t.tokens['--x3-accent-text'], fmt(parseColor('#e9b949')), 'kept as given');
  // the suggestion actually passes
  const fixed = deriveTheme({seeds, overrides: {'--x3-accent-text': p.suggestion}});
  assert.equal(fixed.report.pairs.find(x => x.name === 'accent-text').pass, true);
  // fixOverrides applies it
  const auto = deriveTheme({seeds, overrides: {'--x3-accent-text': '#e9b949'}, fixOverrides: true});
  assert.equal(auto.tokens['--x3-accent-text'], p.suggestion);
  assert.equal(auto.report.pairs.find(x => x.name === 'accent-text').fixed, true);
  // an override of a ground is re-checked against the text on it
  const ground = deriveTheme({seeds, overrides: {'--x3-surface-2': '#777777'}});
  assert.ok(ground.report.pairs.some(x => !x.pass && x.on === 'surface-2'));
  // bad overrides are ignored with a warning
  const junk = deriveTheme({seeds, overrides: {'--other': '#fff', '--x3-fg': 'blue'}});
  assert.equal(junk.report.warnings.filter(w => /Override/.test(w)).length, 2);
});

test('paired seeds, alpha overrides, per-scheme overrides', () => {
  const t = deriveTheme({seeds: schemesFor('#c8581f'), overrides: {dark: {'--x3-line': '#444 / 0.5'}}});
  assert.equal(t.scheme, 'light-dark');
  assert.equal(t.light.scheme, 'light');
  assert.equal(t.dark.scheme, 'dark');
  assert.match(t.dark.tokens['--x3-line'], / \/ 0\.5\)$/);
  assert.doesNotMatch(t.light.tokens['--x3-line'], /\//);
});

test('ramps: 11 stops, overridable', () => {
  assert.equal(ramp('#c8581f').length, 11);
  const t = deriveTheme({seeds: DEFAULT_SEEDS.light, overrides: {ramps: {accent: ['#000', '#fff']}}});
  assert.equal(t.ramps.accent.length, 2);
  assert.equal(t.ramps.neutral.length, 11);
});

test('themeCss: scope, contrast is one number, light-dark, ramps, icons', () => {
  const css = themeCss({seeds: schemesFor('#c8581f')}, '.card', {ramps: true, icons: ['brand', 'material']});
  assert.ok(css.startsWith('.card{color-scheme:light dark;'));
  assert.match(css, /--x3-fg:color-mix\(in oklch,light-dark\(/);
  assert.match(css, /calc\(var\(--x3-contrast,0\) \* 100%\)/);
  assert.match(css, /--x3-icons:brand, material;/);
  assert.match(css, /--x3-ramp-accent-11:/);
  assert.doesNotMatch(themeCss({seeds: DEFAULT_SEEDS}), /--x3-ramp-/);
  const fixed = themeCss({seeds: DEFAULT_SEEDS.dark});
  assert.ok(fixed.startsWith(':root{color-scheme:dark;'));
});

test('themeCss diff: default is empty of tokens, an accent change is small', () => {
  const same = themeCss({seeds: DEFAULT_SEEDS}, ':root', {diff: true});
  assert.equal(same, ':root{}');
  const full = themeCss({seeds: schemesFor('#2a6f97')});
  const diff = themeCss({seeds: schemesFor('#2a6f97')}, ':root', {diff: true});
  const n = s => s.split(';').filter(Boolean).length;
  assert.ok(n(diff) < n(full) / 2, `${n(diff)} of ${n(full)}`);
  assert.match(diff, /--x3-accent:/);
  assert.doesNotMatch(diff, /--x3-surface-1:/);
});

test('static generation: write theme CSS to disk, failing the build on contrast', () => {
  const dir = mkdtempSync(join(tmpdir(), 'x3-theme-'));
  try {
    const themes = {
      'tomo.css': {seeds: schemesFor('#c8581f')},
      'plume.css': {seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}},
      'midnight.css': {seeds: {bg: '#101820', accent: '#e9b949'}},
    };
    for (const [file, input] of Object.entries(themes)) {
      const t = deriveTheme(input);
      const reports = t.scheme === 'light-dark' ? [t.light.report, t.dark.report] : [t.report];
      assert.deepEqual(reports.flatMap(r => r.pairs.filter(p => !p.pass)), [], file);
      writeFileSync(join(dir, file), themeCss(input, '[data-theme="x"]'));
    }
    assert.deepEqual(readdirSync(dir).sort(), Object.keys(themes).sort());
    for (const file of Object.keys(themes)) {
      const text = readFileSync(join(dir, file), 'utf8');
      assert.ok(text.startsWith('[data-theme="x"]{color-scheme:'), file);
      assert.ok(text.endsWith('}'));
      assert.match(text, /--x3-accent-text:/);
      assert.equal(text, themeCss(themes[file], '[data-theme="x"]'), 'deterministic');
    }
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

test('DOM-free: sources touch no browser or runtime globals', () => {
  const dir = new URL('../../src/theme/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /\b(document|window|navigator|CSSStyleSheet|process|Bun|require)\b/, f);
    assert.doesNotMatch(src, /^\s*import .* from ['"](?!\.\/)/m, `${f} imports only siblings`);
  }
});

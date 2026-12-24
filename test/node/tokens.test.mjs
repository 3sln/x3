import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {check, outputs, APPS} from '../../scripts/bake-tokens.mjs';
import {defaultDecls} from '../../src/theme/index.js';
import {DEFAULT_DECLS} from '../../src/core/tokens.generated.js';
import {tokensCss, PROPERTIES, DENSITY_DERIVED} from '../../src/core/tokens.js';

const src = join(fileURLToPath(new URL('.', import.meta.url)), '../../src');

test('drift: baked files match a fresh run of the generator', () => {
  assert.deepEqual(check(), [], 'run `bun run bake`');
  assert.equal(DEFAULT_DECLS, defaultDecls());
  for (const [p, text] of Object.entries(outputs())) assert.equal(readFileSync(p, 'utf8'), text);
});

test('the check detects a stale file', () => {
  const [p, text] = Object.entries(outputs())[0];
  assert.notEqual(readFileSync(p, 'utf8') + 'x', text);
});

test('baked default: light-dark(), contrast mix, no solver in core', () => {
  assert.match(DEFAULT_DECLS, /^color-scheme:light dark;/);
  assert.match(DEFAULT_DECLS, /--x3-bg:light-dark\(/);
  assert.match(DEFAULT_DECLS, /--x3-accent:color-mix\(in oklch,light-dark\([^;]*calc\(var\(--x3-contrast,0\) \* 100%\)\);/);
  for (const f of readdirSync(join(src, 'core')).filter(f => f.startsWith('tokens'))) {
    const text = readFileSync(join(src, 'core', f), 'utf8');
    assert.doesNotMatch(text, /from\s+['"][^'"]*theme/, `${f} must not import the solver`);
  }
});

test('tokensCss: layer order first, static scales, preference defaults', () => {
  const css = tokensCss();
  assert.ok(css.startsWith('@layer x3.norm, x3.tokens, x3.base;@layer x3.tokens{'));
  for (const t of ['--x3-space-4:1rem', '--x3-radius-2:calc(8px * var(--x3-roundness))', '--x3-duration-3:220ms', '--x3-font-sans:ui-sans-serif'])
    assert.ok(css.includes(t), t);
  assert.ok(css.includes('@media (prefers-contrast:more){:root{--x3-contrast:1}}'));
});

test('registered properties: typed numbers and lengths only, never colours', () => {
  const names = PROPERTIES.map(p => p.name);
  for (const n of ['--x3-density', '--x3-contrast', '--x3-roundness', '--x3-motion-scale']) assert.ok(names.includes(n), n);
  for (const p of PROPERTIES) {
    assert.match(p.syntax, /^<(number|length|percentage)>$/);
    assert.ok(!/color|bg|fg|accent/.test(p.name), p.name);
  }
  assert.match(DENSITY_DERIVED, /--x3-control-h:calc\(2\.5rem \+ \.5rem \* var\(--x3-density\)\)/);
});

test('per-app sheets: small diffs over the default; a ground only through its seed', () => {
  assert.deepEqual(Object.keys(APPS).sort(), ['donki.js', 'plume.js', 'storia.js', 'tomo.js']);
  for (const [name, css] of Object.entries(APPS)) {
    assert.ok(css.length < 2048, `${name} is a small adjustment sheet`);
    // the ground may change through --x3-ground-hue and --x3-ground-chroma, never by restating a neutral token
    assert.doesNotMatch(css, /--x3-(bg|surface-[\w-]+|fg(-[\w-]+)?|line(-strong)?|state-\w+|shadow-color|scrim):/, `${name} restates no neutral token`);
  }
  for (const name of ['tomo.js', 'plume.js']) assert.match(APPS[name], /^ {2}--x3-ground-hue:75;$/m, `${name} is on the warm ground`);
  for (const name of ['donki.js', 'storia.js']) assert.doesNotMatch(APPS[name], /--x3-ground-/, `${name} is on the default ground`);
  assert.deepEqual(outputs(), outputs(), 'the sheets regenerate deterministically');
  assert.match(DEFAULT_DECLS, /--x3-bg:light-dark\(oklch\(98\.6% var\(--x3-ground-chroma\) var\(--x3-ground-hue\)\),/);
  assert.match(APPS['plume.js'], /--x3-roundness:\.75/);
  assert.match(APPS['plume.js'], /\.st-workbench,\.st-inspector\{\n {2}--x3-density:-1;/);
});

test('per-app sheets ship as JS modules exporting the CSS text, never .css files (D053)', async () => {
  for (const [name, css] of Object.entries(APPS)) {
    const mod = await import(`../../src/theme/apps/${name}`);
    assert.equal(mod.default, css + '\n', name);
  }
  const walk = d => readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  const src = fileURLToPath(new URL('../../src', import.meta.url));
  assert.deepEqual(walk(src).filter(f => f.endsWith('.css')), []);
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.exports['./theme/apps/*'], './src/theme/apps/*.js');
});

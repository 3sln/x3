// P5.65: component CSS never uses color-mix (a derived token does); the hover and touch helpers degrade without style queries.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {hover, touch, tokensCss} from '../../src/core/tokens.js';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
// Theme tokens may mix colours: the static token list, the baked theme and the generator.
const ALLOWED = /\/(core\/tokens(\.generated)?\.js|theme\/.*)$/;

test('no color-mix in component or core sheets outside the token files', () => {
  const root = new URL('../../src/', import.meta.url).pathname;
  const bad = walk(root).filter(f => f.endsWith('.js') && !ALLOWED.test(f) && /color-mix/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('the tokens the sheets use instead are defined', () => {
  const css = tokensCss();
  for (const t of ['--x3-tint', '--x3-underline', '--x3-fg-disabled', '--x3-inverse-hover']) assert.match(css, new RegExp(`${t}:color-mix`), t);
});

test('hover and touch: guarded by the style query where it parses, plain media otherwise', () => {
  assert.equal(hover('a{}', true), '@media (hover:hover){@container not style(--x3-input:touch){a{}}}');
  assert.equal(hover('a{}', false), '@media (hover:hover){a{}}', 'no style queries: hover styling stays');
  assert.equal(touch('a{}', undefined, true), '@media (pointer:coarse){a{}}@container style(--x3-input:touch){a{}}');
  assert.equal(touch('a{}', 'not (any-pointer:fine)', false), '@media not (any-pointer:fine){a{}}');
});

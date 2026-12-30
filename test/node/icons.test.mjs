import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join, dirname} from 'node:path';
import * as R from '../../src/core/icons-registry.js';
import {ssr} from '../../src/ssr/index.js';
import {CORE, GROUPS, LUCIDE, MATERIAL, LUCIDE_LAYERS} from '../../scripts/icons-data.mjs';
import {check, parseSvg, KEYS} from '../../scripts/bake-icons.mjs';
import lucide from '../../src/icons/lucide/core.js';
import materialSet from '../../src/icons/material/set.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

test('the generated icon files are up to date with the pinned vendor packages', () => {
  assert.deepEqual(check(), []);
});

test('the semantic vocabulary is 100 keys, every one mapped in both sets, in exactly one place', () => {
  assert.equal(KEYS.length, 100);
  assert.equal(new Set(KEYS).size, 100);
  assert.deepEqual(Object.keys(LUCIDE).sort(), [...KEYS].sort());
  assert.deepEqual(Object.keys(MATERIAL).sort(), [...KEYS].sort());
  assert.equal(CORE.length, 16);
});

test('lazy groups hold 10 to 25 icons (D038)', () => {
  for (const [id, keys] of Object.entries(GROUPS)) assert.ok(keys.length >= 10 && keys.length <= 25, `${id}: ${keys.length}`);
});

test('layer annotations point at real shapes and use the shared vocabulary', async () => {
  for (const [key, layers] of Object.entries(LUCIDE_LAYERS)) {
    const group = Object.entries(GROUPS).find(([, ks]) => ks.includes(key))?.[0];
    const glyph = group ? (await import(`../../src/icons/lucide/${group}.js`)).default[key] : lucide.glyphs[key];
    for (const [i, cls] of Object.entries(layers)) {
      assert.ok(glyph.nodes[i], `${key}[${i}]`);
      for (const c of cls.split(' ')) assert.ok(R.LAYERS.includes(c), c);
    }
  }
});

test('parseSvg reads shapes and ignores the wrapper', () => {
  const nodes = parseSvg('<!-- c --><svg class="a" viewBox="0 0 24 24"><path d="M1 1" /><circle cx="2" cy="3" r="4"/></svg>');
  assert.deepEqual(nodes, [['path', {d: 'M1 1'}], ['circle', {cx: '2', cy: '3', r: '4'}]]);
});

test('the core set ships only the core glyphs; everything else is a lazy shard with a static import', () => {
  assert.deepEqual(Object.keys(lucide.glyphs).sort(), [...CORE].sort());
  const shardKeys = Object.values(lucide.shards).flatMap(s => s.keys);
  assert.equal(shardKeys.length, 84);
  assert.deepEqual(Object.keys(lucide.shards), Object.keys(GROUPS));
  const text = readFileSync(join(root, 'src/icons/lucide/core.js'), 'utf8');
  for (const id of Object.keys(GROUPS)) assert.ok(text.includes(`import('./${id}.js')`), id);
  assert.ok(!/import\(\s*[^'"\s]/.test(text), 'every import() specifier is a string literal');
});

test('licences ship with the package: ISC, Apache-2.0 and the notice of changes', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.files.includes('LICENSES'));
  for (const f of ['lucide-ISC.txt', 'material-symbols-Apache-2.0.txt', 'NOTICE.txt']) assert.ok(existsSync(join(root, 'LICENSES', f)), f);
  assert.match(readFileSync(join(root, 'LICENSES/lucide-ISC.txt'), 'utf8'), /ISC License/);
  assert.match(readFileSync(join(root, 'LICENSES/material-symbols-Apache-2.0.txt'), 'utf8'), /Apache License/);
  assert.match(readFileSync(join(root, 'LICENSES/NOTICE.txt'), 'utf8'), /renamed to semantic keys/);
});

test('pin catalogues: the semantic glyphs by default, every Lucide icon behind an opt-in entry', async () => {
  const idx = (await import('../../src/icons/lucide/catalogue.js')).default;
  const all = (await import('../../src/icons/lucide/catalogue-all.js')).default;
  assert.ok(Object.keys(all).length > 2000);
  assert.equal(readdirSync(join(root, 'src/icons/lucide/cat')).length, Object.keys(all).length);
  for (const v of Object.values(LUCIDE)) assert.ok(v in idx && v in all, v);
  assert.ok(Object.keys(idx).length <= 100);
  assert.ok(!('zap' in idx) && 'zap' in all);
  for (const v of Object.values(MATERIAL)) assert.ok(v in materialSet.catalogue, v);
  // core never references the full index, so a bundler adds no per-icon chunks unless asked
  assert.ok(!readFileSync(join(root, 'src/icons/lucide/core.js'), 'utf8').includes('catalogue-all'));
});

// ---- registry: resolution, chain, fallback, pins, loading ----

const fake = (calls, name, glyphs, ms = 0) => ({
  metrics: {paint: 'fill', viewBox: '0 0 10 10'},
  shards: {all: {keys: Object.keys(glyphs), load: () => { calls.push(name); return new Promise(r => setTimeout(() => r(glyphs), ms)); }}},
  catalogue: {thing: () => Promise.resolve({nodes: [['path', {d: 'M0 0'}]]})},
});

test('chainOf: parses the custom property, dedupes and always appends Lucide last', () => {
  assert.deepEqual(R.chainOf(''), ['lucide']);
  assert.deepEqual(R.chainOf(' brand , "material" ,brand'), ['brand', 'material', 'lucide']);
  assert.deepEqual(R.chainOf('lucide, a'), ['a', 'lucide']);
  assert.deepEqual(R.chainOf(['a', 'b']), ['a', 'b', 'lucide']);
});

test('core glyphs are synchronous; shards lazy-load once and dedupe', async () => {
  assert.equal(R.status('close'), 'ready');
  assert.equal(R.status('play'), 'pending');
  assert.equal(R.status('not-a-key'), 'unknown');
  const a = R.preload(['play', 'pause']), b = R.preload('media');
  const [ra, rb] = await Promise.all([a, b]);
  assert.deepEqual(ra.failed, []);
  assert.deepEqual(ra.loaded, ['media']);
  assert.deepEqual(rb.loaded, ['media']);
  assert.equal(R.status('play'), 'ready');
  assert.equal(R.resolve('play').glyph.layers[0], 'solid');
});

test('per-key fallback: a set without the key falls through to Lucide, then unknown', async () => {
  const calls = [];
  R.registerSet('t-partial', fake(calls, 'p', {play: {nodes: [['path', {d: 'M1'}]]}}, 5));
  // The set HAS "play" but has not loaded: the icon stays pending rather than showing Lucide's.
  assert.equal(R.resolve('play', ['t-partial', 'lucide']).kind, 'pending');
  assert.equal(R.resolve('play', ['t-partial', 'lucide']).set.name, 't-partial');
  await R.preload('play', {sets: ['t-partial']});
  assert.equal(R.resolve('play', ['t-partial', 'lucide']).set.name, 't-partial');
  // The set lacks "pause": Lucide answers.
  assert.equal(R.resolve('pause', ['t-partial', 'lucide']).set.name, 'lucide');
  assert.equal(R.resolve('nope', ['t-partial', 'lucide']).kind, 'unknown');
  assert.equal(calls.length, 1);
});

test('an unregistered set in the chain is skipped, with one warning when dev is on', () => {
  const warn = console.warn, seen = [];
  console.warn = m => seen.push(m);
  try {
    assert.equal(R.resolve('close', ['ghost-set', 'lucide']).set.name, 'lucide');
    assert.equal(seen.length, 0, 'silent without dev');
    for (let i = 0; i < 3; i++) assert.equal(R.resolve('close', ['ghost-set', 'lucide'], true).set.name, 'lucide');
  } finally { console.warn = warn; }
  assert.equal(seen.filter(m => m.includes('ghost-set')).length, 1);
});

test('define() wins over every set and a later shard never overwrites it', async () => {
  R.define('t-key', '<path d="M2 2"/>');
  R.registerSet('t-over', {glyphs: {'t-key': {nodes: [['path', {d: 'M9'}]]}}});
  assert.equal(R.resolve('t-key', ['t-over', 'lucide']).glyph.nodes, '<path d="M2 2"/>');
  R.define('t-key2', 'M3 3', {0: 'accent'});
  assert.deepEqual(R.resolve('t-key2').glyph, {nodes: [['path', {d: 'M3 3'}]], layers: {0: 'accent'}});
});

test('pins read one catalogue, bypass the chain and overrides, and report unknown names and sets', async () => {
  R.define('close', '<path d="M0 0"/>'); // an override must not affect a pin
  const r = R.resolve('lucide:x');
  assert.equal(r.kind, 'pending'); // the catalogue index loads lazily
  assert.equal(r.pinned, true);
  const {loaded} = await R.preload(['lucide:x']);
  assert.deepEqual(loaded, ['lucide:x']);
  assert.equal(R.resolve('lucide:x').kind, 'ready');
  assert.equal(R.resolve('lucide:x').glyph.nodes.length, 2);
  assert.equal(R.resolve('lucide:not-an-icon').reason, 'unknown');
  assert.equal(R.resolve('lucide:zap').reason, 'unknown'); // not behind a semantic key: needs the opt-in entry
  await import('../../src/icons/lucide/all.js');
  assert.equal(R.resolve('lucide:zap').kind, 'pending');
  await R.preload(['lucide:zap']);
  assert.equal(R.resolve('lucide:zap').kind, 'ready');
  assert.equal(R.resolve('lucide:x').kind, 'ready'); // glyphs already loaded stay
  assert.equal(R.resolve('nowhere:x').reason, 'unknown-set');
  R.registerSet('t-pins', fake([], 'p', {}));
  assert.equal(R.resolve('t-pins:thing').kind, 'pending');
  await R.preload('t-pins:thing');
  assert.equal(R.resolve('t-pins:thing', ['lucide']).kind, 'ready');
  assert.equal(R.resolve('t-pins:missing').reason, 'unknown');
});

test('a failing shard reports failed, is retried on the next preload and recovers', async () => {
  let fail = true;
  R.registerSet('t-flaky', {shards: {s: {keys: ['t-flaky-a'], load: async () => { if (fail) throw new Error('offline'); return {'t-flaky-a': 'M1 1'}; }}}});
  assert.deepEqual((await R.preload(['t-flaky-a'], {sets: ['t-flaky']})).failed, ['t-flaky/s']);
  assert.equal(R.resolve('t-flaky-a', ['t-flaky']).kind, 'error');
  fail = false;
  assert.deepEqual((await R.preload(['t-flaky-a'], {sets: ['t-flaky']})).loaded, ['t-flaky/s']);
  assert.equal(R.resolve('t-flaky-a', ['t-flaky']).kind, 'ready');
});

test('registerShard extends a set', async () => {
  R.registerShard('t-extra', {keys: ['t-extra-k'], load: async () => ({'t-extra-k': 'M5 5'})});
  assert.equal(R.status('t-extra-k'), 'pending');
  await R.preload('t-extra');
  assert.equal(R.status('t-extra-k'), 'ready');
});

// ---- Material ----

test('the optional Material set registers as "material" with fill metrics, and its glyphs resolve', async () => {
  await import('../../src/icons/material/index.js');
  const set = R.getSet('material');
  assert.equal(set.metrics.paint, 'fill');
  assert.equal(set.metrics.viewBox, '0 -960 960 960');
  assert.equal(R.resolve('bell', ['material']).kind, 'pending'); // nothing loaded at registration
  await R.preload(['bell'], {sets: ['material']});
  const g = R.resolve('bell', ['material']);
  assert.equal(g.set.name, 'material');
  assert.match(g.glyph.nodes[0][1].d, /^M/);
  await R.preload(['material:notifications_off']);
  assert.equal(R.resolve('material:notifications_off').kind, 'ready');
});

// ---- ssr ----

test('ssr.iconSvg renders core glyphs, labels, sizes and the chain explicitly', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  const svg = ssr.iconSvg('close', {label: 'Close', size: '2rem'});
  assert.match(svg, /^<svg class="x3-icon" viewBox="0 0 24 24" data-paint="stroke" style="--x3-icon-size:2rem" role="img" aria-label="Close">/);
  assert.match(ssr.iconSvg('close'), /aria-hidden="true"/);
  await ssr.loadIcons(['play', 'bell'], {sets: ['material']});
  assert.match(ssr.iconSvg('play'), /class="solid"/); // Lucide's layer annotation survives
  const m = ssr.iconSvg('bell', {sets: ['material']});
  assert.match(m, /viewBox="0 -960 960 960" data-paint="fill" style="transform:translateY\(0em\) scale\(0.92\)"/);
});

test('ssr.iconSvg: an unknown key renders the missing glyph and warns once', () => {
  const warn = console.warn, seen = [];
  console.warn = m => seen.push(m);
  let svg;
  try { svg = ssr.iconSvg('nonsense-key'); ssr.iconSvg('nonsense-key'); } finally { console.warn = warn; }
  assert.match(svg, /stroke-dasharray/);
  assert.equal(seen.length, 1);
});

test('ssr.iconPreloads emits modulepreload links for the shards and pin modules a page hydrates', () => {
  const html = ssr.iconPreloads(['close', 'pause', 'lucide:x', 'not-a-key'], {base: '/p/'});
  assert.ok(html.includes('<link rel="modulepreload" href="/p/lucide/media.js">'));
  assert.ok(html.includes('href="/p/lucide/cat/x.js"'));
  assert.ok(!html.includes('core.js') && !html.includes('close'));
  assert.equal(ssr.iconPreloads(['close']), '');
});

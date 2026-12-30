// Every x3 shadow root adopts exactly the granular sheets it renders, each `sheet` called with that root, named where the
// root is made, in the order they cascade (D611). There is no shared bundle: no `ui.css`, `ui.sheet` or `ui.componentSheet`.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import * as core from '../../src/core/sheets.js';

const src = new URL('../../src/', import.meta.url).pathname;
const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });
const all = files(src).map(p => [p.slice(src.length), readFileSync(p, 'utf8')]);
const ORDER = core.SHEETS.map(s => Object.keys(core).find(k => core[k] === s)); // the exported names, in cascade order

// each root's core sheets, in order (its own sheets follow them)
const ROOTS = {
  'core/tooltip.js': ['norm'],
  'core/commands.js': ['norm', 'kbd'], // <x3-command-keybinding>
  'core/popover.js': ['norm', 'focus', 'grip'], // <x3-popover>, <x3-menu>
  'core/preferences-view.js': ['norm', 'states', 'focus', 'buttons', 'switches', 'fields', 'hidden'],
  'compositions/select/index.js': ['norm', 'states', 'focus', 'fields', 'hidden'],
  'compositions/toast/index.js': ['norm'],
  'compositions/nook/frame.js': ['norm', 'states', 'focus', 'kbd', 'buttons', 'switches', 'fields', 'hidden', 'menu'],
  'compositions/zoom/index.js': ['focus'],
  'compositions/toolbar/index.js': ['norm', 'states', 'focus', 'kbd', 'buttons', 'hidden', 'menu'],
  'compositions/table/index.js': ['norm', 'density', 'states', 'focus', 'buttons', 'fields', 'hidden', 'menu'],
  'compositions/tour/index.js': ['norm', 'focus', 'buttons', 'hidden'],
  'compositions/keymap/hints.js': ['norm'],
  'compositions/keymap/view.js': ['norm', 'states', 'focus', 'kbd', 'buttons', 'fields', 'details', 'hidden'],
  'compositions/pick/shell.js': ['norm', 'states', 'focus', 'kbd', 'buttons', 'switches', 'fields', 'details', 'surfaces', 'grip', 'hidden'], // its <dialog>
};
// the core sheets an adopted list names: `x3Buttons(r)`, `x3Norm(tip.shadowRoot)`, ... (x3's own modules import core's
// sheets with an `x3` prefix, `import {focus as x3Focus}`, so a local `focus` or `menu` never shadows one)
const unprefix = n => n[2].toLowerCase() + n.slice(3);
const lists = text => [...text.matchAll(/(?:adoptedStyleSheets = |\.adopt\()\[([^\]]*)\]/g)]
  .map(m => [...m[1].matchAll(/\b(x3[A-Z]\w*)\(/g)].map(x => unprefix(x[1])).filter(n => ORDER.includes(n)));

test('x3\'s modules import core\'s sheets by name with the x3 prefix (a namespace import costs interop code in a bundle)', () => {
  for (const [p, t] of all) {
    assert.ok(!/import \* as \w+ from '[^']*sheets\.js'/.test(t), p);
    for (const m of t.matchAll(/import \{([^}]*)\} from '[^']*core\/sheets\.js'/g)) {
      for (const part of m[1].split(',').map(x => x.trim())) assert.match(part, /^(\w+) as x3[A-Z]\w*$|^SHEETS$|^styleText as \w+$/, `${p}: ${part}`);
    }
  }
});

test('core exports one sheet per concern, in cascade order', () => {
  assert.deepEqual(ORDER, ['norm', 'density', 'page', 'states', 'focus', 'kbd', 'prose', 'buttons', 'switches', 'fileDrop', 'fields', 'details',
    'surfaces', 'grip', 'icons', 'hidden', 'menu']);
});

test('the reset is the x3.norm layer; every other core sheet is one x3.base block, after the layer order', () => {
  const LAYERS = '@layer x3.norm, x3.tokens, x3.base;';
  assert.ok(core.norm.css.startsWith(LAYERS + '@layer x3.norm{'));
  for (const n of ORDER.slice(1)) {
    const t = core[n].css;
    assert.ok(t.startsWith(LAYERS + '@layer x3.base{') && t.endsWith('}'), n);
    assert.equal(t.split('@layer x3.base{').length, 2, `${n}: one block`);
  }
});

test('no shared bundle: nothing names ui.css, ui.sheet, ui.componentSheet or a registered sheet', () => {
  assert.deepEqual(all.filter(([, t]) => /\bui\??\.(css|sheet|componentSheet)\b|\bcss\.(shadow|base)\b|registerSheet/.test(t)).map(([p]) => p), []);
});

test('each x3 shadow root adopts exactly its own list of core sheets', () => {
  for (const [file, want] of Object.entries(ROOTS)) {
    const got = lists(all.find(([p]) => p === file)[1]).filter(l => l.length);
    assert.deepEqual(got, [want], file);
  }
});

test('the tooltip, the toast and the keymap hints adopt no role, menu or field sheet', () => {
  for (const f of ['core/tooltip.js', 'compositions/toast/index.js', 'compositions/keymap/hints.js']) {
    for (const n of ['buttons', 'menu', 'fields', 'switches', 'kbd']) assert.ok(!ROOTS[f].includes(n), `${f}: ${n}`);
  }
});

test('every list that names core sheets names them in the order they cascade (SHEETS)', () => {
  for (const [p, t] of all) {
    for (const l of lists(t)) {
      const at = l.map(n => ORDER.indexOf(n));
      assert.deepEqual(at, [...at].sort((a, b) => a - b), `${p}: ${l.join(', ')}`);
    }
  }
});

test('every root that adopts a core sheet is listed here', () => {
  assert.deepEqual(all.filter(([p, t]) => lists(t).some(l => l.length) && !ROOTS[p]).map(([p]) => p), []);
});

test('every sheet is made once, at module level, never per call (no ad-hoc caches of constructed sheets)', () => {
  const ad = all.filter(([p, t]) => p !== 'core/sheet.js' && /new \w+\.CSSStyleSheet\(|\.replaceSync\(/.test(t)).map(([p]) => p);
  assert.deepEqual(ad, []);
});

test('a bundle carries only the sheets it adopts: the page kit has the popover\'s and the toast\'s, not the role, field or menu sheets', async t => {
  const {execFileSync} = await import('node:child_process'), {mkdirSync, mkdtempSync, rmSync, writeFileSync, readdirSync} = await import('node:fs');
  try { execFileSync('bun', ['--version'], {stdio: 'ignore'}); } catch { t.skip('bun is not installed'); return; }
  const scratch = new URL('../../.scratch/', import.meta.url).pathname;
  mkdirSync(scratch, {recursive: true});
  const dir = mkdtempSync(join(scratch, 'sheets-'));
  try {
    const entry = join(dir, 'entry.js');
    writeFileSync(entry, `import {page} from ${JSON.stringify(join(src, 'page/index.js'))}; globalThis.x = page;`);
    execFileSync('bun', ['build', entry, '--target=browser', '--minify', '--outdir', join(dir, 'out')], {stdio: 'ignore'});
    const out = readdirSync(join(dir, 'out')).map(f => readFileSync(join(dir, 'out', f), 'utf8')).join('\n');
    for (const s of ['.x3-grip', ':focus-visible', 'box-sizing:border-box']) assert.ok(out.includes(s), `has ${s}`);
    for (const s of ['.x3-file-drop', '.x3-prose', 'x3-menu[grid]', '.x3-stepper', ':where(.x3-primary){background-color', '[role=switch]:is(button,input)'])
      assert.ok(!out.includes(s), `no ${s}`);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

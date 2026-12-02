import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommands} from '../../src/spine/commands.js';
import {createContext} from '../../src/spine/context.js';
import {createKeys} from '../../src/spine/keys.js';
import {DEV} from '#dev';

// No DOM: the registry runs against a fresh context and a recording stand-in for ui.keys
// (plus one test against the real createKeys, which touches the document only on first dispatch).
const tick = () => new Promise(r => setTimeout(r, 0));
function make(extra = {}) {
  const context = createContext({window: {}});
  const bound = new Map(); // what ui.keys would hold
  const keys = Object.assign(new EventTarget(), {
    isMac: false,
    bind(def) { bound.set(def.id, def); return () => { if (bound.get(def.id) === def) bound.delete(def.id); }; },
    keysOf: id => bound.get(id)?.keys ?? [],
    format: k => k,
  });
  const c = createCommands({context, keys, i18n: null, ...extra});
  return {c, context, keys, bound};
}
const count = (c, type) => { const n = {n: 0}; c.addEventListener(type, () => n.n++); return n; };

test('the real ui.keys accepts the bindings (default keys, remappable)', () => {
  const context = createContext({window: {}});
  const doc = {addEventListener() {}, removeEventListener() {}};
  const keys = createKeys({context, platform: false, window: {document: doc, addEventListener() {}, removeEventListener() {}, navigator: {}}});
  const c = createCommands({context, keys, i18n: null});
  c.register({name: 'a', keys: ['Mod+B']});
  assert.deepEqual(keys.keysOf('a'), ['Mod+B']);
  keys.remap('a', ['Mod+J']);
  assert.deepEqual(keys.keysOf('a'), ['Mod+J']);
  c.dispose();
  keys.dispose();
});

test('review bug 1: removing a duplicate pops back to the survivor, not to nothing', async () => {
  const {c} = make();
  const a = c.register({name: 'x', label: 'A', run: () => 'a'});
  const b = c.register({name: 'x', label: 'B', run: () => 'b'});
  assert.equal(c.get('x').label, 'B');
  assert.equal(c.depth('x'), 2);
  b();
  assert.equal(c.has('x'), true);
  assert.equal(c.get('x').label, 'A');
  assert.equal((await c.invoke('x')).result, 'a');
  a();
  assert.equal(c.has('x'), false);
  assert.deepEqual(await c.invoke('x'), {ok: false, why: 'unknown command'});
});

test('removing the OLDER duplicate leaves the newest live, and a double dispose is harmless', () => {
  const {c} = make();
  const a = c.register({name: 'x', label: 'A'});
  c.register({name: 'x', label: 'B'});
  a();
  a();
  assert.equal(c.get('x').label, 'B');
  assert.equal(c.depth('x'), 1);
});

test('registering the same def object again is a refcount, not a second entry', () => {
  const {c} = make();
  const def = {name: 'x', label: 'A'};
  const one = c.register(def), two = c.register(def);
  assert.equal(c.depth('x'), 1);
  one();
  assert.equal(c.has('x'), true);
  two();
  assert.equal(c.has('x'), false);
});

test('keys follow the live registration; the survivor gets its default keys back', () => {
  const {c, bound} = make();
  const a = c.register({name: 'x', keys: ['A']});
  const b = c.register({name: 'x', keys: ['B']});
  assert.deepEqual(bound.get('x').keys, ['B']);
  b();
  assert.deepEqual(bound.get('x').keys, ['A']);
  a();
  assert.equal(bound.has('x'), false);
});

test('review bug 6: update() patches in place: a change, never a registry event, same stack slot', async () => {
  const {c} = make();
  const reg = count(c, 'registry'), chg = count(c, 'change');
  const a = c.register({name: 'x', label: 'one'});
  c.register({name: 'x', label: 'top'});
  await tick();
  reg.n = 0;
  chg.n = 0;
  a.update({label: 'two'}); // not live: stays under the newest
  await tick();
  assert.equal(c.get('x').label, 'top');
  assert.equal(c.depth('x'), 2);
  assert.equal(reg.n, 0);
  assert.equal(chg.n, 1);
});

test('state: labels are functions (re-read), toggle value, choice options, disabled with reason', () => {
  const {c} = make();
  let n = 0, on = false;
  c.register({name: 't', kind: 'toggle', label: () => `L${++n}`, value: () => on});
  c.register({name: 'c', kind: 'choice', value: 'b', options: [{value: 'a', label: 'A'}, {value: 'b', label: 'B'}]});
  c.register({name: 'd', disabled: true, unavailable: 'Start a book first'});
  c.register({name: 'e', disabled: () => 'off for now'});
  const first = Number(c.get('t').label.slice(1));
  assert.equal(c.get('t').label, `L${first + 1}`);
  assert.equal(c.get('t').checked, false);
  on = true;
  assert.equal(c.get('t').checked, true);
  assert.equal(c.get('c').options.length, 2);
  assert.deepEqual([c.get('d').enabled, c.get('d').unavailable], [false, 'Start a book first']);
  assert.equal(c.get('e').unavailable, 'off for now');
});

test('when comes from context, with the missing labels as the reason', async () => {
  const {c, context} = make();
  context.define('player.visible', {label: 'Player is showing'});
  c.register({name: 'p', when: 'player.visible'});
  c.register({name: 'q', when: 'player.visible', unavailable: 'Start a book first'});
  assert.equal(c.get('p').enabled, false);
  assert.equal(c.get('p').unavailable, 'needs: Player is showing');
  assert.equal(c.get('q').unavailable, 'Start a book first');
  const refused = [];
  c.addEventListener('refused', e => refused.push(e.detail.name));
  assert.equal((await c.invoke('p')).ok, false);
  assert.deepEqual(refused, ['p']);
  const chg = count(c, 'change');
  context.set('player.visible');
  await tick();
  assert.equal(chg.n, 1); // context changes repaint
  assert.equal(c.get('p').enabled, true);
  assert.equal((await c.invoke('p')).ok, true);
});

test('invoke: toggle flips, string payloads coerce, range clamps, choice matches by string', async () => {
  const {c} = make();
  const got = [];
  let on = false;
  c.register({name: 't', kind: 'toggle', value: () => on, run: (v, m) => { on = v; got.push([v, m.previous]); }});
  c.register({name: 'r', kind: 'range', min: 0, max: 10, run: v => { got.push(v); }});
  c.register({name: 'c', kind: 'choice', options: [{value: 1}, {value: 2}], run: v => { got.push(v); }});
  await c.invoke('t');
  await c.invoke('t');
  await c.invoke('t', 'false');
  await c.invoke('t', 'on');
  await c.invoke('r', '99');
  await c.invoke('r', -5);
  await c.invoke('c', '2');
  assert.deepEqual(got, [[true, false], [false, true], [false, false], [true, false], 10, 0, 2]);
});

test('invoke reports errors without throwing', async () => {
  const {c} = make();
  const orig = console.error;
  console.error = () => {};
  const errs = [];
  c.addEventListener('error', e => errs.push(e.detail.name));
  c.register({name: 'boom', run: () => { throw new Error('no'); }});
  const r = await c.invoke('boom');
  console.error = orig;
  assert.equal(r.ok, false);
  assert.deepEqual(errs, ['boom']);
});

test('change events coalesce per microtask burst; registry fires only for names', async () => {
  const {c} = make();
  const reg = count(c, 'registry'), chg = count(c, 'change');
  const a = c.register({name: 'a'});
  c.register({name: 'b'});
  c.changed();
  c.changed();
  await tick();
  assert.deepEqual([reg.n, chg.n], [1, 1]);
  a();
  await tick();
  assert.deepEqual([reg.n, chg.n], [2, 2]);
});

test('invalid definitions throw; kind go folds into do', () => {
  const {c} = make();
  assert.throws(() => c.register({}), /name required/);
  assert.throws(() => c.register({name: 'x', kind: 'nope'}), /kind must be/);
  c.register({name: 'g', kind: 'go'});
  assert.equal(c.get('g').kind, 'do');
});

test('asSource lists only listed commands with labels and memoises per change', async () => {
  const {c} = make();
  c.register({name: 'a', label: 'Alpha', aliases: ['first']});
  c.register({name: 'b', label: 'Hidden', listed: false});
  c.register({name: 'c'});
  const src = c.asSource();
  const d1 = src.documents();
  assert.deepEqual(d1.map(d => d.id), ['a']);
  assert.match(d1[0].keywords, /first/);
  assert.equal(src.documents(), d1);
  await tick();
  c.register({name: 'd', label: 'Delta'});
  await tick();
  assert.deepEqual(src.documents().map(d => d.id), ['a', 'd']);
});

test('a layer rule: under a modal, only commands of that layer (or inLayer) are available', () => {
  const dialog = {contains: () => false}, other = {contains: () => false};
  const layers = Object.assign(new EventTarget(), {
    topModal: {el: dialog, container: dialog, modal: true},
    all: [{el: dialog, container: dialog, modal: true}],
    isSurface: () => false,
  });
  const {c} = make({layers});
  c.register({name: 'app'});
  c.register({name: 'mine'}, {layer: dialog});
  c.register({name: 'elsewhere'}, {layer: other});
  c.register({name: 'always', inLayer: true});
  assert.deepEqual(['app', 'mine', 'elsewhere', 'always'].map(n => c.get(n).enabled), [false, true, false, true]);
  assert.equal(c.get('app').suspended, true);
  assert.deepEqual(c.list().map(s => s.name), ['mine', 'always']);
});

test('a command registered for a layer is unavailable (with a reason) while that layer is closed', () => {
  const dialog = {contains: () => false};
  let open = false;
  const layers = Object.defineProperties(new EventTarget(), {
    topModal: {get: () => (open ? {el: dialog, container: dialog, modal: true} : null)},
    all: {get: () => (open ? [{el: dialog, container: dialog, modal: true}] : [])},
    isSurface: {value: () => false},
  });
  const {c, bound} = make({layers});
  c.register({name: 'app'});
  c.register({name: 'mine', keys: ['Mod+S']}, {layer: dialog});
  assert.equal(c.get('mine').enabled, false);
  assert.equal(c.get('mine').unavailable, 'its dialog is closed');
  assert.equal(c.get('mine').suspended, true);
  assert.deepEqual(c.list().map(s => s.name), ['app'], 'the palette and search do not list it');
  assert.equal(bound.get('mine').enabled(), false, 'its keys do not run');
  open = true;
  assert.equal(c.get('mine').enabled, true);
  assert.equal(bound.get('mine').enabled(), true);
  assert.deepEqual(c.list().map(s => s.name), ['mine']);
});

test('without keys: no shortcuts; without context: `when` is ignored (development warns)', async () => {
  const warn = console.warn, said = [];
  console.warn = m => said.push(String(m));
  try {
    const c = createCommands({i18n: null});
    c.register({name: 'a', keys: ['Mod+B'], when: 'editor.focused'});
    const s = c.get('a');
    assert.equal(s.enabled, true, '`when` has no context to read');
    assert.deepEqual([s.keys, s.display, s.whenLabels], [[], [], ['editor.focused']]);
    assert.equal(c.keys, null);
    assert.equal(c.context, null);
    assert.equal((await c.invoke('a')).ok, true);
    if (DEV) assert.ok(said.some(m => /`when` is ignored/.test(m)), 'development warns');
  } finally { console.warn = warn; }
});

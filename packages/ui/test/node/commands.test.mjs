import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommands} from '../../src/command-system/commands.js';
import {createFlags, all, not} from '../../src/command-system/app-context-flags.js';
import {cell, derive} from '../../src/internal/cells.js';
import {createKeys} from '../../src/command-system/key-bindings.js';
import {DEV} from '#dev';

// No DOM: the registry runs against a fresh flags and a recording stand-in for ui.keys
// (plus one test against the real createKeys, which touches the document only on first dispatch).
const tick = () => new Promise(r => setTimeout(r, 0));
function make(extra = {}) {
  const flags = createFlags({window: {}});
  const bound = new Map(); // what ui.keys would hold
  const keys = Object.assign(new EventTarget(), {
    isMac: false,
    bind(def) { bound.set(def.id, def); return () => { if (bound.get(def.id) === def) bound.delete(def.id); }; },
    keysOf: id => bound.get(id)?.keys ?? [],
    format: k => k,
    provide(p) { this.src = p; return () => {}; }, // the command source records read labels and availability from
  });
  const c = createCommands({flags, bindings: keys, i18n: null, ...extra});
  return {c, flags, keys, bound};
}
const count = (c, type) => { const n = {n: 0}; c.addEventListener(type, () => n.n++); return n; };

test('the real ui.keys accepts the bindings (default keys, remappable)', () => {
  const flags = createFlags({window: {}});
  const doc = {addEventListener() {}, removeEventListener() {}};
  const keys = createKeys({platform: false, window: {document: doc, addEventListener() {}, removeEventListener() {}, navigator: {}}});
  const c = createCommands({flags, bindings: keys, i18n: null});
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

// A foreign cell (any library's) that counts its listeners, to prove the registry lets go.
function counted(initial) {
  const c = cell(initial);
  let n = 0;
  const on = c.onDirty;
  c.onDirty = fn => { n++; const off = on(fn); let live = true; return () => { if (live) { live = false; n--; off(); } }; };
  return Object.defineProperty(c, 'listeners', {get: () => n});
}

test('state: presentation fields are cells or constants (a label cell is presentation, not state); disabled with reason', () => {
  const {c} = make();
  const on = cell(false), label = derive([on], p => (p ? 'Pause' : 'Play'));
  c.register({name: 't', label});
  c.register({name: 'd', disabled: true, unavailable: 'Start a book first'});
  c.register({name: 'e', disabled: cell('off for now')});
  c.register({name: 'n', current: cell(true), icon: derive([on], v => (v ? 'pause' : 'play'))});
  assert.equal(c.get('t').label, 'Play');
  on.setValue(true);
  assert.equal(c.get('t').label, 'Pause');
  assert.equal(c.get('n').icon, 'pause');
  assert.equal(c.get('n').current, true);
  for (const k of ['kind', 'value', 'checked', 'options', 'min', 'max']) assert.equal(k in c.get('t'), false, `no ${k}: a command holds no value`);
  assert.deepEqual([c.get('d').enabled, c.get('d').unavailable], [false, 'Start a book first']);
  assert.equal(c.get('e').unavailable, 'off for now');
});

test('a function where a cell belongs is refused in development', { skip: !DEV }, () => {
  const {c} = make();
  assert.throws(() => c.register({name: 'f', label: () => 'x'}), /`label` takes a cell or a constant/);
  assert.throws(() => c.register({name: 'g', description: () => 'x'}), /`description` takes a cell/);
  assert.throws(() => c.register({name: 'w', when: 'a.focused'}), /`when` takes a Cell<boolean>/);
});

test('a cell firing repaints: one change per burst, however many cells fire', async () => {
  const {c} = make();
  const a = cell(1), b = cell(2);
  c.register({name: 'x', label: a, description: b});
  c.register({name: 'y', label: a});
  await tick();
  const chg = count(c, 'change'), reg = count(c, 'registry');
  a.setValue(5); b.setValue(6); a.setValue(7);
  await tick();
  assert.deepEqual([chg.n, reg.n], [1, 0], 'state, not names');
  assert.equal(c.get('x').label, 7);
});

test('the registry subscribes while registered and lets go on dispose, update and registry dispose', async () => {
  const {c} = make();
  const a = counted('A'), b = counted(true), d = counted(false);
  const offA = c.register({name: 'x', label: a, description: b});
  c.register({name: 'x', label: a}); // stacked: subscribed too, so popping back needs no resubscribe
  assert.equal(a.listeners, 2);
  assert.equal(b.listeners, 1);
  offA.update({description: d});
  assert.equal(b.listeners, 0, 'update drops the replaced cell');
  assert.equal(d.listeners, 1);
  offA();
  assert.equal(a.listeners, 1);
  assert.equal(d.listeners, 0);
  const e = counted(1);
  c.register({name: 'y', disabled: e, when: e});
  assert.equal(e.listeners, 2);
  c.dispose();
  assert.deepEqual([a.listeners, e.listeners], [0, 0], 'dispose releases every cell');
  await tick(); // the repaint register('y') queued
  const chg = count(c, 'change');
  a.setValue('B');
  await tick();
  assert.equal(chg.n, 0);
});

test('a cell with no value yet: unavailable, "Loading…", and it does not run', async () => {
  const {c} = make();
  let has = false, ran = 0;
  const src = cell(0);
  const lazy = {onDirty: src.onDirty, getValue: () => src.getValue(), hasValue: () => has};
  c.register({name: 'l', label: 'Sync', description: lazy, run: () => ran++});
  const s = c.get('l');
  assert.deepEqual([s.enabled, s.loading, s.unavailable], [false, true, 'Loading…']);
  assert.equal((await c.invoke('l')).ok, false);
  assert.equal(ran, 0);
  const chg = count(c, 'change');
  has = true; src.setValue(1);
  await tick();
  assert.equal(chg.n, 1, 'the cell becoming ready repaints');
  assert.deepEqual([c.get('l').enabled, c.get('l').loading, c.get('l').description], [true, false, 1]);
});

test('a throwing cell: unavailable with an error reason, reported once through `error`', async () => {
  const {c} = make();
  const src = cell(0);
  let boom = new Error('store down');
  const bad = {onDirty: src.onDirty, getValue: () => { if (boom) throw boom; return 'ok'; }, hasValue: () => true};
  const errs = [];
  c.addEventListener('error', e => errs.push([e.detail.name, e.detail.error.message]));
  c.register({name: 'b', label: bad, run() {}});
  c.get('b'); c.get('b');
  const s = c.get('b');
  assert.deepEqual([s.enabled, s.unavailable], [false, 'Something went wrong']);
  assert.equal((await c.invoke('b')).ok, false);
  await tick();
  assert.deepEqual(errs, [['b', 'store down']], 'once per failure, not per read');
  boom = null; src.setValue(1);
  assert.equal(c.get('b').enabled, true);
  boom = new Error('again');
  c.get('b');
  await tick();
  assert.deepEqual(errs.map(e => e[1]), ['store down', 'again']);
});

test('when is a Cell<boolean>: UI flags with their labels as the reason, or an app cell', async () => {
  const {c, flags} = make();
  flags.define('player.visible', {label: 'Player is showing'});
  flags.define('book.open', {label: 'A book is open'});
  c.register({name: 'p', when: flags.cell('player.visible')});
  c.register({name: 'q', when: flags.cell('player.visible'), unavailable: 'Start a book first'});
  c.register({name: 'r', when: all(flags.cell('book.open'), not(flags.cell('player.visible')))});
  const online = cell(false);
  c.register({name: 's', when: online, whenLabel: 'Online'});
  assert.equal(c.get('p').enabled, false);
  assert.equal(c.get('p').unavailable, 'needs: Player is showing');
  assert.equal(c.get('q').unavailable, 'Start a book first');
  assert.equal(c.get('r').unavailable, 'needs: A book is open');
  assert.deepEqual(c.get('r').whenLabels, ['A book is open', 'Not: player is showing']);
  assert.deepEqual([c.get('s').unavailable, c.get('s').whenLabels], ['needs: Online', ['Online']]);
  const refused = [];
  c.addEventListener('refused', e => refused.push(e.detail.name));
  assert.equal((await c.invoke('p')).ok, false);
  assert.deepEqual(refused, ['p']);
  const chg = count(c, 'change');
  flags.set('player.visible');
  online.setValue(true);
  await tick();
  assert.equal(chg.n, 1); // flag changes repaint
  assert.equal(c.get('p').enabled, true);
  assert.equal(c.get('s').enabled, true);
  assert.equal((await c.invoke('p')).ok, true);
});

test('invoke: a command is a dispatch: run gets the payload (params filled from defaults), the invoke event carries it', async () => {
  const {c} = make();
  const got = [], events = [];
  const pos = cell(42);
  c.register({name: 'p', run: (v, m) => got.push(['p', v, m.source])});
  c.register({name: 'seek', params: [{id: 'time', type: 'range', min: 0, max: cell(100), default: pos}], run: v => got.push(['seek', v])});
  c.addEventListener('invoke', e => events.push(Object.keys(e.detail).sort().join()));
  await c.invoke('p');
  await c.invoke('p', 'x', {source: 'key'});
  await c.invoke('seek');
  await c.invoke('seek', {time: 7});
  assert.deepEqual(got, [['p', undefined, undefined], ['p', 'x', 'key'], ['seek', {time: 42}], ['seek', {time: 7}]]);
  assert.equal(events[0], 'flags,invoker,name,payload,result,source', 'no value or previous: nothing is held');
});

test('invoke from a key or a bound control with no payload asks for the params when an `ask` is configured', async () => {
  const {c} = make();
  const asked = [], ran = [];
  c.register({name: 'sleep', params: [{id: 'm', type: 'number', default: 30}], run: v => ran.push(v)});
  c.register({name: 'plain', run: () => ran.push('plain')});
  const off = c.configure({ask: (name, meta) => asked.push([name, meta.source])});
  assert.equal((await c.invoke('sleep', undefined, {source: 'key'})).asked, true);
  await c.invoke('sleep', undefined, {source: 'control'});
  await c.invoke('sleep', {m: 5}, {source: 'key'}); // a binding's args: runs
  await c.invoke('sleep'); // from code: the defaults
  await c.invoke('plain', undefined, {source: 'key'});
  assert.deepEqual(asked, [['sleep', 'key'], ['sleep', 'control']]);
  assert.deepEqual(ran, [{m: 5}, {m: 30}, 'plain']);
  off();
  await c.invoke('sleep', undefined, {source: 'key'});
  assert.deepEqual(ran.at(-1), {m: 30}, 'no ask: the defaults');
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
  const label = cell('A');
  const a = c.register({name: 'a', label});
  c.register({name: 'b'});
  label.setValue('B');
  label.setValue('C');
  await tick();
  assert.deepEqual([reg.n, chg.n], [1, 1]);
  a();
  await tick();
  assert.deepEqual([reg.n, chg.n], [2, 2]);
  assert.equal('changed' in c, false, 'no manual repaint: cells say when');
});

test('invalid definitions throw: a command holds no value (no kind, value, checked, options, min, max, step)', {skip: !DEV}, () => {
  const {c} = make();
  assert.throws(() => c.register({}), /name required/);
  for (const k of ['kind', 'value', 'checked', 'options', 'min', 'max', 'step']) assert.throws(() => c.register({name: 'x', [k]: 1}), new RegExp(`has no \\\`${k}\\\``));
  assert.throws(() => c.register({name: 'x', params: {id: 'a'}}), /params.*list of fields/);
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

test('a layer rule: under a modal, only commands of that layer (or overLayers) are available', () => {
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
  c.register({name: 'always', overLayers: true});
  assert.deepEqual(['app', 'mine', 'elsewhere', 'always'].map(n => c.get(n).enabled), [false, true, false, true]);
  assert.equal(c.get('app').suspended, true);
  assert.deepEqual(c.list().map(s => s.name), ['mine', 'always']);
});

test('an element-defined command inside a dialog (through a shadow host) follows that dialog', () => {
  const dialog = {contains: () => false};
  const el = {parentNode: null, host: {parentNode: dialog}};
  let open = false;
  const layers = Object.defineProperties(new EventTarget(), {
    topModal: {get: () => (open ? {el: dialog, container: dialog, modal: true} : null)},
    all: {get: () => (open ? [{el: dialog, container: dialog, modal: true}] : [])},
    isSurface: {value: () => false},
    inClosed: {value: n => { for (; n; n = n.parentNode || n.host) if (n === dialog) return !open; return false; }},
  });
  const {c} = make({layers});
  c.register({name: 'app'});
  c.register({name: 'in'}, {element: el});
  assert.equal(c.get('in').enabled, false);
  assert.equal(c.get('in').unavailable, 'its dialog is closed');
  open = true;
  assert.equal(c.get('in').enabled, true);
  assert.equal(c.get('app').enabled, false);
  assert.equal(c.get('app').unavailable, 'not while a dialog is open');
});

test('a command registered for a layer is unavailable (with a reason) while that layer is closed', () => {
  const dialog = {contains: () => false};
  let open = false;
  const layers = Object.defineProperties(new EventTarget(), {
    topModal: {get: () => (open ? {el: dialog, container: dialog, modal: true} : null)},
    all: {get: () => (open ? [{el: dialog, container: dialog, modal: true}] : [])},
    isSurface: {value: () => false},
  });
  const {c, keys} = make({layers});
  c.register({name: 'app'});
  c.register({name: 'mine', keys: ['Mod+S']}, {layer: dialog});
  assert.equal(c.get('mine').enabled, false);
  assert.equal(c.get('mine').unavailable, 'its dialog is closed');
  assert.equal(c.get('mine').suspended, true);
  assert.deepEqual(c.list().map(s => s.name), ['app'], 'the palette and search do not list it');
  assert.equal(keys.src.info('mine').enabled, false, 'its keys do not run');
  open = true;
  assert.equal(c.get('mine').enabled, true);
  assert.equal(keys.src.info('mine').enabled, true);
  assert.deepEqual(c.list().map(s => s.name), ['mine']);
});

test('without bindings: no shortcuts; without flags: `when` still works (it is a cell)', async () => {
  const c = createCommands({i18n: null});
  const ok = cell(false);
  c.register({name: 'a', keys: ['Mod+B'], when: ok, whenLabel: 'Editor ready'});
  let s = c.get('a');
  assert.equal(s.enabled, false);
  assert.deepEqual([s.keys, s.display, s.whenLabels], [[], [], ['Editor ready']]);
  assert.equal(c.bindings, null);
  assert.equal(c.flags, null);
  ok.setValue(true);
  s = c.get('a');
  assert.equal(s.enabled, true);
  assert.equal((await c.invoke('a')).ok, true);
});

test('quick: true, a rank or {rank, when}: the state says the rank and whether its context holds, and follows the cell', async () => {
  const c = createCommands({i18n: null}), playing = cell(false);
  c.register([{name: 'a', quick: true}, {name: 'b', quick: 70}, {name: 'c', quick: {rank: 90, when: playing}}, {name: 'd'}]);
  const q = n => { const s = c.get(n); return [s.quickRank, s.quickOn, s.quickCtx]; };
  assert.deepEqual([q('a'), q('b'), q('c'), q('d')], [[0, true, false], [70, true, false], [90, false, true], [0, true, false]]);
  assert.equal(c.get('d').quick, false);
  let n = 0;
  c.addEventListener('change', () => n++);
  playing.setValue(true);
  await tick();
  assert.equal(c.get('c').quickOn, true);
  assert.equal(n, 1, 'a context flip is a change');
});

test('groups: group(name, {icon}) is read back on every command of the group, and its disposer removes it', async () => {
  const c = createCommands({i18n: null});
  c.register([{name: 'a', group: 'Playback'}, {name: 'b'}]);
  assert.equal(c.get('a').groupIcon, undefined);
  const off = c.group('Playback', {icon: 'play'});
  assert.equal(c.get('a').groupIcon, 'play');
  assert.equal(c.get('b').groupIcon, undefined);
  assert.deepEqual(c.groupInfo('Playback'), {icon: 'play'});
  off();
  assert.equal(c.get('a').groupIcon, undefined);
});

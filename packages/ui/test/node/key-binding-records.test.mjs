// Binding records: many per command, each with its own keys, `when` and `args`; the user's layer over them
// (add, change, remove, reset), saved per app as data. DOM-free: keys, commands, flags and keymap under Node.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKeys} from '../../src/command-system/key-bindings.js';
import {createCommands} from '../../src/command-system/commands.js';
import {createFlags, all, any, not, toData} from '../../src/command-system/app-context-flags.js';
import {createKeymap} from '../../src/compositions/keymap/index.js';
import {storageKey, parseLayer} from '../../src/compositions/keymap/store.js';
import {cell, derive} from '../../src/internal/cells.js';
import {DEV} from '#dev';

const tick = () => new Promise(r => setTimeout(r, 0));
const memory = () => {
  const data = {};
  return {data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; }};
};
// a keydown the key-bindings driver can handle without a DOM
const key = (k, init = {}) => ({key: k, code: init.code ?? (k.length === 1 ? `Key${k.toUpperCase()}` : k), ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
  repeat: false, isComposing: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, composedPath: () => [], target: null, ...init});
function rig({app = 'app'} = {}) {
  const ctx = createFlags({window: {}});
  const keys = createKeys({platform: false, window: {}});
  const commands = createCommands({bindings: keys, flags: ctx, i18n: null});
  const storage = memory();
  const ui = {win: globalThis, doc: {}, layers: {blocking: false}, app};
  const km = createKeymap(ui, {commands, storage});
  return {ctx, keys, commands, km, storage};
}

test('a command\'s keys are its default record; `{keys, args}` entries are records of their own', async () => {
  const {keys, commands} = rig();
  const pos = cell(30), ran = [];
  const speed = [{value: 1, label: 'Normal'}, {value: 2, label: 'Fast'}];
  commands.register({name: 'rate', label: 'Speed', params: [{id: 'rate', type: 'choice', options: speed, default: 1}], keys: ['s', {keys: 'l', args: {rate: 2}}, {keys: 'j', args: {rate: 1}}],
    run: v => ran.push(v)});
  commands.register({name: 'seek', label: 'Seek', params: [{id: 'time', type: 'range', min: 0, max: 100, default: pos, format: v => `${v} s`}], keys: [{keys: 'h', args: {time: 0}}], run: v => ran.push(v)});
  const list = keys.list({command: 'rate'});
  assert.deepEqual(list.map(e => [e.id, e.keys, e.arg]), [['rate', ['s'], null], ['rate#1', ['l'], 'Fast'], ['rate#2', ['j'], 'Normal']]);
  assert.deepEqual(list.map(e => e.label), ['Speed', 'Speed: Fast', 'Speed: Normal']);
  assert.equal(keys.list({command: 'seek'}).find(e => e.keys[0] === 'h').label, 'Seek: 0 s', 'the field formats the value');
  assert.deepEqual(keys.keysOf('rate'), ['s'], 'keysOf: the records that run the command as it is');
  assert.deepEqual(commands.get('rate').keys, ['s']);
  keys.handle(key('l')); await tick();
  keys.handle(key('j')); await tick();
  keys.handle(key('s')); await tick();
  keys.handle(key('h')); await tick();
  assert.deepEqual(ran, [{rate: 2}, {rate: 1}, {rate: 1}, {time: 0}], 'a record\'s args are the payload; none: the defaults (nothing configured to ask)');
});

test('a record without `when` follows its command\'s; one with its own uses that, even where the command\'s does not hold', async () => {
  const {ctx, keys, commands} = rig();
  let n = 0;
  commands.register({name: 'play', label: 'Play', when: ctx.cell('player.focused'), keys: ['Space', {keys: 'k', when: null}], run: () => n++});
  keys.handle(key(' ', {code: 'Space'})); await tick();
  assert.equal(n, 0, 'Space follows the command: the player is not focused');
  keys.handle(key('k')); await tick();
  assert.equal(n, 1, 'k has its own when (none): it runs anywhere');
  const [space, k] = keys.list({command: 'play'});
  assert.deepEqual([space.own, k.own], [null, 'record']);
  ctx.set('player.focused');
  keys.handle(key(' ', {code: 'Space'})); await tick();
  assert.equal(n, 2);
});

test('a command record is live only while its command is registered and available', async () => {
  const {keys, commands} = rig();
  const off = commands.register({name: 'a', label: 'A', disabled: true, keys: ['x']});
  assert.equal(keys.list()[0].live, false);
  off();
  keys.bind({id: 'orphan', command: 'a', keys: ['y']});
  assert.equal(keys.list().find(e => e.id === 'orphan').live, false, 'no command: never runs');
});

test('the bindings cell is dirtied by records, remaps, user records and command state', async () => {
  const {keys, commands, km} = rig();
  let n = 0;
  const off = keys.bindings.onDirty(() => n++);
  const label = cell('One');
  commands.register({name: 'a', label, keys: ['x']});
  const was = n;
  assert.ok(was > 0);
  km.remap('a', 'Alt+Q');
  assert.ok(n > was);
  const before = n;
  label.setValue('Uno');
  await tick(); await tick();
  assert.ok(n > before, 'a command label change reaches the table');
  assert.equal(keys.bindings.getValue().find(e => e.id === 'a').label, 'Uno');
  off();
});

test('user layer: add a binding to an unbound command, change, remove and reset; saved per app', async () => {
  const {keys, commands, km, storage} = rig();
  km.load('app');
  let ran = 0;
  commands.register({name: 'note.archive', label: 'Archive', run: () => ran++});
  const id = km.add({command: 'note.archive', keys: 'Alt+A'});
  assert.match(id, /^user:/);
  assert.deepEqual(keys.keysOf('note.archive'), ['Alt+A']);
  keys.handle(key('a', {altKey: true})); await tick();
  assert.equal(ran, 1);
  const saved = parseLayer(storage.data[storageKey('app')]).layer;
  assert.deepEqual(saved.add, [{id, command: 'note.archive', keys: ['Alt+A']}]);
  km.change(id, {keys: ['Alt+Z']});
  assert.deepEqual(keys.keysOf('note.archive'), ['Alt+Z']);
  km.remove(id);
  assert.deepEqual(keys.keysOf('note.archive'), []);
  assert.equal(storageKey('app') in storage.data, false, 'nothing left: the key is removed');
});

test('user layer: a default record can be removed and reset; reset() restores everything', () => {
  const {keys, commands, km} = rig();
  km.load('app');
  commands.register({name: 'bold', label: 'Bold', keys: ['Mod+B']});
  km.remove('bold');
  assert.deepEqual(keys.keysOf('bold'), []);
  assert.deepEqual(km.user().change, {bold: {keys: []}});
  km.reset('bold');
  assert.deepEqual(keys.keysOf('bold'), ['Mod+B']);
  km.remove('bold');
  km.add({command: 'bold', keys: 'Alt+B'});
  km.reset();
  assert.deepEqual(keys.keysOf('bold'), ['Mod+B']);
  assert.deepEqual(km.user(), {change: {}, add: []});
});

test('user conditions are data over the app\'s flags, saved and rebuilt on load', async () => {
  const {ctx, keys, commands, km, storage} = rig();
  ctx.define('editor.focused', {label: 'Editor is focused'}).define('reading', {label: 'Reading'});
  km.load('app');
  let n = 0;
  commands.register({name: 'bold', label: 'Bold', keys: ['Mod+B'], run: () => n++});
  km.change('bold', {when: all(ctx.cell('editor.focused'), not(ctx.cell('reading')))});
  assert.deepEqual(km.user().change.bold, {when: {all: ['editor.focused', {not: 'reading'}]}});
  const e = keys.list({command: 'bold'})[0];
  assert.equal(e.own, 'user');
  assert.deepEqual(e.whenLabels, ['Editor is focused', 'Not: reading']);
  keys.handle(key('b', {ctrlKey: true})); await tick();
  assert.equal(n, 0);
  ctx.set('editor.focused');
  keys.handle(key('b', {ctrlKey: true})); await tick();
  assert.equal(n, 1);
  // a new driver over the same storage rebuilds the condition from the data
  const again = createKeymap({win: globalThis, doc: {}, layers: {blocking: false}}, {commands, storage});
  ctx.set('editor.focused', false);
  km.dispose();
  again.load('app');
  keys.handle(key('b', {ctrlKey: true})); await tick();
  assert.equal(n, 1, 'still conditioned after reload');
  again.change('bold', {when: undefined});
  assert.deepEqual(again.user().change, {}, 'back to the app\'s: nothing stored');
  if (DEV) assert.throws(() => again.change('bold', {when: cell(true)}), /UI flags/, 'an app cell cannot be saved');
});

test('user records with args: a payload for the command\'s params', async () => {
  const {keys, commands, km} = rig();
  km.load('app');
  const sort = cell('name'), size = cell(3);
  commands.register([
    {name: 'sort', label: 'Sort by', params: [{id: 'by', type: 'choice', options: [{value: 'name', label: 'Name'}, {value: 'date', label: 'Date'}], default: sort}], run: v => sort.setValue(v.by)},
    {name: 'size', label: 'Text size', params: [{id: 'size', type: 'range', min: 1, max: 5, default: size}], run: v => size.setValue(v.size)},
  ]);
  km.add({command: 'sort', keys: 'Alt+D', args: {by: 'date'}});
  km.add({command: 'size', keys: 'Alt+=', args: {size: 5}});
  assert.deepEqual(keys.list().filter(e => e.user).map(e => e.label), ['Sort by: Date', 'Text size: 5']);
  keys.handle(key('d', {altKey: true})); await tick();
  keys.handle(key('=', {altKey: true, code: 'Equal'})); await tick();
  assert.deepEqual([sort.getValue(), size.getValue()], ['date', 5]);
  assert.deepEqual(keys.keysOf('sort'), [], 'records with args do not count as the command\'s own shortcut');
});

test('a saved condition is dropped without a flags driver', () => {
  const keys = createKeys({platform: false, window: {}});
  const storage = memory();
  storage.setItem(storageKey('app'), JSON.stringify({v: 1, change: {a: {when: 'x'}}, add: [{id: 'user:1', command: 'c', keys: ['L'], when: 'x'}]}));
  const km = createKeymap({win: globalThis, doc: {}, layers: {blocking: false}}, {bindings: keys, storage});
  const r = km.load('app');
  assert.deepEqual(r.dropped.map(d => [d.id, d.reason]), [['a', 'condition'], ['user:1', 'condition']]);
});

test('context: toData / fromData round-trip flag structures; an app cell has no data', () => {
  const ctx = createFlags({window: {}});
  ctx.define('a', {label: 'A'}).define('b', {label: 'B'});
  ctx.set('c', true);
  const w = any(all(ctx.cell('a'), not(ctx.cell('b'))), ctx.cell('c'));
  const d = toData(w, ctx);
  assert.deepEqual(d, {any: [{all: ['a', {not: 'b'}]}, 'c']});
  const back = ctx.fromData(d);
  assert.deepEqual(toData(back, ctx), d);
  assert.equal(back.getValue(), true);
  assert.equal(toData(all(ctx.cell('a'), derive([], () => true)), ctx), null);
  assert.equal(toData(createFlags({window: {}}).cell('a'), ctx), null, 'another driver\'s flag');
  for (const bad of [null, 3, '', {x: 1}, {all: 'a'}, {not: 7}, {all: ['a'], any: []}]) assert.equal(ctx.fromData(bad), null, JSON.stringify(bad));
  assert.deepEqual(ctx.labelled(), [{id: 'a', label: 'A', kind: 'manual'}, {id: 'b', label: 'B', kind: 'manual'}], 'only labelled, defined flags');
});

test('validate and conflicts work per record', () => {
  const {keys, commands} = rig();
  commands.register([{name: 'a', label: 'A', keys: ['x', {keys: 'y', args: 1}]}, {name: 'b', label: 'B', keys: ['z']}]);
  const v = keys.validate('b', 'y');
  assert.deepEqual(v.problems.map(p => [p.reason, p.with]), [['duplicate', ['a#1']]]);
  assert.equal(keys.validate('a#1', 'y').problems.length, 0, 'a record never clashes with itself');
});

test('a value override for an app record: runs, labels, persists, reloads and resets', async () => {
  const {keys, commands, km, storage} = rig();
  km.load('app');
  const size = cell(3);
  commands.register({name: 'size', label: 'Text size', params: [{id: 'size', type: 'range', min: 0, max: 100, default: size}], run: v => size.setValue(v.size),
    keys: [{keys: 'l', args: {size: 10}}, {keys: 'j', args: {size: 1}}]});
  const id = keys.list().find(e => e.keys[0] === 'l').id;
  km.change(id, {args: {size: 15}});
  assert.deepEqual(km.user().change[id], {args: {size: 15}});
  assert.equal(keys.list().find(e => e.id === id).custom, true);
  assert.equal(keys.list().find(e => e.id === id).label, 'Text size: 15');
  keys.handle(key('l')); await tick();
  assert.equal(size.getValue(), 15);
  assert.deepEqual(parseLayer(storage.data[storageKey('app')]).layer.change[id], {args: {size: 15}});
  size.setValue(3);
  km.load('app'); // read back
  keys.handle(key('l')); await tick();
  assert.equal(size.getValue(), 15, 'after a reload');
  km.change(id, {args: undefined});
  assert.deepEqual(km.user().change, {}, 'back to the app\'s value: nothing stored');
  keys.handle(key('l')); await tick();
  assert.equal(size.getValue(), 10);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOverrides, stringifyOverrides, storageKey} from '../../src/compositions/keymap/store.js';
import {createKeymap} from '../../src/compositions/keymap/index.js';
import {createKeys} from '../../src/spine/keys.js';
import {createContext} from '../../src/spine/context.js';

const memory = (init = {}) => {
  const data = {...init};
  return {data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; }};
};
// a DOM-free "ui": the registry (it never touches the DOM until it must) and the globals Node has
const make = (storage, {mac = false, tabDigits = !mac, app} = {}) => {
  const keys = createKeys({platform: mac, window: {}});
  const ui = {win: globalThis, doc: {}, keys, layers: {blocking: false}, app};
  return {ui, keys, km: createKeymap(ui, {keys, storage, tabDigits})};
};
const bind = (keys, id, ks, extra = {}) => keys.bind({id, keys: ks, run() {}, label: id, ...extra});

test('storage key is per app and versioned', () => {
  assert.equal(storageKey('studio'), 'x3ui:v1:app:studio:keys');
});

test('parse: garbage, other versions and wrong shapes are "no remaps", never an exception', () => {
  for (const text of ['', 'nope', '{', 'null', '3', '[]', '{"v":2,"keys":{"a":["x"]}}', '{"v":1}', '{"v":1,"keys":[]}', '{"v":1,"keys":"x"}'])
    assert.deepEqual(parseOverrides(text).map, {}, text);
});

test('parse: keeps unknown ids, drops bad entries, reports refused combos, keeps explicit unassign', () => {
  const text = JSON.stringify({v: 1, keys: {gone: ['Mod+J'], a: ['Mod+K', 'bad+', 7], b: 'Mod+L', c: [], d: ['Mod+W']}});
  const check = (id, combo) => (combo === 'Mod+W' ? 'reserved' : /bad/.test(combo) ? 'invalid' : null);
  const {map, dropped} = parseOverrides(text, check);
  assert.deepEqual(map.gone, ['Mod+J']);
  assert.equal('a' in map, false, 'a list with a non-string is not trusted at all');
  assert.deepEqual(map.b, ['Mod+L']);
  assert.deepEqual(map.c, [], 'an empty list is a real choice');
  assert.equal('d' in map, false);
  assert.deepEqual(dropped, [{id: 'd', combo: 'Mod+W', reason: 'reserved'}]);
});

test('round trip', () => {
  const map = {x: ['Mod+K', 'g h'], y: []};
  assert.deepEqual(parseOverrides(stringifyOverrides(map)).map, map);
});

test('load applies remaps, also for commands that are bound later or never', async () => {
  const s = memory({[storageKey('app')]: stringifyOverrides({late: ['Alt+L'], gone: ['Alt+G']})});
  const {keys, km} = make(s);
  const r = km.load('app');
  assert.deepEqual(r.applied.sort(), ['gone', 'late']);
  bind(keys, 'late', ['Mod+K']);
  assert.deepEqual(keys.keysOf('late'), ['Alt+L'], 'the override wins when the command arrives');
  assert.deepEqual(keys.keysOf('gone'), ['Alt+G']);
  assert.deepEqual(km.overrides().gone, ['Alt+G'], 'an unknown command stays stored for later');
});

test('load survives a throwing or missing storage', () => {
  const boom = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); }};
  for (const st of [boom, null]) {
    const {keys, km} = make(st);
    bind(keys, 'a', ['Mod+K']);
    assert.doesNotThrow(() => km.load('app'));
    assert.doesNotThrow(() => km.remap('a', ['Alt+K']));
    assert.deepEqual(keys.keysOf('a'), ['Alt+K'], 'still remapped for this session');
  }
});

test('load drops stored combos that are invalid or now reserved', async () => {
  const {keys, km} = make(memory({[storageKey('app')]: stringifyOverrides({a: ['Mod+K'], b: ['Nonsense+Q'], c: ['Alt+1']})}));
  await keys.loadReserved();
  const r = km.load('app');
  assert.deepEqual(r.applied, ['a']);
  assert.deepEqual(r.dropped.map(d => [d.id, d.reason]).sort(), [['b', 'invalid'], ['c', 'reserved']]);
});

test('remap persists immediately; reset(id) and reset() clear; empty removes the key', () => {
  const s = memory();
  const {keys, km} = make(s);
  bind(keys, 'a', ['Mod+K']); bind(keys, 'b', ['Mod+J']);
  km.load('app');
  km.remap('a', 'Alt+K');
  assert.deepEqual(parseOverrides(s.data[storageKey('app')]).map, {a: ['Alt+K']});
  km.remap('b', []);
  assert.deepEqual(keys.keysOf('b'), []);
  km.reset('a');
  assert.deepEqual(parseOverrides(s.data[storageKey('app')]).map, {b: []});
  km.reset();
  assert.equal(storageKey('app') in s.data, false);
  assert.deepEqual(keys.keysOf('a'), ['Mod+K']);
});

test('without load() nothing is written; switching apps swaps the remaps', () => {
  const s = memory({[storageKey('two')]: stringifyOverrides({a: ['Alt+Q']})});
  const {keys, km} = make(s);
  bind(keys, 'a', ['Mod+K']);
  km.remap('a', 'Alt+X');
  assert.deepEqual(Object.keys(s.data), [storageKey('two')], 'no app, nothing written');
  km.load('one');
  assert.deepEqual(keys.keysOf('a'), ['Mod+K'], 'the unsaved remap is gone');
  km.load('two');
  assert.deepEqual(keys.keysOf('a'), ['Alt+Q']);
  km.load('one');
  assert.deepEqual(keys.keysOf('a'), ['Mod+K']);
});

test('change event fires for remap, reset and load', () => {
  const {km} = make(memory());
  let n = 0;
  km.addEventListener('change', () => n++);
  km.load('app'); km.remap('a', 'Alt+K'); km.reset('a'); km.reset();
  assert.equal(n, 4);
});

test('validate: registry rules plus the editor policy (Alt+digit where the browser takes it, dead keys on Mac, reserve())', async () => {
  const pc = make(memory()); // a Linux-like PC: the browser switches tabs on Alt+digit
  await pc.keys.loadReserved();
  bind(pc.keys, 'a', ['Mod+K']);
  assert.equal(pc.km.validate('a', 'Alt+3').ok, false);
  assert.match(pc.km.validate('a', 'Alt+3').problems[0].note, /tabs/);
  assert.equal(pc.km.validate('a', 'Alt+E').ok, true, 'accents are a Mac thing');
  assert.equal(pc.km.validate('a', 'Mod+W').problems[0].reason, 'reserved');
  const off = pc.km.reserve('Mod+J', 'opens downloads');
  assert.deepEqual(pc.km.validate('a', 'Mod+J').problems.map(p => [p.reason, p.note]), [['reserved', 'opens downloads']]);
  off();
  assert.equal(pc.km.validate('a', 'Mod+J').ok, true);
  assert.equal(pc.km.validate('a', 'g Alt+9').ok, false, 'every chord of a sequence is checked');

  const mac = make(memory(), {mac: true});
  bind(mac.keys, 'a', ['Mod+K']);
  assert.equal(mac.km.validate('a', 'Alt+E').ok, false);
  assert.equal(mac.km.validate('a', 'Alt+5').ok, true, 'Alt+digit is fine on Mac');

  const win = make(memory(), {tabDigits: false});
  bind(win.keys, 'a', ['Mod+K']);
  assert.equal(win.km.validate('a', 'Alt+5').ok, true, 'and on Windows (its browsers switch tabs with Ctrl+digit)');
  assert.throws(() => mac.km.reserve('g h', 'x'), TypeError);
});

test('Alt+digit stays recordable for the nook quick slots, and their remaps survive load()', () => {
  const s = memory();
  const {keys, km} = make(s); // tabs on Alt+digit: other commands are refused
  bind(keys, 'quick.1', ['Alt+1']); bind(keys, 'quick.2', ['Alt+2']); bind(keys, 'a', ['Mod+K']);
  km.load('app');
  km.remap('quick.1', ['Alt+Q']);
  assert.equal(km.validate('quick.1', 'Alt+1').ok, true, 'its default can always come back');
  assert.equal(km.validate('quick.1', 'Alt+3').ok, true);
  assert.equal(km.validate('a', 'Alt+3').ok, false);
  km.remap('quick.1', ['Alt+2']); km.remap('quick.2', ['Alt+1']); // a swap
  const again = make(s);
  bind(again.keys, 'quick.1', ['Alt+1']); bind(again.keys, 'quick.2', ['Alt+2']);
  assert.deepEqual(again.km.load('app').dropped, []);
  assert.deepEqual(again.keys.keysOf('quick.1'), ['Alt+2']);
});

test('load() defaults to the install() app id', () => {
  const s = memory({[storageKey('notes')]: stringifyOverrides({a: ['Alt+K']})});
  const {keys, km} = make(s, {app: 'notes'});
  bind(keys, 'a', ['Mod+K']);
  km.load();
  assert.equal(km.app, 'notes');
  assert.deepEqual(keys.keysOf('a'), ['Alt+K']);
});

test('validate: duplicate is a problem to resolve, a different context is only info, a prefix is refused', () => {
  const {keys, km} = make(memory());
  bind(keys, 'a', ['Mod+K']);
  bind(keys, 'b', ['Mod+J']);
  bind(keys, 'c', ['g h']);
  bind(keys, 'd', ['Mod+K'], {when: createContext({window: {}}).cell('edit')});
  const dup = km.validate('b', 'Mod+K').problems.map(p => p.reason);
  assert.ok(dup.includes('context') || dup.includes('duplicate'));
  assert.equal(km.validate('b', 'g').problems.some(p => p.reason === 'prefix'), true);
  assert.equal(km.validate('b', 'Nonsense+K').problems[0].reason, 'invalid');
});

test('configure: validates numbers and reports Mod-hold off on Mac by default', () => {
  const pc = make(memory()).km, mac = make(memory(), {mac: true}).km;
  assert.equal(pc.configure().holdMod, true);
  assert.equal(mac.configure().holdMod, false);
  assert.equal(mac.configure({holdMod: true}).holdMod, true);
  assert.deepEqual(pc.configure().holdDelay, {Alt: 450, Mod: 900});
  assert.deepEqual(pc.configure({holdDelay: {Alt: -5, Mod: 1200}}).holdDelay, {Alt: 450, Mod: 1200});
  assert.equal(pc.configure({seqDelay: NaN}).seqDelay, 300);
});

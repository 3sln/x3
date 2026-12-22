// Preferences and fields, DOM-free: the field schema (types, validation, the presentation rule), the built-in local
// and memory stores, and the prefs registry over stores (the Cell contract, scopes, async stores, stacking, links).
// Runs under Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultRule, FALLBACK} from '../../src/compositions/adaptive-fields/schema.js';
import {BUILTIN, validate, format, parse, check} from '../../src/core/fields.js';
import {localStore, memoryStore} from '../../src/core/stores.js';
import {DEV} from '#dev';
import {createPrefs} from '../../src/core/prefs.js';
import {cell} from '../../src/internal/cells.js';

const types = new Map(Object.entries(BUILTIN));
const fields = {
  validate: (f, v) => validate(types.get(f.type), f, v),
  format: (f, v) => format(types.get(f.type), f, v),
  check: f => check(f, types),
};
const tick = () => new Promise(r => setTimeout(r, 0));
const memory = () => {
  const m = new Map();
  return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m};
};
const SIZES = [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}];

/** A foreign async store, the way a sync service would write one: loads later, pushes changes out of band. */
function remote() {
  const vals = new Map(), fns = new Map();
  let loaded = false, failure = null, pending = [];
  const notify = id => [...(fns.get(id) ?? [])].forEach(f => f());
  const all = () => [...fns.keys()].forEach(notify);
  return {
    cell(id) {
      return {
        onDirty(fn) { (fns.get(id) ?? fns.set(id, new Set()).get(id)).add(fn); return () => fns.get(id).delete(fn); },
        getValue() { if (failure) throw failure; return vals.get(id); },
        hasValue() { if (failure) throw failure; return loaded; },
      };
    },
    set(id, v) { return new Promise((resolve, reject) => pending.push({id, v, resolve, reject})); },
    // the test drives the "server"
    load(init = {}) { for (const [k, v] of Object.entries(init)) vals.set(k, v); loaded = true; all(); },
    push(id, v) { vals.set(id, v); notify(id); },
    fail(e) { failure = e; all(); },
    accept() { const p = pending.shift(); vals.set(p.id, p.v); notify(p.id); p.resolve(); },
    reject(e) { pending.shift().reject(e); },
    listeners: () => [...fns.values()].reduce((n, s) => n + s.size, 0),
  };
}

/* ---- fields schema ---- */

test('fields: built-in types validate, format and parse', () => {
  const f = (type, o = {}) => ({id: 'x', type, ...o});
  assert.equal(validate(BUILTIN.toggle, f('toggle'), true), null);
  assert.match(String(validate(BUILTIN.toggle, f('toggle'), 'yes')), /not/);
  assert.equal(validate(BUILTIN.choice, f('choice', {options: SIZES}), 'm'), null);
  assert.match(String(validate(BUILTIN.choice, f('choice', {options: SIZES}), 'xl')), /options/);
  assert.equal(validate(BUILTIN.choice, f('choice', {options: cell(SIZES)}), 'l'), null, 'options may be a cell');
  assert.equal(format(BUILTIN.choice, f('choice', {options: SIZES}), 'm'), 'Medium');
  assert.equal(String(validate(BUILTIN.range, f('range', {min: 0, max: 10}), 11)), 'out of range');
  assert.equal(validate(BUILTIN.number, f('number'), 1e9), null, 'a number without bounds');
  assert.equal(String(validate(BUILTIN.text, f('text', {maxLength: 3}), 'abcd')), 'use at most 3 characters');
  assert.equal(String(validate(BUILTIN.text, f('text', {maxLength: 1}), 'ab')), 'use at most 1 character');
  assert.deepEqual({...validate(BUILTIN.text, f('text', {maxLength: 3}), 'abcd')}.id, 'use at most {#} characters', 'a built-in reason carries its message id');
  assert.equal(String(validate(BUILTIN.number, f('number', {min: 1, max: 20}), 21)), 'enter a number from 1 to 20', 'the reason names the range');
  assert.equal(String(validate(BUILTIN.number, f('number', {min: 1}), 0)), 'enter a number of 1 or more');
  assert.equal(String(validate(BUILTIN.number, f('number', {max: 5}), 6)), 'enter a number of 5 or less');
  assert.equal(String(validate(BUILTIN.number, f('number'), NaN)), 'enter a number');
  assert.equal(validate(BUILTIN.color, f('color'), '#aabbcc'), null);
  assert.equal(parse(BUILTIN.color, f('color'), '#ABC'), '#aabbcc');
  assert.equal(parse(BUILTIN.range, f('range', {min: 0, max: 10}), '12'), undefined, 'parse validates');
  assert.equal(parse(BUILTIN.choice, f('choice', {options: SIZES}), 'large'), 'l', 'a choice parses its label');
  assert.equal(parse(BUILTIN.toggle, f('toggle'), 'on'), true);
  assert.equal(format(BUILTIN.range, f('range', {min: 0, max: 9, format: v => `${v} min`}), 3), '3 min', 'the field\'s own format wins');
});

test('fields: the development check names the field and the problem', () => {
  assert.throws(() => check({type: 'toggle'}, types), /string id/);
  assert.throws(() => check({id: 'a', type: 'date'}, types), /unknown type "date"/);
  assert.throws(() => check({id: 'a', type: 'choice'}, types), /options/);
  assert.throws(() => check({id: 'a', type: 'range', min: 0}, types), /min and max/);
  assert.throws(() => check({id: 'a', type: 'toggle', label: () => 'x'}, types), /cell or a constant/);
  assert.throws(() => check({id: 'a', type: 'choice', options: SIZES, default: 'xl'}, types), /default "xl" is not one of the options/);
  assert.doesNotThrow(() => check({id: 'a', type: 'range', min: 0, max: 5, default: 2}, types));
});

test('fields: the default rule and the fallbacks', () => {
  assert.equal(defaultRule({surface: 'row'}), 'inline');
  assert.equal(defaultRule({surface: 'search'}), 'step');
  assert.equal(defaultRule({surface: 'nook', input: 'touch-drag', type: 'range'}), 'drag');
  assert.equal(defaultRule({surface: 'nook', input: 'touch-tap', type: 'choice', count: 3}), 'strip');
  assert.equal(defaultRule({surface: 'nook', input: 'keyboard', type: 'toggle'}), 'hint');
  assert.equal(defaultRule({surface: 'form'}), 'panel');
  assert.deepEqual(FALLBACK.drag, ['strip', 'panel', 'step']);
});

/* ---- the local store ---- */

test('local store: one key per preference, JSON; own writes and storage events for its keys dirty the cell', () => {
  const storage = memory(), events = new EventTarget();
  const s = localStore({storage, events, prefix: 'x3:v1:app:a:preferences:'});
  const c = s.cell('size');
  let n = 0;
  const off = c.onDirty(() => n++);
  assert.equal(c.getValue(), undefined);
  s.set('size', 'l');
  assert.equal(storage.getItem('x3:v1:app:a:preferences:size'), '"l"');
  assert.equal(c.getValue(), 'l');
  assert.equal(n, 1);
  storage.setItem('x3:v1:app:a:preferences:size', '"s"');
  events.dispatchEvent(Object.assign(new Event('storage'), {key: 'x3:v1:app:a:preferences:size'}));
  assert.equal(n, 2, 'another tab wrote it');
  assert.equal(c.getValue(), 's');
  events.dispatchEvent(Object.assign(new Event('storage'), {key: 'x3:v1:app:b:preferences:size'}));
  assert.equal(n, 2, 'another app\'s key is not ours');
  events.dispatchEvent(Object.assign(new Event('storage'), {key: null}));
  assert.equal(n, 3, 'storage cleared');
  s.set('size', undefined);
  assert.equal(storage.m.size, 0, 'undefined removes the key');
  storage.setItem('x3:v1:app:a:preferences:list', '[1,2]');
  const l = s.cell('list');
  assert.equal(l.getValue(), l.getValue(), 'an object value is the same object until the text changes');
  storage.setItem('x3:v1:app:a:preferences:list', '{bad');
  assert.equal(l.getValue(), undefined, 'bad JSON reads as nothing stored');
  off(); off();
  events.dispatchEvent(Object.assign(new Event('storage'), {key: null}));
  assert.equal(n, 4, 'released: no more calls (and a second off is harmless)');
});

/* ---- prefs ---- */

const make = (o = {}) => {
  const storage = memory(), events = new EventTarget();
  const local = localStore({storage, events, prefix: 'p:'});
  return {storage, events, local, prefs: createPrefs({fields, ...o, stores: {local, ...o.stores}, scope: o.scope ?? 'local'})};
};

test('prefs: a cell always has a value once defined: stored, else the default; invalid stored values read as the default', async () => {
  const {prefs, storage} = make();
  const c = prefs.cell('reader.size');
  assert.equal(c.hasValue(), false, 'not defined yet');
  let n = 0;
  c.onDirty(() => n++);
  prefs.define({id: 'reader.size', label: 'Text size', type: 'choice', options: SIZES, default: 'm'});
  assert.equal(n, 1, 'defining fires the cell');
  assert.equal(c.hasValue(), true);
  assert.equal(c.getValue(), 'm');
  assert.equal(prefs.cell('reader.size'), c, 'stable per id');
  storage.setItem('p:reader.size', '"xl"');
  assert.equal(c.getValue(), 'm', 'no longer an option: the default');
  const r = await prefs.set('reader.size', 'l');
  assert.deepEqual(r, {ok: true});
  assert.equal(c.getValue(), 'l');
  assert.deepEqual(prefs.status('reader.size').getValue(), {state: 'ready'});
  await prefs.reset('reader.size');
  assert.equal(c.getValue(), 'm');
  assert.equal(storage.getItem('p:reader.size'), null, 'reset removes the stored value');
  assert.throws(() => prefs.set('reader.size', 'xl'), /not one of the options/, 'development: a wrong value is a TypeError');
  assert.throws(() => prefs.set('nope', 1), /not defined/);
});

test('prefs: `change` is batched per microtask; `registry` fires on define and dispose', async () => {
  const {prefs} = make();
  const seen = [];
  prefs.addEventListener('change', () => seen.push('change'));
  prefs.addEventListener('registry', () => seen.push('registry'));
  const off = prefs.define([{id: 'a', type: 'toggle', default: false}, {id: 'b', type: 'toggle', default: true}]);
  prefs.set('a', true); prefs.set('b', false);
  await tick();
  assert.deepEqual(seen, ['registry', 'change']);
  off();
  assert.deepEqual(prefs.list(), []);
});

test('prefs: a foreign async store: loading, out-of-band pushes, pending and failed writes, a failing load', async () => {
  const sync = remote();
  const {prefs} = make({stores: {account: sync}});
  prefs.define({id: 'reader.size', type: 'choice', options: SIZES, default: 'm', scope: 'account'});
  const c = prefs.cell('reader.size'), st = prefs.status('reader.size');
  const vals = [], states = [];
  c.onDirty(() => vals.push(c.getValue()));
  st.onDirty(() => states.push(st.getValue().state));
  assert.equal(c.getValue(), 'm', 'the default while the store loads');
  assert.equal(st.getValue().state, 'pending');
  sync.load({'reader.size': 's'});
  assert.equal(c.getValue(), 's');
  assert.equal(st.getValue().state, 'ready');
  sync.push('reader.size', 'l'); // another device changed it
  assert.equal(c.getValue(), 'l', 'an out-of-band change is just the store cell firing');

  const p = prefs.set('reader.size', 'm');
  assert.equal(c.getValue(), 'm', 'shown at once');
  assert.equal(st.getValue().state, 'pending');
  sync.accept();
  assert.deepEqual(await p, {ok: true});
  assert.equal(st.getValue().state, 'ready');

  let failed = null;
  prefs.addEventListener('error', e => { failed = e.detail; });
  const q = prefs.set('reader.size', 's');
  sync.reject(new Error('offline'));
  const r = await q;
  assert.equal(r.ok, false, 'set never rejects');
  assert.equal(c.getValue(), 'm', 'a failed write reverts to the stored value');
  assert.deepEqual(st.getValue(), {state: 'error', reason: 'offline'});
  assert.equal(st.getValue(), st.getValue(), 'the same status object while it holds');
  assert.equal(failed.id, 'reader.size');

  sync.fail(new Error('signed out'));
  assert.equal(c.getValue(), 'm', 'a failing store: the default');
  assert.deepEqual(st.getValue(), {state: 'error', reason: 'offline'}, 'the last write error is shown first');
  const last = prefs.set('reader.size', 'l');
  sync.reject(new Error('x'));
  await last;
  assert.ok(vals.length >= 6 && states.length >= 6, 'the cells fired along the way');
});

test('prefs: a store cell that throws shows as an error with its reason', () => {
  const broken = {cell: () => ({onDirty: () => () => {}, getValue() { throw new Error('quota'); }, hasValue() { throw new Error('quota'); }}), set() {}};
  const {prefs: p2} = make({stores: {account: broken}});
  p2.define({id: 'a', type: 'toggle', default: true, scope: 'account'});
  assert.equal(p2.cell('a').getValue(), true);
  assert.deepEqual(p2.status('a').getValue(), {state: 'error', reason: 'quota'});
});

test('prefs: defining an id again replaces it; disposing the replaced one does nothing; listeners are released', () => {
  const sync = remote();
  const {prefs} = make({stores: {account: sync}});
  const a = prefs.define({id: 'nook.enabled', type: 'toggle', default: false, scope: 'account'});
  const b = prefs.define({id: 'nook.enabled', type: 'toggle', default: true, scope: 'account'});
  sync.load();
  assert.equal(prefs.cell('nook.enabled').getValue(), true);
  assert.equal(sync.listeners(), 1, 'one subscription per live definition');
  a();
  assert.equal(prefs.cell('nook.enabled').getValue(), true, 'the replaced one is gone already');
  b();
  assert.equal(prefs.cell('nook.enabled').hasValue(), false);
  assert.equal(sync.listeners(), 0);
});

test('prefs: preferences are their own registry: defining one registers no command; `command` and `persist` are refused', () => {
  const regs = [];
  const commands = {register: d => { regs.push(d); return () => {}; }};
  const {prefs} = make({commands});
  prefs.define([
    {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: 'font'},
    {id: 'reader.speed', type: 'range', min: 1, max: 3, step: 0.5, default: 1},
  ]);
  assert.deepEqual(regs, []);
  if (!DEV) return;
  assert.throws(() => prefs.define({id: 'x', type: 'toggle', default: false, command: false}), /`command` is gone/);
  assert.throws(() => prefs.define({id: 'x', type: 'toggle', default: false, persist: 'synced'}), /`persist` is gone.*scope/);
});

test('prefs: links: the default resolver, a preference\'s own link, null opts out; open follows it', () => {
  const went = [];
  const {prefs} = make({link: d => `/preferences#${d.id}`, go: l => went.push(l)});
  prefs.define([
    {id: 'a', type: 'toggle', default: false},
    {id: 'b', type: 'toggle', default: false, link: {command: 'preferences.open', args: {id: 'b'}}},
    {id: 'c', type: 'toggle', default: false, link: null},
  ]);
  assert.equal(prefs.link('a'), '/preferences#a');
  assert.deepEqual(prefs.link('b'), {command: 'preferences.open', args: {id: 'b'}});
  assert.equal(prefs.link('c'), null);
  assert.equal(prefs.open('c'), false);
  assert.equal(prefs.open('a'), true);
  assert.deepEqual(went, ['/preferences#a']);
  const {prefs: none} = make();
  none.define({id: 'a', type: 'toggle', default: false});
  assert.equal(none.link('a'), null, 'no resolver: no link');
});

test('prefs: list() keeps definition order, hides unlisted preferences and those whose `when` does not hold', () => {
  const {prefs} = make();
  const touch = cell(false);
  prefs.define([
    {id: 'a', type: 'toggle', default: false},
    {id: 'b', type: 'toggle', default: false, when: touch},
    {id: 'c', type: 'toggle', default: false, listed: false},
  ]);
  assert.deepEqual(prefs.list().map(d => d.id), ['a']);
  touch.setValue(true);
  assert.deepEqual(prefs.list().map(d => d.id), ['a', 'b']);
  assert.deepEqual(prefs.list({all: true}).map(d => d.id), ['a', 'b', 'c']);
});

test('changed(id): true only while the value differs from the default (a default cell too); reset brings it back', async () => {
  const prefs = createPrefs({fields, stores: {local: localStore({storage: memory(), prefix: 'c:'})}});
  const dflt = cell('m');
  prefs.define([{id: 'a', label: 'A', type: 'choice', options: SIZES, default: dflt}, {id: 'b', label: 'B', type: 'toggle', default: false}, {id: 'n', label: 'N', type: 'number', default: 1}]);
  assert.equal(prefs.changed('a') || prefs.changed('b') || prefs.changed('n'), false, 'nothing stored: nothing changed');
  await prefs.set('a', 'l'); await prefs.set('b', true);
  assert.equal(prefs.changed('a'), true);
  assert.equal(prefs.changed('b'), true);
  await prefs.set('a', 'm');
  assert.equal(prefs.changed('a'), false, 'set back to the default by hand');
  dflt.setValue('s');
  assert.equal(prefs.changed('a'), true, 'a moved default makes a stored value differ');
  await prefs.reset();
  assert.equal(prefs.changed('a') || prefs.changed('b'), false);
  assert.equal(prefs.changed('missing'), false);
});

test('scope: a token naming the store a preference lives in; no scope uses the install `scope`, else the only store', async () => {
  const device = localStore({storage: memory(), prefix: 'd:'}), session = memoryStore({where: 'This visit'}), account = memoryStore();
  const one = createPrefs({fields, stores: {device}});
  one.define({id: 'a', type: 'toggle', default: false});
  await one.set('a', true);
  assert.equal(one.storeOf('a'), device, 'one store: it is the default');
  assert.equal(one.scope, 'device');
  const p = createPrefs({fields, stores: {device, session, account}, scope: 'device'});
  p.define([{id: 'x', type: 'toggle', default: false}, {id: 'offline', type: 'toggle', default: false, scope: 'session'}, {id: 'theme', type: 'choice', options: SIZES, default: 'm', scope: 'account'}]);
  await p.set('offline', true); await p.set('theme', 'l');
  assert.deepEqual([p.storeOf('x'), p.storeOf('offline'), p.storeOf('theme')], [device, session, account]);
  assert.deepEqual([session.cell('offline').getValue(), account.cell('theme').getValue(), device.cell('offline').getValue()], [true, 'l', undefined]);
  assert.equal(p.field('x').scope, 'device');
  assert.equal(p.stores.session.where, 'This visit', 'a store says where it keeps values');
  if (!DEV) return;
  const two = createPrefs({fields, stores: {device, session}});
  assert.throws(() => two.define({id: 'y', type: 'toggle', default: false}), /no `scope`, and no default/);
  assert.throws(() => p.define({id: 'y', type: 'toggle', default: false, scope: 'workspace'}), /scope "workspace" has no store/);
  assert.throws(() => createPrefs({fields, stores: {device}, scope: 'nope'}), /default scope "nope" has no store/);
});

test('memory store: the store contract in memory, dirtying its own cells; nothing outlives it', () => {
  const s = memoryStore(), c = s.cell('a');
  let n = 0;
  const off = c.onDirty(() => n++);
  assert.equal(c.getValue(), undefined);
  s.set('a', {x: 1});
  assert.deepEqual([c.getValue(), n, s.cell('a') === c], [{x: 1}, 1, true]);
  s.set('a', undefined);
  assert.equal(c.getValue(), undefined);
  off();
  s.set('a', 2);
  assert.equal(n, 2);
  assert.equal('where' in s, false);
});

// Nook's DOM-free rules: preferences (storage keys, resolution, re-baseline) and the model (quick slots,
// menu groups). Runs under Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPrefs, writePrefs, resetPrefs, SHARED, appKey} from '../../src/compositions/nook/prefs.js';

const D = {sensitivity: 'normal', haptics: true, holdHints: undefined, hinted: false}; // the defaults of the person's settings
import {quickSlots, menuGroups, capFor, isQuick} from '../../src/compositions/nook/model.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m};
};

test('prefs: storage keys follow the one scheme, x3ui:v1:shared:nook and x3ui:v1:app:<id>:nook', () => {
  assert.equal(SHARED, 'x3ui:v1:shared:nook');
  assert.equal(appKey('tomo'), 'x3ui:v1:app:tomo:nook');
});

test('prefs: off by default, right hand, auto handle; the app default and hand apply when nothing is stored', () => {
  assert.deepEqual(readPrefs(memory(), 'a'), {...D, enabled: false, hand: 'right', handle: 'auto'});
  assert.deepEqual(readPrefs(memory(), 'a', {enabled: true, hand: 'left'}), {...D, enabled: true, hand: 'left', handle: 'auto'});
  assert.deepEqual(readPrefs(null, 'a'), {...D, enabled: false, hand: 'right', handle: 'auto'}, 'no storage at all');
});

test('prefs: enabled resolves app -> shared -> default; hand is shared; handle is per app', () => {
  const s = memory();
  writePrefs(s, 'a', {enabled: true, handle: 'floating', hand: 'left'});
  assert.deepEqual(readPrefs(s, 'a'), {...D, enabled: true, hand: 'left', handle: 'floating'});
  assert.deepEqual(readPrefs(s, 'b'), {...D, enabled: false, hand: 'left', handle: 'auto'}, 'another app: only the hand carries over');
  writePrefs(s, 'b', {enabled: true}, {everywhere: true});
  assert.equal(readPrefs(s, 'c').enabled, true, 'everywhere: every app without its own choice');
  writePrefs(s, 'c', {enabled: false});
  assert.equal(readPrefs(s, 'c').enabled, false, 'an app choice wins over everywhere');
  assert.equal(JSON.parse(s.getItem(appKey('a'))).v, 1);
});

test('prefs: a wrong version, bad JSON or a wrong shape reads as nothing stored (re-baseline)', () => {
  const s = memory({[SHARED]: '{"v":0,"hand":"left","enabled":true}', [appKey('a')]: 'not json'});
  assert.deepEqual(readPrefs(s, 'a'), {...D, enabled: false, hand: 'right', handle: 'auto'});
  s.setItem(appKey('a'), '{"v":1,"enabled":"yes","handle":"sideways"}');
  assert.deepEqual(readPrefs(s, 'a'), {...D, enabled: false, hand: 'right', handle: 'auto'});
});

test('prefs: a legacy "hidden" handle resolves like auto; writes normalise unknown values', () => {
  const s = memory({[appKey('a')]: '{"v":1,"handle":"hidden"}'});
  assert.equal(readPrefs(s, 'a').handle, 'auto');
  writePrefs(s, 'a', {handle: 'hidden', hand: 'up'});
  assert.deepEqual(readPrefs(s, 'a'), {...D, enabled: false, hand: 'right', handle: 'auto'});
});

test('prefs: reset forgets the app record but keeps the shared hand; storage errors are swallowed', () => {
  const s = memory();
  writePrefs(s, 'a', {enabled: true, hand: 'left'});
  resetPrefs(s, 'a');
  assert.deepEqual(readPrefs(s, 'a'), {...D, enabled: false, hand: 'left', handle: 'auto'});
  const broken = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); }};
  assert.doesNotThrow(() => { writePrefs(broken, 'a', {enabled: true}); resetPrefs(broken, 'a'); });
  assert.equal(readPrefs(broken, 'a').enabled, false);
});

test('prefs: sensitivity, haptics and hold hints belong to the person (shared); hinted to the app; bad values read as defaults', () => {
  const s = memory();
  writePrefs(s, 'a', {sensitivity: 'gentle', haptics: false, holdHints: false, hinted: true});
  assert.deepEqual(readPrefs(s, 'b'), {...D, enabled: false, hand: 'right', handle: 'auto', sensitivity: 'gentle', haptics: false, holdHints: false}, 'another app: the shared settings carry, hinted does not');
  assert.equal(readPrefs(s, 'a').hinted, true);
  writePrefs(s, 'a', {sensitivity: 'wild'});
  assert.equal(readPrefs(s, 'a').sensitivity, 'normal');
  resetPrefs(s, 'a');
  assert.equal(readPrefs(s, 'a').hinted, false, 'reset shows the first-run hint again');
  assert.equal(readPrefs(s, 'a').haptics, false, 'shared settings survive an app reset');
  s.setItem(SHARED, JSON.stringify({v: 1, sensitivity: 'quick'})); // P3.2 stored it here already
  assert.equal(readPrefs(s, 'a').sensitivity, 'quick');
});

const st = (name, o = {}) => ({name, label: name, icon: 'x', quick: false, order: 0, enabled: true, listed: true, group: 'G', priority: 0, when: undefined, ...o});

test('model: quick is explicit: a number or true plus an icon; higher numbers first, true as 0, ties by registration', () => {
  const list = [
    st('a', {quick: 10, order: 1}), st('b', {quick: true, order: 2}), st('c', {quick: 99, order: 3}),
    st('d', {quick: 10, order: 4}), st('e', {order: 5}), st('f', {quick: 50, icon: undefined, order: 6}),
    st('nook.menu', {quick: 100, order: 7}), st('quick.1', {quick: 100, order: 8}),
  ];
  assert.deepEqual(quickSlots(list).map(s => s.name), ['c', 'a', 'd', 'b']);
  assert.equal(isQuick(list[5]), false, 'no icon, no strip');
});

test('model: slots never move when an item becomes unavailable: it stays in place (dimmed by the surface)', () => {
  const list = [st('a', {quick: 3, order: 1}), st('b', {quick: 2, order: 2}), st('c', {quick: 1, order: 3})];
  const before = quickSlots(list).map(s => s.name);
  list[1].enabled = false;
  list[1].unavailable = 'needs a book';
  const after = quickSlots(list);
  assert.deepEqual(after.map(s => s.name), before);
  assert.equal(after[1].enabled, false);
});

test('model: the cap is by room on touch (4 to 6) and 9 with a keyboard; a scope narrows the slots', () => {
  assert.deepEqual([320, 390, 430, 1200].map(width => capFor({touch: true, width})), [4, 5, 6, 6]);
  assert.equal(capFor({touch: false, width: 320}), 9);
  const list = Array.from({length: 12}, (_, i) => st(`c${i}`, {quick: 20 - i, order: i}));
  assert.equal(quickSlots(list, {cap: 5}).length, 5);
  assert.deepEqual(quickSlots(list, {only: new Set(['c7', 'c2'])}).map(s => s.name), ['c2', 'c7']);
});

test('model: menu groups: live-here groups first, app groups in order, nook last; quick.* and unlisted left out', () => {
  const list = [
    st('nook.enabled', {group: 'Nook', order: 1}),
    st('go.home', {group: 'Go to', order: 2}),
    st('fmt.bold', {group: 'Format', order: 3, when: 'editor.focused'}),
    st('go.lib', {group: 'Go to', order: 4, priority: 5}),
    st('quick.1', {group: 'Nook', order: 5}),
    st('hidden', {group: 'Go to', order: 6, listed: false}),
    st('fmt.it', {group: 'Format', order: 7, enabled: false, when: 'x'}),
  ];
  const g = menuGroups(list);
  assert.deepEqual(g.map(x => x.label), ['Format', 'Go to', 'Nook']);
  assert.deepEqual(g[1].items.map(s => s.name), ['go.lib', 'go.home'], 'priority, then order');
  assert.deepEqual(g[0].items.map(s => s.name), ['fmt.bold', 'fmt.it'], 'unavailable items stay listed');
  list[2].enabled = false;
  assert.deepEqual(menuGroups(list).map(x => x.label), ['Go to', 'Format', 'Nook'], 'nothing live here: registration order');
  assert.deepEqual(menuGroups(list, {only: new Set(['fmt.it'])}).map(x => x.label), ['Format', 'Nook'], 'a scope keeps nook\'s own');
});

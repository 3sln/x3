// Nook's DOM-free model (quick slots, the person's quick order, menu groups); its preferences are settings
// (test/node/settings.test.mjs, test/dom/nook.test.js). Runs under Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickSlots, menuGroups, capFor, isQuick} from '../../src/compositions/nook/model.js';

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

test('model: the person\'s quick order replaces the app\'s ranking; unknown names and icon-less or own commands are skipped', () => {
  const list = [st('a', {quick: 1}), st('b', {quick: 9}), st('c'), st('d', {icon: undefined}), st('nook.menu'), st('e', {quick: 5})];
  assert.deepEqual(quickSlots(list, {order: ['c', 'gone', 'a', 'd', 'nook.menu']}).map(s => s.name), ['c', 'a']);
  assert.deepEqual(quickSlots(list, {order: ['c', 'a', 'e'], cap: 2}).map(s => s.name), ['c', 'a'], 'capped');
  assert.deepEqual(quickSlots(list, {order: ['c', 'a'], only: new Set(['a'])}).map(s => s.name), ['a'], 'a scope still narrows');
  assert.deepEqual(quickSlots(list, {order: null}).map(s => s.name), ['b', 'e', 'a'], 'null: the app\'s quick ranking');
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

// Nook's DOM-free model (quick slots, the person's quick order, menu groups); its options are preferences
// (test/node/preferences.test.mjs, test/dom/nook.test.js). Runs under Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickSlots, menuGroups, capFor, isQuick, quickContext, orderFor, pinned, prefItems, valueText} from '../../src/compositions/nook/model.js';
import {createPrefs} from '../../src/compositions/preferences/prefs.js';
import {memoryStore} from '../../src/compositions/preferences/store.js';
import {BUILTIN, validate, check, format} from '../../src/compositions/adaptive-fields/schema.js';
import {cell} from '../../src/internal/cells.js';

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

// an audiobook app: while playing the transport items, in the library search and sort (quick: {rank, when})
const book = (name, o = {}) => st(name, {quick: {rank: 0}, quickRank: 0, quickOn: true, quickCtx: false, ...o});
const player = () => [
  book('speed', {order: 1, quick: {rank: 90, when: 1}, quickRank: 90, quickCtx: true, quickOn: true}),
  book('sleep', {order: 2, quick: {rank: 80, when: 1}, quickRank: 80, quickCtx: true, quickOn: true}),
  book('bookmark', {order: 3, quick: {rank: 70, when: 1}, quickRank: 70, quickCtx: true, quickOn: true}),
  book('find', {order: 4, quick: {rank: 95, when: 1}, quickRank: 95, quickCtx: true, quickOn: false}),
  book('sort', {order: 5, quick: {rank: 60, when: 1}, quickRank: 60, quickCtx: true, quickOn: false}),
  book('theme', {order: 6, quick: 10, quickRank: 10}),
];

test('model: quick {rank, when}: only the items whose context holds are candidates, ranked, and the slots hold still while the context does', () => {
  const list = player();
  assert.deepEqual(quickSlots(list).map(s => s.name), ['speed', 'sleep', 'bookmark', 'theme'], 'playing');
  assert.equal(quickContext(list), 'bookmark,sleep,speed');
  list[2].enabled = false; // an unavailable item keeps its place
  assert.deepEqual(quickSlots(list).map(s => s.name), ['speed', 'sleep', 'bookmark', 'theme']);
  // the library: the other context-bound items hold
  for (const s of list) if (s.quickCtx) s.quickOn = !s.quickOn;
  assert.deepEqual(quickSlots(list).map(s => s.name), ['find', 'sort', 'theme'], 'library');
  assert.equal(quickContext(list), 'find,sort');
  assert.equal(quickContext(list, {only: new Set(['sort'])}), 'sort', 'a scope narrows the context too');
});

test('model: a person\'s order is per context; a list applies everywhere; their choice beats the ranks', () => {
  const list = player();
  const here = quickContext(list), mine = {[here]: ['theme', 'speed'], '*': ['find']};
  assert.deepEqual(quickSlots(list, {order: mine}).map(s => s.name), ['theme', 'speed']);
  for (const s of list) if (s.quickCtx) s.quickOn = !s.quickOn;
  assert.deepEqual(quickSlots(list, {order: {[here]: ['theme']}}).map(s => s.name), ['find', 'sort', 'theme'], 'another context keeps the app\'s ranking');
  assert.deepEqual(quickSlots(list, {order: mine}).map(s => s.name), ['find'], 'the "*" list is the fallback');
  assert.equal(orderFor(['a'], 'x')[0], 'a');
  assert.equal(orderFor(null, 'x'), null);
});

test('model: pinning writes the context\'s own list from the slots shown now', () => {
  const list = player(), here = quickContext(list), slots = quickSlots(list);
  const added = pinned(null, here, slots.filter(s => s.name !== 'theme'), 'theme', true);
  assert.deepEqual(added[here], ['speed', 'sleep', 'bookmark', 'theme']);
  const removed = pinned(added, here, slots, 'sleep', false);
  assert.deepEqual(removed[here], ['speed', 'bookmark', 'theme']);
  assert.deepEqual(pinned(['x'], here, slots, 'speed', false)['*'], ['x'], 'a list that applied everywhere stays the fallback');
});

test('model: menu groups carry the group\'s icon', () => {
  const g = menuGroups([st('a', {group: 'Playback', groupIcon: 'play'}), st('b', {group: 'Playback', groupIcon: 'play'}), st('c', {group: 'Other'})]);
  assert.deepEqual(g.map(x => [x.label, x.icon]), [['Playback', 'play'], ['Other', undefined]]);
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

import {SPOTS, orientationOf, resolveSpot, cornerOf, nearest, step, cycle, placementOf, basisOf, touchBasis, inwardOf, mirror, dockPoint, edgeOf} from '../../src/compositions/nook/position.js';

test('position: the spots are the four corners plus the middles of the two long edges', () => {
  assert.deepEqual(SPOTS.portrait.slice(4), ['left-center', 'right-center']);
  assert.deepEqual(SPOTS.landscape.slice(4), ['top-center', 'bottom-center']);
  assert.equal(SPOTS.portrait.length, 6);
  assert.equal(orientationOf(390, 800), 'portrait');
  assert.equal(orientationOf(800, 390), 'landscape');
  assert.equal(orientationOf(500, 500), 'landscape', 'a square counts as landscape');
});

test('position: one remembered spot per orientation; a corner carries over, an edge middle maps to its nearest corner', () => {
  assert.equal(resolveSpot({}, 'portrait'), 'bottom-right', 'default: the bottom corner on the person\'s side');
  assert.equal(resolveSpot({}, 'landscape', 'left'), 'bottom-left');
  assert.equal(resolveSpot({portrait: 'top-left'}, 'landscape'), 'top-left', 'a corner carries over');
  assert.equal(resolveSpot({portrait: 'left-center'}, 'landscape'), 'bottom-left', 'an edge middle becomes a corner');
  assert.equal(resolveSpot({portrait: 'right-center'}, 'landscape'), 'bottom-right');
  assert.equal(resolveSpot({landscape: 'top-center'}, 'portrait', 'left'), 'top-left');
  assert.equal(resolveSpot({portrait: 'left-center', landscape: 'top-right'}, 'portrait'), 'left-center', 'its own wins');
  assert.equal(resolveSpot({portrait: 'top-center'}, 'portrait'), 'bottom-right', 'a middle that is not on offer in this orientation is ignored');
  assert.equal(resolveSpot({portrait: 'auto', landscape: 'auto'}, 'portrait'), 'bottom-right');
  assert.equal(cornerOf('bottom-center', 'left'), 'bottom-left');
});

test('position: nearest spot, arrow steps, cycling, mirroring', () => {
  const spots = SPOTS.portrait;
  assert.equal(nearest(5, 790, 390, 800, spots), 'bottom-left');
  assert.equal(nearest(380, 400, 390, 800, spots), 'right-center');
  assert.equal(nearest(100, 20, 390, 800, spots), 'top-left', 'a landscape-only middle is not on offer');
  assert.equal(step('bottom-right', 'ArrowLeft', spots, 390, 800), 'bottom-left');
  assert.equal(step('bottom-right', 'ArrowUp', spots, 390, 800), 'right-center');
  assert.equal(step('right-center', 'ArrowUp', spots, 390, 800), 'top-right');
  assert.equal(step('bottom-right', 'ArrowRight', spots, 390, 800), 'bottom-right', 'nothing that way: stay');
  assert.equal(cycle('top-right', spots), 'left-center');
  assert.equal(cycle('bottom-right', spots, -1), 'right-center');
  assert.equal(mirror('bottom-left'), 'bottom-right');
  assert.equal(mirror('top-center'), 'top-center');
});

test('position: menus open inward; the swipe geometry follows the edge', () => {
  assert.equal(placementOf('bottom-right'), 'top-end');
  assert.equal(placementOf('bottom-right', true), 'top-start');
  assert.equal(placementOf('top-left'), 'bottom-start');
  assert.equal(placementOf('left-center'), 'right');
  assert.equal(placementOf('right-center'), 'left');
  assert.equal(placementOf('top-center'), 'bottom');
  assert.deepEqual(basisOf('bottom-right'), {axis: 'x', dir: -1, away: {x: 0, y: -1}});
  assert.deepEqual(basisOf('top-left'), {axis: 'x', dir: 1, away: {x: 0, y: 1}});
  assert.deepEqual(basisOf('left-center'), {axis: 'y', dir: 0, away: {x: 1, y: 0}});
  assert.deepEqual(basisOf('bottom-center'), {axis: 'x', dir: 0, away: {x: 0, y: -1}});
  assert.equal(edgeOf('top-right'), 'top');
  assert.deepEqual(dockPoint('left-center', {left: 0, top: 100, width: 48, height: 64}).dir, 'r');
});

test('touchBasis: horizontal is the quick strip, vertical the groups strip, the diagonal the menu, at every spot', () => {
  assert.deepEqual(inwardOf('bottom-right'), {x: -1, y: -1});
  assert.deepEqual(inwardOf('top-left'), {x: 1, y: 1});
  assert.deepEqual(inwardOf('left-center'), {x: 1, y: 0}, 'an edge middle is free along its edge');
  assert.deepEqual(inwardOf('top-center'), {x: 0, y: 1});
  assert.deepEqual(touchBasis('bottom-right', 'q'), {axis: 'x', dir: -1, away: {x: 0, y: -1}});
  assert.deepEqual(touchBasis('top-right', 'g'), {axis: 'y', dir: 1, away: {x: -1, y: 0}});
  assert.deepEqual(touchBasis('bottom-left', 'g'), {axis: 'y', dir: -1, away: {x: 1, y: 0}});
  assert.deepEqual(touchBasis('left-center', 'q'), {axis: 'x', dir: 1, away: {x: 0, y: -1}}, 'across: inward; its options go up');
  assert.deepEqual(touchBasis('left-center', 'g', 0, 5), {axis: 'y', dir: 1, away: {x: 1, y: 0}}, 'along the edge the swipe decides');
  assert.equal(touchBasis('left-center', 'g', 0, -5).dir, -1);
  assert.equal(touchBasis('bottom-center', 'q', -4, 0).dir, -1);
  assert.deepEqual(touchBasis('bottom-center', 'g'), {axis: 'y', dir: -1, away: {x: 1, y: 0}});
  const d = touchBasis('top-right', 'd').away;
  assert.ok(Math.abs(d.x + Math.SQRT1_2) < 1e-12 && Math.abs(d.y - Math.SQRT1_2) < 1e-12);
  assert.deepEqual(touchBasis('left-center', 'd').away, {x: 1, y: 0});
});

test('model: preferences with `quick` are nook items: ranked with the commands, grouped, carrying their field and value', async () => {
  const types = new Map(Object.entries(BUILTIN));
  const fields = {validate: (f, v) => validate(types.get(f.type), f, v), check: f => check(f, types)};
  const prefs = createPrefs({fields, stores: {m: memoryStore()}});
  const playing = cell(true);
  prefs.define([
    {id: 'reading.size', label: 'Text size', group: 'Reading', icon: 'text', type: 'choice', options: [{value: 's', label: 'Small'}, {value: 'l', label: 'Large'}], default: 's', quick: 60},
    {id: 'reading.dark', label: 'Dark shelf', group: 'Reading', icon: 'dark', type: 'toggle', default: false, quick: {rank: 95, when: playing}},
    {id: 'reading.font', label: 'Font', group: 'Reading', type: 'text', default: 'Serif'}, // no quick: not in the nook
  ]);
  const items = prefItems(prefs, g => (g === 'Reading' ? 'book' : undefined));
  assert.deepEqual(items.map(s => [s.name, s.type, s.value, s.groupIcon]), [['reading.size', 'choice', 's', 'book'], ['reading.dark', 'toggle', false, 'book']]);
  assert.equal(items[0].pref, prefs.field('reading.size'), 'the item carries its field (its fast path)');
  assert.deepEqual([items[1].quickRank, items[1].quickCtx, items[1].quickOn], [95, true, true]);
  const list = [st('play', {quick: 99, order: 1}), st('note', {quick: 50, order: 2}), ...items];
  assert.deepEqual(quickSlots(list).map(s => s.name), ['play', 'reading.dark', 'reading.size', 'note']);
  playing.setValue(false);
  assert.deepEqual(quickSlots([...list.slice(0, 2), ...prefItems(prefs)]).map(s => s.name), ['play', 'reading.size', 'note'], 'its `when` holds no longer');
  assert.deepEqual(menuGroups(list).map(g => [g.label, g.items.map(s => s.name)]), [['G', ['play', 'note']], ['Reading', ['reading.size', 'reading.dark']]]);
  await prefs.set('reading.size', 'l');
  const fmt = (f, v) => format(types.get(f.type), f, v);
  assert.equal(valueText(prefItems(prefs)[0], fmt), 'Large');
  assert.equal(valueText(items[1], fmt), null, 'a toggle shows its state, not a value');
  assert.equal(valueText(st('play'), fmt), null, 'a command holds no value');
});

// Anchors (internal): purpose and shape in, geometry out; providers that are off, disconnected, boxless or
// inert under the topmost modal are skipped. Runs without a DOM: the ui is a double.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {anchors, inertUnderModal} from '../../src/internal/anchors.js';
import {place} from '../../src/core/place.js';

const node = (name, parent = null, box = {left: 10, top: 20, width: 100, height: 40}) => ({
  name, parentNode: parent, isConnected: true,
  getBoundingClientRect: () => ({...box, right: box.left + box.width, bottom: box.top + box.height}),
});
function fakeUi() {
  const layers = new EventTarget();
  layers.topModal = null;
  const win = {EventTarget, Event, innerWidth: 1000, innerHeight: 800};
  return {win, layers, place};
}

test('with no provider, status defaults to the bottom centre of the visible viewport', () => {
  const r = anchors(fakeUi()).resolve('status');
  assert.deepEqual([r.id, r.rect.x, r.rect.y, r.placement], ['viewport', 500, 800, 'top-center']);
});

test('hints default to the bottom end corner; an unknown purpose falls back to status', () => {
  const a = anchors(fakeUi());
  assert.equal(a.resolve('hints').placement, 'top-end');
  assert.equal(a.resolve('whatever').placement, 'top-center');
});

test('a provider wins over the default, and the highest priority wins', () => {
  const a = anchors(fakeUi());
  a.provide('status', {id: 'low', rect: () => ({x: 1, y: 2}), placement: 'top-start'});
  a.provide('status', {id: 'high', priority: 5, rect: () => ({x: 3, y: 4}), placement: 'top-end', offset: 12});
  const r = a.resolve('status');
  assert.deepEqual([r.id, r.rect.x, r.placement, r.offset], ['high', 3, 'top-end', 12]);
});

test('the shape picks a placement; element providers answer with their box', () => {
  const a = anchors(fakeUi());
  a.provide('hints', {id: 'n', element: node('n'), placement: {row: 'right-start', column: 'top-end'}});
  assert.equal(a.resolve('hints', {shape: 'row'}).placement, 'right-start');
  const col = a.resolve('hints');
  assert.equal(col.placement, 'top-end');
  assert.deepEqual([col.rect.x, col.rect.y, col.rect.width], [10, 20, 100]);
});

test('a provider that is off (when), disconnected or boxless is skipped', () => {
  const a = anchors(fakeUi());
  let on = false;
  const gone = node('gone'), empty = node('empty', null, {left: 0, top: 0, width: 0, height: 0});
  a.provide('status', {id: 'off', priority: 9, rect: () => ({x: 0, y: 0}), when: () => on});
  a.provide('status', {id: 'gone', priority: 8, element: gone});
  a.provide('status', {id: 'empty', priority: 7, element: empty});
  gone.isConnected = false;
  assert.equal(a.resolve('status').id, 'viewport');
  on = true;
  assert.equal(a.resolve('status').id, 'off');
});

test('inert under the topmost modal: an element provider is skipped, inside the modal it is not', () => {
  const ui = fakeUi();
  const a = anchors(ui);
  const dialog = node('dialog'), outside = node('outside'), inside = node('inside', dialog);
  a.provide('status', {id: 'outside', priority: 2, element: outside});
  a.provide('status', {id: 'inside', priority: 1, element: inside});
  assert.equal(a.resolve('status').id, 'outside');
  ui.layers.topModal = {container: dialog, el: dialog};
  assert.equal(a.resolve('status').id, 'inside');
  assert.equal(inertUnderModal(ui, outside), true);
});

test('regression: the inert check also applies to a provider that answers with rect()', () => {
  const ui = fakeUi();
  const a = anchors(ui);
  const dialog = node('dialog'), frame = node('nook-frame');
  a.provide('status', {id: 'nook', element: frame, rect: () => ({x: 5, y: 6, width: 10, height: 10}), placement: 'top-start'});
  assert.equal(a.resolve('status').id, 'nook');
  ui.layers.topModal = {container: dialog, el: dialog};
  assert.equal(a.resolve('status').id, 'viewport', 'a suspended nook never captures toasts under a plain modal');
  ui.layers.topModal = null;
  assert.equal(a.resolve('status').id, 'nook');
});

test('an element given as a function is read at resolve time', () => {
  const a = anchors(fakeUi());
  let el = null;
  a.provide('status', {id: 'late', element: () => el, rect: () => ({x: 1, y: 1})});
  assert.equal(a.resolve('status').id, 'late', 'no element yet: nothing to judge');
  el = node('el');
  el.isConnected = false;
  assert.equal(a.resolve('status').id, 'viewport');
});

test('provide returns a disposer; change fires for providers, changed() and layer changes, coalesced', async () => {
  const ui = fakeUi();
  const a = anchors(ui);
  let n = 0;
  a.addEventListener('change', () => n++);
  const off = a.provide('status', {id: 'x', rect: () => ({x: 0, y: 0})});
  a.changed();
  ui.layers.dispatchEvent(new Event('change'));
  await Promise.resolve();
  assert.equal(n, 1);
  assert.deepEqual(a.ids('status'), ['x']);
  off();
  off();
  await Promise.resolve();
  assert.equal(n, 2);
  assert.deepEqual(a.ids('status'), []);
});

test('one registry per ui, gone after dispose', () => {
  const ui = fakeUi();
  const a = anchors(ui);
  assert.equal(anchors(ui), a);
  a.dispose();
  assert.notEqual(anchors(ui), a);
});

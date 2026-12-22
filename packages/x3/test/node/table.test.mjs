// The table's pure rules and the roving grid's key steps (DOM-free).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextSort, sortRows, selectState, rangeOf, pageOf, keyOf} from '../../src/compositions/table/logic.js';
import {gridStep} from '../../src/core/roving-grid.js';

test('nextSort: a column starts at its natural direction, then flips', () => {
  assert.deepEqual(nextSort(null, {id: 'name', sort: true}), {column: 'name', direction: 'ascending'});
  assert.deepEqual(nextSort(null, {id: 'size', sort: 'descending'}), {column: 'size', direction: 'descending'});
  assert.deepEqual(nextSort({column: 'size', direction: 'descending'}, {id: 'size', sort: 'descending'}), {column: 'size', direction: 'ascending'});
  assert.deepEqual(nextSort({column: 'size', direction: 'ascending'}, {id: 'name', sort: true}), {column: 'name', direction: 'ascending'});
});

test('sortRows: numbers as numbers, text numerically and case-blind, empties last, stable', () => {
  const rows = [{id: 1, n: 10, s: 'file10'}, {id: 2, n: 9, s: 'File9'}, {id: 3, n: null, s: ''}, {id: 4, n: 9, s: 'file9'}];
  assert.deepEqual(sortRows(rows, {column: 'n', direction: 'ascending'}).map(r => r.id), [2, 4, 1, 3]);
  assert.deepEqual(sortRows(rows, {column: 'n', direction: 'descending'}).map(r => r.id), [1, 2, 4, 3]);
  assert.deepEqual(sortRows(rows, {column: 's', direction: 'ascending'}).map(r => r.id), [2, 4, 1, 3]);
  assert.deepEqual(sortRows(rows, null).map(r => r.id), [1, 2, 3, 4]);
  assert.notEqual(sortRows(rows, null), rows);
});

test('sortRows reads a cell object by its value, else its text', () => {
  const rows = [{id: 'a', size: {text: '2 KB', value: 2048}}, {id: 'b', size: {text: '1 MB', value: 1048576}}, {id: 'c', size: {text: '900 B', value: 900}}];
  assert.deepEqual(sortRows(rows, {column: 'size', direction: 'ascending'}).map(r => r.id), ['c', 'a', 'b']);
  assert.equal(keyOf({text: 'x'}), 'x');
  assert.equal(keyOf(5), 5);
});

test('selectState, rangeOf and pageOf', () => {
  assert.equal(selectState(['a', 'b'], new Set(['a', 'b', 'z'])), 'all');
  assert.equal(selectState(['a', 'b'], new Set(['b'])), 'some');
  assert.equal(selectState(['a', 'b'], new Set()), 'none');
  assert.equal(selectState([], new Set(['a'])), 'none');
  assert.deepEqual(rangeOf(['a', 'b', 'c', 'd'], 'd', 'b'), ['b', 'c', 'd']);
  assert.deepEqual(rangeOf(['a', 'b'], 'x', 'b'), ['b']);
  assert.deepEqual(pageOf(1000, 50, 3), {page: 3, pages: 20, start: 150, end: 200});
  assert.deepEqual(pageOf(1000, 50, 99), {page: 19, pages: 20, start: 950, end: 1000});
  assert.deepEqual(pageOf(0, 50, 2), {page: 0, pages: 1, start: 0, end: 0});
  assert.deepEqual(pageOf(51, 50, -1), {page: 0, pages: 2, start: 0, end: 50});
});

const counts = [4, 4, 4, 2, 4]; // a short row (fewer visible cells) in the middle
const step = (at, key, o = {}) => gridStep(at, key, {counts, ...o});

test('gridStep: arrows move one cell and stop at the edges; columns clamp to a short row', () => {
  assert.deepEqual(step({row: 1, col: 1}, 'ArrowRight'), {row: 1, col: 2});
  assert.deepEqual(step({row: 1, col: 3}, 'ArrowRight'), {row: 1, col: 3});
  assert.deepEqual(step({row: 1, col: 0}, 'ArrowLeft'), {row: 1, col: 0});
  assert.deepEqual(step({row: 2, col: 3}, 'ArrowDown'), {row: 3, col: 1});
  assert.deepEqual(step({row: 0, col: 2}, 'ArrowUp'), {row: 0, col: 2});
  assert.deepEqual(step({row: 4, col: 2}, 'ArrowDown'), {row: 4, col: 2});
  assert.equal(step({row: 0, col: 0}, 'a'), null);
  assert.equal(gridStep({row: 0, col: 0}, 'ArrowDown', {counts: []}), null);
});

test('gridStep: the side arrows follow the text direction', () => {
  assert.deepEqual(step({row: 1, col: 1}, 'ArrowLeft', {rtl: true}), {row: 1, col: 2});
  assert.deepEqual(step({row: 1, col: 1}, 'ArrowRight', {rtl: true}), {row: 1, col: 0});
});

test('gridStep: Home/End in the row, Ctrl+Home/End in the grid, PageUp/PageDown by the page', () => {
  assert.deepEqual(step({row: 2, col: 2}, 'Home'), {row: 2, col: 0});
  assert.deepEqual(step({row: 2, col: 1}, 'End'), {row: 2, col: 3});
  assert.deepEqual(step({row: 2, col: 2}, 'Home', {mod: true}), {row: 0, col: 0});
  assert.deepEqual(step({row: 2, col: 0}, 'End', {mod: true}), {row: 4, col: 3});
  assert.deepEqual(step({row: 0, col: 2}, 'PageDown', {page: 2}), {row: 2, col: 2});
  assert.deepEqual(step({row: 1, col: 2}, 'PageDown'), {row: 4, col: 2});
  assert.deepEqual(step({row: 4, col: 3}, 'PageUp', {page: 2}), {row: 2, col: 3});
});

test('gridStep with row focus: -1 is the row; ArrowRight enters, ArrowLeft leaves, Home/End go to the first and last row', () => {
  const o = {rows: true};
  assert.deepEqual(step({row: 1, col: -1}, 'ArrowDown', o), {row: 2, col: -1});
  assert.deepEqual(step({row: 1, col: -1}, 'ArrowRight', o), {row: 1, col: 0});
  assert.deepEqual(step({row: 1, col: 0}, 'ArrowLeft', o), {row: 1, col: -1});
  assert.deepEqual(step({row: 1, col: -1}, 'ArrowLeft', o), {row: 1, col: -1});
  assert.deepEqual(step({row: 2, col: -1}, 'Home', o), {row: 0, col: -1});
  assert.deepEqual(step({row: 2, col: -1}, 'End', o), {row: 4, col: -1});
  assert.deepEqual(step({row: 2, col: 2}, 'Home', o), {row: 2, col: 0});
  assert.deepEqual(step({row: 2, col: 2}, 'End', {...o, mod: true}), {row: 4, col: -1});
});

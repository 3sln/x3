import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createContext, terms, WEIGHT} from '../../src/spine/context.js';

// No DOM: manual flags, evaluation, weights and labels are pure.
const fresh = () => createContext({window: {}});

test('terms accepts strings and arrays, ignores functions and blanks', () => {
  assert.deepEqual(terms('  a  !b '), ['a', '!b']);
  assert.deepEqual(terms(['a', '', '!b']), ['a', '!b']);
  assert.deepEqual(terms(() => true), []);
  assert.deepEqual(terms(undefined), []);
});

test('matches: all-of, negation, function escape hatch, empty', () => {
  const c = fresh();
  assert.equal(c.matches(), true);
  assert.equal(c.matches('a'), false);
  assert.equal(c.matches('!a'), true);
  c.set('a');
  assert.equal(c.matches('a !b'), true);
  c.set('b');
  assert.equal(c.matches(['a', '!b']), false);
  assert.equal(c.matches(ctx => ctx.has('a') && ctx.has('b')), true);
  c.set('a', false);
  assert.equal(c.has('a'), false);
});

test('specificity weighs by kind (D027); negation weighs like its term', () => {
  const c = fresh();
  c.define('table.focused', {kind: 'focus'});
  c.define('player.visible', {kind: 'visible'});
  const sp = w => c.specificity(w);
  assert.equal(sp(), 0);
  assert.equal(sp('table.focused'), WEIGHT.focus);
  assert.equal(sp('player.visible'), WEIGHT.visible);
  assert.equal(sp('card.revealed'), WEIGHT.manual);
  assert.equal(sp('!card.revealed'), WEIGHT.manual);
  assert.equal(sp(() => true), 1);
  assert.equal(sp('table.focused !card.revealed player.visible'), 4 + 2 + 1);
  // the suffix alone implies the kind, even before anything is defined
  assert.equal(sp('x.focused'), 4);
  assert.equal(sp('x.visible'), 1);
});

test('resolution table: the most specific live binding wins', () => {
  const c = fresh();
  const bindings = [
    {id: 'audio.toggle', when: 'player.visible'},
    {id: 'study.reveal', when: '!card.revealed'},
    {id: 'table.next', when: 'table.focused'},
    {id: 'fn', when: () => true},
    {id: 'global'},
  ];
  // Without DOM sources the focus/visible flags are manual stand-ins; the weights still come from the id suffix.
  const winner = () => bindings.filter(b => c.matches(b.when)).sort((a, b) => c.compare(a.when, b.when)).map(b => b.id);
  c.set('player.visible');
  assert.deepEqual(winner(), ['study.reveal', 'audio.toggle', 'fn', 'global']);
  c.set('card.revealed');
  assert.deepEqual(winner(), ['audio.toggle', 'fn', 'global']);
  c.set('table.focused');
  assert.equal(winner()[0], 'table.next');
});

test('labels and chips', () => {
  const c = fresh();
  c.define('table.editing', {label: 'Editing a cell', not: 'Not editing'});
  c.define('history.undo', {label: 'Undo available'});
  assert.equal(c.label('table.editing'), 'Editing a cell');
  assert.equal(c.label('!table.editing'), 'Not editing');
  assert.equal(c.label('!history.undo'), 'Not: undo available');
  assert.equal(c.label('mystery'), 'mystery');
  c.set('history.undo');
  assert.deepEqual(c.chips('history.undo !table.editing').map(x => [x.label, x.live]), [['Undo available', true], ['Not editing', true]]);
  assert.equal(c.chips(() => 1)[0].label, '(custom condition)');
  assert.deepEqual(c.active(), [{id: 'history.undo', label: 'Undo available'}]);
});

test('unknown flags a typo but not defined or set names', () => {
  const c = fresh();
  c.define('a');
  c.set('b');
  c.set('b', false);
  assert.deepEqual(c.unknown('a !b !typo'), ['typo']);
});

test('subscribe coalesces a burst into one call; version counts; unsubscribe works', async () => {
  const c = fresh();
  let calls = 0, events = 0;
  const off = c.subscribe(() => calls++);
  c.addEventListener('change', () => events++);
  const v = c.version;
  c.set('a'); c.set('b'); c.set('a', false);
  c.set('b', true); // no-op: already set
  assert.equal(c.version, v + 3);
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(events, 1);
  off();
  c.set('z');
  await Promise.resolve();
  assert.equal(calls, 1);
});

test('freeze is counted, idempotent per release and exposes frozen', () => {
  const c = fresh();
  const a = c.freeze(), b = c.freeze();
  assert.equal(c.frozen, true);
  a(); a();
  assert.equal(c.frozen, true);
  b();
  assert.equal(c.frozen, false);
});

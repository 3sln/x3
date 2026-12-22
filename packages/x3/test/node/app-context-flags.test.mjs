import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFlags, all, any, not, holds, specificity, compare, terms, chips, fromAttribute, WEIGHT} from '../../src/core/flags.js';
import {cell} from '../../src/internal/cells.js';

// No DOM: manual flags, flag cells, combinators, weights and labels are pure.
const fresh = () => createFlags({window: {}});
const tick = () => new Promise(r => setTimeout(r, 0));

test('flag cells: one per id, read the flag now, hold booleans', () => {
  const c = fresh();
  const a = c.cell('a');
  assert.equal(c.cell('a'), a, 'the same cell for the same id');
  assert.equal(a.getValue(), false);
  assert.equal(a.hasValue(), true);
  c.set('a');
  assert.equal(a.getValue(), true);
  assert.equal(c.has('a'), true);
  c.set('a', false);
  assert.equal(a.getValue(), false);
});

test('flag cells notify at once, only when their value moved', () => {
  const c = fresh();
  let a = 0, b = 0;
  c.cell('a').onDirty(() => a++);
  const off = c.cell('b').onDirty(() => b++);
  const v = c.version;
  c.set('a'); c.set('b'); c.set('a', false);
  c.set('b', true); // no-op: already set
  assert.equal(c.version, v + 3);
  assert.equal(a, 2, 'on, then off');
  assert.equal(b, 1);
  c.define('a', {label: 'A'});
  assert.equal(a, 2, 'a label is not a value change');
  // a combinator over flags never reads stale, even while subscribed (memoised)
  const w = not(c.cell('a'));
  w.onDirty(() => {});
  assert.equal(holds(w), true);
  c.set('a');
  assert.equal(holds(w), false);
  off();
  c.set('b', false);
  assert.equal(b, 1, 'unsubscribed');
});

test('a manual flag follows a cell: value, readiness and errors', async () => {
  const c = fresh(), src = cell(0);
  let n = 0;
  c.cell('note.canUndo').onDirty(() => n++);
  c.set('note.canUndo', src);
  assert.equal(c.has('note.canUndo'), false);
  src.setValue(3);
  assert.equal(c.has('note.canUndo'), true, 'truthy is on');
  assert.equal(n, 1);
  // a source with no value yet: the flag cell has none either, and the flag reads as off
  let has = false, boom = null;
  const lazy = {onDirty: fn => src.onDirty(fn), getValue: () => { if (boom) throw boom; return true; }, hasValue: () => { if (boom) throw boom; return has; }};
  c.set('note.canUndo', lazy);
  assert.equal(c.cell('note.canUndo').hasValue(), false);
  assert.equal(c.has('note.canUndo'), false);
  has = true; src.setValue(4);
  await Promise.resolve();
  assert.equal(c.cell('note.canUndo').getValue(), true);
  boom = new Error('store down');
  src.setValue(5);
  await Promise.resolve();
  assert.throws(() => c.cell('note.canUndo').getValue(), /store down/, 'errors propagate through the flag cell');
  assert.equal(c.has('note.canUndo'), false, 'but a failing flag is off for evaluation');
  // replacing the source unsubscribes from the old one; dispose from the last
  c.set('note.canUndo', false);
  await Promise.resolve();
  const before = n;
  src.setValue(6);
  await Promise.resolve();
  assert.equal(n, before, 'the old source is no longer followed');
});

test('all / any / not: Cell<boolean> over flags that carry their structure', async () => {
  const c = fresh();
  const w = all(c.cell('a'), not(c.cell('b')));
  assert.equal(holds(w), false);
  c.set('a');
  assert.equal(holds(w), true);
  c.set('b');
  assert.equal(holds(w), false);
  assert.equal(holds(any(c.cell('x'), c.cell('b'))), true);
  assert.equal(holds(all()), true, 'all of nothing holds');
  assert.equal(holds(undefined), true, 'no when holds');
  let n = 0;
  w.onDirty(() => n++);
  c.set('b', false);
  await Promise.resolve();
  assert.equal(n, 1, 'a combinator notifies when a flag in it moves');
  assert.deepEqual(terms(w), ['a', '!b']);
  assert.equal(terms(any(c.cell('a'), c.cell('b'))), null, 'only a conjunction flattens');
  assert.deepEqual(terms(undefined), []);
});

test('holds: an app cell with no value, or failing, does not hold', () => {
  assert.equal(holds({onDirty: () => () => {}, getValue: () => true, hasValue: () => false}), false);
  assert.equal(holds({onDirty: () => () => {}, getValue: () => { throw new Error('x'); }}), false);
  assert.equal(holds(cell(1)), true);
});

test('specificity weighs by kind (D027); negation weighs like its term; an app cell weighs 1', () => {
  const c = fresh();
  c.define('table.focused', {kind: 'focus'});
  c.define('player.visible', {kind: 'visible'});
  const f = id => c.cell(id);
  assert.equal(specificity(), 0);
  assert.equal(specificity(f('table.focused')), WEIGHT.focus);
  assert.equal(specificity(f('player.visible')), WEIGHT.visible);
  assert.equal(specificity(f('card.revealed')), WEIGHT.manual);
  assert.equal(specificity(not(f('card.revealed'))), WEIGHT.manual);
  assert.equal(specificity(cell(true)), WEIGHT.cell);
  assert.equal(specificity(all(f('table.focused'), not(f('card.revealed')), f('player.visible'))), 4 + 2 + 1);
  assert.equal(specificity(any(f('table.focused'), f('player.visible'))), 1, 'an any weighs its lightest branch');
  // the suffix alone implies the kind, even before anything is defined
  assert.equal(specificity(f('x.focused')), 4);
  assert.equal(specificity(f('x.visible')), 1);
});

test('resolution table: the most specific live binding wins', () => {
  const c = fresh(), f = id => c.cell(id);
  const bindings = [
    {id: 'audio.toggle', when: f('player.visible')},
    {id: 'study.reveal', when: not(f('card.revealed'))},
    {id: 'table.next', when: f('table.focused')},
    {id: 'app', when: cell(true)},
    {id: 'global'},
  ];
  // Without DOM sources the focus/visible flags are manual stand-ins; the weights still come from the id suffix.
  const winner = () => bindings.filter(b => holds(b.when)).sort((a, b) => compare(a.when, b.when)).map(b => b.id);
  c.set('player.visible');
  assert.deepEqual(winner(), ['study.reveal', 'audio.toggle', 'app', 'global']);
  c.set('card.revealed');
  assert.deepEqual(winner(), ['audio.toggle', 'app', 'global']);
  c.set('table.focused');
  assert.equal(winner()[0], 'table.next');
});

test('labels and chips', () => {
  const c = fresh(), f = id => c.cell(id);
  c.define('table.editing', {label: 'Editing a cell', not: 'Not editing'});
  c.define('history.undo', {label: 'Undo available'});
  assert.equal(c.label('table.editing'), 'Editing a cell');
  assert.equal(c.label('!table.editing'), 'Not editing');
  assert.equal(c.label('!history.undo'), 'Not: undo available');
  assert.equal(c.label('mystery'), 'mystery');
  c.set('history.undo');
  assert.deepEqual(chips(all(f('history.undo'), not(f('table.editing')))).map(x => [x.label, x.live, x.negated]),
    [['Undo available', true, false], ['Not editing', true, true]]);
  assert.deepEqual(chips(any(f('history.undo'), f('table.editing'))).map(x => x.label), ['Undo available or Editing a cell'], 'an any is one chip');
  assert.deepEqual(chips(cell(true)), [], 'an app cell has no chip');
  assert.deepEqual(chips(all(f('history.undo'), cell(true))).map(x => x.label), ['Undo available']);
  assert.deepEqual(c.active(), [{id: 'history.undo', label: 'Undo available'}]);
});

test('unknown flags a typo but not defined or set names', () => {
  const c = fresh(), f = id => c.cell(id);
  c.define('a');
  c.set('b');
  c.set('b', false);
  assert.deepEqual(c.unknown(all(f('a'), not(f('b')), not(f('typo')))), ['typo']);
});

test('dev warns about a flag id nothing defines, sets or tracks (a typo)', async () => {
  const warn = console.warn, seen = [];
  console.warn = m => seen.push(String(m));
  try {
    createFlags().cell('quiet');
    const c = createFlags({dev: true, window: {setTimeout}});
    c.define('card.revealed');
    c.cell('card.revealed');
    c.cell('card.reveald');
    await tick();
  } finally { console.warn = warn; }
  assert.equal(seen.length, 1);
  assert.match(seen[0], /card\.reveald/);
});

test('fromAttribute: space-separated ids, all must hold, ! negates; nothing else', () => {
  const c = fresh();
  assert.equal(fromAttribute(c, ''), null);
  assert.equal(fromAttribute(c, 'a'), c.cell('a'), 'one id is the flag cell itself');
  const w = fromAttribute(c, ' a  !b ');
  assert.deepEqual(terms(w), ['a', '!b']);
  c.set('a');
  assert.equal(holds(w), true);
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

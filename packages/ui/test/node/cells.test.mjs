import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cell, derive, constant, isCell, ready} from '../../src/internal/cells.js';

// A hand-written foreign cell, the way another library (dodo, ngin, an app store) would write one.
function foreign(initial, {loaded = true} = {}) {
  let value = initial, has = loaded, failure = null;
  const fns = new Set();
  const notify = () => [...fns].forEach(f => f());
  return {
    onDirty(fn) { fns.add(fn); return () => fns.delete(fn); },
    getValue() { if (failure) throw failure; return value; },
    hasValue() { if (failure) throw failure; return has; },
    set(v) { value = v; has = true; failure = null; notify(); },
    fail(e) { failure = e; notify(); },
    unload() { has = false; notify(); },
    get listeners() { return fns.size; },
  };
}

test('cell: get, set, update; equal values do not notify; unsubscribe is idempotent', () => {
  const c = cell(1);
  let n = 0;
  const off = c.onDirty(() => n++);
  assert.equal(c.getValue(), 1);
  assert.equal(c.hasValue(), true);
  c.setValue(1);
  assert.equal(n, 0);
  c.setValue(2);
  c.update(v => v + 1);
  assert.equal(c.getValue(), 3);
  assert.equal(n, 2);
  off(); off();
  c.setValue(9);
  assert.equal(n, 2);
  assert.equal(cell(undefined).hasValue(), true, 'undefined is a value');
  assert.ok(Object.is(cell(NaN).getValue(), NaN));
});

test('constant and isCell / ready', () => {
  const k = constant(4);
  assert.equal(k.getValue(), 4);
  assert.equal(k.hasValue(), true);
  assert.equal(typeof k.onDirty(() => {}), 'function');
  assert.equal(isCell(k), true);
  assert.equal(isCell({getValue() {}}), false);
  assert.equal(isCell(null), false);
  assert.equal(ready(5), true, 'a plain value is ready');
  assert.equal(ready({onDirty: () => () => {}, getValue: () => 1}), true, 'a cell without hasValue is ready');
  assert.equal(ready(foreign(1, {loaded: false})), false);
});

test('derive: computes from cells and plain values, memoised while subscribed', () => {
  const a = cell(2), b = foreign(3);
  let runs = 0;
  const d = derive([a, b, 10], (x, y, z) => { runs++; return x * y + z; });
  assert.equal(d.getValue(), 16);
  assert.equal(d.getValue(), 16);
  assert.equal(runs, 2, 'unsubscribed: recomputed on every read');
  let dirty = 0;
  const off = d.onDirty(() => dirty++);
  runs = 0;
  d.getValue(); d.getValue();
  assert.equal(runs, 1, 'subscribed: memoised');
  b.set(4);
  assert.equal(dirty, 1);
  assert.equal(d.getValue(), 18);
  d.getValue();
  assert.equal(runs, 2, 'once per upstream change');
  off();
  assert.equal(b.listeners, 0, 'the last unsubscribe releases the dependencies');
  assert.equal(derive(a, x => x + 1).getValue(), 3, 'a single dependency needs no array');
});

test('derive: no value while a dependency has none; hasValue never computes', () => {
  const a = foreign(1, {loaded: false});
  let runs = 0;
  const d = derive([a], x => { runs++; return x; });
  assert.equal(d.hasValue(), false);
  assert.equal(d.getValue(), undefined);
  assert.equal(runs, 0);
  let dirty = 0;
  d.onDirty(() => dirty++);
  a.set(7);
  assert.equal(dirty, 1, 'readiness changes notify');
  assert.equal(d.hasValue(), true);
  assert.equal(d.getValue(), 7);
  a.unload();
  assert.equal(d.hasValue(), false);
  assert.equal(runs, 1);
});

test('derive: errors are thrown from a dependency and from fn, and not cached', () => {
  const a = foreign(1);
  const d = derive([a], x => { if (x < 0) throw new Error('negative'); return x; });
  d.onDirty(() => {});
  a.fail(new Error('upstream'));
  assert.throws(() => d.hasValue(), /upstream/);
  assert.throws(() => d.getValue(), /upstream/);
  a.set(-1);
  assert.throws(() => d.getValue(), /negative/);
  a.set(5);
  assert.equal(d.getValue(), 5);
});

test('interop: a foreign cell depends on ours, and ours on a foreign one, through the same protocol', () => {
  const ours = cell(1), theirs = foreign(10);
  const sum = derive([ours, theirs], (x, y) => x + y);
  // a consumer that only knows the protocol (what dodo's watch or the commands registry does)
  const seen = [];
  const off = sum.onDirty(() => { if (sum.hasValue()) seen.push(sum.getValue()); });
  ours.setValue(2);
  theirs.set(20);
  assert.deepEqual(seen, [12, 22]);
  off();
  assert.equal(theirs.listeners, 0);
  // listeners that unsubscribe themselves, or throw, do not starve the others
  const c = cell(0), got = [];
  const once = c.onDirty(() => { got.push('once'); once(); });
  const orig = console.error;
  console.error = () => {};
  try {
    c.onDirty(() => { throw new Error('bad'); });
    c.onDirty(() => got.push('after'));
    c.setValue(1);
    c.setValue(2);
  } finally { console.error = orig; }
  assert.deepEqual(got, ['once', 'after', 'after']);
});

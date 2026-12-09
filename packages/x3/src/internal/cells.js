// Internal cells: what the drivers build their own state from (flag cells, nook's derived state).
// Not public: apps and demos use dodo's `cell`/`derive`/`constant` (@3sln/dodo/reactive).
// The Cell protocol is {onDirty(fn) -> unsubscribe, getValue(), hasValue?()}: push to invalidate,
// pull to read. hasValue() === false means no value yet; errors are thrown from getValue/hasValue.
// Any object of that shape works wherever @3sln/x3 takes a cell (dodo's `cell`, ngin queries);
// these helpers follow the same semantics. DOM-free; imports nothing.

const NONE = Symbol('none');

/** Duck-types a cell: anything with onDirty and getValue. */
export const isCell = v => v != null && typeof v.onDirty === 'function' && typeof v.getValue === 'function';

/** Readiness of a cell or plain value (a plain value, and a cell without hasValue, are ready). Throws what the cell throws. */
export const ready = v => !isCell(v) || typeof v.hasValue !== 'function' || !!v.hasValue();

/** A listener set: `add(fn)` -> unsubscribe, `notify()` (each listener guarded). */
export function listeners() {
  const set = new Set();
  return {
    set,
    add(fn) { set.add(fn); let on = true; return () => { if (on) { on = false; set.delete(fn); } }; },
    // copied: a listener may unsubscribe itself; one throwing listener does not starve the rest
    notify() { for (const fn of [...set]) { try { fn(); } catch (e) { console.error(e); } } },
  };
}

/** A writable cell: getValue, setValue, update(fn), onDirty, hasValue (always true). Setting an equal value (Object.is) does not notify. */
export function cell(initial) {
  let value = initial;
  const l = listeners();
  return {
    onDirty: fn => l.add(fn),
    getValue: () => value,
    hasValue: () => true,
    setValue(v) { if (!Object.is(v, value)) { value = v; l.notify(); } },
    update(fn) { this.setValue(fn(value)); },
  };
}

/** A cell that never changes. */
export const constant = value => ({onDirty: () => () => {}, getValue: () => value, hasValue: () => true});

/**
 * A read-only cell computed from cells (or plain values): derive([a, b], (a, b) => …).
 * Memoised while subscribed (fn runs once per upstream change); recomputed on every read while
 * nobody listens. If a dependency has no value, hasValue() is false, getValue() returns undefined
 * and fn is not called. hasValue() never runs fn. Errors from dependencies or fn are thrown.
 */
export function derive(deps, fn) {
  deps = [].concat(deps);
  const l = listeners();
  let cached = NONE, offs = null;
  const dirty = () => { cached = NONE; l.notify(); };
  const compute = () => {
    const vals = [];
    for (const d of deps) {
      if (!ready(d)) return undefined;
      vals.push(isCell(d) ? d.getValue() : d);
    }
    return fn(...vals);
  };
  return {
    onDirty(cb) {
      const off = l.add(cb);
      if (!offs) { cached = NONE; offs = deps.map(d => (isCell(d) ? d.onDirty(dirty) : null)); }
      return () => {
        off();
        if (!l.set.size && offs) { offs.forEach(o => o?.()); offs = null; cached = NONE; }
      };
    },
    getValue() {
      if (!offs) return compute();
      if (cached === NONE) cached = compute();
      return cached;
    },
    hasValue: () => deps.every(ready),
  };
}

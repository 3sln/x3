// A writable cell (the Cell protocol: {onDirty(fn) -> unsubscribe, getValue(), hasValue()}), so x3, dodo and ngin
// read the player's state without this package depending on any of them. Setting an equal value does not notify.
export function cell(value) {
  const fns = new Set();
  return {
    onDirty(fn) { fns.add(fn); return () => fns.delete(fn); },
    getValue: () => value,
    hasValue: () => true,
    setValue(v) {
      if (Object.is(v, value)) return;
      value = v;
      for (const fn of [...fns]) { try { fn(); } catch (e) { console.error(e); } }
    },
  };
}

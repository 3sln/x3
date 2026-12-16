// @3sln/x3/owned-input: a text field whose value is rendered from a store that answers late (a query updated after
// an action's round trip) without losing what the person types. See deck/owned-input.md.
//
//   const ctl = ownInput(el, {onEdit, onCommit});
//   ctl.set(value)   // render the store's value; written only when it really came from elsewhere
//   ctl.flush()      // commit now (blur and Enter on a one-line field commit too)
//   ctl.revert()     // drop the draft: show the last value set again
//   ctl.value        // a cell (the Cell protocol) of the field's text
//   ctl.dispose()
//
// How a value given to `set` is told apart from an echo of the person's own edits (Reagent's technique, made safe
// for an asynchronous store): a value equal to the last one set changes nothing (a re-render), a value the field
// itself sent and the store has not answered yet is an echo (it and every older edit are dropped from `sent`), and a
// value already in the field is in sync. Anything else came from elsewhere and is written, keeping the selection
// where the text around it did not change. Nothing is written while an IME composes; the last value held back is
// applied after compositionend. Echoes are expected in the order the edits were sent, as a store answers them.
// DOM only; works in any document and inside shadow roots; no ui needed.
import {DEV} from '#dev';
import {cell} from '../internal/cells.js';

const MAX = 64; // edits kept while waiting for their echoes; older ones count as answered
const str = v => (v == null ? '' : String(v));

// Where a caret at `c` lands when `a` becomes `b`: before the change it stays, after it keeps its distance from the
// end, inside it goes to the end of the new text.
const shift = (a, b, c) => {
  let p = 0,
    s = 0;
  const n = Math.min(a.length, b.length);
  while (p < n && a[p] === b[p]) p++;
  while (s < n - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return c <= p ? c : c >= a.length - s ? c + b.length - a.length : b.length - s;
};

/** Owns `el` (an input or textarea): see the module comment and deck/owned-input.md. */
export function ownInput(el, {onEdit, onCommit} = {}) {
  if (DEV && !(el && 'value' in el && 'selectionStart' in el))
    throw new TypeError('ownInput: expected an input or textarea');
  const ac = new AbortController(),
    on = {signal: ac.signal};
  const text = cell(el.value);
  let shown = el.value,
    base = el.value,
    last,
    sent = [],
    composing = false,
    held;

  // the person changed the text
  const edit = () => {
    const v = el.value;
    if (v === shown) return;
    shown = v;
    if (sent.at(-1) !== v) {
      sent.push(v);
      if (sent.length > MAX) sent.shift();
    }
    text.setValue(v);
    onEdit?.(v);
  };
  const write = v => {
    const old = el.value,
      focused = el.getRootNode().activeElement === el;
    let a = null,
      b,
      dir;
    try {
      if (focused) ({selectionStart: a, selectionEnd: b, selectionDirection: dir} = el);
    } catch {}
    el.value = v;
    if (a != null)
      try {
        el.setSelectionRange(shift(old, v, a), shift(old, v, b), dir);
      } catch {}
    shown = base = v;
    sent = [];
    text.setValue(v);
  };
  const apply = v => {
    const i = sent.indexOf(v);
    if (i >= 0)
      sent.splice(0, i + 1); // an echo of an edit: it and every older one are answered
    else if (v !== el.value) write(v);
  };

  el.addEventListener(
    'input',
    e => {
      if (!composing && !e.isComposing) edit();
    },
    on,
  );
  el.addEventListener(
    'compositionstart',
    () => {
      composing = true;
    },
    on,
  );
  el.addEventListener(
    'compositionend',
    () => {
      composing = false;
      edit();
      if (held !== undefined) {
        const v = held;
        held = undefined;
        apply(v);
      }
    },
    on,
  );
  el.addEventListener('blur', () => api.flush(), on);
  el.addEventListener('change', () => api.flush(), on); // also a number's spin buttons and a picked suggestion
  el.addEventListener(
    'keydown',
    e => {
      if (
        e.key === 'Enter' &&
        el.localName === 'input' &&
        !e.isComposing &&
        !composing &&
        e.keyCode !== 229
      )
        api.flush();
    },
    on,
  );

  const api = {
    value: {onDirty: fn => text.onDirty(fn), getValue: text.getValue, hasValue: text.hasValue},
    set(value) {
      const v = str(value);
      if (v === last) return;
      last = v;
      if (composing) held = v;
      else apply(v);
    },
    flush() {
      if (composing) return;
      edit();
      if (el.value === base) return;
      base = el.value;
      onCommit?.(base);
    },
    revert() {
      if (composing) return;
      held = undefined;
      write(last ?? base);
    },
    dispose() {
      ac.abort();
    },
  };
  return api;
}

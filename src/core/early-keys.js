// @3sln/x3/early-keys: letters typed before a page's field is there. `const early = earlyKeys(document)` as the page opens, and
// `early.into(field)` once the field has come: it takes the focus and what was typed meanwhile. See deck/owned-input.md.
import {focusTo} from './focus.js';

const FIELD = 'input,textarea,select,[contenteditable]:not([contenteditable=false])';

/**
 * Keep the letters typed in `doc` while no field has the focus. Backspace takes the last one back, Escape drops them, and keys with
 * Ctrl, Alt or Command are left alone; so are Space and Enter until a letter has come. Returns `{into(field), drop(), text}`.
 * After `timeout` ms with no field the letters are dropped and the page's keys are its own again.
 */
export function earlyKeys(doc, {timeout = 5000} = {}) {
  const win = doc.defaultView, ac = new win.AbortController();
  let text = '';
  const drop = () => { ac.abort(); win.clearTimeout(timer); text = ''; };
  const timer = win.setTimeout(drop, timeout);
  win.addEventListener('keydown', e => {
    const at = e.composedPath()[0];
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || at.closest?.(FIELD)) return;
    if (e.key === 'Escape' && text) text = '';
    else if (e.key === 'Backspace' && text) text = [...text].slice(0, -1).join('');
    else if (e.key.length === 1 && (text || e.key !== ' ')) text += e.key;
    else if (!(e.key === 'Enter' && text)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // no command of the page runs on a letter meant for its field
  }, {capture: true, signal: ac.signal});
  return {
    /** What was typed so far. */
    get text() { return text; },
    /** Focus `field` and put the letters in at its end (an input, a textarea or an editable element), then let go. */
    into(field) {
      const s = text;
      drop();
      focusTo(field);
      if (!s) return;
      if ('value' in field) {
        field.value += s;
        try { field.setSelectionRange(field.value.length, field.value.length); } catch { /* an input type with no selection */ }
        field.dispatchEvent(new win.InputEvent('input', {bubbles: true, composed: true, data: s, inputType: 'insertText'}));
      } else {
        const sel = doc.getSelection();
        sel.selectAllChildren(field);
        sel.collapseToEnd();
        doc.execCommand('insertText', false, s);
      }
    },
    drop,
  };
}

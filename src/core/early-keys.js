// @3sln/x3/early-keys: letters typed before a page's field is there. `const early = earlyKeys(document)` as the page opens, and
// `early.into(field)` once the field has come: it takes the focus and what was typed meanwhile. See deck/owned-input.md.
//
// A field of its own, out of sight, takes the letters: an input method, a dead key and a paste need a real one that has the
// focus before the first key. It takes the focus when nothing on the page has it, and else on the first letter.
import {focusTo} from './focus.js';

const FIELD = 'input,textarea,select,[contenteditable]:not([contenteditable=false])';

/**
 * Keep the letters typed in `doc` while no field has the focus. Backspace takes the last one back, Escape drops them, and keys with
 * Ctrl, Alt or Command are left alone; so are Space and Enter until a letter has come. Returns `{into(field), drop(), text}`.
 * After `timeout` ms with no field the letters are dropped and the page's keys are its own again. `dropped(text)` is told of letters
 * that go unused that way or by `drop()`. `label` names the hidden field to a screen reader (default the page's title).
 */
export function earlyKeys(doc, {timeout = 5000, dropped, label = doc.title} = {}) {
  const win = doc.defaultView, ac = new win.AbortController(), box = doc.createElement('input');
  let live = true, composing = false;
  box.type = 'text';
  box.autocomplete = 'off';
  box.spellcheck = false;
  box.ariaLabel = label;
  box.style.cssText = 'position:fixed;inset:0 auto auto 0;inline-size:1px;block-size:1px;padding:0;border:0;opacity:0;pointer-events:none;font-size:16px';
  const hold = () => { if (!box.isConnected) doc.body.append(box); box.focus({preventScroll: true}); };
  /** Take the hidden field away; `next` gets the focus, else what had it before. Returns the letters. */
  const end = next => {
    const text = box.value, had = doc.activeElement === box;
    live = false;
    ac.abort();
    win.clearTimeout(timer);
    if (next) focusTo(next);
    else if (had && was?.isConnected) focusTo(was, {preventScroll: true});
    box.remove();
    return text;
  };
  const drop = () => { if (!live) return; const text = end(); if (text) dropped?.(text); };
  const timer = win.setTimeout(drop, timeout);
  let was = doc.activeElement;
  if (!was || was === doc.body) { was = null; hold(); }
  box.addEventListener('compositionstart', () => { composing = true; });
  box.addEventListener('compositionend', () => { composing = false; });
  win.addEventListener('keydown', e => {
    const at = e.composedPath()[0], mine = at === box;
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!mine && at.closest?.(FIELD)) return;
    const letter = e.key.length === 1 && (box.value || e.key !== ' ');
    if (e.key === 'Escape' && box.value) { box.value = ''; e.preventDefault(); }
    else if (mine && (letter || box.value || e.key === 'Dead')) { if (e.key === 'Enter') e.preventDefault(); } // the field's own
    else if (letter) { was = doc.activeElement; hold(); box.setRangeText(e.key, box.value.length, box.value.length, 'end'); e.preventDefault(); }
    else { if (mine) box.blur(); return; } // Space scrolls the page, as without the field
    e.stopImmediatePropagation(); // no command of the page runs on a letter meant for its field
  }, {capture: true, signal: ac.signal});
  return {
    /** What was typed so far. */
    get text() { return live ? box.value : ''; },
    /**
     * Focus `field` and put the letters in at its end (an input, a textarea or an editable element), then let go. A word that is still being
     * composed is waited for. Resolves once the field has the letters: at once, before this returns, when nothing is being composed.
     */
    into(field) {
      const put = () => {
        const s = live ? end(field) : '';
        if (!s) return void focusTo(field);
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
      };
      if (!composing) { put(); return Promise.resolve(); }
      win.clearTimeout(timer); // it has a field now
      return new Promise(done => box.addEventListener('compositionend', () => win.setTimeout(() => { put(); done(); }), {once: true}));
    },
    drop,
  };
}

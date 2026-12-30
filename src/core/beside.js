// `<x3-popover beside>`: a card beside a text that someone is writing in (a note on a word, a suggestion). Loaded by the popover
// when one opens. The focus stays in the text: Tab goes into the card, Shift+Tab before its first control or Escape goes back, and
// a letter typed while the card has the focus goes into the text. Space and Enter stay the card's own.
import {focusTo} from './focus.js';

const STOPS = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
const FIELD = 'input,textarea,select,[contenteditable]:not([contenteditable=false])';

/** Wire the open `pop` to `text`, the element that had the focus when it opened. Returns the function that lets go. */
export function beside(pop, text) {
  const doc = pop.ownerDocument, ac = new doc.defaultView.AbortController(), o = {capture: true, signal: ac.signal};
  if (!text?.matches(FIELD)) return () => {};
  const inside = () => { let n = doc.activeElement; while (n?.shadowRoot?.activeElement) n = n.shadowRoot.activeElement; for (let p = n; p; p = p.parentNode ?? p.host) if (p === pop) return n; return null; };
  const stops = () => [...pop.querySelectorAll(STOPS)].filter(e => !e.disabled && e.checkVisibility());
  if (inside()) focusTo(text, {preventScroll: true}); // an autofocus in the card
  doc.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const at = inside(), from = e.composedPath()[0], all = stops();
    const go = to => { e.preventDefault(); e.stopPropagation(); focusTo(to, {preventScroll: true}); };
    if (e.key === 'Tab') {
      if (!at && !e.shiftKey && (from === text || text.contains(from)) && all.length) go(all[0]);
      else if (at && (e.shiftKey ? at === all[0] : at === all.at(-1))) go(text); // past either end: the text again
    } else if (at && e.key.length === 1 && e.key !== ' ' && !at.closest(FIELD)) focusTo(text, {preventScroll: true}); // and the key types there
  }, o);
  return () => ac.abort();
}

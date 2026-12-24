// `sheet` (D611, the maintainer's API): a stylesheet as a function of where it goes. A constructed sheet can only be adopted
// by the document it was built for (an iframe, a shadow root inside it and a second document in the same window all throw),
// so each document gets its own copy, made on first use and the same object after that. Each sheet keeps its copies in its
// own WeakMap (nothing is written onto a document, and a dropped document takes its copies with it); `replace` reaches the
// live ones through a list of weak references, pruned as it goes. DOM-free until called.
import {LAYERS} from './tokens.js';

/**
 * `` sheet`…` ``, `sheet(text)` or `sheet(() => text)` (made on first use) -> `card`: `card(node)` is the copy for `node`'s document (a Document, a ShadowRoot or an
 * Element; anything else throws). The text opens with x3's layer order. `card.css` is the full text (what a server
 * writes), `card.replace(text)` rewrites every live copy.
 */
/* @__NO_SIDE_EFFECTS__ */
export function sheet(strings, ...values) {
  // a function gives the text on first use (x3's own sheets: one a bundle never adopts costs it nothing)
  const source = typeof strings === 'function' ? strings : typeof strings === 'string' ? () => strings : () => String.raw(strings, ...values);
  const full = t => (t.startsWith(LAYERS) ? t : LAYERS + t);
  let css = null;
  const text = () => (css ??= full(source()));
  const copies = new WeakMap(), live = []; // Document -> CSSStyleSheet; WeakRef<CSSStyleSheet>
  const card = node => {
    const t = node?.nodeType, doc = t === 9 ? node : t === 1 || t === 11 ? node.ownerDocument : null, win = doc?.defaultView;
    if (!win) throw new TypeError('@3sln/x3 sheet: takes a Document, ShadowRoot or Element (in a window)');
    let s = copies.get(doc);
    if (!s) {
      s = new win.CSSStyleSheet();
      s.replaceSync(text());
      copies.set(doc, s);
      live.push(new WeakRef(s));
    }
    return s;
  };
  Object.defineProperty(card, 'css', {get: text});
  card.replace = next => {
    css = full(next);
    for (let i = live.length; i--;) { const s = live[i].deref(); if (s) s.replaceSync(css); else live.splice(i, 1); }
  };
  return card;
}

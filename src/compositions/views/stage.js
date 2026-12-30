// The change from one view to the next, shared by <x3-views> and the navigator: both views are there while it runs, the old one
// inert and out of the flow, the new one taking input at once; a second change goes on from what is on screen.
//
// A view is `{box, roots(), scroll, focus}`: the box that moves, the elements the app put in it, and what it remembers for the
// way back (its scroll position and what had the focus).
import {focusTo} from '../../core/focus.js';
import {motion as shared, createMotion} from '../../core/motion.js';

const HEADS = 'h1,h2,h3,h4,h5,h6', TAKES = 'a[href],button,input,select,textarea,summary,[tabindex]';
const SHIFT = '3rem'; // how far a view travels on a phone; elsewhere it only fades

/** What scrolls `el`: the nearest scrolling ancestor, a dialog, or the page. */
function scrollerOf(el, win) {
  for (let n = el.parentNode; n; n = n.parentNode ?? n.host) {
    if (n === win.document.body) break;
    if (n.nodeType === 1 && (n.localName === 'dialog' || /auto|scroll/.test(win.getComputedStyle(n).overflowY))) return n;
  }
  return win.document.scrollingElement;
}
/** The first `sel` in or under a view's elements. */
const first = (v, sel) => { for (const r of v.roots()) { const n = r.matches(sel) ? r : r.querySelector(sel); if (n) return n; } return null; };

/**
 * The stage for the views in `host`. `heading()` is an element outside the views that names the current one (a dialog's title),
 * which takes a new view's focus instead of the view's own heading. Returns `{change(a, b, options), finish()}`.
 */
export function stage(ui, host, {heading = () => null} = {}) {
  const win = ui?.win ?? host.ownerDocument.defaultView, doc = win.document;
  const motion = ui?.motion ?? (win === globalThis ? shared : createMotion({window: win}));
  let finish = null; // ends the change under way at once

  /**
   * From view `a` (or null) to view `b`: `direction` is `forward`, `back` or `none`, `kind` `slide` (a short slide on a phone, a
   * fade elsewhere), `fade` or `none`. `before()` runs once `a` has been read, `done()` when `a` has left the screen.
   */
  function change(a, b, {direction = 'forward', kind = 'slide', before, done} = {}) {
    const cs = a && win.getComputedStyle(a.box), now = cs && {opacity: cs.opacity, translate: cs.translate};
    finish?.();
    const box = scrollerOf(host, win), active = host.getRootNode().activeElement, h = heading();
    const inA = !!a && a.roots().some(r => r.contains(active));
    let had = !!a && (inA || !!h?.parentNode.contains(active) || !active || active === doc.body);
    if (a) {
      a.scroll = box.scrollTop;
      a.box.style.blockSize = `${a.box.offsetHeight}px`; // out of the flow it has no height to fill
      a.focus = inA ? active : null;
      a.box.inert = true;
      a.box.setAttribute('data-out', '');
    }
    b.box.hidden = b.box.inert = false;
    before?.();
    if (a) box.scrollTop = b.scroll ?? 0;
    had ||= !!a && !active.checkVisibility(); // the control pressed went with the change (the app's own Back)
    if (had) {
      const back = direction === 'back' && b.focus?.isConnected && b.focus;
      const to = back || first(b, '[autofocus]') || heading() || first(b, HEADS) || b.roots()[0];
      if (to && !to.matches(TAKES)) to.tabIndex = -1;
      focusTo(to, {preventScroll: true, quiet: !!to?.matches('[tabindex="-1"]')});
    }
    const moves = [];
    return new Promise(resolve => {
      const settle = () => {
        if (finish !== settle) return;
        finish = null;
        for (const m of moves) m.cancel();
        host.removeAttribute('data-moving');
        if (a) { a.box.hidden = true; a.box.inert = false; a.box.removeAttribute('data-out'); a.box.style.removeProperty('inset-block-start'); a.box.style.removeProperty('block-size'); }
        done?.();
        resolve();
      };
      finish = settle;
      if (!a || kind === 'none' || direction === 'none' || (ui?.env().reducedMotion ?? motion.reduced(host))) return settle();
      a.box.style.insetBlockStart = `${box.scrollTop - a.scroll}px`; // it stays where it was on screen, whatever the scroll position became
      host.setAttribute('data-moving', '');
      const side = (win.getComputedStyle(host).direction === 'rtl' ? -1 : 1) * (direction === 'back' ? -1 : 1), slides = kind === 'slide' && ui?.env().compact;
      const at = s => (slides ? `calc(${side * s} * ${SHIFT}) 0` : '0 0');
      // the same time and curve as a dialog gliding to its new height, so the two run as one movement
      const t = motion.timing('rise', {easing: win.getComputedStyle(host).getPropertyValue('--x3-ease-standard').trim() || 'ease'}, host);
      moves.push(
        a.box.animate([now, {opacity: 0, translate: at(-1)}], {...t, fill: 'forwards'}),
        b.box.animate([{opacity: 0, translate: at(1)}, {opacity: 1, translate: '0 0'}], t),
      );
      Promise.all(moves.map(m => m.finished)).then(settle, () => {});
    });
  }
  return {change, finish: () => finish?.()};
}

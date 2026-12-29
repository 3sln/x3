// A finger's swipe on the toasts (lazy: only where there is a touch screen). Toward the end of the line (right, in
// left-to-right text) it takes the toast under the finger; toward the start it takes them all, and the whole pile moves
// with the finger to say so. Short of that, it springs back.
import {gesture} from '../../core/gesture.js';

const EXIT = 160;
const FAR = 96; // px that dismiss however slow; a flick needs less

/** `at(event)` is the toast a press is on, `{el, close}`; `hold(on)` stops the clocks meanwhile; `clear()` dismisses all. Returns a disposer. */
export function swipe(ui, list, {at, hold, clear}) {
  const {win} = ui;
  let me = null, el = null, dx = 0, t0 = 0;
  const still = () => ui.env().reducedMotion;
  const drop = () => { el?.style.removeProperty('translate'); el?.style.removeProperty('transition'); el = null; };
  const slide = (n, to, duration) => { if (n && !still()) n.animate([{translate: `${dx}px 0`}, {translate: `${to}px 0`}], {duration, easing: 'cubic-bezier(.2,0,0,1)'}); };
  const all = () => (dx < 0) === (win.getComputedStyle(list).direction !== 'rtl');
  const end = () => { drop(); hold(false); };
  const move = (e, g) => {
    dx = e.clientX - g.x;
    const next = all() ? list : me.el;
    if (el !== next) { drop(); el = next; el.style.transition = 'none'; }
    el.style.translate = `${dx}px 0`;
  };
  return gesture.drag(list, {
    axis: 'x', capture: false, // a tap on a button stays a tap
    onDown: e => { me = at(e); dx = 0; t0 = win.performance.now(); },
    onStart: e => !!me && (e.pointerType !== 'mouse' || !ui.env().hover) && (hold(true), true), // a mouse has the buttons
    onMove: move,
    onEnd: (e, g) => {
      move(e, g); // the last stretch may come with the release alone
      const far = Math.abs(dx), n = el, go = far > FAR || (far > 24 && far / (win.performance.now() - t0) > .6);
      const every = n === list;
      end();
      slide(n, go ? dx + Math.sign(dx) * me.el.offsetWidth * .6 : 0, go ? EXIT : 200);
      if (go) { if (every) clear(); else me.close(); }
    },
    onCancel: () => { const n = el; end(); slide(n, 0, 200); },
  });
}

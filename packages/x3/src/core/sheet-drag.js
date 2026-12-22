import {gesture} from './gesture.js';
import {i18n} from './i18n.js';
import {motion as shared, createMotion} from './motion.js';

/**
 * Drag a sheet down by its grip to dismiss it. `target` is what moves, `dismiss()` closes it.
 * Motion goes through ui.motion, so reduced motion fades instead of sliding.
 */
export function sheetDrag(ui, grip, target, dismiss, slop = 4) {
  let t0 = 0, dy = 0;
  const motion = ui.motion ?? (ui.win === globalThis ? shared : createMotion({window: ui.win})); // the page kit's ui has none: this chunk brings it
  // the grip is a button (the dialog's own, or the one in a popover's shadow root): a tap or Enter closes
  const btn = grip.localName === 'button' ? grip : grip.shadowRoot?.querySelector('.grip');
  if (btn) { btn.ariaLabel = i18n.text(target, tr => tr('Close'), 'x3'); btn.addEventListener('click', dismiss); }
  const move = el => { el.style.translate = `0 ${dy}px`; };
  const stop = gesture.drag(grip, {
    axis: 'y', threshold: slop, capture: grip !== target, // a menu sheet drags from itself: taps on its items stay taps
    onDown: () => { t0 = performance.now(); dy = 0; },
    onStart: e => {
      // a menu's whole sheet is the drag source: a press inside an open submenu's sheet belongs to that sheet
      if (grip === target && e.composedPath().find(n => n.localName === 'x3-menu') !== target) return false;
      target.style.transition = 'none';
    },
    onMove: (e, g) => { dy = Math.max(0, e.clientY - g.y); move(target); },
    onEnd: () => {
      const v = dy / Math.max(1, performance.now() - t0);
      const from = `0 ${dy}px`;
      target.style.removeProperty('transition');
      if (dy > target.offsetHeight * 0.3 || v > 0.6) {
        const a = target.animate([{translate: from}, {translate: '0 100%'}], motion.timing('sheet-down'));
        a.finished.then(() => { dismiss(); target.style.removeProperty('translate'); a.cancel(); }, () => {});
      } else {
        target.style.removeProperty('translate');
        target.animate([{translate: from}, {translate: '0 0'}], motion.timing('sheet-up', {fill: 'none'}));
      }
    },
    onCancel: () => { target.style.removeProperty('transition'); target.style.removeProperty('translate'); },
  });
  return () => { btn?.removeEventListener('click', dismiss); stop(); };
}

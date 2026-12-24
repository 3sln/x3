// The parts of a dialog that need no first paint, loaded by dialog.js on first use (outside core):
// the sheet's drag areas, and the scrim light dismiss for engines without `closedby`.
import {sheetDrag} from './sheet-drag.js';

/**
 * A sheet drags down to dismiss from its grip and its heading (the `aria-labelledby` element, else the
 * first heading); controls in the content never start a drag. The grip is a button named "Close": a tap
 * or Enter closes. Engines without `closedby` close on a press and release both on the scrim. While
 * `dirty()` is true (unsaved input) a scrim press never closes: `closedby` drops to `closerequest`. Returns a disposer.
 */
export function enhance(ui, dlg, grip, legacy, dirty) {
  const stops = [], ac = new ui.win.AbortController(), signal = ac.signal;
  const close = () => dlg.close('');
  if (grip) {
    stops.push(sheetDrag(ui, grip, dlg, close));
    const head = dlg.querySelector(`[id="${dlg.getAttribute('aria-labelledby')?.split(' ')[0]}"],h1,h2,h3,h4,h5,h6`);
    if (head) stops.push(sheetDrag(ui, head, dlg, close));
  }
  // a form with unsaved input: only Escape, Back, the grip and its own buttons close it
  const guard = () => { dlg.setAttribute('closedby', dirty() ? 'closerequest' : 'any'); };
  if (dirty) { guard(); for (const t of ['input', 'change']) dlg.addEventListener(t, guard, {signal}); }
  if (legacy) {
    const outside = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    let down = false; // a text-selection drag that ends outside must not close
    dlg.addEventListener('pointerdown', e => { down = e.target === dlg && outside(e); }, {signal});
    dlg.addEventListener('click', e => { if (down && e.target === dlg && outside(e) && dlg.getAttribute('closedby') !== 'closerequest') close(); down = false; }, {signal});
  }
  return () => { ac.abort(); for (const s of stops) s(); };
}

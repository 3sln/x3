// The parts of a dialog that need no first paint, loaded by dialog.js on first use (outside core): the sheet's drag
// areas, the scrim light dismiss for engines without `closedby`, and what an open dialog follows: the window's size (a
// sheet or a dialog), its content's height, the keyboard, and where focus goes when its opener is gone.
import {sheetDrag} from './sheet-drag.js';
import {focusTo} from './focus.js';
import {motion as shared, createMotion} from './motion.js';

/**
 * Glide `dlg` from the height on screen to its content's new one; a change while it moves goes on from where it is. A sheet
 * keeps its bottom edge and a centred dialog its centre (their margins). Another width, window or keyboard is followed at once.
 */
function glide(ui, dlg, signal) {
  const win = ui.win, motion = ui.motion ?? (win === globalThis ? shared : createMotion({window: win})); // the page kit's ui has none
  const room = () => [dlg.offsetWidth, win.innerHeight, win.visualViewport?.height, dlg.dataset.presentation].join();
  let height = dlg.offsetHeight, at = room(), moving = null;
  const check = () => {
    const was = moving, from = was ? dlg.offsetHeight : height, time = was?.currentTime, now = room();
    was?.cancel();
    const to = dlg.offsetHeight, same = now === at;
    if (was && same && to === height) { was.play(); was.currentTime = time; return; } // still on its way there
    moving = null; at = now; height = to;
    // a flex or grid dialog sizes its parts by its own height, which must not move under them
    if (!same || Math.abs(to - from) < 8 || ui.env().reducedMotion || win.getComputedStyle(dlg).display !== 'block') return;
    const a = moving = dlg.animate([from, to].map(h => ({blockSize: `${h}px`, overflow: 'hidden'})), motion.timing('rise', {easing: win.getComputedStyle(dlg).getPropertyValue('--x3-ease-standard').trim() || 'ease'}, dlg));
    a.onfinish = () => { if (moving === a) moving = null; };
  };
  const ro = new win.ResizeObserver(check), mo = new win.MutationObserver(all);
  function all() { for (const el of dlg.children) ro.observe(el); } // observing one again does nothing
  all();
  mo.observe(dlg, {childList: true});
  const follow = () => { if (room() === at) return; moving?.cancel(); moving = null; at = room(); height = dlg.offsetHeight; };
  win.addEventListener('resize', follow, {signal});
  win.visualViewport?.addEventListener('resize', follow, {signal});
  return () => { ro.disconnect(); mo.disconnect(); moving?.cancel(); };
}

/**
 * Follow the open `dlg`. `dress()` sets its presentation for the window as it is now and returns the grip of a sheet, else null.
 * A sheet drags down to dismiss from its grip and its heading (the `aria-labelledby` element, else the first heading);
 * controls in the content never start a drag. The grip is a button named "Close": a tap or Enter closes. Engines without
 * `closedby` close on a press and release both on the scrim. While `o.dirty()` is true (unsaved input) a scrim press never
 * closes: `closedby` drops to `closerequest`. `o.returnFocus()` answers what takes focus when the opener has gone. Returns a disposer.
 */
export function enhance(ui, dlg, dress, legacy, {dirty, returnFocus}) {
  const {win, doc} = ui, drags = [], ac = new win.AbortController(), signal = ac.signal;
  const close = () => dlg.close('');
  const wire = grip => {
    for (const s of drags.splice(0)) s();
    if (!grip) return;
    drags.push(sheetDrag(ui, grip, dlg, close));
    const head = dlg.querySelector(`[id="${dlg.getAttribute('aria-labelledby')?.split(' ')[0]}"],h1,h2,h3,h4,h5,h6`);
    if (head) drags.push(sheetDrag(ui, head, dlg, close));
  };
  wire(dress());
  win.addEventListener('resize', () => {
    const was = dlg.dataset.presentation, grip = dress();
    if (was === dlg.dataset.presentation) return;
    wire(grip);
    if (dlg.querySelector(':scope>.x3-grip')?.matches(':focus') && !grip) focusTo(dlg, {quiet: true}); // the grip hides
  }, {signal});
  const still = glide(ui, dlg, signal);
  // the keyboard makes a sheet shorter, which can hide the field being typed in (pinch zoom resizes the visual viewport too)
  const vv = win.visualViewport;
  vv?.addEventListener('resize', () => {
    const a = dlg.getRootNode().activeElement;
    if (Math.abs(vv.scale - 1) < 0.01 && a !== dlg && dlg.contains(a)) a.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }, {signal});
  // a form with unsaved input: only Escape, Back, the grip and its own buttons close it
  const guard = () => { dlg.setAttribute('closedby', dirty() ? 'closerequest' : 'any'); };
  if (dirty) { guard(); for (const t of ['input', 'change']) dlg.addEventListener(t, guard, {signal}); }
  if (legacy) {
    const outside = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    let down = false; // a text-selection drag that ends outside must not close
    dlg.addEventListener('pointerdown', e => { down = e.target === dlg && outside(e); }, {signal});
    dlg.addEventListener('click', e => { if (down && e.target === dlg && outside(e) && dlg.getAttribute('closedby') !== 'closerequest') close(); down = false; }, {signal});
  }
  return () => {
    ac.abort();
    still();
    wire(null);
    // closed: the browser gave focus back to the opener, which the app may remove as it renders the result
    if (returnFocus && !dlg.open) win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
      const a = doc.activeElement;
      if (!ui.layers.topModal && (!a || a === doc.body)) focusTo(returnFocus());
    }));
  };
}

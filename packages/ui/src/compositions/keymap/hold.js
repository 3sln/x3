// The hold-modifier controller: HOLD Alt (or Mod) and the chords for that modifier show until
// release. It is a state machine over raw events and never changes app state:
//
//   idle  -- lone Alt|Mod keydown, not repeating, not composing, not AltGr, no pointer button,
//            (Alt: not typing in a field), no modal, enabled --> armed
//   armed -- delay (Alt 450 ms, Mod 900 ms) --> shown   (only if something would run)
//   armed -- any other key, pointerdown, >8 px of travel, wheel, blur, hidden --> idle
//   armed -- keyup of the modifier --> idle; a TAP keeps the browser's default
//   shown -- any other key, pointerdown, wheel, blur, hidden, a chord running --> idle (hide)
//   shown -- keyup of the modifier --> idle (hide) and preventDefault on that keyup, so
//            Windows/Firefox do not open the menu bar for the Alt that showed the hint
//
// preventDefault is never called on a keydown. The caller supplies what "show" means.
import {editable, originOf} from '../../command-system/key-bindings.js';

const TRAVEL = 8;

/**
 * @param {object} o
 * @param {Window} o.win
 * @param {object} o.bindings the key-bindings driver (isMac, addEventListener)
 * @param {() => boolean} o.blocked   an app modal is open
 * @param {() => {hold: boolean, mod: boolean, delay: {Alt: number, Mod: number}}} o.config  read at each arm
 * @param {{setTimeout: Function, clearTimeout: Function}} o.timers
 * @param {(fam: 'Alt'|'Mod') => boolean} o.onShow  render; false when there is nothing to show
 * @param {() => void} o.onHide
 */
export function createHold({win, bindings, blocked, config, timers, onShow, onHide, paused = () => false}) {
  const doc = win.document;
  let state = 'idle', fam = null, timer = 0, from = null, last = null, travel = 0, down = false;
  const cleanups = [];

  const famOf = e => (e.key === 'Alt' ? 'Alt' : e.key === (bindings.isMac ? 'Meta' : 'Control') ? 'Mod' : null);
  const alone = (e, f) => {
    if (e.shiftKey || e.getModifierState?.('AltGraph')) return false;
    const held = [e.altKey, e.ctrlKey, e.metaKey];
    const mine = f === 'Alt' ? 0 : bindings.isMac ? 2 : 1;
    return held.every((v, i) => v === (i === mine));
  };
  function stop() {
    timers.clearTimeout(timer);
    const was = state;
    state = 'idle'; fam = null;
    if (was === 'shown') onHide();
    return was;
  }
  const arm = (f, e) => {
    const cfg = config();
    if (!cfg.hold || (f === 'Mod' && !cfg.mod) || paused() || e.repeat || e.isComposing || down || blocked() || !alone(e, f)) return;
    // Option+key types characters on Mac and AltGr layouts: never arm inside a field
    if (f === 'Alt' && (editable(originOf(e)) || editable(doc.activeElement))) return;
    state = 'armed'; fam = f; travel = 0; from = last;
    timer = timers.setTimeout(() => {
      if (state !== 'armed') return;
      if (onShow(f)) state = 'shown'; else stop();
    }, cfg.delay[f]);
  };

  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); };
  on(doc, 'keydown', e => {
    if (state !== 'idle') {
      if (e.repeat && famOf(e) === fam) return; // the held modifier's own auto-repeat
      stop(); // anything else: Shift, Ctrl, a letter, the chord itself
      return;
    }
    const f = famOf(e);
    if (f) arm(f, e);
  }, true);
  on(doc, 'keyup', e => {
    if (!fam || famOf(e) !== fam) return;
    if (stop() === 'shown') e.preventDefault();
  }, true);
  on(doc, 'pointerdown', () => { down = true; stop(); }, true);
  on(doc, 'pointerup', () => { down = false; }, true);
  on(doc, 'pointercancel', () => { down = false; }, true);
  on(doc, 'pointermove', e => {
    last = [e.clientX, e.clientY];
    if (state !== 'armed') return;
    from ??= last;
    travel += Math.hypot(last[0] - from[0], last[1] - from[1]);
    from = last;
    if (travel > TRAVEL) stop();
  }, true);
  on(doc, 'wheel', () => { if (state !== 'idle') stop(); }, {capture: true, passive: true});
  on(doc, 'visibilitychange', () => { if (doc.hidden) stop(); });
  on(win, 'blur', () => { down = false; stop(); });
  const ran = () => { if (state !== 'idle') stop(); };
  bindings.addEventListener('run', ran);
  cleanups.push(() => bindings.removeEventListener('run', ran));

  return {
    get state() { return state; },
    get fam() { return fam; },
    cancel: stop,
    dispose() { stop(); cleanups.splice(0).forEach(f => f()); },
  };
}

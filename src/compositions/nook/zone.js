// The nook's touch area (lazy): what a finger near the handle means. A tap there opens the menu (`tap`, loaded by the frame while the
// handle is the small dot) and a press held still there opens the quick row (`zone`, loaded by the touch layer unless the frame has
// `swipe-zone="off"`). Both ask the same question, `mine`: is the press in the area, and was it aimed at the nook or at a control of
// the app's beside it?
//
// The area is the dot's box grown to at least TAP.min px each way, inward from the edge it touches, inside the visual viewport and the
// safe area. For a hold, a number in `swipe-zone` makes it a circle of that radius. The large handle is its own area (it takes its
// own presses), and a hidden one has a hold but no tap. No element covers it: the listeners are on the window. A press on one of the
// app's controls (anything interactive in its composed path, `interactive`) goes to whichever it was aimed at (`aimed`: the control's
// centre or the dot's, each by its own size).
//
// A tap is a press and release within TAP.slop px, shorter than TAP.hold ms, with no scroll between; its click is swallowed (plain
// content has no default action: everything that has one is interactive). One a gesture claims is the app's.
//
// A hold: until its time is up (`hold()` ms) it is only watched, and moving past TAP.slop is the page's (a scroll, a swipe, the
// system's back), which was never held up. Then the pointer is claimed (unless another gesture owns it), the touch layer's recogniser
// runs from there, and the page's scroll, text selection and long-press menu wait until the finger lifts. A platform whose own long
// press comes sooner starts it too.
//
// The always-on listeners are passive (capture); the ones that can block something live only while a touch in the area does. A touch
// that starts on the handle or in a nook surface is left to them.
import {claim} from '../../core/gesture.js';

const viewportOf = win => { const v = win.visualViewport; return {l: v?.offsetLeft ?? 0, t: v?.offsetTop ?? 0, w: v?.width ?? win.innerWidth, h: v?.height ?? win.innerHeight}; };
// the safe-area insets, [left, right, top, bottom]: core's `--x3-inset-*` (the platform's, or what the page set to emulate or
// override them; nothing is excluded where there are none); one probe per nook
const probes = new WeakMap();
function insetsOf(nook, win) {
  let p = probes.get(nook);
  if (!p) { p = win.document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inline-size:0;block-size:0;padding:var(--x3-inset-top) var(--x3-inset-right) var(--x3-inset-bottom) var(--x3-inset-left)'; probes.set(nook, p); }
  if (p.parentNode !== nook.root) nook.root.append(p);
  const cs = win.getComputedStyle(p);
  return ['Left', 'Right', 'Top', 'Bottom'].map(k => parseFloat(cs[`padding${k}`]) || 0);
}
/** Listen on `win` (capture, passive) for each `{type: fn}`; returns the off function. */
function listen(win, on) {
  for (const [t, f] of Object.entries(on)) win.addEventListener(t, f, {capture: true, passive: true});
  return () => { for (const [t, f] of Object.entries(on)) win.removeEventListener(t, f, true); };
}

/**
 * Watch `win` for presses held in `nook`'s touch area and drive the touch layer's recogniser (`cb`: onDown, onMove, onEnd, onCancel, as
 * `ui.gesture.drag` calls them) once one is claimed. `busy()`: whether a handle gesture is live; `hold()`: the ms a
 * press must stay still. Returns `{abort, dispose}`.
 */
export function zone(nook, {win, h, busy, cb, hold}) {
  let Z = null;
  const trace = (what, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3-nook-trace', {detail: {phase: 'zone', zone: what, x: Z?.x, y: Z?.y, x0: Z?.x0, y0: Z?.y0, ...d}})); };

  const O = {passive: false, capture: true};
  // the page's own answers to a finger that stays down: held once the press is the nook's; its long press starts the nook's
  const native = {
    touchmove(e) { if (e.touches.length > 1) finish('multi'); else if (Z?.claim && e.cancelable) e.preventDefault(); }, // a pinch is not ours
    contextmenu(e) { start(); if (Z) { e.preventDefault(); e.stopImmediatePropagation(); } },
    selectstart(e) { if (Z?.claim) e.preventDefault(); },
    dragstart(e) { if (Z?.claim) e.preventDefault(); },
  };
  // also on the element pressed: a touch goes on being sent to it, and to nothing else, once it has left the page (the banner goes when the nook opens)
  let el = null;
  const watch = e => { el = e; for (const t of [win, el]) for (const k in native) t.addEventListener(k, native[k], O); };
  const stop = () => { for (const t of [win, el]) for (const k in native) t?.removeEventListener(k, native[k], O); el = null; };
  function finish(why) { // not (or no longer) ours: stop watching, leave the rest of the touch to the page
    if (!Z) return;
    win.clearTimeout(Z.timer);
    if (Z.claim) cb.onCancel();
    if (why) trace(why);
    Z?.claim?.release();
    Z = null;
    stop();
  }
  function start() { // held still long enough
    if (!Z || Z.claim) return;
    win.clearTimeout(Z.timer);
    const c = busy() || !nook.handle ? null : claim({pointerId: Z.id}, {owner: h});
    if (!c) return finish('owned'); // another control took this pointer first
    Z.claim = c;
    trace('claim');
    cb.onDown({clientX: Z.x, clientY: Z.y, pointerType: Z.type, zone: true});
  }

  const down = e => {
    if (Z) return finish('multi');
    if (busy() || (e.pointerType === 'mouse' && !nook.zoneMouse)) return; // a mouse never holds (the tests may)
    const r = parseFloat(nook.getAttribute('swipe-zone')), path = e.composedPath();
    if (!mine(nook, win, e, r > 0 ? r : 0)) return;
    Z = {id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, claim: null, timer: win.setTimeout(start, hold())};
    if (e.pointerType === 'touch') watch(path[0]); // added for this touch only
    trace('down');
  };
  const move = e => {
    if (!Z || e.pointerId !== Z.id) return;
    Z.x = e.clientX; Z.y = e.clientY;
    if (Z.claim) cb.onMove(e);
    else if (Math.hypot(Z.x - Z.x0, Z.y - Z.y0) > TAP.slop) finish('moved');
  };
  const up = e => {
    if (!Z || e.pointerId !== Z.id) return;
    win.clearTimeout(Z.timer);
    if (Z.claim) cb.onEnd(); else trace('tap');
    Z = null;
    stop();
  };
  const cancel = e => { if (Z && e.pointerId === Z.id) finish(Z.claim ? 'cancel' : 'scroll'); };

  const off = listen(win, {pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel});
  return {
    abort() { if (Z) finish(''); },
    dispose() { if (Z) finish(''); off(); },
  };
}

export const TAP = {min: 44, slop: 10, hold: 450};

/**
 * What makes a press the app's: the first element in `path` (a composed path) that is interactive, or null. Interactive is
 * anything with a default action or a way in for assistive tech (links, buttons, form fields and their labels, `summary`,
 * editable text, an embedded frame), an interactive ARIA role, a place in the Tab order (`tabindex` other than -1), an
 * inline click handler, or computed `cursor: pointer`, which is how delegated script handlers show themselves.
 */
const PICK = 'a[href],area[href],button,input,select,textarea,label,summary,iframe,[contenteditable]:not([contenteditable=false]),[tabindex]:not([tabindex="-1"]),[onclick]';
const ROLE = /^(button|link|menuitem\w*|tab|option|switch|checkbox|radio|slider|spinbutton|combobox|textbox|searchbox|treeitem|gridcell)\b/;
export function interactive(path, win) {
  for (const e of path) if (e.nodeType === 1 && (e.matches(PICK) || ROLE.test(e.getAttribute('role') ?? '') || win.getComputedStyle(e).cursor === 'pointer')) return e;
  return null;
}

/**
 * Whether a press at (x, y) in the tap zone was aimed at the app's control `c` (the element hit) rather than at the dot `h`.
 * Each is scored by how far from its middle the press landed, as a share of its own reach: half its size each way for the
 * control (0 at its centre, 1 at its edge), TAP.min / 2 for the dot. The lower score wins, so a press squarely on a small
 * control is the control's, and a press near the dot over a large target (a row, a card: its middle is far away) is the nook's.
 */
export function aimed(c, x, y, h) {
  if (!c) return false;
  const r = c.getBoundingClientRect(), d = h.getBoundingClientRect(), w = r.width / 2, v = r.height / 2;
  return Math.max(Math.abs(x - r.left - w) / w, Math.abs(y - r.top - v) / v) <= Math.hypot(x - d.left - d.width / 2, y - d.top - d.height / 2) * 2 / TAP.min;
}

/** The touch area of `nook`'s handle now, `{l, t, r, b}` in client px: the dot grown inward to TAP.min each way, in the safe area. */
export function tapArea(nook, win) {
  const r = nook.handle.getBoundingClientRect(), v = viewportOf(win), [il, ir, it, ib] = insetsOf(nook, win);
  const fit = (a, b, lo, hi) => {
    a = Math.max(a, lo); b = Math.min(b, hi);
    if (b - a < TAP.min) {
      if (b >= hi - 1) a = b - TAP.min; else if (a <= lo + 1) b = a + TAP.min; else { const c = (a + b) / 2; a = c - TAP.min / 2; b = c + TAP.min / 2; }
    }
    return [Math.max(a, lo), Math.min(b, hi)];
  };
  const [l, rr] = fit(r.left, r.right, v.l + il, v.l + v.w - ir), [t, b] = fit(r.top, r.bottom, v.t + it, v.t + v.h - ib);
  return {l, t, r: rr, b};
}

/**
 * Whether the press `e` is the nook's: a finger or the main button, in the touch area (or, with `r`, within `r` px of the mark), on none
 * of the nook's own parts and with none of its surfaces open, and not aimed at a control of the app's. Taps and holds both ask this.
 */
export function mine(nook, win, e, r = 0) {
  const h = nook.handle, p = e.composedPath(), kind = nook.prefs.handle;
  if (!h || (kind === 'large' && !r) || h.hasAttribute('data-kb') || !e.isPrimary || e.button > 0 || p.includes(nook.root)
    || [...nook.root.querySelectorAll(':popover-open')].some(s => !s.matches('.hint'))) return false;
  const x = e.clientX, y = e.clientY, a = tapArea(nook, win), m = (h.firstChild ?? h).getBoundingClientRect();
  return (r ? Math.hypot(x - m.left - m.width / 2, y - m.top - m.height / 2) <= r : x >= a.l && x <= a.r && y >= a.t && y <= a.b) && !aimed(interactive(p, win), x, y, h);
}

/** Watch `ui.win` for taps in `nook`'s touch area (while its handle is the small dot). Returns the off function. */
export function tap(nook, ui) {
  const win = ui.win;
  let T = null;
  const down = e => { T = nook.prefs.handle === 'small' && mine(nook, win, e) ? {id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp} : null; };
  const move = e => { if (T?.id === e.pointerId && Math.hypot(e.clientX - T.x, e.clientY - T.y) > TAP.slop) T = null; };
  const up = e => {
    const t = T;
    T = null;
    if (t?.id !== e.pointerId || e.timeStamp - t.t > TAP.hold || ui.gesture.active.some(c => c.pointerId === e.pointerId) || !nook.handle) return;
    // the tap's click goes nowhere (only the one that trails it: a new press means the click is someone else's)
    const kill = c => { c.preventDefault(); c.stopImmediatePropagation(); off(); };
    const off = () => { win.removeEventListener('click', kill, true); win.removeEventListener('pointerdown', off, true); };
    win.addEventListener('click', kill, true);
    win.addEventListener('pointerdown', off, true);
    win.setTimeout(off, 350);
    nook.toggle('menu');
  };
  const drop = () => { T = null; };
  return listen(win, {pointerdown: down, pointermove: move, pointerup: up, pointercancel: drop, scroll: drop});
}

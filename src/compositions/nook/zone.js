// Nook's swipe zone (lazy; the touch layer loads it unless the frame has `swipe-zone="off"`).
// A swipe toward the nook that starts within the zone's radius of the handle's mark (and inside the visual viewport and the safe-area
// insets) runs the nook's gesture, so the handle itself can shrink to what it shows and a tap in the zone reaches the app.
// The radius is ZONE.share of the visual viewport's short side, at most ZONE.max px (a comfortable thumb arc), or the
// attribute's number.
//
//   press in the zone       -> scroll always wins: when anything under the finger scrolls sideways (the entry axis: an
//                              element with overflow-x auto or scroll that overflows, the page, a pinch-zoomed viewport) or
//                              takes horizontal panning away with `touch-action`, the zone yields (`yield` in the trace,
//                              with `why`) and the page gets the touch untouched
//   move past ZONE.jitter   -> a touch holds the page's scroll (a non-passive `touchmove`, added now, removed at the end)
//   move past ZONE.claimAt  -> the diagonal toward the nook (`classify`): the pointer is claimed (unless another gesture owns it) and the touch
//                              layer's recogniser runs from here. Anything else lets the scroll go and stops watching
//
// The always-on listeners are passive and on the window (capture); the one that can block the scroll lives only while a
// touch that started in the zone does. A touch that starts on the handle or in a nook surface is left to them.
//
// The tap zone (`tap`, loaded by the frame while the handle is the small dot): a tap or click within TAP.min px of the
// dot (its box grown to at least TAP.min each way, inward from the edge it touches, inside the visual viewport and the safe area) opens the
// nook as a tap on the handle would. No element covers it: the listeners share the swipe zone's plumbing, on the window,
// capture and passive. A press on one of the app's controls (anything interactive in its composed path, `interactive`) goes to
// whichever it was aimed at (`aimed`: the control's centre or the dot's, each by its own size); one a gesture claims is the app's. A tap is a press and release within TAP.slop px, shorter than TAP.hold ms, with no
// scroll between; its click is swallowed (plain content has no default action: everything that has one is interactive).
import {claim} from '../../core/gesture.js';

export const ZONE = {share: 0.45, max: 200, jitter: 3, claimAt: 8};

/** The default radius for a visual viewport `vv` ({w, h}). */
export const radiusFor = vv => Math.min(ZONE.max, ZONE.share * Math.min(vv.w, vv.h));

/**
 * Why a press at the start of `path` (a composed path) must be left to the page for a horizontal swipe, or '': `scroll` (an
 * element scrolls sideways), `touch-action` (an element handles horizontal panning itself), `page` (the document scrolls
 * sideways) or `zoom` (the visual viewport is pinch-zoomed and pans).
 */
export function yieldsFor(path, win) {
  const doc = win.document, cs = e => win.getComputedStyle(e), se = doc.scrollingElement;
  for (const e of path) {
    if (e.nodeType !== 1) continue;
    const c = cs(e), ta = c.touchAction;
    if (e !== se && /auto|scroll/.test(c.overflowX) && e.scrollWidth > e.clientWidth) return 'scroll';
    if (ta && ta !== 'auto' && ta !== 'manipulation' && !ta.includes('pan-x')) return 'touch-action';
  }
  if (se && se.scrollWidth > se.clientWidth && ![doc.documentElement, doc.body].some(e => e && /hidden|clip/.test(cs(e).overflowX))) return 'page';
  return (win.visualViewport?.scale ?? 1) > 1.01 ? 'zoom' : '';
}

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

/** Whether (x, y) is in the zone around (cx, cy): inside the radius, the visual viewport `vv` and clear of the side insets. */
export const inZone = (x, y, cx, cy, r, vv, [il, ir] = [0, 0]) =>
  Math.hypot(x - cx, y - cy) <= r && x >= vv.l + il && x <= vv.l + vv.w - ir && y >= vv.t && y <= vv.t + vv.h;

/**
 * Watch `win` for swipes that start in `nook`'s zone and drive the touch layer's recogniser (`cb`: onDown, onMove, onEnd,
 * onCancel, as `ui.gesture.drag` calls them) once one is claimed. `origin()` is the handle mark's centre, `busy()` whether
 * a handle gesture is live, `classify(dx, dy, to)` whether a movement is a swipe toward the nook (`to`: from the press to the mark); `cb.onMove` returns
 * false once it turns out not to be, and the page gets the rest of the touch. Returns `{abort, dispose}`.
 */
export function zone(nook, {win, h, origin, busy, cb, classify}) {
  let Z = null;
  const radius = () => { const v = parseFloat(nook.getAttribute('swipe-zone')); return v > 0 ? v : radiusFor(viewport()); };
  const trace = (what, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3-nook-trace', {detail: {phase: 'zone', zone: what, x: Z?.x, y: Z?.y, x0: Z?.x0, y0: Z?.y0, blocked: !!Z?.blocked, r: radius(), c: origin(), ...d}})); };
  const viewport = () => viewportOf(win);

  const tm = e => {
    if (!Z) return stop();
    if (e.touches.length > 1) return finish('multi'); // a pinch is not ours
    consider(e.touches[0].clientX, e.touches[0].clientY, false);
    if (Z && (Z.blocked || Z.phase === 'claimed') && e.cancelable) e.preventDefault();
  };
  // also on the element pressed: a touch goes on being sent to it, and to nothing else, once it has left the page (the banner goes when the nook opens)
  let el = null;
  const hold = e => { el = e; for (const t of [win, el]) t.addEventListener('touchmove', tm, {passive: false, capture: true}); };
  const stop = () => { for (const t of [win, el]) t?.removeEventListener('touchmove', tm, true); el = null; };
  function finish(why) { // not (or no longer) ours: stop watching, leave the rest of the touch to the page
    if (Z?.phase === 'claimed') cb.onCancel();
    if (why) trace(why);
    Z?.claim?.release();
    Z = null;
    stop();
  }
  function consider(x, y, feed) {
    Z.x = x; Z.y = y;
    if (Z.phase === 'claimed') { if (feed && cb.onMove({clientX: x, clientY: y}) === false) finish('void'); return; }
    const dx = x - Z.x0, dy = y - Z.y0, d = Math.hypot(dx, dy);
    if (d < ZONE.jitter) return;
    if (Z.touch) Z.blocked = true; // undecided: hold the scroll until the direction is known
    if (d < ZONE.claimAt) return;
    const [cx, cy] = origin();
    if (!classify(dx, dy, {x: cx - Z.x0, y: cy - Z.y0})) return finish('void');
    const c = claim({pointerId: Z.id}, {owner: h});
    if (!c) return finish('owned'); // another control took this pointer first
    Z.claim = c; Z.phase = 'claimed';
    trace('claim', {angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI)});
    cb.onDown({clientX: Z.x0, clientY: Z.y0, pointerType: Z.type, zone: true});
    if (cb.onMove({clientX: x, clientY: y}) === false) finish('void');
  }

  const down = e => {
    if (Z || busy() || !nook.handle || h.hasAttribute('data-kb') || !e.isPrimary || e.button > 0) return;
    if (e.pointerType === 'mouse' && !nook.zoneMouse) return; // a mouse never swipes from the zone (the tests may)
    const path = e.composedPath();
    if (path.includes(nook.root) && !path.some(x => x.matches?.('.hint'))) return; // the handle's own press, or one in a nook surface (the banner beside the handle is in the way: a swipe may start on it)
    const [cx, cy] = origin();
    if (!inZone(e.clientX, e.clientY, cx, cy, radius(), viewport(), insetsOf(nook, win))) return;
    const why = yieldsFor(path, win);
    if (why) return trace('yield', {why, x0: e.clientX, y0: e.clientY}); // scroll always wins: the page gets this touch untouched
    Z = {id: e.pointerId, type: e.pointerType, touch: e.pointerType === 'touch', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, phase: 'watch', claim: null, blocked: false};
    if (Z.touch) hold(path[0]); // added for this touch only
    trace('down');
  };
  const move = e => { if (Z && e.pointerId === Z.id) consider(e.clientX, e.clientY, true); };
  const up = e => {
    if (!Z || e.pointerId !== Z.id) return;
    const was = Z.phase;
    if (was === 'claimed') cb.onEnd();
    else trace('tap');
    Z = null;
    stop();
  };
  const cancel = e => { if (Z && e.pointerId === Z.id) finish(Z.phase === 'claimed' ? 'cancel' : 'scroll'); };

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

/** The tap zone of `nook`'s handle now, `{l, t, r, b}` in client px: the dot grown inward to TAP.min each way, in the safe area. */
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

/** Watch `ui.win` for taps in `nook`'s tap zone (while its handle is the small dot). Returns the off function. */
export function tap(nook, ui) {
  const win = ui.win;
  let T = null;
  const surface = () => [...nook.root.querySelectorAll(':popover-open')].some(p => !p.matches('.hint'));
  const down = e => {
    T = null;
    const h = nook.handle, p = e.composedPath();
    if (!h || nook.prefs.handle !== 'small' || h.hasAttribute('data-kb') || !e.isPrimary || e.button > 0 || p.includes(nook.root) || surface()) return;
    const a = tapArea(nook, win), x = e.clientX, y = e.clientY;
    if (x < a.l || x > a.r || y < a.t || y > a.b || aimed(interactive(p, win), x, y, h)) return; // outside, or aimed at the app's own control
    T = {id: e.pointerId, x, y, t: e.timeStamp};
  };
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

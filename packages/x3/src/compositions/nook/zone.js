// Nook's swipe zone (lazy; the touch layer loads it at the corner and side spots unless the frame has `swipe-zone="off"`).
// A swipe in that starts within the zone's radius of the handle's mark (and inside the visual viewport and the safe-area
// insets) runs the nook's gesture, so the handle itself can shrink to what it shows and a tap in the zone reaches the app.
// The radius is ZONE.share of the visual viewport's short side, at most ZONE.max px (a comfortable thumb arc), or the
// attribute's number.
//
//   press in the zone       -> scroll always wins: when anything under the finger scrolls sideways (the entry axis: an
//                              element with overflow-x auto or scroll that overflows, the page, a pinch-zoomed viewport) or
//                              takes horizontal panning away with `touch-action`, the zone yields (`yield` in the trace,
//                              with `why`) and the page gets the touch untouched
//   move past ZONE.jitter   -> a touch holds the page's scroll (a non-passive `touchmove`, added now, removed at the end)
//   move past ZONE.claimAt  -> a swipe in (`classify`): the pointer is claimed (unless another gesture owns it) and the touch
//                              layer's recogniser runs from here. Anything else lets the scroll go and stops watching
//
// The always-on listeners are passive and on the window (capture); the one that can block the scroll lives only while a
// touch that started in the zone does. A touch that starts on the handle or in a nook surface is left to them.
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

/** Whether (x, y) is in the zone around (cx, cy): inside the radius, the visual viewport `vv` and clear of the side insets. */
export const inZone = (x, y, cx, cy, r, vv, [il, ir] = [0, 0]) =>
  Math.hypot(x - cx, y - cy) <= r && x >= vv.l + il && x <= vv.l + vv.w - ir && y >= vv.t && y <= vv.t + vv.h;

/**
 * Watch `win` for swipes that start in `nook`'s zone and drive the touch layer's recogniser (`cb`: onDown, onMove, onEnd,
 * onCancel, as `ui.gesture.drag` calls them) once one is claimed. `origin()` is the handle mark's centre, `busy()` whether
 * a handle gesture is live, `classify(dx, dy)` whether a movement is a nook swipe. Returns `{abort, dispose}`.
 */
export function zone(nook, {win, h, origin, busy, cb, classify}) {
  const doc = win.document;
  let Z = null, probe = null;
  const radius = () => { const v = parseFloat(nook.getAttribute('swipe-zone')); return v > 0 ? v : radiusFor(viewport()); };
  const trace = (what, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3ui-nook-trace', {detail: {phase: 'zone', zone: what, x: Z?.x, y: Z?.y, x0: Z?.x0, y0: Z?.y0, blocked: !!Z?.blocked, r: radius(), c: origin(), ...d}})); };
  // the left and right safe-area insets the platform reports (nothing is excluded where it reports none)
  const insets = () => {
    if (!win.CSS?.supports?.('padding-left', 'env(safe-area-inset-left)')) return [0, 0];
    if (!probe) { probe = doc.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inline-size:0;block-size:0;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)'; }
    if (probe.parentNode !== nook.root) nook.root.append(probe);
    const cs = win.getComputedStyle(probe);
    return [parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0];
  };
  const viewport = () => { const v = win.visualViewport; return {l: v?.offsetLeft ?? 0, t: v?.offsetTop ?? 0, w: v?.width ?? win.innerWidth, h: v?.height ?? win.innerHeight}; };

  const tm = e => {
    if (!Z) return stop();
    if (e.touches.length > 1) return finish('multi'); // a pinch is not ours
    consider(e.touches[0].clientX, e.touches[0].clientY, false);
    if (Z && (Z.blocked || Z.phase === 'claimed') && e.cancelable) e.preventDefault();
  };
  const stop = () => win.removeEventListener('touchmove', tm, true);
  function finish(why) { // not (or no longer) ours: stop watching, leave the rest of the touch to the page
    if (Z?.phase === 'claimed') cb.onCancel();
    if (why) trace(why);
    Z?.claim?.release();
    Z = null;
    stop();
  }
  function consider(x, y, feed) {
    Z.x = x; Z.y = y;
    if (Z.phase === 'claimed') return feed && cb.onMove({clientX: x, clientY: y});
    const dx = x - Z.x0, dy = y - Z.y0, d = Math.hypot(dx, dy);
    if (d < ZONE.jitter) return;
    if (Z.touch) Z.blocked = true; // undecided: hold the scroll until the direction is known
    if (d < ZONE.claimAt) return;
    if (!classify(dx, dy)) return finish('void');
    const c = claim({pointerId: Z.id}, {owner: h});
    if (!c) return finish('owned'); // another control took this pointer first
    Z.claim = c; Z.phase = 'claimed';
    trace('claim', {angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI)});
    cb.onDown({clientX: Z.x0, clientY: Z.y0, pointerType: Z.type, zone: true});
    cb.onMove({clientX: x, clientY: y});
  }

  const down = e => {
    if (Z || busy() || !nook.handle || h.hasAttribute('data-kb') || !e.isPrimary || e.button > 0) return;
    if (e.pointerType === 'mouse' && !nook.zoneMouse) return; // a mouse never swipes from the zone (the lab and the tests may)
    if (e.composedPath().includes(nook.root)) return; // the handle's own press, or one in a nook surface
    const [cx, cy] = origin();
    if (!inZone(e.clientX, e.clientY, cx, cy, radius(), viewport(), insets())) return;
    const why = yieldsFor(e.composedPath(), win);
    if (why) return trace('yield', {why, x0: e.clientX, y0: e.clientY}); // scroll always wins: the page gets this touch untouched
    Z = {id: e.pointerId, type: e.pointerType, touch: e.pointerType === 'touch', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, phase: 'watch', claim: null, blocked: false};
    if (Z.touch) win.addEventListener('touchmove', tm, {passive: false, capture: true}); // added for this touch only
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

  const on = {pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel};
  for (const [t, f] of Object.entries(on)) win.addEventListener(t, f, {capture: true, passive: true});
  return {
    abort() { if (Z) finish(''); },
    dispose() {
      if (Z) finish('');
      for (const [t, f] of Object.entries(on)) win.removeEventListener(t, f, true);
      probe?.remove();
    },
  };
}

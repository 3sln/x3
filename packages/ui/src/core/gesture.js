// Gesture ownership. A control reacts only to a gesture that begins on it (Rule A),
// and a claimed pointer belongs to exactly one owner until it lifts (Rule B).
// `gesture.drag()` is the public seam; `claim()` is internal and always auto-releases.

const claims = new Map(); // pointerId -> claim
const events = new EventTarget();
let underlayEl = null;

function ensureUnderlay() {
  if (underlayEl) return underlayEl;
  const u = document.createElement('div');
  u.setAttribute('popover', 'manual');
  u.setAttribute('aria-hidden', 'true');
  u.setAttribute('data-x3-underlay', '');
  u.style.cssText =
    'position:fixed;inset:0;inline-size:100vw;block-size:100dvh;max-inline-size:none;max-block-size:none;' +
    'margin:0;padding:0;border:0;background:transparent;touch-action:none;cursor:inherit';
  const swallow = e => { e.preventDefault(); e.stopPropagation(); };
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'click', 'contextmenu', 'wheel', 'touchstart', 'touchmove'])
    u.addEventListener(t, swallow, {passive: false});
  document.body.append(u);
  return (underlayEl = u);
}

/**
 * Internal: claim a pointer for `owner`. First claim wins: a second claim on the same
 * pointer by another owner returns null. The claim releases itself on that pointer's
 * pointerup or pointercancel; there is nothing for the caller to forget.
 */
export function claim(e, {owner = e.currentTarget || e.target, underlay = false, suppressClick = true, below = []} = {}) {
  const prior = claims.get(e.pointerId);
  if (prior) return prior.owner === owner ? prior : null;
  try { owner.setPointerCapture?.(e.pointerId); } catch { return null; } // pointer already gone
  const c = {pointerId: e.pointerId, owner, release};
  const win = owner.ownerDocument?.defaultView || window; // the owner may live in an iframe
  if (underlay) {
    const u = ensureUnderlay();
    if (!u.matches(':popover-open')) u.showPopover();
    for (const el of below) if (el.matches?.(':popover-open')) { el.hidePopover(); el.showPopover(); }
  }
  claims.set(c.pointerId, c);
  events.dispatchEvent(new CustomEvent('claim', {detail: c}));

  const end = ev => {
    if (ev.pointerId !== c.pointerId) return;
    arm(); // the click may follow this event immediately; release itself waits a task
    setTimeout(release);
  };
  win.addEventListener('pointerup', end, true);
  win.addEventListener('pointercancel', end, true);
  // Capture lost mid-gesture: with the underlay on, the claim lives until the pointer lifts.
  owner.addEventListener('lostpointercapture', () => { if (!underlay) release(); }, {once: true});

  let armed = false;
  function arm() {
    if (armed || !suppressClick) return;
    armed = true;
    // Only the click that trails this gesture: a new pointerdown means the click belongs to someone else.
    const kill = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); off(); };
    const off = () => {
      win.removeEventListener('click', kill, true);
      win.removeEventListener('pointerdown', off, true);
    };
    win.addEventListener('click', kill, true);
    win.addEventListener('pointerdown', off, true);
    setTimeout(off, 350);
  }
  function release() {
    if (claims.get(c.pointerId) !== c) return;
    claims.delete(c.pointerId);
    win.removeEventListener('pointerup', end, true);
    win.removeEventListener('pointercancel', end, true);
    if (!claims.size && underlayEl?.matches(':popover-open')) underlayEl.hidePopover();
    arm();
    events.dispatchEvent(new CustomEvent('release', {detail: c}));
  }
  return c;
}

const resolve = v => (typeof v === 'function' ? v() : v);

/**
 * Make `el` a drag source. Returns a disposer; `dispose.abort()` ends an in-flight gesture
 * from outside (onCancel runs, onEnd does not).
 * Options: threshold (px, default 8), axis ('x'|'y'|'both'), underlay (default false),
 * below (elements or a function returning them, kept above the underlay),
 * capture (default true: capture the pointer on press; false leaves taps on inner controls alone, the pointer is captured when the drag starts),
 * onDown, onStart (return false to decline), onMove, onEnd, onTap, onCancel.
 */
function drag(el, {threshold = 8, axis = 'both', onDown, onStart, onMove, onEnd, onTap, onCancel, underlay = false, below, capture = true} = {}) {
  const prevTouchAction = el.style.touchAction;
  el.style.touchAction = axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none';
  let g = null;
  const down = e => {
    if (e.button !== 0 || claims.has(e.pointerId) || g) return;
    if (capture) try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    g = {id: e.pointerId, x: e.clientX, y: e.clientY, claim: null};
    onDown?.(e, g);
  };
  const move = e => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.claim) {
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      const d = axis === 'x' ? Math.abs(dx) : axis === 'y' ? Math.abs(dy) : Math.hypot(dx, dy);
      if (d < threshold) return;
      if (onStart && onStart(e, g) === false) { g = null; return; }
      g.claim = claim(e, {owner: el, underlay, below: resolve(below) || []});
      if (!g.claim) { g = null; return; } // someone else owns this pointer
    }
    onMove?.(e, g);
  };
  const up = e => {
    if (!g || e.pointerId !== g.id) return;
    const was = g; g = null;
    if (was.claim) { onEnd?.(e, was); was.claim.release(); } else onTap?.(e, was);
  };
  const cancel = e => {
    if (!g || e.pointerId !== g.id) return;
    const was = g; g = null;
    was.claim?.release();
    onCancel?.(e, was);
  };
  const types = {pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel};
  for (const [t, f] of Object.entries(types)) el.addEventListener(t, f);
  const dispose = () => {
    for (const [t, f] of Object.entries(types)) el.removeEventListener(t, f);
    dispose.abort();
    el.style.touchAction = prevTouchAction;
  };
  dispose.abort = () => {
    if (!g) return;
    const was = g; g = null;
    was.claim?.release();
    onCancel?.(null, was);
  };
  return dispose;
}

// A plain object with a getter: Object.assign would copy `active` by value and freeze it.
export const gesture = {
  drag,
  get active() { return [...claims.values()]; },
  addEventListener: (...a) => events.addEventListener(...a),
  removeEventListener: (...a) => events.removeEventListener(...a),
};

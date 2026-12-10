// ui.place: viewport-aware placement of a top-layer element against an anchor.
//
// `solve` is pure (numbers in, numbers out) and DOM-free, so the geometry is
// unit-tested under Node and Bun. `place` measures and writes; `place.track`
// keeps the result right while the page scrolls, resizes, zooms or the
// on-screen keyboard opens, and reports when the anchor leaves its clip.

const OPPOSITE = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** `side[-align]`: sides top|bottom|left|right, logical start|end, block-start|block-end|inline-start|inline-end; align start|center|end. */
export function parsePlacement(placement, rtl) {
  let [side, align = 'center'] = String(placement).replace(/^block-(.)\w*/, (_, c) => (c === 's' ? 'top' : 'bottom')).replace(/^inline-/, '').split('-');
  if (side === 'start') side = rtl ? 'right' : 'left';
  else if (side === 'end') side = rtl ? 'left' : 'right';
  if (!(side in OPPOSITE)) side = 'bottom';
  // start/end along the inline axis follow direction; along the block axis they mean top/bottom
  if ((side === 'top' || side === 'bottom') && rtl && (align === 'start' || align === 'end')) {
    align = align === 'start' ? 'end' : 'start';
  }
  if (align !== 'start' && align !== 'end') align = 'center';
  return {side, align};
}

/**
 * @param {object} i
 * @param {{left,top,right,bottom}} i.anchor  anchor rect (layout-viewport coordinates)
 * @param {{w,h}} i.size                      natural size of the floating element
 * @param {{x,y,w,h}} i.vp                    the visible viewport
 * @param {string} [i.placement]              see parsePlacement
 * @param {boolean} [i.rtl]                   direction of the anchor
 * @param {boolean} [i.flip]                  allow flipping to the opposite side (default true)
 * @returns {{side, x, y, maxInline, maxBlock, flipped}}
 */
export function solve({
  anchor: r, size, vp, placement = 'bottom-start', rtl = false,
  offset = 6, margin = 8, minInline = 120, minBlock = 96, flip = true,
}) {
  const parsed = parsePlacement(placement, rtl);
  const {align} = parsed;
  let side = parsed.side;
  const preferred = side;
  const room = {
    top: r.top - vp.y - offset - margin,
    bottom: vp.y + vp.h - r.bottom - offset - margin,
    left: r.left - vp.x - offset - margin,
    right: vp.x + vp.w - r.right - offset - margin,
  };
  const need = side === 'top' || side === 'bottom' ? size.h : size.w;
  if (flip && room[side] < need && room[OPPOSITE[side]] > room[side]) side = OPPOSITE[side];
  const vertical = side === 'top' || side === 'bottom';

  // Caps are published as custom properties (never inline max-size), so the
  // component's own CSS maximum still wins when it is smaller.
  const spanW = Math.max(0, vp.w - margin * 2), spanH = Math.max(0, vp.h - margin * 2);
  let maxInline = spanW, maxBlock = spanH;
  if (vertical) { if (size.h > room[side]) maxBlock = Math.min(spanH, Math.max(minBlock, room[side])); }
  else if (size.w > room[side]) maxInline = Math.min(spanW, Math.max(minInline, room[side]));
  const w = Math.min(size.w, maxInline), h = Math.min(size.h, maxBlock);

  let x, y;
  if (vertical) {
    y = side === 'bottom' ? r.bottom + offset : r.top - offset - h;
    x = align === 'start' ? r.left : align === 'end' ? r.right - w : (r.left + r.right) / 2 - w / 2;
  } else {
    x = side === 'right' ? r.right + offset : r.left - offset - w;
    y = align === 'start' ? r.top : align === 'end' ? r.bottom - h : (r.top + r.bottom) / 2 - h / 2;
  }
  // shift: keep inside the visible viewport
  x = clamp(x, vp.x + margin, Math.max(vp.x + margin, vp.x + vp.w - margin - w));
  y = clamp(y, vp.y + margin, Math.max(vp.y + margin, vp.y + vp.h - margin - h));
  return {side, x, y, maxInline, maxBlock, flipped: side !== preferred};
}

/** The visible viewport in layout-viewport coordinates (pinch zoom and keyboard aware). */
export function visibleRect(win) {
  const vv = win.visualViewport;
  return vv
    ? {x: vv.offsetLeft, y: vv.offsetTop, w: vv.width, h: vv.height}
    : {x: 0, y: 0, w: win.innerWidth, h: win.innerHeight};
}

const isElement = a => typeof a?.getBoundingClientRect === 'function';
const parentOf = n => n.parentElement || n.getRootNode?.().host || null;

/** Is the anchor still visible inside every clipping ancestor and the viewport? Point anchors always are. */
export function anchorVisible(win, anchor, vp = visibleRect(win)) {
  if (!isElement(anchor)) return !!anchor;
  if (!anchor.isConnected) return false;
  const r = anchor.getBoundingClientRect();
  if (!r.width && !r.height) return false;
  const boxes = [{left: vp.x, top: vp.y, right: vp.x + vp.w, bottom: vp.y + vp.h}];
  const doc = win.document;
  // A fixed element escapes every ancestor's overflow until its containing block (a transformed or filtered
  // ancestor, else the viewport); an absolute one escapes those below its nearest positioned ancestor.
  const moved = s => (s.position === 'fixed' ? 'f' : s.position === 'absolute' ? 'a' : '');
  const block = s => s.transform !== 'none' || s.filter !== 'none' || s.perspective !== 'none' || /paint|layout|strict|content/.test(s.contain);
  let skip = moved(win.getComputedStyle(anchor));
  for (let n = parentOf(anchor); n && n !== doc.documentElement; n = parentOf(n)) {
    if (n === doc.body) continue; // body/html overflow propagates to the viewport, already in boxes
    const s = win.getComputedStyle(n);
    if (skip && !(block(s) || (skip === 'a' && s.position !== 'static'))) continue;
    if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) boxes.push(n.getBoundingClientRect());
    skip = moved(s);
  }
  return boxes.every(b => r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right);
}

function rectOf(anchor) {
  if (isElement(anchor)) return anchor.getBoundingClientRect();
  const w = anchor.width || 0, h = anchor.height || 0;
  return {left: anchor.x, top: anchor.y, right: anchor.x + w, bottom: anchor.y + h};
}
const usable = anchor => !!anchor && (isElement(anchor) ? anchor.isConnected : Number.isFinite(anchor.x) && Number.isFinite(anchor.y));

// callouts (`arrow`) live in a lazy part, callout.js, which registers itself here when it loads
let callout = null, loading = null;
export const useCallout = c => { callout = c; };
const load = () => (loading ||= import('./callout.js'));
/** Fetch the callout part ahead of an arrowed placement: a promise while it loads, null once it is here. */
export const loadCallout = () => (callout ? null : load());

/**
 * Position `el` (an open popover, or any element) next to `anchor`: an element, or a
 * point `{x, y, width?, height?}` such as a context-menu click. Returns
 * `{side, x, y, maxInline, maxBlock, flipped}` or null when there is nothing to place
 * against. Options: placement (`bottom-start`), offset (6), margin (8), flip (true),
 * viewport (override the visible rect), arrow (`true` or `{size, gap, aim}`: a callout; `placement` may then be a list, and the
 * result has `arrow`; the first one loads callout.js and is placed when it has).
 */
function placeOnce(el, anchor, opts = {}) {
  if (!el?.isConnected || !usable(anchor)) return null;
  const win = el.ownerDocument.defaultView;
  const vp = opts.viewport || visibleRect(win);
  const rtl = win.getComputedStyle(isElement(anchor) ? anchor : el).direction === 'rtl';
  if (opts.arrow) {
    if (callout) return callout.place(el, rectOf(anchor), opts, rtl);
    load().then(() => placeOnce(el, anchor, opts));
    return null;
  }
  callout?.drop(el);
  const s = el.style;
  s.position = 'fixed'; s.inset = 'auto'; s.margin = '0';
  s.removeProperty('--x3-place-max-block');
  s.setProperty('--x3-place-max-inline', `${Math.max(0, vp.w - (opts.margin ?? 8) * 2)}px`);
  const base = {anchor: rectOf(anchor), vp, rtl, ...opts};
  // pass 1: natural size decides the side and the caps
  const first = solve({...base, size: {w: el.offsetWidth, h: el.offsetHeight}});
  s.setProperty('--x3-place-max-inline', `${first.maxInline}px`);
  s.setProperty('--x3-place-max-block', `${first.maxBlock}px`);
  // pass 2: the capped element may have re-wrapped; position with its real size on the chosen side
  const align = parsePlacement(base.placement ?? 'bottom-start', rtl).align;
  const r = solve({...base, size: {w: el.offsetWidth, h: el.offsetHeight}, placement: `${first.side}-${align}`, rtl: false, flip: false});
  s.left = `${Math.round(r.x)}px`;
  s.top = `${Math.round(r.y)}px`;
  return {side: first.side, x: r.x, y: r.y, maxInline: first.maxInline, maxBlock: first.maxBlock, flipped: first.flipped};
}

/** Roots a scroll can come from: scroll events do not cross shadow boundaries. */
function rootsOf(node) {
  const out = [];
  for (let r = node.getRootNode?.(); r?.host; r = r.host.getRootNode()) out.push(r);
  return out;
}

/**
 * Keep `el` placed. Repositions (rAF-batched) on scroll in any ancestor (shadow
 * roots included), window and visual-viewport resize/scroll, and size changes of
 * `el` or the anchor. When the anchor leaves its clip, or goes away, the element
 * is closed (`onClose`; default: hide the popover). `anchor` may be a function
 * for anchors that change. Returns a disposer; after it runs no frame is pending
 * and nothing throws, whatever state the anchor is in.
 */
function track(el, anchor, {onPlace, onClose, ...opts} = {}) {
  const win = el.ownerDocument.defaultView;
  const get = typeof anchor === 'function' ? anchor : () => anchor;
  let raf = 0, dead = false;
  const close = onClose || (() => { if (el.matches(':popover-open')) el.hidePopover(); });
  const run = () => {
    raf = 0;
    if (dead || !el.isConnected) return;
    const a = get();
    if (!usable(a) || !anchorVisible(win, a, opts.viewport)) { close(); return; }
    const r = placeOnce(el, a, opts);
    if (r) onPlace?.(r);
    else if (opts.arrow && !callout) load().then(schedule); // placed (and reported) once the callout part is here
  };
  const schedule = () => { if (!raf && !dead) raf = win.requestAnimationFrame(run); };
  const a0 = get();
  const ro = new win.ResizeObserver(schedule);
  ro.observe(el);
  if (isElement(a0)) ro.observe(a0);
  const targets = [win, ...rootsOf(isElement(a0) ? a0 : el)];
  const vv = win.visualViewport;
  for (const t of targets) t.addEventListener('scroll', schedule, true);
  win.addEventListener('resize', schedule);
  vv?.addEventListener('resize', schedule);
  vv?.addEventListener('scroll', schedule);
  run();
  return () => {
    dead = true;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    for (const t of targets) t.removeEventListener('scroll', schedule, true);
    win.removeEventListener('resize', schedule);
    vv?.removeEventListener('resize', schedule);
    vv?.removeEventListener('scroll', schedule);
  };
}

export const place = Object.assign(placeOnce, {track, solve, parsePlacement, visibleRect, anchorVisible});

// Callouts: `ui.place` with `arrow` (lazy; loaded by place on the first arrowed placement, or imported by a composition).
//
// A callout is a box with an arrow that points at its target. The box stays an HTML element with ordinary content; behind
// that content, as its first child, an `aria-hidden` SVG draws the box and the arrow as one path, so the fill, the line, the
// shadow and the forced-colours outline run round the join with no seam. The box's own background, border and shadow step
// aside (`data-x3-arrow` is on it while the SVG is its surface).
//
// Geometry (`tail`, `solveCallout`) is pure: numbers in, numbers out, unit-tested under Node and Bun.
import {solve, parsePlacement, visibleRect, useCallout} from './place.js';
import {componentCss} from './sheets.js';

const OPPOSITE = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const across = s => s === 'top' || s === 'bottom';
const n = v => Math.round(v * 10) / 10;

/** The steepest lean, from the edge's normal, that a side is taken with while another side would do better (degrees). */
export const LEAN = 45;
/** The longest arrow, as a multiple of its `size`; past it there is no arrow (a needle reads as a line, not a tail). */
export const REACH = 3;

/**
 * The arrow of a box `{x, y, w, h}` on `side` of the target rect `r` (the side the box is on, as `ui.place` names it), aimed at
 * `aim` (`{x, y}`, inside `r`). Its base (`size` px each way of its middle) is on the edge facing the target, straight across from
 * the aim where it can be and clear of the `radius` corners; its tip is where the line from the base to the aim meets `r` grown by
 * `gap`. Returns `{side, base: [x0, y0, x1, y1], tip: {x, y}, lean (degrees from the edge's normal), length}`, or null when there
 * is no room for one: the box overlaps the grown target, its edge has no straight span, or the arrow would be longer than
 * `REACH` × `size`.
 */
export function tail({x, y, w, h}, side, r, aim, {size = 8, gap = 4, radius = 0} = {}) {
  const v = across(side), len = v ? w : h, s = v ? x : y, R = Math.min(radius, len / 2), half = Math.min(size, (len - 2 * R) / 2);
  if (half < 2) return null;
  const e = side === 'top' ? y + h : side === 'bottom' ? y : side === 'left' ? x + w : x;
  const c = clamp(v ? aim.x : aim.y, s + R + half, s + len - R - half), B = v ? {x: c, y: e} : {x: e, y: c};
  const dx = aim.x - B.x, dy = aim.y - B.y;
  // where the ray from the base meets the grown target: the later entry of the two axes
  const enter = (b, d, lo, hi) => (d ? Math.min((lo - gap - b) / d, (hi + gap - b) / d) : b >= lo - gap && b <= hi + gap ? -Infinity : Infinity);
  const k = Math.max(enter(B.x, dx, r.left, r.right), enter(B.y, dy, r.top, r.bottom));
  const tip = {x: B.x + dx * k, y: B.y + dy * k}, dn = (v ? tip.y - B.y : tip.x - B.x) * (side === 'top' || side === 'left' ? 1 : -1);
  const dt = Math.abs(v ? tip.x - B.x : tip.y - B.y), length = Math.hypot(dn, dt);
  if (!(k > 0 && k <= 1) || dn < 1 || length > REACH * size) return null;
  return {side, base: v ? [c - half, e, c + half, e] : [e, c - half, e, c + half], tip, lean: Math.atan2(dt, dn) * 180 / Math.PI, length};
}

/**
 * Where a callout goes: `solve`'s input, with `placement` a placement or a list of them (the order to try) and `arrow`
 * `{size, gap, aim, radius}`. A single placement tries its own side, the opposite one, then the two across (inline end
 * first). Each side is solved as a popover would be (shifted into the viewport), then slid along so the arrow can sit straight
 * across from the aim. The first side that fits with an arrow leaning `LEAN`° or less wins; else the fitting side whose arrow
 * leans least; else the first that fits, with no arrow. Returns `solve`'s result with `arrow` (a `tail` result or null).
 */
export function solveCallout({placement = 'bottom', arrow = {}, rtl = false, flip = true, ...i}) {
  const {size = 8, gap = 4, radius = 0} = arrow, r = i.anchor, vp = i.vp, m = i.margin ?? 8, off = size + gap;
  const aim = arrow.aim ?? {x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2}, a = {size, gap, radius};
  const list = [].concat(placement).map(p => parsePlacement(p, rtl));
  if (flip && list.length < 2) {
    const {side, align} = list[0];
    list.push({side: OPPOSITE[side], align}, ...(across(side) ? (rtl ? ['left', 'right'] : ['right', 'left']) : ['top', 'bottom']).map(x => ({side: x, align: 'center'})));
  }
  const room = {top: r.top - vp.y - off - m, bottom: vp.y + vp.h - r.bottom - off - m, left: r.left - vp.x - off - m, right: vp.x + vp.w - r.right - off - m};
  const all = list.map(({side, align}) => {
    const o = solve({...i, placement: `${side}-${align}`, flip: false, offset: off}), w = Math.min(i.size.w, o.maxInline), h = Math.min(i.size.h, o.maxBlock);
    const k = Math.min(radius + size, (across(side) ? w : h) / 2); // a box too short for a straight span centres on the aim
    if (across(side)) o.x = clamp(clamp(o.x, aim.x - w + k, aim.x - k), vp.x + m, Math.max(vp.x + m, vp.x + vp.w - m - w));
    else o.y = clamp(clamp(o.y, aim.y - h + k, aim.y - k), vp.y + m, Math.max(vp.y + m, vp.y + vp.h - m - h));
    return Object.assign(o, {align, fit: room[side] >= (across(side) ? i.size.h : i.size.w), arrow: tail({x: o.x, y: o.y, w, h}, side, r, aim, a)});
  });
  const best = all.find(c => c.fit && c.arrow?.lean <= LEAN) ?? all.filter(c => c.fit && c.arrow).sort((p, q) => p.arrow.lean - q.arrow.lean)[0] ?? all.find(c => c.fit) ?? all[0];
  best.flipped = best.side !== all[0].side;
  return best;
}

const SVG = 'http://www.w3.org/2000/svg', shapes = new WeakMap(), sheets = new WeakMap();
// The surface's look comes from tokens; a component sets --x3-arrow-bg (and may set --x3-arrow-line, --x3-arrow-shadow). It keeps
// inside the safe area: its scroll-margin (no layout effect) is what the placement keeps clear of, and a component may grow it.
const CSS = `:where(.x3-arrow){position:absolute;inset:0;inline-size:100%;block-size:100%;overflow:visible;z-index:-1;pointer-events:none;
fill:var(--x3-arrow-bg,var(--x3-surface-float));stroke:var(--x3-arrow-line,none);filter:var(--x3-arrow-shadow,drop-shadow(0 1px 2px rgb(0 0 0/.12)) drop-shadow(0 6px 12px rgb(0 0 0/.16)));
scroll-margin:var(--x3-inset-top) var(--x3-inset-right) var(--x3-inset-bottom) var(--x3-inset-left)}
@media (forced-colors:active){.x3-arrow{fill:Canvas;stroke:CanvasText;filter:none}}`;

/**
 * Draw `el`'s surface: the box (its measured size and `border-radius`) with the arrow `t` (a `tail` result, or null for the box
 * alone). `x`, `y` is where its border box is in layout (untransformed: what `left`/`top` say for a fixed box).
 */
export function drawArrow(el, t, x = 0, y = 0) {
  const doc = el.ownerDocument, win = doc.defaultView, host = el.shadowRoot || el, root = host.getRootNode();
  let svg = shapes.get(el), s = sheets.get(win);
  if (!s) { s = new win.CSSStyleSheet(); s.replaceSync(componentCss(CSS)); sheets.set(win, s); }
  if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
  if (!svg) {
    svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'x3-arrow');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(doc.createElementNS(SVG, 'path'));
    shapes.set(el, svg);
  }
  if (host.firstChild !== svg) host.prepend(svg);
  const w = el.offsetWidth, h = el.offsetHeight, R = Math.min(parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  // in the SVG's own space: the padding box's corner is its origin
  const P = (a, b) => ` ${n(a - x - el.clientLeft)} ${n(b - y - el.clientTop)}`;
  const on = (side, fwd) => {
    if (t?.side !== side) return '';
    const [x0, y0, x1, y1] = t.base, A = P(x0, y0), B = P(x1, y1), T = P(t.tip.x, t.tip.y);
    return fwd ? `L${A}L${T}L${B}` : `L${B}L${T}L${A}`;
  };
  const arc = (a, b) => `A${n(R)} ${n(R)} 0 0 1${P(x + a, y + b)}`, L = (a, b) => `L${P(x + a, y + b)}`;
  // clockwise from the top-left corner; an arrow goes in on its edge
  svg.firstChild.setAttribute('d', `M${P(x + R, y)}${on('bottom', 1)}${L(w - R, 0)}${arc(w, R)}${on('left', 1)}${L(w, h - R)}${arc(w - R, h)}${on('top')}${L(R, h)}${arc(0, h - R)}${on('right')}${L(0, R)}${arc(R, 0)}Z`);
  el.setAttribute('data-x3-arrow', t?.side ?? '');
  return svg;
}

/** Stop drawing `el` as a callout: its surface goes and its own background is back. */
export function dropArrow(el) {
  shapes.get(el)?.remove();
  shapes.delete(el);
  el.removeAttribute('data-x3-arrow');
}

/** `vp` less what `el`'s surface keeps clear of (the safe area, or more if its component grew the surface's scroll-margin). */
export function keepOut(win, vp, el) {
  const s = win.getComputedStyle(shapes.get(el) ?? drawArrow(el, null)), g = k => parseFloat(s[`scrollMargin${k}`]) || 0;
  return {x: vp.x + g('Left'), y: vp.y + g('Top'), w: vp.w - g('Left') - g('Right'), h: vp.h - g('Top') - g('Bottom')};
}

/** `ui.place(el, anchor, {arrow, …})`: place `el` as a callout (two passes, as place does) and draw it. */
function placeCallout(el, r, opts, rtl) {
  const win = el.ownerDocument.defaultView, s = el.style, A = opts.arrow === true ? {} : opts.arrow;
  const vp = keepOut(win, opts.viewport || visibleRect(win), el), aim = typeof A.aim === 'function' ? A.aim() : A.aim;
  const arrow = {...A, aim: aim ?? undefined, radius: parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0};
  s.position = 'fixed'; s.inset = 'auto'; s.margin = '0';
  s.removeProperty('--x3-place-max-block');
  s.setProperty('--x3-place-max-inline', `${Math.max(0, vp.w - (opts.margin ?? 8) * 2)}px`);
  const base = {...opts, anchor: r, vp, rtl, arrow};
  // pass 1: the natural size picks the side and the caps; pass 2: the capped box, which may have re-wrapped, on that side
  const first = solveCallout({...base, size: {w: el.offsetWidth, h: el.offsetHeight}});
  s.setProperty('--x3-place-max-inline', `${first.maxInline}px`);
  s.setProperty('--x3-place-max-block', `${first.maxBlock}px`);
  const p = solveCallout({...base, size: {w: el.offsetWidth, h: el.offsetHeight}, placement: `${first.side}-${first.align}`, rtl: false, flip: false});
  const x = Math.round(p.x), y = Math.round(p.y);
  s.left = `${x}px`;
  s.top = `${y}px`;
  // the arrow from where the box really is (whole pixels)
  const t = p.arrow && tail({x, y, w: el.offsetWidth, h: el.offsetHeight}, p.side, r, arrow.aim ?? {x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2}, arrow);
  drawArrow(el, t, x, y);
  return {side: first.side, x, y, maxInline: first.maxInline, maxBlock: first.maxBlock, flipped: first.flipped, arrow: t};
}

useCallout({place: placeCallout, drop: dropArrow});

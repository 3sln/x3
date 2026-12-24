// Tour geometry: numbers in, numbers and path strings out (DOM-free, unit-tested under Node and Bun).
// Rects are `{left, top, right, bottom}` in viewport pixels.

const n = v => Math.round(v * 10) / 10;

/** `rect` grown by `pad` on every side. */
export const grow = (r, pad) => ({left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad});

/** The rects with every overlapping pair replaced by their bounding box (an even-odd fill would close the overlap again). */
export function mergeRects(rects) {
  const out = rects.map(r => ({...r}));
  for (let i = 0; i < out.length; i++) {
    for (let j = out.length - 1; j > i; j--) {
      const a = out[i], b = out[j];
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
        a.left = Math.min(a.left, b.left); a.top = Math.min(a.top, b.top);
        a.right = Math.max(a.right, b.right); a.bottom = Math.max(a.bottom, b.bottom);
        a.radius = Math.max(a.radius ?? 0, b.radius ?? 0);
        out.splice(j, 1);
        j = out.length; // the grown box may now touch an earlier one
      }
    }
  }
  return out;
}

const rounded = ({left, top, right, bottom, radius = 0}) => {
  const r = Math.max(0, Math.min(radius, (right - left) / 2, (bottom - top) / 2));
  const [x0, x1, y0, y1] = [n(left), n(right), n(top), n(bottom)];
  const arc = (x, y) => `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y)}`;
  return `M${n(x0 + r)} ${y0}H${n(x1 - r)}${arc(x1, y0 + r)}V${n(y1 - r)}${arc(x1 - r, y1)}H${n(x0 + r)}${arc(x0, y1 - r)}V${n(y0 + r)}${arc(x0 + r, y0)}Z`;
};

/** A `clip-path: path(evenodd, …)` string: the whole `w`×`h` viewport with a rounded hole for each rect (`radius` on the rect). */
export const holePath = (w, h, holes) => `M0 0H${w}V${h}H0Z${mergeRects(holes).map(rounded).join('')}`;

/** Where the line from `rect`'s centre toward `toward` ({x, y}) leaves the rect, pushed `gap` further out. */
export function edgePoint(rect, toward, gap = 0) {
  const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2;
  const dx = toward.x - cx, dy = toward.y - cy, len = Math.hypot(dx, dy);
  if (!len) return {x: cx, y: cy};
  const hw = (rect.right - rect.left) / 2, hh = (rect.bottom - rect.top) / 2;
  const s = Math.min(1, dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  const k = s + (hw || hh ? gap / len : 0); // a bare point keeps its place: nothing to stand off from
  return {x: cx + dx * k, y: cy + dy * k};
}

/**
 * A quadratic curve from `a` to `b`. `bend` is the sideways pull as a share of the length: positive bulges to the
 * left of the direction of travel on screen, negative to the right. Returns the path data, the control point, the
 * point halfway along, the unit normal on the bulging side and the angle of the tangent at the end.
 */
export function curve(a, b, bend = 0.25) {
  const vx = b.x - a.x, vy = b.y - a.y, len = Math.hypot(vx, vy) || 1;
  const nx = vy / len, ny = -vx / len; // left of travel (y points down)
  const c = {x: (a.x + b.x) / 2 + nx * bend * len, y: (a.y + b.y) / 2 + ny * bend * len};
  const side = bend < 0 ? -1 : 1;
  return {
    d: `M${n(a.x)} ${n(a.y)}Q${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}`,
    c,
    mid: {x: a.x / 4 + c.x / 2 + b.x / 4, y: a.y / 4 + c.y / 2 + b.y / 4},
    normal: {x: nx * side, y: ny * side},
    angle: Math.atan2(b.y - c.y || vy, b.x - c.x || vx),
  };
}

/** An open arrowhead whose tip is `p`, pointing along `angle`. */
export function head(p, angle, size = 10, spread = 0.5) {
  const wing = a => `${n(p.x - size * Math.cos(angle + a))} ${n(p.y - size * Math.sin(angle + a))}`;
  return `M${wing(spread)}L${n(p.x)} ${n(p.y)}L${wing(-spread)}`;
}

const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/**
 * Where a `w`×`h` callout goes so it covers as little as possible of `obstacles` (rects). Candidates: beside `anchor` (above, below, left,
 * right) and along the viewport `vp` (`{x, y, w, h}`: top and bottom middle, the corners, the side middles). The first candidate with no
 * overlap wins, tried in the order `prefer` gives (`'top'` or `'bottom'` tries that half of the viewport first); when every candidate
 * overlaps, the one that covers least. Returns `{x, y, covered}` (`covered`: the overlapped area in px²).
 */
export function clearSpot({w, h, vp, anchor = null, obstacles = [], prefer = null, offset = 12, margin = 8}) {
  const cx = v => Math.max(vp.x + margin, Math.min(vp.x + vp.w - margin - w, v)), cy = v => Math.max(vp.y + margin, Math.min(vp.y + vp.h - margin - h, v));
  const mid = {x: cx(vp.x + (vp.w - w) / 2), y: cy(vp.y + (vp.h - h) / 2)}, L = vp.x + margin, T = vp.y + margin, R = cx(vp.x + vp.w), B = cy(vp.y + vp.h);
  const edge = [{x: mid.x, y: T}, {x: mid.x, y: B}, {x: L, y: T}, {x: R, y: T}, {x: L, y: B}, {x: R, y: B}, {x: L, y: mid.y}, {x: R, y: mid.y}];
  const side = anchor ? [{x: cx((anchor.left + anchor.right - w) / 2), y: cy(anchor.top - offset - h)}, {x: cx((anchor.left + anchor.right - w) / 2), y: cy(anchor.bottom + offset)},
    {x: cx(anchor.left - offset - w), y: cy((anchor.top + anchor.bottom - h) / 2)}, {x: cx(anchor.right + offset), y: cy((anchor.top + anchor.bottom - h) / 2)}] : [];
  const half = prefer === 'top' ? edge.filter(p => p.y === T) : prefer === 'bottom' ? edge.filter(p => p.y === B) : [];
  const all = [...half, ...side, ...edge, mid];
  let best = null;
  for (const p of all) {
    const r = {left: p.x, top: p.y, right: p.x + w, bottom: p.y + h}, covered = obstacles.reduce((n, o) => n + overlap(r, o), 0);
    if (!best || covered < best.covered) best = {...p, covered};
    if (!covered) break;
  }
  return best;
}

/**
 * The largest room a `w`×`h` callout can have when nothing may be covered: the empty rectangles between `obstacles` (each grown by
 * `gap`) inside the viewport `vp`, scored by how much of the callout fits (`min(w, room) × min(h, room)`; a room under `minW` × `minH` does
 * not count). Returns `{x, y, w, h}` (the callout's box: its natural size, cut to the room) or null when no room is big enough.
 */
export function fitSpot({w, h, vp, obstacles = [], gap = 8, margin = 8, minW = 160, minH = 88}) {
  const x0 = vp.x + margin, y0 = vp.y + margin, x1 = vp.x + vp.w - margin, y1 = vp.y + vp.h - margin;
  const o = obstacles.map(r => grow(r, gap));
  const cuts = (lo, hi, a, b) => [...new Set([lo, hi, ...o.flatMap(r => [r[a], r[b]]).filter(v => v > lo && v < hi)])].sort((p, q) => p - q);
  const xs = cuts(x0, x1, 'left', 'right'), ys = cuts(y0, y1, 'top', 'bottom');
  let best = null;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
    const r = {left: xs[i], right: xs[j], top: ys[k], bottom: ys[l]}, rw = r.right - r.left, rh = r.bottom - r.top;
    if (rw < Math.min(w, minW) || rh < Math.min(h, minH) || o.some(b => overlap(r, b) > 0)) continue;
    const bw = Math.min(w, rw), bh = Math.min(h, rh), score = bw * bh + (rw * rh) / 1e6;
    if (!best || score > best.score) best = {score, x: r.left + (rw - bw) / 2, y: r.top + (rh - bh) / 2, w: bw, h: bh};
  }
  return best && {x: best.x, y: best.y, w: best.w, h: best.h};
}

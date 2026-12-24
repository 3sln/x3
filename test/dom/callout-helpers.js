// Reading a callout's surface back from the page: the SVG path behind the box, in viewport pixels.
import {expect} from 'chai';

/** The callout surface of `el`: `{svg, side, pts, tip, base: [a, b], box, radius}` (`tip`/`base` null when it has no arrow). */
export function shapeOf(el) {
  const host = el.shadowRoot || el, svg = [...host.children].find(c => c.classList?.contains('x3-arrow'));
  if (!svg) return null;
  const o = svg.getBoundingClientRect(), d = svg.firstChild.getAttribute('d'), win = el.ownerDocument.defaultView;
  // M and L carry a point; A carries rx ry rot large sweep x y
  const pts = [];
  for (const m of d.matchAll(/([MLA])([^MLAZ]*)/g)) {
    const v = m[2].trim().split(/\s+/).map(Number);
    const [x, y] = m[1] === 'A' ? v.slice(5) : v;
    pts.push({x: o.left + x, y: o.top + y, cmd: m[1]});
  }
  const r = el.getBoundingClientRect(), box = {left: r.left, top: r.top, right: r.right, bottom: r.bottom};
  const out = p => Math.max(box.left - p.x, p.x - box.right, box.top - p.y, p.y - box.bottom);
  const i = pts.findIndex(p => out(p) > 0.5);
  const radius = parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0;
  return {svg, d, side: el.getAttribute('data-x3-arrow'), pts, box, radius, tip: i < 0 ? null : pts[i], base: i < 0 ? null : [pts[i - 1], pts[i + 1]]};
}

/** Where the arrow should end: the line from `from` toward `aim` where it meets `rect` grown by `gap`. */
export function expectedTip(from, aim, rect, gap) {
  const dx = aim.x - from.x, dy = aim.y - from.y;
  const enter = (b, d, lo, hi) => (d ? Math.min((lo - gap - b) / d, (hi + gap - b) / d) : -Infinity);
  const k = Math.max(enter(from.x, dx, rect.left, rect.right), enter(from.y, dy, rect.top, rect.bottom));
  return {x: from.x + dx * k, y: from.y + dy * k};
}

/**
 * The arrow of `el` is whole and true: its base sits on the edge facing `rect` (on the box's edge, clear of the corner radius) and its
 * tip within 1 px of `aim` less `gap` (where the line from the base to the aim meets the grown target). Returns the shape.
 */
export function expectAimed(el, rect, aim, gap, label = '') {
  const s = shapeOf(el);
  expect(s?.tip, `${label}: an arrow`).to.be.ok;
  const {base: [a, b], tip, box, radius, side} = s;
  const v = side === 'top' || side === 'bottom', edge = {top: box.bottom, bottom: box.top, left: box.right, right: box.left}[side];
  for (const p of [a, b]) {
    expect(Math.abs((v ? p.y : p.x) - edge), `${label}: the base is on the ${side} edge`).to.be.below(1);
    expect(v ? p.x : p.y, `${label}: the base is clear of the corners`).to.be.within((v ? box.left : box.top) + radius - 0.5, (v ? box.right : box.bottom) - radius + 0.5);
  }
  const facing = {top: rect.top >= box.bottom - 1, bottom: rect.bottom <= box.top + 1, left: rect.left >= box.right - 1, right: rect.right <= box.left + 1}[side];
  expect(facing, `${label}: the arrow is on the side facing the target (${side})`).to.equal(true);
  const want = expectedTip({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, aim, rect, gap);
  expect(Math.hypot(tip.x - want.x, tip.y - want.y), `${label}: the tip lands on the aim less the gap (${tip.x.toFixed(1)},${tip.y.toFixed(1)} vs ${want.x.toFixed(1)},${want.y.toFixed(1)})`).to.be.below(1);
  return s;
}

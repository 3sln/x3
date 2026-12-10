// The callout geometry (core/callout.js): where the box goes and where its arrow's base and tip are. DOM-free; Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tail, solveCallout, LEAN, REACH} from '../../src/core/callout.js';
import {parsePlacement} from '../../src/core/place.js';

const vp = {x: 0, y: 0, w: 400, h: 600};
const rect = (left, top, w = 40, h = 40) => ({left, top, right: left + w, bottom: top + h});
const mid = r => ({x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2});
const size = {w: 160, h: 48};
const arrow = {size: 8, gap: 4, radius: 12};

/** Where the line from the base's middle toward the aim meets the target grown by the gap. */
function expected(t, r, aim, gap) {
  const b = {x: (t.base[0] + t.base[2]) / 2, y: (t.base[1] + t.base[3]) / 2}, dx = aim.x - b.x, dy = aim.y - b.y;
  const e = (p, d, lo, hi) => (d ? Math.min((lo - gap - p) / d, (hi + gap - p) / d) : -Infinity);
  const k = Math.max(e(b.x, dx, r.left, r.right), e(b.y, dy, r.top, r.bottom));
  return {x: b.x + dx * k, y: b.y + dy * k};
}
/** The arrow is true: base on the facing edge and clear of the corners, tip within 1 px of the aim less the gap. */
function check(c, r, aim, label, gap = 4) {
  const t = c.arrow, w = size.w, h = size.h, R = arrow.radius;
  assert.ok(t, `${label}: an arrow`);
  const v = t.side === 'top' || t.side === 'bottom', edge = {top: c.y + h, bottom: c.y, left: c.x + w, right: c.x}[t.side];
  const [x0, y0, x1, y1] = t.base;
  assert.ok(Math.abs((v ? y0 : x0) - edge) < 1e-6 && Math.abs((v ? y1 : x1) - edge) < 1e-6, `${label}: the base is on the edge`);
  const lo = (v ? c.x : c.y) + R, hi = (v ? c.x + w : c.y + h) - R;
  for (const p of v ? [x0, x1] : [y0, y1]) assert.ok(p >= lo - 1e-6 && p <= hi + 1e-6, `${label}: the base is clear of the corner radius (${p} in ${lo}..${hi})`);
  const want = expected(t, r, aim, gap);
  assert.ok(Math.hypot(t.tip.x - want.x, t.tip.y - want.y) < 1, `${label}: the tip lands on the aim less the gap`);
  assert.ok(t.length <= REACH * arrow.size + 1e-6, `${label}: no longer than the reach`);
}
const onScreen = (c, v = vp, m = 8) => c.x >= v.x + m - 1e-6 && c.y >= v.y + m - 1e-6 && c.x + size.w <= v.x + v.w - m + 1e-6 && c.y + size.h <= v.y + v.h - m + 1e-6;

test('every side and alignment: the arrow is straight across from the aim, its tip on the aim less the gap', () => {
  const r = rect(180, 280);
  for (const side of ['top', 'bottom', 'left', 'right']) for (const align of ['start', 'center', 'end']) {
    const c = solveCallout({anchor: r, size, vp, placement: `${side}-${align}`, arrow});
    assert.equal(c.side, side, `${side}-${align}: kept`);
    check(c, r, mid(r), `${side}-${align}`);
    assert.ok(c.arrow.lean < 1e-6, `${side}-${align}: straight`);
    assert.ok(Math.abs(c.arrow.length - arrow.size) < 1e-6, `${side}-${align}: as long as its size`);
  }
});

test('an aim inside the target: the box slides so the arrow is straight across from it', () => {
  const r = rect(40, 280, 300, 40), aim = {x: 320, y: 300};
  const c = solveCallout({anchor: r, size, vp, placement: 'bottom-start', arrow: {...arrow, aim}});
  check(c, r, aim, 'aim');
  assert.ok(c.arrow.lean < 1e-6);
  assert.equal(c.arrow.tip.x, 320);
});

test('near each viewport edge and corner the box stays on screen and the arrow leans to reach the aim', () => {
  for (const [label, r, placement] of [
    ['top-left', rect(0, 0, 22, 22), 'bottom-start'], ['top-right', rect(378, 0, 22, 22), 'bottom-end'],
    ['bottom-left', rect(0, 578, 22, 22), 'top-start'], ['bottom-right', rect(378, 578, 22, 22), 'top-end'],
    ['left', rect(0, 289, 22, 22), 'right'], ['right', rect(378, 289, 22, 22), 'left'],
    ['top', rect(189, 0, 22, 22), 'bottom'], ['bottom', rect(189, 578, 22, 22), 'top'],
  ]) {
    const c = solveCallout({anchor: r, size, vp, placement, arrow});
    assert.ok(onScreen(c), `${label}: on screen`);
    check(c, r, mid(r), label);
  }
  // at a corner the base cannot get across from a 22 px target 8 px in: it leans
  const c = solveCallout({anchor: rect(0, 0, 22, 22), size, vp, placement: 'bottom-start', arrow});
  assert.ok(c.arrow.lean > 5, `leans (${c.arrow.lean.toFixed(1)}°)`);
});

test('inside an emulated safe area (the viewport less the insets) the box keeps inside it and still aims', () => {
  const safe = {x: 12, y: 47, w: 400 - 12 - 20, h: 600 - 47 - 34};
  for (const r of [rect(12, 47, 22, 22), rect(400 - 20 - 22, 600 - 34 - 22, 22, 22)]) {
    const c = solveCallout({anchor: r, size, vp: safe, placement: r.top < 100 ? 'bottom-start' : 'top-end', arrow});
    assert.ok(onScreen(c, safe), 'inside the safe area');
    check(c, r, mid(r), 'safe');
  }
});

test('a lean past the limit turns to the next side whose arrow leans less', () => {
  // a target just under the box's corner reach: below it the arrow would lean past 45°; beside it, it is straight
  const r = rect(0, 100, 12, 12), c = solveCallout({anchor: r, size: {w: 160, h: 80}, vp, placement: 'bottom-start', arrow: {...arrow, gap: 0}});
  const below = solveCallout({anchor: r, size: {w: 160, h: 80}, vp, placement: 'bottom-start', flip: false, arrow: {...arrow, gap: 0}});
  assert.ok(below.arrow === null || below.arrow.lean > LEAN, `below leans ${below.arrow?.lean}`);
  assert.equal(c.side, 'right');
  assert.equal(c.flipped, true);
  assert.ok(c.arrow.lean <= LEAN);
});

test('flips to the opposite side when there is no room, like a popover', () => {
  const r = rect(180, 560), c = solveCallout({anchor: r, size, vp, placement: 'bottom', arrow});
  assert.equal(c.side, 'top');
  check(c, r, mid(r), 'flipped');
});

test('a list of placements is the order to try', () => {
  const r = rect(180, 280);
  assert.equal(solveCallout({anchor: r, size, vp, placement: ['right', 'bottom'], arrow}).side, 'right');
  assert.equal(solveCallout({anchor: rect(360, 280), size, vp, placement: ['right', 'bottom'], arrow}).side, 'bottom', 'no room on the right');
});

test('logical sides follow the direction', () => {
  assert.deepEqual(parsePlacement('block-start', false), {side: 'top', align: 'center'});
  assert.deepEqual(parsePlacement('block-end-start', true), {side: 'bottom', align: 'end'});
  assert.deepEqual(parsePlacement('inline-start', false), {side: 'left', align: 'center'});
  assert.deepEqual(parsePlacement('inline-start', true), {side: 'right', align: 'center'});
  assert.deepEqual(parsePlacement('inline-end-start', true), {side: 'left', align: 'start'});
  const r = rect(180, 280);
  assert.equal(solveCallout({anchor: r, size, vp, placement: 'inline-end', rtl: true, arrow}).side, 'left');
  assert.equal(solveCallout({anchor: r, size, vp, placement: 'inline-end', rtl: false, arrow}).side, 'right');
});

test('tail: none when the box overlaps the target, has no straight edge, or the arrow would be a needle', () => {
  const r = rect(100, 100);
  assert.equal(tail({x: 90, y: 120, w: 160, h: 48}, 'bottom', r, mid(r), arrow), null, 'overlapping');
  assert.equal(tail({x: 100, y: 152, w: 24, h: 48}, 'bottom', r, mid(r), arrow), null, 'no straight span (24 px wide, radius 12)');
  assert.equal(tail({x: 100, y: 144 + 30, w: 160, h: 48}, 'bottom', r, mid(r), arrow), null, `farther than ${REACH} × size`);
  const t = tail({x: 100, y: 144 + 10, w: 160, h: 48}, 'bottom', r, mid(r), arrow);
  assert.ok(t && Math.abs(t.length - 10) < 1e-6, 'a little farther: a longer arrow');
});

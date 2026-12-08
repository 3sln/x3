// Where the nook's handle can sit: pure geometry and rules, no DOM (it runs under Node).
//
// Eight spots exist: the four corners, and the middles of the edges. Which middles are on offer depends on the
// viewport's orientation: the two LONG edges (portrait: left-center and right-center; landscape: top-center
// and bottom-center). The person keeps one spot per orientation.
export const CORNERS = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
export const SPOTS = {
  portrait: [...CORNERS, 'left-center', 'right-center'],
  landscape: [...CORNERS, 'top-center', 'bottom-center'],
};
export const ALL = [...CORNERS, 'top-center', 'right-center', 'bottom-center', 'left-center'];

/** Portrait when the viewport is taller than wide; a square counts as landscape. */
export const orientationOf = (width, height) => (height > width ? 'portrait' : 'landscape');

/** The edge a spot sits against, for a corner its top or bottom edge: where everything opens away from. */
export const edgeOf = spot => (spot.startsWith('top') ? 'top' : spot.startsWith('bottom') ? 'bottom' : spot.startsWith('left') ? 'left' : 'right');
/** `left`, `right` or `center` along the spot's edge (for a left or right middle: its edge). */
export const sideOf = spot => (spot.endsWith('left') || spot.startsWith('left') ? 'left' : spot.endsWith('right') || spot.startsWith('right') ? 'right' : 'center');
export const isCorner = spot => CORNERS.includes(spot);

/** The spot mirrored left to right (a top or bottom middle is its own mirror). */
export const mirror = spot => spot.replace(/left|right/, m => (m === 'left' ? 'right' : 'left'));

/**
 * The corner an edge middle maps to when the person has not placed the nook in this orientation yet: the
 * bottom corner on that side for a left or right middle, the corner on `side` (the default side) for a top or
 * bottom middle. A corner maps to itself.
 */
export function cornerOf(spot, side = 'right') {
  if (isCorner(spot)) return spot;
  return spot === 'left-center' ? 'bottom-left' : spot === 'right-center' ? 'bottom-right' : `${edgeOf(spot)}-${side}`;
}

/**
 * The spot in force for `orientation`: the one the person placed there, else the other orientation's (a corner
 * carries over; an edge middle maps to its nearest corner), else the bottom corner on `side`. `prefs` holds
 * `portrait` and `landscape`: a spot name, or anything else (`'auto'`, undefined) for "not placed".
 */
export function resolveSpot(prefs, orientation, side = 'right') {
  const mine = prefs?.[orientation], theirs = prefs?.[orientation === 'portrait' ? 'landscape' : 'portrait'];
  if (SPOTS[orientation].includes(mine)) return mine;
  return ALL.includes(theirs) ? cornerOf(theirs, side) : `bottom-${side}`;
}

/**
 * `resolveSpot`, with the spots the app blocks left out: `blocked` lists spot names for `orientation`. A spot that is
 * blocked (or not a spot of this orientation) is replaced by the nearest allowed one by geometry, preferring the same
 * edge; with every spot blocked the unblocked rule's answer stands.
 */
export function allowedSpot(prefs, orientation, side = 'right', blocked = [], width = 1, height = 1) {
  const spot = resolveSpot(prefs, orientation, side), ok = SPOTS[orientation].filter(s => !blocked.includes(s));
  if (!ok.length || ok.includes(spot)) return spot;
  // a remembered spot keeps its edge; the default (nothing valid remembered here) keeps the person's side
  const placed = SPOTS[orientation].includes(prefs?.[orientation]), side0 = sideOf(spot);
  const same = ok.filter(s => (placed ? edgeOf(s) === edgeOf(spot) : sideOf(s) === side0));
  const [x, y] = pointOf(spot, width, height);
  return nearest(x, y, width, height, same.length ? same : ok);
}

/** The point a spot anchors to, in a `width` by `height` viewport. */
export function pointOf(spot, width, height) {
  const e = edgeOf(spot), s = sideOf(spot);
  return [s === 'left' ? 0 : s === 'right' ? width : width / 2, e === 'top' ? 0 : e === 'bottom' ? height : height / 2];
}

/** The nearest of `spots` to (x, y). */
export function nearest(x, y, width, height, spots) {
  let best = null, d = Infinity;
  for (const s of spots) {
    const [px, py] = pointOf(s, width, height), e = (x - px) ** 2 + (y - py) ** 2;
    if (e < d) { d = e; best = s; }
  }
  return best;
}

/**
 * The spot an arrow key moves to from `spot`: the nearest other spot lying that way (within 70° of the
 * arrow), else `spot` again. `key` is ArrowLeft, ArrowRight, ArrowUp or ArrowDown.
 */
export function step(spot, key, spots, width, height) {
  const v = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[key];
  if (!v) return spot;
  const [x, y] = pointOf(spot, width, height);
  let best = spot, d = Infinity;
  for (const s of spots) {
    if (s === spot) continue;
    const [px, py] = pointOf(s, width, height), dx = px - x, dy = py - y, len = Math.hypot(dx, dy), along = (dx * v[0] + dy * v[1]) / len;
    if (along > 0.34 && len < d) { d = len; best = s; }
  }
  return best;
}

/** The next spot in the list, wrapping (Tab and Shift+Tab while moving by keyboard). */
export const cycle = (spot, spots, by = 1) => spots[(spots.indexOf(spot) + by + spots.length) % spots.length];

/**
 * The popover placement that opens inward from a spot (`ui.place` syntax). A corner's menu aligns to the
 * handle's side (logical start or end, so a right-to-left page flips it as the rest of the system does).
 */
export function placementOf(spot, rtl = false) {
  const e = edgeOf(spot), s = sideOf(spot), toward = {bottom: 'top', top: 'bottom', left: 'right', right: 'left'}[e];
  if (s === 'center' || e === 'left' || e === 'right') return toward;
  return `${toward}-${(s === 'right') !== rtl ? 'end' : 'start'}`;
}

/** The geometry of the strip along the edge a spot sits against, and `away` from it (the keyboard layer reads `away`). */
export function basisOf(spot) {
  const e = edgeOf(spot), s = sideOf(spot);
  const away = {bottom: {x: 0, y: -1}, top: {x: 0, y: 1}, left: {x: 1, y: 0}, right: {x: -1, y: 0}}[e];
  return {axis: e === 'left' || e === 'right' ? 'y' : 'x', dir: s === 'center' || e === 'left' || e === 'right' ? 0 : s === 'right' ? -1 : 1, away};
}

/**
 * Which way is inward along each screen axis at a spot: 1 (towards larger x or y), -1, or 0 for "either way"
 * (the axis that runs along the edge at an edge middle).
 */
export const inwardOf = spot => ({x: {left: 1, right: -1}[sideOf(spot)] ?? 0, y: {top: 1, bottom: -1}[edgeOf(spot)] ?? 0});

/**
 * The geometry of a touch swipe at a spot. Horizontal is always the quick items ('q': `axis` x), vertical always
 * the groups ('g': `axis` y), the diagonal between them the menu ('d': `away` is the unit vector into the screen).
 * `dir` is the strip's direction along its axis: inward, or (along the edge) the way the swipe `dx`, `dy` went.
 * `away` is where the strip's line and its options lie: inward across the strip (up when the spot has no vertical
 * inward, right when it has no horizontal one).
 */
export function touchBasis(spot, kind, dx = 0, dy = 0) {
  const i = inwardOf(spot), l = Math.hypot(i.x, i.y);
  return kind === 'q' ? {axis: 'x', dir: i.x || Math.sign(dx) || 1, away: {x: 0, y: i.y || -1}}
    : kind === 'g' ? {axis: 'y', dir: i.y || Math.sign(dy) || 1, away: {x: i.x || 1, y: 0}}
    : {axis: 'x', dir: 0, away: {x: i.x / l, y: i.y / l}};
}

/**
 * Where a tap presentation (options, a panel) opens from a handle: the point on the handle's inward side
 * (`gap` px clear of its box) and the direction it grows, 'u', 'd', 'l' or 'r'. `r` is the handle's rect.
 */
export function dockPoint(spot, r, gap = 10) {
  const e = edgeOf(spot), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  return e === 'bottom' ? {at: {x: cx, y: r.top - gap}, dir: 'u'} : e === 'top' ? {at: {x: cx, y: r.bottom + gap}, dir: 'd'}
    : e === 'left' ? {at: {x: r.right + gap, y: cy}, dir: 'r'} : {at: {x: r.left - gap, y: cy}, dir: 'l'};
}

/** What each spot is called (English; the nook translates these). */
export const NAMES = {'bottom-right': 'Bottom right', 'bottom-left': 'Bottom left', 'top-left': 'Top left', 'top-right': 'Top right',
  'left-center': 'Left edge', 'right-center': 'Right edge', 'top-center': 'Top edge', 'bottom-center': 'Bottom edge'};

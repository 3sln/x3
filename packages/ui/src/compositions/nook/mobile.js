// Nook's touch layer (lazy; the frame loads it when the device has any coarse pointer and attaches it with
// `nook.use(attach)`). One gesture on the handle, owned through `ui.gesture.drag`, so nothing under the finger
// reacts and the click that follows is swallowed. The same rule at every spot (position.js `touchBasis`): horizontal
// is quick items, vertical is groups, diagonal is the menu; the spot only says which way is inward.
//
//   tap                         -> the menu (the frame's own click; screen readers get the same)
//   hold until the ring fills,  -> nook options, on release only
//     then let go
//   hold until the ring fills,  -> move the nook: every spot is outlined, the nearest lit, a preview shows the
//     then drag                    destination, release places it (move.js)
//   swipe horizontally          -> the QUICK items strip, running the way the swipe goes (inward; at the top or
//     (within TH.band of it)      bottom middle either way): slot 1 nearest the thumb, the slot under the finger lights
//                                  up, release runs it; back to the origin cancels
//   swipe vertically            -> the GROUPS strip: one chip per command group (label, and icon if it has one),
//     (within TH.band of it)      inward (at a side middle either way). Rest on a chip, then slide inward: the group's
//                                  items open as a strip of their own, level with the chip; release on one runs it
//   swipe diagonally            -> the full menu: ready past 80 px away (or on a flick), opens when you let go (a swipe
//     (between the bands)         that turns clearly along an axis before it is ready becomes that strip)
//   release on an item that     -> its tap presentation (present.js): options replacing the strip, a panel
//     asks (choice, range, params)  above the nook, or the menu asking in its field
//   rest on it (FAST.dwell),    -> its drag presentation (fields `drag`): options inward of the finger (perpendicular to
//     then slide inward           the strip) and away from the thumb, picked by travel from there; release commits,
//     (FAST.lift)                 back cancels. Without a drag control, release opens the tap presentation
//
// With `swipe-zone` on the frame (zone.js, lazy) the same swipes also start within reach of the handle, not only on it; the handle's
// hit area then shrinks to what it shows (`data-zone`) and the zone drives these same callbacks once a swipe is claimed by direction.
//
// Strip selection is pure geometry from the handle's mark, so a blind flick picks the same slot as a slow drag.
// "Slide up" is measured perpendicular to the swipe's own line (fixed when it locks), so a thumb's rising
// arc never counts (review M1). Everything renders into `nook.root`, in a manual popover (top layer).
// With `nook.trace = true`, each step fires `x3ui-nook-trace` on the frame (what the recogniser decided).
//
// Feel details (the card only says what a person does):
//  - Which strip, or the menu, is decided once the finger has moved LOCK[sensitivity] px (16 normal, 26 gentle,
//    10 quick), by angle: within TH.band (30deg) of horizontal is the quick items, of vertical the groups, and the
//    rest the menu.
//  - A slot depends only on distance from the nook (TH.slotW 56 px slots, shrinking to TH.minSlotW 44 to fit), so a
//    blind flick picks the same slot as a slow drag.
//  - The strip sits TH.above (92 px) from the finger, away from the edge and along it, follows the finger so the gap
//    stays, and is clamped inside the screen and its safe areas.
//  - A drag past TH.slop (10 px) that never becomes a swipe does nothing; only a tap opens the menu. A small drift
//    away from the edge that then clearly runs along it before TH.menuCommit (80 px) becomes the strip.
//  - Past the end of the strip, "Let go to cancel" follows the finger and the strip dims: more than half a slot
//    beyond the strip's own end cancels.
//  - Sliding in from a slot: rest FAST.dwell (150 ms) first (a caret lights when armed), then slide FAST.lift (60 px)
//    inward. The options sit inward of the fingertip and to the side, FAST.travel (36 px) apart; what is picked
//    depends only on the travel since they appeared. Back to where they appeared, or far off to the side, cancels.
//    Items without a drag form (several parameters, typed values) say "Let go to choose" and open their tap form.
//  - No quick items for a horizontal swipe, or no groups for a vertical one: the menu opens on release.
//  - Vibration (Android): slot and option changes, a full hold ring and a slide in give a short tick unless
//    nook.haptics is off. Interrupted gestures (turned off, moved, rotated, a dialog) run nothing.
import {sheet} from '../../internal/driver.js';
import {FAST, paramsOf, read} from '../adaptive-fields/schema.js';
import {provideFast} from '../adaptive-fields/fast.js';
import {basisOf, touchBasis, inwardOf, NAMES} from './position.js';

/**
 * Recogniser thresholds in CSS px / ms (concept §4.2). The fast paths' own are `FAST` in @3sln/ui/adaptive-fields. `band` is
 * the cone around the horizontal swipe (quick items) and around the vertical one (groups); the rest, between
 * them, is the diagonal: the menu.
 */
export const TH = {slop: 10, band: 30, originR: 26, slotW: 56, minSlotW: 44, above: 92, hold: 450, menuCommit: 80, flick: 0.45, hyst: 6};
/** Direction-lock distance per swipe sensitivity (the user's pref). */
export const LOCK = {gentle: 26, normal: 16, quick: 10};

/* ---- geometry (DOM-free) ---- */
/**
 * What a locked swipe is at `spot`, and the geometry it runs in: `{kind, strip, basis}`. The same rule at every
 * spot: a horizontal swipe is the quick items (`strip: 'quick'`), a vertical one the groups (`'groups'`), and
 * between them (the diagonal) is the menu. `band` is the cone around each axis, in degrees from it. A swipe must
 * head inward on each axis the spot has an inward for (a corner has both; an edge middle's own edge axis is free:
 * either way along it); anything else is 'void'.
 */
export function swipeAt(spot, dx, dy, band = TH.band) {
  const i = inwardOf(spot), a = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
  const okx = !i.x || dx * i.x > 0, oky = !i.y || dy * i.y > 0;
  if (a < band && okx && dx) return {kind: 'strip', strip: 'quick', basis: touchBasis(spot, 'q', dx, dy)};
  if (a > 90 - band && oky && dy) return {kind: 'strip', strip: 'groups', basis: touchBasis(spot, 'g', dx, dy)};
  return a >= band && a <= 90 - band && okx && oky ? {kind: 'menu', basis: touchBasis(spot, 'd')} : {kind: 'void', basis: touchBasis(spot, 'q', dx, dy)};
}
/** Distance "away" (default: up) from the swipe's own line `u` (a unit vector): ~0 along a rising arc. */
export function perpLift(dx, dy, u, away = {x: 0, y: -1}) {
  let nx = u.y, ny = -u.x;
  if (nx * away.x + ny * away.y < 0) { nx = -nx; ny = -ny; }
  return dx * nx + dy * ny;
}
/**
 * The slot under an inward distance `d`: -1 at the origin or past the strip's end by more than half a slot; `prev` adds
 * hysteresis. `edge` is the distance from the nook to the screen edge it slides towards: a strip that ends near the edge
 * cancels from halfway between its end and the edge, since the finger cannot go half a slot beyond it.
 */
export function slotAt(d, n, prev = -1, w = TH.slotW, edge = 1e4) {
  if (d < TH.originR) return -1;
  const i = Math.floor((d - TH.originR) / w), end = TH.originR + n * w;
  if (i >= n) return d > end + Math.min(w / 2, (edge - end) / 2) ? -1 : n - 1;
  if (prev >= 0 && i !== prev && Math.abs(d - TH.originR - w * Math.max(i, prev)) < TH.hyst) return prev;
  return i;
}

const CSS = `
.handle[data-kb]{display:none}
.handle[data-zone]{pointer-events:none}.handle[data-zone]::before{pointer-events:auto}
.ml{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:calc(var(--x3-inset-top) + var(--x3-app-inset-top,0px)) calc(var(--x3-inset-right) + var(--x3-app-inset-right,0px)) calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom,0px)) calc(var(--x3-inset-left) + var(--x3-app-inset-left,0px));border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-sm)/1.3 var(--x3-font-ui)}
.ml>*{position:fixed;box-sizing:border-box}
.ml .o,.ml .rg{inline-size:52px;block-size:52px;margin:-26px 0 0 -26px;border-radius:50%;display:grid;place-items:center}
.ml .o{border:2px dashed var(--x3-line-strong);color:var(--x3-fg-muted);background:var(--x3-surface-float);--x3-icon-size:1rem}
.ml .o[data-hot]{border-style:solid;border-color:var(--x3-danger);color:var(--x3-danger-text)}
.ml .rg{border:3px solid var(--x3-accent);box-shadow:0 0 0 1px var(--x3-surface-float);opacity:0;transform:scale(.6);transition:opacity var(--x3-duration-2),transform calc(var(--x3-motion-scale,1)*${TH.hold - 120}ms) linear 120ms}
.ml .rg[data-on]{opacity:1;transform:none}.ml .rg[data-held]{border-width:7px}
.ml .s{--x3-strip-radius:28px;--x3-strip-pad:4px;direction:ltr;display:flex;block-size:56px;margin-block-start:-28px;padding:var(--x3-strip-pad);border-radius:var(--x3-strip-radius);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.ml .s[data-v]{flex-direction:column;block-size:auto;inline-size:56px;margin:0 0 0 -28px}
.ml .s[data-rev]{flex-direction:row-reverse}.ml .s[data-v][data-rev]{flex-direction:column-reverse}
.ml .s[data-dim]{opacity:.35}
.ml .s[data-g]{inline-size:max-content;max-inline-size:min(14rem,calc(100vw - 24px));margin:0 0 0 -28px}
.ml .s[data-g][data-flip]{margin:0;transform:translateX(calc(-100% + 28px))}
.ml .s[data-g] .i{inline-size:auto;padding:0 var(--x3-space-3);gap:var(--x3-space-2);grid-auto-flow:column;justify-content:start}
.ml .s[data-g] .i[data-more]{padding-inline:var(--x3-space-3)}.ml .s[data-g][data-cx=r] .i[data-more]{padding-inline-end:calc(var(--x3-space-3) + 10px)}.ml .s[data-g][data-cx=l] .i[data-more]{padding-inline-start:calc(var(--x3-space-3) + 10px)}
.ml .s[data-g] .i[data-more]::after{inset:calc(50% - 3px) auto auto auto;transform:rotate(45deg)}
.ml .s[data-g][data-cx=r] .i[data-more]::after{inset-inline:auto 6px;border-width:1.5px 1.5px 0 0}
.ml .s[data-g][data-cx=l] .i[data-more]::after{inset-inline:6px auto;border-width:0 0 1.5px 1.5px}
.ml .i .t{max-inline-size:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--x3-text-sm)/1.1 var(--x3-font-ui)}
.ml .i{position:relative;flex:none;display:grid;place-items:center;border-radius:calc(var(--x3-strip-radius,28px) - var(--x3-strip-pad,4px));--x3-icon-size:1.5rem;transition:transform var(--x3-duration-1) var(--x3-ease-standard)}
.ml .i[data-off]{opacity:.4}
.ml .i[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.ml .i[data-dot]::before,.ml .i[data-more]::after{content:"";position:absolute;inset-block-end:6px;inline-size:5px;block-size:5px;border-radius:50%;background:currentColor}
.ml .i[data-more]::after{inset-block:4px auto;border-radius:1px;transform:rotate(45deg);background:none;border:solid currentColor;border-width:1.5px 0 0 1.5px}
.ml .i[data-armed]::after{border-color:var(--x3-accent-ink);transform:translateY(-3px) rotate(45deg)}
.ml .c,.ml .p{padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml[data-n=u] :is(.c,.p){transform:translate(-50%,-100%)}.ml[data-n=d] :is(.c,.p){transform:translate(-50%,0)}.ml[data-n=r] :is(.c,.p){transform:translate(0,-50%)}.ml[data-n=l] :is(.c,.p){transform:translate(-100%,-50%)}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.ml .p[data-go]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.sr{position:fixed;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.ml .i,.ml .x3f-o{transition:none}.ml .x3f-o[data-hot]{transform:translate(-50%,-50%)}}
@media (forced-colors:active){
.ml .s,.ml .o,.ml .c,.ml .p,.ml .x3f-o,.ml .x3f-call{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}
.ml .i[data-hot],.ml .p[data-go]{forced-color-adjust:none;background:Highlight;color:HighlightText}
.ml .o[data-hot],.ml .rg{border-color:Highlight}
.ml .rg{box-shadow:none}
.ml .x3f-g{forced-color-adjust:none;background:Canvas;border:2px solid CanvasText;box-shadow:none}
.ml .x3f-g::after{content:"";position:absolute;inset:auto 0 0;block-size:var(--v);background:Highlight}}
`;
const sheets = new WeakMap();
// The package that owns this document (core/popover.js `uiOf`, inlined so this module stays DOM-free to import).
const uiOf = el => el.ownerDocument?.defaultView?.[Symbol.for('@3sln/ui')]?.packages.get(el.ownerDocument) ?? null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export default function attach(nook) {
  const ui = uiOf(nook), win = ui.win, doc = ui.doc, T = (s, p) => nook.t(s, p), fl = nook.settings.fields;
  let layer = null;
  const offs = [];
  // swipe sensitivity and vibration are settings; a touch layer attached on a device without a touch screen adds them
  const S = nook.settings, add = ['sensitivity', 'haptics'].filter(k => S && !S.field(`nook.${k}`)).map(k => nook.settingDefs[k]);
  if (add.length) offs.push(S.define(add));

  const own = sheets.get(doc) ?? (() => { const s = new win.CSSStyleSheet(); s.replaceSync(CSS); sheets.set(doc, s); return s; })();
  const css = [own, sheet(ui, provideFast(fl, ui))]; // the drag controls draw into the same layer
  const el = (tag, cls, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
  const icon = (key, parent) => { const i = el('x3ui-icon', '', parent); i.setAttribute('key', key); return i; };
  const at = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; return e; };
  const adopt = (root = nook.root) => { const a = root.adoptedStyleSheets; if (!css.every(s => a.includes(s))) root.adoptedStyleSheets = [...a.filter(s => !css.includes(s)), ...css]; };
  adopt();
  // What a screen-reader user hears while the finger is down: one polite status, outside the (aria-hidden) drawing
  // layer, written only when the words change, after a short settle so sweeping across slots is not a stream.
  let status = null, saidT = 0;
  const say = (text, ms = 140) => {
    win.clearTimeout(saidT);
    if (!status || status.textContent === text) return;
    saidT = win.setTimeout(() => { status.textContent = text; }, ms);
  };
  const quiet = () => { win.clearTimeout(saidT); if (status) status.textContent = ''; };
  const mountStatus = () => {
    status ??= el('div', 'sr');
    status.setAttribute('role', 'status');
    if (status.parentNode !== nook.root) nook.root.append(status);
  };
  mountStatus();
  // The room a floating piece may use: the visual viewport inside the safe-area insets (the layer's padding), 8 px in.
  const box = L => {
    const cs = win.getComputedStyle(L), vv = win.visualViewport, m = 8, px = k => parseFloat(cs.getPropertyValue(k)) || 0;
    const l = vv?.offsetLeft ?? 0, t = vv?.offsetTop ?? 0, w = vv?.width ?? win.innerWidth, h = vv?.height ?? win.innerHeight;
    return {l: l + Math.max(m, px('padding-left')), t: t + Math.max(m, px('padding-top')), r: l + w - Math.max(m, px('padding-right')), b: t + h - Math.max(m, px('padding-bottom'))};
  };
  // Nudge a positioned piece (left/top in px, any transform) back inside the room.
  const keep = (e, bx = box(layer)) => {
    const r = e.getBoundingClientRect();
    const dx = r.left < bx.l || r.width > bx.r - bx.l ? bx.l - r.left : r.right > bx.r ? bx.r - r.right : 0;
    const dy = r.top < bx.t || r.height > bx.b - bx.t ? bx.t - r.top : r.bottom > bx.b ? bx.b - r.bottom : 0;
    if (dx) e.style.left = `${parseFloat(e.style.left) + dx}px`;
    if (dy) e.style.top = `${parseFloat(e.style.top) + dy}px`;
    return e;
  };
  // which way is "away" for the strip being drawn: 'u', 'd', 'r' or 'l' (captions sit that side of the strip)
  const orient = b => { const n = b.away; layer.dataset.n = n.y < 0 ? 'u' : n.y > 0 ? 'd' : n.x > 0 ? 'r' : 'l'; layer.style.setProperty('--ax', n.x); layer.style.setProperty('--ay', n.y); };
  function show(b = basisOf(nook.position)) {
    const root = nook.root;
    adopt(root);
    if (!layer) { layer = el('div', 'ml'); layer.setAttribute('popover', 'manual'); layer.setAttribute('aria-hidden', 'true'); }
    orient(b);
    if (layer.parentNode !== root) root.append(layer);
    layer.replaceChildren();
    if (!layer.matches(':popover-open')) layer.showPopover();
    return layer;
  }
  const hide = () => { if (layer?.matches(':popover-open')) layer.hidePopover(); layer?.replaceChildren(); };
  const tick = (G, ms) => { if (G.ptype === 'touch' && nook.prefs.haptics && win.navigator.userActivation?.hasBeenActive) try { win.navigator.vibrate?.(ms); } catch { /* no haptics */ } };
  const live = sig => !sig.aborted && !!nook.handle;
  const invoke = (s, v, sig) => (live(sig) ? nook.commands.invoke(s.name, v, {source: 'strip'}) : null);
  const fmt = (s, v) => { try { return s.format ? String(s.format(v)) : String(v); } catch { return String(v); } };
  // the lab's gesture trace: what the recogniser decided, as events on the frame (only while `nook.trace` is set)
  const trace = (g, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3ui-nook-trace', {detail: {x: g.x, y: g.y, x0: g.x0, y0: g.y0, phase: g.phase, mode: g.mode, slot: g.slot, ...d}})); };
  const present = (s, at, dir) => import('./present.js').then(m => m.present(nook, s, {ui, input: 'touch-tap', at, dir}));

  // The on-screen keyboard is up (the visual viewport lost more than a keyboard's worth at page scale 1):
  // the floating handle steps aside until it goes, so it never sits on the field being typed in.
  const vv = win.visualViewport, kb = () => {
    const up = !!vv && Math.abs(vv.scale - 1) < 0.01 && win.innerHeight - vv.height - vv.offsetTop > 150;
    nook.root.querySelector('.handle')?.toggleAttribute('data-kb', up);
  };
  vv?.addEventListener('resize', kb);
  kb();
  offs.push(() => { vv?.removeEventListener('resize', kb); nook.root.querySelector('.handle')?.removeAttribute('data-kb'); });

  return {
    handle(h) {
      let G = null, swallow = -Infinity;
      const now = () => win.performance.now();

      function end(cancelled) {
        const g = G;
        if (!g) return;
        G = null;
        win.clearTimeout(g.holdT); win.clearTimeout(g.armT);
        quiet();
        // the nook moved or the screen changed under the finger (rotation, a split view): what it drew is stale
        const [ox, oy] = origin();
        if (Math.abs(ox - g.hx) > 1 || Math.abs(oy - g.hy) > 1) cancelled = true;
        if (g.phase === 'strip') endStrip(g, cancelled);
        else if (g.phase === 'move') {
          const sig = g.ix.signal;
          g.mvp.then(() => { if (g.mv) (cancelled || !live(sig) ? g.mv.cancel() : g.mv.commit()); });
        } else if (g.phase === 'menu') {
          const go = !cancelled && !g.back && (away(g) >= TH.menuCommit || velocity(g) > TH.flick) && live(g.ix.signal);
          trace(g, {end: go ? 'menu' : 'cancel'});
          if (go) nook.open('menu');
        } else if (g.empty && !cancelled && live(g.ix.signal)) nook.toggle('menu'); // no quick items: the menu (a drag that never locked is not a tap: it cancels)
        hide();
        g.ix.end();
      }
      // the mark's centre is the gesture's origin (the box around it is bigger than what is drawn)
      const origin = () => { const r = (h.firstChild ?? h).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const away = g => (g.x - g.x0) * g.b.away.x + (g.y - g.y0) * g.b.away.y; // how far the finger is from the edge's line, away from it
      const velocity = g => { const a = g.samples[0], b = g.samples.at(-1); return ((b.x - a.x) * g.b.away.x + (b.y - a.y) * g.b.away.y) / Math.max(1, b.t - a.t); }; // away from the edge, px per ms

      /* ---- move ---- */
      // Held, then dragged: the nook's spots are outlined and the nearest one to the finger is lit; release places it there.
      function startMove(g) {
        g.mvp = import('./move.js').then(m => {
          if (g.phase !== 'move') return;
          g.mv = m.begin(nook, {ui, caption: p => T('Let go to move to {position}', {position: T(NAMES[p])}), onTarget: () => tick(g, 5)});
          g.mv.at(g.x, g.y);
          say(g.mv.target && T('Let go to move to {position}', {position: T(NAMES[g.mv.target])}), 0);
        });
      }

      /* ---- strip ---- */
      // the strip's axis: `along(g)` is the coordinate along it, `cross` the other; slots run from the origin the way `g.dir` points
      const X = g => g.b.axis === 'x';
      const center = (g, i) => (X(g) ? g.x0 : g.y0) + g.dir * (TH.originR + g.w * (i + 0.5));
      // where the strip's line sits across its axis: 92 px from the finger (or the origin, whichever is further from the edge), kept in the room;
      // an expanded group's items run level with their chip instead (`chipC`)
      const line = (g, bx) => {
        if (g.pinned != null) return g.pinned;
        if (g.chipC != null) return clamp(g.chipC, (X(g) ? bx.t : bx.l) + 40, (X(g) ? bx.b : bx.r) - 40); // an expanded group's items: level with its chip
        const n = g.b.away, sg = n.x + n.y, c0 = X(g) ? g.y0 : g.x0, c = X(g) ? g.y : g.x, v = (sg < 0 ? Math.min(c0, c) : Math.max(c0, c)) + sg * TH.above;
        const lo = (X(g) ? bx.t : bx.l) + 40, hi = (X(g) ? bx.b : bx.r) - 40;
        if (v >= lo && v <= hi) return v;
        // no room on the clearance side of the finger: the other side of it (the finger never covers the strip), else the nearest that fits
        const w = (sg < 0 ? Math.max(c0, c) : Math.min(c0, c)) - sg * TH.above;
        return w >= lo && w <= hi ? w : clamp(v, lo, hi);
      };
      const lineAt = (g, along, ln = g.sy) => (X(g) ? [along, ln] : [ln, along]);
      // the point on the strip's edge nearest the handle, where a presentation that replaces the strip starts (it grows away from there)
      const stripAt = (g, along) => { const [x, y] = lineAt(g, along, g.sy - (X(g) ? g.b.away.y : g.b.away.x) * 28); return [{x, y}]; };
      const nDir = g => (g.b.away.y < 0 ? 'u' : g.b.away.y > 0 ? 'd' : g.b.away.x > 0 ? 'r' : 'l');
      // an item that asks: a choice, a range, or a command with params (a toggle flips, a 2-option choice too)
      const asks = s => !!s?.enabled && s.kind !== 'toggle' && (s.kind !== 'choice' || s.options.length > 2) && paramsOf(s).length > 0;
      const group = s => s?.kind === 'group';
      // Draw the strip of `list` for the gesture's current origin and basis (the groups strip, the quick strip, or an
      // expanded group's items). Returns false when nothing fits.
      function buildStrip(g, list) {
        const L = layer, bx = box(L);
        // the slots that fit between the origin and the far edge at the least width; the rest are in the menu
        const a0 = X(g) ? g.x0 : g.y0, lo = X(g) ? bx.l : bx.t, hi = X(g) ? bx.r : bx.b;
        const room = (g.dir > 0 ? hi - a0 : a0 - lo) - TH.originR - 8;
        g.slots = list.slice(0, Math.max(0, Math.floor(room / TH.minSlotW)));
        if (!g.slots.length) return false;
        const n = g.slots.length;
        g.slot = -1; g.since = now();
        g.w = clamp(room / n, TH.minSlotW, TH.slotW);
        const size = X(g) ? win.visualViewport?.width ?? win.innerWidth : win.visualViewport?.height ?? win.innerHeight;
        g.edge = g.dir > 0 ? size - a0 : a0; // to the screen edge the strip runs towards
        g.sy = line(g, bx); // the row's centre, settled now: 92 px from the finger where the strip appears, away from the edge, flipped or slid to fit
        g.anchor = {x: g.x, y: g.y}; // the lab draws it
        g.o = at(el('div', 'o', L), g.x0, g.y0);
        icon('close', g.o);
        const first = Math.min(center(g, 0), center(g, n - 1)) - g.w / 2 - 4, gs = g.sk === 'groups';
        g.strip = at(el('div', 's', L), ...lineAt(g, first));
        g.strip.toggleAttribute('data-rev', g.dir < 0);
        g.strip.toggleAttribute('data-v', !X(g));
        g.strip.toggleAttribute('data-g', gs);
        g.strip.toggleAttribute('data-flip', gs && g.b.away.x < 0);
        if (gs) g.strip.dataset.cx = g.b.away.x < 0 ? 'l' : 'r'; // the chevron on a group chip points the way a slide inward goes
        g.strip.style.setProperty('--ax', g.b.away.x);
        g.strip.style.setProperty('--ay', g.b.away.y);
        g.els = g.slots.map(s => {
          const i = el('span', 'i', g.strip);
          i.style[X(g) ? 'inlineSize' : 'blockSize'] = `${g.w}px`; // along the strip; across it the item fills the container's padding box
          if (s.icon) icon(s.icon, i);
          if (!s.icon || group(s)) el('span', 't', i).textContent = s.label; // a group, or an item without an icon, shows its name
          i.toggleAttribute('data-off', !s.enabled);
          i.toggleAttribute('data-dot', s.kind === 'toggle' && !!s.checked);
          i.toggleAttribute('data-more', asks(s) || group(s));
          return i;
        });
        g.cap = el('div', 'c', L);
        orient(g.b);
        return true;
      }
      function startStrip(g) {
        // anchored on the finger where the swipe committed, not on the handle: the spot only says which way is inward. A coalesced
        // jump (a flick reported in one move) anchors where the lock distance was crossed on its line, so slots are still picked by geometry
        const lk = LOCK[nook.prefs.sensitivity] ?? LOCK.normal, dd = Math.hypot(g.x - g.x0, g.y - g.y0), k = dd > 2 * lk ? lk / dd : 1;
        g.x0 += (g.x - g.x0) * k; g.y0 += (g.y - g.y0) * k;
        show(g.b);
        if (!buildStrip(g, g.sk === 'groups' ? nook.groups() : nook.quick())) { g.phase = 'void'; g.empty = true; hide(); return; } // nothing to show: the menu on release (no dead gesture)
        g.phase = 'strip'; g.mode = 'strip';
        tick(g, 6);
        updateStrip(g);
      }
      // Rest on a group, then slide inward: its items open as a strip of their own, level with the chip and running inward from where
      // the finger is (slot 1 nearest it; the same distance rules as any strip).
      function expandGroup(g, grp) {
        const {strip, o, cap, ctl} = g, keepKeys = ['b', 'dir', 'x0', 'y0', 'slots', 'slot', 'w', 'edge', 'sy', 'strip', 'els', 'cap', 'o', 'sk', 'u', 'pinned', 'armed'];
        const base = Object.fromEntries(keepKeys.map(k => [k, g[k]])), a = g.b.away.x, vh = win.visualViewport?.height ?? win.innerHeight;
        Object.assign(g, {base, b: {axis: 'x', dir: a, away: {x: 0, y: g.y < vh / 2 ? 1 : -1}}, dir: a, x0: g.x, y0: g.y, sk: 'items', u: {x: a, y: 0}, pinned: null, armed: false, chipC: base.y0 + base.dir * (TH.originR + base.w * (base.slot + 0.5))});
        if (!buildStrip(g, grp.items)) { Object.assign(g, base, {base: null, chipC: null}); return updateStrip(g); }
        strip.toggleAttribute('data-dim', true);
        cap.hidden = true;
        ctl?.remove();
        tick(g, 12);
        trace(g, {expand: 'group'});
        updateStrip(g);
      }
      // slid back out of the items: the groups strip again
      function collapse(g) {
        g.strip.remove(); g.o.remove(); g.cap.remove(); g.ctl?.remove(); g.ctl = null;
        Object.assign(g, g.base, {base: null, chipC: null, mode: 'strip'});
        g.strip.removeAttribute('data-dim');
        g.cap.hidden = false;
        orient(g.b);
        tick(g, 6);
        updateStrip(g);
      }
      // A caption beyond the strip, away from the edge (on its near side when that end of the room is reached), kept inside the room.
      function caption(g, text, sub, x, y) {
        const c = g.cap;
        c.hidden = !text;
        c.replaceChildren(text ?? '');
        if (sub) el('small', '', c).textContent = sub;
        const bx = box(layer), n = g.b.away;
        at(c, x, y);
        const r = c.getBoundingClientRect();
        if (g.strip && (n.y < 0 ? r.top < bx.t : n.y > 0 ? r.bottom > bx.b : n.x > 0 ? r.right > bx.r : r.left < bx.l)) {
          // the strip's line is x or y; the caption's other coordinate stays where it was
          if (n.y) at(c, x, g.sy - n.y * (34 + r.height)); else at(c, g.sy - n.x * (34 + r.width), y);
        }
        keep(c, bx);
      }
      function stripCaption(g) {
        const s = g.slots[g.slot];
        let sub = '';
        if (!s) { /* cancel */ } else if (!s.enabled) sub = s.unavailable;
        else if (s.kind === 'toggle') sub = T(s.checked ? 'On' : 'Off');
        else if (group(s)) sub = T(g.armed ? 'Slide inward' : 'Rest, then slide inward');
        else if (asks(s)) {
          const cur = s.params ? '' : s.kind === 'choice' ? s.options.find(o => String(o.value) === String(s.value))?.label : fmt(s, s.value);
          const up = g.b.away.y < 0; // the options open away from the edge: up from the bottom edge, else inward
          sub = `${cur ? `${cur} · ` : ''}${T(g.armed ? (up ? 'Slide up' : 'Slide inward') : up ? 'Rest, then slide up' : 'Rest, then slide inward')}`;
        }
        // past the origin (and past the far end) the cancel cue is above the finger, not left at the nook
        const n = g.b.away;
        const r = g.strip.getBoundingClientRect(), beyond = X(g) ? (n.y < 0 ? r.top - 6 : r.bottom + 6) : (n.x > 0 ? r.right + 6 : r.left - 6); // 6 px past the strip's far side
        const named = s && (group(s) || !s.icon); // its chip already shows its name: no callout repeating it (the live region still says it)
        // just after a group's items opened the finger is still on the group: its name, not a cancel, until the finger moves on
        const from = !s && g.base && !g.far ? g.base.slots[g.base.slot] : null;
        caption(g, named ? '' : s ? s.label : from ? from.label : T('Let go to cancel'), from ? '' : sub, ...lineAt(g, s ? center(g, g.slot) : g.far ? (X(g) ? g.x : g.y) : (X(g) ? g.x0 : g.y0), beyond));
        // what a screen reader hears: what letting go does with the slot (and why it is unavailable), or that letting go cancels
        if (s) say(s.enabled ? [group(s) ? T('Let go to open {name}', {name: s.label}) : T('Let go to run {name}', {name: s.label}), sub].filter(Boolean).join(', ') : `${s.label}, ${T('Unavailable')}: ${s.unavailable}`);
        else if (from) say(`${T('Let go to open {name}', {name: from.label})}, ${T('Slide inward')}`);
        else if (g.sawSlot) say(T('Let go to cancel'));
        if (s) g.sawSlot = true;
      }
      function updateStrip(g) {
        const dx = g.x - g.x0, dy = g.y - g.y0, lift = perpLift(dx, dy, g.u, g.b.away), t = now(), along = (X(g) ? dx : dy) * g.dir;
        // the strip's line was settled where the finger was when it appeared (buildStrip): it never moves while the finger does
        if (g.mode === 'strip' && g.base && along < -TH.originR) return collapse(g); // slid back out of an expanded group
        if (g.mode === 'strip') {
          const i = slotAt(along, g.slots.length, g.slot, g.w, g.edge);
          if (i !== g.slot) { g.slot = i; g.since = t; if (i >= 0) tick(g, 5); }
          g.far = i < 0 && along > TH.originR; // slid on past the last slot
          g.strip.toggleAttribute('data-dim', g.far);
          const s = g.slots[g.slot], dwell = t - g.since, expandable = asks(s) || group(s);
          g.armed = expandable && dwell >= FAST.dwell; // the drag options open inward, perpendicular to the strip, beside or above the finger
          g.els.forEach((e, k) => { e.toggleAttribute('data-hot', k === g.slot); e.toggleAttribute('data-armed', k === g.slot && g.armed); });
          g.o.toggleAttribute('data-hot', g.slot < 0 && !(g.base && !g.far));
          g.o.style.display = g.base && !g.far ? 'none' : ''; // resting on a group's chip, letting go opens it: the cancel mark is only where letting go cancels
          stripCaption(g);
          win.clearTimeout(g.armT);
          if (g.armed && lift > FAST.lift) return group(s) ? expandGroup(g, s) : expand(g, s);
          if (expandable && !g.armed) g.armT = win.setTimeout(() => { if (G === g && g.mode === 'strip') updateStrip(g); }, FAST.dwell - dwell + 5);
        } else if (lift < FAST.lift / 2) { // slid back down: the strip again
          g.mode = 'strip'; g.since = t; g.armed = false; g.ctl?.remove(); g.ctl = null; g.strip.removeAttribute('data-dim'); tick(g, 6); updateStrip(g);
        } else if (g.ctl) {
          g.ctl.move(g.x, g.y);
          fitCtl(g);
        } else {
          caption(g, g.item.label, T('Let go to choose'), g.x, g.y - FAST.callout);
          say(`${g.item.label}, ${T('Let go to choose')}`);
        }
      }
      // The drag presentation's pieces (options, magnified value, range track) stay inside the room. A value that
      // can't sit above the finger any more goes beside it, away from the thumb, so it is still readable at release.
      function fitCtl(g) {
        const bx = box(layer), f = {x: g.x + g.ox, y: g.y + g.oy}, u = g.b.away, ra = {x: -u.y, y: u.x}; // `ra`: across the options' way in
        for (const e of g.ctl.children) {
          keep(e, bx);
          if (!e.classList.contains('x3f-call')) continue;
          const r = e.getBoundingClientRect();
          if (r.bottom > f.y - 12 && r.top < f.y + 12 && r.left < f.x + 12 && r.right > f.x - 12) {
            // level with the finger, across from it, on the side the options hold (they were moved down level with the finger when `shifted`)
            const off = (Math.abs(ra.x) * r.width + Math.abs(ra.y) * r.height) / 2 + 40, sd = g.ctl.shifted ? -g.side : g.side;
            at(e, parseFloat(e.style.left) + f.x + sd * ra.x * off - (r.left + r.width / 2), parseFloat(e.style.top) + f.y + sd * ra.y * off - (r.top + r.height / 2));
            keep(e, bx);
          }
        }
        // the spoken value: the targeted option, or the range's value (nothing while it would cancel)
        const c = g.ctl, s = g.item, p = paramsOf(s)[0];
        if (c.target != null) say(c.target < 0 ? T('Let go to cancel') : `${read(p.label)}: ${read(p.options?.[c.target]?.label) ?? p.options?.[c.target]?.value}`, 250);
        else if (c.value !== undefined) say(c.value === null ? T('Let go to cancel') : `${read(p.label)}: ${fl.format(p, c.value)}`, 250);
      }
      // Rest, then slide up: the item's drag presentation starts here, where the finger is now.
      function expand(g, s) {
        const fs = paramsOf(s), f = fs[0], cur = s.params ? read(f.default) : s.value;
        const p = fs.length === 1 ? fl.presentation(f, {surface: 'nook', input: 'touch-drag'}) : 'panel';
        g.mode = 'drag'; g.item = s; g.commit = undefined; 
        // away from the thumb: across the way in, towards the middle of the screen (up, on a strip beside an edge middle)
        const u = g.b.away, cr = -u.y * (win.innerWidth / 2 - g.x0) + u.x * (win.innerHeight / 2 - g.y0) || -u.x;
        g.side = cr > 0 ? 1 : -1;
        tick(g, 12);
        g.strip.toggleAttribute('data-dim', true);
        g.ctl = p === 'drag' && fl.control(f, {presentation: 'drag', surface: 'nook', input: 'touch-drag', cell: cur, signal: g.ix.signal,
          origin: {x: g.x, y: g.y}, inward: g.b.away, side: g.side, tick: () => tick(g, 5), set: v => { g.commit = s.params ? {[f.id]: v} : v; }});
        if (g.ctl) { layer.append(g.ctl); g.cap.hidden = true; fitCtl(g); }
        trace(g, {expand: p});
        updateStrip(g);
      }
      async function endStrip(g, cancelled) {
        const sig = g.ix.signal, s = g.slots[g.slot] ?? (g.base && !g.far ? g.base.slots[g.base.slot] : null); // on the origin of a group's items: the group
        if (cancelled || !live(sig)) return trace(g, {end: 'cancel'});
        if (g.mode === 'drag') {
          if (!g.ctl) { trace(g, {end: 'open'}); return present(g.item, ...stripAt(g, g.x), nDir(g)); } // no drag control: its tap presentation
          g.ctl.end(true);
          const s0 = g.item, v = g.commit, v0 = s0.value;
          trace(g, {end: v === undefined ? 'cancel' : 'commit', value: v});
          if (v === undefined) return;
          const r = await invoke(s0, v, sig);
          if (r?.ok && s0.kind === 'range') nook.say(`${s0.label}: ${fmt(s0, v)}`, {undo: () => nook.commands.invoke(s0.name, v0, {source: 'strip'})});
        } else if (group(s)) {
          trace(g, {end: 'menu'}); // let go on a group: the menu
          nook.open('menu');
        } else if (s) {
          trace(g, {end: asks(s) ? 'open' : 'run'});
          const r = g.sk === 'items' ? await nook.runState(s, {source: 'strip', signal: sig}) : await nook.runQuick(g.slot, {source: 'strip', signal: sig});
          if (r?.expand) present(r.expand, ...stripAt(g, center(g, g.slot)), nDir(g));
        } else trace(g, {end: 'cancel'});
      }

      /* ---- the gesture ---- */
      const cb = {
        onDown(e) {
          if (nook.handle !== h) return;
          // a swipe from the zone (zone.js) starts where the finger went down, not at the handle's mark; it has no ring and no hold
          const [hx, hy] = origin(), zn = !!e.zone, x0 = zn ? e.clientX : hx, y0 = zn ? e.clientY : hy, ix = nook.interaction(), b = basisOf(nook.position);
          G = {ix, ptype: e.pointerType, x0, y0, hx, hy, x: x0, y: y0, ox: zn ? 0 : e.clientX - x0, oy: zn ? 0 : e.clientY - y0, phase: 'pressed',
            b, dir: b.dir, samples: [{x: x0, y: y0, t: now()}]}; // `b` is refined when the swipe locks (a corner has three)
          const g = G;
          g.t0 = now();
          for (const p of nook.root.querySelectorAll('.nf:popover-open')) p.hidePopover(); // a new gesture replaces the options or panel the last one left
          ui.tooltips?.hide(); // a touch on the nook never names it: the options hold is the long-press here (and no tooltip beside the gesture)
          quiet();
          ix.signal.addEventListener('abort', () => { if (G === g) abort(); });
          if (!zn) {
            const ring = at(el('div', 'rg', show()), x0, y0);
            win.requestAnimationFrame(() => ring.toggleAttribute('data-on', G === g && g.phase === 'pressed'));
            g.holdT = win.setTimeout(() => { if (G === g && g.phase === 'pressed') { g.held = true; ring.toggleAttribute('data-held', true); tick(g, 12); say(T('Let go for nook options, or drag to move the nook'), 0); } }, TH.hold);
          }
          trace(g, {});
        },
        onMove(e) {
          const g = G;
          if (!g) return;
          g.x = e.clientX - g.ox; g.y = e.clientY - g.oy;
          if (g.phase === 'pressed' && !g.moved) {
            g.moved = true;
            win.clearTimeout(g.holdT);
            hide();
            if (g.held && nook.movable) { g.phase = 'move'; startMove(g); } // held, then dragged: move the nook
            else g.held = false; // past the slop before the ring filled: never a hold
          }
          if (g.phase === 'move') return g.mv?.at(g.x, g.y);
          g.samples.push({x: g.x, y: g.y, t: now()}); if (g.samples.length > 6) g.samples.shift();
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy);
          if (g.phase === 'pressed' && d >= (LOCK[nook.prefs.sensitivity] ?? LOCK.normal)) {
            g.u = {x: dx / d, y: dy / d};
            const r = swipeAt(nook.position, dx, dy);
            g.b = r.basis; g.dir = r.basis.dir; g.sk = r.strip; g.phase = r.kind;
            if (g.phase === 'strip') startStrip(g);
            else if (g.phase === 'menu') g.pill = el('div', 'p', show(g.b));
          } else if (g.phase === 'menu' && away(g) < TH.menuCommit && swipeAt(nook.position, dx, dy).kind === 'strip') {
            // an early drift up locked it as the menu; the swipe has turned clearly sideways before the menu was ready
            g.u = {x: dx / d, y: dy / d};
            const r = swipeAt(nook.position, dx, dy);
            g.b = r.basis; g.dir = r.basis.dir; g.sk = r.strip;
            g.pill.remove(); g.pill = null; g.phase = 'strip';
            startStrip(g);
          }
          if (g.phase === 'strip') updateStrip(g);
          else if (g.phase === 'menu') {
            g.back = d < TH.originR;
            const go = !g.back && away(g) >= TH.menuCommit;
            g.pill.textContent = g.back ? T('Let go to cancel') : go ? T('Let go to open the menu') : T('Let go for the menu');
            g.pill.toggleAttribute('data-go', go);
            const n = g.b.away, py = g.y + n.y * 60;
            keep(at(g.pill, g.x + n.x * 60, n.y < 0 ? Math.max(48, py) : py));
            say(g.pill.textContent);
          }
          trace(g, {strip: g.sk, lift: g.u ? perpLift(dx, dy, g.u, g.b.away) : 0, armed: !!g.armed, target: g.ctl?.target, value: g.ctl?.value, anchor: g.anchor, sy: g.sy,
            dist: Math.round(d), angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI), ms: Math.round(now() - g.t0)});
        },
        onEnd() { end(false); }, // core's claim swallows this release's click
        onCancel() { end(true); },
        onTap() {
          const g = G;
          end(true); // not a swipe: the frame's click opens the menu, unless this was a hold
          if (g?.held && live(g.ix.signal)) { swallow = now(); nook.open('options'); }
        },
      };
      const drag = ui.gesture.drag(h, {threshold: TH.slop, ...cb});
      const abort = () => { drag.abort(); zn?.abort(); }; // a swipe from the zone is ended the same way
      // The swipe zone (`swipe-zone` on the frame; lazy): a swipe that starts near the handle, not on it, runs the same recogniser.
      // The handle's hit area then shrinks to what it shows (`data-zone`), so a tap beside it reaches the app.
      let zn = null, zp = null, off = false;
      const zoneSync = () => {
        const on = nook.hasAttribute('swipe-zone') && !off;
        h.toggleAttribute('data-zone', on);
        if (!on) { zn?.dispose(); zn = null; } else if (!zn && !zp) {
          zp = import('./zone.js').then(m => {
            zp = null;
            if (!off && nook.hasAttribute('swipe-zone') && !zn) zn = m.zone(nook, {win, h, origin, busy: () => !!G, cb, classify: (dx, dy) => swipeAt(nook.position, dx, dy).kind !== 'void'});
          });
        }
      };
      nook.addEventListener('x3ui-nook-change', zoneSync);
      zoneSync();
      // The click after a hold is ours; so is the touch long-press contextmenu (options open on release, not on the timer).
      const click = e => { if (now() - swallow < 600) { swallow = -Infinity; e.preventDefault(); } };
      const menu = e => { if (G && G.ptype !== 'mouse') { e.preventDefault(); e.stopImmediatePropagation(); } };
      h.addEventListener('click', click, true);
      h.addEventListener('contextmenu', menu, true);
      h.dataset.gestures = ''; // this layer takes every pointer here (the keyboard layer's mouse drag stands aside)
      // a resize or rotation mid-swipe: the nook has moved, so letting go runs nothing
      const resized = () => { if (G) abort(); };
      win.addEventListener('resize', resized);
      return () => {
        off = true;
        nook.removeEventListener('x3ui-nook-change', zoneSync);
        zn?.dispose(); zn = null;
        h.removeAttribute('data-zone');
        drag();
        win.removeEventListener('resize', resized);
        h.removeEventListener('click', click, true);
        h.removeEventListener('contextmenu', menu, true);
        delete h.dataset.gestures;
        if (G) end(true);
      };
    },
    dispose() {
      offs.splice(0).forEach(f => f());
      win.clearTimeout(saidT);
      status?.remove();
      hide();
      layer?.remove();
      try { nook.root.adoptedStyleSheets = nook.root.adoptedStyleSheets.filter(s => !css.includes(s)); } catch { /* gone */ }
    },
  };
}

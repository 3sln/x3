// Nook's touch layer (lazy; the frame loads it when the device has any coarse pointer and attaches it with
// `nook.use(attach)`). One gesture on the handle, owned through `ui.gesture.drag`, so nothing under the finger
// reacts and the click that follows is swallowed. The directions are relative to the handle's edge (position.js
// `basisOf`): ALONG the edge is the strip's axis and AWAY from it is the menu. At the bottom edge that is sideways and
// up; at a left or right middle it is up or down the edge and across it.
//
//   tap                         -> the menu (the frame's own click; screen readers get the same)
//   hold until the ring fills,  -> nook options, on release only
//     then let go
//   hold until the ring fills,  -> move the nook: every spot is outlined, the nearest lit, a preview shows the
//     then drag                    destination, release places it (move.js)
//   swipe along the edge        -> the quick strip beside the finger: slot 1 nearest the thumb, the slot under
//     (< 35° from the edge)        the finger lights up, release runs it; back to the origin cancels. At a
//                                  corner it runs inward; at an edge middle it runs the way the swipe goes
//   swipe away from the edge,   -> the full menu: ready past 80 px away (or on a flick), opens when you let go
//     or diagonally                (a swipe that turns clearly along the edge before it is ready becomes the strip)
//   release on an item that     -> its tap presentation (present.js): options replacing the strip, a panel
//     asks (choice, range, params)  above the nook, or the menu asking in its field
//   rest on it (FAST.dwell),    -> its drag presentation (fields `drag`): options above the finger and away from
//     then slide up (FAST.lift)    the thumb, picked by travel from there; release commits, back down cancels.
//                                  Only where the strip runs along the bottom edge (the options are drawn above
//                                  the finger); elsewhere, and without a drag control, release opens the tap presentation
//
// Strip selection is pure geometry from the handle's mark, so a blind flick picks the same slot as a slow drag.
// "Slide up" is measured perpendicular to the swipe's own line (fixed when it locks), so a thumb's rising
// arc never counts (review M1). Everything renders into `nook.root`, in a manual popover (top layer).
// With `nook.trace = true`, each step fires `x3ui-nook-trace` on the frame (what the recogniser decided).
import {sheet} from '../../internal/driver.js';
import {FAST, paramsOf, read} from '../fields/schema.js';
import {provideFast} from '../fields/fast.js';
import {basisOf, NAMES} from './position.js';

/** Recogniser thresholds in CSS px / ms (concept §4.2). The fast paths' own are `FAST` in @3sln/ui/fields. */
export const TH = {slop: 10, angle: 35, originR: 26, slotW: 56, minSlotW: 44, above: 92, hold: 450, menuCommit: 80, flick: 0.45, hyst: 6};
/** Direction-lock distance per swipe sensitivity (the user's pref). */
export const LOCK = {gentle: 26, normal: 16, quick: 10};

/* ---- geometry (DOM-free) ---- */
/**
 * What a locked swipe is at a spot whose geometry is `basis` (position.js): 'strip' (along the edge, the way the
 * strip runs: either way at an edge middle), 'menu' (away from the edge, or diagonally) or 'void' (back into the
 * edge, or against the strip's direction).
 */
export function classify(dx, dy, basis, angle = TH.angle) {
  const s = basis.axis === 'x' ? dx : dy, t = dx * basis.away.x + dy * basis.away.y;
  const a = Math.atan2(Math.abs(t), Math.abs(s)) * 180 / Math.PI;
  return a < angle && (basis.dir ? s * basis.dir > 0 : s !== 0) ? 'strip' : t > 0 ? 'menu' : 'void';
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
.ml{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:calc(var(--x3-inset-top) + var(--x3-app-inset-top,0px)) calc(var(--x3-inset-right) + var(--x3-app-inset-right,0px)) calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom,0px)) calc(var(--x3-inset-left) + var(--x3-app-inset-left,0px));border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-sm)/1.3 var(--x3-font-ui)}
.ml>*{position:fixed;box-sizing:border-box}
.ml .o,.ml .rg{inline-size:52px;block-size:52px;margin:-26px 0 0 -26px;border-radius:50%;display:grid;place-items:center}
.ml .o{border:2px dashed var(--x3-line-strong);color:var(--x3-fg-muted);background:var(--x3-surface-float);--x3-icon-size:1rem}
.ml .o[data-hot]{border-style:solid;border-color:var(--x3-danger);color:var(--x3-danger-text)}
.ml .rg{border:3px solid var(--x3-accent);box-shadow:0 0 0 1px var(--x3-surface-float);opacity:0;transform:scale(.6);transition:opacity var(--x3-duration-2),transform calc(var(--x3-motion-scale,1)*${TH.hold - 120}ms) linear 120ms}
.ml .rg[data-on]{opacity:1;transform:none}.ml .rg[data-held]{border-width:7px}
.ml .s{direction:ltr;display:flex;block-size:56px;margin-block-start:-28px;padding:0 4px;border-radius:var(--x3-radius-full);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.ml .s[data-v]{flex-direction:column;block-size:auto;inline-size:56px;margin:0 0 0 -28px;padding:4px 0}
.ml .s[data-rev]{flex-direction:row-reverse}.ml .s[data-v][data-rev]{flex-direction:column-reverse}
.ml .s[data-dim]{opacity:.35}
.ml .i{position:relative;flex:none;display:grid;place-items:center;border-radius:var(--x3-radius-full);--x3-icon-size:1.5rem;transition:transform var(--x3-duration-1) var(--x3-ease-standard)}
.ml .i[data-off]{opacity:.4}
.ml .i[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink);transform:translate(calc(var(--ax,0) * 8px),calc(var(--ay,-1) * 8px)) scale(1.12)}
.ml .i[data-dot]::before,.ml .i[data-more]::after{content:"";position:absolute;inset-block-end:6px;inline-size:5px;block-size:5px;border-radius:50%;background:currentColor}
.ml .i[data-more]::after{inset-block:4px auto;border-radius:1px;transform:rotate(45deg);background:none;border:solid currentColor;border-width:1.5px 0 0 1.5px}
.ml .i[data-armed]::after{border-color:var(--x3-accent-ink);transform:translateY(-3px) rotate(45deg)}
.ml .c,.ml .p{padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml[data-n=u] :is(.c,.p){transform:translate(-50%,-100%)}.ml[data-n=d] :is(.c,.p){transform:translate(-50%,0)}.ml[data-n=r] :is(.c,.p){transform:translate(0,-50%)}.ml[data-n=l] :is(.c,.p){transform:translate(-100%,-50%)}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.ml .p[data-go]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.sr{position:fixed;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.ml .i,.ml .x3f-o{transition:none}.ml .i[data-hot]{transform:none}.ml .x3f-o[data-hot]{transform:translate(-50%,-50%)}}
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
  const ui = uiOf(nook), win = ui.win, doc = ui.doc, T = s => nook.t(s), fl = nook.settings.fields;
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
  function show() {
    const root = nook.root;
    adopt(root);
    if (!layer) { layer = el('div', 'ml'); layer.setAttribute('popover', 'manual'); layer.setAttribute('aria-hidden', 'true'); }
    const n = basisOf(nook.position).away; // which way is away from the edge: 'u', 'd', 'r' or 'l' (captions sit that side of the strip)
    layer.dataset.n = n.y < 0 ? 'u' : n.y > 0 ? 'd' : n.x > 0 ? 'r' : 'l';
    layer.style.setProperty('--ax', n.x);
    layer.style.setProperty('--ay', n.y);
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
      let G = null, swallow = 0;
      const now = () => win.performance.now();

      function end(cancelled) {
        const g = G;
        if (!g) return;
        G = null;
        win.clearTimeout(g.holdT); win.clearTimeout(g.armT);
        quiet();
        // the nook moved or the screen changed under the finger (rotation, a split view): what it drew is stale
        const [ox, oy] = origin();
        if (Math.abs(ox - g.x0) > 1 || Math.abs(oy - g.y0) > 1) cancelled = true;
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
      const velocity = g => { const a = g.samples[0], b = g.samples.at(-1); return (b.a - a.a) / Math.max(1, b.t - a.t); }; // away from the edge, px per ms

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
      // where the strip's line sits across its axis: 92 px from the finger (or the origin, whichever is further from the edge), kept in the room
      const line = (g, bx) => {
        const n = g.b.away, sg = n.x + n.y, c0 = X(g) ? g.y0 : g.x0, c = X(g) ? g.y : g.x, v = (sg < 0 ? Math.min(c0, c) : Math.max(c0, c)) + sg * TH.above;
        const lo = (X(g) ? bx.t : bx.l) + 40, hi = (X(g) ? bx.b : bx.r) - 40;
        return sg < 0 ? Math.max(lo, v) : Math.min(hi, v);
      };
      const lineAt = (g, along, ln = g.sy) => (X(g) ? [along, ln] : [ln, along]);
      // the point on the strip's edge nearest the handle, where a presentation that replaces the strip starts (it grows away from there)
      const stripAt = (g, along) => { const [x, y] = lineAt(g, along, g.sy - (X(g) ? g.b.away.y : g.b.away.x) * 28); return [{x, y}]; };
      const nDir = g => (g.b.away.y < 0 ? 'u' : g.b.away.y > 0 ? 'd' : g.b.away.x > 0 ? 'r' : 'l');
      // an item that asks: a choice, a range, or a command with params (a toggle flips, a 2-option choice too)
      const asks = s => !!s?.enabled && s.kind !== 'toggle' && (s.kind !== 'choice' || s.options.length > 2) && paramsOf(s).length > 0;
      function startStrip(g) {
        const L = show(), bx = box(L);
        // the slots that fit between the nook and the far edge at the least width; the rest are in the menu
        const a0 = X(g) ? g.x0 : g.y0, lo = X(g) ? bx.l : bx.t, hi = X(g) ? bx.r : bx.b;
        const room = (g.dir > 0 ? hi - a0 : a0 - lo) - TH.originR - 8;
        g.slots = nook.quick().slice(0, Math.max(0, Math.floor(room / TH.minSlotW)));
        if (!g.slots.length) { g.phase = 'void'; g.empty = true; hide(); return; } // no quick items: the menu on release (no dead gesture)
        const n = g.slots.length;
        g.phase = 'strip'; g.mode = 'strip'; g.slot = -1; g.since = now();
        g.w = clamp(room / n, TH.minSlotW, TH.slotW);
        const size = X(g) ? win.visualViewport?.width ?? win.innerWidth : win.visualViewport?.height ?? win.innerHeight;
        g.edge = g.dir > 0 ? size - a0 : a0; // to the screen edge the strip runs towards
        g.sy = line(g, bx); // the icon row's centre: beside the fingertip and the thumb pad, away from the edge
        at(el('div', 'o', L), g.x0, g.y0);
        icon('close', L.lastChild);
        const first = Math.min(center(g, 0), center(g, n - 1)) - g.w / 2 - 4;
        g.strip = at(el('div', 's', L), ...lineAt(g, first));
        g.strip.toggleAttribute('data-rev', g.dir < 0);
        g.strip.toggleAttribute('data-v', !X(g));
        g.els = g.slots.map(s => {
          const i = el('span', 'i', g.strip);
          i.style.inlineSize = i.style.blockSize = `${g.w}px`;
          icon(s.icon, i);
          i.toggleAttribute('data-off', !s.enabled);
          i.toggleAttribute('data-dot', s.kind === 'toggle' && !!s.checked);
          i.toggleAttribute('data-more', asks(s));
          return i;
        });
        g.cap = el('div', 'c', L);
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
        else if (asks(s)) {
          const cur = s.params ? '' : s.kind === 'choice' ? s.options.find(o => String(o.value) === String(s.value))?.label : fmt(s, s.value);
          sub = `${cur ? `${cur} · ` : ''}${T(g.armed ? 'Slide up' : 'Rest, then slide up')}`;
        }
        // past the origin (and past the far end) the cancel cue is above the finger, not left at the nook
        const n = g.b.away;
        caption(g, s ? s.label : T('Let go to cancel'), sub, ...lineAt(g, s ? center(g, g.slot) : g.far ? (X(g) ? g.x : g.y) : (X(g) ? g.x0 : g.y0), g.sy + (X(g) ? n.y : n.x) * 34));
        // what a screen reader hears: the slot (and why it is unavailable), or that letting go cancels
        if (s) say(s.enabled ? [s.label, sub].filter(Boolean).join(', ') : `${s.label}, ${T('Unavailable')}: ${s.unavailable}`);
        else if (g.sawSlot) say(T('Let go to cancel'));
        if (s) g.sawSlot = true;
      }
      function updateStrip(g) {
        const dx = g.x - g.x0, dy = g.y - g.y0, lift = perpLift(dx, dy, g.u, g.b.away), t = now(), along = (X(g) ? dx : dy) * g.dir;
        // the strip rides ahead of the live finger as it moves away from the edge (the slots are still picked from the nook's mark)
        g.sy = line(g, box(layer));
        if (g.strip) g.strip.style[X(g) ? 'top' : 'left'] = `${g.sy}px`;
        if (g.mode === 'strip') {
          const i = slotAt(along, g.slots.length, g.slot, g.w, g.edge);
          if (i !== g.slot) { g.slot = i; g.since = t; if (i >= 0) tick(g, 5); }
          g.far = i < 0 && along > TH.originR; // slid on past the last slot
          g.strip.toggleAttribute('data-dim', g.far);
          const s = g.slots[g.slot], dwell = t - g.since, expandable = asks(s);
          g.armed = expandable && g.drag && dwell >= FAST.dwell; // the drag options are drawn above the finger: only a strip along the bottom edge has them
          g.els.forEach((e, k) => { e.toggleAttribute('data-hot', k === g.slot); e.toggleAttribute('data-armed', k === g.slot && g.armed); });
          layer.querySelector('.o').toggleAttribute('data-hot', g.slot < 0);
          stripCaption(g);
          win.clearTimeout(g.armT);
          if (g.armed && lift > FAST.lift) return expand(g, s);
          if (expandable && g.drag && !g.armed) g.armT = win.setTimeout(() => { if (G === g && g.mode === 'strip') updateStrip(g); }, FAST.dwell - dwell + 5);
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
        const bx = box(layer), f = {x: g.x + g.ox, y: g.y + g.oy};
        for (const e of g.ctl.children) {
          keep(e, bx);
          if (!e.classList.contains('x3f-call')) continue;
          const r = e.getBoundingClientRect();
          if (r.bottom > f.y - 12 && r.top < f.y + 12 && r.left < f.x + 12 && r.right > f.x - 12) {
            at(e, f.x + (g.ctl.shifted ? -g.side : g.side) * (r.width / 2 + 40), f.y + r.height / 2); // the options hold that side when they were moved down level with the finger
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
        g.mode = 'drag'; g.item = s; g.commit = undefined; g.side = g.x0 < win.innerWidth / 2 ? 1 : -1; // away from the thumb tick(g, 12);
        g.strip.toggleAttribute('data-dim', true);
        g.ctl = p === 'drag' && fl.control(f, {presentation: 'drag', surface: 'nook', input: 'touch-drag', cell: cur, signal: g.ix.signal,
          origin: {x: g.x, y: g.y}, side: g.side, tick: () => tick(g, 5), set: v => { g.commit = s.params ? {[f.id]: v} : v; }});
        if (g.ctl) { layer.append(g.ctl); g.cap.hidden = true; fitCtl(g); }
        trace(g, {expand: p});
        updateStrip(g);
      }
      async function endStrip(g, cancelled) {
        const sig = g.ix.signal, s = g.slots[g.slot];
        if (cancelled || !live(sig)) return trace(g, {end: 'cancel'});
        if (g.mode === 'drag') {
          if (!g.ctl) { trace(g, {end: 'open'}); return present(g.item, ...stripAt(g, g.x), nDir(g)); } // no drag control: its tap presentation
          g.ctl.end(true);
          const s0 = g.item, v = g.commit, v0 = s0.value;
          trace(g, {end: v === undefined ? 'cancel' : 'commit', value: v});
          if (v === undefined) return;
          const r = await invoke(s0, v, sig);
          if (r?.ok && s0.kind === 'range') nook.say(`${s0.label}: ${fmt(s0, v)}`, {undo: () => nook.commands.invoke(s0.name, v0, {source: 'strip'})});
        } else if (s) {
          trace(g, {end: asks(s) ? 'open' : 'run'});
          const r = await nook.runQuick(g.slot, {source: 'strip', signal: sig});
          if (r?.expand) present(r.expand, ...stripAt(g, center(g, g.slot)), nDir(g));
        } else trace(g, {end: 'cancel'});
      }

      /* ---- the gesture ---- */
      const drag = ui.gesture.drag(h, {
        threshold: TH.slop,
        onDown(e) {
          if (nook.handle !== h) return;
          const [x0, y0] = origin(), ix = nook.interaction(), b = basisOf(nook.position);
          G = {ix, ptype: e.pointerType, x0, y0, x: x0, y: y0, ox: e.clientX - x0, oy: e.clientY - y0, phase: 'pressed',
            b, dir: b.dir, drag: b.away.y < 0, samples: [{a: y0 * b.away.y + x0 * b.away.x, t: now()}]};
          const g = G;
          g.t0 = now();
          for (const p of nook.root.querySelectorAll('.nf:popover-open')) p.hidePopover(); // a new gesture replaces the options or panel the last one left
          ui.tooltips?.hide(); // a touch on the nook never names it: the options hold is the long-press here (and no tooltip beside the gesture)
          quiet();
          ix.signal.addEventListener('abort', () => { if (G === g) drag.abort(); });
          const ring = at(el('div', 'rg', show()), x0, y0);
          win.requestAnimationFrame(() => ring.toggleAttribute('data-on', G === g && g.phase === 'pressed'));
          g.holdT = win.setTimeout(() => { if (G === g && g.phase === 'pressed') { g.held = true; ring.toggleAttribute('data-held', true); tick(g, 12); say(T('Let go for nook options, or drag to move the nook'), 0); } }, TH.hold);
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
            if (g.held) { g.phase = 'move'; startMove(g); } // held, then dragged: move the nook
            else g.held = false; // past the slop before the ring filled: never a hold
          }
          if (g.phase === 'move') return g.mv?.at(g.x, g.y);
          g.samples.push({a: g.x * g.b.away.x + g.y * g.b.away.y, t: now()}); if (g.samples.length > 6) g.samples.shift();
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy);
          if (g.phase === 'pressed' && d >= (LOCK[nook.prefs.sensitivity] ?? LOCK.normal)) {
            g.u = {x: dx / d, y: dy / d};
            g.phase = classify(dx, dy, g.b);
            if (g.phase === 'strip') { g.dir ||= Math.sign(X(g) ? dx : dy); startStrip(g); }
            else if (g.phase === 'menu') g.pill = el('div', 'p', show());
          } else if (g.phase === 'menu' && away(g) < TH.menuCommit && classify(dx, dy, g.b) === 'strip') {
            // an early drift up locked it as the menu; the swipe has turned clearly sideways before the menu was ready
            g.u = {x: dx / d, y: dy / d};
            g.pill.remove(); g.pill = null; g.phase = 'strip';
            g.dir ||= Math.sign(X(g) ? dx : dy);
            startStrip(g);
          }
          if (g.phase === 'strip') updateStrip(g);
          else if (g.phase === 'menu') {
            g.back = d < TH.originR;
            const go = !g.back && away(g) >= TH.menuCommit;
            g.pill.textContent = g.back ? T('Let go to cancel') : go ? T('Let go to open the menu') : T('Everything here');
            g.pill.toggleAttribute('data-go', go);
            const n = g.b.away, py = g.y + n.y * 60;
            keep(at(g.pill, g.x + n.x * 60, n.y < 0 ? Math.max(48, py) : py));
            say(g.pill.textContent);
          }
          trace(g, {lift: g.u ? perpLift(dx, dy, g.u, g.b.away) : 0, armed: !!g.armed, target: g.ctl?.target, value: g.ctl?.value,
            dist: Math.round(d), angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI), ms: Math.round(now() - g.t0)});
        },
        onEnd() { end(false); }, // core's claim swallows this release's click
        onCancel() { end(true); },
        onTap() {
          const g = G;
          end(true); // not a swipe: the frame's click opens the menu, unless this was a hold
          if (g?.held && live(g.ix.signal)) { swallow = now(); nook.open('options'); }
        },
      });
      // The click after a hold is ours; so is the touch long-press contextmenu (options open on release, not on the timer).
      const click = e => { if (now() - swallow < 600) { swallow = 0; e.preventDefault(); } };
      const menu = e => { if (G && G.ptype !== 'mouse') { e.preventDefault(); e.stopImmediatePropagation(); } };
      h.addEventListener('click', click, true);
      h.addEventListener('contextmenu', menu, true);
      // a resize or rotation mid-swipe: the nook has moved, so letting go runs nothing
      const resized = () => { if (G) drag.abort(); };
      win.addEventListener('resize', resized);
      return () => {
        drag();
        win.removeEventListener('resize', resized);
        h.removeEventListener('click', click, true);
        h.removeEventListener('contextmenu', menu, true);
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

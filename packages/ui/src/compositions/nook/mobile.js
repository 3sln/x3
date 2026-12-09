// Nook's touch layer (lazy; the frame loads it when the device has any coarse pointer and attaches it with
// `nook.use(attach)`). One gesture, owned through `ui.gesture.drag` on the handle (or claimed by the swipe zone, zone.js),
// so nothing under the finger reacts and the click that follows is swallowed. Described for the bottom-right spot;
// every spot mirrors it (`axesOf`: `I` is inward, the turn is up from a bottom spot, down from a top one, and toward the
// larger room at a side middle; at the top and bottom middles inward is vertical and every turn is horizontal).
//
//   tap                         -> the menu (the frame's own click; screen readers get the same)
//   hold until the ring fills,  -> nook options, on release only; hold, then drag: move the nook (move.js)
//   swipe inward                -> level 1, the QUICK row: at the finger's height, running inward from it, one fixed slot
//                                  (TH.slotW) per item by distance; let go runs the one under the finger
//   then turn (TH.turn)         -> level 2, the GROUPS column, from where the finger turned; the row fades out
//   then inward again           -> level 3, that group's ITEMS as a row at the finger; the column fades out. When they
//                                  do not fit the room left, the last slot is "More…": the menu at that group
//   turn on an item with a      -> its drag control (fields `drag`) at the finger, as a level of its own; let go commits
//     one-field control
//   swipe diagonally (handle    -> the menu, on release past TH.menuCommit (or a flick)
//     only)
//
// One way only: moving back outward past where the current level began (TH.back) cancels the whole gesture, and so does
// letting go with nothing picked. The caption and a polite status always say what letting go does.
//
// A turn is measured perpendicular to the level's own line (the quick row's is the swipe's direction when it locked), so
// a thumb's rising arc along the row is not a turn. Slots depend only on distance, so a blind flick picks what a slow
// drag does. Everything renders into `nook.root`, in a manual popover (top layer). With `nook.trace = true`, each step
// fires `x3ui-nook-trace` on the frame (what the recogniser decided).
import {sheet} from '../../internal/driver.js';
import {paramsOf, read} from '../adaptive-fields/schema.js';
import {provideFast} from '../adaptive-fields/fast.js';
import {inwardOf, NAMES} from './position.js';

/**
 * Recogniser thresholds in CSS px / ms. `band`: the cone around the inward axis that is a swipe in (the diagonal beyond it, on the
 * handle, is the menu); `slotW`: one slot; `originR`: the start of a level before its first slot; `turn`: travel across a level that
 * opens the next; `back`: travel outward past a level's start that cancels. The drag controls' own are `FAST` in adaptive-fields.
 */
export const TH = {slop: 10, band: 30, originR: 26, slotW: 56, turn: 40, back: 16, hold: 450, menuCommit: 80, flick: 0.45, hyst: 6};
/** Direction-lock distance per swipe sensitivity (the user's pref). */
export const LOCK = {gentle: 26, normal: 16, quick: 10};

/* ---- geometry (DOM-free) ---- */
/** The gesture's axes at `spot`: `I` the inward unit vector of level 1, and `V` the turn (a zero vector where it goes toward the larger room). */
export function axesOf(spot) {
  const i = inwardOf(spot);
  return i.x ? {I: {x: i.x, y: 0}, V: {x: 0, y: i.y}} : {I: {x: 0, y: i.y}, V: {x: 0, y: 0}};
}
/** The turn from a level that runs along `I` at `spot`, from point `p` in room `bx` ({l, t, r, b}): `V`, or toward the larger room. */
export function turnAt(spot, p, bx) {
  const {I, V} = axesOf(spot);
  return V.y ? V : I.x ? {x: 0, y: bx.b - p.y >= p.y - bx.t ? 1 : -1} : {x: bx.r - p.x >= p.x - bx.l ? 1 : -1, y: 0};
}
/** What a movement `dx`, `dy` from the press is at `spot`: `'in'` (within `band` of inward), `'menu'` (the diagonal) or `'void'`. */
export function entryAt(spot, dx, dy, band = TH.band) {
  const {I, V} = axesOf(spot), al = dx * I.x + dy * I.y, ac = I.x ? dy : dx, a = Math.atan2(Math.abs(ac), Math.abs(al)) * 180 / Math.PI;
  return al <= 0 ? 'void' : a < band ? 'in' : a <= 90 - band && ac * (V.x + V.y) >= 0 ? 'menu' : 'void';
}
/** Distance toward `away` across a line along `u` (a unit vector): ~0 along it, so a rising arc that follows the line lifts nothing. */
export function perpLift(dx, dy, u, away = {x: 0, y: -1}) {
  let nx = u.y, ny = -u.x;
  if (nx * away.x + ny * away.y < 0) { nx = -nx; ny = -ny; }
  return dx * nx + dy * ny;
}
/**
 * The slot under a distance `d` from a level's start: -1 before the first slot or past the last by more than half a slot (or past
 * halfway to `edge`, the room's end, when that is nearer); `prev` adds hysteresis.
 */
export function slotAt(d, n, prev = -1, w = TH.slotW, edge = 1e4) {
  if (d < TH.originR) return -1;
  const i = Math.floor((d - TH.originR) / w), end = TH.originR + n * w;
  if (i >= n) return d > end + Math.min(w / 2, (edge - end) / 2) ? -1 : n - 1;
  if (prev >= 0 && i !== prev && Math.abs(d - TH.originR - w * Math.max(i, prev)) < TH.hyst) return prev;
  return i;
}
/** How a level of `n` items fits `room` px: `{shown, more}`. When they do not all fit (or there are none) the last slot is "More…". */
export function rowOf(n, room, w = TH.slotW) {
  const k = Math.max(1, Math.floor((room - TH.originR) / w));
  return n > k || !n ? {shown: Math.min(n, k - 1), more: true} : {shown: n, more: false};
}

const CSS = `
.handle[data-kb]{display:none}
.handle[data-zone]{pointer-events:none}.handle[data-zone]::before{pointer-events:auto}
.ml{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:calc(var(--x3-inset-top) + var(--x3-app-inset-top,0px)) calc(var(--x3-inset-right) + var(--x3-app-inset-right,0px)) calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom,0px)) calc(var(--x3-inset-left) + var(--x3-app-inset-left,0px));border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-sm)/1.3 var(--x3-font-ui)}
.ml>*{position:fixed;box-sizing:border-box}
.ml .rg{inline-size:52px;block-size:52px;margin:-26px 0 0 -26px;border-radius:50%;border:3px solid var(--x3-accent);box-shadow:0 0 0 1px var(--x3-surface-float);opacity:0;transform:scale(.6);transition:opacity var(--x3-duration-2),transform calc(var(--x3-motion-scale,1)*${TH.hold - 120}ms) linear 120ms}
.ml .rg[data-on]{opacity:1;transform:none}.ml .rg[data-held]{border-width:7px}
@keyframes x3nk-in{from{opacity:0}}
.ml .s{--x3-strip-radius:28px;--x3-strip-pad:4px;direction:ltr;display:flex;block-size:56px;margin-block-start:-28px;padding:var(--x3-strip-pad);border-radius:var(--x3-strip-radius);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);animation:x3nk-in var(--x3-duration-2) var(--x3-ease-standard);transition:opacity var(--x3-duration-2) var(--x3-ease-standard)}
.ml .s[data-v]{flex-direction:column;block-size:auto;inline-size:56px;margin:0 0 0 -28px}
.ml .s[data-rev]{flex-direction:row-reverse}.ml .s[data-v][data-rev]{flex-direction:column-reverse}
.ml .s[data-out]{opacity:0}
.ml .s[data-g]{inline-size:max-content;max-inline-size:min(14rem,calc(100vw - 24px))}
.ml .s[data-g][data-flip]{margin:0;transform:translateX(calc(-100% + 28px))}
.ml .s[data-g] .i{inline-size:auto;padding:0 var(--x3-space-3);gap:var(--x3-space-2);grid-auto-flow:column;justify-content:start}
.ml .i .t{max-inline-size:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--x3-text-sm)/1.1 var(--x3-font-ui)}
.ml .i{position:relative;flex:none;display:grid;place-items:center;min-inline-size:0;border-radius:calc(var(--x3-strip-radius,28px) - var(--x3-strip-pad,4px));--x3-icon-size:1.5rem}
.ml .i[data-off]{opacity:.4}
.ml .i[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.ml .i[data-dot]::before,.ml .i[data-more]::after{content:"";position:absolute;inset-block-end:6px;inline-size:5px;block-size:5px;border-radius:50%;background:currentColor}
.ml .i[data-more]::after{inset-block:4px auto;border-radius:1px;transform:rotate(45deg);background:none;border:solid currentColor;border-width:1.5px 0 0 1.5px}
.ml .c,.ml .p{padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml [data-n=u]{transform:translate(-50%,-100%)}.ml [data-n=d]{transform:translate(-50%,0)}.ml [data-n=r]{transform:translate(0,-50%)}.ml [data-n=l]{transform:translate(-100%,-50%)}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.ml .p[data-go]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.sr{position:fixed;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.ml .s{animation:none;transition:none}.ml .x3f-o{transition:none}.ml .x3f-o[data-hot]{transform:translate(-50%,-50%)}}
@media (forced-colors:active){
.ml .s,.ml .c,.ml .p,.ml .x3f-o,.ml .x3f-call{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}
.ml .i[data-hot],.ml .p[data-go]{forced-color-adjust:none;background:Highlight;color:HighlightText}
.ml .rg{border-color:Highlight;box-shadow:none}
.ml .x3f-g{forced-color-adjust:none;background:Canvas;border:2px solid CanvasText;box-shadow:none}
.ml .x3f-g::after{content:"";position:absolute;inset:auto 0 0;block-size:var(--v);background:Highlight}}
`;
const sheets = new WeakMap();
// The package that owns this document (core/popover.js `uiOf`, inlined so this module stays DOM-free to import).
const uiOf = el => el.ownerDocument?.defaultView?.[Symbol.for('@3sln/ui')]?.packages.get(el.ownerDocument) ?? null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const nOf = v => (v.y < 0 ? 'u' : v.y > 0 ? 'd' : v.x > 0 ? 'r' : 'l');

export default function attach(nook) {
  const ui = uiOf(nook), win = ui.win, doc = ui.doc, T = (s, p) => nook.t(s, p), fl = nook.fields;
  let layer = null;
  const offs = [];
  // swipe sensitivity and vibration are preferences; a touch layer attached on a device without a touch screen adds them
  const S = ui.prefs, add = ['sensitivity', 'haptics'].filter(k => !S.field(`nook.${k}`)).map(k => nook.preferenceDefs[k]);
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
    if (layer.parentNode !== root) root.append(layer);
    layer.replaceChildren();
    if (!layer.matches(':popover-open')) layer.showPopover();
    return layer;
  }
  const hide = () => { if (layer?.matches(':popover-open')) layer.hidePopover(); layer?.replaceChildren(); };
  // a level that is left fades out (at once with reduced motion: no transition, no wait)
  const fade = e => {
    if (!e) return;
    e.toggleAttribute('data-out', true);
    const ms = parseFloat(win.getComputedStyle(e).transitionDuration) * 1000;
    if (ms > 0) win.setTimeout(() => e.remove(), ms); else e.remove();
  };
  const tick = (G, ms) => { if (G.ptype === 'touch' && nook.prefs.haptics && win.navigator.userActivation?.hasBeenActive) try { win.navigator.vibrate?.(ms); } catch { /* no haptics */ } };
  const live = sig => !sig.aborted && !!nook.handle;
  const invoke = (s, v, sig) => (live(sig) ? nook.apply(s, v, {source: 'strip'}) : null);
  const fmt = (s, v) => { const f = paramsOf(s)[0]; try { return f ? fl.format(f, v) : String(v); } catch { return String(v); } };
  // the lab's gesture trace: what the recogniser decided, as events on the frame (only while `nook.trace` is set)
  const trace = (g, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3ui-nook-trace', {detail: {x: g.x, y: g.y, x0: g.x0, y0: g.y0, phase: g.phase, level: g.lv?.k, slot: g.lv?.slot, ...d}})); };
  const present = (s, at, dir) => import('./present.js').then(m => m.present(nook, s, {ui, input: 'touch-tap', at, dir}));
  // the menu, scrolled to a group's first item that the gesture did not show (`k`)
  const menuAt = (grp, k) => nook.open('menu').then(m => {
    const name = grp?.items[k]?.name;
    if (m && name) win.requestAnimationFrame(() => [...nook.root.querySelectorAll('x3ui-popover.menu .tile')].findLast(t => t.dataset.name === name)?.scrollIntoView({block: 'nearest'}));
  });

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
      const lockAt = () => LOCK[nook.prefs.sensitivity] ?? LOCK.normal;

      function end(cancelled) {
        const g = G;
        if (!g) return;
        G = null;
        win.clearTimeout(g.holdT);
        quiet();
        // the nook moved or the screen changed under the finger (rotation, a split view): what it drew is stale
        const [ox, oy] = origin();
        if (Math.abs(ox - g.hx) > 1 || Math.abs(oy - g.hy) > 1) cancelled = true;
        if (g.phase === 'level') finish(g, cancelled);
        else if (g.phase === 'move') {
          const sig = g.ix.signal;
          g.mvp.then(() => { if (g.mv) (cancelled || !live(sig) ? g.mv.cancel() : g.mv.commit()); });
        } else if (g.phase === 'menu') {
          const go = !cancelled && !g.back && (away(g) >= TH.menuCommit || velocity(g) > TH.flick) && live(g.ix.signal);
          trace(g, {end: go ? 'menu' : 'cancel'});
          if (go) nook.open('menu');
        } else if (g.phase !== 'pressed') trace(g, {end: 'cancel'});
        hide();
        g.ix.end();
      }
      // the mark's centre (the box around it is bigger than what is drawn): where the hold ring grows
      const origin = () => { const r = (h.firstChild ?? h).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      // the diagonal (menu) swipe: how far the finger is into the screen, and how fast it was going there (px per ms)
      const inward = () => { const i = inwardOf(nook.position), l = Math.hypot(i.x, i.y); return {x: i.x / l, y: i.y / l}; };
      const away = g => { const a = inward(); return (g.x - g.x0) * a.x + (g.y - g.y0) * a.y; };
      const velocity = g => { const a = g.samples[0], b = g.samples.at(-1), n = inward(); return ((b.x - a.x) * n.x + (b.y - a.y) * n.y) / Math.max(1, b.t - a.t); };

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

      /* ---- the levels ---- */
      // an item that asks: a preference's value, or a command with params (a toggle flips, a 2-option choice too)
      const asks = s => !!s?.enabled && s.type !== 'toggle' && (s.type !== 'choice' || s.options.length > 2) && paramsOf(s).length > 0;
      // an item with a control of its own (one field that has a drag form): a turn on it opens that control
      const ctlOf = s => asks(s) && paramsOf(s).length === 1 && fl.presentation(paramsOf(s)[0], {surface: 'nook', input: 'touch-drag'}) === 'drag';
      const group = s => s?.kind === 'group';
      /**
       * Open a level: `list` as fixed slots from `s` along `ax`, at the finger's line across it (kept in the room); the level before
       * fades out. `n` is the turn that leaves it, `u` the line a turn is measured across (the axis, or the quick row's locked swipe).
       */
      function level(g, k, s, ax, list, {u = ax, n, grp} = {}) {
        const bx = box(layer), X = !!ax.x, sg = ax.x + ax.y;
        const room = ax.x > 0 ? bx.r - s.x : ax.x < 0 ? s.x - bx.l : ax.y > 0 ? bx.b - s.y : s.y - bx.t;
        const fit = rowOf(list.length, room), slots = [...list.slice(0, fit.shown), ...(fit.more ? [{more: true, enabled: true, label: T('More…')}] : [])];
        const a0 = X ? s.x : s.y, c = i => a0 + sg * (TH.originR + TH.slotW * (i + 0.5));
        const line = X ? clamp(s.y, bx.t + 28, bx.b - 28) : clamp(s.x, bx.l + 28, bx.r - 28);
        const e = el('div', 's');
        e.dataset.k = k;
        e.toggleAttribute('data-v', !X);
        e.toggleAttribute('data-rev', sg < 0);
        e.toggleAttribute('data-g', k === 'groups' && !X);
        e.toggleAttribute('data-flip', k === 'groups' && !X && g.I.x < 0); // the chips' names run inward from the finger
        const first = Math.min(c(0), c(slots.length - 1)) - TH.slotW / 2 - 4;
        at(e, ...(X ? [first, line] : [line, first]));
        const els = slots.map(it => {
          const i = el('span', 'i', e);
          i.style[X ? 'inlineSize' : 'blockSize'] = `${TH.slotW}px`;
          if (it.icon) icon(it.icon, i);
          if (!it.icon || group(it) || it.more) el('span', 't', i).textContent = it.label; // a group, "More…", or an item without an icon shows its name
          i.toggleAttribute('data-off', !it.enabled);
          i.toggleAttribute('data-dot', it.type === 'toggle' && !!it.value);
          i.toggleAttribute('data-more', ctlOf(it));
          return i;
        });
        fade(g.lv?.el);
        layer.insertBefore(e, g.cap);
        g.lv = {k, s, ax, u, n, grp, slots, els, el: e, c, line, slot: -1, edge: room};
        tick(g, g.lv.k === 'quick' ? 6 : 12);
        trace(g, {open: k});
        nook.dispatchEvent(new win.CustomEvent('x3ui-nook-open', {bubbles: true, composed: true, detail: {view: k}})); // 'quick', 'groups' or 'items'
      }
      // A one-field control at the finger, opening along `n` (the turn) and toward the middle of the screen across it.
      function control(g, s, p, n) {
        const f = paramsOf(s)[0], cr = -n.y * (win.innerWidth / 2 - g.x) + n.x * (win.innerHeight / 2 - g.y) || -n.x;
        g.side = cr > 0 ? 1 : -1;
        fade(g.lv.el);
        const L = g.lv = {k: 'control', s: p, ax: n, item: s, commit: undefined};
        L.ctl = fl.control(f, {presentation: 'drag', surface: 'nook', input: 'touch-drag', cell: s.pref ? s.value : read(f.default), signal: g.ix.signal,
          origin: {x: g.x, y: g.y}, inward: n, side: g.side, tick: () => tick(g, 5), set: v => { L.commit = v; }});
        g.cap.hidden = true;
        if (L.ctl) { layer.append(L.ctl); fitCtl(g); }
        tick(g, 12);
        trace(g, {open: 'control'});
      }
      // Moved back outward past where the level began: the whole gesture is off. Everything fades; letting go runs nothing.
      function dead(g) {
        g.phase = 'dead';
        for (const e of layer.querySelectorAll('.s,.x3f-drag')) fade(e);
        tick(g, 6);
        trace(g, {});
      }
      // The caption (and the status): what letting go does now. A row's sits across it on the turn side, above the finger;
      // the column's beyond its far end (the chips' names fill its sides).
      function tell(g) {
        const L = g.lv, s = g.phase === 'level' ? L.slots[L.slot] : null, c = g.cap;
        let text = T('Let go to cancel'), sub = '';
        if (s && !s.enabled) { text = s.label; sub = s.unavailable; }
        else if (s?.more) text = T('Let go to open the menu');
        else if (group(s)) text = T('Let go to open {name}', {name: s.label});
        else if (s) {
          text = T('Let go to run {name}', {name: s.label});
          sub = s.type === 'toggle' ? T(s.value ? 'On' : 'Off') : asks(s) && s.pref ? (s.type === 'choice' ? read(s.options.find(o => String(o.value) === String(s.value))?.label) : fmt(s, s.value)) : '';
        }
        c.hidden = false;
        c.replaceChildren(text);
        if (sub) el('small', '', c).textContent = sub;
        const X = !!L.ax.x, col = L.k === 'groups', end = L.c(L.slots.length - 1) + (L.ax.x + L.ax.y) * (TH.slotW / 2 + 12), v = col ? L.ax : L.n;
        c.dataset.n = nOf(v);
        at(c, ...(col ? (X ? [end, L.line] : [L.line, end]) : X ? [g.x, L.line + v.y * 34] : [L.line + v.x * 34, g.y]));
        keep(c);
        say(s && !s.enabled ? `${s.label}, ${T('Unavailable')}: ${s.unavailable}` : [text, sub].filter(Boolean).join(', '));
      }
      function step(g) {
        const L = g.lv, dx = g.x - L.s.x, dy = g.y - L.s.y, along = dx * L.ax.x + dy * L.ax.y;
        if (along < -TH.back) return dead(g);
        if (L.k === 'control') return L.ctl && (L.ctl.move(g.x, g.y), fitCtl(g));
        const i = slotAt(along, L.slots.length, L.slot, TH.slotW, L.edge), s = L.slots[i], lift = perpLift(dx, dy, L.u, L.n);
        if (i !== L.slot) { L.slot = i; if (i >= 0) tick(g, 5); }
        L.els.forEach((e, k) => e.toggleAttribute('data-hot', k === i));
        if (lift > TH.turn) {
          const p = {x: g.x - L.n.x * lift, y: g.y - L.n.y * lift}, gs = L.k === 'quick' && !ctlOf(s) ? nook.groups() : [];
          if (L.k !== 'groups' && ctlOf(s)) return control(g, s, p, L.n);
          if (gs.length) level(g, 'groups', p, L.n, gs, {n: g.I});
          else if (L.k === 'groups' && group(s)) level(g, 'items', p, L.n, s.items, {grp: s, n: turnAt(nook.position, p, box(layer))});
          if (g.lv !== L) return step(g);
        }
        tell(g);
      }
      // The drag control's pieces (options, magnified value, range track) stay inside the room. A value that
      // can't sit above the finger any more goes beside it, away from the thumb, so it is still readable at release.
      function fitCtl(g) {
        const L = g.lv, c = L.ctl, bx = box(layer), u = L.ax, ra = {x: -u.y, y: u.x}; // `ra`: across the options' way in
        for (const e of c.children) {
          keep(e, bx);
          if (!e.classList.contains('x3f-call')) continue;
          const r = e.getBoundingClientRect();
          if (r.bottom > g.y - 12 && r.top < g.y + 12 && r.left < g.x + 12 && r.right > g.x - 12) {
            // level with the finger, across from it, on the side the options hold (they were moved down level with the finger when `shifted`)
            const off = (Math.abs(ra.x) * r.width + Math.abs(ra.y) * r.height) / 2 + 40, sd = c.shifted ? -g.side : g.side;
            at(e, parseFloat(e.style.left) + g.x + sd * ra.x * off - (r.left + r.width / 2), parseFloat(e.style.top) + g.y + sd * ra.y * off - (r.top + r.height / 2));
            keep(e, bx);
          }
        }
        // the spoken value: the targeted option, or the range's value (nothing while it would cancel)
        const p = paramsOf(L.item)[0];
        if (c.target != null) say(c.target < 0 ? T('Let go to cancel') : `${read(p.label)}: ${read(p.options?.[c.target]?.label) ?? p.options?.[c.target]?.value}`, 250);
        else if (c.value !== undefined) say(c.value === null ? T('Let go to cancel') : `${read(p.label)}: ${fl.format(p, c.value)}`, 250);
      }
      async function finish(g, cancelled) {
        const sig = g.ix.signal, L = g.lv;
        if (cancelled || !live(sig)) return trace(g, {end: 'cancel'});
        if (L.k === 'control') {
          L.ctl?.end(true);
          const s0 = L.item, v = L.commit, v0 = s0.value;
          trace(g, {end: v === undefined ? 'cancel' : 'commit', value: v});
          if (v === undefined) return;
          const r = await invoke(s0, v, sig);
          if (r?.ok && s0.pref && s0.type === 'range') nook.say(`${s0.label}: ${fmt(s0, v)}`, {undo: () => nook.apply(s0, v0, {source: 'strip'})});
          return;
        }
        const s = L.slots[L.slot];
        if (!s) return trace(g, {end: 'cancel'});
        if (s.more || group(s)) { trace(g, {end: 'menu'}); return menuAt(group(s) ? s : L.grp, s.more ? L.slot : 0); }
        trace(g, {end: asks(s) ? 'open' : 'run'});
        const r = L.k === 'items' ? await nook.runState(s, {source: 'strip', signal: sig}) : await nook.runQuick(L.slot, {source: 'strip', signal: sig});
        // its tap presentation opens beside the slot, on the turn side
        const X = !!L.ax.x, a = L.c(L.slot), b = L.line + (X ? L.n.y : L.n.x) * 28;
        if (r?.expand) present(r.expand, X ? {x: a, y: b} : {x: b, y: a}, nOf(L.n));
      }
      // The swipe went in: level 1 from where it locked (a coalesced jump, a flick reported in one move, from where the lock
      // distance was crossed on its line, so slots are still picked by geometry).
      function start(g, d) {
        const lk = lockAt(), k = d > 2 * lk ? lk / d : 1, s = {x: g.x0 + (g.x - g.x0) * k, y: g.y0 + (g.y - g.y0) * k};
        g.u = {x: (g.x - g.x0) / d, y: (g.y - g.y0) / d};
        g.I = axesOf(nook.position).I;
        g.phase = 'level';
        g.cap = el('div', 'c', show());
        g.lv = null;
        level(g, 'quick', s, g.I, nook.quick(), {u: g.u, n: turnAt(nook.position, s, box(layer))});
      }

      /* ---- the gesture ---- */
      const cb = {
        onDown(e) {
          if (nook.handle !== h) return;
          // a swipe from the zone (zone.js) starts where the finger went down, as one on the handle does; only the handle has the hold
          const [hx, hy] = origin(), zn = !!e.zone, x0 = e.clientX, y0 = e.clientY, ix = nook.interaction();
          G = {ix, ptype: e.pointerType, zn, x0, y0, hx, hy, x: x0, y: y0, phase: 'pressed', samples: [{x: x0, y: y0, t: now()}]};
          const g = G;
          g.t0 = now();
          for (const p of nook.root.querySelectorAll('.nf:popover-open')) p.hidePopover(); // a new gesture replaces the options or panel the last one left
          ui.tooltips?.hide(); // a touch on the nook never names it: the options hold is the long-press here (and no tooltip beside the gesture)
          quiet();
          ix.signal.addEventListener('abort', () => { if (G === g) abort(); });
          if (!zn) {
            const ring = at(el('div', 'rg', show()), hx, hy);
            win.requestAnimationFrame(() => ring.toggleAttribute('data-on', G === g && g.phase === 'pressed'));
            g.holdT = win.setTimeout(() => { if (G === g && g.phase === 'pressed') { g.held = true; ring.toggleAttribute('data-held', true); tick(g, 12); say(T('Let go for nook options, or drag to move the nook'), 0); } }, TH.hold);
          }
          trace(g, {});
        },
        onMove(e) {
          const g = G;
          if (!g) return;
          g.x = e.clientX; g.y = e.clientY;
          if (g.phase === 'pressed' && !g.moved) {
            g.moved = true;
            win.clearTimeout(g.holdT);
            hide();
            if (g.held && nook.movable) { g.phase = 'move'; startMove(g); } // held, then dragged: move the nook
            else g.held = false; // past the slop before the ring filled: never a hold
          }
          if (g.phase === 'move') return g.mv?.at(g.x, g.y);
          g.samples.push({x: g.x, y: g.y, t: now()}); if (g.samples.length > 6) g.samples.shift();
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy), k = entryAt(nook.position, dx, dy);
          if (g.phase === 'pressed' && d >= lockAt()) {
            if (k === 'in') start(g, d);
            else if (k === 'menu' && !g.zn) { g.phase = 'menu'; g.pill = el('div', 'p', show()); } // the diagonal is the handle's only
            else g.phase = 'void';
          } else if (g.phase === 'menu' && away(g) < TH.menuCommit && k === 'in') { g.pill.remove(); start(g, d); } // it turned clearly inward before the menu was ready
          if (g.phase === 'level') step(g);
          if (g.phase === 'dead') { const c = g.cap, t = T('Let go to cancel'); c.hidden = false; c.dataset.n = 'u'; c.replaceChildren(t); keep(at(c, g.x, g.y - 44)); say(t); }
          else if (g.phase === 'menu') {
            g.back = d < TH.originR;
            const go = !g.back && away(g) >= TH.menuCommit, n = inward();
            g.pill.textContent = g.back ? T('Let go to cancel') : go ? T('Let go to open the menu') : T('Let go for the menu');
            g.pill.toggleAttribute('data-go', go);
            g.pill.dataset.n = n.y < 0 ? 'u' : 'd';
            keep(at(g.pill, g.x + n.x * 60, g.y + n.y * 60));
            say(g.pill.textContent);
          }
          const L = g.lv;
          trace(g, {lift: L?.n ? perpLift(g.x - L.s.x, g.y - L.s.y, L.u, L.n) : 0, target: L?.ctl?.target, value: L?.ctl?.value,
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
      // The swipe zone (zone.js, lazy): on by default at the corner and side spots (`swipe-zone="off"` turns it off, a number sets its
      // radius), so a swipe in can start near the handle, not only on it. The handle's hit area then shrinks to what it shows
      // (`data-zone`), so a tap beside it reaches the app. At the top and bottom middles inward is the page's scroll axis: handle only.
      let zn = null, zp = null, off = false;
      const zoneSync = () => {
        const on = !off && nook.getAttribute('swipe-zone') !== 'off' && !!inwardOf(nook.position).x;
        h.toggleAttribute('data-zone', on);
        if (!on) { zn?.dispose(); zn = null; } else if (!zn && !zp) {
          zp = import('./zone.js').then(m => {
            zp = null;
            if (!off && h.hasAttribute('data-zone') && !zn) zn = m.zone(nook, {win, h, origin, busy: () => !!G, cb, classify: (dx, dy) => entryAt(nook.position, dx, dy) === 'in'});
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

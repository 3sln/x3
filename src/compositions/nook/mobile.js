// Nook's touch layer (lazy; the frame loads it when the device has any coarse pointer and attaches it with
// `nook.use(attach)`). One gesture, owned through `ui.gesture.drag` on the handle (or claimed by the swipe zone, zone.js),
// so nothing under the finger reacts and the click that follows is swallowed. Described for the bottom-right spot; every
// spot mirrors it (`axesOf`: the rows run along `I`, back the way the swipe came, and `V`, up here, is away from the nook).
//
//   tap                         -> the menu (the frame's own click; screen readers get the same)
//   hold until the ring fills,  -> nook options, on release only; hold, then drag: move the nook (move.js)
//   swipe diagonally toward the -> level 1, the QUICK row: clear of the finger (TH.clear), running inward from it, one fixed
//     nook, then straight away     slot (TH.slotW) per item by distance; let go runs the one the finger is level with.
//     from it                      No system gesture starts that way: back is a swipe in from the edge, a scroll is vertical
//   up on its first slot,       -> level 2, the GROUPS column, beside the finger; the row fades out. Letting go on it: the menu
//     Groups (TH.turn)
//   then inward on a group      -> level 3, that group's ITEMS as a row; the column fades out. When they do not fit the
//                                  room left, the last slot is "More…": the menu at that group
//   up on an item with a        -> its drag control (fields `drag`) at the finger, as a level of its own; let go commits
//     one-field control
//
// One way only: moving back past where the current level began (TH.back) cancels the whole gesture, and so does
// letting go with nothing picked. The caption (and a polite status) names what the finger is on.
//
// Going up on a slot counts from where the finger came onto it, and must be more up than along, so a thumb's rising arc
// across the row opens nothing. Slots depend only on distance, so a blind flick picks what a slow
// drag does. Everything renders into `nook.root`, in a manual popover (top layer). With `nook.trace = true`, each step
// fires `x3-nook-trace` on the frame (what the recogniser decided).
import {sheet} from '../../core/sheet.js';
import {paramsOf, read} from '../adaptive-fields/schema.js';
import {provideFast} from '../adaptive-fields/fast.js';
import {inwardOf, NAMES} from './position.js';

/**
 * Recogniser thresholds in CSS px / ms. `lo`, `hi`: the cone (degrees from horizontal) of the diagonal toward the nook; `clear`: how far
 * a row keeps from the finger; `slotW`: one slot; `originR`: the start of a level before its first slot; `turn`: travel across a level
 * that opens the next; `back`: travel past a level's start that cancels. The drag controls' own are `FAST` in adaptive-fields.
 */
export const TH = {slop: 10, lo: 20, hi: 65, clear: 96, originR: 26, slotW: 56, turn: 40, back: 16, hold: 450, hyst: 6};
/** Direction-lock distance per swipe sensitivity (the user's pref). */
export const LOCK = {gentle: 26, normal: 16, quick: 10};

/* ---- geometry (DOM-free) ---- */
/**
 * The gesture's axes at `spot` for a swipe toward the nook that went `dx`, `dy`: `I`, the way the rows run, and `V`, away from the nook.
 * Each is inward from the spot's edge; at an edge middle, where one of them is free, it is back the way the swipe came.
 */
export function axesOf(spot, dx, dy) {
  const i = inwardOf(spot);
  return {I: {x: i.x || (dx > 0 ? -1 : 1), y: 0}, V: {x: 0, y: i.y || (dy > 0 ? -1 : 1)}};
}
/**
 * Whether a movement `dx`, `dy` is the diagonal toward the nook at `spot`: within the cone, and outward on both axes. `to` is the way from
 * the press to the handle's mark: at an edge middle the swipe goes toward it along the edge.
 */
export function towardAt(spot, dx, dy, to = {x: dx, y: dy}, slack = 0) {
  const i = inwardOf(spot), a = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI, ok = (d, n, t) => (n ? d * n < 0 : d * t >= 0 || Math.abs(t) < TH.originR);
  return a >= TH.lo - slack && a <= TH.hi + slack && ok(dx, i.x, to.x) && ok(dy, i.y, to.y);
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
.ml .s[data-dn] .i[data-more]::after{inset-block:auto 4px;transform:rotate(225deg)}
.ml .c{padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml [data-n=u]{transform:translate(-50%,-100%)}.ml [data-n=d]{transform:translate(-50%,0)}.ml [data-n=r]{transform:translate(0,-50%)}.ml [data-n=l]{transform:translate(-100%,-50%)}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.sr{position:fixed;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.ml .s{animation:none;transition:none}.ml .x3f-o{transition:none}.ml .x3f-o[data-hot]{transform:translate(-50%,-50%)}}
@media (forced-colors:active){
.ml .s,.ml .c,.ml .x3f-o,.ml .x3f-call{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}
.ml .i[data-hot]{forced-color-adjust:none;background:Highlight;color:HighlightText}
.ml .rg{border-color:Highlight;box-shadow:none}
.ml .x3f-g{forced-color-adjust:none;background:Canvas;border:2px solid CanvasText;box-shadow:none}
.ml .x3f-g::after{content:"";position:absolute;inset:auto 0 0;block-size:var(--v);background:Highlight}}
`;
// The package that owns this document (core/popover.js `uiOf`, inlined so this module stays DOM-free to import).
const uiOf = el => el.ownerDocument?.defaultView?.[Symbol.for('@3sln/x3')]?.packages.get(el.ownerDocument) ?? null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const nOf = v => (v.y < 0 ? 'u' : v.y > 0 ? 'd' : v.x > 0 ? 'r' : 'l');

export default function attach(nook) {
  const ui = uiOf(nook), win = ui.win, doc = ui.doc, T = (s, p) => nook.t(s, p), fl = nook.fields;
  let layer = null;
  const offs = [];
  // swipe sensitivity and vibration are preferences; a touch layer attached on a device without a touch screen adds them
  const S = ui.prefs, add = ['sensitivity', 'haptics'].filter(k => !S.field(`nook.${k}`)).map(k => nook.preferenceDefs[k]);
  if (add.length) offs.push(S.define(add));

  const own = OWN_SHEET(doc);
  const css = [own, provideFast(fl, ui)(doc)]; // the drag controls draw into the same layer
  const el = (tag, cls, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
  const icon = (key, parent) => { const i = el('x3-icon', '', parent); i.setAttribute('key', key); return i; };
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
  const trace = (g, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3-nook-trace', {detail: {x: g.x, y: g.y, x0: g.x0, y0: g.y0, phase: g.phase, level: g.lv?.k, slot: g.lv?.slot, ...d}})); };
  const present = (s, at, dir) => import('./present.js').then(m => m.present(nook, s, {ui, input: 'touch-tap', at, dir}));
  // the menu, scrolled to a group's first item that the gesture did not show (`k`)
  const menuAt = (grp, k) => nook.open('menu').then(m => {
    const name = grp?.items[k]?.name;
    if (m && name) win.requestAnimationFrame(() => [...nook.root.querySelectorAll('x3-popover.menu .tile')].findLast(t => t.dataset.name === name)?.scrollIntoView({block: 'nearest'}));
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
        } else if (g.phase !== 'pressed') trace(g, {end: 'cancel'});
        hide();
        g.ix.end();
      }
      // the mark's centre (the box around it is bigger than what is drawn): where the hold ring grows
      const origin = () => { const r = (h.firstChild ?? h).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

      /* ---- move ---- */
      // Held, then dragged: the nook's spots are outlined and the nearest one to the finger is lit; release places it there.
      function startMove(g) {
        g.mvp = import('./move.js').then(m => {
          if (g.phase !== 'move') return;
          g.mv = m.begin(nook, {ui, caption: p => T(NAMES[p]), onTarget: () => tick(g, 5)});
          g.mv.at(g.x, g.y);
          say(g.mv.target && T(NAMES[g.mv.target]), 0);
        });
      }

      /* ---- the levels ---- */
      // an item that asks: a preference's value, or a command with params (a toggle flips, a 2-option choice too)
      const asks = s => !!s?.enabled && s.type !== 'toggle' && (s.type !== 'choice' || s.options.length > 2) && paramsOf(s).length > 0;
      // an item with a control of its own (one field that has a drag form): a turn on it opens that control
      const ctlOf = s => asks(s) && paramsOf(s).length === 1 && fl.presentation(paramsOf(s)[0], {surface: 'nook', input: 'touch-drag'}) === 'drag';
      const group = s => s?.kind === 'group';
      // a row keeps TH.clear from the finger (more below it, where the hand is), on the side away from the nook while there is room there
      const gap = sd => sd * TH.clear * (sd < 0 ? 1 : 1.25);
      /**
       * Open a level: `list` as fixed slots from `s` along `ax` (kept in the room). A row is drawn clear of the finger, a column beside it;
       * the level before fades out. `n` is the way out of the level into the next.
       */
      function level(g, k, s, ax, list, {n, grp} = {}) {
        const bx = box(layer), X = !!ax.x, sg = ax.x + ax.y;
        const room = ax.x > 0 ? bx.r - s.x : ax.x < 0 ? s.x - bx.l : ax.y > 0 ? bx.b - s.y : s.y - bx.t;
        // the quick row begins with the groups; what does not fit after them is in the menu, which letting go on them opens
        const gs = k === 'quick' && nook.groups().length ? [{groups: true, enabled: true, icon: 'layers', label: T('Groups')}] : [];
        const fit = rowOf(list.length + gs.length, room);
        if (gs[0]) { list = [...gs, ...list]; if (fit.more) { fit.shown++; fit.more = false; } }
        const slots = [...list.slice(0, fit.shown), ...(fit.more ? [{more: true, enabled: true, label: T('More…')}] : [])];
        const a0 = X ? s.x : s.y, c = i => a0 + sg * (TH.originR + TH.slotW * (i + 0.5));
        const lo = X ? bx.t + 28 : bx.l + 28, hi = X ? bx.b - 28 : bx.r - 28, in_ = v => v >= lo && v <= hi;
        const sd = !X ? 0 : in_(g.y + gap(g.V.y)) || !in_(g.y + gap(-g.V.y)) ? g.V.y : -g.V.y;
        const line = clamp(X ? g.y + gap(sd) : s.x + n.x * 56, lo, hi);
        const e = el('div', 's');
        e.dataset.k = k;
        e.toggleAttribute('data-v', !X);
        e.toggleAttribute('data-rev', sg < 0);
        e.toggleAttribute('data-dn', n.y > 0); // the mark of an item with more points the way to it
        e.toggleAttribute('data-g', !X);
        e.toggleAttribute('data-flip', !X && n.x < 0); // the chips' names run inward, beside the finger
        const first = Math.min(c(0), c(slots.length - 1)) - TH.slotW / 2 - 4;
        at(e, ...(X ? [first, line] : [line, first]));
        const els = slots.map(it => {
          const i = el('span', 'i', e);
          i.style[X ? 'inlineSize' : 'blockSize'] = `${TH.slotW}px`;
          if (it.icon) icon(it.icon, i);
          if (!it.icon || group(it) || it.more) el('span', 't', i).textContent = it.label; // a group, "More…", or an item without an icon shows its name
          i.toggleAttribute('data-off', !it.enabled);
          i.toggleAttribute('data-dot', it.type === 'toggle' && !!it.value);
          i.toggleAttribute('data-more', !!it.groups || ctlOf(it));
          if (it.groups) i.dataset.to = 'groups';
          return i;
        });
        fade(g.lv?.el);
        layer.insertBefore(e, g.cap);
        if (!X) keep(e, bx);
        g.lv = {k, s, ax, n, grp, slots, els, el: e, c, line, sd, lo, hi, slot: -1, edge: room, skip: gs.length};
        tick(g, g.lv.k === 'quick' ? 6 : 12);
        trace(g, {open: k});
        nook.dispatchEvent(new win.CustomEvent('x3-nook-open', {bubbles: true, composed: true, detail: {view: k}})); // 'quick', 'groups' or 'items'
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
        g.cap.hidden = true;
        say(T('Let go to cancel'));
        for (const e of layer.querySelectorAll('.s,.x3f-drag')) fade(e);
        tick(g, 6);
        trace(g, {});
      }
      // The caption: the name (and value) of what the finger is on, which letting go runs or opens, and the swipe that opens more of it.
      // With nothing picked there is none; the status says so. A row's sits on its far side, above the finger; the column's beyond
      // its far end (the chips' names fill its sides).
      const MORE = {u: 'Swipe up for more', d: 'Swipe down for more', l: 'Swipe left for more', r: 'Swipe right for more'};
      function tell(g) {
        const L = g.lv, s = L.slots[L.slot], c = g.cap;
        c.hidden = !s;
        if (!s) return say(T('Let go to cancel'));
        const text = s.more ? T('Menu') : s.label, val = !s.enabled ? s.unavailable : s.type === 'toggle' ? T(s.value ? 'On' : 'Off')
          : asks(s) && s.pref ? (s.type === 'choice' ? read(s.options.find(o => String(o.value) === String(s.value))?.label) : fmt(s, s.value)) : '';
        const sub = [val, s.enabled !== false && (s.groups || group(s) || ctlOf(s)) && T(MORE[nOf(L.n)])].filter(Boolean).join(' · ');
        c.replaceChildren(text);
        if (sub) el('small', '', c).textContent = sub;
        const col = !L.sd, end = L.c(L.slots.length - 1) + L.ax.y * (TH.slotW / 2 + 12), v = col ? L.ax : {x: 0, y: L.sd};
        c.dataset.n = nOf(v);
        at(c, ...(col ? [L.line, end] : [g.x, L.line + L.sd * 34]));
        keep(c);
        say(s.enabled === false ? `${text}, ${T('Unavailable')}: ${val}` : [text, sub].filter(Boolean).join(', '));
      }
      function step(g) {
        const L = g.lv, along = (g.x - L.s.x) * L.ax.x + (g.y - L.s.y) * L.ax.y;
        if (along < -TH.back && (L.on || L.k === 'control')) return dead(g); // a thumb still rising may drift out before it picks
        if (L.k === 'control') return L.ctl && (L.ctl.move(g.x, g.y), fitCtl(g));
        if (L.sd) { // the row moves on ahead of the finger, never back to it
          const y = clamp(g.y + gap(L.sd), L.lo, L.hi);
          if ((y - L.line) * L.sd > 0) L.el.style.top = `${L.line = y}px`;
        }
        const i = slotAt(along, L.slots.length, L.slot, TH.slotW, L.edge), s = L.slots[i];
        if (i !== L.slot) { L.slot = i; L.on = {x: g.x, y: g.y}; if (i >= 0) tick(g, 5); }
        L.els.forEach((e, k) => e.toggleAttribute('data-hot', k === i));
        // the way out of a slot counts from where the finger came onto it (or fell back to), and must be more across the level than along it
        if (L.on && liftOf(g) < 0) L.on = {x: g.x, y: g.y};
        const lift = s ? liftOf(g) : 0;
        if (lift > TH.turn && lift > Math.abs((g.x - L.on.x) * L.ax.x + (g.y - L.on.y) * L.ax.y)) {
          const p = {x: g.x - L.n.x * lift, y: g.y - L.n.y * lift};
          if (s.groups) level(g, 'groups', p, L.n, nook.groups(), {n: g.I});
          else if (group(s)) level(g, 'items', p, L.n, s.items, {grp: s, n: g.V});
          else if (ctlOf(s)) return control(g, s, p, L.n);
          if (g.lv !== L) return step(g);
        }
        tell(g);
      }
      // how far the finger went the way out of its slot
      const liftOf = ({x, y, lv: {on, n}}) => (on && n ? (x - on.x) * n.x + (y - on.y) * n.y : 0);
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
        if (s.more || s.groups || group(s)) { trace(g, {end: 'menu'}); return menuAt(group(s) ? s : L.grp, s.more ? L.slot : 0); }
        trace(g, {end: asks(s) ? 'open' : 'run'});
        const r = L.k === 'items' ? await nook.runState(s, {source: 'strip', signal: sig}) : await nook.runQuick(L.slot - L.skip, {source: 'strip', signal: sig});
        // its tap presentation opens beside the slot, on the row's far side
        if (r?.expand) present(r.expand, {x: L.c(L.slot), y: L.line + L.sd * 28}, nOf({x: 0, y: L.sd}));
      }
      // It went toward the nook and then away from it: the quick row, from where the way back crossed `lk` px (a flick reported in
      // one move picks by geometry too).
      function start(g, up, lk) {
        const k = lk / up;
        g.phase = 'level';
        g.cap = el('div', 'c', show());
        g.lv = null;
        level(g, 'quick', {x: g.ex + (g.x - g.ex) * k, y: g.ey + (g.y - g.ey) * k}, g.I, nook.quick(), {n: g.V});
      }

      /* ---- the gesture ---- */
      const cb = {
        onDown(e) {
          if (nook.handle !== h) return;
          // a swipe from the zone (zone.js) starts where the finger went down, as one on the handle does; only the handle has the hold
          const [hx, hy] = origin(), zn = !!e.zone, x0 = e.clientX, y0 = e.clientY, ix = nook.interaction();
          G = {ix, ptype: e.pointerType, zn, x0, y0, hx, hy, x: x0, y: y0, phase: 'pressed'};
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
          if (!g) return false;
          g.x = e.clientX; g.y = e.clientY;
          if (g.phase === 'pressed' && !g.moved) {
            g.moved = true;
            win.clearTimeout(g.holdT);
            hide();
            if (g.held && nook.movable) { g.phase = 'move'; startMove(g); } // held, then dragged: move the nook
            else g.held = false; // past the slop before the ring filled: never a hold
          }
          if (g.phase === 'move') { g.mv?.at(g.x, g.y); return; }
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy), lk = lockAt(), way = slack => towardAt(nook.position, dx, dy, {x: g.hx - g.x0, y: g.hy - g.y0}, slack);
          if (g.phase === 'pressed' && d >= lk) {
            g.phase = way() ? 'toward' : 'void';
            Object.assign(g, axesOf(nook.position, dx, dy), {ex: g.x, ey: g.y});
          } else if (g.phase === 'toward') {
            const up = (g.y - g.ey) * g.V.y; // back from the nearest it came (ex, ey)
            if (up <= 0) { g.ex = g.x; g.ey = g.y; if (!way(15)) g.phase = 'void'; }
            else if (up >= lk && up * 1.5 > Math.abs(g.x - g.ex)) start(g, up, lk);
          }
          if (g.phase === 'level') step(g);
          const L = g.lv;
          trace(g, {lift: L ? liftOf(g) : 0, target: L?.ctl?.target, value: L?.ctl?.value,
            dist: Math.round(d), angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI), ms: Math.round(now() - g.t0)});
          return g.phase !== 'void'; // not the nook's: the zone gives the touch back to the page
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
      // The swipe zone (zone.js, lazy): on by default (`swipe-zone="off"` turns it off, a number sets its radius), as a swipe toward the nook
      // starts away from the handle. The handle's hit area then shrinks to what it shows (`data-zone`), so a tap beside it reaches the app.
      let zn = null, zp = null, off = false;
      const zoneSync = () => {
        const on = !off && nook.getAttribute('swipe-zone') !== 'off';
        h.toggleAttribute('data-zone', on);
        if (!on) { zn?.dispose(); zn = null; } else if (!zn && !zp) {
          zp = import('./zone.js').then(m => {
            zp = null;
            if (!off && h.hasAttribute('data-zone') && !zn) zn = m.zone(nook, {win, h, origin, busy: () => !!G, cb, classify: (dx, dy, to) => towardAt(nook.position, dx, dy, to)});
          });
        }
      };
      nook.addEventListener('x3-nook-change', zoneSync);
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
        nook.removeEventListener('x3-nook-change', zoneSync);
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

// the sheets (one copy per document)
const OWN_SHEET = /* @__PURE__ */ sheet(CSS);

// Nook's touch layer (lazy; the frame loads it when the device has any coarse pointer and attaches it with
// `nook.use(attach)`). One gesture on each handle element (the floating button or a docked cell), owned
// through `ui.gesture.drag`, so nothing under the finger reacts and the click that follows is swallowed:
//
//   tap                         -> the menu (the frame's own click; screen readers get the same)
//   hold until the ring fills,  -> nook options, on release only; moving after the hold is still a swipe
//     then let go
//   swipe sideways, inward      -> the quick strip above the finger: slot 1 nearest the thumb, the slot
//     (< 35° from horizontal)      under the finger lights up, release runs it; back to the origin cancels
//   swipe up or diagonally      -> the full menu (on release past 80 px, or a flick)
//   rest 150 ms on a choice or  -> its options (choice) or a scrubber (range) above the strip; a range
//     range, then slide up         commits only after a deliberate sideways scrub, with Undo if toasts are loaded
//
// Selection is pure geometry from the handle centre, so a blind flick picks the same slot as a slow drag.
// "Slide up" is measured perpendicular to the swipe's own line (fixed when it locks), so a thumb's rising
// arc never counts (review M1). Everything renders into `nook.root`, in a manual popover (top layer).
import {SHARED, VERSION} from './prefs.js';

/** Thresholds in CSS px / ms (concept §4.2). Exported for tests; tune on devices (D018). */
export const TH = {slop: 10, angle: 35, originR: 26, slotW: 56, minSlotW: 44, above: 92, lift: 60, liftFine: 150,
  dwell: 150, scrubMove: 8, hold: 480, menuCommit: 80, flick: 0.45, pitch: 34, past: 36, hyst: 6, span: 240};
/** Direction-lock distance per swipe sensitivity (the user's pref). */
export const LOCK = {gentle: 26, normal: 16, quick: 10};

/* ---- geometry (DOM-free) ---- */
/** What a locked swipe is: 'strip' (sideways, inward), 'menu' (up or diagonal) or 'void' (outward or down). */
export function classify(dx, dy, inward, angle = TH.angle) {
  const a = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
  return a < angle && dx * inward > 0 ? 'strip' : dy < 0 ? 'menu' : 'void';
}
/** Distance "up" from the swipe's own line `u` (a unit vector): ~0 along a rising arc. */
export function perpLift(dx, dy, u) {
  let nx = u.y, ny = -u.x;
  if (ny > 0) { nx = -nx; ny = -ny; }
  return dx * nx + dy * ny;
}
/** The slot under an inward distance `d`: -1 at the origin or well past the end; `prev` adds hysteresis. */
export function slotAt(d, n, prev = -1, w = TH.slotW) {
  if (d < TH.originR) return -1;
  const i = Math.floor((d - TH.originR) / w);
  if (i >= n) return d > TH.originR + n * w + TH.past ? -1 : n - 1;
  if (prev >= 0 && i !== prev && Math.abs(d - TH.originR - w * Math.max(i, prev)) < TH.hyst) return prev;
  return i;
}

const CSS = `
.ml{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-sm)/1.3 var(--x3-font-ui)}
.ml>*,.op{position:fixed;box-sizing:border-box}
.ml .o,.ml .rg{inline-size:52px;block-size:52px;margin:-26px 0 0 -26px;border-radius:50%;display:grid;place-items:center}
.ml .o{border:2px dashed var(--x3-line-strong);color:var(--x3-fg-muted);background:var(--x3-surface-float);--x3-icon-size:1rem}
.ml .o[data-hot]{border-style:solid;border-color:var(--x3-danger);color:var(--x3-danger-text)}
.ml .rg{border:3px solid var(--x3-accent);opacity:0;transform:scale(.6);transition:opacity var(--x3-duration-2),transform calc(var(--x3-motion-scale,1)*${TH.hold - 120}ms) linear 120ms}
.ml .rg[data-on]{opacity:.5;transform:none}.ml .rg[data-held]{opacity:1}
.ml .s{direction:ltr;display:flex;block-size:56px;margin-block-start:-28px;padding:0 4px;border-radius:var(--x3-radius-full);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.ml .s[data-rev]{flex-direction:row-reverse}
.ml .i{position:relative;flex:none;display:grid;place-items:center;border-radius:var(--x3-radius-full);--x3-icon-size:1.5rem;transition:transform var(--x3-duration-1) var(--x3-ease-standard)}
.ml .i[data-off]{opacity:.4}
.ml .i[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink);transform:translateY(-8px) scale(1.12)}
.ml .i[data-dot]::before,.ml .i[data-more]::after{content:"";position:absolute;inset-block-end:6px;inline-size:5px;block-size:5px;border-radius:50%;background:currentColor}
.ml .i[data-more]::after{inset-block:4px auto;border-radius:1px;transform:rotate(45deg);background:none;border:solid currentColor;border-width:1.5px 0 0 1.5px}
.ml .i[data-armed]::after{border-color:var(--x3-accent-ink);transform:translateY(-3px) rotate(45deg)}
.ml .c,.ml .p{transform:translate(-50%,-100%);padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.ml .p[data-go]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.ml .col,.op{display:flex;flex-direction:column-reverse;gap:2px;padding:var(--x3-space-1);border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.ml .col,.ml .sc{transform:translate(-50%,-100%)}
.ml .col>*,.op button{padding:var(--x3-space-2) var(--x3-space-4);border-radius:var(--x3-radius-2);text-align:center;font:inherit;color:inherit}
.ml .col>[data-cur],.op [aria-pressed=true]{font-weight:600}
.ml .col>[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.ml .sc{inline-size:min(20rem,calc(100vw - 32px));padding:var(--x3-space-3);border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);display:grid;gap:var(--x3-space-1)}
.ml .sc div{display:flex;justify-content:space-between;gap:var(--x3-space-2)}
.ml .sc i{display:block;block-size:4px;border-radius:2px;background:linear-gradient(to right,var(--x3-accent) var(--v),var(--x3-line) 0)}
.ml .sc small{color:var(--x3-fg-muted)}
.op{inset:auto;margin:0;border:0;color:var(--x3-fg);font:var(--x3-text-md)/1.3 var(--x3-font-ui);min-inline-size:9rem}
.op button{border:0;background:var(--x3-surface-2);min-block-size:2.75rem;cursor:pointer}
.op button[aria-pressed=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.op>span{padding:var(--x3-space-1) var(--x3-space-2);color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
`;
const sheets = new WeakMap();
// The package that owns this document (core/popover.js `uiOf`, inlined so this module stays DOM-free to import).
const uiOf = el => el.ownerDocument?.defaultView?.[Symbol.for('@3sln/ui')]?.packages.get(el.ownerDocument) ?? null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* the swipe-sensitivity pref, in nook's shared record (D-pending: frame prefs own it later) */
function readSens(store) {
  try { const d = JSON.parse(store?.getItem(SHARED) ?? 'null'); return d?.v === VERSION && LOCK[d.sensitivity] ? d.sensitivity : 'normal'; } catch { return 'normal'; }
}
function writeSens(store, v) {
  try {
    let d = JSON.parse(store?.getItem(SHARED) ?? 'null');
    if (d?.v !== VERSION || typeof d !== 'object') d = {v: VERSION};
    store?.setItem(SHARED, JSON.stringify({...d, sensitivity: v}));
  } catch { /* blocked */ }
}

export default function attach(nook) {
  const ui = uiOf(nook), win = ui.win, doc = ui.doc, T = s => nook.t(s);
  const store = (() => { try { return win.localStorage; } catch { return null; } })();
  let sens = readSens(store), layer = null, opts = null;
  const offs = [];

  const sheet = sheets.get(doc) ?? (() => { const s = new win.CSSStyleSheet(); s.replaceSync(CSS); sheets.set(doc, s); return s; })();
  const el = (tag, cls, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
  const icon = (key, parent) => { const i = el('x3ui-icon', '', parent); i.setAttribute('key', key); return i; };
  const at = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; return e; };
  function show() {
    const root = nook.root;
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    if (!layer) { layer = el('div', 'ml'); layer.setAttribute('popover', 'manual'); layer.setAttribute('aria-hidden', 'true'); }
    if (layer.parentNode !== root) root.append(layer);
    layer.replaceChildren();
    if (!layer.matches(':popover-open')) layer.showPopover();
    return layer;
  }
  const hide = () => { if (layer?.matches(':popover-open')) layer.hidePopover(); layer?.replaceChildren(); };
  const tick = (G, ms) => { if (G.ptype === 'touch' && win.navigator.userActivation?.hasBeenActive) try { win.navigator.vibrate?.(ms); } catch { /* no haptics */ } };
  const live = sig => !sig.aborted && !!nook.handle;
  const invoke = (s, v, sig) => (live(sig) ? ui.commands.invoke(s.name, v, {source: 'strip'}) : null);
  const fmt = (s, v) => { try { return s.format ? String(s.format(v)) : String(v); } catch { return String(v); } };

  // Nook's own swipe-sensitivity setting (listed in the menu's Nook group).
  // Same shape as P3.3's nook.* surface commands: group Nook, inLayer, unavailable while the nook is off or suspended.
  const off = () => (nook.mode === 'off' ? T('Nook is off') : !nook.handle ? T('Not while a dialog is open') : false);
  offs.push(ui.commands.register({name: 'nook.sensitivity', kind: 'choice', group: () => T('Nook'), label: () => T('Swipe sensitivity'), inLayer: true, disabled: off,
    description: () => T('How far a swipe travels before it counts'),
    options: () => [{value: 'gentle', label: T('Gentle')}, {value: 'normal', label: T('Normal')}, {value: 'quick', label: T('Quick')}],
    value: () => sens, run: v => { sens = LOCK[v] ? v : 'normal'; writeSens(store, sens); }}));
  const onStorage = e => { if (e.key == null || e.key === SHARED) sens = readSens(store); };
  win.addEventListener('storage', onStorage);
  offs.push(() => win.removeEventListener('storage', onStorage));

  /* ---- 3+ option choice released on the strip: tappable options above the handle ---- */
  function closeOpts() { if (opts?.matches(':popover-open')) opts.hidePopover(); }
  function openOpts(s, x, y) {
    closeOpts();
    const ix = nook.interaction(), p = el('div', 'op');
    p.setAttribute('popover', 'auto');
    p.setAttribute('role', 'group');
    p.setAttribute('aria-label', s.label);
    for (const o of s.options) {
      const b = el('button', '', p);
      b.type = 'button';
      b.textContent = o.label ?? String(o.value);
      b.setAttribute('aria-pressed', String(String(o.value) === String(s.value)));
      b.addEventListener('click', () => { closeOpts(); invoke(s, o.value, ix.signal); });
    }
    el('span', '', p).textContent = s.label;
    p.addEventListener('toggle', e => { if (e.newState === 'closed') { p.remove(); ix.end(); if (opts === p) opts = null; } });
    ix.signal.addEventListener('abort', () => p.isConnected && p.hidePopover());
    nook.root.append(p);
    opts = p;
    p.showPopover();
    const r = p.getBoundingClientRect();
    p.style.left = `${clamp(x - r.width / 2, 16, win.innerWidth - r.width - 16)}px`;
    p.style.top = `${Math.max(8, y - r.height)}px`;
  }

  return {
    handle(h) {
      let G = null, swallow = 0;
      const now = () => win.performance.now();

      function end(cancelled) {
        const g = G;
        if (!g) return;
        G = null;
        win.clearTimeout(g.holdT); win.clearTimeout(g.armT);
        if (g.phase === 'strip') endStrip(g, cancelled);
        else if (g.phase === 'menu') { if (!cancelled && !g.back && (g.y0 - g.y >= TH.menuCommit || velocity(g) < -TH.flick) && live(g.ix.signal)) nook.open('menu'); }
        else if ((g.phase === 'pressed' || g.empty) && !cancelled && live(g.ix.signal)) nook.toggle('menu'); // a sloppy tap (moved under the lock)
        hide();
        g.ix.end();
      }
      const velocity = g => { const a = g.samples[0], b = g.samples.at(-1); return (b.y - a.y) / Math.max(1, b.t - a.t); };

      /* ---- strip ---- */
      const center = (g, i) => g.x0 + g.inward * (TH.originR + g.w * (i + 0.5));
      function startStrip(g) {
        g.slots = nook.quick();
        if (!g.slots.length) { g.phase = 'void'; g.empty = true; return; } // no quick items: the menu on release (no dead gesture)
        const n = g.slots.length, room = (g.inward > 0 ? win.innerWidth - g.x0 : g.x0) - TH.originR - 12;
        g.phase = 'strip'; g.mode = 'strip'; g.slot = -1; g.since = now();
        g.w = clamp(room / n, TH.minSlotW, TH.slotW);
        g.sy = Math.max(36, g.y0 - TH.above); // the icon row's centre: above the fingertip and the thumb pad
        const L = show();
        at(el('div', 'o', L), g.x0, g.y0);
        icon('close', L.lastChild);
        const strip = at(el('div', 's', L), Math.min(center(g, 0), center(g, n - 1)) - g.w / 2 - 4, g.sy);
        strip.toggleAttribute('data-rev', g.inward < 0);
        g.els = g.slots.map(s => {
          const i = el('span', 'i', strip);
          i.style.inlineSize = i.style.blockSize = `${g.w}px`;
          icon(s.icon, i);
          i.toggleAttribute('data-off', !s.enabled);
          i.toggleAttribute('data-dot', s.kind === 'toggle' && !!s.checked);
          i.toggleAttribute('data-more', s.kind === 'range' || s.kind === 'choice');
          return i;
        });
        g.cap = el('div', 'c', L);
        tick(g, 6);
        updateStrip(g);
      }
      function caption(g) {
        const s = g.slots[g.slot], c = g.cap;
        c.hidden = g.mode !== 'strip';
        c.replaceChildren(s ? s.label : T('Let go to cancel'));
        let sub = '';
        if (!s) { /* cancel */ } else if (!s.enabled) sub = s.unavailable;
        else if (s.kind === 'toggle') sub = T(s.checked ? 'On' : 'Off');
        else if (s.kind === 'choice' || s.kind === 'range') {
          const cur = s.kind === 'choice' ? s.options.find(o => String(o.value) === String(s.value))?.label : fmt(s, s.value);
          sub = `${cur ?? ''} · ${T(g.armed ? 'Slide up' : 'Rest, then slide up')}`;
        }
        if (sub) el('small', '', c).textContent = sub;
        at(c, clamp(s ? center(g, g.slot) : g.x0, 80, win.innerWidth - 80), g.sy - 34);
      }
      function updateStrip(g) {
        const dx = g.x - g.x0, dy = g.y - g.y0, lift = perpLift(dx, dy, g.u), t = now();
        if (g.mode === 'strip') {
          const i = slotAt(dx * g.inward, g.slots.length, g.slot, g.w);
          if (i !== g.slot) { g.slot = i; g.since = t; if (i >= 0) tick(g, 5); }
          const s = g.slots[g.slot], dwell = t - g.since;
          const expandable = !!s?.enabled && (s.kind === 'choice' || s.kind === 'range');
          g.armed = expandable && dwell >= TH.dwell;
          g.els.forEach((e, k) => { e.toggleAttribute('data-hot', k === g.slot); e.toggleAttribute('data-armed', k === g.slot && g.armed); });
          layer.querySelector('.o').toggleAttribute('data-hot', g.slot < 0);
          caption(g);
          win.clearTimeout(g.armT);
          if (g.armed && lift > TH.lift) return expand(g, s);
          if (expandable && !g.armed) g.armT = win.setTimeout(() => { if (G === g && g.mode === 'strip') updateStrip(g); }, TH.dwell - dwell + 5);
        } else if (lift < TH.lift / 2) { // slid back down: the strip again
          g.mode = 'strip'; g.since = t; g.armed = false; g.panel.remove(); tick(g, 6); updateStrip(g);
        } else if (g.mode === 'choice') {
          const k = clamp(Math.floor((lift - TH.lift) / TH.pitch), 0, g.item.options.length - 1);
          if (k !== g.opt) { g.opt = k; tick(g, 5); }
          [...g.panel.children].forEach((e, j) => e.toggleAttribute('data-hot', j === k));
        } else {
          const s = g.item, fine = lift > TH.liftFine;
          if (fine !== g.fine) { g.fine = fine; g.ax = g.x; g.av = g.v; tick(g, 10); }
          if (Math.abs(g.x - g.sx) > TH.scrubMove) g.scrubbed = true; // a range commits only after a sideways scrub
          const lo = Number(s.min) || 0, hi = Number.isFinite(Number(s.max)) ? Number(s.max) : lo + 100;
          g.v = clamp(g.av + (g.x - g.ax) * g.dir * ((hi - lo) / TH.span) * (fine ? 0.2 : 1), lo, hi);
          if (s.step) g.v = clamp(lo + Math.round((g.v - lo) / s.step) * s.step, lo, hi);
          const [a, b, c] = g.panel.children;
          a.lastChild.textContent = g.scrubbed ? fmt(s, g.v) : T('Slide sideways to adjust');
          b.style.setProperty('--v', `${((g.v - lo) / (hi - lo || 1)) * 100}%`);
          c.textContent = T(fine ? 'Fine' : 'Higher is finer');
        }
      }
      function expand(g, s) {
        g.mode = s.kind; g.item = s; tick(g, 12);
        g.cap.hidden = true;
        const x = clamp(center(g, g.slot), 90, win.innerWidth - 90), y = g.sy - 40;
        if (s.kind === 'choice') {
          g.panel = at(el('div', 'col', layer), x, y);
          g.opt = -1;
          for (const o of s.options) {
            const d = el('div', '', g.panel);
            d.textContent = o.label ?? String(o.value);
            d.toggleAttribute('data-cur', String(o.value) === String(s.value));
          }
        } else {
          g.panel = at(el('div', 'sc', layer), clamp(x, 170, win.innerWidth - 170), y);
          const top = el('div', '', g.panel);
          el('b', '', top).textContent = s.label;
          el('span', '', top);
          el('i', '', g.panel);
          el('small', '', g.panel);
          g.v = g.av = g.v0 = Number(s.value) || 0; g.ax = g.sx = g.x; g.fine = false; g.scrubbed = false;
          g.dir = nook.matches(':dir(rtl)') ? -1 : 1; // the scrubber grows the way the page reads
        }
        updateStrip(g);
      }
      async function endStrip(g, cancelled) {
        const sig = g.ix.signal, s = g.slots[g.slot];
        if (cancelled || !live(sig)) return;
        if (g.mode === 'choice') {
          const o = g.item.options[g.opt];
          if (o && String(o.value) !== String(g.item.value)) invoke(g.item, o.value, sig);
        } else if (g.mode === 'range') {
          if (!g.scrubbed || g.v === g.v0) return; // rested and slid up, but never scrubbed: nothing changes
          const s0 = g.item, v0 = g.v0;
          const r = await invoke(s0, g.v, sig);
          if (r?.ok && ui.toast) ui.toast(`${s0.label}: ${fmt(s0, g.v)}`, {undo: () => ui.commands.invoke(s0.name, v0, {source: 'strip'})});
        } else if (s) {
          const r = await nook.runQuick(g.slot, {source: 'strip', signal: sig});
          if (r?.expand?.kind === 'choice') openOpts(r.expand, center(g, g.slot), g.y0 - 60);
          else if (r?.expand) nook.say(`${s.label}: ${T('Rest on it, then slide up to adjust')}`);
        }
      }

      /* ---- the gesture ---- */
      const drag = ui.gesture.drag(h, {
        threshold: TH.slop,
        onDown(e) {
          if (nook.handle !== h) return;
          closeOpts();
          const r = h.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, ix = nook.interaction();
          G = {ix, ptype: e.pointerType, x0, y0, x: x0, y: y0, ox: e.clientX - x0, oy: e.clientY - y0, phase: 'pressed',
            inward: x0 > win.innerWidth / 2 ? -1 : 1, samples: [{y: y0, t: now()}]};
          const g = G;
          ix.signal.addEventListener('abort', () => { if (G === g) drag.abort(); });
          const ring = at(el('div', 'rg', show()), x0, y0);
          win.requestAnimationFrame(() => ring.toggleAttribute('data-on', G === g && g.phase === 'pressed'));
          g.holdT = win.setTimeout(() => { if (G === g && g.phase === 'pressed') { g.held = true; ring.toggleAttribute('data-held', true); tick(g, 12); } }, TH.hold);
        },
        onMove(e) {
          const g = G;
          if (!g) return;
          if (g.phase === 'pressed' && !g.moved) { g.moved = true; g.held = false; win.clearTimeout(g.holdT); hide(); } // past the slop: never a hold
          g.x = e.clientX - g.ox; g.y = e.clientY - g.oy;
          g.samples.push({y: g.y, t: now()}); if (g.samples.length > 6) g.samples.shift();
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy);
          if (g.phase === 'pressed' && d >= LOCK[sens]) {
            g.u = {x: dx / d, y: dy / d};
            g.phase = classify(dx, dy, g.inward);
            if (g.phase === 'strip') startStrip(g);
            else if (g.phase === 'menu') g.pill = el('div', 'p', show());
          }
          if (g.phase === 'strip') updateStrip(g);
          else if (g.phase === 'menu') {
            g.back = d < TH.originR;
            const go = !g.back && g.y0 - g.y >= TH.menuCommit;
            g.pill.textContent = g.back ? T('Let go to cancel') : T('Everything here');
            g.pill.toggleAttribute('data-go', go);
            at(g.pill, clamp(g.x, 80, win.innerWidth - 80), Math.max(48, g.y - 60));
          }
        },
        // a claimed release is never a click (core's guard listens on its own window; this one works in frames too)
        onEnd() { swallow = now(); end(false); },
        onCancel() { swallow = now(); end(true); },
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
      return () => {
        drag();
        h.removeEventListener('click', click, true);
        h.removeEventListener('contextmenu', menu, true);
        if (G) end(true);
      };
    },
    dispose() {
      offs.splice(0).forEach(f => f());
      closeOpts();
      hide();
      layer?.remove();
      try { nook.root.adoptedStyleSheets = nook.root.adoptedStyleSheets.filter(s => s !== sheet); } catch { /* gone */ }
    },
  };
}

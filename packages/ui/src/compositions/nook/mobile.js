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
//   release on an item that     -> its tap presentation (present.js): options replacing the strip, a panel
//     asks (choice, range, params)  above the nook, or the menu asking in its field
//   rest on it (FAST.dwell),    -> its drag presentation (fields `drag`): options above the finger and away from
//     then slide up (FAST.lift)    the thumb, picked by travel from there; release commits, back down cancels.
//                                  Without a drag control, release opens the tap presentation
//
// Strip selection is pure geometry from the handle centre, so a blind flick picks the same slot as a slow drag.
// "Slide up" is measured perpendicular to the swipe's own line (fixed when it locks), so a thumb's rising
// arc never counts (review M1). Everything renders into `nook.root`, in a manual popover (top layer).
// With `nook.trace = true`, each step fires `x3ui-nook-trace` on the frame (what the recogniser decided).
import {sheet} from '../../internal/driver.js';
import {FAST, paramsOf, read} from '../fields/schema.js';
import {provideFast} from '../fields/fast.js';

/** Recogniser thresholds in CSS px / ms (concept §4.2). The fast paths' own are `FAST` in @3sln/ui/fields. */
export const TH = {slop: 10, angle: 35, originR: 26, slotW: 56, minSlotW: 44, above: 92, hold: 480, menuCommit: 80, flick: 0.45, past: 36, hyst: 6};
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
.handle[data-kb]{display:none}
.ml{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-sm)/1.3 var(--x3-font-ui)}
.ml>*{position:fixed;box-sizing:border-box}
.ml .o,.ml .rg{inline-size:52px;block-size:52px;margin:-26px 0 0 -26px;border-radius:50%;display:grid;place-items:center}
.ml .o{border:2px dashed var(--x3-line-strong);color:var(--x3-fg-muted);background:var(--x3-surface-float);--x3-icon-size:1rem}
.ml .o[data-hot]{border-style:solid;border-color:var(--x3-danger);color:var(--x3-danger-text)}
.ml .rg{border:3px solid var(--x3-accent);opacity:0;transform:scale(.6);transition:opacity var(--x3-duration-2),transform calc(var(--x3-motion-scale,1)*${TH.hold - 120}ms) linear 120ms}
.ml .rg[data-on]{opacity:.5;transform:none}.ml .rg[data-held]{opacity:1}
.ml .s{direction:ltr;display:flex;block-size:56px;margin-block-start:-28px;padding:0 4px;border-radius:var(--x3-radius-full);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.ml .s[data-rev]{flex-direction:row-reverse}
.ml .s[data-dim]{opacity:.35}
.ml .i{position:relative;flex:none;display:grid;place-items:center;border-radius:var(--x3-radius-full);--x3-icon-size:1.5rem;transition:transform var(--x3-duration-1) var(--x3-ease-standard)}
.ml .i[data-off]{opacity:.4}
.ml .i[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink);transform:translateY(-8px) scale(1.12)}
.ml .i[data-dot]::before,.ml .i[data-more]::after{content:"";position:absolute;inset-block-end:6px;inline-size:5px;block-size:5px;border-radius:50%;background:currentColor}
.ml .i[data-more]::after{inset-block:4px auto;border-radius:1px;transform:rotate(45deg);background:none;border:solid currentColor;border-width:1.5px 0 0 1.5px}
.ml .i[data-armed]::after{border-color:var(--x3-accent-ink);transform:translateY(-3px) rotate(45deg)}
.ml .c,.ml .p{transform:translate(-50%,-100%);padding:var(--x3-space-1) var(--x3-space-3);border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);text-align:center;white-space:nowrap}
.ml .c small{display:block;color:var(--x3-fg-inverse-muted)}
.ml .p[data-go]{background:var(--x3-accent);color:var(--x3-accent-ink)}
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
  const tick = (G, ms) => { if (G.ptype === 'touch' && nook.prefs.haptics && win.navigator.userActivation?.hasBeenActive) try { win.navigator.vibrate?.(ms); } catch { /* no haptics */ } };
  const live = sig => !sig.aborted && !!nook.handle;
  const invoke = (s, v, sig) => (live(sig) ? nook.commands.invoke(s.name, v, {source: 'strip'}) : null);
  const fmt = (s, v) => { try { return s.format ? String(s.format(v)) : String(v); } catch { return String(v); } };
  // the lab's gesture trace: what the recogniser decided, as events on the frame (only while `nook.trace` is set)
  const trace = (g, d) => { if (nook.trace) nook.dispatchEvent(new win.CustomEvent('x3ui-nook-trace', {detail: {x: g.x, y: g.y, x0: g.x0, y0: g.y0, phase: g.phase, mode: g.mode, slot: g.slot, ...d}})); };
  const present = (s, x, y) => import('./present.js').then(m => m.present(nook, s, {ui, input: 'touch-tap', at: {x, y}}));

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
        if (g.phase === 'strip') endStrip(g, cancelled);
        else if (g.phase === 'menu') {
          const go = !cancelled && !g.back && (g.y0 - g.y >= TH.menuCommit || velocity(g) < -TH.flick) && live(g.ix.signal);
          trace(g, {end: go ? 'menu' : 'cancel'});
          if (go) nook.open('menu');
        } else if ((g.phase === 'pressed' || g.empty) && !cancelled && live(g.ix.signal)) nook.toggle('menu'); // a sloppy tap (moved under the lock)
        hide();
        g.ix.end();
      }
      const velocity = g => { const a = g.samples[0], b = g.samples.at(-1); return (b.y - a.y) / Math.max(1, b.t - a.t); };

      /* ---- strip ---- */
      const center = (g, i) => g.x0 + g.inward * (TH.originR + g.w * (i + 0.5));
      // an item that asks: a choice, a range, or a command with params (a toggle flips, a 2-option choice too)
      const asks = s => !!s?.enabled && s.kind !== 'toggle' && (s.kind !== 'choice' || s.options.length > 2) && paramsOf(s).length > 0;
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
        g.strip = at(el('div', 's', L), Math.min(center(g, 0), center(g, n - 1)) - g.w / 2 - 4, g.sy);
        g.strip.toggleAttribute('data-rev', g.inward < 0);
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
      function caption(g, text, sub, x, y) {
        const c = g.cap;
        c.hidden = !text;
        c.replaceChildren(text ?? '');
        if (sub) el('small', '', c).textContent = sub;
        at(c, clamp(x, 80, win.innerWidth - 80), y);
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
        caption(g, s ? s.label : T('Let go to cancel'), sub, s ? center(g, g.slot) : g.x0, g.sy - 34);
      }
      function updateStrip(g) {
        const dx = g.x - g.x0, dy = g.y - g.y0, lift = perpLift(dx, dy, g.u), t = now();
        if (g.mode === 'strip') {
          const i = slotAt(dx * g.inward, g.slots.length, g.slot, g.w);
          if (i !== g.slot) { g.slot = i; g.since = t; if (i >= 0) tick(g, 5); }
          const s = g.slots[g.slot], dwell = t - g.since, expandable = asks(s);
          g.armed = expandable && dwell >= FAST.dwell;
          g.els.forEach((e, k) => { e.toggleAttribute('data-hot', k === g.slot); e.toggleAttribute('data-armed', k === g.slot && g.armed); });
          layer.querySelector('.o').toggleAttribute('data-hot', g.slot < 0);
          stripCaption(g);
          win.clearTimeout(g.armT);
          if (g.armed && lift > FAST.lift) return expand(g, s);
          if (expandable && !g.armed) g.armT = win.setTimeout(() => { if (G === g && g.mode === 'strip') updateStrip(g); }, FAST.dwell - dwell + 5);
        } else if (lift < FAST.lift / 2) { // slid back down: the strip again
          g.mode = 'strip'; g.since = t; g.armed = false; g.ctl?.remove(); g.ctl = null; g.strip.removeAttribute('data-dim'); tick(g, 6); updateStrip(g);
        } else if (g.ctl) {
          g.ctl.move(g.x, g.y);
        } else caption(g, g.item.label, T('Let go to choose'), g.x, g.y - FAST.callout);
      }
      // Rest, then slide up: the item's drag presentation starts here, where the finger is now.
      function expand(g, s) {
        const fs = paramsOf(s), f = fs[0], cur = s.params ? read(f.default) : s.value;
        const p = fs.length === 1 ? fl.presentation(f, {surface: 'nook', input: 'touch-drag'}) : 'panel';
        g.mode = 'drag'; g.item = s; g.commit = undefined; tick(g, 12);
        g.strip.toggleAttribute('data-dim', true);
        g.ctl = p === 'drag' && fl.control(f, {presentation: 'drag', surface: 'nook', input: 'touch-drag', cell: cur, signal: g.ix.signal,
          origin: {x: g.x, y: g.y}, side: nook.prefs.hand === 'left' ? 1 : -1, tick: () => tick(g, 5), set: v => { g.commit = s.params ? {[f.id]: v} : v; }});
        if (g.ctl) { layer.append(g.ctl); g.cap.hidden = true; }
        trace(g, {expand: p});
        updateStrip(g);
      }
      async function endStrip(g, cancelled) {
        const sig = g.ix.signal, s = g.slots[g.slot];
        if (cancelled || !live(sig)) return trace(g, {end: 'cancel'});
        if (g.mode === 'drag') {
          if (!g.ctl) { trace(g, {end: 'open'}); return present(g.item, g.x, g.sy + 28); } // no drag control: its tap presentation
          g.ctl.end(true);
          const s0 = g.item, v = g.commit, v0 = s0.value;
          trace(g, {end: v === undefined ? 'cancel' : 'commit', value: v});
          if (v === undefined) return;
          const r = await invoke(s0, v, sig);
          if (r?.ok && s0.kind === 'range') nook.say(`${s0.label}: ${fmt(s0, v)}`, {undo: () => nook.commands.invoke(s0.name, v0, {source: 'strip'})});
        } else if (s) {
          trace(g, {end: asks(s) ? 'open' : 'run'});
          const r = await nook.runQuick(g.slot, {source: 'strip', signal: sig});
          if (r?.expand) present(r.expand, center(g, g.slot), g.sy + 28);
        } else trace(g, {end: 'cancel'});
      }

      /* ---- the gesture ---- */
      const drag = ui.gesture.drag(h, {
        threshold: TH.slop,
        onDown(e) {
          if (nook.handle !== h) return;
          const r = h.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, ix = nook.interaction();
          G = {ix, ptype: e.pointerType, x0, y0, x: x0, y: y0, ox: e.clientX - x0, oy: e.clientY - y0, phase: 'pressed',
            inward: x0 > win.innerWidth / 2 ? -1 : 1, samples: [{y: y0, t: now()}]};
          const g = G;
          ix.signal.addEventListener('abort', () => { if (G === g) drag.abort(); });
          const ring = at(el('div', 'rg', show()), x0, y0);
          win.requestAnimationFrame(() => ring.toggleAttribute('data-on', G === g && g.phase === 'pressed'));
          g.holdT = win.setTimeout(() => { if (G === g && g.phase === 'pressed') { g.held = true; ring.toggleAttribute('data-held', true); tick(g, 12); } }, TH.hold);
          trace(g, {});
        },
        onMove(e) {
          const g = G;
          if (!g) return;
          if (g.phase === 'pressed' && !g.moved) { g.moved = true; g.held = false; win.clearTimeout(g.holdT); hide(); } // past the slop: never a hold
          g.x = e.clientX - g.ox; g.y = e.clientY - g.oy;
          g.samples.push({y: g.y, t: now()}); if (g.samples.length > 6) g.samples.shift();
          const dx = g.x - g.x0, dy = g.y - g.y0, d = Math.hypot(dx, dy);
          if (g.phase === 'pressed' && d >= (LOCK[nook.prefs.sensitivity] ?? LOCK.normal)) {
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
          trace(g, {lift: g.u ? perpLift(dx, dy, g.u) : 0, armed: !!g.armed, target: g.ctl?.target, value: g.ctl?.value});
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
      return () => {
        drag();
        h.removeEventListener('click', click, true);
        h.removeEventListener('contextmenu', menu, true);
        if (G) end(true);
      };
    },
    dispose() {
      offs.splice(0).forEach(f => f());
      hide();
      layer?.remove();
      try { nook.root.adoptedStyleSheets = nook.root.adoptedStyleSheets.filter(s => !css.includes(s)); } catch { /* gone */ }
    },
  };
}

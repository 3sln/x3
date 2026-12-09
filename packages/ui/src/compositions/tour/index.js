// @3sln/ui/tour: guided tours. `tour(ui, {id, steps, persist, onEnd})` returns a tour you start, step through and stop.
// A step spotlights targets (a dimmed backdrop with holes the person can still use), explains them in a callout and
// can draw arrows, rings, labels and a finger gesture over the page. Everything renders in a lease on the shared top
// overlay (`@3sln/ui/overlay`), so it sits above popovers, menus and modals. See deck/tour.md.
import {sheet} from '../../internal/driver.js';
import {overlay} from '../../internal/overlay.js';
import {place} from '../../core/place.js';
import {deepActive} from '../../core/popover.js';
import {focusTo} from '../../core/focus.js';
import {grow, holePath, edgePoint, curve, head, clearSpot, fitSpot} from './geometry.js';

export const TOUR_CSS = `
.x3tour-dim{position:fixed;inset:0;pointer-events:auto;overscroll-behavior:contain;background:var(--x3ui-tour-dim,var(--x3-scrim))}
.x3tour-dim[data-pane]{inset:auto}
.x3tour-hud{position:fixed;inset:0;pointer-events:none;color:var(--x3ui-tour-accent,var(--x3-accent-graphic))}
.x3tour-hole,.x3tour-ring{position:fixed;box-sizing:border-box;border:2px solid currentColor;pointer-events:none}
.x3tour-ring{border-style:dashed}
.x3tour-arrow,.x3tour-trail{position:fixed;inset:0;inline-size:100%;block-size:100%;overflow:visible;pointer-events:none;
  fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 1px var(--x3-bg))}
.x3tour-trail{stroke-width:2;stroke-dasharray:2 6;opacity:.8}
.x3tour-label{position:fixed;max-inline-size:min(16rem,calc(100vw - 1rem));padding:var(--x3-space-1) var(--x3-space-2);border-radius:var(--x3-radius-2);
  background:var(--x3-surface-float);color:var(--x3-fg);border:1px solid var(--x3-line);box-shadow:var(--x3-elevation-float);
  font:var(--x3-weight-strong) var(--x3-text-sm)/1.35 var(--x3-font-ui);overflow-wrap:anywhere;pointer-events:none}
.x3tour-finger{position:fixed;inset:0 auto auto 0;inline-size:2rem;block-size:2rem;margin:-1rem 0 0 -1rem;border-radius:50%;box-sizing:border-box;
  background:var(--x3-accent-soft);border:2px solid currentColor;box-shadow:var(--x3-elevation-float);pointer-events:none}
.x3tour-callout{position:fixed;box-sizing:border-box;display:grid;grid:"l" minmax(0,1fr) "f" auto/minmax(0,1fr);gap:0 var(--x3-space-2);
  inline-size:max-content;max-inline-size:min(var(--x3ui-tour-width,18rem),calc(100vw - 1rem));max-block-size:calc(100dvh - 1rem);padding:var(--x3-space-1) var(--x3-space-1) var(--x3-space-1) var(--x3-space-3);
  pointer-events:auto;color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);filter:drop-shadow(0 1px 2px rgb(0 0 0/.12)) drop-shadow(0 6px 12px rgb(0 0 0/.16));
  font:var(--x3-weight-regular) var(--x3-text-md)/1.4 var(--x3-font-ui);animation:x3tour-in var(--x3-duration-3) var(--x3-ease-enter)}
.x3tour-callout:focus{outline:none}
.x3tour-line{grid-area:l;overflow:auto;overflow-wrap:anywhere;padding:.3rem var(--x3-space-2) 0 0}
.x3tour-line b{margin-inline-end:.3em}
.x3tour-callout button{--x3-control-h:2rem}
.x3tour-foot{grid-area:f;display:flex;align-items:center;gap:var(--x3-space-2)}
.x3tour-foot [part=skip]{margin-inline-start:auto}
.x3tour-dots{display:flex;gap:4px}.x3tour-dots i{inline-size:6px;block-size:6px;border-radius:50%;background:var(--x3-line-strong)}.x3tour-dots [data-on]{background:var(--x3-accent-graphic)}
[data-compact=bar]{grid:"l f" auto/minmax(0,1fr) auto;align-items:center}[data-compact] [part=skip]{font-size:0}[data-compact] [part=skip]::before{content:attr(data-short);font-size:var(--x3-text-md)}[data-compact] .x3tour-dots{min-inline-size:0;overflow:hidden}[data-compact=bar] .x3tour-dots{display:none}
[data-compact=bar]:not([data-open]) .x3tour-line{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.x3tour-callout[data-side]::before{content:"";position:absolute;inline-size:12px;block-size:12px;box-sizing:border-box;background:inherit;border:0 solid CanvasText;left:var(--x3-tail);top:0;transform:translate(-50%,-50%) rotate(45deg)}.x3tour-callout[data-side=t]::before{top:100%}
@keyframes x3tour-in{from{opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
@media (prefers-reduced-motion:reduce){.x3tour-callout{animation:none}}
@media (forced-colors:active){
  .x3tour-dim{forced-color-adjust:none;background:CanvasText;opacity:.5}
  .x3tour-hud{color:Highlight}
  .x3tour-arrow,.x3tour-trail{filter:none}
  .x3tour-finger{background:Canvas}
  .x3tour-label,.x3tour-callout{background:Canvas;color:CanvasText;border-color:CanvasText;box-shadow:none}
  .x3tour-callout{border:1px solid;filter:none}.x3tour-dots{forced-color-adjust:none}.x3tour-dots i{background:GrayText}.x3tour-dots [data-on]{background:Highlight}
  [data-side=t]::before{border-width:0 1px 1px 0}[data-side=b]::before{border-width:1px 0 0 1px}
}
`;

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),summary,[tabindex]:not([tabindex="-1"])';
const SVG = 'http://www.w3.org/2000/svg';
const PATHS = 'path(evenodd, "M0 0H1V1Z")';
let uid = 0;

/**
 * A guided tour. Options: `id` (names the tour; the key of "seen"), `steps`, `persist` (true: remember in localStorage under the
 * app's key, or `{read(): boolean, write(seen: boolean)}`), `onEnd(reason)`, `escape` ('skip' | 'back' | false), `wait` (ms a step
 * waits for its targets; default 3000), `missing` ('skip' the step | 'end' the tour), `backdrop` ('auto' | 'path' | 'panes').
 */
export function tour(ui, options = {}) {
  const {doc, win} = ui;
  const {id = '', steps = [], persist = false, onEnd, escape = 'skip', wait = 3000, missing = 'skip', backdrop = 'auto'} = options;
  const key = `x3ui:v1:app:${ui.app}:tour:${id}`;
  const store = persist && typeof persist === 'object' ? persist : {
    read() { try { return win.localStorage.getItem(key) === '1'; } catch { return false; } },
    write(v) { try { v ? win.localStorage.setItem(key, '1') : win.localStorage.removeItem(key); } catch { /* blocked: seen lasts for the page */ } },
  };
  let seen = false, live = null;
  const T = (el, f) => String(ui.i18n.text(el, f, 'x3ui.tour'));
  const call = (fn, ...args) => { try { return fn?.(...args); } catch (e) { console.error('x3ui tour:', e); } };

  // ---- targets: an element, a selector, a function answering either, `{rect}` or a point `{x, y}`
  const toRect = r => ({left: r.left, top: r.top, right: r.right ?? r.left + r.width, bottom: r.bottom ?? r.top + r.height});
  /** `{rect, el?}` for a target now, or null while it is absent or has no box. */
  function measure(t) {
    let v = typeof t === 'function' ? call(t) : t;
    if (typeof v === 'string') v = doc.querySelector(v);
    if (!v) return null;
    if (typeof v.nodeType !== 'number') {
      if (v.rect !== undefined) { const r = typeof v.rect === 'function' ? v.rect() : v.rect; return r ? {rect: toRect(r)} : null; }
      return typeof v.x === 'number' ? {rect: {left: v.x, top: v.y, right: v.x, bottom: v.y}} : null;
    }
    if (!v.isConnected) return null;
    const r = v.getBoundingClientRect();
    return r.width || r.height ? {rect: toRect(r), el: v} : null;
  }
  const centre = r => ({x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2});
  const holesOf = s => s.holes ?? (s.target != null && s.hole !== false ? [s.target] : []);
  const required = s => [...(s.target != null ? [s.target] : []), ...holesOf(s)];
  const nameOf = el => {
    const by = el.getAttribute?.('aria-labelledby')?.split(/\s+/).map(i => doc.getElementById(i)?.textContent).join(' ');
    return (el.getAttribute?.('aria-label') || by || el.getAttribute?.('title') || el.textContent || el.getAttribute?.('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  };
  const motionOk = () => !win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // ---- which step: skips steps whose `when()` is false, in the direction of travel
  function pick(i, dir) {
    for (; i >= 0 && i < steps.length; i += dir) if (!steps[i].when || call(steps[i].when) !== false) return i;
    if (dir < 0) return pick(0, 1);
    return steps.length;
  }

  // ---- the view: built when a tour starts, dropped when it ends
  function open() {
    const lease = overlay(ui).lease({label: 'tour', order: 100});
    const host = doc.createElement('div'); // a shadow root keeps the page's CSS out and exposes ::part() hooks
    host.setAttribute('data-x3-tour', '');
    host.setAttribute('data-x3-keep-open', ''); // the backdrop and callout never close the popovers and menus a step spotlights
    host.style.display = 'contents';
    const shadow = host.attachShadow({mode: 'open'});
    shadow.adoptedStyleSheets = [...ui.css.shadow, sheet(ui, TOUR_CSS)];
    lease.root.append(host);
    const el = (tag, cls, part, ns) => {
      const e = ns ? doc.createElementNS(SVG, tag) : doc.createElement(tag);
      if (cls) e.setAttribute('class', cls);
      if (part) e.setAttribute('part', part);
      return e;
    };
    const panes = backdrop === 'panes' || (backdrop === 'auto' && !win.CSS?.supports?.('clip-path', PATHS));
    const dims = panes ? [0, 1, 2, 3].map(() => { const d = el('div', 'x3tour-dim', 'backdrop'); d.dataset.pane = ''; return d; }) : [el('div', 'x3tour-dim', 'backdrop')];
    const hud = el('div', 'x3tour-hud');
    hud.setAttribute('aria-hidden', 'true');
    const n = uid++;
    const callout = el('div', 'x3tour-callout', 'callout');
    callout.id = `x3tour-${n}`;
    callout.setAttribute('role', 'dialog');
    callout.tabIndex = -1;
    callout.hidden = true;
    // one line (a bold title, if any, then the text); under it the progress dots, Skip tour (plain text) and, on a step the person reads, Got it
    const line = el('div', 'x3tour-line'), title = el('b', '', 'title'), textEl = el('span', '', 'text'), nameEl = el('span', 'x3-sr-only');
    title.id = `${callout.id}-t`; textEl.id = `${callout.id}-b`; nameEl.id = `${callout.id}-n`;
    line.append(title, textEl, nameEl);
    const btn = (cls, part) => { const b = el('button', cls, part); b.type = 'button'; return b; };
    const bSkip = btn('x3-plain', 'skip'), bNext = btn('x3-primary', 'next'), dots = el('span', 'x3tour-dots', 'dots'), foot = el('div', 'x3tour-foot', 'actions');
    dots.setAttribute('aria-hidden', 'true');
    foot.append(dots, bSkip, bNext);
    callout.append(line, foot);
    const status = el('p', 'x3-sr-only');
    status.setAttribute('role', 'status');
    shadow.append(...dims, hud, callout, status);
    return {lease, dims, hud, callout, line, title, textEl, nameEl, dots, foot, bSkip, bNext, status, panes, el};
  }

  const last = new WeakMap();
  const css = (e, o) => { let m = last.get(e); if (!m) last.set(e, m = {}); for (const k in o) if (m[k] !== o[k]) { m[k] = o[k]; e.style[k] = o[k]; } };
  const attr = (e, k, v) => { let m = last.get(e); if (!m) last.set(e, m = {}); if (m[k] !== v) { m[k] = v; e.setAttribute(k, v); } };
  const px = v => `${Math.round(v * 10) / 10}px`;
  const box = (e, r) => css(e, {left: px(r.left), top: px(r.top), width: px(r.right - r.left), height: px(r.bottom - r.top)});

  // ---- annotations: arrows, rings, free labels and a finger; each repaints from live rects on every sync
  function annotate(L, spec) {
    const {el, hud} = L.v;
    const type = spec.type ?? (spec.from != null || spec.to != null ? 'arrow' : spec.text != null && spec.target != null ? 'label' : spec.gesture != null ? 'gesture' : 'ring');
    const made = [];
    const add = (e, parent = hud) => { parent.append(e); made.push(e); return e; };
    const labelOf = text => { const e = add(el('div', 'x3tour-label', 'label')); e.textContent = typeof text === 'function' ? call(text) : text; return e; };
    const stand = (lab, p, normal, vp) => { // the label beside a point, on the side `normal` faces, kept in view
      const w = lab.offsetWidth, h = lab.offsetHeight, off = 8 + (Math.abs(normal.x) * w + Math.abs(normal.y) * h) / 2;
      const x = Math.max(vp.x + 4, Math.min(vp.x + vp.w - w - 4, p.x + normal.x * off - w / 2)), y = Math.max(vp.y + 4, Math.min(vp.y + vp.h - h - 4, p.y + normal.y * off - h / 2));
      css(lab, {left: px(x), top: px(y)});
    };
    if (type === 'ring') {
      const ring = add(el('div', 'x3tour-ring', 'ring'));
      return {made, update() {
        const t = measure(spec.target);
        ring.hidden = !t;
        if (t) { box(ring, grow(t.rect, spec.padding ?? 6)); css(ring, {borderRadius: px(spec.radius ?? 8)}); }
      }};
    }
    if (type === 'label') {
      const lab = labelOf(spec.text);
      return {made, update(vp) {
        const t = measure(spec.target);
        lab.hidden = !t;
        if (!t) return;
        const side = String(spec.placement ?? 'top').split('-')[0];
        const r = grow(t.rect, spec.padding ?? 6), c = centre(r);
        const dir = {top: {x: 0, y: -1}, bottom: {x: 0, y: 1}, left: {x: -1, y: 0}, right: {x: 1, y: 0}, start: {x: L.rtl ? 1 : -1, y: 0}, end: {x: L.rtl ? -1 : 1, y: 0}}[side] ?? {x: 0, y: -1};
        stand(lab, {x: dir.x ? (dir.x < 0 ? r.left : r.right) : c.x, y: dir.y ? (dir.y < 0 ? r.top : r.bottom) : c.y}, dir, vp);
      }};
    }
    if (type === 'gesture') {
      const g = spec.gesture === true ? {} : spec.gesture, from = g.from ?? spec.target ?? spec.from, to = g.to ?? spec.to;
      const trail = add(el('svg', 'x3tour-trail', 'trail', true)), line = el('path', '', '', true);
      trail.append(line);
      const finger = add(el('div', 'x3tour-finger', 'finger'));
      let anim = null, was = '';
      return {made, update() {
        const a = measure(from), b = to != null ? measure(to) : a;
        trail.hidden = finger.hidden = !a || !b;
        if (!a || !b) return;
        const p = centre(a.rect), q = centre(b.rect), moving = to != null;
        attr(line, 'd', moving ? `M${p.x} ${p.y}L${q.x} ${q.y}` : '');
        const frames = moving ? [
          {transform: `translate(${p.x}px,${p.y}px) scale(1)`, opacity: 0}, {transform: `translate(${p.x}px,${p.y}px) scale(1)`, opacity: 1, offset: .15},
          {transform: `translate(${q.x}px,${q.y}px) scale(1)`, opacity: 1, offset: .7}, {transform: `translate(${q.x}px,${q.y}px) scale(.8)`, opacity: 1, offset: .85},
          {transform: `translate(${q.x}px,${q.y}px) scale(.8)`, opacity: 0}] : [
          {transform: `translate(${p.x}px,${p.y}px) scale(1.2)`, opacity: 0}, {transform: `translate(${p.x}px,${p.y}px) scale(1)`, opacity: 1, offset: .3},
          {transform: `translate(${p.x}px,${p.y}px) scale(.8)`, opacity: 1, offset: .55}, {transform: `translate(${p.x}px,${p.y}px) scale(1.2)`, opacity: 0}];
        const still = !motionOk() || !finger.animate;
        const s = JSON.stringify([frames, still]);
        if (s === was) return;
        was = s;
        if (still) { anim?.cancel(); anim = null; css(finger, {transform: `translate(${q.x}px,${q.y}px)`, opacity: '1'}); return; }
        if (anim?.effect?.setKeyframes) anim.effect.setKeyframes(frames);
        else { anim?.cancel(); anim = finger.animate(frames, {duration: 1800, iterations: Infinity}); }
      }};
    }
    // an arrow from one target or point to another
    const svg = add(el('svg', 'x3tour-arrow', 'arrow', true)), line = el('path', '', '', true), tip = el('path', '', '', true);
    svg.append(line, tip);
    const lab = spec.label != null ? labelOf(spec.label) : null;
    let drawn = false;
    return {made, update(vp) {
      const a = measure(spec.from), b = measure(spec.to);
      svg.hidden = !a || !b;
      if (lab) lab.hidden = svg.hidden;
      if (!a || !b) return;
      const ca = centre(a.rect), cb = centre(b.rect), gap = spec.gap ?? 6;
      const c = curve(edgePoint(a.rect, cb, gap), edgePoint(b.rect, ca, gap), (spec.bend ?? 0.25) * (L.rtl ? -1 : 1));
      const end = edgePoint(b.rect, ca, gap);
      attr(line, 'd', c.d);
      attr(tip, 'd', head(end, c.angle));
      if (lab) stand(lab, c.mid, c.normal, vp);
      if (!drawn && spec.draw !== false && motionOk() && line.animate && line.getTotalLength) {
        drawn = true;
        const len = line.getTotalLength(), d = {duration: 500, easing: 'ease-out'};
        line.animate([{strokeDasharray: `${len} ${len}`, strokeDashoffset: len}, {strokeDasharray: `${len} ${len}`, strokeDashoffset: 0}], d);
        tip.animate([{opacity: 0}, {opacity: 0, offset: .8}, {opacity: 1}], d);
      }
      drawn = true;
    }};
  }

  // ---- one frame of the view: backdrop, rings, annotations and callout from the live rects
  function sync() {
    const L = live, s = L?.step;
    if (!L || !s) return;
    const {v} = L, vw = win.innerWidth, vh = win.innerHeight, vp = place.visibleRect(win);
    L.rtl = win.getComputedStyle(v.hud).direction === 'rtl';
    const pad = s.padding ?? 6;
    const holes = [], els = [];
    if (!L.waiting) for (const t of holesOf(s)) {
      const m = measure(t);
      if (!m) continue;
      const r = grow(m.rect, pad);
      let radius = 8;
      if (m.el) { const br = parseFloat(win.getComputedStyle(m.el).borderTopLeftRadius); radius = (br || 0) + pad; if (br > 0 && m.el.offsetWidth && br >= m.el.offsetWidth / 2) radius = 999; }
      holes.push({...r, radius});
      if (m.el) els.push(m.el);
    }
    L.holeEls = s.inert ? [] : els; // `inert`: a spotlight only, the holes show the page but pass nothing through
    // the backdrop: one clipped element, or four panes around a single rectangular hole
    if (!v.panes) css(v.dims[0], {clipPath: `path(evenodd, "${holePath(vw, vh, holes)}")`});
    else {
      const u = holes.length ? {left: Math.min(...holes.map(h => h.left)), top: Math.min(...holes.map(h => h.top)), right: Math.max(...holes.map(h => h.right)), bottom: Math.max(...holes.map(h => h.bottom))} : null;
      const R = u ? [{left: 0, top: 0, right: vw, bottom: u.top}, {left: 0, top: u.bottom, right: vw, bottom: vh}, {left: 0, top: u.top, right: u.left, bottom: u.bottom}, {left: u.right, top: u.top, right: vw, bottom: u.bottom}] : [{left: 0, top: 0, right: vw, bottom: vh}];
      v.dims.forEach((d, i) => { d.hidden = !R[i]; if (R[i]) box(d, {left: R[i].left, top: R[i].top, right: Math.max(R[i].left, R[i].right), bottom: Math.max(R[i].top, R[i].bottom)}); });
    }
    while (L.rings.length < holes.length) { const r = v.el('div', 'x3tour-hole', 'hole'); v.hud.append(r); L.rings.push(r); }
    L.rings.forEach((r, i) => { r.hidden = !holes[i]; if (holes[i]) { box(r, holes[i]); css(r, {borderRadius: px(holes[i].radius), pointerEvents: s.inert ? 'auto' : ''}); } });
    for (const a of L.ann) a.update(vp);
    // the callout: beside the target (or its hole), else centred
    if (v.callout.hidden) return;
    const t = s.target != null && measure(s.target);
    const anchor = t ? grow(t.rect, pad) : holes[0] ?? null;
    // clear of what the step shows: its holes, its target and whatever it says to `avoid` (a gesture's path, an open list, the nook's
    // surfaces: an element, a rect, or a function answering one or several); a step with `far` (a target, usually the nook) takes the half
    // of the screen away from it. Else the placement below stands unless it covers one.
    const listed = list => [].concat(list ?? []).flatMap(a => [].concat((typeof a === 'function' ? call(a) : a) ?? []).flatMap(x => { const m = measure(x); return m ? [m.rect] : []; }));
    const avoid = listed(s.avoid), obstacles = [...holes, ...(t ? [anchor] : []), ...avoid], least = s.reserve ? [...listed(s.reserve), ...avoid] : null; // `reserve`: all a target needs left uncovered when its room is too small for a card
    const fm = s.far != null && measure(s.far);
    const prefer = fm ? (centre(fm.rect).y > vp.y + vp.h / 2 ? 'top' : 'bottom') : null;
    // placing it costs a layout: only when something it depends on changed
    const key = JSON.stringify([vp.x, vp.y, vp.w, vp.h, L.rtl, L.i, L.open, anchor, obstacles, least, prefer, v.callout.textContent.length, win.getComputedStyle(v.callout).fontSize]);
    if (key === L.placed) return;
    L.placed = key;
    const hit = (r, obs) => obs.some(o => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom);
    // its natural size, then the first spot with nothing covered; `covered` is what the best spot still overlaps
    // a foot row too wide for the card says "Skip" (its name stays "Skip tour") and lets the dots give way
    const shorten = () => v.foot.scrollWidth > v.foot.clientWidth + 1 && v.callout.setAttribute('data-compact', 'short');
    const spot = obs => {
      css(v.callout, {maxInlineSize: '', maxBlockSize: ''});
      v.callout.removeAttribute('data-compact');
      shorten();
      const w = v.callout.offsetWidth, h = v.callout.offsetHeight;
      let x = vp.x + (vp.w - w) / 2, y = vp.y + (vp.h - h) / 2, covered = 0;
      if (anchor) ({x, y} = place.solve({anchor, size: {w, h}, vp, placement: s.placement ?? 'bottom', rtl: L.rtl, offset: 12, margin: 8}));
      if (obs.length && (prefer || hit({left: x, top: y, right: x + w, bottom: y + h}, obs))) ({x, y, covered} = clearSpot({w, h, vp, anchor, obstacles: obs, prefer}));
      return {x, y, w, h, covered};
    };
    // the room left, with the line scrolling in it
    const fit = (c, obs) => {
      const f = fitSpot({w: c.w, h: c.h, vp, obstacles: obs});
      if (f) { css(v.callout, {maxInlineSize: px(f.w), maxBlockSize: px(f.h)}); shorten(); }
      return f;
    };
    // the bar: the line (cut to one row; a press shows all of it), Skip and Got it in a row; where it goes is the largest empty strip, or null
    let b0 = 0;
    const bar = obs => {
      css(v.callout, {maxInlineSize: '', maxBlockSize: ''});
      v.callout.removeAttribute('data-open');
      v.callout.setAttribute('data-compact', 'bar');
      const w = v.callout.offsetWidth, h = v.callout.offsetHeight;
      // the tallest the target may be and leave the bar a strip: it now is, less what the strip on its roomier side lacks (hole padding, gap, margins)
      if (anchor) b0 = Math.floor(anchor.bottom - anchor.top - 2 * pad - Math.max(0, h - Math.max(anchor.top - vp.y, vp.y + vp.h - anchor.bottom) + 16) - 2);
      const f = fitSpot({w, h, vp, obstacles: obs, minW: w, minH: h});
      if (!f) return null;
      let y = f.y;
      if (L.open) { // all of the line on demand: grows from the edge the bar sits on, and may cover what it covers
        v.callout.setAttribute('data-open', '');
        css(v.callout, {maxBlockSize: px(vp.h - 16)});
        const oh = v.callout.offsetHeight;
        y = f.y < vp.y + vp.h / 2 ? f.y : Math.max(vp.y + 8, f.y + f.h - oh);
      }
      return {x: f.x, y, w, h, bar: 1};
    };
    let c = spot(obstacles);
    if (c.covered) {
      const f = fit(c, obstacles);
      if (f && (f.h >= Math.min(c.h, 120) || !least)) c = f;
      else if (least) { // a target too big to leave room (a sheet on a small screen): a one-line bar in the free strip along the screen's edge
        const b = bar(obstacles);
        if (b) c = b;
        else {
          // no strip is big enough: the step may be asked to shrink (a sheet's height) so one fits; until it has, what the target needs to be read stays clear
          if (s.cap && b0 > 120 && (!L.capped || b0 < L.capped)) { L.capped = b0; call(s.cap, b0); }
          c = spot(least);
          if (c.covered) c = fit(c, least) ?? c;
        }
      }
    }
    css(v.callout, {left: px(c.x), top: px(c.y)});
    // the tail: on the edge that faces the target when the card sits just above or below it, at the middle of what they share
    v.callout.removeAttribute('data-side');
    if (!anchor || c.bar) return;
    const k = [anchor.top - c.y - c.h, c.y - anchor.bottom].findIndex(g => g > -2 && g < 24), a0 = Math.max(anchor.left, c.x + 18), a1 = Math.min(anchor.right, c.x + c.w - 18);
    if (k >= 0 && a0 <= a1) { v.callout.dataset.side = 'tb'[k]; v.callout.style.setProperty('--x3-tail', px((a0 + a1) / 2 - c.x)); }
  }
  const loop = () => {
    if (!live) return;
    sync();
    live.raf = win.requestAnimationFrame(loop);
  };

  // ---- keyboard: the callout and the holes get keys; Tab cycles among them; Escape leaves or steps back
  function trap(e) {
    const L = live, inside = [...L.v.callout.querySelectorAll(FOCUSABLE)];
    const stops = [...inside, ...L.holeEls.flatMap(h => (h.matches(FOCUSABLE) ? [h] : [...h.querySelectorAll(FOCUSABLE)]))].filter(x => x.checkVisibility?.() !== false && x.tabIndex >= 0); // never a tabindex="-1" (the nook's handle)
    if (!stops.length) return e.preventDefault();
    const act = deepActive(doc), at = stops.indexOf(act), step = e.shiftKey ? -1 : 1;
    if (at >= 0) { e.preventDefault(); focusTo(stops[(at + step + stops.length) % stops.length]); }
    else if (act === L.v.callout || !L.holeEls.some(h => h.contains(act))) { e.preventDefault(); focusTo(stops[step > 0 ? 0 : stops.length - 1]); } // else a widget inside a hole: its Tab is its own
  }
  function onKey(e) {
    const L = live, s = L?.step;
    if (!L || !s) return;
    const path = e.composedPath();
    if (e.type === 'keydown' && e.key === 'Escape') {
      if (s.passEscape && call(s.passEscape, e)) return; // the step shows something Escape closes first (a list): the app gets the key
      e.preventDefault(); e.stopImmediatePropagation();
      if (escape === 'back' && L.i > 0) back(); else if (escape) finish('skipped');
      return;
    }
    if (e.type === 'keydown' && e.key === 'Tab') return trap(e);
    const ok = s.keys === true || (Array.isArray(s.keys) ? s.keys.includes(e.key) : typeof s.keys === 'function' && call(s.keys, e));
    if (path.includes(L.v.callout)) {
      // on the callout: Enter is Got it (a step the person reads), Backspace or Alt+← goes back (unless the step lets that key through)
      const go = e.key === 'Enter' && L.mode === 'next' && deepActive(doc) === L.v.callout ? next : !ok && (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft')) ? back : null;
      if (go) { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keydown') go(); }
      return;
    }
    if ((L.holeEls ?? []).some(h => path.includes(h))) return;
    if (!ok) { e.preventDefault(); e.stopImmediatePropagation(); }
  }

  // ---- stepping
  const ctxOf = (L, s) => ({tour: api, step: s, signal: L.ac?.signal});
  async function until(L, token, fn) {
    const t0 = win.performance.now();
    while (!fn() && win.performance.now() - t0 < wait) {
      await new Promise(r => win.requestAnimationFrame(r));
      if (live !== L || L.token !== token) return false;
    }
    return fn();
  }
  async function go(to, dir = 1) {
    const L = live;
    if (!L) return;
    const token = ++L.token, prev = L.step, prevAc = L.ac;
    prevAc?.abort();
    L.ac = null; L.step = null;
    L.ann.forEach(a => a.made.forEach(e => e.remove()));
    L.ann = [];
    L.v.callout.hidden = true;
    if (prev) { await call(prev.after, {tour: api, step: prev, signal: prevAc.signal}); if (live !== L || L.token !== token) return; }
    const i = pick(to, dir);
    if (i >= steps.length) return finish('done');
    const s = steps[i], ac = new AbortController();
    Object.assign(L, {i, step: s, ac, waiting: true, placed: null, open: false, capped: 0});
    L.v.callout.removeAttribute('data-open');
    await call(s.before, ctxOf(L, s));
    if (live !== L || L.token !== token) return;
    const need = required(s);
    if (need.length && !await until(L, token, () => need.every(t => measure(t)))) {
      if (live !== L || L.token !== token) return;
      return missing === 'end' ? finish('missing') : i + dir < 0 ? finish('missing') : go(i + dir, dir);
    }
    const first = need.length ? measure(need[0]) : null;
    if (first?.el && s.scroll !== false) first.el.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
    L.waiting = false;
    // how it moves on: as the step says; else a press on a target the person can use, else Got it
    const tel = !s.inert && s.target != null && measure(s.target)?.el;
    L.mode = s.advance ?? (tel && tel.matches(`${FOCUSABLE},[role]`) ? {event: 'click'} : 'next');
    L.ann = (s.annotations ?? []).map(a => annotate(L, a));
    render(L, s);
    L.v.callout.hidden = false;
    sync();
    focusTo(L.v.callout, {preventScroll: true, quiet: true});
    advance(L, token, ac.signal);
  }
  function render(L, s) {
    const {v} = L, label = () => {
      const text = x => (typeof x === 'function' ? call(x) : x);
      const t = text(s.title), b = text(s.text);
      v.title.textContent = t ?? '';
      v.title.hidden = t == null;
      v.textEl.replaceChildren(...(b == null ? [] : [typeof b === 'string' ? doc.createTextNode(b) : b]));
      v.textEl.hidden = b == null;
      v.callout.removeAttribute('aria-label');
      if (t != null) v.callout.setAttribute('aria-labelledby', v.title.id); else { v.callout.removeAttribute('aria-labelledby'); v.callout.setAttribute('aria-label', T(v.callout, x => x('Guided tour'))); }
      const m = s.target != null && measure(s.target), name = m?.el ? nameOf(m.el) : '';
      v.nameEl.textContent = name ? T(v.callout, x => x('Pointing at: {name}', {name})) : '';
      v.callout.setAttribute('aria-describedby', [b != null && v.textEl.id, name && v.nameEl.id].filter(Boolean).join(' '));
      const total = steps.length, num = k => ui.i18n.number(v.callout, k);
      v.dots.replaceChildren(...steps.map((_, k) => { const d = doc.createElement('i'); if (k === L.i) d.dataset.on = ''; return d; }));
      v.bSkip.textContent = T(v.callout, x => x('Skip tour'));
      v.bSkip.setAttribute('aria-label', v.bSkip.textContent); // the bar shows the short form
      v.bSkip.dataset.short = T(v.callout, x => x('Skip'));
      v.bNext.textContent = T(v.callout, x => (pick(L.i + 1, 1) >= total ? x('Done') : x('Got it')));
      v.bNext.hidden = L.mode !== 'next';
      L.placed = null;
      v.status.textContent = [T(v.callout, x => x('{current} of {total}', {current: num(L.i + 1), total: num(total)})), t ?? (typeof b === 'string' ? b : '')].filter(Boolean).join('. ');
    };
    L.relabel?.();
    L.relabel = ui.i18n.watch(v.callout, label);
    label();
  }
  /** Moves on when the person does what the step asks: a press or another event, a command run from anywhere, a cell turning true or a promise. */
  function advance(L, token, signal) {
    const a = L.mode;
    if (a === 'next') return;
    const go1 = () => win.setTimeout(() => { if (live === L && L.token === token) next(); }, 0); // after the app's own handlers
    if (typeof a === 'function') Promise.resolve(call(a, signal)).then(go1, () => {});
    else if (a.command) ui.commands.addEventListener('invoke', e => e.detail.name === a.command && go1(), {signal});
    else if (a.when) {
      const c = a.when, check = () => { try { if (c.hasValue?.() !== false && c.getValue()) go1(); } catch { /* not ready */ } };
      signal.addEventListener('abort', c.onDirty(() => queueMicrotask(check)));
      check();
    } else win.addEventListener(a.event, e => {
      const on = measure(a.on ?? L.step.target)?.el;
      if (on && e.composedPath().includes(on)) go1();
    }, {capture: true, signal});
  }
  function finish(reason) {
    const L = live;
    if (!L) return;
    live = null;
    L.token++;
    L.ac?.abort();
    L.relabel?.();
    win.cancelAnimationFrame(L.raf);
    L.off.abort();
    if (reason === 'done' || reason === 'skipped') { seen = true; if (persist) call(store.write, true); }
    L.v.lease.release();
    const was = L.opener;
    if (was?.isConnected) focusTo(was, {preventScroll: true});
    return Promise.resolve(L.step && call(L.step.after, ctxOf(L, L.step))).then(() => { call(onEnd, reason, api); L.resolve(reason); });
  }
  function next() { return live ? go(live.i + 1, 1) : Promise.resolve(); }
  function back() { return live && live.i > 0 ? go(live.i - 1, -1) : Promise.resolve(); }

  const api = {
    /** Whether the person has finished or skipped this tour (remembered when `persist` is set). */
    get seen() { return seen || (!!persist && call(store.read) === true); },
    /** Whether the tour is showing. */
    get active() { return !!live; },
    /** The id of the step showing, or null. */
    get step() { return live?.step?.id ?? null; },
    /** Show the tour from the first step (or the step `at`, an id or index). Resolves with how it ended: 'done', 'skipped', 'stopped' or 'missing'. */
    start(at = 0) {
      if (live) return live.promise;
      if (!steps.length) return Promise.resolve('stopped');
      const L = live = {i: -1, step: null, token: 0, ac: null, ann: [], rings: [], holeEls: [], waiting: true, rtl: false, opener: deepActive(doc), off: new AbortController()};
      L.promise = new Promise(r => { L.resolve = r; });
      const v = L.v = open();
      const sig = {signal: L.off.signal, capture: true};
      for (const type of ['keydown', 'keyup', 'keypress']) win.addEventListener(type, onKey, sig);
      v.line.addEventListener('click', () => { if (v.callout.dataset.compact === 'bar') { L.open = !L.open; L.placed = null; } }, {signal: L.off.signal});
      v.bSkip.addEventListener('click', () => finish('skipped'), {signal: L.off.signal});
      v.bNext.addEventListener('click', () => next(), {signal: L.off.signal});
      L.raf = win.requestAnimationFrame(loop);
      const idx = typeof at === 'number' ? at : Math.max(0, steps.findIndex(s => s.id === at));
      go(idx, 1);
      return L.promise;
    },
    /** End the tour without marking it seen. */
    stop() { return finish('stopped'); },
    next, back,
    /** Jump to the step with this id. */
    goTo(stepId) {
      const i = steps.findIndex(s => s.id === stepId);
      return live && i >= 0 ? go(i, 1) : Promise.resolve();
    },
    /** Forget that the tour was seen. */
    reset() { seen = false; if (persist) call(store.write, false); },
  };
  return api;
}

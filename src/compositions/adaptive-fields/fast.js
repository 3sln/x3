// The fast-path controls for the built-in types, loaded by the nook's touch and keyboard layers (never by
// fields itself): `provideFast(fl, ui)` gives toggle, choice and range a control for each of
//
//   strip  after a tap: the options (or a slider with − and +) replace the quick strip; plain tap targets
//   drag   the finger is still down: options inward of it (above a strip along the bottom, below one along the top) and away from the thumb, a magnified callout of the one targeted,
//          picked by inward travel from where the drag began (never by what is under the finger)
//   hint   hold Alt: the options numbered 1..n, or a range readout stepped with the arrows
//
// Types that already have one keep theirs, and app overrides (`fl.override`) still win. Number, text and colour
// have none: the resolver sends them to a step, and a missing control falls back (drag -> strip -> panel -> step).
//
// A `drag` control also gets `origin: {x, y}`, `inward: {x, y}` (the unit vector it opens along: up by default,
// away from the strip's edge), `side` (+1 toward the right of `inward`, -1 the left: away from the thumb) and
// `tick()`, and answers `el.move(x, y)` and `el.end(commit)`. A `hint` control answers `el.key(event)` -> 'done' | 'cancel' |
// true (handled) | false, `el.end(commit)` and `el.say` (what a screen reader should hear now).
import {FAST, dragSpots, dragPick, rangeAt, read, widest} from './schema.js';
import {hover} from '../../core/tokens.js';
import {sheet} from '../../core/sheet.js';

export {dragSpots, dragPick, rangeAt};

export const FAST_CSS = `
.x3f-strip{--x3-strip-radius:26px;--x3-strip-pad:4px;display:flex;align-items:center;gap:2px;padding:var(--x3-strip-pad);border-radius:var(--x3-strip-radius);background:var(--x3-surface-float);color:var(--x3-fg);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);font:var(--x3-text-md)/1.2 var(--x3-font-ui)}
.x3f-strip button{flex:none;display:grid;place-items:center;min-block-size:2.75rem;min-inline-size:2.75rem;padding:0 var(--x3-space-3);border:0;border-radius:calc(var(--x3-strip-radius) - var(--x3-strip-pad));
  background:none;color:inherit;font:inherit;cursor:pointer;--x3-icon-size:1.25rem}
${hover('.x3f-strip button:hover{background:var(--x3-state-hover)}')}
.x3f-strip button[aria-pressed=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);font-weight:600}
.x3f-strip input{flex:1;min-inline-size:6rem;accent-color:var(--x3-accent)}
.x3f-strip output{text-align:center;font-variant-numeric:tabular-nums}
.x3f-strip output::after{content:attr(data-w);display:block;block-size:0;overflow:hidden;visibility:hidden}
.x3f-drag{position:fixed;inset:0;pointer-events:none;color:var(--x3-fg);font:var(--x3-text-md)/1.2 var(--x3-font-ui)}
.x3f-drag>*{position:fixed;box-sizing:border-box;transform:translate(-50%,-50%);white-space:nowrap}
.x3f-o{padding:.45rem 1rem;border-radius:var(--x3-radius-full);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  transition:transform var(--x3-duration-1) var(--x3-ease-standard)}
.x3f-o[data-cur]{font-weight:600}
.x3f-o[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink);transform:translate(-50%,-50%) scale(1.1)}
.x3f-drag .x3f-call{transform:translate(-50%,-100%);padding:.4rem 1.1rem;border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);
  font-size:1.6rem;font-weight:600;text-align:center}
.x3f-call small{display:block;font-size:var(--x3-text-xs);font-weight:400;color:var(--x3-fg-inverse-muted)}
.x3f-drag .x3f-g{inline-size:10px;block-size:var(--h);transform-origin:0 0;transform:rotate(var(--rot,0deg)) translate(-50%,-100%);border-radius:5px;background:linear-gradient(to top,var(--x3-accent) var(--v),var(--x3-line) 0);
  box-shadow:0 0 0 3px var(--x3-surface-float)}
.x3f-hint{display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-1) var(--x3-space-2);padding:var(--x3-space-1) var(--x3-space-3);font-size:var(--x3-text-sm);direction:ltr}
.x3f-hint b{font-weight:600;margin-inline-end:var(--x3-space-2)}
.x3f-hint span{display:grid;justify-items:center;gap:.15rem;min-inline-size:3rem;padding:var(--x3-space-1) var(--x3-space-2);border-radius:var(--x3-radius-3)}
.x3f-hint span[data-cur]{background:var(--x3-surface-3)}
.x3f-hint i{font:12px/1 var(--x3-font-mono);font-style:normal;color:var(--x3-fg-muted)}
.x3f-hint output{font-size:var(--x3-text-lg);font-variant-numeric:tabular-nums;min-inline-size:5ch;text-align:center}
.x3f-hint u{flex:1;min-inline-size:6rem;block-size:4px;border-radius:2px;text-decoration:none;background:linear-gradient(to right,var(--x3-accent) var(--v),var(--x3-line) 0)}
.x3f-hint small{color:var(--x3-fg-muted)}
@media (forced-colors:active){.x3f-o[data-hot],.x3f-strip button[aria-pressed=true]{outline:2px solid Highlight}}
`;

const same = (a, b) => Object.is(a, b) || String(a) === String(b);
const done = new WeakSet();

/** The fast controls' sheet (one copy per document). */
export const FAST_SHEET = /* @__PURE__ */ sheet(FAST_CSS);

/** Give the fields driver `fl` the built-in strip, drag and hint controls (once). Returns `FAST_SHEET`. */
export function provideFast(fl, ui) {
  if (done.has(fl)) return FAST_SHEET;
  done.add(fl);
  const doc = ui.doc, win = ui.win;
  const T = (s, scope = 'x3.nook') => String(ui.i18n.text(doc.body, tr => tr(s), scope));
  const h = (tag, cls, ...kids) => { const e = doc.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const at = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; return e; };
  const icon = key => { const i = h('x3-icon'); i.setAttribute('key', key); return i; };
  const fmt = (f, v) => fl.format(f, v);
  const label = o => String(read(o.label) ?? o.value);
  // a toggle is a two-option list: On, Off
  const opts = f => (f.type === 'toggle' ? [{value: true, label: T('On', 'x3.pick')}, {value: false, label: T('Off', 'x3.pick')}] : read(f.options) ?? []);
  const name = (e, f) => e.setAttribute('aria-label', String(read(f.label) ?? f.id));
  const num = (f, c) => Number(read(c)) || 0;
  const snap = (f, v) => { const lo = f.min ?? -Infinity, st = f.step ?? 1; return Math.max(lo, Math.min(f.max ?? Infinity, Number.isFinite(lo) ? lo + Math.round((v - lo) / st) * st : v)); };

  /* ---- strip: tap targets ---- */
  const stripList = (f, {cell, set, signal}) => {
    const box = h('div', 'x3f-strip'), cur = read(cell);
    box.setAttribute('role', 'group');
    name(box, f);
    box.append(...opts(f).map(o => {
      const b = h('button', '', label(o));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(same(o.value, cur)));
      b.addEventListener('click', () => set(o.value), {signal});
      return b;
    }));
    box.addEventListener('keydown', e => { // arrows move along the options, as drawn
      const bs = [...box.children], i = bs.indexOf(e.target), d = {ArrowLeft: -1, ArrowRight: 1}[e.key];
      if (i >= 0 && d && bs[i + d]) { e.preventDefault(); bs[i + d].focus(); }
    }, {signal});
    return box;
  };
  const stripRange = (f, {cell, set, signal}) => {
    let v = num(f, cell);
    const box = h('div', 'x3f-strip'), r = h('input'), out = h('output'), st = f.step ?? 1;
    Object.assign(r, {type: 'range', min: f.min, max: f.max, step: st});
    name(r, f);
    out.setAttribute('aria-hidden', 'true');
    out.dataset.w = widest(f, fmt);
    const show = n => { r.value = String(n); out.textContent = fmt(f, n); r.setAttribute('aria-valuetext', out.textContent); };
    const put = n => { n = snap(f, n); show(n); if (n !== v) { v = n; set(n); } };
    const btn = (key, d, text) => {
      const b = h('button', '', icon(key));
      b.type = 'button';
      b.setAttribute('aria-label', T(text));
      b.addEventListener('click', () => put(v + d * st), {signal});
      return b;
    };
    r.addEventListener('input', () => show(Number(r.value)), {signal});
    r.addEventListener('change', () => put(Number(r.value)), {signal});
    box.addEventListener('wheel', e => { e.preventDefault(); put(v + (e.deltaY < 0 ? st : -st)); }, {signal, passive: false});
    box.append(btn('remove', -1, 'Less'), r, out, btn('add', 1, 'More'));
    show(v);
    return box;
  };

  /* ---- drag: the finger is down; nothing important under it ---- */
  // The geometry is worked out for "inward is up" (what dragSpots, dragPick and rangeAt know) in a frame whose x
  // runs across the way in and whose y counts from the far edge of the room, then mapped to the screen: `out` maps a
  // frame point to the screen, `travel` a screen point to travel from the origin in frame terms (y negative = inward).
  const frame = (origin, u = {x: 0, y: -1}) => {
    const r = {x: -u.y, y: u.x}, W = win.innerWidth, H = win.innerHeight;
    const reach = d => Math.min(d.x > 0 ? (W - origin.x) / d.x : d.x < 0 ? origin.x / -d.x : Infinity, d.y > 0 ? (H - origin.y) / d.y : d.y < 0 ? origin.y / -d.y : Infinity);
    const a = reach(u), ll = reach({x: -r.x, y: -r.y});
    return {u, a, ll, b: reach({x: -u.x, y: -u.y}), w: ll + reach(r), rot: Math.atan2(u.x, -u.y) * 180 / Math.PI,
      travel: (x, y) => { const dx = x - origin.x, dy = y - origin.y; return [dx * r.x + dy * r.y, -(dx * u.x + dy * u.y)]; },
      out: p => ({x: origin.x + (p.x - ll) * r.x + (a - p.y) * u.x, y: origin.y + (p.x - ll) * r.y + (a - p.y) * u.y})};
  };
  // the callout sits `callout` px inward of the finger, its near edge (not its middle) there
  const calloutAt = u => `translate(${u.x > 0 ? 0 : u.x < 0 ? -100 : -50}%,${u.y > 0 ? 0 : u.y < 0 ? -100 : -50}%)`;
  const callout = (box, x, y, text, sub) => {
    const c = box.querySelector('.x3f-call') ?? box.appendChild(h('div', 'x3f-call')), u = box.inward;
    c.replaceChildren(text, ...(sub ? [h('small', '', sub)] : []));
    c.style.transform = calloutAt(u);
    at(c, x + u.x * FAST.callout, y + u.y * FAST.callout);
  };
  const dragList = (f, {cell, set, origin, inward, side = -1, tick}) => {
    const os = opts(f), cur = read(cell), box = h('div', 'x3f-drag'), fr = frame(origin, inward);
    box.setAttribute('aria-hidden', 'true');
    box.inward = fr.u;
    const spots = dragSpots(os.length, {x: fr.ll, y: fr.a, side, w: fr.w}), k0 = os.findIndex(o => same(o.value, cur));
    if (k0 >= 0 && !spots.shifted) { // the current option level with the finger along the way in (the rows run along it), slid only as far as the room needs
      const m = 26, lo = m, hi = fr.a + fr.b - m;
      let d = fr.a - spots[k0].y;
      const ys = spots.map(s => s.y + d);
      d += Math.max(0, lo - Math.min(...ys)) - Math.max(0, Math.max(...ys) - hi);
      for (const s of spots) s.y += d;
    }
    const from = k0 >= 0 && !spots.shifted ? k0 : null;
    const els = os.map((o, k) => {
      const p = fr.out(spots[k]), e = at(h('div', 'x3f-o', label(o)), p.x, p.y);
      e.toggleAttribute('data-cur', same(o.value, cur));
      return e;
    });
    box.append(...els);
    box.shifted = spots.shifted;
    let k = -2;
    box.move = (x, y) => {
      const n = dragPick(...fr.travel(x, y), os.length, FAST, from);
      if (n !== k) { if (k > -2) tick?.(); k = n; els.forEach((e, j) => e.toggleAttribute('data-hot', j === n)); }
      box.target = n;
      box.value = os[n]?.value;
      callout(box, x, y, n < 0 ? String(read(f.label) ?? '') : label(os[n]), n < 0 ? T('Let go to cancel') : '');
    };
    box.end = commit => { if (commit && k >= 0 && !same(os[k].value, cur)) set(os[k].value); };
    box.move(origin.x, origin.y);
    return box;
  };
  const dragRange = (f, {cell, set, origin, inward, side = -1, tick}) => {
    const v0 = num(f, cell), box = h('div', 'x3f-drag'), lo = f.min, hi = f.max, fr = frame(origin, inward);
    box.setAttribute('aria-hidden', 'true');
    box.inward = fr.u;
    // the gauge's thumb (at the current value) sits level with the finger along the way in, beside it (the same side the options take);
    // slid only as far as the room needs, so a gauge that cannot centre on the finger still starts where the value is
    const g = h('div', 'x3f-g'), [spot] = dragSpots(1, {x: fr.ll, y: fr.a, side, w: fr.w}), H = Math.max(40, Math.min(180, fr.a + fr.b - 16));
    const f0 = Number.isFinite(lo) && Number.isFinite(hi) ? (v0 - lo) / (hi - lo || 1) : 0.5;
    const p = fr.out({x: spot.x, y: Math.max(H + 8, Math.min(fr.a + fr.b - 8, fr.a + f0 * H))});
    at(g, p.x, p.y).style.setProperty('--h', `${H}px`);
    g.style.setProperty('--rot', `${fr.rot}deg`);
    box.append(g);
    let v = v0;
    box.move = (x, y) => {
      const n = rangeAt(...fr.travel(x, y), {v0, min: lo, max: hi, step: f.step ?? 1});
      if (n !== v && n !== null && v !== null) tick?.();
      v = n;
      box.value = n;
      const show = n ?? v0;
      g.style.setProperty('--v', `${Number.isFinite(lo) && Number.isFinite(hi) ? ((show - lo) / (hi - lo || 1)) * 100 : 50}%`);
      callout(box, x, y, fmt(f, show), n === null ? T('Let go to cancel') : n === v0 ? (fr.u.y < 0 ? T('Slide up or down') : T('Slide in or out')) : '');
    };
    box.end = commit => { if (commit && v !== null && v !== v0) set(v); };
    box.move(origin.x, origin.y);
    return box;
  };

  /* ---- hint: hold Alt; passive (the keyboard layer sends the keys and speaks `say`) ---- */
  const hintList = (f, {cell, set}) => {
    const os = opts(f).slice(0, 9), cur = read(cell), box = h('div', 'x3f-hint', h('b', '', String(read(f.label) ?? '')));
    os.forEach((o, i) => {
      const s = h('span', '', h('i', '', String(i + 1)), label(o));
      s.toggleAttribute('data-cur', same(o.value, cur));
      box.append(s);
    });
    box.say = `${read(f.label)}: ${os.map((o, i) => `${i + 1} ${label(o)}${same(o.value, cur) ? ` (${T('current')})` : ''}`).join(', ')}`;
    box.key = e => {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (n && os[n - 1]) { set(os[n - 1].value); return 'done'; }
      return e.key === 'Escape' ? 'cancel' : false;
    };
    box.end = () => {}; // letting go without a digit picks nothing
    return box;
  };
  const hintRange = (f, {cell, set}) => {
    const v0 = num(f, cell), st = f.step ?? 1, out = h('output'), bar = h('u'), lo = f.min, hi = f.max;
    const box = h('div', 'x3f-hint', h('b', '', String(read(f.label) ?? '')), out, bar, h('small', '', '← →'));
    let v = v0;
    const paint = () => {
      out.textContent = fmt(f, v);
      bar.style.setProperty('--v', `${Number.isFinite(lo) && Number.isFinite(hi) ? ((v - lo) / (hi - lo || 1)) * 100 : 50}%`);
      box.say = `${read(f.label)}: ${out.textContent}`;
    };
    box.key = e => {
      const d = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1}[e.key];
      if (d) v = snap(f, v + d * st * (e.shiftKey ? FAST.big : 1));
      else if (e.key === 'Home' && Number.isFinite(lo)) v = lo;
      else if (e.key === 'End' && Number.isFinite(hi)) v = hi;
      else if (e.key === 'Enter') { box.end(true); return 'done'; }
      else return e.key === 'Escape' ? 'cancel' : false;
      paint();
      return true;
    };
    box.end = commit => { if (commit && v !== v0) set(v); };
    paint();
    return box;
  };

  fl.provide('strip', {toggle: stripList, choice: stripList, range: stripRange});
  fl.provide('drag', {toggle: dragList, choice: dragList, range: dragRange});
  fl.provide('hint', {toggle: hintList, choice: hintList, range: hintRange});
  return FAST_SHEET;
}

// Moving the nook (lazy: loaded when a move starts). Every spot the nook may sit in, in the current orientation, is
// outlined and the nearest one highlighted; the live handle stays where it is, dimmed, and a preview shows the
// destination. Placing it stores the spot for this orientation; cancelling leaves everything as it was.
//
// Two ways in. `begin(nook, {ui})` is the controller: the touch layer drives it from a hold then drag (`at(x, y)`
// picks the nearest spot to the finger, `commit()` on release, `cancel()` when the gesture is interrupted).
// `open(nook, 'move', {ui})` is the keyboard and mouse way (Move nook in the nook's options): arrows move to the
// spot lying that way, Tab cycles, Enter places it, Escape cancels; a click on an outline places it there.
import {sheet} from '../../core/sheet.js';
import {NAMES, nearest, step, cycle} from './position.js';

export const MOVE_CSS = `
.mv{position:fixed;inset:0;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg)}
.mv[data-click] .z{pointer-events:auto;cursor:pointer}
.mv .sp{--s:calc(var(--x3-nook-size,64px) * 1.25)}
:host(:not([data-handle=large])) .mv .sp{--d:22px}
.mv .z::before{background:none;box-shadow:none;border:2px dashed var(--x3-accent)}
.mv .z[data-near]::before{border-style:solid;background:var(--x3-accent-soft)}
.mv .pv{pointer-events:none;color:var(--x3-accent-ink)}
.mv .pv::before{background:var(--x3-accent);box-shadow:var(--x3-elevation-float)}
.mv .cp{position:fixed;inset-inline:0;inset-block-start:50%;margin:0 auto;inline-size:max-content;max-inline-size:min(22rem,calc(100vw - 32px));transform:translateY(-50%);padding:var(--x3-space-2) var(--x3-space-4);
  border-radius:var(--x3-radius-3);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);font:var(--x3-text-sm)/1.4 var(--x3-font-ui);text-align:center}
.mv .sr{position:fixed;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (forced-colors:active){.mv .sp{--s:calc(var(--x3-nook-size,64px) * 1.25)}
.mv .z::before{border-color:Highlight}.mv .pv::before{background:Highlight;border-color:Highlight}.mv .pv{color:HighlightText}.mv .cp{border:1px solid CanvasText;background:Canvas;color:CanvasText}}
`;

/**
 * Start a move: draws the outlines and the preview in the nook's overlay and returns the controller
 * `{target, to(spot), at(x, y), commit(), cancel(), isOpen}`. `caption(position)` is the text shown and spoken for the
 * spot now targeted; `click` makes the outlines clickable (the mouse and keyboard way); `onTarget(spot)` hears each change.
 */
export function begin(nook, {ui, caption, click = false, onTarget}) {
  if (!nook.movable) return null;
  const doc = ui.doc, win = ui.win, root = nook.root, from = nook.position, spots = nook.spots, handle = nook.handle;
  const css = MOVE_SHEET(ui.doc);
  if (!root.adoptedStyleSheets.includes(css)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, css];
  const el = (cls, parent, pos) => {
    const e = doc.createElement('div');
    e.className = cls;
    if (pos) e.dataset.pos = pos;
    parent?.append(e);
    return e;
  };
  const layer = el('mv'), vis = el('', layer), say = el('sr', layer), cap = el('cp', vis);
  vis.setAttribute('aria-hidden', 'true');
  layer.setAttribute('popover', 'manual');
  layer.dataset.x3Layer = 'none'; // never a layer: it blocks nothing and nothing suspends it
  layer.toggleAttribute('data-click', click);
  say.setAttribute('role', 'status');
  const zones = new Map(spots.map(s => [s, el('sp z', vis, s)]));
  const pv = el('sp pv', vis, from);
  pv.append(doc.createElement('x3-icon'));
  pv.firstChild.setAttribute('key', 'nook');
  root.append(layer);
  layer.showPopover();
  handle?.toggleAttribute('data-moving', true);

  let target = null, open = true;
  const ctl = {
    get target() { return target; },
    get isOpen() { return open; },
    /** Target `spot`: it is highlighted and the preview moves there. */
    to(spot) {
      if (!zones.has(spot) || spot === target) return;
      target = spot;
      for (const [s, z] of zones) z.toggleAttribute('data-near', s === spot);
      pv.dataset.pos = spot;
      pv.hidden = spot === from;
      const text = caption(spot);
      cap.textContent = text;
      say.textContent = text;
      onTarget?.(spot);
    },
    /** Target the spot nearest to (x, y), in viewport pixels. */
    at(x, y) { ctl.to(nearest(x, y, win.innerWidth, win.innerHeight, spots)); },
    /** Place the nook at the targeted spot (nothing happens if it is where it was). */
    commit() {
      const spot = target;
      ctl.end();
      return spot && spot !== from ? nook.setPosition(spot).then(() => spot) : Promise.resolve(null);
    },
    cancel() { ctl.end(); },
    /** Take the overlay away. */
    end() {
      if (!open) return;
      open = false;
      handle?.removeAttribute('data-moving');
      layer.remove();
    },
    zones,
  };
  ctl.to(from);
  return ctl;
}

/** The keyboard and mouse move: a surface for `nook.open('move')`. */
export function open(nook, view, {ui}) {
  if (!nook.movable) return null; // the app blocked every spot here
  const win = ui.win, T = (s, p) => nook.t(s, p), W = () => win.innerWidth, H = () => win.innerHeight;
  const name = s => T(NAMES[s]);
  const ix = nook.interaction(), ac = new win.AbortController(), on = (type, fn) => win.addEventListener(type, fn, {capture: true, signal: ac.signal});
  let done = null;
  // touch (the primary pointer is coarse): the outlines are tapped, there are no arrows to press
  const touch = ui.env().touch;
  const ctl = begin(nook, {ui, click: true, caption: s => (touch ? T('Tap a spot to place the nook') : T('{position}. Arrows move, Enter places, Escape cancels.', {position: name(s)}))});
  const finish = place => {
    if (done) return;
    done = true;
    ac.abort();
    ix.end();
    place ? ctl.commit() : ctl.cancel();
  };
  ix.signal.addEventListener('abort', () => finish(false));
  on('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, cur = ctl.target;
    if (k === 'Escape') finish(false);
    else if (k === 'Enter' || k === ' ') finish(true);
    else if (k === 'Tab') ctl.to(cycle(cur, nook.spots, e.shiftKey ? -1 : 1));
    else if (k.startsWith('Arrow')) ctl.to(step(cur, k, nook.spots, W(), H()));
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  });
  // a click on an outline places the nook there; a click anywhere else cancels
  on('pointerdown', e => {
    const z = e.composedPath().find(n => n.classList?.contains('z'));
    if (z) {
      ctl.to(z.dataset.pos); e.preventDefault(); e.stopImmediatePropagation(); finish(true);
      // the click that follows lands on the nook in its new place: it is the placing tap's, not a request for the menu
      const eat = c => { c.preventDefault(); c.stopImmediatePropagation(); win.removeEventListener('click', eat, true); };
      win.addEventListener('click', eat, true);
      win.setTimeout(() => win.removeEventListener('click', eat, true), 600);
    } else finish(false);
  });
  on('blur', e => { if (e.target === win) finish(false); }); // the window lost focus (not just a field)
  return {get isOpen() { return !done; }, close: () => finish(false)};
}

// the sheets (one copy per document)
const MOVE_SHEET = /* @__PURE__ */ sheet(MOVE_CSS);

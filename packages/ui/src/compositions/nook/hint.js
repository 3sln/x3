// Nook's first-run hint (lazy: loaded when the hint is due).
//
// Shown once per app, the first time the nook appears: one line beside the handle, "Got it" and, on touch, a
// one-tap side switch. It is stored as shown (`hinted`) the moment it appears, and goes away on its button, the
// first touch of the nook, or any nook surface opening.
import {sheet} from '../../internal/driver.js';
import {mirror, sideOf} from './position.js';

export const HINT_CSS = `
.hint{inset:auto;margin:0;max-inline-size:min(16rem,calc(100vw - 32px));padding:var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);
  background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);box-shadow:var(--x3-elevation-float);font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hint p{margin:0 0 var(--x3-space-2)}
.hint div{display:flex;flex-wrap:wrap;gap:var(--x3-space-1)}
.hint[data-paused]{visibility:hidden}
.hint button{min-block-size:2.75rem;padding:0 var(--x3-space-3);border:1px solid currentColor;border-radius:var(--x3-radius-2);background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.hint button:last-child{margin-inline-start:auto;border-color:transparent;background:var(--x3-accent);color:var(--x3-accent-ink)}
@media (forced-colors:active){.hint{border:1px solid CanvasText}.hint button,.hint button:last-child{border-color:ButtonText}}
`;

const make = (doc, tag, text, cls) => { const e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

/** The first-run hint, once per app (the frame calls this when the nook first appears). */
export function hint(nook, ui) {
  const h = nook.handle;
  if (!h || nook.prefs.hinted) return;
  const doc = ui.doc, win = ui.win, T = s => nook.t(s), touch = ui.env().touch, root = nook.root;
  { const s = sheet(ui, HINT_CSS); if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; }
  const pop = make(doc, 'div', '', 'hint'), row = make(doc, 'div'), offs = [];
  pop.setAttribute('popover', 'manual');
  pop.setAttribute('role', 'note');
  pop.dataset.x3Layer = 'none';
  const btn = (text, run) => { const b = make(doc, 'button', T(text)); b.type = 'button'; b.addEventListener('click', run); row.append(b); return b; };
  pop.append(make(doc, 'p', T(touch ? 'This is the nook: tap it for everything here, or swipe for your quick items.' : 'This is the nook: click it for everything here, or hold Alt for your quick items.')), row);
  // marked as shown once it has been seen: dismissed, or on screen for 2 s (a page that reloads at once shows it again)
  const mark = () => { if (!nook.prefs.hinted) nook.setPref({hinted: true}); };
  const close = seen => { if (seen !== false) mark(); offs.splice(0).forEach(f => f()); if (pop.matches(':popover-open')) pop.hidePopover(); pop.remove(); };
  const on = (t, type, fn) => { t.addEventListener(type, fn); offs.push(() => t.removeEventListener(type, fn)); };
  // touch: the side in one tap (it is the one preference that matters before anything else)
  const side = touch && btn('', () => nook.setPosition(mirror(nook.position)));
  btn('Got it', close);
  // follows the handle as the page scrolls; out of sight while the handle is (it stays for when it is back)
  let stop = null;
  // the app's own bars (--x3-app-inset-*) are no place for it: it keeps inside what they leave
  const keep = () => {
    const cs = win.getComputedStyle(pop), r = pop.getBoundingClientRect(), vp = ui.place.visibleRect(win), g = k => parseFloat(cs.getPropertyValue(`--x3-app-inset-${k}`)) || 0;
    const dx = Math.min(0, vp.x + vp.w - g('right') - 8 - r.right) || Math.max(0, vp.x + g('left') + 8 - r.left), dy = Math.min(0, vp.y + vp.h - g('bottom') - 8 - r.bottom) || Math.max(0, vp.y + g('top') + 8 - r.top);
    if (dx) pop.style.left = `${parseFloat(pop.style.left) + dx}px`;
    if (dy) pop.style.top = `${parseFloat(pop.style.top) + dy}px`;
  };
  const vis = v => () => { pop.style.visibility = v; if (!v) keep(); };
  const end = () => {
    stop?.();
    const a = nook.handle;
    if (!a) return close(false); // the nook went away: not seen, so not marked
    if (side) { // one tap to the mirrored spot (a top or bottom middle is its own mirror)
      side.textContent = T(sideOf(nook.position) === 'left' ? 'Right-handed?' : 'Left-handed?');
      side.hidden = sideOf(nook.position) === 'center';
    }
    watch?.(a);
    stop = ui.place.track(pop, a, {placement: nook.placement, offset: 12,
      onClose: vis('hidden'), onPlace: vis('')});
  };
  offs.push(() => stop?.());
  on(nook, 'x3ui-nook-open', close);
  on(nook, 'x3ui-nook-change', end);
  on(h, 'pointerdown', close);
  // a strip, the move outlines or an options panel drawn by the nook: the hint waits (hidden) instead of sitting under or behind it
  const busy = () => { pop.toggleAttribute('data-paused', !!root.querySelector('.ml:popover-open, .qh:popover-open, .mv:popover-open, .nf:popover-open, .kn:popover-open')); };
  root.addEventListener('toggle', busy, true);
  offs.push(() => root.removeEventListener('toggle', busy, true));
  root.append(pop);
  pop.showPopover();
  // seen = the nook is on screen for 2 s (a page far below the fold, or a hidden tab, has not shown it to anyone)
  let seen = 0;
  const onScreen = () => win.clearTimeout(seen);
  const io = win.IntersectionObserver && new win.IntersectionObserver(([e]) => {
    onScreen();
    if (e.isIntersecting) seen = win.setTimeout(() => nook.handle && !doc.hidden && mark(), 2000);
  }, {threshold: 0.1}); // the handle is mostly off screen by design: a corner shows a quarter, an edge middle half
  let watched = null;
  const watch = io && (a => { if (a !== watched) { io.disconnect(); io.observe(watched = a); } });
  if (!io) seen = win.setTimeout(() => nook.handle && mark(), 2000);
  offs.push(() => { onScreen(); io?.disconnect(); });
  end();
}

// Nook's first-run banner (lazy: loaded when it is due). On by default (the install option `hint`: `'auto'`, `'off'`, or `{text}`
// for the app's own words; the frame's `hint` attribute wins).
//
// One line beside the handle with a tail pointing at it ("This is nook. Tap or swipe in to open." on touch, "This is nook. Click
// or press {keys} to open." otherwise, with the live keys of the menu), and an ✕ (Dismiss). It shows on every page until the
// person opens the nook by any route (the frame then stores `hinted`) or dismisses it; after that it never shows again.
import {sheet} from '../../internal/driver.js';

// The tail is a square turned 45° that shares the card's background (and, in forced colours, its border on its two outer
// sides), half outside the edge that faces the handle; the shadow is a drop-shadow so it follows the tail too. The ✕ is a
// 44 px button whose box overhangs the card's padding, so the card stays one slim line.
export const HINT_CSS = `
.hint{inset:auto;margin:0;display:flex;align-items:center;gap:var(--x3-space-1);inline-size:max-content;max-inline-size:min(22rem,calc(100vw - 32px));padding:var(--x3-space-2) var(--x3-space-1) var(--x3-space-2) var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);overflow:visible;box-shadow:none;
  background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);filter:drop-shadow(0 1px 2px rgb(0 0 0/.12)) drop-shadow(0 6px 12px rgb(0 0 0/.16));font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hint:not(:popover-open){display:none}
.hint::before{content:"";position:absolute;inline-size:12px;block-size:12px;box-sizing:border-box;background:inherit;border:0 solid CanvasText;left:var(--x3-tail-x,50%);top:var(--x3-tail-y,100%);transform:translate(-50%,-50%) rotate(45deg)}
.hint[data-side=top]::before{--x3-tail-y:100%}.hint[data-side=bottom]::before{--x3-tail-y:0px}.hint[data-side=left]::before{--x3-tail-x:100%}.hint[data-side=right]::before{--x3-tail-x:0px}
.hint p{flex:1;margin:0}
.hint[data-paused]{visibility:hidden}
.hint button{flex:none;display:grid;place-items:center;inline-size:44px;block-size:44px;margin:-12px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--x3-fg-inverse-muted);cursor:pointer;--x3-icon-size:1rem}
@media (hover:hover){.hint button:hover{color:var(--x3-fg-inverse)}}
@media (forced-colors:active){.hint{border:1px solid CanvasText;filter:none}.hint button{color:ButtonText}
.hint[data-side=top]::before{border-width:0 1px 1px 0}.hint[data-side=bottom]::before{border-width:1px 0 0 1px}.hint[data-side=left]::before{border-width:1px 1px 0 0}.hint[data-side=right]::before{border-width:0 0 1px 1px}}
`;

const make = (doc, tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };

/** The first-run banner (the frame calls this when the nook is up, not yet found, and the hint is on); `own` is the app's text. */
export function hint(nook, ui, own) {
  const h = nook.handle;
  if (!h || nook.prefs.hinted) return;
  const doc = ui.doc, win = ui.win, T = (s, p) => nook.t(s, p), touch = ui.env().touch, root = nook.root;
  { const s = sheet(ui, HINT_CSS); if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; }
  const pop = make(doc, 'div', 'hint'), line = make(doc, 'p'), x = make(doc, 'button'), offs = [];
  pop.setAttribute('popover', 'manual');
  pop.setAttribute('role', 'note');
  pop.dataset.x3Layer = 'none';
  x.type = 'button';
  x.setAttribute('aria-label', String(ui.i18n.for(nook, 'x3')('Dismiss')));
  x.append(make(doc, 'x3-icon'));
  x.firstChild.setAttribute('key', 'close');
  pop.append(line, x);
  // the words: the menu's keys as they are bound now (a remap shows at once); written only when they change
  const say = () => {
    const keys = ui.commands.get('nook.menu')?.display?.[0];
    const s = own ?? String(touch ? T('This is nook. Tap or swipe in to open.') : keys ? T('This is nook. Click or press {keys} to open.', {keys}) : T('This is nook. Click to open.'));
    if (line.textContent !== s) line.textContent = s;
  };
  const close = dismissed => { if (dismissed) nook.setPref({hinted: true}); offs.splice(0).forEach(f => f()); if (pop.matches(':popover-open')) pop.hidePopover(); pop.remove(); };
  const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };
  on(x, 'click', () => close(true));
  // the app's bars (--x3-app-inset-*) are no place for it: it keeps inside what they leave
  const keep = () => {
    const cs = win.getComputedStyle(pop), r = pop.getBoundingClientRect(), vp = ui.place.visibleRect(win), g = k => parseFloat(cs.getPropertyValue(`--x3-app-inset-${k}`)) || 0;
    const dx = Math.min(0, vp.x + vp.w - g('right') - 8 - r.right) || Math.max(0, vp.x + g('left') + 8 - r.left), dy = Math.min(0, vp.y + vp.h - g('bottom') - 8 - r.bottom) || Math.max(0, vp.y + g('top') + 8 - r.top);
    if (dx) pop.style.left = `${parseFloat(pop.style.left) + dx}px`;
    if (dy) pop.style.top = `${parseFloat(pop.style.top) + dy}px`;
  };
  // the tail: on the edge facing the handle (the side the placement resolved to, after flips), at the handle mark's centre
  // along that edge (the dot's centre), kept clear of the corner radius
  const aim = placed => {
    const m = nook.handle?.firstChild?.getBoundingClientRect(), r = pop.getBoundingClientRect();
    if (!m) return;
    const across = placed === 'top' || placed === 'bottom', len = across ? r.width : r.height, lo = (parseFloat(win.getComputedStyle(pop).borderTopLeftRadius) || 0) + 9;
    const at = Math.max(lo, Math.min(len - lo, across ? m.left + m.width / 2 - r.left : m.top + m.height / 2 - r.top));
    pop.dataset.side = placed;
    pop.style.setProperty(across ? '--x3-tail-x' : '--x3-tail-y', `${at}px`);
    pop.style.removeProperty(across ? '--x3-tail-y' : '--x3-tail-x');
  };
  // follows the handle as it moves; out of sight while the handle is (it stays for when it is back)
  let stop = null;
  const end = () => {
    stop?.();
    const a = nook.handle;
    if (!a || nook.prefs.hinted || nook.prefs.handle === 'hidden') return close(false); // the nook went away, was found, or the person hid the handle
    stop = ui.place.track(pop, a, {placement: nook.placement, offset: 14,
      onClose: () => { pop.style.visibility = 'hidden'; }, onPlace: r => { pop.style.visibility = ''; keep(); aim(r.side); }});
  };
  offs.push(() => stop?.());
  // a surface the person opened: found (the frame stores it); the tour: it waits, hidden, until the tour marks it found
  let tour = false;
  const busy = () => pop.toggleAttribute('data-paused', tour || !!root.querySelector('.ml:popover-open, .qh:popover-open, .mv:popover-open, .nf:popover-open, .kn:popover-open'));
  on(nook, 'x3-nook-open', e => (e.detail?.view === 'tour' ? busy(tour = true) : close(false)));
  on(nook, 'x3-nook-change', end);
  for (const t of [ui.bindings, ui.commands]) on(t, t === ui.bindings ? 'change' : 'registry', say);
  // a strip, the move outlines or a panel drawn by the nook: it waits (hidden) instead of sitting under or behind it
  on(root, 'toggle', busy, true);
  say();
  root.append(pop);
  pop.showPopover();
  end();
}

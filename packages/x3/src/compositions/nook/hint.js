// Nook's first-run banner (lazy: loaded when it is due). On by default (the install option `hint`: `'auto'`, `'off'`, or `{text}`
// for the app's own words; the frame's `hint` attribute wins).
//
// One line beside the handle with a tail pointing at it ("This is nook. Tap or swipe in to open." on touch, "This is nook. Click
// or press {keys} to open." otherwise, with the live keys of the menu), and an ✕ (Dismiss). It shows on every page until the
// person opens the nook by any route (the frame then stores `hinted`) or dismisses it; after that it never shows again.
import {sheet} from '../../internal/driver.js';
import '../../core/callout.js'; // the banner is a callout: its part is here before the first placement

// The banner is a callout (`ui.place` with `arrow`): one SVG shape behind its line draws the card and its arrow, which aims at the
// handle's centre; it keeps inside the safe area and clear of the app's bars (the shape's scroll-margin). The ✕ is a 44 px button
// whose box overhangs the card's padding, so the card stays one slim line.
export const HINT_CSS = `
.hint{inset:auto;margin:0;display:flex;align-items:center;gap:var(--x3-space-1);inline-size:max-content;max-inline-size:min(22rem,calc(100vw - 32px));padding:var(--x3-space-2) var(--x3-space-1) var(--x3-space-2) var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);overflow:visible;box-shadow:none;
  background:none;--x3-arrow-bg:var(--x3-surface-inverse);color:var(--x3-fg-inverse);font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hint .x3-arrow{scroll-margin:calc(var(--x3-inset-top) + var(--x3-app-inset-top,0px)) calc(var(--x3-inset-right) + var(--x3-app-inset-right,0px)) calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom,0px)) calc(var(--x3-inset-left) + var(--x3-app-inset-left,0px))}
.hint:not(:popover-open){display:none}
.hint p{flex:1;margin:0}
.hint[data-paused]{visibility:hidden}
.hint button{flex:none;display:grid;place-items:center;inline-size:44px;block-size:44px;margin:-12px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--x3-fg-inverse-muted);cursor:pointer;--x3-icon-size:1rem}
@media (hover:hover){.hint button:hover{color:var(--x3-fg-inverse)}}
@media (forced-colors:active){.hint{border:0}.hint button{color:ButtonText}}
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
  // follows the handle as it moves; out of sight while the handle is (it stays for when it is back)
  let stop = null;
  const end = () => {
    stop?.();
    const a = nook.anchor;
    if (!a || nook.prefs.hinted || nook.prefs.handle === 'hidden') return close(false); // the nook went away, was found, or the person hid the handle
    // a callout aimed at the handle mark's centre (the dot's, or the visible part of the large circle)
    stop = ui.place.track(pop, a, {placement: nook.placement, arrow: {aim: () => { const m = nook.handle?.firstChild?.getBoundingClientRect(); return m && {x: m.left + m.width / 2, y: m.top + m.height / 2}; }},
      onClose: () => { pop.style.visibility = 'hidden'; }, onPlace: () => { pop.style.visibility = ''; }});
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

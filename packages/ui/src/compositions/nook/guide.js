// Nook's guide and first-run hint (lazy: loaded when the guide opens or the hint is due).
//
// The guide teaches the model once, for the input the person has: touch (tap, swipe along the edge, hold,
// hold then drag) or keyboard (click, hold Alt, Alt+digit, a sequence, find, shortcuts). It is a modal
// dialog with its own nook scope, so the real nook mounts inside it with three practice items and each
// step ticks when the person actually does it. Never started on its own: options, Alt+G, or the hint.
//
// The hint shows once per app, the first time the nook appears: one line beside the handle, "Show me",
// "Got it" and, on touch, a one-tap side switch. It is stored as shown (`hinted`) the moment it appears,
// and goes away on its buttons, the first touch of the nook, or any nook surface opening.
import {sheet} from '../../internal/driver.js';
import {cell} from '../../internal/cells.js';
import {mirror, sideOf} from './position.js';

export const GUIDE_CSS = `
.x3g{display:grid;gap:var(--x3-space-3);max-inline-size:34rem}
.x3g h2,.x3g p,.x3g ol{margin:0}
.x3g h2{font-size:var(--x3-text-lg);font-weight:600;line-height:1.3}
.x3g h2:focus-visible{outline:none}
.x3g p{color:var(--x3-fg-muted)}
.x3g ol{padding:0;list-style:none;display:grid;gap:var(--x3-space-2)}
.x3g li{display:flex;gap:var(--x3-space-2);align-items:center}
.x3g li span{flex:1}
.x3g li::before{content:"";flex:none;inline-size:1rem;block-size:1rem;border-radius:50%;border:2px solid var(--x3-line-strong)}
.x3g li[data-done]::before{display:none}
.x3g li x3ui-icon{flex:none;color:var(--x3-success-text)}
.x3g [role=status]:empty{display:none}
.x3g.touch{padding-block-end:5.5rem}
dialog[open]:has(>.x3g){display:flex;flex-direction:column;overflow:hidden}
.x3g{min-block-size:0;overflow:auto}
.x3g[data-pos$=right],.x3g[data-pos=right-center]{margin-right:3.5rem}.x3g[data-pos$=left],.x3g[data-pos=left-center]{margin-left:3.5rem}
.x3g[data-pos=top-center]{padding-block-start:3.5rem}.x3g[data-pos=bottom-center]{padding-block-end:3.5rem}
.hint{inset:auto;margin:0;max-inline-size:min(19rem,calc(100vw - 32px));padding:var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);
  background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);box-shadow:var(--x3-elevation-float);font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hint p{margin:0 0 var(--x3-space-2)}
.hint div{display:flex;flex-wrap:wrap;gap:var(--x3-space-1)}
.hint button{min-block-size:2.75rem;padding:0 var(--x3-space-3);border:0;border-radius:var(--x3-radius-2);background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.hint button:last-child{margin-inline-start:auto;background:var(--x3-accent);color:var(--x3-accent-ink)}
@media (forced-colors:active){.hint{border:1px solid CanvasText}}
`;

const adopt = (ui, root) => { const s = sheet(ui, GUIDE_CSS); if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; };
const make = (doc, tag, text, cls) => { const e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

// The steps per input: [id, text, key] (key: a command whose first key is shown, or a function).
const TOUCH = [
  ['menu', 'Tap the nook, or swipe diagonally: everything here, with a field to find an action.'],
  ['strip', 'Swipe sideways: quick items appear beside your finger. Slide to one and let go. Swipe up or down the edge for the groups.'],
  ['speed', 'Swipe to Speed and let go: pick a speed from its options.'],
  ['options', 'Hold the nook until the ring fills, then let go: its own options. Hold, then drag, to move it.'],
];
const KEYS = [
  ['menu', 'Click the nook: everything here, with a field to find an action.', 'nook.menu'],
  ['click', 'Click an item in the menu to run it.'],
  ['across', 'Press Alt and an arrow, left or right: your quick items, numbered. Press a number to run one.', 'nook.across'],
  ['down', 'Press Alt and an arrow, up or down: the groups, numbered. Press the arrow toward the app to open one; Backspace goes back.', 'nook.down'],
  ['quick', 'Or hold Alt: the quick items appear beside the nook, numbered.', (ui, keys) => (keys?.isMac ? '⌥' : ui.i18n.text(ui.doc.body, tr => tr('Alt'), 'x3ui.keymap'))],
  ['digit', 'Press a number with Alt to run an item without opening anything.', 'quick.1'],
  ['seq', 'Type g, pause, then s: the keys that can follow appear by the nook.', (ui, keys) => keys?.format('G S')],
  ['find', 'Find any action by name.', 'nook.find'],
  ['keys', 'See every shortcut, and change any of them.', 'nook.keys'],
  ['options', 'Right-click the nook for its own options.', 'nook.options'],
];

/** Open the guide (one dialog; `nook.open('guide')` returns the open one). */
export function open(nook, view, {ui}) {
  const doc = ui.doc, T = s => nook.t(s), touch = ui.env().touch, steps = touch ? TOUCH : KEYS;
  const d = doc.createElement('dialog'), f = make(doc, 'form', '', `x3g${touch ? ' touch' : ''}`), h = make(doc, 'h2', T('The nook'));
  h.id = `x3nook-${Math.random().toString(36).slice(2)}`;
  d.setAttribute('aria-labelledby', h.id);
  f.method = 'dialog';
  const list = make(doc, 'ol'), say = make(doc, 'p');
  say.setAttribute('role', 'status');
  const items = new Map(steps.map(([id, text, key]) => {
    const li = make(doc, 'li');
    li.append(make(doc, 'span', T(text)));
    const k = typeof key === 'function' ? key(ui, nook.commands.keys) : key && nook.commands.get(key)?.display[0];
    if (k) li.append(make(doc, 'kbd', k));
    list.append(li);
    return [id, li];
  }));
  const ok = make(doc, 'button', T('Done'), 'x3-secondary');
  f.append(h,
    make(doc, 'p', T('One button for everything this app can do. It works the same in every 3sln app, so you learn it once.')),
    make(doc, 'p', T(touch ? 'It is a small handle at the edge of the screen. Hold it, then drag it wherever suits your thumb.' : 'It is a small handle at the edge of the screen, and the keyboard reaches everything without it.')),
    make(doc, 'p', T('Try it now: while this guide is open, the nook holds three practice items.')),
    ...(touch ? [] : [make(doc, 'p', T('With a mouse, clicking is enough: the steps with a key are optional.'))]),
    list, say,
    make(doc, 'p', T(touch ? 'Slide back to where you started to cancel. Swipe sensitivity and vibration are in the nook\'s options.' : 'Hints while holding a key, and Move nook, are in the nook\'s options.')),
    ok);
  d.append(f);
  h.tabIndex = -1;
  h.setAttribute('autofocus', ''); // the dialog opens at its heading, not on Done
  (ui.layers.topModal?.container ?? doc.body).append(d);
  adopt(ui, d.getRootNode());

  const done = id => {
    const li = items.get(id);
    if (!li || li.dataset.done != null) return;
    li.dataset.done = '';
    const i = make(doc, 'x3ui-icon');
    i.setAttribute('key', 'check');
    i.setAttribute('label', T('Done'));
    li.prepend(i);
    say.textContent = `${T('Done')}: ${li.firstChild.nextSibling.textContent}`;
  };
  // practice items: the real nook mounts in this dialog with only these (a modal scope)
  const bell = cell(false), speed = cell(1), C = s => ui.i18n.cell(nook, t => t(s), 'x3ui.nook');
  const ran = (step, m) => {
    const s = m?.source;
    if (s === 'strip') done(step === 'speed' ? 'speed' : 'strip');
    if (s === 'nook' && step === 'speed') done('speed'); // picked from the options that replace the strip
    if (s === 'menu' || s === 'nook') done('click'); // from the menu's quick items or its tiles: the pointer's way
    if (s === 'alt-digit' || s === 'handle') done('digit');
    if (s === 'key' && step === 'star') done('seq');
  };
  const off = nook.scope('guide', [
    {name: 'guide.speed', kind: 'choice', label: C('Speed'), icon: 'speed', quick: 1, value: speed,
      options: [0.75, 1, 1.5, 2].map(v => ({value: v, label: `${v}×`})), run: (v, m) => { speed.setValue(v); ran('speed', m); }},
    {name: 'guide.bell', kind: 'toggle', label: C('Bell'), icon: 'bell', quick: 2, value: bell, run: (v, m) => { bell.setValue(v); ran('bell', m); }},
    {name: 'guide.star', label: C('Star'), icon: 'star', quick: 3, keys: ['G S'], run: (v, m) => ran('star', m)},
  ], {layer: d});
  const seen = e => done(e.detail.view);
  // the practice nook sits in its corner of the dialog: nothing of the guide goes under it
  const side = () => { f.dataset.pos = nook.position; };
  side();
  nook.addEventListener('x3ui-nook-open', seen);
  nook.addEventListener('x3ui-nook-change', side);
  ui.dialog(d).show({presentation: 'auto'}).then(() => { off(); nook.removeEventListener('x3ui-nook-open', seen); nook.removeEventListener('x3ui-nook-change', side); d.remove(); });
  return {modal: true, el: d, get isOpen() { return d.open; }, close: () => d.open && d.close()};
}

/** The first-run hint, once per app (the frame calls this when the nook first appears). */
export function hint(nook, ui) {
  const h = nook.handle;
  if (!h || nook.prefs.hinted) return;
  const doc = ui.doc, win = ui.win, T = s => nook.t(s), touch = ui.env().touch, root = nook.root;
  adopt(ui, root);
  const pop = make(doc, 'div', '', 'hint'), row = make(doc, 'div'), offs = [];
  pop.setAttribute('popover', 'manual');
  pop.setAttribute('role', 'note');
  pop.dataset.x3Layer = 'none';
  const btn = (text, run) => { const b = make(doc, 'button', T(text)); b.type = 'button'; b.addEventListener('click', run); row.append(b); return b; };
  pop.append(make(doc, 'p', T(touch ? 'This is the nook: tap it for everything here, or swipe sideways for your quick items. Hold, then drag, to move it.' : 'This is the nook: click it for everything here, or hold Alt for your quick items.')), row);
  // marked as shown once it has been seen: dismissed, or on screen for 2 s (a page that reloads at once shows it again)
  const mark = () => { if (!nook.prefs.hinted) nook.setPref({hinted: true}); };
  const close = seen => { if (seen !== false) mark(); offs.splice(0).forEach(f => f()); if (pop.matches(':popover-open')) pop.hidePopover(); pop.remove(); };
  const on = (t, type, fn) => { t.addEventListener(type, fn); offs.push(() => t.removeEventListener(type, fn)); };
  btn('Show me', () => { close(); nook.open('guide'); });
  // touch: the side in one tap (it is the one preference that matters before anything else)
  const side = touch && btn('', () => nook.setPosition(mirror(nook.position)));
  btn('Got it', close);
  // follows the handle as the page scrolls; out of sight while the handle is (it stays for when it is back)
  let stop = null;
  const vis = v => () => { pop.style.visibility = v; };
  const end = () => {
    stop?.();
    const a = nook.handle;
    if (!a || nook.scoped) return close(false); // the nook went away: not seen, so not marked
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

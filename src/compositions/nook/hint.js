// Nook's bubbles beside the handle (lazy: loaded when one is due): the first-run hint and the tour offer.
//
// The first-run hint is on by default (the install option `hint`: `'auto'`, `'off'`, or `{text}` for the app's own words; the
// frame's `hint` attribute wins): one line beside the handle with a tail pointing at it ("This is nook. Tap to open."
// on touch, "This is nook. Click or press {keys} to open." otherwise, with the live keys of the menu), and an ✕ (Dismiss). It
// shows on every page until the person opens the nook by any route (the frame then stores `hinted`) or dismisses it; after that
// it never shows again.
//
// The tour offer (`tutorial="offer"`, through nook/tutorial.js) is the same bubble with a question, "Take the tour" and an ✕
// (Not now). It is non-modal and takes no focus; its line is a polite status, said once; it sits right after the handle in tab
// order, and Escape inside it is "Not now".
import {sheet} from '../../core/sheet.js';
import '../../core/callout.js'; // the bubble is a callout: its part is here before the first placement

// A bubble is a callout (`ui.place` with `arrow`): one SVG shape behind it draws the card and its arrow, which aims at the handle's
// centre; it keeps inside the safe area and clear of the app's bars (the shape's scroll-margin). The ✕ is a 44 px button whose box
// overhangs the card's padding, so the card stays one slim line.
export const HINT_CSS = `
.hint{inset:auto;margin:0;display:flex;align-items:center;gap:var(--x3-space-1);inline-size:max-content;max-inline-size:min(22rem,calc(100vw - 32px));padding:var(--x3-space-2) var(--x3-space-1) var(--x3-space-2) var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);overflow:visible;box-shadow:none;
  background:none;--x3-arrow-bg:var(--x3-surface-inverse);color:var(--x3-fg-inverse);font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hint .x3-arrow{scroll-margin:calc(var(--x3-inset-top) + var(--x3-app-inset-top,0px)) calc(var(--x3-inset-right) + var(--x3-app-inset-right,0px)) calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom,0px)) calc(var(--x3-inset-left) + var(--x3-app-inset-left,0px))}
.hint:not(:popover-open){display:none}
.hint p{flex:1;margin:0}
.hint[data-paused]{visibility:hidden}
.hint button{flex:none;display:grid;place-items:center;inline-size:44px;block-size:44px;margin:-12px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--x3-fg-inverse-muted);cursor:pointer;--x3-icon-size:1rem}
.hint.offer{display:grid;grid-template-columns:1fr auto;row-gap:var(--x3-space-2);max-inline-size:min(18rem,calc(100vw - 32px));padding-block-end:var(--x3-space-3);transition:opacity .2s}
.hint.offer:not(:popover-open){display:none}
@starting-style{.hint.offer:popover-open{opacity:0}}
.hint.offer p{grid-area:1/1}
.hint.offer .x{grid-area:1/2}
.hint.offer .go{grid-area:2/1/auto/-1;justify-self:start;inline-size:auto;block-size:auto;min-block-size:32px;margin:0;padding:0 var(--x3-space-3);border-radius:var(--x3-radius-control,6px);background:var(--x3-fg-inverse);color:var(--x3-surface-inverse);font:inherit;font-weight:600}
@media (hover:hover){.hint button:hover{color:var(--x3-fg-inverse)}.hint .go:hover{color:var(--x3-surface-inverse)}}
@media (prefers-reduced-motion:reduce){.hint.offer{transition:none}}
@media (forced-colors:active){.hint{border:0}.hint button{color:ButtonText}.hint .go{border:1px solid ButtonText;background:ButtonFace}}
`;

const make = (doc, tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };

/**
 * A bubble beside the nook's handle, its tail on the handle's mark: a line of text (`say()` writes it), an ✕ named `label`,
 * and `go` (`{text, run}`, a button before the ✕). It follows the handle; it is hidden while `paused()` and goes when the
 * handle does (`onClose(false)`) or the ✕ is pressed (`onClose(true)`). `placement()` picks the side (default: the nook's).
 * Returns `{pop, line, close, on}`.
 */
export function bubble(nook, ui, {label, go, paused = () => false, placement = () => nook.placement, onClose}) {
  const doc = ui.doc, root = nook.root, offs = [];
  { const s = HINT_SHEET(ui.doc); if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; }
  const pop = make(doc, 'div', go ? 'hint offer' : 'hint'), line = make(doc, 'p'), x = make(doc, 'button', 'x');
  pop.setAttribute('popover', 'manual');
  pop.dataset.x3Layer = 'none';
  x.type = 'button';
  x.setAttribute('aria-label', label);
  x.append(make(doc, 'x3-icon'));
  x.firstChild.setAttribute('key', 'close');
  pop.append(line);
  if (go) { const b = make(doc, 'button', 'go'); b.type = 'button'; b.textContent = go.text; pop.append(b); on(b, 'click', () => { go.run(); close(false); }); }
  pop.append(x);
  function on(t, type, fn, o) { t.addEventListener(type, fn, o); const off = () => t.removeEventListener(type, fn, o); offs.push(off); return off; }
  function close(dismissed) {
    if (!offs.length) return;
    offs.splice(0).forEach(f => f());
    if (pop.contains(root.activeElement)) nook.handle?.focus(); // focus was in it: back to the handle
    if (pop.matches(':popover-open')) pop.hidePopover();
    pop.remove();
    onClose?.(dismissed);
  }
  on(x, 'click', () => close(true));
  // follows the handle as it moves; out of sight while the handle is (it stays for when it is back)
  let stop = null, at = '', was = null;
  const pause = () => pop.toggleAttribute('data-paused', !!paused());
  const end = again => {
    const a = nook.anchor;
    if (!a || nook.prefs.handle === 'hidden') { stop?.(); return close(false); } // the nook went away, or the person hid the handle
    const p = placement(pop);
    if (again !== true && stop && String(p) === at && a === was) return; // a resize: still the same mark on the same side (track follows it)
    stop?.();
    at = String(p); was = a;
    // a callout aimed at the handle mark's centre (the dot's, or the visible part of the large circle)
    stop = ui.place.track(pop, a, {placement: p, arrow: {aim: () => { const m = nook.handle?.firstChild?.getBoundingClientRect(); return m && {x: m.left + m.width / 2, y: m.top + m.height / 2}; }},
      onClose: () => { pop.style.visibility = 'hidden'; }, onPlace: () => { pop.style.visibility = ''; }});
  };
  offs.push(() => stop?.());
  on(nook, 'x3-nook-change', () => { pause(); end(true); });
  on(ui.win, 'resize', end);
  // a strip, the move outlines or a panel drawn by the nook: it waits (hidden) instead of sitting under or behind it
  on(root, 'toggle', pause, true);
  // right after the handle: the next stop in tab order
  nook.handle.after(pop);
  pop.showPopover();
  pause();
  return {pop, line, close, on, pause, place: end};
}

/** The first-run banner (the frame calls this when the nook is up, not yet found, and the hint is on); `own` is the app's text. `turned`: the note
 * for a nook just turned on, which a person who found it before sees too. */
export function hint(nook, ui, own, turned = false) {
  if (!nook.handle?.isConnected || (nook.prefs.hinted && !turned) || !ui.doc.defaultView) return; // loaded late: the handle or the window may be gone
  const T = (s, p) => nook.t(s, p), touch = ui.env().touch, root = nook.root;
  // a surface the person opened: found (the frame stores it); the tour: it waits, hidden, until the tour marks it found
  let tour = false;
  const b = bubble(nook, ui, {label: String(ui.i18n.for(nook, 'x3')('Dismiss')),
    paused: () => tour || !!root.querySelector('.ml:popover-open, .qh:popover-open, .mv:popover-open, .nf:popover-open, .kn:popover-open'),
    onClose: dismissed => dismissed && nook.setPref({hinted: true})});
  b.pop.setAttribute('role', 'note');
  // the words: the menu's keys as they are bound now (a remap shows at once); written only when they change
  const say = () => {
    const keys = ui.commands.get('nook.menu')?.display?.[0];
    const s = own ?? String(touch ? T('This is nook. Tap to open.') : keys ? T('This is nook. Click or press {keys} to open.', {keys}) : T('This is nook. Click to open.'));
    if (b.line.textContent !== s) b.line.textContent = s;
  };
  b.on(nook, 'x3-nook-open', e => (e.detail?.view === 'tour' ? b.pause(tour = true) : b.close(false)));
  b.on(nook, 'x3-nook-change', () => nook.prefs.hinted && !turned && b.close(false)); // found
  for (const t of [ui.bindings, ui.commands]) b.on(t, t === ui.bindings ? 'change' : 'registry', say);
  say();
  b.place();
}

/**
 * The tour offer: a bubble at the handle asking `text`, with `go` ("Take the tour") and an ✕ named `no` ("Not now"); Escape
 * inside it is "Not now". `answer(yes)` is called once when the person answers; `onGone()` when the bubble has gone (answered or
 * not); `close(false)` takes it away unanswered.
 * At an edge middle it opens along the edge when beside the handle would reach the middle of the page.
 */
export function offer(nook, ui, {text, go, no, answer, onGone}) {
  const win = ui.win, root = nook.root;
  let done = false, ready = false;
  const reply = yes => { if (!done) { done = true; answer(yes); } };
  const b = bubble(nook, ui, {label: no, go: {text: go, run: () => reply(true)},
    paused: () => !ready || [...root.querySelectorAll(':popover-open')].some(p => !p.matches('.hint')),
    placement: pop => {
      const p = nook.placement;
      if (p !== 'left' && p !== 'right') return p;
      const r = nook.anchor.getBoundingClientRect(), room = p === 'left' ? r.left : win.innerWidth - r.right;
      if (room - pop.offsetWidth > win.innerWidth / 2) return p; // beside the handle, it stays clear of the middle
      const rtl = nook.matches(':dir(rtl)'), edge = (p === 'left') === rtl ? 'start' : 'end'; // the end that is at the handle's edge
      return [`top-${edge}`, `bottom-${edge}`];
    },
    onClose: dismissed => { if (dismissed) reply(false); onGone?.(); }});
  b.pop.setAttribute('role', 'group');
  b.pop.setAttribute('aria-label', text);
  b.line.setAttribute('role', 'status');
  b.on(b.pop, 'keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); b.close(true); } });
  b.on(nook, 'x3-nook-open', e => e.detail?.view === 'tour' && b.close(false));
  // the line is written once the bubble is up, so the status is said once (politely); it is drawn when the words are in
  win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
    if (!b.pop.isConnected) return;
    b.line.textContent = text;
    ready = true;
    b.pause();
    b.place();
  }));
  return b;
}

// the sheets (one copy per document)
const HINT_SHEET = /* @__PURE__ */ sheet(HINT_CSS);

// @3sln/x3/toast: `install(ui)` returns the toaster (`show(message, {action, undo, timeout, kind})`) and
// defines the `<x3-toasts>` region. The region is one `popover=manual` element holding a
// polite live region. It mounts inside the topmost modal while one is open (anything outside a modal is
// inert, so an Undo there would not be clickable), moves back to <body> when the modal closes, and is
// placed through the internal anchors seam by purpose `status`: bottom-centre of the visible viewport by
// default, or wherever a provider such as nook answers. Several toasts are a pile: the newest in front, the
// edges of the older ones behind it, and above it one control that opens the whole list (a grip to drag or tap for a
// finger, a worded button for a mouse), with Clear all beside it once open. A toast that just passes (alone, short, nothing to press,
// gone in 5 s) has no ✕ and lets the pointer through; every other ends in an ✕, and one that has had it keeps it. F6 moves focus to
// the newest toast (its action, else the ✕), Alt+X dismisses it, Alt+Shift+X all of them, and Mod+Z runs an Undo;
// focus that went into a toast goes back where it was when the toast goes.
import {single, driverOf, uiOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm} from '../../core/sheets.js';
import {i18n} from '../../core/i18n.js';
import {hover, touch} from '../../core/tokens.js';
import {anchors} from '../../internal/anchors.js';
import {focusTo} from '../../core/focus.js';
import {deepActive} from '../../core/popover.js';
import {editable} from '../../internal/editable.js';

export const TOAST_CSS = `
:host{position:fixed;inset:auto;margin:0;border:0;background:none;overflow:visible;pointer-events:none;
  inline-size:max-content;max-inline-size:min(32rem,calc(var(--x3-place-max-inline,100vw) - var(--x3-inset-left) - var(--x3-inset-right)));
}
:host(:popover-open){display:block}
.list{display:grid;justify-items:center;gap:var(--x3-space-2);padding-block:calc(var(--peek,0)*8px) var(--x3-reserve-bottom);position:relative;isolation:isolate;inline-size:fit-content;margin-inline:auto}
.t{box-sizing:border-box;pointer-events:auto;display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:2.75rem;padding:.5rem;padding-inline-start:1rem;
  max-inline-size:100%;color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-3);
  box-shadow:var(--x3-elevation-sheet);font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui);
  transition:opacity var(--x3-duration-3) var(--x3-ease-enter),translate calc(var(--x3-motion-scale)*var(--x3-duration-3)) var(--x3-ease-enter),scale calc(var(--x3-motion-scale)*var(--x3-duration-3)) var(--x3-ease-enter);}
.pile .t,.open .t{min-inline-size:min(16rem,100%);box-shadow:var(--x3-elevation-sheet),inset 0 0 0 1px var(--x3-inverse-hover)}
.quiet{pointer-events:none;padding-inline-end:1rem}
.quiet .msg{padding:0}
.quiet button{display:none}
.t.off{position:absolute;inset:calc(var(--peek,0)*8px) 0 var(--x3-reserve-bottom);min-block-size:0;overflow:hidden;transform-origin:top;z-index:calc(0 - var(--d));translate:0 calc(var(--d)*-8px);scale:calc(1 - var(--d)*.05) 1;cursor:pointer}
.off>*{visibility:hidden}
.t.deep{opacity:0;pointer-events:none}
.open{inline-size:auto;justify-items:stretch;pointer-events:auto;overflow:hidden auto;overscroll-behavior:contain;max-block-size:min(20rem,50dvh,calc(var(--x3-place-max-block,100dvh) - 2.75rem));scrollbar-width:none;
  --up:0px;--down:0px;mask-image:linear-gradient(#0000,#000 var(--up),#000 calc(100% - var(--down)),#0000)}
.open.up{--up:2rem}
.open.down{--down:2rem}
.open .t{box-shadow:var(--x3-elevation-raised),inset 0 0 0 1px var(--x3-inverse-hover)}
@starting-style{.t{opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
.t.out{opacity:0;transition-duration:var(--x3-duration-2);transition-timing-function:var(--x3-ease-exit);}
.msg{flex:1;min-inline-size:0;overflow-wrap:anywhere;padding-inline-end:.5rem}
button{font:inherit;font-weight:var(--x3-weight-strong);color:var(--x3-fg-inverse);padding:.4rem .7rem;border:0;background:none;border-radius:var(--x3-radius-2);cursor:pointer;}
${hover('button:hover{background:var(--x3-inverse-hover);}')}
button:focus-visible{outline:2px solid var(--x3-fg-inverse);outline-offset:1px}
.box{flex-wrap:wrap;justify-content:flex-end;row-gap:0}
.box .msg{flex:none;inline-size:100%;box-sizing:border-box;padding-block:.4rem;max-block-size:50vh;overflow-y:auto}
.bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:var(--x3-space-1);position:relative;z-index:1}
.more,.clear{display:block;padding:0 0 .375rem;pointer-events:auto;font:var(--x3-weight-strong) var(--x3-text-xs)/1.4 var(--x3-font-ui)}
.more{grid-column:2;touch-action:none}
.clear{justify-self:end}
.more[hidden],.clear[hidden]{display:none}
.bar span{display:block;padding:.25rem .75rem;border-radius:var(--x3-radius-full);background:var(--x3-surface-inverse);box-shadow:var(--x3-elevation-float),inset 0 0 0 1px var(--x3-inverse-hover)}
.bar button:focus-visible{outline:0}
.bar button:focus-visible span{outline:2px solid var(--x3-fg-inverse);outline-offset:-4px}
${hover('.bar button:hover{background:none}.bar button:hover span{background-image:linear-gradient(var(--x3-inverse-hover),var(--x3-inverse-hover))}')}
${touch(`button{min-block-size:2.75rem;min-inline-size:2.75rem}
.more{padding:1.5rem .5rem .75rem;cursor:grab}
.clear{display:flex;align-items:end;padding:0 0 .5rem}
.clear[hidden]{display:none}
.more span,.bar .more:hover span{inline-size:2rem;block-size:4px;padding:0;font-size:0;background:var(--x3-fg-muted);opacity:.7;box-shadow:0 0 0 1px var(--x3-bg)}`)}
@media (forced-colors:active){.bar span{border:1px solid ButtonText;background:ButtonFace;color:ButtonText}.t{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}button{color:CanvasText}}
`;

const define = win => {
  if (win.customElements.get('x3-toasts')) return;
  win.customElements.define('x3-toasts', class X3Toasts extends win.HTMLElement {
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = '<div class="bar"><button class="more" type="button" part="more" hidden><span></span></button><button class="clear" type="button" part="clear" hidden><span></span></button></div><div class="list" role="status" aria-live="polite" part="list"></div>';
    }
    connectedCallback() {
      const root = this.shadowRoot;
      root.adoptedStyleSheets = [x3Norm(root), TOAST_SHEET(root)]; // its buttons style themselves
      this.setAttribute('popover', 'manual');
      this.dataset.x3Layer = 'none'; // never a layer: it must not block keys or count as a modal
      const label = () => root.querySelector('.list').setAttribute('aria-label', i18n.text(this, tr => tr('Notifications'), 'x3'));
      label();
      this.unwatch = i18n.watch(this, label);
    }
    disconnectedCallback() { this.unwatch?.(); }
  });
};

const MAX = 20; // toasts kept at once; the oldest makes way
const EXIT_MS = 160;
const PASSING = 5000; // ms: a toast that stays no longer, with nothing to press, needs no way to dismiss it
const PULL = 12; // px the grip travels before the list opens or closes

/**
 * The toaster for one package: `show(message, options)` returns a dismiss function with `update(message, options)`:
 * the toast's next state (Saving… to Saved), in place while it shows, as a new toast once it is gone.
 * `message` and `action.label` are strings or `tr => message` (translated in the `x3` scope).
 * Options: `action: {label, run}`, `undo: fn` (sugar for a translated Undo action), `timeout` in ms
 * (default 5000, 10000 with an action; 0 keeps it until dismissed), `kind: info|success|warning|error`,
 * `onClose` (called once when the toast goes, by any route).
 * Install option `anchor: () => Element|null` places toasts just below that element, at its inline end, while it has a box.
 */
export function install(ui, options = {}) {
  return single('toast', ui, options, () => createToasts(ui, options), define);
}

function createToasts(ui, {anchor} = {}) {
  const {doc, win} = ui;
  const A = anchors(ui);
  // `anchor: () => Element|null`: while it answers an element with a box, toasts sit just below it, at its inline end
  if (anchor) A.provide('status', {id: 'toast-anchor', priority: 1, element: anchor, placement: 'bottom-end', offset: 0});
  let region = null, list, more, clearAll, stopSwipe = null, stopTracking = null, replace = null, disposed = false;
  // the toasts, oldest first: {el, main (its action, else the ✕), close, fit, keeps (it has its ✕), life (its time, ms), left (what is to go), timer, since}
  const pile = [];
  // spread: the whole list shows; over: what the mouse is on; from: what had focus before it came into the region
  let spread = false, over = null, from = null, leaving = false, swiping = false;
  const t = (el, l) => i18n.text(el, l, 'x3');
  const clear = () => { for (const i of [...pile]) i.close(); };
  // the keys while a toast shows: F6 moves focus to the newest one's main button (a passing one gets its ✕ and stays while it has focus),
  // Alt+X and Alt+Shift+X dismiss the newest or all, Mod+Z runs the newest Undo; all but F6 outside text fields
  const keys = {}, KEYS = [
    ['toast.focus', 'F6', 'Notifications', i => i, i => { i.keeps = true; i.fit(); focusTo(i.main); }, e => e.key === 'F6'],
    ['toast.dismiss', 'Alt+X', 'Dismiss', i => i, i => i.close(), e => e.altKey && !e.shiftKey && e.code === 'KeyX'],
    ['toast.clear', 'Alt+Shift+X', 'Clear all', i => i, clear, e => e.altKey && e.shiftKey && e.code === 'KeyX'],
    ['toast.undo', 'Mod+Z', 'Undo', i => i.main.undo, i => i.main.click(), e => (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z'],
  ];
  const rekey = () => KEYS.forEach(([name, key, label, ok, go, is]) => {
    const last = () => pile.findLast(ok), b = last();
    if (b && !keys[name]) keys[name] = ui.commands ? ui.commands.register({name, keys: [key], label: i18n.cell(doc.documentElement, tr => tr(label), 'x3'), listed: false, overLayers: true, run: () => go(last())}) : plain(is, () => go(last()));
    else if (!b && keys[name]) keys[name] = keys[name](); // the disposer returns nothing
  });
  // no registries (the page kit): the same keys from a plain listener
  const plain = (is, run) => {
    const k = e => {
      const t = e.composedPath()[0];
      if (!e.defaultPrevented && is(e) && (e.key === 'F6' || (!t.isContentEditable && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) { e.preventDefault(); run(); }
    };
    doc.addEventListener('keydown', k);
    return () => doc.removeEventListener('keydown', k);
  };

  const host = () => ui.layers.topModal?.container ?? doc.body;
  const open = () => region?.matches(':popover-open');

  function track() {
    let raf = 0;
    const run = () => { raf = 0; if (open()) { for (const i of pile) i.fit(); A.place(region, 'status'); ends(); } };
    replace = run;
    const schedule = () => { if (!raf) raf = win.requestAnimationFrame(run); };
    const ro = new win.ResizeObserver(schedule);
    ro.observe(region);
    const vv = win.visualViewport;
    const outside = e => { if (spread && !e.composedPath().includes(region)) setSpread(false); };
    win.addEventListener('pointerdown', outside, true);
    A.addEventListener('change', schedule);
    win.addEventListener('resize', schedule);
    win.addEventListener('scroll', schedule, true);
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    run();
    return () => {
      win.cancelAnimationFrame(raf);
      ro.disconnect();
      win.removeEventListener('pointerdown', outside, true);
      A.removeEventListener('change', schedule);
      win.removeEventListener('resize', schedule);
      win.removeEventListener('scroll', schedule, true);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
    };
  }

  // Only the front toast's clock runs, so each gets its whole time in view: one that is covered keeps what it had left.
  // It stops too while the list is open, the mouse is on a toast or the keyboard's focus is in one (WCAG 2.2.1).
  // A clock that runs on has at least a short grace (never more than the toast's own time).
  function clocks() {
    const front = pile.findLast(i => i.el.isConnected), held = spread || over || swiping || region?.shadowRoot.querySelector('.t:focus-within,.more:focus-visible');
    for (const i of pile) {
      const stop = held || i !== front;
      if (stop && i.timer) {
        clearTimeout(i.timer);
        i.timer = 0;
        i.left = Math.max(Math.min(2000, i.life), i.left - (win.performance.now() - i.since));
      } else if (!stop && !i.timer && i.el.isConnected && i.left > 0 && i.left !== Infinity) {
        i.since = win.performance.now();
        i.timer = setTimeout(i.close, i.left);
      }
    }
  }

  const label = () => {
    const text = t(region, spread ? tr => tr('Show less') : tr => tr('Show {#} more', {count: pile.length - 1}));
    more.firstChild.textContent = text;
    more.setAttribute('aria-label', text); // the grip shows no words
    clearAll.firstChild.textContent = t(region, tr => tr('Clear all'));
  };

  // the open list fades at an end with more beyond it
  const ends = () => {
    list.classList.toggle('up', spread && list.scrollTop > 1);
    list.classList.toggle('down', spread && list.scrollHeight - list.clientHeight - list.scrollTop > 1);
  };

  /** One toast as it is; several as a pile (the newest in front) or, spread, as a list. */
  function layout() {
    const up = pile.filter(i => i.el.isConnected), n = up.length, front = up.at(-1);
    if (n < 2) spread = false;
    else if (up.some(i => i !== front && i.el.matches(':focus-within'))) spread = true; // never cover what has focus
    if (n > 1) for (const i of up) i.keeps = true; // several: each can be dismissed
    if ((n < 2 && more.matches(':focus')) || (!spread && clearAll.matches(':focus'))) focusTo(front?.main ?? from);
    more.hidden = n < 2;
    clearAll.hidden = !spread;
    if (n < 2 && over === more) over = null; // hidden, it gets no pointerleave
    list.classList.toggle('pile', n > 1 && !spread);
    list.classList.toggle('open', spread);
    list.style.setProperty('--peek', spread ? 0 : Math.min(2, Math.max(0, n - 1)));
    up.forEach((i, at) => {
      const d = spread ? 0 : n - 1 - at;
      i.el.classList.toggle('off', d > 0);
      i.el.classList.toggle('deep', d > 2);
      i.el.style.setProperty('--d', Math.min(d, 3));
    });
    if (n > 1) label();
    replace?.();
    ends();
    clocks();
  }

  function setSpread(on) {
    if (spread === on || pile.length < 2) return;
    const els = [more.parentNode, ...pile.map(i => i.el)], was = els.map(el => el.getBoundingClientRect().top);
    spread = on;
    layout();
    list.scrollTop = list.scrollHeight; // the newest is at the bottom
    ends();
    if (!ui.env().reducedMotion) els.forEach((el, i) => {
      const y = was[i] - el.getBoundingClientRect().top;
      if (y) el.animate([{transform: `translateY(${y}px)`}, {transform: 'none'}], {duration: 220, easing: 'cubic-bezier(.2,0,0,1)'});
    });
  }

  // hover only: a tap pauses nothing. On the element itself: Chromium sends no real pointerenter to a listener on the shadow root
  function hovers(el) {
    el.addEventListener('pointerenter', () => { if (ui.env().hover) { over = el; clocks(); } });
    el.addEventListener('pointerleave', () => { if (over === el) { over = null; clocks(); } });
  }

  function create() {
    region = doc.createElement('x3-toasts');
    const root = region.shadowRoot;
    list = root.lastElementChild;
    [more, clearAll] = root.firstElementChild.children;
    const on = (type, fn) => root.addEventListener(type, fn);
    hovers(more);
    list.addEventListener('scroll', ends, {passive: true});
    const inside = e => !e.relatedTarget || root.contains(e.relatedTarget);
    on('focusin', e => { if (!inside(e)) from = e.relatedTarget; clocks(); });
    on('focusout', e => {
      if (!inside(e)) { from = null; if (!leaving) setSpread(false); }
      queueMicrotask(clocks); // once focus has moved
    });
    clearAll.addEventListener('click', clear);
    // a press on a toast's buttons leaves the focus where it is (Safari would give it to nothing); one on its words too while
    // a text is being written (a phone's keyboard stays up), else they can be selected
    on('mousedown', e => { if (!e.target.closest('.msg') || editable(deepActive(doc))) e.preventDefault(); });
    // a finger's swipe: one way takes the front toast (in the open list, the one under it), the other all of them
    if (ui.mq('(any-pointer:coarse)')) import('./swipe.js').then(m => {
      if (!disposed) stopSwipe = m.swipe(ui, list, {clear, hold: on => { swiping = on; clocks(); },
        at: e => (spread ? pile.find(i => e.composedPath().includes(i.el)) : pile.findLast(i => i.el.isConnected))});
    });
    more.parentNode.addEventListener('keydown', e => { if (spread && e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); setSpread(false); } });
    // the grip: a pull away from the edge the toasts sit at opens the list, one back closes it; a tap or click does either
    let y = null, pulled = false;
    more.addEventListener('pointerdown', e => { if (!e.button) { y = e.clientY; pulled = false; try { more.setPointerCapture(e.pointerId); } catch { /* already lifted */ } } });
    more.addEventListener('pointermove', e => {
      if (y === null || Math.abs(e.clientY - y) < PULL) return;
      const r = region.getBoundingClientRect(), away = r.top + r.bottom > win.innerHeight ? e.clientY < y : e.clientY > y;
      y = e.clientY;
      pulled = true;
      setSpread(away);
    });
    for (const k of ['pointerup', 'pointercancel']) more.addEventListener(k, () => { y = null; });
    more.addEventListener('click', e => { if (!pulled || !e.detail) setSpread(!spread); pulled = false; });
  }

  function show() {
    if (!region) create();
    const h = host();
    if (region.parentNode !== h) { hide(); h.append(region); }
    if (!open()) { region.showPopover(); stopTracking = track(); }
  }
  function hide() {
    stopTracking?.(); stopTracking = replace = null;
    if (open()) region.hidePopover();
  }

  // A modal opened or closed: keep the region where it stays clickable.
  const onLayers = () => {
    if (!pile.length || !region || region.parentNode === host()) return;
    show();
  };
  ui.layers.addEventListener('change', onLayers);

  function toast(message, options) {
    show();
    const el = doc.createElement('div');
    el.className = 't';
    const msg = doc.createElement('span');
    msg.className = 'msg';
    el.append(msg);
    let action, onClose, act = null, gone = false, next = null; // next: the toast an update opened once this one was gone
    const close = () => {
      if (gone) return;
      gone = true;
      clearTimeout(me.timer);
      const at = pile.indexOf(me), focused = el.querySelector(':focus');
      pile.splice(at, 1);
      if (over === el) over = null;
      rekey();
      if (focused) { // focus goes back where it was, not to <body>; a keyboard going through the list stays in it
        leaving = true;
        const near = spread && focused.matches(':focus-visible') && (pile[at] ?? pile[at - 1])?.main;
        if (near) focusTo(near); else if (from?.isConnected) focusTo(from, {preventScroll: true}); // the page stays where it was scrolled to
        leaving = false;
      }
      unwatch();
      onClose?.();
      if (pile.length && !spread) el.classList.add('off'); // it fades over the one that comes to the front
      el.classList.add('out');
      layout();
      setTimeout(() => { el.remove(); if (!pile.length) hide(); }, disposed || ui.env().reducedMotion ? 0 : EXIT_MS);
    };
    const button = fn => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };
    // hidden only while the toast is just passing (`keeps`): any other may cover something the person needs now
    const x = button(close);
    x.innerHTML = win.customElements.get('x3-icon') ? '<x3-icon key="close"></x3-icon>' : '<span aria-hidden="true">\u2715</span>'; // the page kit defines no icons
    el.append(x);
    // chrome text is re-rendered when a catalogue arrives late (the shipped ones load on first use)
    const render = () => {
      msg.textContent = t(region, message);
      if (act) act.textContent = t(region, action.label);
      x.setAttribute('aria-label', t(region, tr => tr('Dismiss')));
      if (pile.length > 1) label();
    };
    // text that needs more than two lines beside the buttons gets the full width, the buttons in a row beneath
    const fit = () => {
      if (el.classList.contains('off')) return; // behind another: it has that one's size
      el.classList.remove('box'); // always measured as a row, so it cannot flip back and forth
      el.classList.toggle('quiet', !me.keeps);
      const long = msg.offsetHeight > 2.5 * parseFloat(win.getComputedStyle(msg).lineHeight);
      if (long) me.keeps = true; // it covers more, and takes longer to read
      el.classList.toggle('quiet', !me.keeps);
      el.classList.toggle('box', long);
    };
    const me = {el, close, fit, main: null, keeps: false, life: 0, left: 0, timer: 0, since: 0};
    // what the toast says and offers: its first state, and each update's
    const set = (m, o = {}) => {
      message = m;
      action = o.undo ? {label: tr => tr('Undo'), run: o.undo} : o.action;
      clearTimeout(me.timer);
      me.timer = 0;
      me.left = me.life = o.timeout ?? (action ? 10000 : 5000); // actions need time (WCAG 2.2.1)
      if (action || me.life > PASSING || !me.life) me.keeps = true; // and stays so: an ✕ that went as it was pressed would let the press through
      onClose = o.onClose ?? onClose;
      el.dataset.kind = o.kind ?? 'info';
      if (action && !act) x.before(act = button(() => { if (!gone) { const {run} = action; close(); run?.(); } }));
      if (!action && act) { if (act.matches(':focus')) x.focus(); act.remove(); act = null; }
      me.main = act ?? x;
      me.main.undo = !!o.undo;
      rekey();
      render();
      fit();
    };
    pile.push(me);
    set(message, options);
    const unwatch = i18n.watch(el, render);
    hovers(el);
    el.addEventListener('click', () => { if (el.classList.contains('off')) setSpread(true); }); // the edge of one behind
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); close(); } });
    while (pile.length > MAX) pile[0].close();
    // appended after the region is laid out, so screen readers announce the first message too
    win.requestAnimationFrame(() => { if (!gone) enter(); });
    const enter = () => {
      const end = list.scrollHeight - list.scrollTop - list.clientHeight < 8;
      list.append(el);
      layout();
      if (spread && end) list.scrollTop = list.scrollHeight;
    };
    // the caller's handle follows the message: once this toast is gone, a new state is a new toast
    const handle = () => (next ?? close)();
    handle.update = (m, o) => {
      if (disposed) return;
      if (next) next.update(m, o);
      else if (gone) next = toast(m, o);
      else {
        set(m, o);
        if (!el.isConnected) return;
        // news from behind comes to the front; in the open list it changes where it is
        if (!spread && pile.at(-1) !== me) { pile.push(...pile.splice(pile.indexOf(me), 1)); rekey(); enter(); } else layout();
      }
    };
    return handle;
  }

  return {
    show: toast,
    /** Dismiss every toast. */
    clear,
    /** The `<x3-toasts>` element, once the first toast has been shown. */
    get region() { return region; },
    dispose() {
      ui.layers.removeEventListener('change', onLayers);
      disposed = true;
      stopSwipe?.();
      clear(); // their timers end here, not later in a window that may be gone (a removed frame)
      hide();
      region?.remove();
      region = null;
      A.dispose();
    },
  };
}

// the sheets (one copy per document)
const TOAST_SHEET = /* @__PURE__ */ sheet(TOAST_CSS);

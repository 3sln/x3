// @3sln/x3/toast: `install(ui)` returns the toaster (`show(message, {action, undo, timeout, kind})`) and
// defines the `<x3-toasts>` region. The region is one `popover=manual` element holding a
// polite live region. It mounts inside the topmost modal while one is open (anything outside a modal is
// inert, so an Undo there would not be clickable), moves back to <body> when the modal closes, and is
// placed through the internal anchors seam by purpose `status`: bottom-centre of the visible viewport by
// default, or wherever a provider such as nook answers. Several toasts are a pile: the newest in front, the
// edges of the older ones behind it, and above it one control that opens the whole list (a grip to drag or tap for a
// finger, a worded button for a mouse). Every toast ends in an ✕. F6 moves focus to the newest toast (its action, else the ✕) and Mod+Z runs an Undo;
// focus that went into a toast goes back where it was when the toast goes.
import {single, driverOf, uiOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm} from '../../core/sheets.js';
import {i18n} from '../../core/i18n.js';
import {hover, touch} from '../../core/tokens.js';
import {anchors} from '../../internal/anchors.js';
import {focusTo} from '../../core/focus.js';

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
.t.off{position:absolute;inset:calc(var(--peek,0)*8px) 0 var(--x3-reserve-bottom);min-block-size:0;overflow:hidden;transform-origin:top;z-index:calc(0 - var(--d));translate:0 calc(var(--d)*-8px);scale:calc(1 - var(--d)*.05) 1;cursor:pointer}
.off>*{visibility:hidden}
.t.deep{opacity:0;pointer-events:none}
.open{justify-items:stretch;pointer-events:auto;overflow-y:auto;overscroll-behavior:contain;max-block-size:min(70dvh,calc(var(--x3-place-max-block,100dvh) - 2.75rem))}
.open .t{box-shadow:var(--x3-elevation-raised),inset 0 0 0 1px var(--x3-inverse-hover)}
@starting-style{.t{opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
.t.out{opacity:0;transition-duration:var(--x3-duration-2);transition-timing-function:var(--x3-ease-exit);}
.msg{flex:1;min-inline-size:0;overflow-wrap:anywhere;padding-inline-end:.5rem}
button{font:inherit;font-weight:var(--x3-weight-strong);color:var(--x3-fg-inverse);padding:.4rem .7rem;border:0;background:none;border-radius:var(--x3-radius-2);cursor:pointer;}
${hover('button:hover{background:var(--x3-inverse-hover);}')}
button:focus-visible{outline:2px solid var(--x3-fg-inverse);outline-offset:1px}
.box{flex-wrap:wrap;justify-content:flex-end;row-gap:0}
.box .msg{flex:none;inline-size:100%;box-sizing:border-box;padding-block:.4rem;max-block-size:50vh;overflow-y:auto}
.more{display:block;margin:0 auto;padding:0 0 .375rem;position:relative;z-index:1;pointer-events:auto;touch-action:none;font:var(--x3-weight-strong) var(--x3-text-xs)/1.4 var(--x3-font-ui)}
.more[hidden]{display:none}
.more span{display:block;padding:.25rem .75rem;border-radius:var(--x3-radius-full);background:var(--x3-surface-inverse);box-shadow:var(--x3-elevation-float),inset 0 0 0 1px var(--x3-inverse-hover)}
.more:focus-visible{outline:0}
.more:focus-visible span{outline:2px solid var(--x3-fg-inverse);outline-offset:-4px}
${hover('.more:hover{background:none}.more:hover span{background-image:linear-gradient(var(--x3-inverse-hover),var(--x3-inverse-hover))}')}
${touch(`button{min-block-size:2.75rem;min-inline-size:2.75rem}
.more{padding:1.5rem .5rem .25rem;cursor:grab}
.more span{box-sizing:border-box;inline-size:3.5rem;block-size:1rem;padding:6px 10px;font-size:0}
.more span::before{content:"";display:block;block-size:4px;border-radius:2px;background:var(--x3-fg-inverse)}`)}
@media (forced-colors:active){.more span{border:1px solid ButtonText;background:ButtonFace;color:ButtonText}.more span::before{background:ButtonText}.t{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}button{color:CanvasText}}
`;

const define = win => {
  if (win.customElements.get('x3-toasts')) return;
  win.customElements.define('x3-toasts', class X3Toasts extends win.HTMLElement {
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = '<button class="more" type="button" part="more" hidden><span></span></button><div class="list" role="status" aria-live="polite" part="list"></div>';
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
  let region = null, list, more, stopTracking = null, replace = null, disposed = false;
  // the toasts, oldest first: {el, main (its action, else the ✕), close, fit, life (its time, ms), left (what is to go), timer, since}
  const pile = [];
  // spread: the whole list shows; over: what the mouse is on; from: what had focus before it came into the region
  let spread = false, over = null, from = null, leaving = false;
  const t = (el, l) => i18n.text(el, l, 'x3');
  // the keys while a toast shows: F6 moves focus to the newest one's main button, Mod+Z (outside text fields) runs the newest Undo
  const keys = {}, KEYS = [['toast.focus', 'F6', 'Notifications', b => b, focusTo], ['toast.undo', 'Mod+Z', 'Undo', b => b.undo, b => b.click()]];
  const rekey = () => KEYS.forEach(([name, key, label, ok, go]) => {
    const last = () => pile.findLast(i => ok(i.main))?.main, b = last();
    if (b && !keys[name]) keys[name] = ui.commands ? ui.commands.register({name, keys: [key], label: i18n.cell(doc.documentElement, tr => tr(label), 'x3'), listed: false, overLayers: true, run: () => go(last())}) : plain(key, () => go(last()));
    else if (!b && keys[name]) keys[name] = keys[name](); // the disposer returns nothing
  });
  // no registries (the page kit): the same two keys from a plain listener, Mod+Z outside text fields only
  const plain = (key, run) => {
    const k = e => {
      const t = e.composedPath()[0];
      if (!e.defaultPrevented && (key === 'F6' ? e.key === 'F6' : (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !t.isContentEditable && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) { e.preventDefault(); run(); }
    };
    doc.addEventListener('keydown', k);
    return () => doc.removeEventListener('keydown', k);
  };

  const host = () => ui.layers.topModal?.container ?? doc.body;
  const open = () => region?.matches(':popover-open');

  function track() {
    let raf = 0;
    const run = () => { raf = 0; if (open()) { for (const i of pile) i.fit(); A.place(region, 'status'); } };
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
    const front = pile.findLast(i => i.el.isConnected), held = spread || over || region?.shadowRoot.querySelector('.t:focus-within,.more:focus-visible');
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
  };

  /** One toast as it is; several as a pile (the newest in front) or, spread, as a list. */
  function layout() {
    const up = pile.filter(i => i.el.isConnected), n = up.length, front = up.at(-1);
    if (n < 2) spread = false;
    else if (up.some(i => i !== front && i.el.matches(':focus-within'))) spread = true; // never cover what has focus
    if (n < 2 && more.matches(':focus')) focusTo(front?.main ?? from);
    more.hidden = n < 2;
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
    clocks();
  }

  function setSpread(on) {
    if (spread === on || pile.length < 2) return;
    const els = [more, ...pile.map(i => i.el)], was = els.map(el => el.getBoundingClientRect().top);
    spread = on;
    layout();
    list.scrollTop = list.scrollHeight; // the newest is at the bottom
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
    [more, list] = root.children;
    const on = (type, fn) => root.addEventListener(type, fn);
    hovers(more);
    const inside = e => !e.relatedTarget || root.contains(e.relatedTarget);
    on('focusin', e => { if (!inside(e)) from = e.relatedTarget; clocks(); });
    on('focusout', e => {
      if (!inside(e)) { from = null; if (!leaving) setSpread(false); }
      queueMicrotask(clocks); // once focus has moved
    });
    more.addEventListener('keydown', e => { if (spread && e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); setSpread(false); } });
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
        if (near) focusTo(near); else if (from?.isConnected) focusTo(from);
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
    // always there, whatever the timeout: a toast may cover something the person needs now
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
      el.classList.toggle('box', msg.offsetHeight > 2.5 * parseFloat(win.getComputedStyle(msg).lineHeight));
    };
    const me = {el, close, fit, main: null, life: 0, left: 0, timer: 0, since: 0};
    // what the toast says and offers: its first state, and each update's
    const set = (m, o = {}) => {
      message = m;
      action = o.undo ? {label: tr => tr('Undo'), run: o.undo} : o.action;
      clearTimeout(me.timer);
      me.timer = 0;
      me.left = me.life = o.timeout ?? (action ? 10000 : 5000); // actions need time (WCAG 2.2.1)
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
    clear() { for (const i of [...pile]) i.close(); },
    /** The `<x3-toasts>` element, once the first toast has been shown. */
    get region() { return region; },
    dispose() {
      ui.layers.removeEventListener('change', onLayers);
      disposed = true;
      for (const i of [...pile]) i.close(); // their timers end here, not later in a window that may be gone (a removed frame)
      hide();
      region?.remove();
      region = null;
      A.dispose();
    },
  };
}

// the sheets (one copy per document)
const TOAST_SHEET = /* @__PURE__ */ sheet(TOAST_CSS);

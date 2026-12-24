// @3sln/x3/toast: `install(ui)` returns the toaster (`show(message, {action, undo, timeout, kind})`) and
// defines the `<x3-toasts>` region. The region is one `popover=manual` element holding a
// polite live region. It mounts inside the topmost modal while one is open (anything outside a modal is
// inert, so an Undo there would not be clickable), moves back to <body> when the modal closes, and is
// placed through the internal anchors seam by purpose `status`: bottom-centre of the visible viewport by
// default, or wherever a provider such as nook answers. Every toast ends in an ✕. F6 moves focus to the newest toast (its action, else the ✕) and Mod+Z runs an Undo;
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
.list{display:grid;justify-items:center;gap:var(--x3-space-2);padding-block-end:var(--x3-reserve-bottom);}
.t{pointer-events:auto;display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:2.75rem;padding:.5rem;padding-inline-start:1rem;
  max-inline-size:100%;color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-3);
  box-shadow:var(--x3-elevation-sheet);font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui);
  transition:opacity var(--x3-duration-3) var(--x3-ease-enter),translate var(--x3-duration-3) var(--x3-ease-enter);}
@starting-style{.t{opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
.t.out{opacity:0;transition-duration:var(--x3-duration-2);transition-timing-function:var(--x3-ease-exit);}
.msg{flex:1;min-inline-size:0;overflow-wrap:anywhere;padding-inline-end:.5rem}
button{font:inherit;font-weight:var(--x3-weight-strong);color:var(--x3-fg-inverse);padding:.4rem .7rem;border:0;background:none;border-radius:var(--x3-radius-2);cursor:pointer;}
${hover('button:hover{background:var(--x3-inverse-hover);}')}
button:focus-visible{outline:2px solid var(--x3-fg-inverse);outline-offset:1px}
.box{flex-wrap:wrap;justify-content:flex-end;row-gap:0}
.box .msg{flex:none;inline-size:100%;box-sizing:border-box;padding-block:.4rem;max-block-size:50vh;overflow-y:auto}
${touch('button{min-block-size:2.75rem;min-inline-size:2.75rem}')}
@media (forced-colors:active){.t{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}button{color:CanvasText}}
`;

const define = win => {
  if (win.customElements.get('x3-toasts')) return;
  win.customElements.define('x3-toasts', class X3Toasts extends win.HTMLElement {
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = '<div class="list" role="status" aria-live="polite" part="list"></div>';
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

const MAX = 4; // toasts shown at once; the oldest makes way
const EXIT_MS = 160;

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
  let region = null, stopTracking = null, disposed = false;
  const items = new Set(), acts = []; // acts: the shown toasts' main buttons (the action, else the ✕), oldest first
  const t = (el, l) => i18n.text(el, l, 'x3');
  // the keys while a toast shows: F6 moves focus to the newest one's main button, Mod+Z (outside text fields) runs the newest Undo
  const keys = {}, KEYS = [['toast.focus', 'F6', 'Notifications', b => b, focusTo], ['toast.undo', 'Mod+Z', 'Undo', b => b.undo, b => b.click()]];
  const rekey = () => KEYS.forEach(([name, key, label, ok, go]) => {
    const b = acts.findLast(ok);
    if (b && !keys[name]) keys[name] = ui.commands ? ui.commands.register({name, keys: [key], label: i18n.cell(doc.documentElement, tr => tr(label), 'x3'), listed: false, overLayers: true, run: () => go(acts.findLast(ok))}) : plain(key, () => go(acts.findLast(ok)));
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
    const run = () => { raf = 0; if (open()) { for (const c of items) c.fit(); A.place(region, 'status'); } };
    const schedule = () => { if (!raf) raf = win.requestAnimationFrame(run); };
    const ro = new win.ResizeObserver(schedule);
    ro.observe(region);
    const vv = win.visualViewport;
    A.addEventListener('change', schedule);
    win.addEventListener('resize', schedule);
    win.addEventListener('scroll', schedule, true);
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    run();
    return () => {
      win.cancelAnimationFrame(raf);
      ro.disconnect();
      A.removeEventListener('change', schedule);
      win.removeEventListener('resize', schedule);
      win.removeEventListener('scroll', schedule, true);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
    };
  }

  function show() {
    region ??= doc.createElement('x3-toasts');
    const h = host();
    if (region.parentNode !== h) { hide(); h.append(region); }
    if (!open()) { region.showPopover(); stopTracking = track(); }
  }
  function hide() {
    stopTracking?.(); stopTracking = null;
    if (open()) region.hidePopover();
  }

  // A modal opened or closed: keep the region where it stays clickable.
  const onLayers = () => {
    if (!items.size || !region || region.parentNode === host()) return;
    show();
  };
  ui.layers.addEventListener('change', onLayers);

  function toast(message, options) {
    show();
    const list = region.shadowRoot.querySelector('.list');
    const el = doc.createElement('div');
    el.className = 't';
    const msg = doc.createElement('span');
    msg.className = 'msg';
    el.append(msg);
    let action, life, onClose, act = null, main = null;
    let timer = 0, gone = false, next = null, from = null; // next: the toast an update opened once this one was gone; from: what had focus before it came into this toast
    const close = () => {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      items.delete(close);
      acts.splice(acts.indexOf(main), 1); rekey();
      if (el.matches(':focus-within') && from?.isConnected) focusTo(from); // focus goes back where it was, not to <body>
      unwatch();
      onClose?.();
      el.classList.add('out');
      setTimeout(() => { el.remove(); if (!items.size) hide(); }, disposed || ui.env().reducedMotion ? 0 : EXIT_MS);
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
    };
    // text that needs more than two lines beside the buttons gets the full width, the buttons in a row beneath
    const fit = close.fit = () => {
      el.classList.remove('box'); // always measured as a row, so it cannot flip back and forth
      el.classList.toggle('box', msg.offsetHeight > 2.5 * parseFloat(win.getComputedStyle(msg).lineHeight));
    };
    const arm = ms => { clearTimeout(timer); if (life > 0 && life !== Infinity) timer = setTimeout(close, ms); };
    // what the toast says and offers: its first state, and each update's
    const set = (m, o = {}) => {
      message = m;
      action = o.undo ? {label: tr => tr('Undo'), run: o.undo} : o.action;
      life = o.timeout ?? (action ? 10000 : 5000); // actions need time (WCAG 2.2.1)
      onClose = o.onClose ?? onClose;
      el.dataset.kind = o.kind ?? 'info';
      if (action && !act) x.before(act = button(() => { if (!gone) { const {run} = action; close(); run?.(); } }));
      if (!action && act) { if (act.matches(':focus')) x.focus(); act.remove(); act = null; }
      const old = main;
      main = act ?? x;
      main.undo = !!o.undo;
      if (old) acts[acts.indexOf(old)] = main; else acts.push(main);
      rekey();
      render();
      fit();
    };
    set(message, options);
    const unwatch = i18n.watch(el, render);
    // paused while hovered or focused (WCAG 2.2.1), then a short grace period
    el.addEventListener('pointerenter', () => ui.env().hover && clearTimeout(timer)); // hover only: a tap pauses nothing
    el.addEventListener('pointerleave', () => ui.env().hover && arm(2000));
    el.addEventListener('focusin', e => { clearTimeout(timer); if (!from && e.relatedTarget && !el.contains(e.relatedTarget)) from = e.relatedTarget; });
    el.addEventListener('focusout', () => arm(2000));
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); close(); } });
    items.add(close);
    while (items.size > MAX) items.values().next().value();
    // appended after the region is laid out, so screen readers announce the first message too
    win.requestAnimationFrame(() => { if (!gone) { list.append(el); fit(); arm(life); } });
    // the caller's handle follows the message: once this toast is gone, a new state is a new toast
    const handle = () => (next ?? close)();
    handle.update = (m, o) => {
      if (disposed) return;
      if (next) next.update(m, o);
      else if (gone) next = toast(m, o);
      else { set(m, o); if (!el.matches(':focus-within') && !(ui.env().hover && el.matches(':hover'))) arm(life); else clearTimeout(timer); }
    };
    return handle;
  }

  return {
    show: toast,
    /** Dismiss every toast. */
    clear() { for (const d of [...items]) d(); },
    /** The `<x3-toasts>` element, once the first toast has been shown. */
    get region() { return region; },
    dispose() {
      ui.layers.removeEventListener('change', onLayers);
      disposed = true;
      for (const d of [...items]) d(); // their timers end here, not later in a window that may be gone (a removed frame)
      acts.length = 0;
      rekey();
      hide();
      region?.remove();
      region = null;
      A.dispose();
    },
  };
}

// the sheets (one copy per document)
const TOAST_SHEET = /* @__PURE__ */ sheet(TOAST_CSS);

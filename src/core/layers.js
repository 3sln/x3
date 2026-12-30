// ui.layers: the computed top-layer stack.
//
// The stack is derived from the document on every read, so it cannot go stale:
// open modal dialogs (including a plain `dialog.showModal()` that x3 never saw),
// open popovers, and anything pushed explicitly. Observers only exist to emit
// `change`; the getters never depend on them. Order is open order, which is the
// top layer's own order.
//
// Wiring in install(): `ui.layers = createLayers(document)`, one per window.

const NOT_A_LAYER = 'x3-tooltip,x3-toasts,[data-x3-layer=none]';

export function createLayers(doc) {
  const win = doc.defaultView;
  const target = new win.EventTarget();
  const pushed = []; // {el, container, modal, passive, surface, seq}
  const seqs = new WeakMap(); // native element -> open order
  const roots = new Set([doc]);
  let counter = 0, last = '', mark = 0, disposed = false;
  const cleanups = [];
  const lights = []; // light-dismiss surfaces (popovers x3 closes itself), in open order
  let armed = false;

  const isPopover = el => el.hasAttribute('popover');
  /** `n` and its ancestors, through shadow hosts. */
  const chain = n => { const a = []; for (; n; n = n.parentNode || n.host) a.push(n); return a; };
  const isOpen = el => isPopover(el) ? el.matches(':popover-open') : !!el.open;
  const seqOf = el => { let s = seqs.get(el); if (s == null) seqs.set(el, s = ++counter); return s; };

  /** Native overlays currently in the top layer, in every observed root. */
  function natives() {
    const out = [];
    for (const root of roots) {
      if (root !== doc && !root.isConnected) continue;
      for (const el of root.querySelectorAll('dialog[open],:popover-open')) {
        if (el.matches(NOT_A_LAYER)) continue;
        const modal = el.localName === 'dialog' && el.matches(':modal');
        // a non-modal dialog.show() is ordinary page content, not a top-layer overlay
        if (el.localName === 'dialog' && !modal && !isPopover(el)) continue;
        if (pushed.some(p => p.el === el || p.container === el)) continue;
        out.push({
          el, container: el, modal, native: true,
          passive: el.matches('[popover=manual],[popover=hint]'), surface: false, seq: seqOf(el),
        });
      }
    }
    return out;
  }
  const live = p => p.container.isConnected && (!(isPopover(p.container) || p.container.localName === 'dialog') || isOpen(p.container));
  const list = () => [...pushed.filter(live), ...natives()].sort((a, b) => a.seq - b.seq);
  function compute() {
    return list().map(({seq, ...e}) => Object.freeze({...e, native: !!e.native}));
  }
  const signature = now => now.map(e => `${e.seq}${e.modal ? 'm' : ''}${e.passive ? 'p' : ''}${e.surface ? 's' : ''}`).join(',');
  function refresh() {
    if (disposed) return;
    const now = list(), s = signature(now);
    if (s === last) return;
    last = s;
    // `opened`: the elements that entered the stack since the last change (an overlay answers these, even from a shadow root); a layer is new when its open order is past the last report's
    const ev = new win.Event('change');
    ev.opened = now.filter(e => e.seq > mark).map(e => e.el);
    mark = counter;
    target.dispatchEvent(ev);
  }

  const inside = (entry, node) => chain(node).some(n => n === entry.container || n === entry.el);

  /** Watch a root for native overlays: the document is watched from the start; call this for shadow roots. */
  function observe(root) {
    if (roots.has(root) || disposed) return () => {};
    roots.add(root);
    const stop = watch(root);
    refresh();
    return () => { stop(); roots.delete(root); refresh(); };
  }
  function watch(root) {
    // `open` is an attribute (dialog.showModal() sets it), so a plain showModal() is seen
    // without relying on dialog `toggle` events; popovers have no attribute, so use `toggle`.
    const mo = new win.MutationObserver(refresh);
    mo.observe(root, {subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'popover']});
    root.addEventListener('toggle', refresh, true);
    root.addEventListener('close', refresh, true);
    const stop = () => { mo.disconnect(); root.removeEventListener('toggle', refresh, true); root.removeEventListener('close', refresh, true); };
    cleanups.push(stop);
    return stop;
  }
  // ---- light dismiss: a popover is `manual` natively; a press outside the topmost light surface closes it (and what is above
  // the one pressed), unless the press sits in `data-x3-keep-open`. Nesting: a surface holds what is inside it, or anchored to it.
  const shown = () => lights.filter(e => e.matches(':popover-open'));
  // a press in a modal (a confirm opened from a surface) holds the surfaces outside it: they were open before it
  const near = (path, held, m = path.find(n => n.matches?.(':modal'))) => shown().findLast(e => (path.includes(e) && path[0] !== e) || held?.(e) || m && !chain(e).includes(m)) ?? null;
  const hideAbove = (c, only) => { const L = shown(); for (const e of L.slice(L.indexOf(c) + 1).reverse()) if (!only || only.includes(e)) e.hidePopover(); };
  const arm = () => { armed = true; light.then(m => disposed || cleanups.push(m.pointers(doc, near, shown, hideAbove))); };
  const light = import('./light.js'); // the press code is fetched with the page, so even the very first surface finds it loaded
  light.then(m => disposed || cleanups.push(m.menuKey(win))); // and the general context-menu key with it
  watch(doc);
  last = signature(list());
  mark = counter;

  return Object.defineProperties(target, {
    /** Entries `{el, container, modal, passive, surface, native}`, bottom to top. A fresh snapshot per read. */
    all: {get: compute},
    depth: {get: () => compute().length},
    /** The topmost layer's element, or null. */
    top: {get: () => compute().at(-1)?.el ?? null},
    /** Any open modal (a `:modal` dialog or a pushed modal). */
    modal: {get: () => compute().some(e => e.modal)},
    topModal: {get: () => compute().findLast(e => e.modal) ?? null},
    /** Any open layer that should pause app keys: every modal and every non-passive popover or menu. */
    blocking: {get: () => compute().some(e => e.modal || !e.passive)},
    /**
     * One step back in what is open on top, as Escape or a phone's Back: a dialog may refuse or go back one view. For the browser's Back.
     * True when something was open.
     */
    back: {value() {
      const c = compute().findLast(e => e.modal || !e.passive)?.container;
      if (!c) return false;
      if (c.localName !== 'dialog') c.hidePopover?.();
      else if (c.requestClose) c.requestClose();
      else if (c.dispatchEvent(new win.Event('cancel', {cancelable: true}))) c.close();
      return true;
    }},
    contains: {value: node => compute().some(e => inside(e, node))},
    /** Whether `node` sits in a dialog or popover that is not open: its layer is closed. */
    inClosed: {value: node => chain(node).some(n => n.matches?.('dialog:not([open]),[popover]:not(:popover-open)') && !n.matches(NOT_A_LAYER))},
    /** A command surface (palette, search, nook menu): focus inside it does not count as app focus. */
    isSurface: {value: node => pushed.some(p => p.surface && inside(p, node))},
    /**
     * Register a layer x3 itself opens. `container` is the element that is actually in the top layer when it
     * differs from `el`. A pushed popover or dialog counts only while open. `opening`: it is about to open (`beforetoggle`), so
     * nobody is told yet: a listener that opened something now would fail. Push it again once it is open.
     */
    push: {value(el, {modal = false, passive = false, container = el, surface = false, opening = false} = {}) {
      const i = opening ? pushed.findIndex(p => p.el === el) : -1;
      if (i >= 0) pushed.splice(i, 1);
      if (!pushed.some(p => p.el === el)) pushed.push({el, container, modal, passive, surface, seq: ++counter});
      opening || refresh();
    }},
    remove: {value(el) {
      const i = pushed.findIndex(p => p.el === el);
      if (i >= 0) pushed.splice(i, 1);
      lights.includes(el) && lights.splice(lights.indexOf(el), 1);
      refresh();
    }},
    observe: {value: observe},
    /** A light-dismiss surface is about to open (`beforetoggle`): close what is not its ancestor, then track it. `anchor`: where it opens from. */
    light: {value(el, anchor) {
      hideAbove(near([...chain(el), ...chain(anchor)]));
      this.remove(el); lights.push(el);
      armed || arm();
    }},
    /** Close the light-dismiss surfaces above `el` (it is closing: what opened from it goes with it). */
    hideAbove: {value: el => lights.includes(el) && hideAbove(el)},
    dispose: {value() { disposed = true; for (const c of cleanups) c(); cleanups.length = 0; roots.clear(); pushed.length = lights.length = 0; }},
  });
}

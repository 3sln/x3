// @3sln/ui/overlay: the one shared top overlay of a document. A single `popover=manual` element, found through
// `overlay(ui)`, that stays above everything else in the top layer while at least one lease is held. Pieces of ui (the capture
// toolbar) and apps take a lease and render into its `root`; they never fight each other, because this is the only thing in ui
// that keeps itself on top.
//
// `overlay(ui).lease({label?, order?}) -> {root, release()}`. Leases stack by `order` (lower first, default 0), then by the
// time taken (later on top). The overlay itself ignores the pointer (the app stays usable); each lease root takes it back for its
// own content. A lease root is `display: contents`: position what you render (usually `position: fixed`).
import {DEV} from '#dev';
import {focusTo} from '../core/focus.js';

const all = new WeakMap(); // document -> overlay
const RAISES = 6; // re-raises per second made in answer to another element's open, then it stops (a backstop against tools doing the same)
const STYLE = 'position:fixed;inset:0;margin:0;padding:0;border:0;background:none;overflow:visible;inline-size:auto;block-size:auto;max-inline-size:none;max-block-size:none;pointer-events:none;color:inherit';

/** The shared overlay of `ui`'s document. */
export function overlay(ui) {
  const {doc, win} = ui;
  let o = all.get(doc);
  if (o) return o;
  const leases = [];
  let el = null, off = null, seq = 0, raising = false, frameUsed = false, pending = false, warned = false;
  const stamps = [], handled = new Set(); // elements whose open the other listener already saw this frame
  // the same open reaches us twice (`toggle`, and the layers registry): answer it once
  const again = n => {
    if (handled.delete(n)) return true;
    handled.add(n); win.requestAnimationFrame(() => handled.delete(n));
    return false;
  };
  const inTop = n => { for (; n; n = n.parentNode || n.host) if (n.hasAttribute?.('data-x3-top')) return true; return false; };

  // Hosted in the topmost modal (a modal makes everything outside it inert, top-layer popovers included), else on the body;
  // shown again so it is the last thing in the top layer. Moving it keeps its content; focus stays on the control that had it.
  function place() {
    if (!el) return;
    const host = ui.layers.topModal?.container ?? doc.body;
    let active = doc.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    const kept = active && el.contains(active) ? active : null;
    if (el.parentNode !== host) host.append(el); // moving it closes the popover
    else if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover(); // one task: no frame is painted in between
    if (kept?.isConnected && !el.contains(doc.activeElement)) focusTo(kept);
  }
  // In answer to another element's open: at most once a frame (the rest wait for the next one) and RAISES a second.
  function react() {
    if (!el || raising) return;
    if (frameUsed) { pending = true; return; }
    const now = win.performance.now();
    while (stamps.length && now - stamps[0] > 1000) stamps.shift();
    if (stamps.length >= RAISES) {
      if (DEV && !warned) { warned = true; console.warn('x3ui overlay: stopped re-raising (something else keeps taking the top layer).'); }
      return;
    }
    stamps.push(now);
    frameUsed = true;
    raising = true;
    try { place(); } finally { raising = false; }
    win.requestAnimationFrame(() => { frameUsed = false; if (pending) { pending = false; react(); } });
  }
  function watch() {
    const ac = new AbortController();
    // events from the overlay's own content, and from any element that marks itself `data-x3-top`, are never answered
    doc.addEventListener('toggle', e => { if (e.newState === 'open' && !inTop(e.target) && !again(e.target)) react(); }, {capture: true, signal: ac.signal});
    // a different topmost modal (or none): a state, not a reaction, so it is always followed
    ui.layers.addEventListener('change', e => {
      // a layer opened inside a shadow root sends no `toggle` across it, but the layers registry reports it (once, not twice)
      if (el && e.opened?.filter(n => !inTop(n) && !again(n)).length) react();
      if (el && (!el.isConnected || el.parentNode !== (ui.layers.topModal?.container ?? doc.body))) place();
    }, {signal: ac.signal});
    return () => ac.abort();
  }

  o = {
    /** The overlay element while any lease is held (else null). */
    get element() { return el; },
    /** Take a place in the overlay: render into `root`, call `release()` when done. The overlay hides with the last lease. */
    lease({label, order = 0} = {}) {
      const root = doc.createElement('div');
      root.style.cssText = 'display:contents;pointer-events:auto';
      root.setAttribute('data-x3-keep-open', ''); // a press here never light-dismisses the app's popovers
      if (label) root.setAttribute('data-label', label);
      const l = {root, order, seq: seq++};
      leases.push(l);
      if (!el) {
        el = doc.createElement('div');
        el.setAttribute('popover', 'manual');
        el.setAttribute('data-x3-top', '');
        el.setAttribute('data-x3-layer', 'none');
        el.style.cssText = STYLE;
        off = watch();
        stamps.length = 0; // the cap is per session
      }
      leases.sort((a, b) => a.order - b.order || a.seq - b.seq);
      el.replaceChildren(...leases.map(x => x.root));
      place();
      return {
        root,
        release() {
          const i = leases.indexOf(l);
          if (i < 0) return;
          leases.splice(i, 1);
          root.remove();
          if (leases.length) return;
          off?.(); off = null;
          if (el.matches(':popover-open')) el.hidePopover();
          el.remove(); el = null; pending = false;
        },
      };
    },
  };
  all.set(doc, o);
  return o;
}

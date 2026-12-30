// Tooltips, generated from what is already on the page.
//
// A target is an element with `data-tip`, or an icon-only button/link/role=button that has an
// `aria-label`. The tooltip shows that label plus `aria-keyshortcuts` rendered for the platform
// (`showAria`). It opens on mouse or pen hover (after 550 ms; at once while "warm" or while another
// is showing) and on keyboard focus (`:focus-visible`, 250 ms); never on touch, in touch mode (`input: 'touch'`) or on a
// press. It is hoverable (WCAG 1.4.13: the pointer may rest over it; leaving its box closes it) but never takes a
// press (pointer-events:none: the control underneath gets it, and the press dismisses the tooltip), dismissed by
// Escape (consumed), scroll, press, pointer capture and the pointer leaving the window, and is a `popover=manual` so it never closes an open menu and nothing light-dismisses it.
import {place, loadCallout} from './place.js';
import {showAria} from './keys-display.js';
import {gesture} from './gesture.js';
import {delegate} from './delegate.js';
import {sheet} from './sheet.js';
import {norm as x3Norm} from './sheets.js';

export const TOOLTIP_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;max-inline-size:18rem;pointer-events:none;opacity:0;transition:opacity var(--x3-duration-2) var(--x3-ease-standard),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete}
:host(:popover-open){display:block;opacity:1}
@starting-style{:host(:popover-open){opacity:0}}
.b{display:flex;align-items:center;gap:.5rem;margin:8px;padding:.3rem .55rem;font:var(--x3-weight-regular) var(--x3-text-xs)/1.4 var(--x3-font-ui);
  color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-2);box-shadow:var(--x3-elevation-float);}
.k:empty{display:none}
.k{color:var(--x3-fg-inverse-muted);font-family:var(--x3-font-sans);letter-spacing:.04em;direction:ltr;}
@media (forced-colors:active){.b{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}.k{color:CanvasText}}
:host([data-x3-arrow]){border-radius:var(--x3-radius-2);--x3-arrow-bg:var(--x3-surface-inverse)}:host([data-x3-arrow]) .b{margin:0;background:none;box-shadow:none;border:0}
`;
const TOOLTIP = /* @__PURE__ */ sheet(TOOLTIP_CSS); // the element's own

export function makeTooltip(win) {
  return class X3Tooltip extends win.HTMLElement {
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = '<div class="b" part="surface"><span class="l"></span><span class="k"></span></div>';
    }
    connectedCallback() {
      this.setAttribute('popover', 'manual'); // closes itself: no light dismiss, and it never closes an open menu
      this.setAttribute('role', 'tooltip');
    }
    adopt(sheets) { this.shadowRoot.adoptedStyleSheets = sheets; }
    showFor(target, label, shortcut) {
      this.shadowRoot.querySelector('.l').textContent = label;
      this.shadowRoot.querySelector('.k').textContent = shortcut || '';
      if (!this.matches(':popover-open')) this.showPopover();
      // `data-tip-arrow` on the target: a callout whose arrow points at it (a small control in a dense row)
      place(this, target, {placement: target.dataset.tipPlacement || 'top-center', offset: 0, arrow: target.hasAttribute('data-tip-arrow') && {size: 6, gap: 2}});
    }
    hide() { if (this.matches(':popover-open')) { this.hidePopover(); return true; } }
  };
}

/** Start tooltips for a package. Returns `{dispose, hide, enabled}`. */
export function startTooltips(ui) {
  // timers run on the document's own window, so they end with it (an iframe removed while a tooltip is pending): never this module's realm
  const doc = ui.doc, W = ui.win;
  // touch mode: nothing hovers (an over/out inside one shadow root never reaches the window, where touch mode makes every pointer a finger)
  let tip = null, pend = null, timer = 0, hideTimer = 0, warmUntil = 0, current = null, lastPointer = ui.options.input || 'mouse', viaFocus = false;
  const get = () => {
    if (!tip) { tip = doc.createElement('x3-tooltip'); tip.adopt([x3Norm(tip.shadowRoot), TOOLTIP(tip.shadowRoot)]); }
    const host = ui.layers.topModal?.container ?? doc.body; // a modal makes everything outside it inert
    if (tip.parentNode !== host) { tip.hide(); host.append(tip); }
    return tip;
  };
  const findTarget = path => {
    for (const n of path) if (n.nodeType === 1 && (n.hasAttribute('data-tip') || n.matches('button[aria-label],a[aria-label],[role=button][aria-label]') && !n.textContent.trim())) return n;
  };
  const left = () => { if (current && !(current.isConnected && current.checkVisibility())) hide(); };
  // the target went: only Chromium sends a blur then. Hidden, it has no size; Firefox reports no size for a removed one
  const gone = new W.ResizeObserver(left), off2 = new W.MutationObserver(left);
  const keep = () => hideTimer = W.clearTimeout(hideTimer), stop = () => { W.clearTimeout(timer); keep(); };
  const show = (el, delay, focus) => {
    stop();
    viaFocus = focus;
    pend = el;
    const wait = el.hasAttribute('data-tip-arrow') && loadCallout(); // an arrowed one needs the callout part: fetched while it waits
    timer = W.setTimeout(() => { // a target gone since names nothing
      if (wait) return void wait.then(() => pend === el && show(el, 0, focus));
      const l = el.isConnected && (el.getAttribute('data-tip') || el.getAttribute('aria-label')), ks = el.getAttribute('aria-keyshortcuts');
      if (!l) return;
      current = el;
      gone.observe(el, {box: 'border-box'});
      off2.observe(el.getRootNode(), {childList: true, subtree: true});
      get().showFor(el, l, ks ? showAria(ks, el) : '');
    }, current || performance.now() < warmUntil ? 0 : delay);
  };
  const hide = quiet => {
    stop();
    gone.disconnect(); off2.disconnect();
    pend = null;
    if (current) warmUntil = performance.now() + 400, current = null;
    return tip?.hide() && quiet !== true;
  };

  const over = e => {
    if (e.pointerType === 'touch' || ui.options.input || gesture.active.length) return;
    const b = current && tip.getBoundingClientRect(), t = findTarget(e.composedPath()), g = current && tip.hasAttribute('data-x3-arrow') ? 9 : 0;
    // hoverable: a pointer over the tooltip's box (its margin, or for an arrowed one the arrow's reach, bridges the gap to the target), or back on the target, keeps it
    if (b && e.clientX > b.left - g && e.clientX < b.right + g && e.clientY > b.top - g && e.clientY < b.bottom + g || t && t === current) keep();
    else if (t) show(t, 550);
    else if (!viaFocus) { W.clearTimeout(timer); if (current) hideTimer ||= W.setTimeout(hide, 150); } // left the trigger and the tooltip: the pointer must not keep it open
  };
  // one capture delegation, into shadow roots too: an over/focus move or a scroll inside a root never reaches the document
  const off = delegate(doc, {
    pointerdown: e => { lastPointer = ui.options.input || e.pointerType; hide(); },
    // a pressed or captured pointer (a drag) names nothing; nor does one that left the window (a handle at the screen's edge)
    gotpointercapture: hide,
    pointerout: e => e.relatedTarget || hide(),
    keydown: e => {
      // Cancel pending tips too. Block the browser's close request only if a visible tip was dismissed.
      // One that a key's focus brought in an open popover or dialog leaves the Escape to that: it was not asked for.
      // Nor does the tooltip of what is behind an open layer take it (the button whose menu just opened).
      if (e.key !== 'Escape' || !current) return void (e.key === 'Escape' && hide());
      const top = ui.layers.all.findLast(l => l.modal || !l.passive)?.container;
      let n = top && current;
      while (n && n !== top) n = n.parentNode || n.host;
      if (hide(top && !n || viaFocus && ui.layers.contains(current))) { e.preventDefault(); e.stopPropagation(); }
    },
    scroll: hide,
    // per-event pointerType: an iPad with a trackpad gets tooltips, a finger never does. Move too: sliding along a rail away from the tooltip crosses no element
    pointerover: over, pointermove: e => current && over(e),
    focusin: e => {
      if (lastPointer === 'touch') return; // focus a finger caused names nothing
      const t = findTarget(e.composedPath());
      if (t && t.matches(':focus-visible')) show(t, 250, true); else hide();
    },
    focusout: () => lastPointer === 'touch' || hide(),
  }, true);
  let live = true;
  return {
    hide,
    get enabled() { return live; },
    dispose() {
      if (!live) return;
      live = false;
      stop();
      off();
      tip?.remove(); tip = null;
    },
  };
}

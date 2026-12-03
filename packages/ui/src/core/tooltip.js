// Tooltips, generated from what is already on the page.
//
// A target is an element with `data-tip`, or an icon-only button/link/role=button that has an
// `aria-label`. The tooltip shows that label plus `aria-keyshortcuts` rendered for the platform
// (`showAria`). It opens on mouse or pen hover (after 550 ms; at once while "warm" or while another
// is showing), on keyboard focus (`:focus-visible`, 250 ms) and on a touch long-press (480 ms, until
// the finger lifts; the press then does not activate), never on a tap. It is hoverable (WCAG 1.4.13),
// dismissed by Escape (consumed), scroll and press, and is a `popover=hint` so it never closes an open menu.
import {place} from './place.js';
import {showAria} from './keys-display.js';
import {gesture, claim} from './gesture.js';
import {delegate} from './delegate.js';

export const TOOLTIP_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;max-inline-size:18rem;}
:host{opacity:0;transition:opacity var(--x3-duration-2) var(--x3-ease-standard),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
:host(:popover-open){display:block;opacity:1}
:host::before{content:"";position:absolute;inset:-8px}
@starting-style{:host(:popover-open){opacity:0}}
.b{display:flex;align-items:center;gap:.5rem;padding:.3rem .55rem;font:var(--x3-weight-regular) var(--x3-text-xs)/1.4 var(--x3-font-ui);
  color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-2);box-shadow:var(--x3-elevation-float);}
.k:empty{display:none}
.k{color:var(--x3-fg-inverse-muted);font-family:var(--x3-font-sans);letter-spacing:.04em;direction:ltr;}
@media (forced-colors:active){.b{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}.k{color:CanvasText}}
`;

export function makeTooltip(win) {
  return class X3Tooltip extends win.HTMLElement {
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = '<div class="b" part="surface"><span class="l"></span><span class="k"></span></div>';
    }
    connectedCallback() {
      // popover=hint never closes auto popovers (open menus); older engines fall back to manual
      const probe = this.ownerDocument.createElement('div');
      probe.popover = 'hint';
      this.setAttribute('popover', probe.popover === 'hint' ? 'hint' : 'manual');
      this.setAttribute('role', 'tooltip');
      this.dataset.x3Layer = 'none'; // never a layer: it blocks nothing
    }
    adopt(sheets) { this.shadowRoot.adoptedStyleSheets = sheets; }
    showFor(target, label, shortcut) {
      this.shadowRoot.querySelector('.l').textContent = label;
      this.shadowRoot.querySelector('.k').textContent = shortcut || '';
      if (!this.matches(':popover-open')) this.showPopover();
      place(this, target, {placement: target.dataset.tipPlacement || 'top-center', offset: 8});
    }
    hide() { if (this.matches(':popover-open')) this.hidePopover(); }
  };
}

/** Start tooltips for a package. Returns `{dispose, hide, enabled}`. */
export function startTooltips(ui) {
  const doc = ui.doc, win = ui.win;
  let tip = null, timer = 0, hideTimer = 0, warmUntil = 0, current = null, lastPointer = 'mouse', viaFocus = false, hold = 0;
  const get = () => {
    if (!tip) { tip = doc.createElement('x3ui-tooltip'); tip.adopt?.([ui.css.base, ui.css.tooltip].filter(Boolean)); }
    const host = ui.layers.topModal?.container ?? doc.body; // a modal makes everything outside it inert
    if (tip.parentNode !== host) { tip.hide?.(); host.append(tip); }
    return tip;
  };
  const labelOf = n => n.getAttribute('data-tip') || n.getAttribute('aria-label');
  const findTarget = path => {
    for (const n of path) {
      if (!(n instanceof win.Element)) continue;
      if (n.hasAttribute('data-tip')) return n;
      if (n.matches('button[aria-label],a[aria-label],[role=button][aria-label]') && !n.textContent.trim()) return n;
    }
    return null;
  };
  const show = (el, delay, focus = false) => {
    clearTimeout(timer); clearTimeout(hideTimer);
    viaFocus = focus;
    timer = setTimeout(() => {
      if (!el.isConnected || !labelOf(el)) return;
      current = el;
      const ks = lastPointer !== 'touch' && el.getAttribute('aria-keyshortcuts'); // a finger has no keyboard: name only
      get().showFor(el, labelOf(el), ks ? showAria(ks, el) : '');
    }, current || performance.now() < warmUntil ? 0 : delay);
  };
  const hide = () => {
    clearTimeout(timer); clearTimeout(hideTimer);
    if (current) warmUntil = performance.now() + 400;
    current = null;
    tip?.hide();
  };

  // one capture delegation, into shadow roots too: an over/focus move or a scroll inside a root never reaches the document
  const off = delegate(doc, {
    pointerdown: e => {
      lastPointer = e.pointerType; hide(); clearTimeout(hold);
      // long-press names an icon button on touch; inside a context-menu target the long-press is the menu's
      const t = e.pointerType === 'touch' && findTarget(e.composedPath());
      if (t && !t.closest('.x3-context')) hold = setTimeout(() => { if (claim(e, {owner: t})) show(t, 0); }, 480);
    },
    pointerup: e => { clearTimeout(hold); if (e.pointerType === 'touch') hide(); },
    pointercancel: () => { clearTimeout(hold); hide(); },
    keydown: e => { if (e.key === 'Escape' && current) { e.stopPropagation(); hide(); } }, // closes only the tooltip: focus stays, the app never sees it
    scroll: hide,
    // per-event pointerType: an iPad with a trackpad gets tooltips, a finger never does
    pointerover: e => {
      if (e.pointerType === 'touch' || gesture.active.length) return;
      const path = e.composedPath();
      if (tip && path.includes(tip)) { clearTimeout(hideTimer); return; } // hoverable
      const t = findTarget(path);
      if (t && t !== current) show(t, 550);
      else if (!t && !viaFocus) { clearTimeout(timer); if (current) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 150); } }
    },
    focusin: e => {
      const t = findTarget(e.composedPath());
      if (t && lastPointer !== 'touch' && t.matches(':focus-visible')) show(t, 250, true); else hide();
    },
    focusout: hide,
  }, true);
  let live = true;
  return {
    hide,
    get enabled() { return live; },
    dispose() {
      if (!live) return;
      live = false;
      clearTimeout(timer); clearTimeout(hideTimer); clearTimeout(hold);
      off();
      tip?.remove(); tip = null;
    },
  };
}

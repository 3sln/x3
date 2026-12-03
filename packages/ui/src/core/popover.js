// <x3ui-popover>: a top-layer surface anchored to an element or a point.
//
// Native Popover API for the top layer, light dismiss and Escape; `place.track` for position
// (flip, shift, caps, and closing when the anchor leaves its clip); a bottom sheet below the
// compact breakpoint. The host carries only positioning; the visible surface is a shadow part.
//
//   <button popovertarget="p">Open</button>
//   <x3ui-popover id="p" placement="bottom-start" label="Filters">...</x3ui-popover>
//
// Attributes: placement (`side[-align]`, default bottom-start), presentation (auto|popover|sheet),
// anchor (id of the anchor, same tree), label (sheet title), popover (auto|manual), surface.
// Custom states: :state(sheet), :state(top), :state(free) (no anchor: centred).
import {place} from './place.js';
import {gesture} from './gesture.js';

export const KEY = Symbol.for('@3sln/ui');
/** The package installed for the element's document, or null. */
export const uiOf = el => el.ownerDocument?.defaultView?.[KEY]?.packages.get(el.ownerDocument) ?? null;
export const deepActive = root => {
  let a = root.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
export const setState = (internals, name, on) => {
  try { on ? internals.states.add(name) : internals.states.delete(name); } catch { /* no custom states */ }
};
/** Focus `el` again once an overlay closes, unless the user already moved focus somewhere real. */
export function restoreFocus(doc, el, within) {
  const ae = deepActive(doc);
  if (el?.isConnected && el.checkVisibility?.() !== false && (!ae || ae === doc.body || within(ae))) el.focus({preventScroll: true});
}

/**
 * Drag a sheet down by its grip to dismiss it. `target` is what moves, `dismiss()` closes it.
 * Motion goes through ui.motion, so reduced motion fades instead of sliding.
 */
export function sheetDrag(ui, grip, target, dismiss) {
  let t0 = 0, dy = 0;
  const move = el => { el.style.translate = `0 ${dy}px`; };
  return gesture.drag(grip, {
    axis: 'y', threshold: 4,
    onDown: () => { t0 = performance.now(); dy = 0; },
    onStart: () => { target.style.transition = 'none'; },
    onMove: (e, g) => { dy = Math.max(0, e.clientY - g.y); move(target); },
    onEnd: () => {
      const v = dy / Math.max(1, performance.now() - t0);
      const from = `0 ${dy}px`;
      target.style.removeProperty('transition');
      if (dy > target.offsetHeight * 0.3 || v > 0.6) {
        const a = target.animate([{translate: from}, {translate: '0 100%'}], ui.motion.timing('sheet-down'));
        a.finished.then(() => { dismiss(); target.style.removeProperty('translate'); a.cancel(); }, () => {});
      } else {
        target.style.removeProperty('translate');
        target.animate([{translate: from}, {translate: '0 0'}], ui.motion.timing('sheet-up', {fill: 'none'}));
      }
    },
    onCancel: () => { target.style.removeProperty('transition'); target.style.removeProperty('translate'); },
  });
}

export const POPOVER_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;color:var(--x3-fg);
  font-size:var(--x3-control-text);
  max-inline-size:min(var(--x3ui-popover-max-inline-size,22rem),var(--x3-place-max-inline,100vw));
  max-block-size:var(--x3-place-max-block,none);}
:host{opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px));
  transition:opacity var(--x3-duration-2) var(--x3-ease-exit),translate var(--x3-duration-2) var(--x3-ease-exit),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
:host(:popover-open){display:flex;flex-direction:column;opacity:1;translate:0 0;transition-duration:var(--x3-duration-3);transition-timing-function:var(--x3-ease-enter);}
@starting-style{:host(:popover-open){opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px))}}
:host(:state(top)){--x3-rise-from:-6px}
:host(:state(free)){inset:0;margin:auto;inline-size:fit-content;block-size:fit-content}
.surface{flex:1 1 auto;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-1);min-inline-size:min(12rem,100%);
  background:var(--x3-surface-float);border-radius:var(--x3-radius-float);
  box-shadow:var(--x3-elevation-float),inset 0 1px 0 var(--x3-edge-light),0 0 0 1px var(--x3-line);}
:host(:state(sheet)){inset:auto 0 var(--x3-keyboard-inset) 0;inline-size:100%;max-inline-size:none;
  max-block-size:min(85dvh,calc(100dvh - var(--x3-keyboard-inset) - 3rem));--x3-rise-from:100%;}
:host(:state(sheet):popover-open){transition-duration:var(--x3-duration-4)}
:host(:state(sheet)) .surface{min-inline-size:0;border-radius:var(--x3-radius-sheet) var(--x3-radius-sheet) 0 0;
  padding:var(--x3-space-2) var(--x3-space-2) calc(var(--x3-space-3) + var(--x3-inset-bottom));box-shadow:var(--x3-elevation-sheet);}
:host(:state(sheet))::backdrop{background:var(--x3-scrim);opacity:0;transition:opacity var(--x3-duration-3),overlay var(--x3-duration-3) allow-discrete,display var(--x3-duration-3) allow-discrete;}
:host(:state(sheet):popover-open)::backdrop{opacity:1}
@starting-style{:host(:state(sheet):popover-open)::backdrop{opacity:0}}
.grip{display:none}
:host(:state(sheet)) .grip{display:flow-root;min-block-size:2.75rem;margin:calc(-1 * var(--x3-space-2)) calc(-1 * var(--x3-space-2)) 0;touch-action:none;cursor:grab;}
:host(:state(sheet)) .grip::before{content:"";display:block;inline-size:2.25rem;block-size:4px;border-radius:2px;background:var(--x3-line-strong);margin:.5rem auto 0;}
.head{display:none}
:host(:state(sheet)) .head:not(:empty){display:block;padding:var(--x3-space-2) var(--x3-space-4);
  font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);}
@media (forced-colors:active){
  .surface{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}
  :host(:state(sheet)) .grip::before{background:CanvasText}
}
`;

export function makePopover(win) {
  return class X3Popover extends win.HTMLElement {
    static get observedAttributes() { return ['label']; }
    /** Element or `{x, y}` point the popover is placed against. Set by show(anchor) or resolved on open. */
    anchor = null;
    #int = null; #stop = null; #restore = null; #pres = 'popover'; #unwatch = null; #drag = null; #ready = false; #swap = null;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      const root = this.attachShadow({mode: 'open'});
      // the grip is the sheet's whole top: edge, handle and title all drag it
      root.innerHTML = '<div class="surface" part="surface"><div class="grip" part="grip"><div class="head" part="head"></div></div><slot></slot></div>';
      this.addEventListener('beforetoggle', e => this.#before(e));
      this.addEventListener('keydown', this.#esc);
      this.addEventListener('toggle', e => this.#toggled(e));
    }

    /** Sheet names this element adopts after `base`. */
    get sheetNames() { return ['popover']; }
    /** Re-render locale-dependent chrome text (called on connect and on i18n refresh). */
    refreshText() {
      const label = this.getAttribute('label');
      this.shadowRoot.querySelector('.head').textContent = this.#pres === 'sheet' ? label || '' : '';
      if (label) this.setAttribute('aria-label', label);
    }

    connectedCallback() {
      if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto');
      if (!this.hasAttribute('role')) this.setAttribute('role', 'dialog');
      const ui = uiOf(this);
      if (ui && !this.#ready) {
        this.#ready = true;
        this.shadowRoot.adoptedStyleSheets = [ui.css.base, ...this.sheetNames.map(n => ui.css[n])].filter(Boolean);
        this.#drag = sheetDrag(ui, this.shadowRoot.querySelector('.grip'), this, () => this.hidePopover());
        this.#unwatch = ui.i18n.watch(this, () => this.refreshText());
      }
      this.refreshText();
    }
    disconnectedCallback() {
      this.#close();
      if (this.#ready) { this.#drag?.(); this.#unwatch?.(); this.#ready = false; this.#drag = this.#unwatch = null; }
    }
    attributeChangedCallback() { if (this.isConnected) this.refreshText(); }

    get placement() { return this.getAttribute('placement') || 'bottom-start'; }
    /** The resolved presentation while open: 'popover' or 'sheet'. */
    get presentation() { return this.#pres; }
    get #wanted() {
      const p = this.getAttribute('presentation') || 'auto';
      return p === 'auto' ? (uiOf(this)?.env().compact ? 'sheet' : 'popover') : p;
    }
    get open() { return this.matches(':popover-open'); }
    show(anchor) { if (anchor) this.anchor = anchor; if (!this.open) this.showPopover(); }
    hide() { if (this.open) this.hidePopover(); }
    toggle(anchor) { this.open ? this.hide() : this.show(anchor); }
    /** Called once the popover is open and placed (menus focus here). A sheet takes focus. */
    opened() { if (this.#pres === 'sheet') { this.tabIndex = -1; this.focus({preventScroll: true}); } }

    // Escape that closes this popover is consumed, so app keys under it never see it. Listening here
    // (bubble) lets content inside handle Escape first; the document capture listener covers focus
    // left outside the popover (on its trigger).
    #esc = e => {
      if (e.key === 'Escape' && !e.defaultPrevented && this.popover === 'auto' && uiOf(this)?.layers.top === this
        && (e.currentTarget === this) === e.composedPath().includes(this)) {
        e.preventDefault(); e.stopPropagation(); this.hide();
      }
    };

    #before(e) {
      // a popovertarget press from another invoker closes it: reopen at that invoker (one press switches)
      if (e.newState !== 'open') { this.#swap = e.source !== this.anchor && e.source?.isConnected ? e.source : null; return; }
      if (!this.anchor) {
        const root = this.getRootNode(), id = this.getAttribute('anchor');
        // popovertarget IDREFs are tree-scoped: look in this element's own tree (shadow roots too)
        this.anchor = e.source ?? (id && root.getElementById?.(id)) ?? (this.id && root.querySelector?.(`[popovertarget="${this.id}"]`)) ?? null;
      }
      this.#pres = this.#wanted;
      setState(this.#int, 'sheet', this.#pres === 'sheet');
      setState(this.#int, 'free', this.#pres !== 'sheet' && !this.anchor);
      this.refreshText();
      this.#restore = deepActive(this.ownerDocument);
    }

    #toggled(e) {
      const ui = uiOf(this), win = this.ownerDocument.defaultView;
      if (e.newState === 'open') {
        ui?.layers.push(this, {passive: this.getAttribute('popover') === 'manual', surface: this.hasAttribute('surface')});
        this.ownerDocument.addEventListener('keydown', this.#esc, true);
        if (this.#pres !== 'sheet' && this.anchor) {
          this.#stop = place.track(this, this.anchor, {
            placement: this.placement,
            onPlace: r => setState(this.#int, 'top', r.side === 'top'),
            onClose: () => this.hide(), // the anchor left its clip or went away
          });
        }
        this.dispatchEvent(new win.CustomEvent('x3ui-open', {bubbles: true, composed: true}));
        this.opened();
      } else {
        this.#close();
        const keep = this.#restore; this.#restore = null;
        restoreFocus(this.ownerDocument, keep, n => this.contains(n) || this.shadowRoot.contains(n));
        this.dispatchEvent(new win.CustomEvent('x3ui-close', {bubbles: true, composed: true}));
        if (this.#swap) { this.show(this.#swap); this.#swap = null; }
      }
    }

    #close() {
      this.#stop?.(); this.#stop = null;
      uiOf(this)?.layers.remove(this);
      this.ownerDocument.removeEventListener('keydown', this.#esc, true);
      for (const p of ['left', 'top', 'inset', 'position', 'margin', '--x3-place-max-inline', '--x3-place-max-block']) this.style.removeProperty(p);
      const id = this.getAttribute('anchor');
      this.anchor = id ? this.getRootNode().getElementById?.(id) ?? null : null;
    }
  };
}

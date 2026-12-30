// <x3-popover>: a top-layer surface anchored to an element or a point.
//
// Native Popover API for the top layer (always `popover=manual`: ui owns light dismiss, in layers.js, so a press can opt out with
// `data-x3-keep-open`), Escape and Back; `place.track` for position
// (flip, shift, caps, and closing when the anchor leaves its clip); a bottom sheet below the
// compact breakpoint. The host carries only positioning; the visible surface is a shadow part.
//
//   <button popovertarget="p">Open</button>
//   <x3-popover id="p" placement="bottom-start" label="Filters">...</x3-popover>
//
// Attributes: placement (`side[-align]`, default bottom-start), presentation (auto|popover|sheet),
// anchor (id of the anchor, same tree), beside (a card beside a text being written: it never takes the focus, see beside.js), label (its name, and the sheet's title when the content has no heading), popover (auto: light dismiss by ui, the default|manual), surface.
// Custom states: :state(sheet), :state(top), :state(flip) (placed on the far side), :state(free) (no anchor: centred).
import {place} from './place.js';
import {focusTo} from './focus.js';
import {sheet} from './sheet.js';
import {norm as x3Norm, focus as x3Focus, grip as x3Grip} from './sheets.js';

export const KEY = Symbol.for('@3sln/x3');
/** The `ui` installed for the node's document (an element anywhere, in a shadow root too, or the document itself), or null. */
export const uiOf = n => { const d = n?.ownerDocument ?? n; return d?.defaultView?.[KEY]?.packages.get(d) ?? null; };
export const deepActive = root => {
  let a = root.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
/** What Tab stops at, by markup. */
export const STOPS = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
export const setState = (internals, name, on) => {
  try { on ? internals.states.add(name) : internals.states.delete(name); } catch { /* no custom states */ }
};
/** Focus `el` again once an overlay closes, unless the user already moved focus somewhere real. */
export function restoreFocus(doc, el, within) {
  const ae = deepActive(doc);
  if (el?.isConnected && el.checkVisibility?.() !== false && (!ae || ae === doc.body || within(ae))) focusTo(el, {preventScroll: true});
}

export const POPOVER_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;color:var(--x3-fg);
  font-size:var(--x3-control-text);
  max-inline-size:min(var(--x3-popover-max-inline-size,22rem),var(--x3-place-max-inline,100vw));
  max-block-size:var(--x3-place-max-block,none);}
:host{opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px));
  transition:opacity var(--x3-duration-2) var(--x3-ease-exit),translate var(--x3-duration-2) var(--x3-ease-exit),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
:host(:popover-open){display:flex;flex-direction:column;opacity:1;translate:0 0;transition-duration:var(--x3-duration-3);transition-timing-function:var(--x3-ease-enter);}
@starting-style{:host(:popover-open){opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px))}}
:host(:state(top)){--x3-rise-from:-6px}
:host(:state(free)){inset:0;margin:auto!important;inline-size:fit-content;block-size:fit-content}
.surface{flex:1 1 auto;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-1);min-inline-size:min(12rem,100%);
  background:var(--x3-surface-float);border-radius:var(--x3-radius-float);
  box-shadow:var(--x3-elevation-float),inset 0 1px 0 var(--x3-edge-light),0 0 0 1px var(--x3-line);}
:host(:state(sheet)){inset:auto 0 var(--x3-keyboard-inset) 0;inline-size:100%;max-inline-size:none;
  max-block-size:min(85dvh,calc(100dvh - var(--x3-keyboard-inset) - 3rem));--x3-rise-from:100%;}
:host(:state(sheet):popover-open){transition-duration:var(--x3-duration-4)}
:host(:state(sheet))::before{content:"";position:absolute;inset:auto 0 100%;block-size:100dvh}
:host(:state(sheet)) .surface{min-inline-size:0;border-radius:var(--x3-radius-sheet) var(--x3-radius-sheet) 0 0;
  padding:var(--x3-space-2) var(--x3-space-2) calc(var(--x3-space-3) + var(--x3-inset-bottom));box-shadow:var(--x3-elevation-sheet);}
:host(:state(sheet))::backdrop{background:linear-gradient(var(--x3-surface-float),var(--x3-surface-float)) bottom/100% var(--x3-keyboard-inset) no-repeat var(--x3-scrim);opacity:0;transition:opacity var(--x3-duration-3),overlay var(--x3-duration-3) allow-discrete,display var(--x3-duration-3) allow-discrete;}
:host(:state(sheet):popover-open)::backdrop{opacity:1}
@starting-style{:host(:state(sheet):popover-open)::backdrop{opacity:0}}
:host(:state(sheet)) .grip{display:flow-root;inline-size:calc(100% + 2 * var(--x3-space-2));margin:calc(-1 * var(--x3-space-2)) calc(-1 * var(--x3-space-2)) -1.25rem;padding:0 0 1.25rem;background:none;text-align:start;}
.head{display:none}
.end{display:none}
:host(:state(sheet)) .end{display:block;position:absolute;inset-block-end:0;inline-size:1px;block-size:1px;padding:0;overflow:hidden;clip-path:inset(50%)}
:host(:state(sheet)) .head:not(:empty){display:block;margin-block-end:var(--x3-space-2);padding:var(--x3-space-2) var(--x3-space-4);
  font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);}
@media (forced-colors:active){
  .surface{border:1px solid CanvasText;background:Canvas;color:CanvasText;box-shadow:none}
}
`;
const POPOVER = /* @__PURE__ */ sheet(POPOVER_CSS); // the element's own

export function makePopover(win) {
  return class X3Popover extends win.HTMLElement {
    static get observedAttributes() { return ['label']; }
    /** Element or `{x, y}` point the popover is placed against. Set by show(anchor) or resolved on open. */
    anchor = null;
    #int = null; #stop = null; #restore = null; #pres = 'popover'; #unwatch = null; #drag = null; #ready = false; #swap = null; #gen = 0; #light = null; #cw = null; #beside = null; #tab = false; #enter = false;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      const root = this.attachShadow({mode: 'open'});
      // the grip is the sheet's whole top: edge, handle and title all drag it
      root.innerHTML = '<div class="surface" part="surface"><div class="grip x3-grip" part="grip" aria-hidden="true"><span class="head" part="head"></span></div><slot></slot></div><button class="end" type="button" tabindex="-1"></button>'; // the button: unseen, at the end of a sheet, for a screen reader without an Escape key
      root.lastChild.addEventListener('click', () => this.hide());
      this.addEventListener('beforetoggle', e => this.#before(e));
      this.addEventListener('keydown', this.#esc);
      this.addEventListener('toggle', e => this.#toggled(e));
    }

    /** Sheet names this element adopts after `base`. */
    /** Re-render locale-dependent chrome text (called on connect and on i18n refresh). */
    refreshText() {
      const label = this.getAttribute('label');
      // the sheet's title, unless the content brings a heading of its own
      this.shadowRoot.querySelector('.head').textContent = this.#pres === 'sheet' && !this.querySelector('h1,h2,h3,h4,h5,h6,[role=heading]') ? label || '' : '';
      const end = this.shadowRoot.querySelector('.end'), ui = uiOf(this);
      if (ui) end.textContent = ui.i18n.text(this, t => t('Close'), 'x3');
      if (label) this.setAttribute('aria-label', label);
    }

    connectedCallback() {
      // ui owns light dismiss (layers): `auto` (the default) is a native `manual` popover that ui closes itself
      const a = this.getAttribute('popover');
      this.#light ??= !a || a === 'auto';
      if (this.#light) this.setAttribute('popover', 'manual');
      if (!this.hasAttribute('role')) this.setAttribute('role', 'dialog');
      const ui = uiOf(this);
      if (ui && !this.#ready) {
        this.#ready = true;
        const r = this.shadowRoot;
        r.adoptedStyleSheets = [x3Norm(r), x3Focus(r), x3Grip(r), POPOVER(r)]; // the surface and its grip button
        this.#unwatch = ui.i18n.watch(this, () => this.refreshText());
      }
      this.refreshText();
    }
    disconnectedCallback() {
      this.#close();
      if (this.#ready) { this.#unwatch?.(); this.#ready = false; this.#unwatch = null; }
    }
    attributeChangedCallback() { if (this.isConnected) this.refreshText(); }

    get placement() { return this.getAttribute('placement') || 'bottom-start'; }
    /** The resolved presentation while open: 'popover' or 'sheet'. */
    get presentation() { return this.#pres; }
    get #wanted() {
      const p = this.getAttribute('presentation') || 'auto';
      return p === 'auto' ? (uiOf(this)?.env().compact && !this.hasAttribute('beside') ? 'sheet' : 'popover') : p;
    }
    get open() { return this.matches(':popover-open'); }
    /** Open at `anchor`. `focus: true` moves the focus in: to the `autofocus` element, else the first control, else the popover. */
    show(anchor, {focus = false} = {}) { if (anchor) this.anchor = anchor; if (!this.open) { this.#enter = focus; this.showPopover(); } }
    hide() { if (this.open) this.hidePopover(); }
    toggle(anchor) { this.open ? this.hide() : this.show(anchor); }
    /** The element that had focus when it opened (what focus returns to). */
    get invoker() { return this.#restore; }
    /** What a finger drags to dismiss the sheet (its grip; a menu's whole sheet), and the slop in px. */
    get dragArea() { return this.shadowRoot.querySelector('.grip'); }
    dragSlop = 4;
    /** Called once the popover is open and placed (menus focus here). A sheet takes focus. */
    /** Focus is already inside (content took it before the `toggle` task ran `opened()`). */
    get focusInside() { let n = deepActive(this.ownerDocument); while (n && n !== this) n = n.parentNode ?? n.host; return !!n; }
    opened() {
      const into = this.#enter && [...this.querySelectorAll('[autofocus]'), ...this.querySelectorAll(STOPS)].find(e => !e.disabled && e.checkVisibility());
      if (this.focusInside) return;
      if (into) focusTo(into, {preventScroll: true});
      else if (this.#enter || this.#pres === 'sheet') {
        if (!this.hasAttribute('tabindex')) { this.tabIndex = -1; this.#tab = true; } // off again on closing: Firefox's Tab passes over what is in such a host
        focusTo(this, {preventScroll: true, quiet: true});
      }
    }

    // Escape that closes this popover is consumed, so app keys under it never see it. Listening here
    // (bubble) lets content inside handle Escape first; the document capture listener covers focus
    // left outside the popover (on its trigger).
    #esc = e => {
      if (e.key === 'Escape' && !e.defaultPrevented && this.#light && uiOf(this)?.layers.top === this
        && (e.currentTarget === this) === e.composedPath().includes(this)) {
        e.preventDefault(); e.stopPropagation(); this.hide();
      }
    };

    #before(e) {
      // a popovertarget press from another invoker closes it: reopen at that invoker (one press switches)
      if (e.newState !== 'open') {
        uiOf(this)?.layers.hideAbove(this);
        this.#swap = e.source !== this.anchor && e.source?.isConnected ? e.source : null; return;
      }
      if (!this.anchor) {
        const root = this.getRootNode(), id = this.getAttribute('anchor');
        // popovertarget IDREFs are tree-scoped: look in this element's own tree (shadow roots too)
        this.anchor = e.source ?? (id && root.getElementById?.(id)) ?? (this.id && root.querySelector?.(`[popovertarget="${this.id}"]`)) ?? null;
      }
      this.#pres = this.#wanted;
      // the last place stays on through the exit transition (P5.80); a sheet or a centred one starts clean (the inline
      // position:fixed and margin:0 the placing leaves match :host, and free's margin:auto is !important), an anchored one is re-placed
      if (this.#pres === 'sheet' || !this.anchor) for (const p of ['left', 'top', 'inset', '--x3-place-max-inline', '--x3-place-max-block']) this.style.removeProperty(p);
      setState(this.#int, 'sheet', this.#pres === 'sheet');
      setState(this.#int, 'free', this.#pres !== 'sheet' && !this.anchor);
      this.refreshText();
      const doc = this.ownerDocument, had = deepActive(doc);
      this.#restore = (!had || had === doc.body) && this.anchor?.focus ? this.anchor : had; // Safari does not focus a pressed button: it goes back to that
      doc.addEventListener('keydown', this.#esc, true); // from now on: Escape in the moment before the focus has moved in is this one's too
      const layers = uiOf(this)?.layers;
      // a layer from this moment, not from the `toggle` task: a Back or an Escape in between is its own. A sheet pauses the page's keys, manual or not
      if (this.#light) layers?.light(this, this.anchor);
      layers?.push(this, {passive: !this.#light && this.#pres !== 'sheet', surface: this.hasAttribute('surface'), opening: true});
    }

    #toggled(e) {
      const ui = uiOf(this), win = this.ownerDocument.defaultView;
      // the document lost its window (a removed iframe) before this queued event ran: let go, open nothing, tell no one
      if (!win) { this.#close(); return; }
      if (e.newState === 'open') {
        ui?.layers.push(this, {passive: !this.#light && this.#pres !== 'sheet', surface: this.hasAttribute('surface')}); // open now: tells who listens
        if (this.#light && win.CloseWatcher) (this.#cw = new win.CloseWatcher()).onclose = () => this.hide(); // Android Back, as for a native auto popover
        if (this.#pres !== 'sheet' && this.anchor) {
          this.#stop = place.track(this, this.anchor, {
            placement: this.placement,
            onPlace: r => { setState(this.#int, 'top', r.side === 'top'); setState(this.#int, 'flip', r.flipped); },
            onClose: () => this.hide(), // the anchor left its clip or went away
          });
        }
        if (this.#pres === 'sheet') { // the drag code loads on the first sheet (outside core)
          const g = ++this.#gen;
          import('./sheet-drag.js').then(m => { if (g === this.#gen && this.open) this.#drag = m.sheetDrag(ui, this.dragArea, this, () => this.hidePopover(), this.dragSlop); });
        }
        if (this.hasAttribute('beside')) { const g = this.#gen, text = this.#restore; import('./beside.js').then(m => { if (g === this.#gen && this.open) this.#beside = m.beside(this, text, el => { this.#restore = el; }); }); }
        this.dispatchEvent(new win.CustomEvent('x3-open', {bubbles: true, composed: true}));
        this.opened();
      } else {
        this.#close();
        const keep = this.#restore; this.#restore = null;
        restoreFocus(this.ownerDocument, keep, n => this.contains(n) || this.shadowRoot.contains(n));
        this.dispatchEvent(new win.CustomEvent('x3-close', {bubbles: true, composed: true}));
        if (this.#swap) { this.show(this.#swap); this.#swap = null; }
      }
    }

    #close() {
      this.#stop?.(); this.#stop = null;
      this.#cw?.destroy(); this.#cw = null;
      this.#beside?.(); this.#beside = null;
      if (this.#tab) { this.removeAttribute('tabindex'); this.#tab = false; }
      this.#enter = false;
      this.#gen++; this.#drag?.(); this.#drag = null;
      uiOf(this)?.layers.remove(this);
      this.ownerDocument.removeEventListener('keydown', this.#esc, true);
      const id = this.getAttribute('anchor');
      this.anchor = id ? this.getRootNode().getElementById?.(id) ?? null : null;
    }
  };
}

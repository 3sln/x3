// <x3ui-nook-frame> and <x3ui-nook-dock>: the container that provides the nook, and the spots in app
// chrome where its handle can dock. See deck/nook.md for the contract; the seams for the gesture
// (mobile.js) and keyboard (desktop.js) layers are described at `use()` below.
//
// The frame never remounts app content: it wraps it in a <slot>, and the app hides its own chrome
// with CSS on `:state(on|off|docked|floating)`. The handle and nook's surfaces live in one overlay
// host (a span with its own shadow root) that normally sits in the frame's shadow root and moves into
// a modal that registered a nook scope (D042 opt-in), so it is never inert where it is shown.
import {DEV} from '#dev';
import {anchors} from '../../internal/anchors.js';
import {DEFAULTS} from './settings.js';
import {quickSlots, capFor} from './model.js';
import {cell, derive} from '../../internal/cells.js';

export const NOOK_CSS = `
:host{display:contents}
.handle{position:fixed;z-index:var(--x3-z-chrome);inline-size:2.75rem;block-size:2.75rem;padding:0;border:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;
  inset-block-end:calc(34px + var(--x3-inset-bottom) + var(--x3-app-inset-bottom));background:var(--x3-surface-float);color:var(--x3-fg);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);--x3-icon-size:1.35rem;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
  transition:opacity var(--x3-duration-3) var(--x3-ease-standard)}
.handle[hidden]{display:none}
.handle[data-hand=right]{right:calc(26px + var(--x3-inset-right))}
.handle[data-hand=left]{left:calc(26px + var(--x3-inset-left))}
.handle::before{content:"";position:absolute;inset:-16px 0 0 -16px}
.handle[data-hand=left]::before{inset:-16px -16px 0 0}
.handle[data-idle]:not(:hover,:focus-visible){opacity:.45}
.cell{display:grid;place-items:center;align-content:center;gap:2px;inline-size:100%;block-size:100%;min-block-size:3rem;min-inline-size:max-content;box-sizing:border-box;padding:0 var(--x3-space-2);border:0;background:none;color:inherit;font:inherit;font-size:var(--x3-text-xs);cursor:pointer;
  --x3-icon-size:1.35rem;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.cell:focus-visible{outline-offset:calc(var(--x3-focus-width) * -1)}
:host(:not([data-kb])) :is(x3ui-menu,.menu):focus-visible,:host(:not([data-kb])) :is(x3ui-menu,.menu) :focus-visible{outline:none}
@media (forced-colors:active){.handle{border:1px solid CanvasText}}
`;
const DOCK_CSS = ':host{display:block;min-inline-size:fit-content}'; // wide enough for its label and the ring around it
const FLOAT_INSET = 78; // the floating handle's top edge above the reserve: 34 px gap + 44 px button

/* ---- per-package state shared by frames, docks and scopes (no DOM scanning) ---- */
const states = new WeakMap();
export function shared(ui) {
  let s = states.get(ui);
  if (!s) {
    const t = new ui.win.EventTarget();
    let queued = false;
    s = Object.assign(t, {
      docks: new Set(), scopes: [],
      ping() { if (!queued) { queued = true; queueMicrotask(() => { queued = false; t.dispatchEvent(new ui.win.Event('change')); }); } },
    });
    states.set(ui, s);
  }
  return s;
}

/**
 * A nook scope: commands that live as long as the returned disposer. `{layer}` ties them to an app
 * modal (they run under it, and while it is the top modal the nook mounts inside it showing only this
 * scope); `{takeover: true}` makes the scope's quick items the whole strip while it lives.
 */
export function scope(ui, commands, name, defs, {layer = null, takeover = false} = {}) {
  const S = shared(ui), list = [].concat(defs);
  const off = commands.register(list, layer ? {layer} : {});
  const rec = {name, names: new Set(list.map(d => d.name)), layer, takeover};
  S.scopes.push(rec);
  S.ping();
  return () => {
    off();
    const i = S.scopes.indexOf(rec);
    if (i >= 0) { S.scopes.splice(i, 1); S.ping(); }
  };
}

/** Is `node` inside `root`, through shadow roots? A frame claims only the docks in its own subtree. */
const within = (root, node) => { for (let n = node; n; n = n.parentNode ?? n.host) if (n === root) return true; return false; };
const setStates = (int, on) => {
  for (const [k, v] of Object.entries(on)) { try { v ? int?.states.add(k) : int?.states.delete(k); } catch { /* no CustomStateSet */ } }
};
const btn = (doc, cls, part) => {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.setAttribute('part', part);
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  b.append(doc.createElement('x3ui-icon'));
  b.firstChild.setAttribute('key', 'nook');
  return b;
};

/**
 * Define the elements in `ui`'s window (once) and point them at `driver`, the window's nook driver now
 * (`null` when it is disposed: frames connected after that stay inert).
 */
const binders = new WeakMap(); // win -> bind(ui, driver)
export function defineNook(ui, driver) {
  const win = ui.win;
  const bind = binders.get(win);
  if (bind) bind(ui, driver); else if (driver) binders.set(win, build(win, ui, driver));
}

function build(win, ui, D) {
  let doc = ui.doc, S = shared(ui);
  const frames = new Set();
  const adopt = (root, norm) => { root.adoptedStyleSheets = [...(norm ? [ui.css.norm] : []), ui.css.base, D.css.frame]; }; // the overlay's buttons and fields need the reset

  win.customElements.define('x3ui-nook-dock', class X3NookDock extends win.HTMLElement {
    #int; #ro;
    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      this.attachShadow({mode: 'open'}).innerHTML = '<slot></slot>';
      this.cell = btn(doc, 'cell', 'cell');
      this.cell.append(doc.createElement('span'));
    }
    connectedCallback() {
      if (!D) return;
      adopt(this.shadowRoot);
      const s = new win.CSSStyleSheet();
      s.replaceSync(DOCK_CSS);
      this.shadowRoot.adoptedStyleSheets = [...this.shadowRoot.adoptedStyleSheets, s];
      S.docks.add(this);
      // the app's CSS showing or hiding the spot; next frame, as docking changes this element's own size
      this.#ro = new win.ResizeObserver(() => win.requestAnimationFrame(() => S.ping()));
      this.#ro.observe(this);
      S.ping();
    }
    disconnectedCallback() { if (S?.docks.delete(this)) { this.#ro?.disconnect(); S.ping(); } }
    /** Is this spot on offer: not disabled and rendered (the app's CSS may hide it at some widths)? */
    get offered() {
      if (!this.isConnected || this.hasAttribute('disabled')) return false;
      const seen = () => this.checkVisibility?.() ?? this.getClientRects().length > 0;
      // the app hides its bar while the nook floats (`:state(floating)`): that is not the spot being unavailable, so it is judged without it
      return seen() || !!this.#frame()?._unfloated(seen);
    }
    #frame() { for (let n = this; n; n = n.parentNode ?? n.host) if (n.localName === 'x3ui-nook-frame') return n; return null; }
    get docked() { return this.cell.isConnected; }
    _render(docked, T) {
      // label-in-name: the cell is named by its visible text; "Nook" is its description
      this.cell.lastChild.textContent = this.getAttribute('label') || T('More');
      this.cell.setAttribute('aria-description', T('Nook'));
      this.cell.dataset.tip = T('Nook'); // the tooltip the floating button has (its name and the shortcut)
      if (docked !== this.docked) this.shadowRoot.replaceChildren(docked ? this.cell : doc.createElement('slot'));
      setStates(this.#int, {docked});
    }
  });

  win.customElements.define('x3ui-nook-frame', class X3NookFrame extends win.HTMLElement {
    static observedAttributes = ['app', 'default', 'hand'];
    #int; #ov; #root; #handle; #prefs = null; #offs = []; #provide = null; #key = ''; #own = null;
    #state = cell({mode: 'off', suspended: false, handle: false, prefs: {}});
    #susp = false; #scoped = null; #ix = new Set(); #layers = []; #wired = new Map(); #surf = new Map(); #gen = 0; #idle = null; #hint = null; #says = 0;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      this.attachShadow({mode: 'open'}).innerHTML = '<slot></slot>';
      this.#ov = doc.createElement('span');
      this.#ov.setAttribute('exportparts', 'handle');
      this.#root = this.#ov.attachShadow({mode: 'open'});
      this.#handle = btn(doc, 'handle', 'handle');
      this.#root.append(this.#handle);
    }

    /* ---- what the layers and surfaces read ---- */
    /** The app id: the `app` attribute, else `install(document, {app})`'s (the keymap's saved shortcuts are read for it). */
    get app() { return this.getAttribute('app') || ui.app || 'app'; }
    /** The `<x3ui-nook-dock>` spots inside this frame (several frames on one page never share one). */
    get docks() { return [...S.docks].filter(d => within(this, d)); }
    get prefs() { return {...this.#prefs}; }
    /** 'off' | 'docked' | 'floating': the user's preference constrained by what the app offers. */
    get mode() {
      const p = this.#prefs;
      return !p?.enabled ? 'off' : p.handle !== 'floating' && this.#dock() ? 'docked' : 'floating';
    }
    get suspended() { return this.#susp; }
    /** A cell of {mode, suspended, handle (whether there is one), prefs}: commands that depend on the nook follow it. */
    get state() { return this.#state; }
    /** The scope whose modal the nook is mounted in, or null. */
    get scoped() { return this.#scoped; }
    /** The element the user reaches the nook by now: the docked cell or the floating handle (null if none). */
    get handle() {
      if (!this.isConnected || this.mode === 'off' || this.#susp) return null;
      return this.mode === 'docked' && !this.#scoped ? this.#dock()?.cell ?? null : this.#handle;
    }
    /** The shadow root the handle and surfaces live in (it moves with the nook into a scoped modal). */
    get root() { return this.#root; }
    /** Translate nook chrome text. */
    t(s) { return ui.i18n.for(this, 'x3ui.nook')(s); }

    /** The quick slots, in strip order: stable, unavailable ones dimmed in place (see model.js). */
    quick() {
      const take = S.scopes.findLast(s => s.takeover && !s.layer);
      if (!this.commands) return []; // the driver was disposed
      return quickSlots(this.commands.list(), {
        cap: capFor({touch: ui.env().touch, width: win.innerWidth}),
        only: this.#scoped?.names ?? take?.names ?? this.scopeNames(),
        order: this.#scoped || take ? null : this.#prefs?.quick, // the person's quick items; a scope shows its own
      });
    }
    /**
     * Names the menu is narrowed to, or null for everything: a scoped modal's own items while it is on top;
     * otherwise everything except the items of layered scopes, which belong to a modal that is not open.
     */
    scopeNames() {
      if (this.#scoped) return this.#scoped.names;
      const away = new Set(S.scopes.flatMap(s => (s.layer ? [...s.names] : [])));
      return away.size && this.commands ? new Set(this.commands.list().map(s => s.name).filter(n => !away.has(n))) : null;
    }

    /**
     * Run quick slot `i`. Re-checks at the moment of running that the nook is on, connected and not
     * suspended, and that the caller's interaction was not aborted (nook turned off mid-swipe runs
     * nothing). An unavailable slot says why. A 2-option choice flips; a 3+ option choice, a range or a
     * command with `params` is not run: the result carries `expand` (the state) for the caller's surface to ask.
     */
    async runQuick(i, {source = 'strip', signal, say = true} = {}) {
      if (signal?.aborted || !this.handle) return {ok: false, why: 'inactive'};
      const s = this.quick()[i];
      if (!s) return {ok: false, why: 'empty'};
      if (!s.enabled) { if (say) this.say(`${s.label}: ${s.unavailable}`); return {ok: false, why: s.unavailable}; }
      let value;
      if (s.kind === 'choice' && s.options.length === 2) value = s.options.find(o => String(o.value) !== String(s.value))?.value;
      else if (s.kind === 'choice' || s.kind === 'range' || s.params?.length) return {ok: false, expand: s};
      return this.commands.invoke(s.name, value, {source});
    }

    /** The drivers nook was installed with: `{commands, toast, keymap, palette, search}` (all but commands may be missing). */
    get drivers() { return D?.drivers ?? {}; }
    /** The commands driver nook shows and runs. */
    get commands() { return D?.drivers.commands ?? null; }
    /** A short message beside the nook, through the `toast` driver (nothing without one). */
    say(message, options) {
      const toast = this.drivers.toast;
      if (!toast) return;
      this.#says++; anchors(ui).changed(); // while it shows, the message sits beside the nook (the `status` anchor below)
      return toast.show(message, {...options, onClose: () => { this.#says--; anchors(ui).changed(); options?.onClose?.(); }});
    }

    /**
     * Start an interaction (a swipe, a held key): its `signal` aborts when the nook changes mode, is
     * turned off, suspends or disconnects. Call `end()` when it finishes normally.
     */
    interaction() {
      const ac = new win.AbortController();
      this.#ix.add(ac);
      const end = () => this.#ix.delete(ac);
      ac.signal.addEventListener('abort', end);
      return {signal: ac.signal, end};
    }

    /**
     * Attach a layer: `layer = factory(nook)` with optional `handle(el) -> cleanup` (called for the
     * floating handle and every dock cell, now and later) and `dispose()` (on disconnect). The frame
     * loads ./mobile.js (any coarse pointer) and ./desktop.js (any fine pointer, or no coarse one)
     * this way; tests and apps may add their own. A layer that handles a click itself calls
     * `preventDefault()` on it so the frame does not also open the menu.
     */
    use(factory) {
      const l = factory(this) ?? {};
      this.#layers.push(l);
      for (const [el, offs] of this.#wired) { const off = l.handle?.(el); if (off) offs.push(off); }
      return l;
    }

    /**
     * Open a surface: 'menu' (everything, with the quick row), 'options' (nook's own menu), 'find'
     * (search if loaded, else the palette, else the menu), 'palette', 'keys' (the keymap editor),
     * 'guide'. `{at: {x, y}}` places a context menu at a point. Resolves the surface, or null when
     * the nook is off, suspended or disconnected (also re-checked after the lazy load).
     */
    async open(view, {at} = {}) {
      if (!view) return this.close();
      if (!this.handle) return null;
      const asked = view, opened = s => { if (s) this.dispatchEvent(new win.CustomEvent('x3ui-nook-open', {bubbles: true, composed: true, detail: {view: asked}})); return s; };
      if (view === 'find' || view === 'palette') {
        const {search, palette} = this.drivers, other = (view === 'find' && search) || palette;
        if (other) { this.#shut(); other.open(); return opened(other); }
        view = 'menu';
      }
      const g = this.#gen, from = this.handle, was = this.#surf.get(view);
      if (was?.modal && was.isOpen) return was; // the guide stays one dialog
      const mod = await (view === 'menu' ? import('./menu.js') : view === 'guide' ? import('./guide.js') : import('./options.js'));
      if (g !== this.#gen || !this.handle) return null;
      this.#shut(); // the menu or options; nook's own dialogs stay (a menu opens inside the guide)
      const s = mod.open(this, view, {ui, at, from});
      if (s) this.#surf.set(view, s);
      return opened(s);
    }
    /** Open the menu, or close it if it is open. */
    toggle(view = 'menu') { return this.#surf.get(view)?.isOpen ? this.close() : this.open(view); }
    /** Close every nook surface. */
    close() { for (const s of this.#surf.values()) s.close(); }
    #shut() { for (const s of this.#surf.values()) if (!s.modal) s.close(); }

    /** Nook's setting definitions by preference name (the driver's `settingDefs`). */
    get settingDefs() { return D?.settingDefs ?? null; }
    /** The settings driver nook keeps its preferences in. */
    get settings() { return D?.drivers.settings ?? null; }
    /** Change preferences (the `nook.*` settings): `{enabled, hand, handle, sensitivity, haptics, holdHints, hinted, quick}`. */
    setPref(patch) {
      const s = this.settings;
      return Promise.all(Object.entries(patch).filter(([k]) => s?.field(`nook.${k}`)).map(([k, v]) => s.set(`nook.${k}`, v)));
    }
    /** Every nook setting back to its default. */
    reset() { return Promise.all(Object.keys(DEFAULTS).filter(k => this.settings?.field(`nook.${k}`)).map(k => this.settings.set(`nook.${k}`, undefined))); }
    /** See `scope()` in @3sln/ui/nook. */
    scope(name, defs, opts) { return scope(ui, this.commands, name, defs, opts); }

    /* ---- lifecycle ---- */
    connectedCallback() {
      if (!D) return;
      const cur = D.frame;
      if (DEV && cur && cur !== this && cur.isConnected && cur.getRootNode() === this.getRootNode())
        console.warn('x3ui-nook-frame: a second frame in the same tree takes over the nook driver and the nook keys');
      D.frame = this;
      frames.add(this);
      adopt(this.#root, true);
      this.#prefs = null;
      const T = s => ui.i18n.cell(this, t => t(s), 'x3ui.nook'), st = this.#state, group = T('Nook');
      const off = derive([st, T('Nook is off'), T('Not while a dialog is open')], (s, no, modal) => (!s.prefs.enabled ? no : s.suspended ? modal : false));
      // the preferences are settings (nook.*): follow them, here and from other tabs or devices
      this.#defaults();
      this.#offs.push(() => { this.#own?.(); this.#own = null; });
      for (const k of Object.keys(DEFAULTS)) this.#offs.push(this.settings.cell(`nook.${k}`).onDirty(() => this.#load()));
      this.#offs.push(this.commands.register([
        {name: 'nook.menu', label: T('Everything here'), icon: 'nook', group, listed: false, overLayers: true, disabled: off, run: () => this.open('menu')},
        {name: 'nook.options', label: T('Nook options'), icon: 'settings', group, overLayers: true, disabled: off, run: () => this.open('options')},
      ]));
      const on = (target, type, fn) => { target.addEventListener(type, fn); this.#offs.push(() => target.removeEventListener(type, fn)); };
      on(ui.layers, 'change', this.#sync);
      // a frame inside a shadow root: the app's modals live there too, and layers watch only the document by default
      const tree = this.getRootNode();
      if (tree !== doc && tree.host) this.#offs.push(ui.layers.observe(tree));
      // a dock coming or going changes whether "In the bar" is a valid Button choice: the saved choice reads back once it is
      on(S, 'change', () => (this.settings?.cell('nook.handle').getValue() === this.#prefs?.handle ? this.#sync() : this.#load()));
      on(win, 'resize', this.#sync);
      // a ring on a row or popover is a keyboard cue: a menu a finger or mouse opened shows none until a key is pressed
      for (const t of ['keydown', 'pointerdown']) {
        const kb = e => this.#ov.toggleAttribute('data-kb', e.type === 'keydown');
        win.addEventListener(t, kb, true);
        this.#offs.push(() => win.removeEventListener(t, kb, true));
      }
      this.#offs.push(ui.i18n.watch(this.#ov, () => { this.#key = ''; this.#sync(); }));
      this.#load();
      const g = this.#gen, mq = q => !!win.matchMedia?.(q).matches;
      const parts = [mq('(any-pointer:coarse)') && import('./mobile.js'), (mq('(any-pointer:fine)') || !mq('(any-pointer:coarse)')) && import('./desktop.js')];
      for (const p of parts) p && p.then(m => { if (g === this.#gen) this.use(m.default); });
    }

    disconnectedCallback() {
      if (!frames.delete(this)) return;
      this.#gen++;
      this.#abort();
      for (const s of this.#surf.values()) s.dispose ? s.dispose() : s.close();
      this.#surf.clear();
      for (const l of this.#layers.splice(0)) l.dispose?.();
      for (const offs of this.#wired.values()) offs.forEach(f => f());
      this.#wired.clear();
      this.#offs.splice(0).forEach(f => f());
      this.#provide?.(); this.#provide = null;
      this.#hint = null;
      this.#idleOff();
      this.#ov.remove();
      for (const d of this.docks) d._render(false, s => this.t(s));
      if (D?.frame === this) D.frame = null;
      ui.overlayInset(null);
      anchors(ui).changed();
      this.#key = '';
    }

    attributeChangedCallback() { if (this.#prefs) { this.#defaults(); this.#load(); } }

    // The frame's `default="on"` and `hand` are the defaults of nook.enabled and nook.hand while it is connected
    // (a definition stacked on nook's own).
    #defaults() {
      this.#own?.(); this.#own = null;
      const defs = D?.settingDefs, on = this.getAttribute('default') === 'on', left = this.getAttribute('hand') === 'left';
      if (defs && (on || left)) this.#own = this.settings.define([on && {...defs.enabled, default: true}, left && {...defs.hand, default: 'left'}].filter(Boolean));
    }

    #load() {
      const s = this.settings, p = {};
      for (const [k, d] of Object.entries(DEFAULTS)) p[k] = s?.field(`nook.${k}`) ? s.cell(`nook.${k}`).getValue() : d;
      this.#prefs = p;
      const k = this.#key;
      this.#sync();
      if (k && k === this.#key) this.#emit(); // a preference that moves nothing (sensitivity, a switch) still tells the layers
      this.#publish();
    }

    #dock() { return this.docks.findLast(d => d.offered); }
    /** Run `fn` with the floating state cleared (and put back at once, before anything paints): what a dock looks like to the app's CSS were the nook docked. */
    _unfloated(fn) {
      const st = this.#int?.states;
      if (!st?.has('floating')) return false;
      st.delete('floating');
      try { return fn(); } finally { st.add('floating'); }
    }
    #abort() { for (const ac of [...this.#ix]) ac.abort(); }

    #wire(el) {
      if (this.#wired.has(el)) return;
      const ac = new win.AbortController(), o = {signal: ac.signal};
      const options = at => e => { e.preventDefault(); this.open('options', {at}); };
      el.addEventListener('click', e => { if (!e.defaultPrevented) this.toggle('menu'); }, o);
      el.addEventListener('contextmenu', e => options({x: e.clientX, y: e.clientY})(e), o);
      el.addEventListener('keydown', e => { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) options()(e); }, o);
      const offs = [() => ac.abort()];
      for (const l of this.#layers) { const off = l.handle?.(el); if (off) offs.push(off); }
      this.#wired.set(el, offs);
    }

    #sync = () => {
      if (!this.isConnected || !this.#prefs) return;
      const p = this.#prefs, top = ui.layers.topModal, T = s => this.t(s);
      const scoped = top ? S.scopes.findLast(s => s.layer && (s.layer === top.el || s.layer === top.container || top.el.contains?.(s.layer))) ?? null : null;
      this.#susp = !!top && !scoped;
      this.#scoped = this.#susp ? null : scoped;
      const mode = this.mode, dock = mode === 'docked' ? this.#dock() : null, h = this.#handle, mine = this.docks;
      const key = `${mode}|${this.#susp}|${scoped?.name}|${p.hand}|${dock && mine.indexOf(dock)}`;

      // A dock spot or the handle the user can reach; everything else is closed.
      for (const d of mine) { d._render(d === dock && !this.#scoped, T); this.#wire(d.cell); }
      for (const [el, offs] of this.#wired) if (el !== h && !mine.some(d => d.cell === el)) { offs.forEach(f => f()); this.#wired.delete(el); }
      this.#wire(h);
      const target = this.#scoped ? top.container : this.shadowRoot;
      if (this.#ov.parentNode !== target) target.append(this.#ov);
      const floating = this.handle === h;
      h.hidden = !floating;
      h.dataset.hand = p.hand;
      h.setAttribute('aria-label', T('Nook'));
      floating && win.matchMedia?.('(hover:hover)').matches ? this.#idleOn() : this.#idleOff();
      ui.overlayInset(floating && !this.#scoped ? FLOAT_INSET : null);
      // first run in this app: one calm hint beside the nook (lazy, never again once shown)
      if (p.hinted) this.#hint = null; // shown (or reset since: then it may show again)
      else if (this.handle && !this.#scoped && !this.#hint) this.#hint = import('./guide.js').then(m => this.isConnected && m.hint(this, ui));
      if (key === this.#key) return;
      // off, re-docked or suspended mid-interaction: nothing runs, and surfaces close (nook's own dialogs stay)
      if (this.#key) { this.#abort(); for (const s of this.#surf.values()) if (!s.modal) s.close(); }
      this.#key = key;
      setStates(this.#int, {on: mode !== 'off', off: mode === 'off', docked: mode === 'docked', floating: mode === 'floating'});
      // anchors: hints (the hold strip) and status (toasts, on narrow screens) beside the handle
      this.#provide?.();
      const end = (p.hand === 'right') !== this.matches(':dir(rtl)'), pl = end ? 'top-end' : 'top-start';
      const A = anchors(ui), el = () => this.handle, live = () => !!this.handle;
      const offs = [
        A.provide('hints', {id: 'nook', priority: 10, element: el, when: live, placement: {row: pl, column: pl}, offset: 10}),
        A.provide('status', {id: 'nook', priority: 10, element: el, when: () => live() && (ui.env().compact || this.#says > 0), placement: pl, offset: 12}),
      ];
      this.#provide = () => offs.forEach(f => f());
      this.#emit();
    };
    #publish() {
      const s = {mode: this.mode, suspended: this.#susp, handle: !!this.handle, prefs: this.prefs};
      if (JSON.stringify(s) !== JSON.stringify(this.#state.getValue())) this.#state.setValue(s);
    }
    #emit() {
      this.#publish(); this.dispatchEvent(new win.CustomEvent('x3ui-nook-change', {bubbles: true, composed: true, detail: {mode: this.mode, suspended: this.#susp, prefs: this.prefs}})); }

    /* idle fade of the floating handle: 45% while a mouse is more than 160 px away */
    #idleOn() {
      if (this.#idle) return;
      let raf = 0, x = 0, y = 0;
      const h = this.#handle, run = () => {
        raf = 0;
        const r = h.getBoundingClientRect();
        h.toggleAttribute('data-idle', Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) > 160);
      };
      const move = e => { if (e.pointerType !== 'mouse') return; x = e.clientX; y = e.clientY; raf ||= win.requestAnimationFrame(run); };
      win.addEventListener('pointermove', move, {passive: true});
      this.#idle = () => { win.removeEventListener('pointermove', move); win.cancelAnimationFrame(raf); h.removeAttribute('data-idle'); };
    }
    #idleOff() { this.#idle?.(); this.#idle = null; }
  });

  return (u, d) => {
    if (!d) { for (const f of [...frames]) f.disconnectedCallback(); D = null; return; }
    ui = u; doc = u.doc; S = shared(u); D = d;
  };
}

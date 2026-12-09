// <x3ui-nook-frame>: the container that provides the nook, a small handle tucked into an edge of the viewport
// that the person can move. See deck/nook.md for the contract; the seams for the gesture (mobile.js) and
// keyboard (desktop.js) layers are described at `use()` below.
//
// Internals (not in the card): `frame.use(factory)` attaches a layer: `factory(nook)` returns `{handle(el) -> cleanup,
// dispose()}`, and `handle` is called for the handle (a layer that handles a click itself calls `preventDefault()`
// so the frame doesn't also open the menu). Gestures and held keys use `frame.interaction()` -> `{signal, end}`; the
// signal aborts when the nook changes mode, turns off, suspends or disconnects. `frame.runQuick(i, {source, signal})`
// picks a quick slot and returns `{ok, why}` or `{expand: state}` for an item that asks (the caller presents it).
// `frame.trace = true` fires an `x3ui-nook-trace` event per touch step (position, phase, slot, lift, distance, angle,
// time, target, value, how it ended), which the nook lab (deck/dev) draws.
//
// The frame never remounts app content: it wraps it in a <slot>, and the app styles its own chrome with CSS on
// `:state(on|off)`. The handle and nook's surfaces live in one overlay host (a span with its own shadow
// root) that normally sits in the frame's shadow root and moves into a modal that registered a nook scope
// (D042 opt-in), so it is never inert where it is shown.
import {DEV} from '#dev';
import {anchors} from '../../internal/anchors.js';
import {DEFAULTS} from './preferences.js';
import {quickSlots, menuGroups, capFor, quickContext, pinned, prefItems} from './model.js';
import {SPOTS, ALL, orientationOf, resolveSpot, allowedSpot, edgeOf, placementOf} from './position.js';
import {cell, derive} from '../../internal/cells.js';

// The handle is a full circle (`--x3-nook-size` across, 64px by default) centred on the viewport's corner point or on
// the line of an edge, so the viewport clips it to the quarter or half that shows. The point is on the safe-area edge,
// so near a notch or rounded corner more of the circle shows. The element is a 96px square around the same centre (its
// hit area: 48px or more of it is on screen), the circle is its ::before and the mark sits in the middle of the
// visible part (`--mx`, `--my`): a symmetric mark (a ring), so it reads the same at every spot. It overlays the app's bars, which pad themselves
// (`--x3-nook-inset-<spot>`, set below). The move preview and the landing outlines use the same shapes, a little bigger.
export const NOOK_CSS = `
:host{display:contents;--nl:var(--x3-inset-left);--nr:var(--x3-inset-right);--nt:var(--x3-inset-top);--nb:var(--x3-inset-bottom)}
.sp{--s:var(--x3-nook-size,64px);--hb:max(96px,var(--s));--q:calc(var(--s) / 4);position:fixed;z-index:var(--x3-z-chrome);box-sizing:border-box;inline-size:var(--hb);block-size:var(--hb);padding:0;border:0;background:none;color:var(--x3-nook-fg,var(--x3-fg));display:grid;place-items:center;
  --x3-icon-size:1.25rem;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.sp::before{content:"";position:absolute;inset:calc((var(--hb) - var(--s)) / 2);border-radius:50%;background:var(--x3-nook-bg,var(--x3-surface-float));box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
.sp x3ui-icon{position:relative;translate:var(--mx) var(--my)}
.sp[data-pos$=right]{right:calc(var(--nr) - var(--hb) / 2)}.sp[data-pos$=left]{left:calc(var(--nl) - var(--hb) / 2)}
.sp[data-pos^=top]{top:calc(var(--nt) - var(--hb) / 2)}.sp[data-pos^=bottom]{bottom:calc(var(--nb) - var(--hb) / 2)}
.sp[data-pos=bottom-right]{--mx:calc(var(--q) * -1);--my:calc(var(--q) * -1)}
.sp[data-pos=bottom-left]{--mx:var(--q);--my:calc(var(--q) * -1)}
.sp[data-pos=top-left]{--mx:var(--q);--my:var(--q)}
.sp[data-pos=top-right]{--mx:calc(var(--q) * -1);--my:var(--q)}
.sp[data-pos=top-center],.sp[data-pos=bottom-center]{left:calc(50% + (var(--nl) - var(--nr)) / 2 - var(--hb) / 2)}
.sp[data-pos=bottom-center]{--mx:0px;--my:calc(var(--q) * -1)}
.sp[data-pos=top-center]{--mx:0px;--my:var(--q)}
.sp[data-pos=left-center],.sp[data-pos=right-center]{top:calc(50% + (var(--nt) - var(--nb)) / 2 - var(--hb) / 2)}
.sp[data-pos=left-center]{left:calc(var(--nl) - var(--hb) / 2);--mx:var(--q);--my:0px}
.sp[data-pos=right-center]{right:calc(var(--nr) - var(--hb) / 2);--mx:calc(var(--q) * -1);--my:0px}
.handle{cursor:pointer;transition:opacity var(--x3-duration-3) var(--x3-ease-standard)}
.handle[hidden]{display:none}
.handle[data-idle]:not(:hover,:focus-visible){opacity:.45}
.handle[data-moving]{opacity:.4}
:host(:not([data-kb])) :is(x3ui-menu,.menu):focus-visible,:host(:not([data-kb])) :is(x3ui-menu,.menu) :focus-visible{outline:none}
@media (forced-colors:active){.sp::before{border:1px solid CanvasText}}
`;
const RESERVE = 40; // a bottom handle's visible half (32 px) and 8 px of air, for what sits above it

/* ---- per-package state shared by frames, docks and scopes (no DOM scanning) ---- */
const states = new WeakMap();
export function shared(ui) {
  let s = states.get(ui);
  if (!s) {
    const t = new ui.win.EventTarget();
    let queued = false;
    s = Object.assign(t, {
      scopes: [],
      ping() { if (!queued) { queued = true; queueMicrotask(() => { queued = false; t.dispatchEvent(new ui.win.Event('change')); }); } },
    });
    states.set(ui, s);
  }
  return s;
}

/**
 * A nook scope: commands that live as long as the returned disposer. `{takeover: true}` makes the
 * scope's quick items the whole strip while it lives.
 */
export function scope(ui, commands, name, defs, {takeover = false} = {}) {
  const S = shared(ui), list = [].concat(defs);
  const off = commands.register(list);
  const rec = {name, names: new Set(list.map(d => d.name)), takeover};
  S.scopes.push(rec);
  S.ping();
  return () => {
    off();
    const i = S.scopes.indexOf(rec);
    if (i >= 0) { S.scopes.splice(i, 1); S.ping(); }
  };
}

const setStates = (int, on) => {
  for (const [k, v] of Object.entries(on)) { try { v ? int?.states.add(k) : int?.states.delete(k); } catch { /* no CustomStateSet */ } }
};
const btn = doc => {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = 'handle sp';
  b.setAttribute('part', 'handle');
  b.setAttribute('data-x3-keep-open', ''); // a press on the handle is not a press outside the nook's own surfaces
  b.setAttribute('aria-haspopup', 'dialog');
  b.tabIndex = -1; // out of the Tab order: the keyboard reaches the nook by its shortcuts (and a press never focuses it, see #wire)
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

  win.customElements.define('x3ui-nook-frame', class X3NookFrame extends win.HTMLElement {
    static observedAttributes = ['app', 'default', 'optional', 'hand', 'blocked-portrait', 'blocked-landscape', 'swipe-zone'];
    #blocked = null; #int; #ov; #root; #handle; #prefs = null; #offs = []; #provide = null; #key = ''; #own = null; #vp = null;
    #state = cell({mode: 'off', suspended: false, handle: false, prefs: {}, position: null});
    #susp = false; #ix = new Set(); #layers = []; #wired = new Map(); #surf = new Map(); #gen = 0; #idle = null; #hint = null; #says = 0;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      this.attachShadow({mode: 'open'}).innerHTML = '<slot></slot>';
      this.#ov = doc.createElement('span');
      this.#ov.setAttribute('exportparts', 'handle');
      this.#root = this.#ov.attachShadow({mode: 'open'});
      this.#handle = btn(doc);
      this.#root.append(this.#handle);
    }

    /* ---- what the layers and surfaces read ---- */
    /** The app id: the `app` attribute, else `install(document, {app})`'s (the keymap's saved shortcuts are read for it). */
    get app() { return this.getAttribute('app') || ui.app || 'app'; }
    get prefs() { return {...this.#prefs}; }
    /** 'on' or 'off': whether the person has the nook on in this app. */
    get mode() { return this.#prefs && (this.optional ? this.#prefs.enabled : true) ? 'on' : 'off'; }
    /**
     * Whether the app lets people turn the nook off (the `optional` attribute). By default the nook is essential: it is on, there is no
     * off switch in its options, the preferences screen or search, and a remembered "off" is cleared. Allow it only when the app has
     * another way to reach everything the nook offers.
     */
    get optional() { return this.hasAttribute('optional'); }
    set optional(v) { this.toggleAttribute('optional', !!v); }
    get suspended() { return this.#susp; }
    /** A cell of {mode, suspended, handle (whether there is one), prefs, position}: commands that depend on the nook follow it. */
    get state() { return this.#state; }
    /** The scope whose modal the nook is mounted in, or null. */
    /** The element the user reaches the nook by now: the handle (null while off or suspended). */
    get handle() { return !this.isConnected || this.mode === 'off' || this.#susp ? null : this.#handle; }
    /** The shadow root the handle and surfaces live in (it never moves). */
    get root() { return this.#root; }
    /** Translate nook chrome text. */
    t(s, p) { return ui.i18n.for(this, 'x3ui.nook')(s, p); }

    /**
     * 'portrait' or 'landscape', from the viewport's shape. A height-only resize while a text field has focus (the
     * on-screen keyboard) does not count: the shape it had before the field was focused stays until the width changes.
     */
    get orientation() { return orientationOf(...this.#view()); }
    /** The spot the handle is at now (`bottom-right`, `top-center`, …), for the current orientation. */
    get position() { return this.#prefs ? allowedSpot(this.#prefs, this.orientation, this.getAttribute('hand') === 'left' ? 'left' : 'right', this.#blockedIn(this.orientation), win.innerWidth, win.innerHeight) : null; }
    /** The spots the handle can be moved to in this orientation: the four corners and the middles of the two long edges, less the app's blocked ones. */
    get spots() { return this.#allowed(this.orientation); }
    /**
     * The spots the app blocks, per orientation: `{portrait: ['bottom-right'], landscape: ['bottom-center']}` (also the attributes
     * `blocked-portrait` and `blocked-landscape`, spot names separated by spaces; the property wins once set). A blocked spot is never
     * offered, the default skips it, and a remembered one is replaced by the nearest allowed spot. With every spot of an orientation
     * blocked the nook stays where the rules put it and cannot be moved there. Setting it re-evaluates at once.
     */
    get blockedPositions() { return {portrait: this.#blockedIn('portrait'), landscape: this.#blockedIn('landscape')}; }
    set blockedPositions(v) { this.#blocked = v ? {portrait: [...(v.portrait ?? [])], landscape: [...(v.landscape ?? [])]} : null; if (this.#prefs) this.#load(); }
    /** Whether the person can move the nook in this orientation (not when the app blocked every spot). */
    get movable() { return this.spots.length > 0; }
    #blockedIn(o) { return this.#blocked ? this.#blocked[o] ?? [] : (this.getAttribute(`blocked-${o}`) ?? '').split(/[\s,]+/).filter(Boolean); }
    #allowed(o) { const b = this.#blockedIn(o); return SPOTS[o].filter(s => !b.includes(s)); }
    /** Where menus and popovers open from the handle: a `ui.place` placement, inward from its edge. */
    get placement() { return placementOf(this.position, this.matches(':dir(rtl)')); }
    /** Move the handle to `spot` in the current orientation (it keeps one spot per orientation). Resolves once stored. */
    async setPosition(spot) {
      const o = this.orientation;
      if (!this.spots.includes(spot)) throw new RangeError(`x3ui-nook-frame: ${spot} is not an allowed spot in ${o}`);
      await this.setPref({[o]: spot});
    }
    #view() {
      const w = win.innerWidth, h = win.innerHeight;
      let a = doc.activeElement;
      while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
      const editing = a?.isContentEditable || a?.matches?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');
      if (!this.#vp || !editing || w !== this.#vp[0]) this.#vp = [w, h];
      return this.#vp;
    }

    /** The quick slots, in strip order: stable, unavailable ones dimmed in place (see model.js). */
    quick() {
      const take = S.scopes.findLast(s => s.takeover);
      if (!this.commands) return []; // the driver was disposed
      return quickSlots(this.items(), {
        cap: capFor({touch: ui.env().touch, width: win.innerWidth}),
        only: take?.names ?? this.scopeNames(),
        order: take ? null : this.#prefs?.quick, // the person's quick items; a scope shows its own
      });
    }
    /** Whether the person's quick-items choice applies now (not inside a takeover scope). */
    get pinnable() { return !S.scopes.some(s => s.takeover); }
    /** The quick items' current context (see `quickContext` in model.js): `''` when no context-bound item applies. */
    quickContext() { return this.commands ? quickContext(this.items(), {only: this.scopeNames()}) : ''; }
    /** Pin (`on`) or unpin command `name` in the current context: the person's choice beats the app's ranks. Resolves once stored. */
    pinQuick(name, on = true) { return this.setPref({quick: pinned(this.#prefs?.quick, this.quickContext(), this.quick(), name, on)}); }
    /**
     * The command groups for the touch layer's groups strip, in the menu's order, without nook's own: `{kind: 'group', name, label,
     * icon, enabled, items}` (`icon` is the one given to `commands.group(name, {icon})`, if any).
     */
    groups() {
      if (!this.commands) return [];
      return menuGroups(this.items(), {only: this.scopeNames()}).filter(g => !g.own).map(g => ({kind: 'group', name: `group:${g.label}`, label: g.label, icon: g.icon, enabled: true, items: g.items}));
    }
    /** Everything the nook shows: the commands (as `commands.list()` states) and the preferences with `quick` (see `prefItem`). */
    items() {
      if (!this.commands) return [];
      const c = this.commands;
      return [...c.list(), ...prefItems(this.preferences, g => c.groupInfo(g)?.icon)];
    }
    /** One item by name: a command's state, else a nook preference's item, else null. */
    item(name) {
      return this.commands?.get(name) ?? (this.preferences?.field(name) ? this.items().find(s => s.name === name) ?? null : null);
    }
    /** Listen for `change` (repaint) or `registry` (re-list) on both registries the items come from. Returns an off function. */
    listen(type, fn) {
      const ts = [this.commands, this.preferences].filter(Boolean);
      ts.forEach(t => t.addEventListener(type, fn));
      return () => ts.forEach(t => t.removeEventListener(type, fn));
    }
    /**
     * Operate item `s` with `value`: a preference is set to it; a command runs with it as its params' payload (a bare value
     * fills a one-field command's field). Resolves like `commands.invoke`.
     */
    async apply(s, value, {source = 'nook'} = {}) {
      if (s.pref) { const r = await this.preferences.set(s.name, value); return {ok: r.ok, why: r.error}; }
      const f = s.params?.length === 1 ? s.params[0] : null;
      return this.commands.invoke(s.name, f && value !== undefined && (typeof value !== 'object' || value === null || !(f.id in value)) ? {[f.id]: value} : value, {source});
    }
    /** Names the menu is narrowed to, or null for everything (nothing narrows it now). */
    scopeNames() { return null; }

    /**
     * Run quick slot `i`. Re-checks at the moment of running that the nook is on, connected and not
     * suspended (or its menu is open at an app's own control), and that the caller's interaction was not aborted
     * (nook turned off mid-swipe runs nothing). An unavailable slot says why. A toggle preference flips and a 2-option
     * choice preference switches; any other preference and a command with `params` are not run: the result carries
     * `expand` (the item) for the caller's surface to ask.
     */
    async runQuick(i, {source = 'strip', signal, say = true} = {}) {
      if (signal?.aborted || !(this.handle || this.#anchored?.isOpen)) return {ok: false, why: 'inactive'};
      return this.runState(this.quick()[i], {source, signal, say});
    }
    /** Run a command state the way a quick slot runs (`runQuick`): the groups strip's items come here. */
    async runState(s, {source = 'strip', signal, say = true} = {}) {
      if (signal?.aborted || !(this.handle || this.#anchored?.isOpen)) return {ok: false, why: 'inactive'};
      s &&= this.item(s.name) ?? s;
      if (!s) return {ok: false, why: 'empty'};
      if (!s.enabled) { if (say) this.say(`${s.label}: ${s.unavailable}`); return {ok: false, why: s.unavailable}; }
      if (s.type === 'toggle') return this.apply(s, !s.value, {source});
      if (s.type === 'choice' && s.options.length === 2) return this.apply(s, s.options.find(o => String(o.value) !== String(s.value))?.value, {source});
      if (s.pref || s.params?.length) return {ok: false, expand: s};
      return this.commands.invoke(s.name, undefined, {source});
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
     * Start an interaction (a swipe, a held key, a move): its `signal` aborts when the nook changes spot, is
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
     * Attach a layer: `layer = factory(nook)` with optional `handle(el) -> cleanup` (called for the handle, now
     * and later) and `dispose()` (on disconnect). The frame loads ./mobile.js (any coarse pointer) and ./desktop.js
     * (any fine pointer, or no coarse one) this way; tests and apps may add their own. A layer that handles a
     * click itself calls `preventDefault()` on it so the frame does not also open the menu.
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
     * 'move' (choose a new spot with the keyboard). `{at: {x, y}}` places a context menu at a point.
     * `{anchor}` opens the menu at an element of the app (see `openMenu`). Resolves the surface, or null when
     * the nook is off, suspended or disconnected (also re-checked after the lazy load).
     */
    async open(view, {at, anchor, placement} = {}) {
      if (!view) return this.close();
      const ok = () => this.handle || (anchor && view === 'menu' && this.isConnected && !this.#susp);
      if (!ok()) return null;
      const asked = view, opened = s => { if (s) this.dispatchEvent(new win.CustomEvent('x3ui-nook-open', {bubbles: true, composed: true, detail: {view: asked}})); return s; };
      if (view === 'find' || view === 'palette') {
        const {search, palette} = this.drivers, other = (view === 'find' && search) || palette;
        if (other) { this.#shut(); other.open(); return opened(other); }
        view = 'menu';
      }
      const g = this.#gen, from = anchor ?? this.handle, was = this.#surf.get(view);
      if (was?.modal && was.isOpen) return was; // nook's own dialog stays one dialog
      const mod = await (view === 'menu' ? import('./menu.js') : view === 'move' ? import('./move.js') : import('./options.js'));
      if (g !== this.#gen || !ok()) return null;
      this.#shut(); // the menu or options; nook's own dialogs stay (a keyboard-shortcuts dialog stays)
      const s = mod.open(this, view, {ui, at, from, anchor: !!anchor, placement, find: asked === 'find'});
      if (s) this.#surf.set(view, s);
      if (view === 'menu') this.#anchored = anchor ? s : null;
      return opened(s);
    }
    #anchored = null;
    /**
     * Open the nook's menu at an element of the app, such as a "More" tab: the same menu the handle opens, placed
     * against `anchor` (`placement` is a `ui.place` placement; by default it opens toward the larger side of the
     * screen). It is the menu, not the nook: it works while the nook is off, and only needs the frame to be
     * connected and not suspended by a dialog. Focus returns to `anchor` when it closes.
     */
    openMenu({anchor, placement} = {}) { return anchor ? this.open('menu', {anchor, placement}) : Promise.resolve(null); }
    /** Open the menu, or close it if it is open. */
    toggle(view = 'menu') { return this.#surf.get(view)?.isOpen ? this.close() : this.open(view); }
    /** Close every nook surface (the menu, options, the keyboard lists). */
    close() { for (const s of this.#surf.values()) s.close(); for (const l of this.#layers) l.close?.(); }
    /**
     * The nook tutorial the app chose with the `tutorial` attribute: `auto` (starts once, by itself), `offer` (a banner beside the
     * handle offers it) or `off`. It is `off` without a `tutorial` driver option (`@3sln/ui/nook/tutorial`).
     */
    get tutorial() { const v = this.getAttribute('tutorial'); return D?.drivers.tutorial && (v === 'auto' || v === 'offer') ? v : 'off'; }
    /** Show the nook tour (from step `at`, an index or a step id). Resolves how it ended, or `'unavailable'` without a `tutorial` driver option. */
    tour(at) { return D?.drivers.tutorial?.start(this, at) ?? Promise.resolve('unavailable'); }
    #shut() { for (const s of this.#surf.values()) if (!s.modal) s.close(); }

    /** Nook's preference definitions by preference name (the driver's `preferenceDefs`). */
    get preferenceDefs() { return D?.preferenceDefs ?? null; }
    /** The preferences driver nook keeps its preferences in. */
    get preferences() { return D?.drivers.preferences ?? null; }
    /** Change preferences (the `nook.*` preferences): `{enabled, portrait, landscape, sensitivity, haptics, holdHints, hinted, quick}`. */
    setPref(patch) {
      const s = this.preferences;
      return Promise.all(Object.entries(patch).filter(([k]) => s?.field(`nook.${k}`)).map(([k, v]) => s.set(`nook.${k}`, v)));
    }
    /** Every nook preference back to its default. */
    reset() { return Promise.all(Object.keys(DEFAULTS).filter(k => this.preferences?.field(`nook.${k}`)).map(k => this.preferences.set(`nook.${k}`, undefined))); }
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
      this.#offs.push(D.drivers.tutorial?.attach(this, ui) ?? (() => {}));
      adopt(this.#root, true);
      this.#prefs = null;
      this.#vp = null;
      const T = s => ui.i18n.cell(this, t => t(s), 'x3ui.nook'), st = this.#state, group = T('Nook');
      const off = derive([st, T('Nook is off'), T('Not while a dialog is open')], (s, no, modal) => (s.mode === 'off' ? no : s.suspended ? modal : false));
      // the options are preferences (nook.*): follow them, here and from other tabs or devices
      this.#defaults();
      this.#offs.push(() => { this.#own?.(); this.#own = null; });
      for (const k of Object.keys(DEFAULTS)) this.#offs.push(this.preferences.cell(`nook.${k}`).onDirty(() => this.#load()));
      this.#offs.push(this.commands.register([
        {name: 'nook.menu', label: T('Open menu'), icon: 'nook', group, listed: false, overLayers: false, disabled: off, run: () => this.open('menu')},
        {name: 'nook.options', label: T('Nook options'), icon: 'settings', group, overLayers: false, disabled: off, run: () => this.open('options')},
        {name: 'nook.move', label: T('Move nook'), icon: 'move', group, overLayers: false, disabled: derive([off, T('Every spot is taken by the app')], (o, no) => o || (this.movable ? false : no)), run: () => this.open('move')},
      ]));
      const on = (target, type, fn) => { target.addEventListener(type, fn); this.#offs.push(() => target.removeEventListener(type, fn)); };
      on(ui.layers, 'change', this.#sync);
      on(S, 'change', this.#sync); // a scope came or went
      // a frame inside a shadow root: the app's modals live there too, and layers watch only the document by default
      const tree = this.getRootNode();
      if (tree !== doc && tree.host) this.#offs.push(ui.layers.observe(tree));
      on(win, 'resize', this.#sync);
      on(win, 'focusout', () => queueMicrotask(this.#sync)); // a field that lost focus ends the keyboard's hold on the orientation
      // a ring on a row or popover is a keyboard cue: a menu a finger or mouse opened shows none until a key is pressed
      for (const t of ['keydown', 'pointerdown']) {
        const kb = e => this.#ov.toggleAttribute('data-kb', e.type === 'keydown');
        win.addEventListener(t, kb, true);
        this.#offs.push(() => win.removeEventListener(t, kb, true));
      }
      this.#offs.push(ui.i18n.watch(this.#ov, () => { this.#key = ''; this.#sync(); }));
      this.#load();
      const g = this.#gen, mq = ui.mq;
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
      for (const sp of ALL) this.style.removeProperty(`--x3-nook-inset-${sp}`);
      if (D?.frame === this) D.frame = null;
      ui.overlayInset(null);
      anchors(ui).changed();
      this.#key = '';
    }

    attributeChangedCallback() { if (this.#prefs) { this.#defaults(); this.#load(); } }
    #migrate() {
      if (!this.optional && this.#prefs.enabled === false) this.setPref({enabled: undefined}); // an off nobody may choose: cleared
      if (D) { D.optional.setValue(this.optional); for (const o of ['portrait', 'landscape']) D.blocked[o].setValue(this.#blockedIn(o).join(' ')); } // a remembered spot that is blocked or unknown is replaced by the allowed one nearest it (stored: it stays put if the block lifts)
      const o = this.orientation, mine = this.#prefs[o];
      if (mine && mine !== 'auto' && this.#allowed(o).length && mine !== this.position) this.setPref({[o]: this.position});
    }

    // `default="off"` (with `optional`) is the default of nook.enabled while it is connected (a definition stacked on nook's
    // own). `hand` is the side of the default spot, the bottom corner on the person's side.
    #defaults() {
      this.#own?.(); this.#own = null;
      const defs = D?.preferenceDefs;
      if (defs && this.getAttribute('default') === 'off') this.#own = this.preferences.define([{...defs.enabled, default: false}]);
    }

    #load() {
      const s = this.preferences, p = {};
      for (const [k, d] of Object.entries(DEFAULTS)) p[k] = s?.field(`nook.${k}`) ? s.cell(`nook.${k}`).getValue() : d;
      this.#prefs = p;
      const k = this.#key;
      this.#sync();
      if (k && k === this.#key) this.#emit(); // a preference that moves nothing (sensitivity, a switch) still tells the layers
      this.#publish();
    }

    #abort() { for (const ac of [...this.#ix]) ac.abort(); }

    #wire(el) {
      if (this.#wired.has(el)) return;
      const ac = new win.AbortController(), o = {signal: ac.signal};
      const options = at => e => { e.preventDefault(); this.open('options', {at}); };
      el.addEventListener('mousedown', e => e.preventDefault(), o); // pressing it never takes focus from the app: closing a surface returns focus to the app's element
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
      this.#susp = !!top; // a modal dialog or sheet: the handle stays in its spot under the scrim, inert
      this.#migrate();
      const mode = this.mode, h = this.#handle, spot = this.position;
      const key = `${mode}|${this.#susp}|${spot}`;

      this.#wire(h);
      if (this.#ov.parentNode !== this.shadowRoot) this.shadowRoot.append(this.#ov);
      const live = !!this.handle, shown = mode !== 'off';
      this.#ov.inert = this.#susp;
      h.hidden = !shown;
      h.dataset.pos = spot;
      h.setAttribute('aria-label', T('Nook'));
      live && ui.mq('(hover:hover)') ? this.#idleOn() : this.#idleOff();
      ui.overlayInset(shown && edgeOf(spot) === 'bottom' ? RESERVE : null);
      // first run in this app: one calm hint beside the nook (lazy, never again once shown)
      if (p.hinted) this.#hint = null; // shown (or reset since: then it may show again)
      else if (this.handle && this.tutorial === 'off' && !this.#hint) this.#hint = import('./hint.js').then(m => this.isConnected && m.hint(this, ui));
      if (key === this.#key) return;
      // off, moved or suspended mid-interaction: nothing runs, and surfaces close (nook's own dialogs stay)
      if (this.#key) { this.#abort(); for (const s of this.#surf.values()) if (!s.modal) s.close(); }
      this.#key = key;
      setStates(this.#int, {on: mode !== 'off', off: mode === 'off'});
      // the handle's footprint, one property per spot: `--x3-nook-inset-bottom-right` is half the handle's size plus 8px while
      // the nook sits there and 0px otherwise, so a bar pads itself where the nook overlays it (`padding-right:
      // var(--x3-nook-inset-bottom-right)`). Set on the frame, so the app's content inherits them.
      for (const sp of ALL) this.style.setProperty(`--x3-nook-inset-${sp}`, shown && sp === spot ? 'calc(var(--x3-nook-size, 64px) / 2 + 8px)' : '0px');
      // anchors: hints (the hold strip) and status (toasts, on narrow screens) beside the handle
      this.#provide?.();
      const pl = this.placement;
      const A = anchors(ui), el = () => this.handle, up = () => !!this.handle;
      const offs = [
        A.provide('hints', {id: 'nook', priority: 10, element: el, when: up, placement: {row: pl, column: pl}, offset: 10}),
        A.provide('status', {id: 'nook', priority: 10, element: el, when: () => up() && (ui.env().compact || this.#says > 0), placement: pl, offset: 12}),
      ];
      this.#provide = () => offs.forEach(f => f());
      this.#emit();
    };
    #publish() {
      const s = {mode: this.mode, suspended: this.#susp, handle: !!this.handle, prefs: this.prefs, position: this.position};
      if (JSON.stringify(s) !== JSON.stringify(this.#state.getValue())) this.#state.setValue(s);
    }
    #emit() {
      this.#publish(); this.dispatchEvent(new win.CustomEvent('x3ui-nook-change', {bubbles: true, composed: true, detail: {mode: this.mode, suspended: this.#susp, prefs: this.prefs, position: this.position, orientation: this.orientation}})); }

    /* idle fade of the handle: 45% while a mouse is more than 160 px away */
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

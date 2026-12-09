// @3sln/ui/commands: the one registry of what an app can do. A command is WHAT (name, label, kind,
// state, run); keys are HOW (key-bindings driver, remappable); `when` is WHEN (a Cell<boolean>, usually UI flags);
// surfaces (buttons, palette, strip) are WHERE. Every surface calls `invoke`.
// `install(ui, {bindings, flags})` returns the commands driver for that document and defines <x3ui-command>.
//
// Registrations STACK per name: the newest is live, and disposing it (or any other) leaves
// the rest intact, so a route mount, a lazy panel or an HMR reload cannot orphan a survivor.
// State fields (label, value, disabled, …) are cells or constants: the registry subscribes to a
// registration's cells while it is registered and repaints when one fires. Two events: `change`
// (state may have changed: repaint in place) and `registry` (names were added, removed or
// replaced: lists re-query). Nothing observes the DOM.
//
// DOM-free apart from `bind()` (duck-typed elements) and `defineCommand()` (the element), so
// the registry runs under Node with a stub `bindings`.
import {DEV} from '#dev';
import {i18n as defaultI18n} from '../core/i18n.js';
import {aria} from '../core/keys-identity.js';
import {single, driverOf, uiOf} from '../internal/driver.js';
import {isCell, ready, cell} from '../internal/cells.js';
import {holds, chips, fromAttribute} from './app-context-flags.js';

const KINDS = DEV ? new Set(['do', 'toggle', 'choice', 'range']) : null;
/** The fields that may be cells (`when` is one too, read on its own). */
const STATE = ['label', 'description', 'icon', 'group', 'value', 'disabled', 'unavailable', 'current', 'options', 'min', 'max', 'href', 'whenLabel'];
const list = v => (v == null || v === false ? [] : [].concat(v));
const isNative = el => el.matches?.('button,a[href],input,select,summary,textarea');

/**
 * Options (all optional): `bindings` (the key-bindings driver: without it commands have no shortcuts), `flags`
 * (the flags driver: surfaces freeze it, `<x3ui-command when>` reads it), `layers` (a ui.layers instance, or set it later
 * with `configure({layers})`), `i18n` (translates the registry's own reasons; its refresh repaints).
 */
export function createCommands({flags = null, bindings = null, fields = null, layers = null, i18n = defaultI18n, doc = null} = {}) {
  const t = new EventTarget();
  const stacks = new Map(); // name -> rec[] (last = live)
  let order = 0, pendState = false, pendReg = false, ver = 0, docs = null, docsVer = -1, host = layers;
  const cleanups = [];
  const bound = new WeakMap(); // control -> unbind

  const changed = () => {
    if (pendState) return;
    pendState = true;
    queueMicrotask(() => { pendState = false; ver++; t.dispatchEvent(new CustomEvent('change')); });
  };
  const regChanged = () => {
    if (!pendReg) {
      pendReg = true;
      queueMicrotask(() => { pendReg = false; t.dispatchEvent(new CustomEvent('registry')); });
    }
    changed();
  };
  const onKeys = () => changed();
  bindings?.addEventListener?.('change', onKeys);
  cleanups.push(() => bindings?.removeEventListener?.('change', onKeys));
  const i18nRoot = {}; // a watch key with no parent: `refresh()` without a root reaches it
  cleanups.push(i18n?.watch?.(i18nRoot, changed));
  const hookLayers = l => { if (l?.addEventListener) { l.addEventListener('change', changed); return () => l.removeEventListener('change', changed); } };
  let unlayers = hookLayers(layers);

  const tx = w => String(i18n?.for?.((doc ?? globalThis.document)?.documentElement, 'x3ui.commands')?.(w) ?? w);
  const live = name => stacks.get(name)?.at(-1);
  const groups = new Map(); // group name -> {icon}

  /** Subscribe to a registration's cells (and its when-clause) until it leaves the registry. */
  const watch = rec => {
    unwatch(rec);
    const d = rec.def;
    rec.offs = [...STATE.map(k => d[k]), d.when, d.quick?.when].filter(isCell).map(c => c.onDirty(changed));
  };
  const unwatch = rec => { rec.offs?.forEach(f => f()); rec.offs = null; };

  /** Read every state field once: constants as they are, cells when ready. Notes loading and the first error. */
  function snap(rec) {
    const d = rec.def, s = {wait: false, err: null};
    for (const k of STATE) {
      const v = d[k];
      if (!isCell(v)) s[k] = v;
      else try { if (ready(v)) s[k] = v.getValue(); else s.wait = true; } catch (e) { s.err ??= {e}; }
    }
    // report a failing cell through `error` once per distinct failure, not on every repaint
    const key = s.err && (s.err.e?.message ?? String(s.err.e));
    if (key && rec.failed !== key) {
      const error = s.err.e;
      queueMicrotask(() => t.dispatchEvent(new CustomEvent('error', {detail: {name: d.name, error}})));
    }
    rec.failed = key;
    return s;
  }

  /** Availability = layer rule + cells ready + disabled + flags `when`. `forKeys` skips `when` (the key-bindings driver ranks it). */
  const within = (l, node) => { for (let n = node; n; n = n.parentNode || n.host) if (n === l.el || n === l.container) return true; return false; };
  function availability(rec, {forKeys = false} = {}, s = snap(rec)) {
    const d = rec.def;
    let top = host?.topModal ?? null;
    // A command surface (palette, search, menu) exists to run commands: under it they stay available
    // to pick, and only their keys pause (except allowInEditable ones, e.g. palette.open).
    if (top && host.isSurface?.(top.el)) {
      if (forKeys && !d.allowInEditable) return {ok: false, why: 'a command surface is open'};
      top = [...host.all].reverse().find(l => l.modal && !host.isSurface(l.el)) ?? null;
    }
    const L = rec.layer, el = rec.element;
    const mine = l => L && (within(l, L) || L.contains?.(l.el));
    const placed = l => within(l, el); // an element-defined command belongs to the layer it sits in
    if (top && !d.overLayers && !mine(top) && !placed(top)) return {ok: false, why: 'not while a dialog is open', suspended: true};
    // a command registered for a layer, or placed inside one, exists only while that layer is open
    if ((L && host?.all && !host.all.some(mine)) || (el && host?.inClosed?.(el))) return {ok: false, why: 'its dialog is closed', suspended: true};
    if (s.err) return {ok: false, why: tx('Something went wrong'), error: true};
    if (s.wait) return {ok: false, why: tx('Loading…'), loading: true};
    const off = s.disabled;
    if (off) return {ok: false, why: s.unavailable || (typeof off === 'string' ? off : 'unavailable'), disabled: true};
    if (!forKeys && !holds(d.when)) {
      const missing = labelsOf(d, s).filter(c => !c.live).map(c => c.label);
      return {ok: false, why: s.unavailable || (missing.length ? `needs: ${missing.join(', ')}` : 'not available here'), gated: true};
    }
    return {ok: true};
  }

  // the when-chips: the clause's own, plus `whenLabel` for an app cell (live when the clause holds)
  const labelsOf = (d, s) => [...chips(d.when), ...(s.whenLabel ? [{label: s.whenLabel, live: holds(d.when)}] : [])];
  const displayOf = ks => ks.map(k => { try { return bindings.format(k, {t: w => String(i18n?.for?.(null, 'x3ui.keymap')?.(w) ?? w)}); } catch { return k; } });

  /** The resolved, localised state of the live registration, or null. */
  function stateOf(name) {
    const rec = live(name);
    if (!rec) return null;
    const d = rec.def, s = snap(rec), a = availability(rec, {}, s), value = s.value;
    const ks = bindings?.keysOf?.(name) ?? [];
    return {
      name, kind: d.kind, group: s.group ?? 'General', priority: d.priority ?? 0, order: rec.order,
      label: s.label, description: s.description, icon: s.icon,
      enabled: a.ok, unavailable: a.ok ? null : a.why, suspended: !!a.suspended, contextual: !!a.gated, loading: !!a.loading,
      value, checked: d.kind === 'toggle' ? !!value : undefined,
      options: d.kind === 'choice' ? s.options ?? [] : undefined,
      min: s.min, max: s.max, step: d.step, bigStep: d.bigStep, format: d.format,
      href: s.href, current: !!s.current,
      // `quick`: true | rank | {rank, when}: `quickOn` is whether its context holds now (no `when`: always)
      quick: d.quick ?? false, quickRank: d.quick === true ? 0 : d.quick?.rank ?? (Number(d.quick) || 0), quickCtx: !!d.quick?.when, quickOn: !d.quick?.when || holds(d.quick.when), groupIcon: groups.get(s.group ?? 'General')?.icon, listed: d.listed !== false, params: d.params,
      keys: ks, display: displayOf(ks),
      when: d.when, whenLabel: s.whenLabel, whenLabels: labelsOf(d, s).map(c => c.label),
      aliases: list(d.aliases), element: rec.element ?? null, depth: stacks.get(name).length,
    };
  }

  /**
   * (Re)bind the default records of whichever registration is live: its plain keys are one record with the
   * command's id (remaps survive because the id is the name); each `{keys, args?, when?, id?}` entry is its own.
   */
  function activate(name) {
    for (const r of stacks.get(name) ?? []) { r.keyOff?.(); r.keyOff = null; }
    const rec = live(name);
    if (!rec || !bindings) return;
    const ks = list(rec.def.keys), offs = [bindings.bind({id: name, command: name, keys: ks.filter(k => typeof k === 'string')})];
    ks.forEach((k, i) => { if (typeof k === 'object') offs.push(bindings.bind({id: `${name}#${i}`, ...k, command: name})); });
    rec.keyOff = () => offs.forEach(f => f());
  }

  // what a record's `args` reads as: a choice's option label, a range step (+10) or value
  const argText = (d, s, a) => {
    if (a === undefined) return null;
    const f = v => (d.format ? d.format(v) : String(v));
    if (d.kind === 'choice') return (s.options ?? []).find(o => String(o.value) === String(a))?.label ?? String(a);
    if (a?.by != null) return `${a.by < 0 ? '−' : '+'}${f(Math.abs(a.by))}`;
    return typeof a === 'object' ? JSON.stringify(a) : f(a);
  };
  // the key-bindings driver's command source: records with `command` read labels and availability here and run through invoke
  if (bindings?.provide) cleanups.push(bindings.provide({
    info(name, args) {
      const rec = live(name);
      if (!rec) return null;
      const d = rec.def, s = snap(rec);
      return {
        label: String(s.label ?? name), arg: argText(d, s, args), group: String(s.group ?? 'General'), when: d.when, whenLabel: s.whenLabel,
        enabled: availability(rec, {forKeys: true}, s).ok, priority: d.priority ?? 0, repeat: !!d.repeat,
        allowInEditable: !!d.allowInEditable, overrideControls: !!d.overrideControls,
      };
    },
    run: (name, args, event) => { invoke(name, args, {source: 'key', event}); },
    subscribe: fn => { t.addEventListener('change', fn); return () => t.removeEventListener('change', fn); },
  }));

  const normalize = def => {
    if (DEV && !def?.name) throw new TypeError('commands.register: name required');
    if (DEV) for (const k of STATE) if (typeof def[k] === 'function') throw new TypeError(`commands.register(${def.name}): \`${k}\` takes a cell or a constant, not a function`);
    if (DEV && def.quick?.when != null && !isCell(def.quick.when)) throw new TypeError(`commands.register(${def.name}): \`quick.when\` takes a Cell<boolean>`);
    if (DEV && def.when != null && !isCell(def.when)) throw new TypeError(`commands.register(${def.name}): \`when\` takes a Cell<boolean> (flags.cell('x'), all/any/not from @3sln/ui/app-context-flags)`);
    const d = {kind: 'do', ...def};
    if (d.kind === 'go') d.kind = 'do';
    if (DEV && !KINDS.has(d.kind)) throw new TypeError(`commands.register(${d.name}): kind must be one of ${[...KINDS]}`);
    if (DEV && d.params && (d.kind !== 'do' || !Array.isArray(d.params))) throw new TypeError(`commands.register(${d.name}): \`params\` is a list of fields on a 'do' command`);
    if (DEV && d.params) d.params.forEach(f => fields?.check(f));
    return d;
  };

  /**
   * register(def | def[], {layer?, element?, defaultAction?}) -> dispose. `dispose.update(patch)` patches
   * this registration in place (a `change`, not a re-registration; the name cannot change).
   * Registering the very same `def` object again adds a reference instead of a second entry:
   * the entry leaves the stack when its last reference is disposed.
   */
  function register(def, opts = {}) {
    if (Array.isArray(def)) {
      const offs = def.map(d => register(d, opts));
      return Object.assign(() => offs.forEach(f => f()), {update: undefined});
    }
    const d = normalize(def);
    const stack = stacks.get(d.name) ?? stacks.set(d.name, []).get(d.name);
    let rec = stack.find(r => r.src === def);
    if (rec) rec.refs++;
    else {
      rec = {src: def, def: d, layer: opts.layer ?? null, element: opts.element ?? null, defaultAction: opts.defaultAction, refs: 1, order: ++order};
      stack.push(rec);
      watch(rec);
      activate(d.name);
      regChanged();
    }
    let done = false;
    const dispose = () => {
      if (done) return;
      done = true;
      if (--rec.refs > 0) return;
      const s = stacks.get(d.name), i = s?.indexOf(rec) ?? -1;
      if (i < 0) return;
      rec.keyOff?.(); rec.keyOff = null;
      unwatch(rec);
      s.splice(i, 1);
      if (!s.length) stacks.delete(d.name);
      else if (i === s.length) activate(d.name);
      regChanged();
    };
    dispose.update = patch => {
      if (done) return;
      const {name, ...rest} = patch;
      Object.assign(rec.def, normalize({...rec.def, ...rest}));
      watch(rec);
      if (live(d.name) === rec) activate(d.name);
      changed();
    };
    return dispose;
  }

  /** The one entry point every surface calls. Resolves `{ok, value, result}` or `{ok: false, why}`. */
  async function invoke(name, payload, meta = {}) {
    const rec = live(name);
    if (!rec) return {ok: false, why: 'unknown command'};
    // from a key, the binding record's own `when` already held (it may differ from the command's)
    const s = snap(rec), a = availability(rec, {forKeys: meta.source === 'key'}, s);
    if (!a.ok) {
      t.dispatchEvent(new CustomEvent('refused', {detail: {name, why: a.why, ...meta}}));
      return {ok: false, why: a.why};
    }
    const d = rec.def;
    let value = payload;
    const cur = s.value;
    if (d.kind === 'toggle') {
      if (value === undefined || value === '') value = !cur;
      else if (typeof value === 'string') value = value === 'true' || value === 'on';
    }
    if (d.kind === 'range' && value !== undefined) {
      value = value?.by != null ? (Number(cur) || 0) + Number(value.by) : Number(value); // {by: n} steps from the current value
      const lo = s.min, hi = s.max;
      if (Number.isFinite(lo)) value = Math.max(lo, value);
      if (Number.isFinite(hi)) value = Math.min(hi, value);
    }
    if (d.kind === 'choice' && value !== undefined) {
      const opt = (s.options || []).find(o => String(o.value) === String(value));
      if (opt) value = opt.value;
    }
    // params: one value per field, a missing one from its default (a cell or a constant)
    if (d.params) value = Object.fromEntries(d.params.map(f => [f.id, value?.[f.id] ?? (isCell(f.default) ? f.default.getValue() : f.default)]));
    const detail = {name, payload, value, previous: cur, source: meta.source ?? 'api', invoker: meta.invoker ?? null, flags: flags?.active().map(c => c.id) ?? []};
    let result;
    if (rec.element) {
      // Element style: the event IS the handler; the default action updates the element's state.
      const ev = new CustomEvent('x3ui-invoke', {bubbles: true, composed: true, cancelable: true, detail});
      rec.element.dispatchEvent(ev);
      if (!ev.defaultPrevented) rec.defaultAction?.(detail);
    } else {
      try { result = await d.run?.(value, {...meta, previous: cur, flags}); }
      catch (error) {
        console.error(error);
        t.dispatchEvent(new CustomEvent('error', {detail: {name, error}}));
        changed();
        return {ok: false, why: String(error)};
      }
      if (!d.run && s.href) globalThis.location?.assign(s.href);
    }
    t.dispatchEvent(new CustomEvent('invoke', {detail: {...detail, result}}));
    changed();
    return {ok: true, value, result};
  }

  function reflect(control, s, authoredLabel, own) {
    if (own) { // an empty control shows its command's icon (never replaces author content)
      let i = own.icon;
      if (s.icon && !i) { i = own.icon = control.ownerDocument.createElement('x3ui-icon'); control.append(i); }
      if (i) { if (s.icon) i.setAttribute('key', String(s.icon)); else { i.remove(); own.icon = null; } }
    }
    if (s.enabled) control.removeAttribute('aria-disabled'); else control.setAttribute('aria-disabled', 'true');
    control.classList.toggle('x3-unavailable', !s.enabled);
    if (!s.enabled && s.unavailable) control.setAttribute('aria-description', s.unavailable); else control.removeAttribute('aria-description');
    const choiceBtn = s.kind === 'choice' && control.tagName === 'BUTTON' && control.value !== '';
    if (s.kind === 'toggle') control.setAttribute('aria-pressed', String(!!s.checked));
    else if (choiceBtn) control.setAttribute('aria-pressed', String(String(s.value) === String(control.value)));
    if (control.type === 'range' && s.value !== undefined && control.getRootNode?.().activeElement !== control) control.value = s.value;
    if (!authoredLabel && s.label && control.tagName !== 'INPUT') control.setAttribute('aria-label', String(s.label));
    const sc = [];
    for (const k of s.keys) { try { if (!/\s/.test(k.trim())) sc.push(aria(k, {mac: bindings?.isMac})); } catch { /* unparseable: no hint */ } }
    if (sc.length) control.setAttribute('aria-keyshortcuts', sc.join(' ')); else control.removeAttribute('aria-keyshortcuts');
  }

  /**
   * bind(control, name) -> unbind. Any button, link, range or role=switch element, in any shadow root:
   * reflects state (an empty control also gets the command's `<x3ui-icon>`; aria-disabled + reason, aria-pressed, aria-keyshortcuts, `.x3-unavailable`) and runs the
   * command on click. Binding a control again replaces the earlier binding (never a double invoke).
   */
  function bind(control, name) {
    bound.get(control)?.();
    const authored = control.hasAttribute('aria-label') || control.textContent.trim() !== '';
    const own = control.children.length || control.textContent.trim() !== '' || !control.ownerDocument ? null : {icon: null};
    const paint = () => { const s = stateOf(name); if (s) reflect(control, s, authored, own); };
    const act = ev => {
      const s = stateOf(name);
      if (!s) return;
      if (!s.enabled) {
        ev.preventDefault();
        t.dispatchEvent(new CustomEvent('refused', {detail: {name, why: s.unavailable, source: 'control', invoker: control}}));
        return;
      }
      const range = control.type === 'range';
      const v = range ? Number(control.value) : control.tagName === 'BUTTON' && control.value !== '' ? control.value : undefined;
      invoke(name, v, {source: 'control', invoker: control, event: ev});
    };
    const type = control.type === 'range' ? 'change' : 'click';
    // A div with role=switch/button gets no native activation: add Enter and Space.
    const press = ev => {
      if (type !== 'click' || isNative(control) || ev.target !== control || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(ev); }
    };
    control.addEventListener(type, act);
    control.addEventListener('keydown', press);
    t.addEventListener('change', paint);
    t.addEventListener('registry', paint);
    paint();
    const off = () => {
      control.removeEventListener(type, act);
      control.removeEventListener('keydown', press);
      t.removeEventListener('change', paint);
      t.removeEventListener('registry', paint);
      control.classList.remove('x3-unavailable');
      own?.icon?.remove();
      bound.delete(control);
    };
    bound.set(control, off);
    return off;
  }

  /** bindAll(root = document, attr = 'data-command') -> unbind all. A one-shot pass (call it again for new markup). */
  const bindAll = (root = globalThis.document, attr = 'data-command') =>
    ((offs) => () => offs.forEach(f => f()))([...root.querySelectorAll(`[${attr}]`)].map(el => bind(el, el.getAttribute(attr))));

  return Object.defineProperties(t, {
    /** The key-bindings driver shortcuts bind through, or null. */
    bindings: {get: () => bindings},
    /** The fields driver that describes `params` (the nook's fast paths and the palette's steps use it), or null. */
    fields: {get: () => fields},
    /** The flags driver (surfaces freeze it; `<x3ui-command when>` reads its flags), or null. */
    flags: {get: () => flags},
    register: {value: register},
    /** Describe a command group: `group(name, {icon})`. Returns a disposer. */
    group: {value(name, meta) {
      groups.set(name, meta);
      regChanged();
      return () => { if (groups.get(name) === meta) { groups.delete(name); regChanged(); } };
    }},
    /** What `group()` said about a group, or undefined. */
    groupInfo: {value: name => groups.get(name)},
    invoke: {value: invoke},
    bind: {value: bind},
    bindAll: {value: bindAll},
    get: {value: stateOf},
    has: {value: name => stacks.has(name)},
    /** How many registrations are stacked under a name. */
    depth: {value: name => stacks.get(name)?.length ?? 0},
    list: {value: ({all = false, names = null} = {}) => [...stacks.keys()].filter(n => !names || names(n)).map(stateOf).sort((a, b) => a.order - b.order).filter(s => all || !s.suspended)},
    configure: {value({layers: l} = {}) {
      if (l !== undefined) { unlayers?.(); host = l; unlayers = hookLayers(l); changed(); }
    }},
    /** The registry as a search source (documents memoised per change). */
    asSource: {value(opts = {}) {
      return {
        id: 'commands', label: 'Commands', icon: 'command', priority: 1000, minQuery: 0, ...opts,
        documents() {
          if (docsVer !== ver || !docs) {
            docsVer = ver;
            docs = t.list().filter(s => s.listed && s.label).map(s => ({id: s.name, title: s.label, subtitle: s.description, keywords: [s.group, ...s.aliases].join(' '), icon: s.icon, command: s}));
          }
          return docs;
        },
        suggest: () => t.list().filter(s => s.listed && s.label && s.enabled).sort((a, b) => b.priority - a.priority).slice(0, 6)
          .map(s => ({id: s.name, title: s.label, subtitle: s.description, icon: s.icon, command: s})),
      };
    }},
    dispose: {value() {
      for (const rec of [...stacks.values()].flat()) { rec.keyOff?.(); unwatch(rec); }
      stacks.clear(); unlayers?.(); cleanups.splice(0).forEach(f => f?.());
    }, writable: true}, // writable: the driver seam wraps it
  });
}

/**
 * The commands driver for `ui`: `createCommands`'s API, paused by `ui.layers`, and `<x3ui-command>` for
 * its window. Options: `bindings` (shortcuts), `flags` (frozen by surfaces, read by `<x3ui-command when>`) and `fields` (describes `params`), all optional drivers.
 */
export function install(ui, options = {}) {
  return single('commands', ui, options, () => createCommands({bindings: options.bindings ?? null, flags: options.flags ?? null, fields: options.fields ?? null, layers: ui.layers, doc: ui.doc}),
    win => { defineCommand({window: win}); defineKeybinding(win); });
}

const KB_SHEET = ':host{display:inline}';
/**
 * `<x3ui-command-keybinding command="note.bold" show="first|all|live" separator=" or ">`: the shortcut(s) that run a
 * command as it is, as text for the platform and the element's language (⌘B / Ctrl+B, "G then H"), one `<kbd part="key">`
 * per chord. Follows remaps, added and removed records and (with `show="live"`) each record's `when`. Unbound, it
 * renders nothing and matches `:state(unbound)`. `install()` defines it; it reads the commands driver of its document.
 */
export function defineKeybinding(win, of = el => driverOf('commands', el)?.bindings) {
  if (win.customElements.get('x3ui-command-keybinding')) return;
  win.customElements.define('x3ui-command-keybinding', class extends win.HTMLElement {
    static observedAttributes = ['command', 'show', 'separator'];
    #in = this.attachInternals?.(); #offs = []; #bindings = null; #sig = null;
    connectedCallback() {
      this.#bindings = of(this);
      if (!this.shadowRoot) {
        const root = this.attachShadow({mode: 'open'}), u = uiOf(this);
        try { const s = new win.CSSStyleSheet(); s.replaceSync(KB_SHEET); root.adoptedStyleSheets = [u?.css.base, s].filter(Boolean); } catch { /* older engines: unstyled */ }
      }
      if (this.#bindings) this.#offs.push(this.#bindings.bindings.onDirty(() => this.#paint()));
      this.#offs.push(defaultI18n.watch(this, () => this.#paint()));
      this.#paint();
    }
    disconnectedCallback() { this.#offs.splice(0).forEach(f => f?.()); }
    attributeChangedCallback() { if (this.shadowRoot) this.#paint(); }
    #paint() {
      const k = this.#bindings, name = this.getAttribute('command'), show = this.getAttribute('show') || 'first';
      const tr = defaultI18n.for(this, 'x3ui.keymap'), t = w => String(tr(w)), doc = this.ownerDocument;
      let combos = k && name ? k.list({command: name}).filter(e => e.args === undefined && (show !== 'live' || e.live)).flatMap(e => e.keys) : [];
      if (show !== 'all' && show !== 'live') combos = combos.slice(0, 1);
      const sig = [t('or'), this.getAttribute('separator'), ...combos.map(c => { try { return k.format(c, {t}); } catch { return c; } })].join('\0');
      if (sig === this.#sig) return; // a command's state ticks often; the text rarely moves
      this.#sig = sig;
      const out = [];
      combos.forEach((c, i) => {
        if (i) out.push(this.getAttribute('separator') ?? ` ${t('or')} `);
        c.trim().split(/\s+/).forEach((chord, j) => {
          if (j) out.push(` ${t('then')} `);
          const kbd = doc.createElement('kbd');
          kbd.setAttribute('part', 'key');
          try { kbd.textContent = k.format(chord, {t}); } catch { kbd.textContent = chord; }
          out.push(kbd);
        });
      });
      this.shadowRoot.replaceChildren(...out);
      try { this.#in?.states[combos.length ? 'delete' : 'add']('unbound'); } catch { /* no custom states */ }
    }
  });
}

const SHEET = ':host{display:none !important}';
const attrList = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);

/**
 * Define `<x3ui-command>` on a window. `install()` calls it; each element registers with the commands
 * driver of its own document (or with `commands`, a fixed registry, when given).
 * Returns the element class (the existing one when the tag is already defined).
 *
 * The element registers by being in the DOM (its own connected/disconnected callbacks, no observers)
 * and fires a composed, cancelable `x3ui-invoke` when triggered. A toggle flips `checked` and a choice
 * sets `value` after the event unless a listener calls preventDefault() (controlled mode).
 * Attributes: name|id, label, description, icon, kind (do|toggle|choice), keys, when, group, quick,
 * checked|value, unlisted, aliases, and `disabled` (its text is the reason). `<option>` children are a
 * choice's options (call `refresh()` after changing them). `when="a !b"` is space-separated flags
 * flag ids that must all hold (`!` negates), nothing more; set `el.when = cell` from JS for anything richer.
 */
export function defineCommand({commands: fixed = null, window: win = globalThis, tag = 'x3ui-command'} = {}) {
  const existing = win.customElements.get(tag);
  if (existing) return existing;
  class X3UICommand extends win.HTMLElement {
    static observedAttributes = ['name', 'label', 'description', 'icon', 'group', 'kind', 'keys', 'when', 'quick', 'checked', 'value', 'unlisted', 'aliases', 'disabled'];
    #off = null;
    #r = null;
    // state attributes feed cells: changing them repaints without re-registering
    #value = cell();
    #tick = cell(0);
    // `<option>` children, read when needed (the parser may add them after connection); refresh() dirties it
    #options = {onDirty: fn => this.#tick.onDirty(fn), hasValue: () => true,
      getValue: () => [...this.querySelectorAll(':scope > option')].map(o => ({value: o.value, label: o.label || o.textContent.trim(), icon: o.dataset.icon}))};
    get #registry() { return this.#r ??= fixed ?? driverOf('commands', this); }
    #when;
    get name() { return this.getAttribute('name') || this.id; }
    /** A Cell<boolean> that replaces the `when` attribute (undefined: use the attribute). */
    get when() { return this.#when; }
    set when(v) { this.#when = v; this.#sync(); }
    /** Manual trigger with a payload: the same path as every other surface. */
    invoke(payload, meta = {}) { return this.#registry?.invoke(this.name, payload, {source: 'api', ...meta}); }
    /** Re-read attributes and options (state attributes never need this). */
    refresh() { this.#tick.update(n => n + 1); this.#sync(); }
    connectedCallback() {
      if (!this.shadowRoot) {
        const root = this.attachShadow({mode: 'open'}); // renders nothing; the app's `hidden` keeps its own meaning
        try { const s = new win.CSSStyleSheet(); s.replaceSync(SHEET); root.adoptedStyleSheets = [s]; }
        catch { root.innerHTML = `<style>${SHEET}</style>`; }
      }
      this.#register();
    }
    disconnectedCallback() { this.#off?.(); this.#off = null; this.#r = null; }
    attributeChangedCallback(attr, was, now) {
      if (was === now || !this.isConnected) return;
      if (!this.#off && attr !== 'name') return;
      if (attr === 'name') this.#register();
      else if (attr === 'checked' || attr === 'value') this.#read(); // state, not registration
      else this.#sync();
    }
    #read() {
      const kind = this.getAttribute('kind');
      this.#value.setValue(kind === 'toggle' ? this.hasAttribute('checked') : kind === 'choice' ? this.getAttribute('value') : undefined);
    }
    #def() {
      this.#read();
      const g = a => this.getAttribute(a) || undefined;
      if (DEV && g('when') && this.#when === undefined && !this.#registry?.flags) console.warn(`<x3ui-command name="${this.name}">: \`when\` is ignored: the commands driver has no flags (install it with {flags})`);
      const kind = g('kind') || 'do', quick = this.getAttribute('quick');
      return {
        kind, label: g('label') ?? this.name, description: g('description'), icon: g('icon'), group: g('group'),
        keys: attrList(this.getAttribute('keys')).map(k => k.replace(/\bComma\b/g, ',')),
        when: this.#when ?? (g('when') && this.#registry?.flags ? fromAttribute(this.#registry.flags, g('when')) : undefined), quick: quick == null ? false : quick === '' ? true : Number(quick),
        listed: !this.hasAttribute('unlisted'), aliases: attrList(this.getAttribute('aliases')),
        disabled: this.hasAttribute('disabled') ? (this.getAttribute('disabled') || true) : false,
        options: kind === 'choice' ? this.#options : undefined,
        value: kind === 'toggle' || kind === 'choice' ? this.#value : undefined,
      };
    }
    #sync() { this.#off?.update(this.#def()); }
    #register() {
      this.#off?.();
      const name = this.name;
      const registry = this.#registry;
      if (!name || !registry) { this.#off = null; return; }
      this.#off = registry.register({...this.#def(), name}, {
        element: this,
        defaultAction: ({value}) => {
          const kind = this.getAttribute('kind') || 'do';
          if (kind === 'toggle') this.toggleAttribute('checked', !!value);
          else if (kind === 'choice' && value !== undefined) this.setAttribute('value', String(value));
        },
      });
    }
  }
  win.customElements.define(tag, X3UICommand);
  return X3UICommand;
}

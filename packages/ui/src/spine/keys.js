// @3sln/ui/keys: the keyboard registry. Identity (core/keys-identity.js) is pure; this is the
// dispatcher on top of it: bindings with `when` (a Cell<boolean>, usually built from context flags),
// sequences, guards (editable, IME, repeat, activatable controls, blocking layers) and the events
// that nook-style hint UIs listen to. Nothing touches the DOM until the first bind().
// `install(ui)` returns the keys driver for that document (one per ui).
import {DEV} from '#dev';
import {i18n} from '../core/i18n.js';
import {delegate} from '../core/delegate.js';
import {single} from '../internal/driver.js';
import {isCell} from '../cell/index.js';
import {holds, compare, terms, chips} from './context.js';
import {reserved as reservedFor, loadReserved} from './reserved.js';
import {
  MODS, aria, canonOf, eventMods, format, formatAria, identify, isMac, keyOf, normalize, parseCombo,
} from '../core/keys-identity.js';

const MAX_TIMER = 2 ** 31 - 1; // setTimeout wraps larger delays to 0, so Infinity (and these) mean "no timer"
const NAV = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
const MODKEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Fn', 'FnLock', 'OS']);
const ACTIVATES = 'button,a[href],summary,select,[role=button],[role=link],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=tab],[role=checkbox],[role=switch],[role=option]';
const ARROWS = 'input[type=range],[role=slider],[role=radio],[role=tab],[role=option],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],select,[role=listbox],[role=grid],[role=tree]';
const TEXTUAL = 'textarea,select,[role=textbox],[role=searchbox],[role=combobox]';

export const editable = el => !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || !!el.matches?.(TEXTUAL)
  || (el.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type)));

/** The element that really took the key: composedPath()[0], then through open shadow roots' focus. */
export function originOf(e) {
  let o = e.composedPath?.()[0] ?? e.target;
  while (o?.shadowRoot?.activeElement) o = o.shadowRoot.activeElement;
  return o;
}

/**
 * A keyboard registry. Options:
 *  - `platform`: boolean (is Mac) or a platform string; default `window.navigator.platform`, read on first use;
 *  - `layers`: a ui.layers instance (its `blocking`) or a `() => boolean`; while it says blocking, only
 *    `inLayer` bindings run. Can be set later with `configure({layers})`;
 *  - `layout`: anything with `get(code)` (default `navigator.keyboard.getLayoutMap()`, when it exists).
 */
export function createKeys({window: win = globalThis, layers = null, platform, layout = null, timers = null} = {}) {
  const setT = (fn, ms) => (timers?.setTimeout ?? win.setTimeout.bind(win))(fn, ms), clearT = id => (timers?.clearTimeout ?? win.clearTimeout?.bind(win))?.(id);
  const t = new EventTarget();
  const binds = new Map(), overrides = new Map();
  const cfg = {sequenceTimeout: 1500, reserved: {}};
  let order = 0, pending = null, depth = 0, timer = 0, wired = false, liveSoon = false, mac = null, blocker = layers;
  const cleanups = [];
  const env = {
    get mac() { return mac ??= typeof platform === 'boolean' ? platform : isMac(typeof platform === 'string' ? {platform} : win.navigator); },
    layout,
  };
  // key names (Shift, Space, then…) in the document's language unless the caller passes its own `t`
  const tw = {t: w => i18n.for(win.document?.documentElement, 'x3ui.keymap')(w)};
  const fmt = (combo, o) => format(combo, env, {...tw, ...o});
  const fire = (type, detail) => t.dispatchEvent(new CustomEvent(type, {detail}));
  // a binding's when-clause cell moved: one `live` per microtask burst
  const onLive = () => { if (!liveSoon) { liveSoon = true; queueMicrotask(() => { liveSoon = false; fire('live'); }); } };
  const drop = b => { b.off?.(); b.off = null; };
  const whenLabels = b => [...chips(b.when).map(c => c.label), ...(b.whenLabel ? [b.whenLabel] : [])];
  const blocking = () => !!(typeof blocker === 'function' ? blocker() : blocker?.blocking);

  /* ---- bindings ---- */
  const combosOf = b => overrides.get(b.id) ?? b.keys;
  function parsed(b) {
    const src = combosOf(b), key = src.join('\0');
    if (b.cache?.key === key && b.cache.mac === env.mac) return b.cache.list;
    const list = [];
    for (const combo of src) {
      try { list.push({combo, chords: parseCombo(combo, env)}); }
      catch (err) { if (DEV) console.warn(`keys: "${b.id}" ignores "${combo}": ${err.message}`); }
    }
    b.cache = {key, mac: env.mac, list};
    return list;
  }
  const live = b => holds(b.when) && !(b.enabled && !b.enabled());
  const rank = (a, b) => compare(a.when, b.when) || b.priority - a.priority || b.order - a.order;
  const best = list => list.reduce((x, y) => (rank(x.b, y.b) <= 0 ? x : y));

  /** problems for `keys` as bound to `id`: invalid | reserved | duplicate | context | prefix. */
  function validate(id, keys, {when} = {}) {
    const problems = [], res = reservedFor(env, cfg.reserved), self = binds.get(id), w = when ?? self?.when;
    // same `when` = the same flag terms (or the very same cell); disjoint = one negates a term of the other
    const sig = x => { const ts = terms(x); return ts ? JSON.stringify(ts.sort()) : x; };
    const disjoint = (a, b) => { const A = terms(a), B = terms(b); return !!A && !!B && A.some(x => B.includes(x[0] === '!' ? x.slice(1) : `!${x}`)); };
    for (const combo of [].concat(keys)) {
      let n, chords;
      try { chords = parseCombo(combo, env); n = chords.map(c => c.canon).join(' '); } catch { problems.push({combo, reason: 'invalid', with: []}); continue; }
      for (const c of chords) if (res[c.canon]) { problems.push({combo, reason: 'reserved', note: res[c.canon], with: []}); break; }
      const dup = [], pre = [], shadow = [];
      for (const b of binds.values()) {
        if (b.id === id) continue;
        for (const {chords: oc} of parsed(b)) {
          const o = oc.map(c => c.canon).join(' ');
          if (o === n) (sig(b.when) === sig(w) ? dup : shadow).push(b.id);
          else if ((o.startsWith(`${n} `) || n.startsWith(`${o} `)) && !disjoint(b.when, w)) pre.push(b.id);
        }
      }
      if (dup.length) problems.push({combo, reason: 'duplicate', with: dup});
      if (shadow.length) problems.push({combo, reason: 'context', with: shadow}); // same key elsewhere is allowed: most specific wins
      if (pre.length) problems.push({combo, reason: 'prefix', with: pre});
    }
    return {ok: !problems.some(p => p.reason !== 'duplicate' && p.reason !== 'context'), problems};
  }

  /* ---- dispatch ---- */
  function eligible(e, origin) {
    const inField = editable(origin), m = eventMods(e);
    const plain = !m.Ctrl && !m.Meta && !m.Alt;
    const activates = plain && origin?.closest?.(ACTIVATES) && (e.key === ' ' || e.key === 'Enter');
    const arrows = plain && origin?.closest?.(ARROWS) && /^Arrow|^Home$|^End$/.test(e.key);
    const blocked = blocking();
    return [...binds.values()].filter(b => live(b) && !(inField && !b.allowInEditable) && !(blocked && !b.inLayer)
      && !(e.repeat && !b.repeat) && !((activates || arrows) && !b.overrideControls));
  }
  const prefixOf = list => list[0].chords.slice(0, depth).map(c => c.canon).join(' ');
  const describe = (c, from) => ({id: c.b.id, label: c.b.label, keys: fmt(c.combo), next: c.combo.trim().split(/\s+/).slice(from).join(' ')});

  function arm(list) {
    clearT(timer);
    if (Number.isFinite(cfg.sequenceTimeout) && cfg.sequenceTimeout <= MAX_TIMER) timer = setT(() => reset(), cfg.sequenceTimeout);
    fire('pending', {depth, prefix: prefixOf(list), candidates: list.map(c => describe(c, depth))});
  }
  function reset(deadEnd) {
    if (!pending) return;
    pending = null; depth = 0; clearT(timer);
    fire('pending', deadEnd != null ? {deadEnd: true, prefix: deadEnd} : null);
  }
  function run(c, e) {
    e.preventDefault(); reset();
    try { c.b.run(e); } finally { fire('run', {id: c.b.id}); }
  }

  /** The keydown handler. Attached to the document on the first bind(); call it yourself to feed other event sources. */
  function handle(e) {
    const m = eventMods(e), modified = m.Ctrl || m.Meta || m.Alt;
    if (e.defaultPrevented || e.isComposing || e.key === 'Process' || e.keyCode === 229 || (e.key === 'Dead' && !modified)) return;
    if (MODKEYS.has(e.key)) return;
    const origin = originOf(e), sig = canonOf(e, env);
    if (pending) {
      // a sequence never continues inside a field: the key types, the sequence ends
      if (editable(origin)) { reset(); return; }
      const next = pending.filter(c => live(c.b) && c.chords[depth]?.canon === sig);
      if (next.length) {
        const done = next.filter(c => c.chords.length === depth + 1);
        if (done.length) return run(best(done), e);
        e.preventDefault(); pending = next; depth++; arm(next);
        return;
      }
      // dead end: a plain key is swallowed, a modified chord is processed fresh,
      // navigation cancels and keeps its native action, Escape cancels and is swallowed
      reset(prefixOf(pending));
      if (e.key === 'Escape') { e.preventDefault(); return; }
      if (NAV.has(e.key)) return;
      if (!modified) { e.preventDefault(); return; }
    }
    const pool = eligible(e, origin).flatMap(b => parsed(b).map(p => ({b, combo: p.combo, chords: p.chords})));
    const first = pool.filter(c => c.chords[0].canon === sig);
    if (!first.length) return;
    const singles = first.filter(c => c.chords.length === 1);
    if (singles.length) return run(best(singles), e);
    e.preventDefault(); pending = first; depth = 1; arm(first);
  }

  function wire() {
    if (wired || !win.document) return;
    wired = true;
    const doc = win.document, on = (target, type, fn, cap) => { target.addEventListener(type, fn, cap); cleanups.push(() => target.removeEventListener(type, fn, cap)); };
    const cancel = () => reset();
    on(doc, 'keydown', handle);
    // a pending sequence ends on a click, a focus move or a blur, so it cannot complete later in a field
    on(doc, 'pointerdown', cancel, true);
    on(doc, 'click', cancel, true);
    cleanups.push(delegate(doc, {focusin: cancel}, true)); // a move inside a shadow root never reaches doc
    on(win, 'blur', cancel);
    if (!env.layout) win.navigator?.keyboard?.getLayoutMap?.().then(map => { env.layout = map; }).catch(() => {});
  }

  const syncAria = b => {
    if (!b.target) return;
    const v = parsed(b).filter(p => p.chords.length === 1).map(p => aria(p.combo, env));
    v.length ? b.target.setAttribute('aria-keyshortcuts', v.join(' ')) : b.target.removeAttribute('aria-keyshortcuts');
  };
  const entry = b => ({
    id: b.id, label: b.label, group: b.group, priority: b.priority, keys: [...combosOf(b)],
    display: combosOf(b).map(c => { try { return fmt(c); } catch { return c; } }),
    when: b.when, whenLabels: whenLabels(b), live: live(b),
  });

  return Object.defineProperties(t, {
    isMac: {get: () => env.mac},
    /**
     * bind({id, keys, run, label?, group?, when?, whenLabel?, enabled?, priority?, target?, allowInEditable?, inLayer?,
     * repeat?, overrideControls?}) -> unbind. Rebinding an id replaces it. `when` is a Cell<boolean>
     * (context flags and `all`/`any`/`not` from @3sln/ui/context, or any app cell; `whenLabel` names an app cell's chip).
     */
    bind: {value(def) {
      if (DEV && (!def?.id || typeof def.run !== 'function')) throw new TypeError('keys.bind needs {id, run}');
      if (DEV && def.when != null && !isCell(def.when)) throw new TypeError(`keys.bind("${def.id}"): \`when\` takes a Cell<boolean> (ctx.cell('x'), all/any/not from @3sln/ui/context)`);
      const b = {repeat: false, group: 'General', priority: 0, ...def, keys: [].concat(def.keys ?? []), order: ++order};
      if (DEV) {
        const bad = validate(b.id, b.keys, {when: b.when}).problems.filter(p => !['duplicate', 'context'].includes(p.reason));
        if (bad.length) console.warn(`keys.bind("${b.id}"):`, bad.map(p => `${p.combo} ${p.reason}${p.note ? ` (${p.note})` : ''}${p.with.length ? ` with ${p.with.join(',')}` : ''}`).join('; '));
      }
      const was = binds.get(b.id);
      if (was) drop(was);
      if (isCell(b.when)) b.off = b.when.onDirty(onLive);
      binds.set(b.id, b); syncAria(b); wire();
      fire('change');
      return () => { if (binds.get(b.id) === b) { drop(b); binds.delete(b.id); b.target?.removeAttribute('aria-keyshortcuts'); reset(); fire('change'); } };
    }},
    /** User overrides, in memory (persist them yourself). `null` clears. */
    remap: {value(id, keys) {
      keys == null ? overrides.delete(id) : overrides.set(id, [].concat(keys));
      const b = binds.get(id); if (b) syncAria(b);
      reset(); fire('change');
    }},
    validate: {value: validate},
    /** Resolves once the reserved-chord tables `validate` checks against are loaded (the default build loads them on demand). */
    loadReserved: {value: loadReserved},
    /** configure({sequenceTimeout, layers, reserved}) -> the current settings. sequenceTimeout may be Infinity. */
    configure: {value(o = {}) {
      if ('sequenceTimeout' in o) {
        const v = o.sequenceTimeout;
        if (DEV && (typeof v !== 'number' || Number.isNaN(v) || v < 0)) throw new RangeError('sequenceTimeout must be a number >= 0 (Infinity waits for ever)');
        cfg.sequenceTimeout = v;
        if (pending) arm(pending);
      }
      if ('layers' in o) blocker = o.layers;
      if (o.reserved) cfg.reserved = {...o.reserved};
      return {...cfg};
    }},
    /** Ends a pending sequence. No key event is synthesised. */
    cancel: {value: () => reset()},
    pending: {get: () => !!pending},
    list: {value: () => [...binds.values()].map(entry)},
    /** The effective combos of a binding (remaps applied), without evaluating any `when`. */
    keysOf: {value: id => { const b = binds.get(id); return b ? [...combosOf(b)] : [...(overrides.get(id) ?? [])]; }},
    /** candidates({mods:['Alt'] | prefix:'g', inField}) -> the live winner per key that could follow the partial input. */
    candidates: {value({mods, prefix, inField = false} = {}) {
      const want = mods ? new Set([...mods].map(m => (m === 'Mod' ? (env.mac ? 'Meta' : 'Ctrl') : ({Control: 'Ctrl', Option: 'Alt', Cmd: 'Meta'})[m] ?? m))) : null;
      const pre = prefix != null ? normalize(prefix, env) : null, n = pre?.split(' ').length, blocked = blocking();
      const byKey = new Map();
      for (const b of binds.values()) {
        if (!live(b) || (inField && !b.allowInEditable) || (blocked && !b.inLayer)) continue;
        for (const {combo, chords} of parsed(b)) {
          let item;
          if (pre != null) {
            if (chords.length > n && chords.slice(0, n).map(c => c.canon).join(' ') === pre) item = {k: chords[n].canon, c: describe({b, combo}, n)};
          } else if (want && chords.length === 1 && chords[0].mods.size === want.size && [...want].every(m => chords[0].mods.has(m))) {
            item = {k: chords[0].canon, c: {...describe({b, combo}, 1), key: chords[0].key}};
          }
          if (!item) continue;
          const prev = byKey.get(item.k);
          if (!prev || rank(b, prev.b) < 0) byKey.set(item.k, {b, c: item.c});
        }
      }
      return [...byKey.values()].map(x => x.c);
    }},
    /** Feed a keydown yourself (another document, a custom event source). */
    handle: {value: handle},
    identify: {value: e => identify(e, env)},
    keyOf: {value: e => keyOf(e, env)},
    normalize: {value: combo => normalize(combo, env)},
    /**
     * format(combo, {t}): ⇧⌘P on Mac, 'Ctrl+Shift+P' elsewhere. Word forms (Shift, Space, then…) are
     * translated in the document's language (scope `x3ui.keymap`); pass `t` for an element's own locale.
     */
    format: {value: fmt},
    formatAria: {value: (v, opts) => formatAria(v, env, {...tw, ...opts})},
    reserved: {get: () => reservedFor(env, cfg.reserved)},
    mods: {value: MODS},
    /** Remove every listener and binding. */
    dispose: {value() { reset(); cleanups.splice(0).forEach(f => f()); binds.forEach(drop); binds.clear(); overrides.clear(); wired = false; }, writable: true}, // writable: the driver seam wraps it
  });
}

/**
 * The keys driver for `ui`: `createKeys`'s API for its window, paused by `ui.layers`. Options:
 * `platform`, `layout`.
 */
export const install = (ui, options = {}) => single('keys', ui, options, () => createKeys({...options, window: ui.win, layers: ui.layers}));

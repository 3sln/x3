// `ui.bindings`, the key bindings: the keyboard registry. Identity (keys-identity.js) is pure; this is the
// dispatcher on top of it: binding records `{id?, keys, run | command, args?, when?}` (many per command;
// `when` is a Cell<boolean>, usually from UI flags; a command record without one uses its command's),
// sequences, guards (editable, IME, repeat, activatable controls, blocking layers) and the events
// that nook-style hint UIs listen to. Nothing touches the DOM until the first bind().
// `install(document)` makes one per document, paused by `ui.layers`.
import {i18n} from './i18n.js';
import {delegate} from './delegate.js';
import {isCell} from '../internal/cells.js';
import {holds, compare, terms, chips} from './flags.js';
import {reserved as reservedFor, loadReserved} from './reserved.js';
import {
  MODS, aria, canonOf, eventMods, format, formatAria, identify, isMac, keyOf, normalize, parseCombo,
} from './keys-identity.js';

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
 *    `overLayers` bindings run. Can be set later with `configure({layers})`;
 *  - `layout`: anything with `get(code)` (default `navigator.keyboard.getLayoutMap()`, when it exists).
 */
export function createKeys({dev = false, window: win = globalThis, layers = null, platform, layout = null, timers = null} = {}) {
  const setT = (fn, ms) => (timers?.setTimeout ?? win.setTimeout.bind(win))(fn, ms), clearT = id => (timers?.clearTimeout ?? win.clearTimeout?.bind(win))?.(id);
  const t = new EventTarget();
  const binds = new Map(), overrides = new Map(), ovOffs = new Map(), table = new Set();
  const ready = dev && loadReserved();
  const cfg = {sequenceTimeout: 1500, reserved: {}};
  let away = null, order = 0, pending = null, depth = 0, timer = 0, wired = false, liveSoon = false, mac = null, blocker = layers, src = null, srcOff = null;
  const cleanups = [];
  const env = {
    get mac() { return mac ??= typeof platform === 'boolean' ? platform : isMac(typeof platform === 'string' ? {platform} : win.navigator); },
    layout,
  };
  // key names (Shift, Space, then…) in the document's language unless the caller passes its own `t`
  const tw = {t: w => i18n.for(win.document?.documentElement, 'x3.keymap')(w)};
  const fmt = (combo, o) => format(combo, env, {...tw, ...o});
  const fire = (type, detail) => {
    t.dispatchEvent(new CustomEvent(type, {detail}));
    if (type === 'change' || type === 'live') for (const fn of [...table]) { try { fn(); } catch (e) { console.error(e); } }
  };
  // a binding's when-clause cell moved: one `live` per microtask burst
  const onLive = () => { if (!liveSoon) { liveSoon = true; queueMicrotask(() => { liveSoon = false; fire('live'); }); } };
  const drop = b => { b.off?.(); b.off = null; };
  const blocking = () => !!(typeof blocker === 'function' ? blocker() : blocker?.blocking);

  /* ---- records ---- */
  // a command record reads label, group, availability and (unless it has its own) `when` from the command source
  const argsOf = b => overrides.get(b.id)?.args ?? b.args; // a user's value for an app record, else the record's own
  const info = b => (b.command ? src?.info(b.command, argsOf(b)) ?? null : null);
  const own = b => (overrides.get(b.id)?.when !== undefined ? 'user' : b.when !== undefined ? 'record' : null);
  const whenOf = b => { const o = overrides.get(b.id)?.when; return o !== undefined ? o : b.when !== undefined ? b.when : info(b)?.when; };
  const opt = (b, k) => b[k] ?? info(b)?.[k];
  const pri = b => opt(b, 'priority') ?? 0;
  const labelOf = (b, i = info(b)) => (i ? (i.arg != null ? `${i.label}: ${i.arg}` : i.label) : b.label);
  const whenLabels = b => { const wl = own(b) ? b.whenLabel : opt(b, 'whenLabel'); return [...chips(whenOf(b)).map(c => c.label), ...(wl ? [wl] : [])]; };
  const combosOf = b => overrides.get(b.id)?.keys ?? b.keys;
  function parsed(b) {
    const src = combosOf(b), key = src.join('\0');
    if (b.cache?.key === key && b.cache.mac === env.mac) return b.cache.list;
    const list = [];
    for (const combo of src) {
      try { list.push({combo, chords: parseCombo(combo, env)}); }
      catch (err) { if (dev) console.warn(`keys: "${b.id}" ignores "${combo}": ${err.message}`); }
    }
    b.cache = {key, mac: env.mac, list};
    return list;
  }
  const live = b => (!b.command || !!info(b)?.enabled) && holds(whenOf(b)) && !(b.enabled && !b.enabled());
  const rank = (a, b) => compare(whenOf(a), whenOf(b)) || pri(b) - pri(a) || b.order - a.order;
  const best = list => list.reduce((x, y) => (rank(x.b, y.b) <= 0 ? x : y));

  /** problems for `keys` as bound to `id`: invalid | reserved | duplicate | context | prefix. */
  function validate(id, keys, {when} = {}) {
    const problems = [], res = reservedFor(env, cfg.reserved), self = binds.get(id), w = when ?? (self && whenOf(self));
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
          if (o === n) (sig(whenOf(b)) === sig(w) ? dup : shadow).push(b.id);
          else if ((o.startsWith(`${n} `) || n.startsWith(`${o} `)) && !disjoint(whenOf(b), w)) pre.push(b.id);
        }
      }
      if (dup.length) problems.push({combo, reason: 'duplicate', with: dup});
      if (shadow.length) problems.push({combo, reason: 'context', with: shadow}); // same key elsewhere is allowed: most specific wins
      if (pre.length) problems.push({combo, reason: 'prefix', with: pre});
    }
    return {ok: !problems.some(p => p.reason !== 'duplicate' && p.reason !== 'context'), problems};
  }

  /* ---- dispatch ---- */
  // a focused element that scrolls on the key's axis keeps its arrows, Page, Home, End and Space
  function scrolls(el, k) {
    if (!el?.clientWidth || el === win.document.body || el === win.document.documentElement) return false;
    const cs = win.getComputedStyle(el), can = (o, a, c) => /auto|scroll/.test(o) && a > c + 1;
    const x = can(cs.overflowX, el.scrollWidth, el.clientWidth), y = can(cs.overflowY, el.scrollHeight, el.clientHeight);
    return /Left|Right/.test(k) ? x : /Up|Down|Page|^ $/.test(k) ? y : /Home|End/.test(k) && (x || y);
  }
  function eligible(e, origin) {
    const inField = editable(origin), m = eventMods(e);
    const plain = !m.Ctrl && !m.Meta && !m.Alt;
    const activates = plain && origin?.closest?.(ACTIVATES) && (e.key === ' ' || e.key === 'Enter');
    const arrows = plain && ((origin?.closest?.(ARROWS) && /^Arrow|^Home$|^End$/.test(e.key)) || (/^(Arrow|Page|Home|End| )/.test(e.key) && scrolls(origin, e.key)));
    const blocked = blocking();
    // a letter typed while a popover has the focus is meant for the popover: the page's commands leave it, their chords still work
    const typed = plain && e.key.length === 1 && blocker?.all?.some(l => !l.passive && !l.modal && within(l, origin));
    return [...binds.values()].filter(b => live(b) && !closed(b) && !(inField && !opt(b, 'allowInEditable')) && !(blocked && !overLayers(b)) && !(typed && b.command && !b.overLayers && !info(b)?.inLayer)
      && !(e.repeat && !opt(b, 'repeat')) && !((activates || arrows) && !opt(b, 'overrideControls')));
  }
  const prefixOf = list => list[0].chords.slice(0, depth).map(c => c.canon).join(' ');
  const closed = b => b.target && blocker?.inClosed?.(b.target);
  const within = (l, n) => { for (; n; n = n.parentNode || n.host) if (n === l.el || n === l.container) return true; return false; };
  const held = b => b.target && blocker?.all?.slice(Math.max(0, blocker.all.findLastIndex(e => e.modal || !e.passive)))
    .some(l => within(l, b.target));
  const overLayers = b => b.overLayers ?? (!!b.command || held(b)); // a command's own availability knows its layer
  const describe = (c, from) => ({id: c.b.id, command: c.b.command ?? null, label: labelOf(c.b), keys: fmt(c.combo), next: c.combo.trim().split(/\s+/).slice(from).join(' ')});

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
    const from = originOf(e);
    try { c.b.command ? src?.run(c.b.command, argsOf(c.b), e) : c.b.run(e); } finally { fire('run', {id: c.b.id}); }
    // the key moved focus into a page field (`/` to search): Escape there comes back (handle)
    const to = originOf({target: win.document?.activeElement});
    if (to !== from && editable(to) && !blocker?.contains?.(to)) { leave(); away = [to, from]; to.addEventListener('focusout', leave); }
  }
  // focus left the field: a later visit (a click, Tab) is an ordinary one, and Escape there is the field's own
  const leave = () => { away?.[0].removeEventListener('focusout', leave); away = null; };

  /** The keydown handler. Attached to the document on the first bind(); call it yourself to feed other event sources. */
  function handle(e) {
    const m = eventMods(e), modified = m.Ctrl || m.Meta || m.Alt;
    if (e.defaultPrevented || e.isComposing || e.key === 'Process' || e.keyCode === 229 || (e.key === 'Dead' && !modified)) return;
    if (MODKEYS.has(e.key)) return;
    const origin = originOf(e), sig = canonOf(e, env);
    // in the field a key focused, Escape clears a typed input first; the next one (or the first, when it is empty) leaves
    // the field for where the key was pressed (or blurs it), so the page's letter keys work again
    if (e.key === 'Escape' && away && away[0] === origin) {
      const [to, from] = away;
      e.preventDefault();
      if (to.value && to.localName === 'input') return void (to.value = '', to.dispatchEvent(new win.Event('input', {bubbles: true})));
      leave(); from?.focus();
      if (to.matches(':focus')) to.blur();
      return;
    }
    if (pending) {
      // Escape ends the sequence quietly and is consumed (the capture listener below gets there before the page's own handlers)
      if (e.key === 'Escape' && !modified) { reset(); e.preventDefault(); return; }
      // a sequence never continues inside a field: the key types, the sequence ends
      if (editable(origin)) { reset(); return; }
      const next = pending.filter(c => live(c.b) && c.chords[depth]?.canon === sig);
      if (next.length) {
        const done = next.filter(c => c.chords.length === depth + 1);
        if (done.length) return run(best(done), e);
        e.preventDefault(); pending = next; depth++; arm(next);
        return;
      }
      // dead end: only a plain unbound key says so (and is swallowed); navigation ends the sequence quietly and keeps
      // its native action, and a modified chord ends it quietly and is processed fresh
      if (NAV.has(e.key) || modified) reset(); else { reset(prefixOf(pending)); e.preventDefault(); return; }
      if (!modified) return;
    }
    // Escape is the overlays' first (each consumes the one that closes it): a binding gets it only with nothing open
    if (e.key === 'Escape' && blocker?.all?.some(l => !l.passive)) return;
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
    on(doc, 'keydown', e => { if (pending && e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); handle(e); } }, true);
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
  const entry = b => {
    const i = info(b);
    return {
      id: b.id, command: b.command ?? null, args: argsOf(b), arg: i?.arg ?? null, label: labelOf(b, i), group: b.group ?? i?.group ?? String(tw.t('General')),
      priority: pri(b), keys: [...combosOf(b)], display: combosOf(b).map(c => { try { return fmt(c); } catch { return c; } }),
      when: whenOf(b), base: b.when !== undefined ? b.when : i?.when, own: own(b), whenLabels: whenLabels(b), live: live(b),
      user: !!b.user, custom: !!b.user || overrides.has(b.id),
    };
  };
  const plain = (b, name) => (b.command ?? b.id) === name && argsOf(b) === undefined;

  return Object.defineProperties(t, {
    isMac: {get: () => env.mac},
    /**
     * bind(record) -> unbind. A record is {id?, keys, run | command, args?, when?, whenLabel?, label?, group?, enabled?,
     * priority?, target?, allowInEditable?, overLayers?, repeat?, overrideControls?, user?}. Rebinding an id replaces it.
     * `when` is a Cell<boolean> (UI flags and `all`/`any`/`not` from @3sln/x3, or any app cell;
     * `whenLabel` names an app cell's chip). A `command` record runs that command with `args` through the command
     * source (`ui.commands`) and reads its label, group, availability and, without its own, its `when`.
     */
    bind: {value(def) {
      if (typeof def?.run !== 'function' && !def?.command) throw new TypeError('keys.bind needs {run} or {command}');
      if (def.when != null && !isCell(def.when)) throw new TypeError(`keys.bind("${def.id}"): \`when\` takes a Cell<boolean>`);
      const b = {...def, id: def.id ?? `${def.command ?? ''}#${order + 1}`, keys: [].concat(def.keys ?? []), order: ++order};
      if (dev) ready.then(() => {
        const bad = validate(b.id, b.keys, {when: whenOf(b)}).problems.filter(p => !['duplicate', 'context'].includes(p.reason));
        if (bad.length) console.warn(`keys.bind("${b.id}"):`, bad.map(p => `${p.combo} ${p.reason}${p.note ? ` (${p.note})` : ''}${p.with.length ? ` with ${p.with.join(',')}` : ''}`).join('; '));
      });
      const was = binds.get(b.id);
      if (was) drop(was);
      if (isCell(b.when)) b.off = b.when.onDirty(onLive);
      binds.set(b.id, b); syncAria(b); wire();
      fire('change');
      return () => { if (binds.get(b.id) === b) { drop(b); binds.delete(b.id); b.target?.removeAttribute('aria-keyshortcuts'); reset(); fire('change'); } };
    }},
    /**
     * A user override of record `id`, in memory (the keymap persists them): keys (string or array), or
     * `{keys?, when?, args?}` (`when` a Cell<boolean>; leave a field out to keep the record's own). `null` clears.
     */
    remap: {value(id, v) {
      ovOffs.get(id)?.(); ovOffs.delete(id);
      if (v == null) overrides.delete(id);
      else {
        const p = typeof v === 'string' || Array.isArray(v) ? {keys: v} : {...v};
        if (p.keys != null) p.keys = [].concat(p.keys); else delete p.keys;
        if (isCell(p.when)) ovOffs.set(id, p.when.onDirty(onLive));
        overrides.set(id, p);
      }
      const b = binds.get(id); if (b) syncAria(b);
      reset(); fire('change');
    }},
    /**
     * The command source `command` records run through: {info(name, args) -> {label, arg, group, when, whenLabel,
     * enabled, priority, repeat, allowInEditable, overrideControls} | null, run(name, args, event), subscribe(fn) -> off}.
     * `ui.commands` provides itself. Returns a function that removes it.
     */
    provide: {value(p) {
      srcOff?.(); src = p; srcOff = p.subscribe?.(onLive);
      fire('change');
      return () => { if (src === p) { srcOff?.(); src = srcOff = null; fire('change'); } };
    }},
    /** The binding table (`list()`) as a Cell: dirty when a record, a remap, a `when` or a command's state moves. */
    bindings: {value: {onDirty: fn => { table.add(fn); return () => table.delete(fn); }, getValue: () => t.list(), hasValue: () => true}},
    validate: {value: validate},
    /** Loads the reserved-chord tables `validate` checks against, on demand (a dev install loads them at once). */
    loadReserved: {value: loadReserved},
    /** configure({sequenceTimeout, layers, reserved}) -> the current settings. sequenceTimeout may be Infinity. */
    configure: {value(o = {}) {
      if ('sequenceTimeout' in o) {
        const v = o.sequenceTimeout;
        if (typeof v !== 'number' || Number.isNaN(v) || v < 0) throw new RangeError('sequenceTimeout must be a number >= 0');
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
    /** Every record as an entry; `{command}` keeps that command's. */
    list: {value: ({command} = {}) => [...binds.values()].filter(b => command == null || b.command === command).map(entry)},
    /**
     * The effective combos (remaps applied) that run command or record `name` as it is (records with `args` left
     * out), without evaluating any `when`.
     */
    keysOf: {value: name => { const bs = [...binds.values()].filter(b => plain(b, name)); return bs.length ? bs.flatMap(combosOf) : [...(overrides.get(name)?.keys ?? [])]; }},
    /** candidates({mods:['Alt'] | prefix:'g', inField}) -> the live winner per key that could follow the partial input. */
    candidates: {value({mods, prefix, inField = false} = {}) {
      const want = mods ? new Set([...mods].map(m => (m === 'Mod' ? (env.mac ? 'Meta' : 'Ctrl') : ({Control: 'Ctrl', Option: 'Alt', Cmd: 'Meta'})[m] ?? m))) : null;
      const pre = prefix != null ? normalize(prefix, env) : null, n = pre?.split(' ').length, blocked = blocking();
      const byKey = new Map();
      for (const b of binds.values()) {
        if (!live(b) || closed(b) || (inField && !opt(b, 'allowInEditable')) || (blocked && !overLayers(b))) continue;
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
     * translated in the document's language (scope `x3.keymap`); pass `t` for an element's own locale.
     */
    format: {value: fmt},
    formatAria: {value: (v, opts) => formatAria(v, env, {...tw, ...opts})},
    reserved: {get: () => reservedFor(env, cfg.reserved)},
    mods: {value: MODS},
    /** Remove every listener and binding. */
    dispose: {value() {
      reset(); leave(); cleanups.splice(0).forEach(f => f()); binds.forEach(drop); binds.clear(); overrides.clear();
      ovOffs.forEach(f => f()); ovOffs.clear(); srcOff?.(); src = null; wired = false;
    }},
  });
}

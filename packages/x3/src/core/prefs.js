// `ui.prefs`, the preferences registry over stores, DOM-free (the field schema and the stores are passed in). A preference
// is a value the person chooses; its `scope` is a token naming the store it lives in (the library reads nothing into it).
//
//   prefs.define({id, label, type, default, group?, description?, keywords?, icon?, options?, min?, max?, step?,
//                 format?, scope?, link?, when?, listed?, quick?, control?}) -> disposer
//   prefs.cell(id)    a Cell of the value: the stored value, else the default (no value only while undefined)
//   prefs.status(id)  a Cell of {state: 'ready' | 'pending' | 'error', reason?}
//   prefs.set(id, v)  -> Promise<{ok, error?}>   (never rejects; a failed write shows in status and fires `error`)
//   prefs.reset(id?)  back to the default (every defined preference without an id)
//   prefs.changed(id) whether the value differs from the default
//   prefs.configure({stores, scope, link})   the stores by scope token, the default scope, the default link
//
// Defining an id again stacks: the newest definition is live, disposing it brings the previous one back.
import {DEV} from '#dev';
import {isCell, ready, listeners} from '../internal/cells.js';
import {createSchema, read} from './fields.js';

const NONE = Symbol('none');
const READY = Object.freeze({state: 'ready'}), PENDING = Object.freeze({state: 'pending'});
const reason = e => String(e?.message ?? e ?? 'failed');

/**
 * `{fields, local?, stores: {[scope]: store}, scope?, link?(def) -> link, go(link), group?}` -> the prefs API (an EventTarget:
 * `change` when any value, status or `when` moves, batched per microtask; `registry` on define/dispose; `error`).
 * A preference without a `scope` uses `scope`, else the only store when there is exactly one; one without a `group`
 * is in `group` (a label or a cell, default `General`). `configure` changes the stores, the default scope and the
 * default link later; defined preferences follow (their values are read from the store they now live in).
 */
export function createPrefs({fields = createSchema(), local = null, stores = local ? {local} : {}, scope = null, link = null, go = () => {}, group = 'General'} = {}) {
  const t = new EventTarget();
  let tokens, fallback;
  const defs = new Map(), ents = new Map(), own = new WeakMap(); // own: a definition -> the scope it named (undefined: the default)
  const known = (d, at) => { if (DEV && !stores[d.scope]) throw new TypeError(`${at}(${d.id}): ${d.scope == null ? 'no `scope`, and no default (configure a `scope`, or give one store)' : `scope ${JSON.stringify(d.scope)} has no store (stores: ${tokens.join(', ')})`}`); };
  /** Stores by token (or `local => stores` given the built-in local store), the default scope, the default link. */
  function configure(o = {}) {
    if (o.stores) stores = typeof o.stores === 'function' ? o.stores(local) : {...o.stores};
    if ('scope' in o) scope = o.scope;
    if ('link' in o) link = o.link;
    tokens = Object.keys(stores);
    fallback = scope ?? (tokens.length === 1 ? tokens[0] : null);
    if (DEV && scope != null && !stores[scope]) throw new TypeError(`@3sln/x3 prefs: the default scope ${JSON.stringify(scope)} has no store (stores: ${tokens.join(', ')})`);
    for (const s of defs.values()) for (const d of s) { d.scope = own.get(d) ?? fallback; known(d, 'prefs.configure'); }
    for (const id of defs.keys()) retop(id, true);
    if (defs.size) changed();
  }
  let queued = false;
  const emit = (type, detail) => t.dispatchEvent(Object.assign(new Event(type), {detail}));
  const changed = () => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; emit('change'); }); } };
  const top = id => defs.get(id)?.at(-1) ?? null;
  const storeOf = d => stores[d.scope] ?? stores[fallback] ?? stores[tokens[0]];
  const dflt = d => read(d.default);

  function ent(id) {
    let e = ents.get(id);
    if (e) return e;
    const v = listeners(), st = listeners();
    e = {id, d: null, pend: NONE, werr: null, tok: 0, sc: null, offs: [], err: null};
    e.notify = () => { v.notify(); st.notify(); changed(); };
    e.cell = {onDirty: v.add, getValue: () => valueOf(e), hasValue: () => !!top(id)};
    e.status = {onDirty: st.add, getValue: () => statusOf(e), hasValue: () => true};
    ents.set(id, e);
    return e;
  }
  function valueOf(e) {
    const d = top(e.id);
    if (!d) return undefined;
    if (e.pend !== NONE) return e.pend;
    let v;
    try { if (ready(e.sc)) v = e.sc.getValue(); } catch { v = undefined; }
    return v !== undefined && !fields.validate(d, v) ? v : dflt(d); // nothing stored, still loading, failed, or no longer valid
  }
  function statusOf(e) {
    if (e.pend !== NONE) return PENDING;
    let why = e.werr;
    if (why == null && e.sc) { try { if (!ready(e.sc)) return PENDING; } catch (err) { why = reason(err); } }
    if (why == null) return READY;
    return e.err?.reason === why ? e.err : (e.err = Object.freeze({state: 'error', reason: why}));
  }

  // The live definition of an id changed (or its store did): follow its store cell (and its default and `when` cells).
  function retop(id, moved) {
    const e = ent(id), d = top(id);
    if (e.d === d && !moved) return;
    e.offs.splice(0).forEach(f => f());
    e.d = d; e.sc = null;
    if (d) {
      e.sc = storeOf(d).cell(id);
      e.offs.push(e.sc.onDirty(e.notify));
      for (const c of [d.default, d.when]) if (isCell(c)) e.offs.push(c.onDirty(c === d.when ? changed : e.notify));
    }
    e.notify();
  }

  function norm(def) {
    const d = {...def, group: def.group ?? group, scope: def.scope ?? fallback, listed: def.listed !== false, keywords: [].concat(def.keywords ?? [])};
    if (DEV && ('persist' in def || 'command' in def)) throw new TypeError(`prefs.define(${d.id}): \`${'persist' in def ? 'persist' : 'command'}\` is gone: ${'persist' in def ? 'a preference names its store with `scope`' : 'a preference is not a command; register a command that sets it'}`);
    known(d, 'prefs.define');
    own.set(d, def.scope);
    return fields.check(d);
  }

  const visible = d => d.listed && (!d.when || !!read(d.when));
  const api = {
    configure,
    /** The store preference `id` lives in, or null. */
    storeOf: id => (top(id) ? storeOf(top(id)) : null),
    /** Define preferences (one or a list). Returns a disposer; the same id stacks. */
    define(list) {
      const arr = [].concat(list).map(norm);
      for (const d of arr) { (defs.get(d.id) ?? defs.set(d.id, []).get(d.id)).push(d); retop(d.id); }
      emit('registry');
      let on = true;
      return () => {
        if (!on) return;
        on = false;
        for (const d of arr) {
          const s = defs.get(d.id), i = s?.indexOf(d) ?? -1;
          if (i < 0) continue;
          s.splice(i, 1);
          if (!s.length) defs.delete(d.id);
          retop(d.id);
        }
        emit('registry');
      };
    },
    /** The value of `id` as a Cell (stable per id). It has a value once the preference is defined. */
    cell: id => ent(id).cell,
    /** The save state of `id` as a Cell of `{state: 'ready' | 'pending' | 'error', reason?}`. */
    status: id => ent(id).status,
    /** The live definition of `id`, or null. */
    field: top,
    /** Listed preferences whose `when` holds, in definition order (`{all: true}`: every defined one). */
    list: ({all = false} = {}) => [...defs.values()].map(s => s.at(-1)).filter(d => all || visible(d)),
    /**
     * Store `value` for `id` (undefined: back to the default). The cell shows the new value at once; with an
     * async store the status is pending until the write settles, and a failed write reverts and shows the error.
     */
    set(id, value) {
      const d = top(id), bad = !d ? 'not defined' : value !== undefined && fields.validate(d, value);
      if (bad) {
        if (DEV) throw new TypeError(`prefs.set(${JSON.stringify(id)}): ${bad === 'not defined' ? bad : `${JSON.stringify(value)} is ${bad}`}`);
        return Promise.resolve({ok: false, error: bad});
      }
      const e = ent(id), tok = ++e.tok;
      const done = err => {
        if (tok === e.tok) { e.pend = NONE; e.werr = err ? reason(err) : null; e.notify(); }
        if (err) emit('error', {id, error: err});
        return err ? {ok: false, error: err} : {ok: true};
      };
      e.pend = value === undefined ? dflt(d) : value;
      e.werr = null;
      let r;
      try { r = storeOf(d).set(id, value); } catch (err) { return Promise.resolve(done(err)); }
      if (typeof r?.then !== 'function') return Promise.resolve(done());
      e.notify(); // pending
      return r.then(() => done(), done);
    },
    /** Back to the default: one preference, or every defined one. */
    reset: id => Promise.all((id ? [id] : [...defs.keys()]).map(i => api.set(i, undefined))),
    /** Whether the value of `id` differs from its default. */
    changed(id) {
      const d = top(id);
      return !!d && JSON.stringify(valueOf(ent(id))) !== JSON.stringify(dflt(d));
    },
    /** Where `id` lives in the app's own preferences UI: an href or `{command, args}`, or null. */
    link(id) {
      const d = top(id);
      return d ? ('link' in d ? d.link : link?.(d)) ?? null : null;
    },
    /** Follow `id`'s link. Returns whether there was one. */
    open(id) {
      const l = api.link(id);
      if (l) go(l);
      return !!l;
    },
    dispose() {
      for (const id of [...defs.keys()]) { defs.delete(id); retop(id); }
      ents.clear();
    },
  };
  configure();
  Object.defineProperties(t, {
    /** The stores by scope token, and the scope a preference without one uses. */
    stores: {get: () => stores},
    scope: {get: () => fallback},
  });
  return Object.assign(t, api);
}

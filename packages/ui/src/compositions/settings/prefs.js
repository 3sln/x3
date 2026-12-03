// The settings registry over stores, DOM-free (the fields driver, commands and stores are passed in).
//
//   prefs.define({id, label, type, default, group?, description?, keywords?, icon?, options?, min?, max?, step?,
//                 format?, persist?: 'local' | 'synced', link?, when?, listed?, command?, control?}) -> disposer
//   prefs.cell(id)    a Cell of the value: the stored value, else the default (no value only while undefined)
//   prefs.status(id)  a Cell of {state: 'ready' | 'pending' | 'error', reason?}
//   prefs.set(id, v)  -> Promise<{ok, error?}>   (never rejects; a failed write shows in status and fires `error`)
//   prefs.reset(id?)  back to the default (every defined setting without an id)
//   prefs.changed(id) whether the value differs from the default
//
// Defining an id again stacks: the newest definition is live, disposing it brings the previous one back.
import {DEV} from '#dev';
import {isCell, ready} from '../../internal/cells.js';

const NONE = Symbol('none');
const READY = Object.freeze({state: 'ready'}), PENDING = Object.freeze({state: 'pending'});
const KINDS = ['toggle', 'choice', 'range'];
const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };
const safe = fn => { try { fn(); } catch (e) { console.error(e); } };
const add = (set, fn) => { set.add(fn); let on = true; return () => { if (on) { on = false; set.delete(fn); } }; };
const reason = e => String(e?.message ?? e ?? 'failed');

/**
 * `{fields, commands?, stores: {local, synced?}, link?(def) -> link, go(link)}` -> the prefs API (an EventTarget:
 * `change` when any value, status or `when` moves, batched per microtask; `registry` on define/dispose; `error`).
 */
export function createPrefs({fields, commands = null, stores, link = null, go = () => {}}) {
  const t = new EventTarget();
  const {local, synced = null} = stores;
  const defs = new Map(), ents = new Map();
  let queued = false;
  const emit = (type, detail) => t.dispatchEvent(Object.assign(new Event(type), {detail}));
  const changed = () => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; emit('change'); }); } };
  const top = id => defs.get(id)?.at(-1) ?? null;
  const storeOf = d => (d.persist === 'synced' && synced) || local;
  const dflt = d => read(d.default);

  function ent(id) {
    let e = ents.get(id);
    if (e) return e;
    const fns = new Set(), sfns = new Set();
    e = {id, d: null, pend: NONE, werr: null, tok: 0, sc: null, offs: [], err: null};
    e.notify = () => { for (const f of [...fns]) safe(f); for (const f of [...sfns]) safe(f); changed(); };
    e.cell = {onDirty: fn => add(fns, fn), getValue: () => valueOf(e), hasValue: () => !!top(id)};
    e.status = {onDirty: fn => add(sfns, fn), getValue: () => statusOf(e), hasValue: () => true};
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

  // The live definition of an id changed: follow its store cell (and its default and `when` cells) and its command.
  function retop(id) {
    const e = ent(id), d = top(id);
    if (e.d === d) return;
    e.offs.splice(0).forEach(f => f());
    e.d = d; e.sc = null;
    if (d) {
      e.sc = storeOf(d).cell(id);
      e.offs.push(e.sc.onDirty(e.notify));
      for (const c of [d.default, d.when]) if (isCell(c)) e.offs.push(c.onDirty(c === d.when ? changed : e.notify));
      if (commands && d.listed && d.command !== false && KINDS.includes(d.type)) {
        e.offs.push(commands.register({
          name: id, kind: d.type, label: d.label, description: d.description, group: d.group, icon: d.icon, aliases: d.keywords,
          options: d.options, min: d.min, max: d.max, step: d.step, format: d.format, when: d.when,
          value: e.cell, run: v => api.set(id, v), ...d.command,
        }));
      }
    }
    e.notify();
  }

  function norm(def) {
    const d = {...def, group: def.group ?? 'General', persist: def.persist ?? 'local', listed: def.listed !== false, keywords: [].concat(def.keywords ?? [])};
    if (DEV && d.persist !== 'local' && d.persist !== 'synced') throw new TypeError(`settings.define(${d.id}): persist is 'local' or 'synced'`);
    if (DEV && d.persist === 'synced' && !synced) console.warn(`@3sln/ui/settings: ${d.id} is persist: 'synced' but install() has no stores.synced: it is kept on this device only`);
    return fields.check(d);
  }

  const visible = d => d.listed && (!d.when || !!read(d.when));
  const api = {
    fields, commands,
    stores: {local, synced},
    /** Define settings (one or a list). Returns a disposer; the same id stacks. */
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
    /** The value of `id` as a Cell (stable per id). It has a value once the setting is defined. */
    cell: id => ent(id).cell,
    /** The save state of `id` as a Cell of `{state: 'ready' | 'pending' | 'error', reason?}`. */
    status: id => ent(id).status,
    /** The live definition of `id`, or null. */
    field: top,
    /** Listed settings whose `when` holds, in definition order (`{all: true}`: every defined one). */
    list: ({all = false} = {}) => [...defs.values()].map(s => s.at(-1)).filter(d => all || visible(d)),
    /**
     * Store `value` for `id` (undefined: back to the default). The cell shows the new value at once; with an
     * async store the status is pending until the write settles, and a failed write reverts and shows the error.
     */
    set(id, value) {
      const d = top(id), bad = !d ? 'not defined' : value !== undefined && fields.validate(d, value);
      if (bad) {
        if (DEV) throw new TypeError(`settings.set(${JSON.stringify(id)}): ${bad === 'not defined' ? bad : `${JSON.stringify(value)} is ${bad}`}`);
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
    /** Back to the default: one setting, or every defined one. */
    reset: id => Promise.all((id ? [id] : [...defs.keys()]).map(i => api.set(i, undefined))),
    /** Whether the value of `id` differs from its default. */
    changed(id) {
      const d = top(id);
      return !!d && JSON.stringify(valueOf(ent(id))) !== JSON.stringify(dflt(d));
    },
    /** Where `id` lives in the app's own settings UI: an href or `{command, args}`, or null. */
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
  return Object.assign(t, api);
}

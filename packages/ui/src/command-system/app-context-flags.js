// @3sln/ui/app-context-flags: named, labelled UI flags that `when` clauses on keys and commands read.
// `install(ui)` returns the flags driver for that document (one per ui). Every flag is a cell
// (`flags.cell(id)`, one per id); a manual flag may follow an app cell (`flags.set(id, cell)`). Flag
// cells notify at once (so memoised combinators never read stale), and only when their value moved.
// A `when` is data, not text: a Cell<boolean>, usually built with `all`, `any` and `not` over flag
// cells. Those cells carry their structure (`expr`), so weights, conflicts and chips still work.
// Three sources and no global observers: focus (one capture focusin/focusout pair per
// document and per shadow root focus has entered, decided from composedPath), visibility (one
// IntersectionObserver per tracked element) and manual flags. Nothing touches the
// DOM until the first track().
import {delegate} from '../core/delegate.js';
import {single} from '../internal/driver.js';
import {DEV} from '#dev';
import {isCell, ready, derive} from '../internal/cells.js';

/** Weight of a flag by what it tests (D027). A negation weighs like its term; an app cell weighs 1. */
export const WEIGHT = Object.freeze({focus: 4, manual: 2, visible: 1, cell: 1});

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const SUFFIX = /\.(focused|visible)$/;

// expr: {op: 'flag', id, flags} | {op: 'not', of} | {op: 'all' | 'any', of: [...]} | {op: 'cell'} (opaque)
const exprOf = c => c?.expr ?? {op: 'cell'};
const combine = (op, cells, fn) => Object.assign(derive(cells, fn), {expr: {op, of: op === 'not' ? exprOf(cells[0]) : cells.map(exprOf)}});

/** Every cell holds (true when given none). */
export const all = (...cs) => combine('all', cs, (...v) => v.every(Boolean));
/** Any cell holds. */
export const any = (...cs) => combine('any', cs, (...v) => v.some(Boolean));
/** The cell does not hold. */
export const not = c => combine('not', [c], v => !v);

/** Whether a `when` holds now: nothing holds; a cell without a value, or failing, does not. */
export const holds = w => { if (!isCell(w)) return w == null || !!w; try { return ready(w) && !!w.getValue(); } catch { return false; } };

const weigh = e => e.op === 'flag' ? WEIGHT[e.flags.kind(e.id)] : e.op === 'not' ? weigh(e.of)
  : e.op === 'all' ? e.of.reduce((s, x) => s + weigh(x), 0) : e.op === 'any' ? Math.min(...e.of.map(weigh)) : WEIGHT.cell;
/** Sum of term weights, so the most specific live binding wins (D027); an `any` weighs its lightest branch. Nothing is 0. */
export const specificity = w => (w == null ? 0 : weigh(exprOf(w)));
/** Comparator, most specific first: `bindings.sort((a, b) => compare(a.when, b.when))`. */
export const compare = (a, b) => specificity(b) - specificity(a);

/** A `when` as flat terms ['a', '!b'] when it is a conjunction of flags (and negated flags), else null. */
export function terms(w) {
  if (w == null) return [];
  const out = [], walk = e => e.op === 'all' ? e.of.every(walk)
    : e.op === 'flag' ? out.push(e.id) : e.op === 'not' && e.of.op === 'flag' ? out.push(`!${e.of.id}`) : false;
  return walk(exprOf(w)) ? out : null;
}

const text = e => e.op === 'flag' ? e.flags.label(e.id) : e.op === 'not' && e.of.op === 'flag' ? e.of.flags.label(`!${e.of.id}`)
  : e.op === 'not' ? `Not: ${text(e.of)}` : e.op === 'cell' ? '' : e.of.map(text).filter(Boolean).join(e.op === 'any' ? ' or ' : ', ');
/**
 * Chips for a `when`: [{id, negated, label, live}], one per term of a conjunction (an `any` or
 * another nested term is one chip). An app cell has no chip: give the binding a `whenLabel`.
 */
export function chips(w) {
  if (w == null) return [];
  const e = exprOf(w), parts = e.op === 'all' ? e.of : [e];
  return parts.filter(x => x.op !== 'cell').map(x => {
    const flag = x.op === 'flag' ? x : x.op === 'not' && x.of.op === 'flag' ? x.of : null;
    return {id: flag?.id ?? null, negated: !!flag && x !== flag, label: text(x), live: flag ? flag.flags.has(flag.id) !== (x !== flag) : holds(w)};
  });
}

const parse = term => (term[0] === '!' ? {id: term.slice(1), negated: true} : {id: term, negated: false});

/**
 * A `when` as plain data, or null when it holds an app cell (or another driver's flag): a flag id,
 * `{not: d}`, `{all: [d…]}` or `{any: [d…]}`. Store it as JSON; `flags.fromData(d)` makes the cell again.
 */
export function toData(w, flags) {
  const walk = e => (e.op === 'flag' ? (!flags || e.flags === flags ? e.id : null) : e.op === 'not' ? wrap('not', walk(e.of))
    : e.op === 'all' || e.op === 'any' ? ((xs) => (xs.includes(null) ? null : {[e.op]: xs}))(e.of.map(walk)) : null);
  const wrap = (k, x) => (x == null ? null : {[k]: x});
  return w == null ? null : walk(exprOf(w));
}

/** `<x3ui-command when="a !b">`: space-separated flag ids that must all hold, `!` negates. Nothing else. */
export const fromAttribute = (flags, src) => {
  const cs = (src || '').trim().split(/\s+/).filter(Boolean).map(parse).map(p => (p.negated ? not(flags.cell(p.id)) : flags.cell(p.id)));
  return cs.length > 1 ? all(...cs) : cs[0] ?? null;
};

export function createFlags({window: win = globalThis} = {}) {
  const t = {};
  const defs = new Map();     // id -> {label, not, kind}
  const manual = new Map();   // id -> boolean | Cell
  const follows = new Map();  // id -> unsubscribe from the cell a manual flag follows
  const tracked = new Map();  // name -> Set<record>
  const cells = new Map();    // id -> {c: Cell, fns: Set, last} (flag cells, stable per id)
  let focused = new Set(), freezes = 0, version = 0, seq = 0, wired = false, unwire = null;

  // a flag cell's state: '1' | '0' | 'w' (no value yet) | 'e' (throws)
  const state = id => { try { return !ready(manual.get(id)) ? 'w' : has(id, true) ? '1' : '0'; } catch { return 'e'; } };
  // `forced`: the id whose followed cell fired (notify even if the value looks the same)
  const changed = forced => {
    version++;
    for (const [id, r] of cells) {
      if (!r.fns.size) continue;
      const now = state(id);
      if (now === r.last && id !== forced) continue;
      r.last = now;
      for (const fn of [...r.fns]) { try { fn(); } catch (e) { console.error(e); } }
    }
  };

  const kind = id => defs.get(id)?.kind ?? (id.endsWith('.focused') ? 'focus' : id.endsWith('.visible') ? 'visible' : 'manual');
  const baseOf = id => id.replace(SUFFIX, '');

  const deepPath = () => {
    let a = win.document?.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    const p = [];
    for (let n = a; n; n = n.parentNode || n.host) p.push(n);
    return p;
  };
  const inSurface = path => path.some(n => n.nodeType === 1 && n.hasAttribute('data-x3-surface'));

  function refocus(path) {
    if (freezes || inSurface(path)) return;
    const next = new Set();
    for (const [name, set] of tracked) {
      for (const r of set) {
        r.on = r.focus && path.includes(r.el);
        if (r.on) { next.add(name); r.at = ++seq; }
      }
    }
    if (next.size !== focused.size || [...next].some(n => !focused.has(n))) { focused = next; changed(); }
  }

  function wire() {
    if (wired || !win.document) return;
    wired = true;
    // delegated into shadow roots too: a focus move inside one root never reaches the document
    unwire = delegate(win.document, {
      focusin: e => refocus(e.composedPath()),
      // focus leaving the page, or its node being removed, reports no relatedTarget: re-read at once and again once it settles
      focusout: e => { if (!e.relatedTarget) { refocus(deepPath()); win.setTimeout(() => refocus(deepPath())); } },
    }, true);
  }

  // `strict` throws what a followed cell throws; otherwise a flag without a value, or failing, is off
  function has(id, strict) {
    const k = kind(id), n = baseOf(id);
    if (k === 'focus' && tracked.has(n)) return focused.has(n);
    if (k === 'visible' && tracked.has(n)) return [...tracked.get(n)].some(r => r.visibleNow);
    const v = manual.get(id);
    if (!isCell(v)) return !!v;
    try { return ready(v) && !!v.getValue(); } catch (e) { if (strict) throw e; return false; }
  }

  const known = id => defs.has(id) || manual.has(id) || (SUFFIX.test(id) && tracked.has(baseOf(id)));

  /** The flag `id` as a Cell<boolean> (the same cell for the same id). It follows a followed cell's readiness and errors. */
  function cell(id) {
    let r = cells.get(id);
    if (!r) {
      const fns = new Set();
      r = {fns, last: null, c: {
        onDirty(fn) { if (!fns.size) r.last = state(id); fns.add(fn); return () => fns.delete(fn); },
        getValue: () => { const v = manual.get(id); return isCell(v) && !ready(v) ? undefined : has(id, true); },
        hasValue: () => ready(manual.get(id)),
        expr: {op: 'flag', id, flags: t},
      }};
      cells.set(id, r);
      // a typo: nothing defines, sets or tracks the flag once the page has had a turn
      if (DEV) win.setTimeout?.(() => { if (!known(id)) console.warn(`@3sln/ui/app-context-flags: flag "${id}" is not defined, set or tracked (a typo?)`); }, 0);
    }
    return r.c;
  }

  function label(term) {
    const {id, negated} = parse(term), d = defs.get(id), l = d?.label ?? id;
    return negated ? (d?.not ?? `Not: ${l.charAt(0).toLowerCase()}${l.slice(1)}`) : l;
  }

  Object.assign(t, {
    /** Declare a flag's chip label: define('table.editing', {label, not, kind?}). Returns the flags. */
    define(id, {label: l, not, kind} = {}) { defs.set(id, {label: l, not, kind}); changed(); return t; },

    /** Set a manual flag to a boolean, or make it follow a cell (truthy = on). */
    set(id, v = true) {
      const was = manual.get(id);
      if (manual.has(id) && (isCell(v) ? v === was : !isCell(was) && !!was === !!v)) return;
      follows.get(id)?.(); follows.delete(id);
      manual.set(id, isCell(v) ? v : !!v);
      if (isCell(v)) follows.set(id, v.onDirty(() => changed(id)));
      changed();
    },

    has: id => has(id),
    cell,
    /** What a flag tests: 'focus' | 'visible' | 'manual' (its weight). */
    kind,

    /** The defined flags with a label, `[{id, label, kind}]`: what a user may pick a condition from. */
    labelled: () => [...defs].filter(([, d]) => d.label).map(([id, d]) => ({id, label: d.label, kind: kind(id)})),

    /** A `when` from `toData()`'s data, or null when the data is not a when-clause. */
    fromData(d) {
      const k = d && typeof d === 'object' && Object.keys(d);
      if (typeof d === 'string') return d ? cell(d) : null;
      if (!k || k.length !== 1) return null;
      if (k[0] === 'not') { const x = t.fromData(d.not); return x && not(x); }
      if (!['all', 'any'].includes(k[0]) || !Array.isArray(d[k[0]])) return null;
      const xs = d[k[0]].map(t.fromData);
      return xs.includes(null) ? null : (k[0] === 'all' ? all : any)(...xs);
    },

    /** Chip text for one term ('x' or '!x'). */
    label,

    /** Flag ids a `when` names that nothing defines, tracks or sets: usually a typo. */
    unknown(w) {
      const ids = [], walk = e => (e.op === 'flag' ? e.flags === t && ids.push(e.id) : e.of && [].concat(e.of).forEach(walk));
      if (w != null) walk(exprOf(w));
      return ids.filter(id => !known(id));
    },

    /**
     * Track an element under a name: defines `<name>.focused` and/or `<name>.visible`.
     * Several elements may share a name (focused if any holds focus, visible if any is).
     * Returns a disposer. dodo: `$attach: el => (el._off = flags.track(el, 'table'))`.
     */
    track(el, name, {focus = true, visible = false, threshold = 0.25, labels = {}} = {}) {
      const r = {el, focus, on: false, visibleNow: false, at: 0, io: null};
      (tracked.get(name) ?? tracked.set(name, new Set()).get(name)).add(r);
      if (focus && !defs.has(`${name}.focused`)) defs.set(`${name}.focused`, {label: labels.focused ?? `${cap(name)} is focused`, kind: 'focus'});
      if (visible && !defs.has(`${name}.visible`)) defs.set(`${name}.visible`, {label: labels.visible ?? `${cap(name)} visible`, kind: 'visible'});
      if (visible) {
        const min = Math.min(threshold, 0.999);
        r.io = new win.IntersectionObserver(es => {
          const e = es.at(-1);
          const v = e.isIntersecting && e.intersectionRatio >= min;
          if (v !== r.visibleNow) { r.visibleNow = v; changed(); }
        }, {threshold: [0, min]});
        r.io.observe(el);
      }
      if (focus) { wire(); refocus(deepPath()); }
      changed();
      let done = false;
      return () => {
        if (done) return;
        done = true;
        const set = tracked.get(name);
        set?.delete(r);
        if (set && !set.size) tracked.delete(name);
        r.io?.disconnect();
        if (focused.has(name) && ![...(set ?? [])].some(x => x.on)) focused.delete(name);
        changed();
      };
    },

    /** The tracked element holding focus for a name (for command payloads), else null. */
    target(name) {
      if (!focused.has(name)) return null;
      return [...(tracked.get(name) ?? [])].filter(r => r.on).sort((a, b) => b.at - a.at)[0]?.el ?? null;
    },

    /**
     * Hold the focus-derived flags while a command surface (palette, search, menu) is
     * open, so a command picked there sees the flags the app had when it opened.
     * Counted; returns a release. Focus inside an element carrying `data-x3-surface`
     * is ignored the same way, frozen or not. Manual and visibility flags stay live.
     */
    freeze() {
      freezes++;
      let done = false;
      return () => { if (done) return; done = true; if (!--freezes) refocus(deepPath()); };
    },

    /** Every live flag as [{id, label}] (focus, visibility, manual): for chips and debugging. */
    active() {
      const out = [];
      for (const [n, s] of tracked) {
        if (focused.has(n)) out.push(`${n}.focused`);
        if ([...s].some(r => r.visibleNow)) out.push(`${n}.visible`);
      }
      for (const id of manual.keys()) if (has(id)) out.push(id);
      return out.map(id => ({id, label: label(id)}));
    },

    /** Stop listening: focus delegation, visibility observers, followed cells. */
    dispose() {
      unwire?.(); unwire = null; wired = false;
      for (const set of tracked.values()) for (const r of set) r.io?.disconnect();
      for (const off of follows.values()) off();
      tracked.clear(); follows.clear(); focused = new Set();
    },

  });
  // getters must be defined, not assigned (Object.assign would freeze their values)
  Object.defineProperties(t, {
    frozen: {get: () => freezes > 0},
    /** Increments on every change: a cheap staleness check for caches. */
    version: {get: () => version},
  });
  return t;
}

/** The flags driver for `ui`: `createFlags`'s API for its window. Takes no options. */
export const install = (ui, options = {}) => single('app-context-flags', ui, options, () => createFlags({window: ui.win}));

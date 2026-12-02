// @3sln/ui/context: named, labelled UI flags that `when` clauses on keys and commands read.
// `install(ui)` returns the context driver for that document (one per ui).
// Three sources and no global observers: focus (one capture focusin/focusout pair per
// document and per shadow root focus has entered, decided from composedPath), visibility (one
// IntersectionObserver per tracked element) and manual flags. Nothing touches the
// DOM until the first track().
import {delegate} from '../core/delegate.js';
import {single} from '../internal/driver.js';

/** Weight of a term by what it tests (D027). A negation weighs like its term; a function weighs 1. */
export const WEIGHT = Object.freeze({focus: 4, manual: 2, visible: 1, fn: 1});

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const SUFFIX = /\.(focused|visible)$/;

/** 'a !b' | ['a', '!b'] | undefined -> ['a', '!b']. Functions have no terms. */
export const terms = when =>
  (typeof when === 'string' ? when.trim().split(/\s+/) : Array.isArray(when) ? when : []).filter(Boolean);

const parse = term => (term[0] === '!' ? {id: term.slice(1), negated: true} : {id: term, negated: false});

export function createContext({window: win = globalThis} = {}) {
  const t = new EventTarget();
  const defs = new Map();     // id -> {label, not, kind}
  const manual = new Map();   // id -> boolean
  const tracked = new Map();  // name -> Set<record>
  const subs = new Set();
  let focused = new Set(), freezes = 0, pending = false, version = 0, seq = 0, wired = false, unwire = null;

  const changed = () => {
    version++;
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      for (const fn of [...subs]) fn(t);
      t.dispatchEvent(new Event('change'));
    });
  };

  const kindOf = id => defs.get(id)?.kind ?? (id.endsWith('.focused') ? 'focus' : id.endsWith('.visible') ? 'visible' : 'manual');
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
      // focus leaving the page, or its node being removed, reports no relatedTarget: re-read once it settles
      focusout: e => { if (!e.relatedTarget) win.setTimeout(() => refocus(deepPath())); },
    }, true);
  }

  function has(id) {
    const k = kindOf(id), n = baseOf(id);
    if (k === 'focus' && tracked.has(n)) return focused.has(n);
    if (k === 'visible' && tracked.has(n)) return [...tracked.get(n)].some(r => r.visibleNow);
    return !!manual.get(id);
  }

  function label(term) {
    const {id, negated} = parse(term), d = defs.get(id), l = d?.label ?? id;
    return negated ? (d?.not ?? `Not: ${l.charAt(0).toLowerCase()}${l.slice(1)}`) : l;
  }

  Object.assign(t, {
    /** Declare a flag's chip label: define('table.editing', {label, not, kind?}). Returns the context. */
    define(id, {label: l, not, kind} = {}) { defs.set(id, {label: l, not, kind}); changed(); return t; },

    /** Set or clear a manual flag. */
    set(id, v = true) { if (!!manual.get(id) === !!v) return; manual.set(id, !!v); changed(); },

    has,

    /** All-of evaluation. `when`: nothing | 'a !b' | ['a', '!b'] | (ctx) => boolean. */
    matches(when, ctx = t) {
      if (!when) return true;
      if (typeof when === 'function') return !!when(ctx);
      return terms(when).every(x => { const {id, negated} = parse(x); return has(id) !== negated; });
    },

    /** Sum of term weights, so the most specific live binding wins (D027). Nothing is 0. */
    specificity(when) {
      if (!when) return 0;
      if (typeof when === 'function') return WEIGHT.fn;
      return terms(when).reduce((s, x) => s + WEIGHT[kindOf(parse(x).id)], 0);
    },

    /** Comparator, most specific first: `bindings.sort((a, b) => ctx.compare(a.when, b.when))`. */
    compare(a, b) { return t.specificity(b) - t.specificity(a); },

    terms,

    /** Chips for a `when`: [{term, id, negated, label, live}]. A function yields one generic chip. */
    chips(when) {
      if (typeof when === 'function') return [{term: '(fn)', id: null, negated: false, label: '(custom condition)', live: !!t.matches(when)}];
      return terms(when).map(term => {
        const {id, negated} = parse(term);
        return {term, id, negated, label: label(term), live: has(id) !== negated};
      });
    },

    /** Chip text for one term ('x' or '!x'). */
    label,

    /** Ids a `when` names that nothing defines, tracks or sets: usually a typo. */
    unknown(when) {
      return terms(when).map(x => parse(x).id)
        .filter(id => !defs.has(id) && !manual.has(id) && !(SUFFIX.test(id) && tracked.has(baseOf(id))));
    },

    /**
     * Track an element under a name: defines `<name>.focused` and/or `<name>.visible`.
     * Several elements may share a name (focused if any holds focus, visible if any is).
     * Returns a disposer. dodo: `$attach: el => (el._off = ctx.track(el, 'table'))`.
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
     * open, so a command picked there sees the context the app had when it opened.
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
      for (const [id, v] of manual) if (v) out.push(id);
      return out.map(id => ({id, label: label(id)}));
    },

    /** Called once per microtask burst after any flag changes; returns an unsubscribe. */
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

    /** Stop listening: focus delegation, visibility observers, subscribers. */
    dispose() {
      unwire?.(); unwire = null; wired = false;
      for (const set of tracked.values()) for (const r of set) r.io?.disconnect();
      tracked.clear(); subs.clear(); focused = new Set();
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

/** The context driver for `ui`: `createContext`'s API for its window. Takes no options. */
export const install = (ui, options = {}) => single('context', ui, options, () => createContext({window: ui.win}));

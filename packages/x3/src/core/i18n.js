/**
 * i18n on the @3sln/bab contract. One chain per window, owned here:
 *
 *   app catalogues -> shipped @3sln/x3 catalogue (lazy, matched by i18n/index.js) -> source text
 *
 * Scopes are hierarchical: `x3ui.nook` is looked up as `x3ui.nook`, then
 * `x3ui`, then `''`, within each catalogue in turn. The locale comes from the
 * nearest `[lang]` ancestor (through shadow hosts), else `<html lang>`.
 * Nothing observes the DOM: call `refresh(root?)` after a locale or catalogue
 * change, and elements that `watch()` themselves re-render.
 *
 * DOM-free apart from duck-typed element access, so it runs under Node.
 */
import {createTranslator} from '@3sln/bab';

/** Scopes to try for `x3ui.nook`: ['x3ui.nook', 'x3ui', '']. */
export const scopeWalk = scope => {
  const out = [];
  for (let s = scope || ''; s; s = s.slice(0, Math.max(0, s.lastIndexOf('.')))) out.push(s);
  out.push('');
  return out;
};

/** Locale tags to try for `es-MX`: ['es-MX', 'es']. */
export const localeWalk = tag => {
  const out = [];
  for (let t = String(tag || ''); t; t = t.includes('-') ? t.slice(0, t.lastIndexOf('-')) : '') out.push(t);
  return out;
};

// Exact-scope lookup; the walk is ours, so bab's own '' fallback must not
// shortcut it.
const exact = messages => ({
  lookup(scope, id, category) {
    const entry = messages[scope]?.[id];
    if (entry == null) return undefined;
    return typeof entry === 'string' ? entry : entry[category] ?? entry.other;
  },
});

const asCatalogue = c =>
  typeof c === 'function' ? {lookup: c} : typeof c?.lookup === 'function' ? c : exact(c ?? {});

const within = (root, el) => {
  for (let n = el; n; n = n.parentNode ?? n.host) if (n === root) return true;
  return false;
};

/** The locale in force at `el`: nearest [lang], through shadow roots, else <html lang>, else `fallback`. */
export const localeOf = (el, fallback = 'en') => {
  for (let n = el; n; n = n.parentNode ?? n.host) {
    const lang = n.getAttribute?.('lang');
    if (lang) return lang;
  }
  const doc = el?.ownerDocument ?? el ?? globalThis.document;
  return doc?.documentElement?.getAttribute?.('lang') || fallback;
};

/**
 * @param {object} [o]
 * @param {(locale: string) => Promise<object | undefined>} [o.shipped]  loads the shipped catalogue for a locale tag (undefined: none)
 * @param {(scope: string, id: string, locale: string) => void} [o.onMissing]  dev coverage hook
 * @param {string} [o.sourceLocale='en']  language whose source text is already right; never reported missing
 */
export function createI18n({shipped, onMissing, sourceLocale = 'en'} = {}) {
  const apps = new Map(); // locale tag -> {c, priority, seq}[], kept in winning order
  let seq = 0;
  const loaded = new Map(); // locale tag -> catalogue | 'pending' | undefined (none shipped, or the load failed)
  const translators = new Map();
  const watchers = new Set(); // [el, fn]: several per element
  const dirty = new Set(); // listeners of text cells: every refresh
  const reported = new Set();
  let missingHook = onMissing;

  const load = tag => {
    if (loaded.has(tag) || !shipped) return;
    loaded.set(tag, 'pending');
    Promise.resolve(tag)
      .then(shipped)
      .then(
        m => loaded.set(tag, m && exact(m.default ?? m)),
        () => loaded.set(tag),
      )
      .then(() => api.refresh());
  };

  const chain = locale => ({
    lookup(scope, id, category) {
      const scopes = scopeWalk(scope);
      const tags = localeWalk(locale);
      const sources = [];
      for (const t of tags) for (const e of apps.get(t) ?? []) sources.push(e.c);
      const lang = tags[tags.length - 1];
      if (lang !== sourceLocale) load(locale);
      const s = loaded.get(locale);
      const pending = s === 'pending';
      if (s && !pending) sources.push(s);
      for (const c of sources)
        for (const sc of scopes) {
          const found = c.lookup(sc, id, category);
          if (found != null) return found;
        }
      // Source text. Report only when a translation was expected and could exist.
      if (missingHook && !pending && lang !== sourceLocale) {
        const key = `${locale} ${scope} ${id}`;
        if (!reported.has(key)) {
          reported.add(key);
          missingHook(scope, id, locale);
        }
      }
      return undefined;
    },
  });

  const translator = locale => {
    let tr = translators.get(locale);
    if (!tr) translators.set(locale, (tr = createTranslator({locale, catalogue: chain(locale)})));
    return tr;
  };

  const api = {
    /** The locale in force at `el`. */
    locale: el => localeOf(el),
    /** A translator for `el`'s locale, optionally scoped (`'x3ui.nook'`). */
    for(el, scope = '') {
      const tr = translator(localeOf(el));
      return scope ? tr.scope(scope) : tr;
    },
    /**
     * Add an app catalogue for a locale tag or language: messages object, catalogue or function.
     * The most recently added wins; a higher `priority` (default 0) beats a lower one, ties go to
     * the newest, so a library can add at `{priority: -1}` and sit below every app. Tags stay
     * most-specific first (`es-MX` before `es`). Watchers refresh. Returns a disposer.
     */
    add(locale, catalogue, {priority = 0} = {}) {
      const entry = {c: asCatalogue(catalogue), priority, seq: seq++};
      const list = apps.get(locale) ?? [];
      list.push(entry);
      list.sort((a, b) => b.priority - a.priority || b.seq - a.seq);
      apps.set(locale, list);
      api.refresh();
      return () => {
        const at = list.indexOf(entry);
        if (at < 0) return;
        list.splice(at, 1);
        api.refresh();
      };
    },
    /** Replace the dev coverage hook `(scope, id, locale)`. */
    onMissing(fn) {
      missingHook = fn;
      reported.clear();
    },
    /** Resolve a label: a string as is, or a function of the scoped translator. */
    text(el, label, scope = '') {
      return String(typeof label === 'function' ? label(api.for(el, scope)) : label ?? '');
    },
    /**
     * `text(el, label, scope)` as a cell ({onDirty, getValue, hasValue}): read in `el`'s locale,
     * dirtied by every refresh. Use it for a command's localised label.
     */
    cell: (el, label, scope) => ({
      onDirty(fn) { const f = () => fn(); dirty.add(f); return () => dirty.delete(f); },
      getValue: () => api.text(el, label, scope),
      hasValue: () => true,
    }),
    /** Re-run every watcher under `root` (default: all) and dirty every text cell. Returns how many watchers ran. */
    refresh(root) {
      for (const f of [...dirty]) f();
      let n = 0;
      for (const [el, fn] of [...watchers])
        if (!root || within(root, el)) {
          fn(el);
          n++;
        }
      return n;
    },
    /** Register `fn(el)` to run on refresh (an element may have several). Returns this watcher's unwatch function; call it on disconnect. */
    watch(el, fn) {
      const w = [el, fn];
      watchers.add(w);
      return () => watchers.delete(w);
    },
    /** Resolves when every shipped catalogue requested so far has settled. */
    async ready() {
      while ([...loaded.values()].includes('pending')) await new Promise(r => setTimeout(r, 0));
    },
    /** Format a number in `el`'s locale. */
    number: (el, n, opts) => new Intl.NumberFormat(localeOf(el), opts).format(n),
    /** Format seconds as a clock, `1:05:03` or `5:03`, with the locale's digits. */
    duration(el, seconds) {
      const total = Math.max(0, Math.round(seconds));
      const locale = localeOf(el);
      const one = new Intl.NumberFormat(locale);
      const two = new Intl.NumberFormat(locale, {minimumIntegerDigits: 2});
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      return h ? `${one.format(h)}:${two.format(m)}:${two.format(s)}` : `${one.format(m)}:${two.format(s)}`;
    },
  };
  return api;
}

/** The window's chain. */
export const i18n = createI18n({shipped: tag => import('../i18n/index.js').then(m => m.default(tag))});

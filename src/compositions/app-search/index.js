// @3sln/x3/app-search: a registry apps plug result sources into, and `<x3-app-search>` over a pick.
// `const search = install(ui, {engine})` returns the driver and defines the element:
//
//   search.provide({id, label, search(text, {signal}) {...}})        a retrieving source (may stream)
//   search.provide({id, label, documents: () => docs, open(doc)})    a source of documents an engine indexes
//   search.configure({engine})                                       lexical() by default; the APP decides
//   search.open(text)  /  <x3-app-search commands>                      the dialog / the inline field
//
// `ui.commands` are results (`>`, the top hit) and `ui.prefs` a section of their own, with their live controls.
// Sources are sections: scores are never compared across them. Failure, timeout and "still searching"
// are the pick's contract (one final per source), so a failing source reads "unavailable", never "No results".
import {single, driverOf, uiOf, turn} from '../../internal/driver.js';
import {install as picker} from '../pick/index.js';
import {commandRow as cmdRow, runCommand} from '../pick/commands.js'; // shared with the palette
import {install as installFields, adaptiveFields} from '../adaptive-fields/index.js';
import {lexical, prepare, score} from './lexical.js';
import {preferencesSource} from './preferences.js';
import {deepActive} from '../../core/popover.js';
import {focusTo} from '../../core/focus.js';

export {lexical} from './lexical.js';

/**
 * The search for `ui`: `{provide, configure, sources, refresh, pick, open, engine, css, dispose}`. Options: {engine, keys}.
 * `keys` (a string or a list, such as `'Mod+K'`) opens the search dialog, for an app with no `<x3-app-search>` on the page.
 * The preferences (`ui.prefs`) are a source from the start (id `preferences`; providing another with that id replaces it).
 */
export function install(ui, options = {}) {
  return single('app-search', ui, options, () => {
    const s = createSearch(ui), {keys} = options;
    s.configure(options);
    if (keys?.length) {
      const C = f => ui.i18n.cell(ui.doc.documentElement, f, 'x3'), end = s.dispose;
      const off = turn(ui, {name: 'appSearch.open', label: C(tr => tr('Search')), icon: 'search', group: C(tr => tr('App')), keys, allowInEditable: true, listed: false, run: () => { s.open(); }});
      s.dispose = () => { off(); end(); };
    }
    return s;
  }, define);
}

function createSearch(ui) {
  const t = new EventTarget(), cmds = ui.commands;
  const stacks = new Map(); // id -> [source]: the newest is live, disposing pops back
  const picks = new Set();
  let engine = lexical(), main = null;
  const changed = () => t.dispatchEvent(new Event('change'));
  const sources = () => [...stacks.values()].map(l => l.at(-1)).sort((a, b) => (b.order ?? 0) - (a.order ?? 0));

  // A document source is indexed once per engine, on its first query (a model may be heavy), and again
  // after refresh(). A failed index is not kept: the next query tries again.
  const ready = (s, e) => {
    if (s.ix?.e !== e) {
      const p = Promise.resolve().then(s.documents).then(async docs => {
        const map = new Map(docs.map(d => [String(d.id), d]));
        await e.index(s.id, docs);
        return map;
      });
      const ix = s.ix = {e, p};
      p.catch(() => { if (s.ix === ix) s.ix = null; });
    }
    return s.ix.p;
  };

  /** The `run` of a source, whatever kind it is. */
  function runner(s, strip) {
    const clean = text => (strip ? text.replace(/^>\s*/, '') : text);
    if (!s.documents) return (text, o) => s.search(clean(text), o);
    return async function* (raw, {signal}) {
      const text = clean(raw);
      if (!text.trim() && s.suggest) { yield {rows: await s.suggest()}; return; }
      const e = s.engine ?? engine;
      const docs = await ready(s, e);
      const rowsOf = hits => hits.map(h => {
        const d = docs.get(String(h.id));
        const r = d && (s.toRow ? s.toRow(d, h) : d);
        return r && {...r, id: d.id, matches: h.matches, why: h.why};
      }).filter(Boolean);
      const out = await e.query(text, {source: s.id, signal, limit: s.limit});
      if (!out?.[Symbol.asyncIterator]) { yield {rows: rowsOf(out)}; return; }
      for await (const p of out) {
        const part = p.hits ? p : {hits: p};
        const names = part.failed?.join(', ');
        yield {rows: rowsOf(part.hits), replace: part.replace, note: names && `${names} ${ui.i18n.text(ui.doc.body, tr => tr('unavailable'), 'x3.pick')}`};
      }
    };
  }
  const toPick = (s, strip) => ({minQuery: 1, ...s, run: runner(s, strip)});

  // Dedupe: a source row that is the same thing as a command this search shows (an available, listed
  // command matching the text) is dropped, so "Spanish verbs" is not both a Go-to command and a result.
  // Same thing = the row's `dedupe` is the command's name, or both have the same `href`.
  const FIELDS = {title: 1, keywords: 0.8, subtitle: 0.5};
  function deduped(s) {
    return filtered(s, text => {
      const dup = new Set();
      for (const d of docs()) {
        const c = d.command;
        if (c.enabled && score(text, prepare(d, FIELDS), FIELDS)?.score >= 0.2) { dup.add(c.name); if (c.href) dup.add(`href:${c.href}`); }
      }
      return r => !(dup.has(r?.dedupe) || (r?.href && dup.has(`href:${r.href}`)));
    });
  }
  /** Source `s` whose rows pass `keepFor(text)`, whatever shape its results come in. */
  function filtered(s, keepFor, strip) {
    const run = runner(s, strip);
    return {...toPick(s, strip), run(text, o) {
      const keep = keepFor(text), f = p => (Array.isArray(p) ? p.filter(keep) : p?.rows ? {...p, rows: p.rows.filter(keep)} : p);
      const out = run(text, o);
      if (out?.[Symbol.asyncIterator]) return (async function* () { for await (const p of out) yield f(p); })();
      return out?.then ? out.then(f) : f(out);
    }};
  }

  // The command registry as a document source of its own (never in the registry: nothing to orphan). Its documents
  // are made once per state change of the registry.
  let cmdDocs = null;
  const reindexCommands = () => { cmdSource.ix = null; };
  const restate = () => { cmdDocs = null; };
  const docs = () => (cmdDocs ??= cmds.list().filter(s => s.listed && s.label).map(s => ({id: s.name, title: s.label, subtitle: s.description, keywords: [s.group, ...s.aliases].join(' '), icon: s.icon, command: s})));
  const cmdSource = {
    id: 'commands', label: tr => tr('Commands'), order: 1000, minQuery: 0, engine: lexical(),
    documents: docs,
    toRow: d => { const s = cmds.get(d.id); return s?.enabled ? commandRow(s) : null; },
    suggest: () => cmds.list().filter(s => s.listed && s.label && s.enabled).sort((a, b) => b.priority - a.priority).slice(0, 6).map(commandRow),
  };
  cmds.addEventListener('registry', reindexCommands);
  cmds.addEventListener('change', restate);
  // The top hit comes only from available commands, and is decided in the same turn as the first paint.
  const top = {
    id: 'top', label: tr => tr('Top hit'), order: 2e4, limit: 1,
    search(text) {
      let best;
      for (const d of docs()) {
        const s = cmds.get(d.id), r = s?.enabled && score(text, prepare(d, {title: 1}), {title: 1});
        if (r && r.score >= 1.1 && (!best || r.score > best.r.score)) best = {s, r};
      }
      return best ? [{...commandRow(best.s), matches: best.r.matches}] : [];
    },
  };

  const commandRow = s => cmdRow(s, {cmd: true, noRecent: true, group: s.group, gicon: s.groupIcon});

  // A preference row (`row.preference`, from a source whose `events` is `ui.prefs`) is changed right in the results:
  // its live control (switch, choice, slider: the adaptive fields' `row` presentation) sits beside the option.
  const made = new Map(); // preference id -> {key, css, make}
  function controlOf(src, row) {
    const prefs = ui.prefs, fl = installFields(ui), d = src?.events === prefs && row.preference && prefs.field(row.preference);
    if (!d || !fl.presentation(d, {surface: 'row'})) return null;
    return made.get(d.id) ?? made.set(d.id, {key: d.id, css: adaptiveFields, make: signal => fl.control(d, {cell: prefs.cell(d.id), set: v => prefs.set(d.id, v), surface: 'row', signal})}).get(d.id);
  }

  Object.defineProperty(t, 'engine', {get: () => engine});
  const api = Object.assign(t, {
    /** The app decides the engine for every document source that does not name its own. */
    configure({engine: e} = {}) {
      if (!e) return;
      engine = e;
      changed();
    },
    /** Add a source. The same id stacks (the newest is live); the disposer pops back to the previous one. */
    provide(source) {
      if (!source?.id || !(source.search || source.documents)) throw new TypeError('search.provide: {id, label} and search() or documents()');
      const s = {...source}, list = stacks.get(s.id) ?? stacks.set(s.id, []).get(s.id);
      const tick = s.tick = () => t.dispatchEvent(new Event('state'));
      s.events?.addEventListener('change', tick);
      list.push(s);
      changed();
      return () => {
        const i = list.indexOf(s);
        if (i < 0) return;
        s.events?.removeEventListener('change', tick);
        list.splice(i, 1);
        if (!list.length) stacks.delete(s.id);
        changed();
      };
    },
    sources,
    /** The app's data changed: index a document source again (and re-run any open search). */
    refresh(id) {
      const l = stacks.get(id);
      if (l) { for (const s of l) s.ix = null; changed(); }
    },
    /**
     * A pick over the registered sources: {sources?: ids, commands?: boolean, onPick(row, {source, doc}), ...pick options}.
     * `commands: true` adds `ui.commands`: `>` narrows to them and the top hit is one; each source is its own section.
     * `defer(name)` takes a plain command's name to run once the host surface has closed (a host that closes on `onDone`);
     * without it the command runs at once. A preference row (`row.preference`) carries its live control beside the option.
     */
    pick({sources: ids, commands: want, onPick, live, onPaint, defer, ...rest} = {}) {
      const withCommands = !!want;
      const p = picker(ui).create({
        label: tr => tr('Search'), ...rest,
        sources: text => {
          if (withCommands && text.startsWith('>')) return [toPick(cmdSource, true)];
          const all = sources().filter(s => !ids || ids.includes(s.id)).map(s => (withCommands ? deduped(s) : toPick(s)));
          // the top hit is not listed again under Commands
          return withCommands ? [toPick(top), ...all, filtered(cmdSource, t => { const id = top.search(t)[0]?.id; return r => r?.id !== id; })] : all;
        },
        live: row => {
          if (row.cmd) return cmds.get(row.id) && commandRow(cmds.get(row.id));
          const src = stacks.get(row.from)?.at(-1), f = src?.live?.(row) ?? live?.(row), c = controlOf(src, row);
          return c ? {...f, ctl: c} : f;
        },
        onPaint: p => { for (const s of sources()) s.paint?.(p); onPaint?.(p); },
        onAction: (row, meta) => stacks.get(meta.source)?.at(-1)?.act?.(row, meta.pick),
        async onAccept(row, meta) {
          if (row.cmd) return runCommand(ui, row.id, {source: 'search', defer});
          const s = stacks.get(meta.source)?.at(-1);
          if (s?.accept) return s.accept(row, meta); // the source answers itself: 'close' | 'stay' | {ask}
          const doc = (await s?.ix?.p)?.get(String(row.id)) ?? row;
          onPick?.(row, {source: meta.source, doc});
          await s?.open?.(doc, row);
          if (row.href) ui.win.location.assign(row.href);
          return 'close';
        },
      });
      p.track(t, {state: 'state', registry: 'change'}); // a source added or removed re-runs the search; a source's `events` tick repaints
      if (withCommands) p.track(cmds);
      const {dispose} = p;
      picks.add(p);
      return Object.assign(p, {dispose() { picks.delete(p); dispose(); }});
    },
    /** Open the shared search dialog (with commands unless `options` say otherwise). */
    open(text = '', options) {
      if (options) { main?.dispose(); main = null; }
      main ??= t.pick({commands: true, recents: {key: 'search'}, ...options});
      main.open(text);
      return main;
    },
    dispose() {
      for (const p of [...picks]) p.dispose();
      cmds.removeEventListener('registry', reindexCommands);
      cmds.removeEventListener('change', restate);
      for (const l of stacks.values()) for (const s of l) s.events?.removeEventListener('change', s.tick);
      stacks.clear();
    },
  });
  api.provide(preferencesSource(ui));
  return api;
}

// <x3-app-search [commands] [sources="a,b"] [presentation="inline|dialog|sheet"] [keys="Mod+K"] [placeholder] [label]>
// Inline by default: a visible field with its results beneath, and Tab leaves it (no scope chips, so no trap).
function define(win) {
  if (win.customElements.get('x3-app-search')) return;
  win.customElements.define('x3-app-search', class X3Search extends win.HTMLElement {
    static observedAttributes = ['commands', 'sources', 'presentation', 'keys', 'placeholder', 'label', 'id'];
    #due = false;
    connectedCallback() { this.#start(); }
    // a renderer sets attributes after inserting the element: the field is made again with them, once, with its text and focus
    attributeChangedCallback(name, was, now) {
      if (was === now || !this.pick || this.#due) return;
      this.#due = true;
      queueMicrotask(() => {
        this.#due = false;
        if (!this.pick) return;
        const {value} = this.pick.input, had = deepActive(this.ownerDocument) === this.pick.input;
        this.#stop();
        this.#start();
        if (!this.pick) return;
        if (value) { this.pick.input.value = value; this.pick.input.dispatchEvent(new win.InputEvent('input', {bubbles: true})); }
        if (had) focusTo(this.pick.input);
      });
    }
    #start() {
      const g = n => this.getAttribute(n) ?? undefined;
      const presentation = g('presentation') ?? 'inline', inline = presentation === 'inline';
      const ui = uiOf(this), search = driverOf('app-search', this);
      if (!search) return;
      let from = null; // where Mod+K came from: Escape out of the field goes back there
      const opts = {
        container: this, commands: this.hasAttribute('commands'), placeholder: g('placeholder'), label: g('label') ?? undefined,
        sources: g('sources')?.split(',').map(s => s.trim()),
        onPick: (row, meta) => this.dispatchEvent(new CustomEvent('x3-pick', {bubbles: true, composed: true, detail: {...meta, row}})),
      };
      const p = this.pick = search.pick({
        ...opts, presentation, collapsible: inline,
        onEscape: () => { const f = from; from = null; f?.isConnected && f.focus(); if (deepActive(ui.doc) === p.input) p.input.blur(); }, // back to the opener (its own shadow root included), else out of the field
        recents: inline ? undefined : {key: `search:${this.id || 'element'}`}, // never 'search' (appSearch.open's list)
      });
      p.input.addEventListener('blur', () => { from = null; });
      // A phone's keyboard would cover an inline list: touching the field there opens the results as a sheet instead.
      let sheet = null;
      const compact = () => inline && ui.mq('(pointer:coarse)') && (ui.env().compact || ui.win.innerHeight < 500); // a phone, either way up: a landscape keyboard would cover an inline list
      p.input.addEventListener('mousedown', e => { if (compact()) e.preventDefault(); }); // no focus (no keyboard) on the inline field
      p.input.addEventListener('click', () => { // opened on click: a sheet opened on the press would take the click that follows it
        if (!compact()) return;
        (sheet ??= search.pick({...opts, presentation: 'sheet', recents: {key: `search:${this.id || 'element'}:sheet`}})).open(p.input.value);
      });
      this.sheet = () => sheet;
      const keys = (g('keys') ?? 'Mod+K').split(',').map(k => k.trim()).filter(Boolean);
      const cmds = ui.commands;
      this.off = keys.length ? turn(ui, {
        name: `appSearch.open${this.id ? `.${this.id}` : ''}`, label: ui.i18n.cell(this, tr => tr('Search'), 'x3'), icon: 'search', group: ui.i18n.cell(this, tr => tr('App'), 'x3'),
        keys, allowInEditable: true, listed: false, run: () => {
          if (!inline) return p.open();
          // An inline field the page hides (a phone layout) cannot take focus: the palette, if loaded, answers.
          if (this.checkVisibility()) { const a = deepActive(ui.doc); if (a !== p.input && a !== ui.doc.body) from = a; focusTo(p.input); } else if (cmds.has('palette.open')) cmds.invoke('palette.open');
        },
      }) : null;
    }
    disconnectedCallback() { this.#stop(); }
    #stop() { this.off?.(); this.pick?.dispose(); this.sheet?.()?.dispose(); this.off = this.pick = this.sheet = null; }
    open(text) { this.pick?.open(text); }
    close() { this.pick?.close(); }
  });
}

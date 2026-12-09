// @3sln/ui/app-search: a registry apps plug result sources into, and `<x3ui-app-search>` over a pick.
// `const search = install(ui, {engine})` returns the driver and defines the element:
//
//   search.provide({id, label, search(text, {signal}) {...}})        a retrieving source (may stream)
//   search.provide({id, label, documents: () => docs, open(doc)})    a source of documents an engine indexes
//   search.configure({engine})                                       lexical() by default; the APP decides
//   search.open(text)  /  <x3ui-app-search commands>                      the dialog / the inline field
//   install(ui, {commands})                                           commands as results (`>`, top hit)
//
// Sources are sections: scores are never compared across them. Failure, timeout and "still searching"
// are the pick's contract (one final per source), so a failing source reads "unavailable", never "No results".
import {single, driverOf, uiOf} from '../../internal/driver.js';
import {install as picker} from '../pick/index.js';
import {DEV} from '#dev';
import {commandRow as cmdRow, runCommand} from '../pick/commands.js'; // shared with the palette
import {lexical, prepare, score} from './lexical.js';
import {deepActive} from '../../core/popover.js';

export {lexical} from './lexical.js';

/**
 * The search for `ui`: `{provide, configure, sources, refresh, pick, open, engine, commands, css, dispose}`.
 * Options: {engine, commands (the commands driver: commands as results and `<x3ui-app-search keys>`)}.
 */
export function install(ui, options = {}) {
  return single('app-search', ui, options, () => {
    const s = createSearch(ui, options.commands ?? null);
    s.configure(options);
    return s;
  }, define);
}

function createSearch(ui, cmds) {
  const t = new EventTarget();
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
        yield {rows: rowsOf(part.hits), replace: part.replace, note: names && `${names} ${ui.i18n.text(ui.doc.body, tr => tr('unavailable'), 'x3ui.pick')}`};
      }
    };
  }
  const toPick = (s, strip) => ({minQuery: 1, ...s, run: runner(s, strip)});

  // Dedupe: a source row that is the same thing as a command this search shows (an available, listed
  // command matching the text) is dropped, so "Spanish verbs" is not both a Go-to command and a result.
  // Same thing = the row's `dedupe` is the command's name, or both have the same `href`.
  const FIELDS = {title: 1, keywords: 0.8, subtitle: 0.5};
  function deduped(s) {
    const run = runner(s);
    return {...toPick(s), run(text, o) {
      const dup = new Set();
      for (const d of cmds.asSource().documents()) {
        const c = d.command;
        if (c.enabled && score(text, prepare(d, FIELDS), FIELDS)?.score >= 0.2) { dup.add(c.name); if (c.href) dup.add(`href:${c.href}`); }
      }
      const keep = r => !(dup.has(r?.dedupe) || (r?.href && dup.has(`href:${r.href}`)));
      const f = p => (Array.isArray(p) ? p.filter(keep) : p?.rows ? {...p, rows: p.rows.filter(keep)} : p);
      const out = run(text, o);
      if (out?.[Symbol.asyncIterator]) return (async function* () { for await (const p of out) yield f(p); })();
      return out?.then ? out.then(f) : f(out);
    }};
  }

  // The command registry as a document source of its own (never in the registry: nothing to orphan).
  const reindexCommands = () => { cmdSource.ix = null; };
  // a source may own commands (settings that are commands too): they show in that source's section only
  const owned = name => sources().some(s => s.owns?.(name));
  const cmdSource = {
    id: 'commands', label: tr => tr('Commands'), order: 1000, minQuery: 0, engine: lexical(),
    documents: () => cmds.asSource().documents(),
    toRow: d => { const s = cmds.get(d.id); return s?.enabled && !owned(s.name) ? commandRow(s) : null; },
    suggest: () => cmds.list().filter(s => s.listed && s.label && s.enabled && !owned(s.name)).sort((a, b) => b.priority - a.priority).slice(0, 6).map(commandRow),
  };
  cmds?.addEventListener('registry', reindexCommands);
  // The top hit comes only from available commands, and is decided in the same turn as the first paint.
  const top = {
    id: 'top', label: tr => tr('Top hit'), order: 2e4, limit: 1,
    search(text) {
      let best;
      for (const d of cmds.asSource().documents()) {
        const s = cmds.get(d.id), r = s?.enabled && !owned(s.name) && score(text, prepare(d, {title: 1}), {title: 1});
        if (r && r.score >= 1.1 && (!best || r.score > best.r.score)) best = {s, r};
      }
      return best ? [{...commandRow(best.s), matches: best.r.matches}] : [];
    },
  };

  const commandRow = s => cmdRow(cmds, s, {cmd: true, noRecent: true, group: s.group, gicon: s.groupIcon});

  // A setting row (`row.setting`, from a source whose `events` is the settings driver) is changed right in the results:
  // its live control (switch, choice, slider: the fields driver's `row` presentation) sits beside the option.
  const made = new WeakMap(); // prefs -> setting id -> {key, css, make}
  function controlOf(src, row) {
    const prefs = src?.events, d = row.setting && prefs?.field?.(row.setting);
    if (!d || !prefs.fields?.presentation(d, {surface: 'row'})) return null;
    const byId = made.get(prefs) ?? made.set(prefs, new Map()).get(prefs);
    return byId.get(d.id) ?? byId.set(d.id, {key: d.id, css: prefs.fields.css.fields, make: signal => prefs.fields.control(d, {cell: prefs.cell(d.id), set: v => prefs.set(d.id, v), surface: 'row', signal})}).get(d.id);
  }

  Object.defineProperty(t, 'engine', {get: () => engine});
  return Object.assign(t, {
    commands: cmds,
    css: {},
    /** The app decides the engine for every document source that does not name its own. */
    configure({engine: e} = {}) {
      if (!e) return;
      engine = e;
      changed();
    },
    /** Add a source. The same id stacks (the newest is live); the disposer pops back to the previous one. */
    provide(source) {
      if (DEV && (!source?.id || !(source.search || source.documents))) throw new TypeError('search.provide: {id, label} and search() or documents()');
      const s = {...source}, list = stacks.get(s.id) ?? stacks.set(s.id, []).get(s.id);
      const tick = () => t.dispatchEvent(new Event('state'));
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
     * `>` narrows to commands; the top hit is a command; each source is its own section. `commands: true`
     * needs the search installed with the commands driver. `defer(name)` takes a plain command's name to run once the host
     * surface has closed (a host that closes on `onDone`); without it the command runs at once. A setting row (`row.setting`)
     * from a source whose `events` is the settings driver carries its live control beside the option.
     */
    pick({sources: ids, commands: want, onPick, live, onPaint, defer, ...rest} = {}) {
      const withCommands = !!want && !!cmds;
      const p = picker(ui).create({
        label: tr => tr('Search'), flags: cmds?.flags, ...rest,
        sources: text => {
          if (withCommands && text.startsWith('>')) return [toPick(cmdSource, true)];
          const all = sources().filter(s => !ids || ids.includes(s.id)).map(s => (withCommands ? deduped(s) : toPick(s)));
          return withCommands ? [toPick(top), ...all, toPick(cmdSource)] : all;
        },
        live: row => {
          if (row.cmd) return cmds.get(row.id) && commandRow(cmds.get(row.id));
          const src = stacks.get(row.from)?.at(-1), f = src?.live?.(row) ?? live?.(row), c = controlOf(src, row);
          return c ? {...f, ctl: c} : f;
        },
        onPaint: p => { for (const s of sources()) s.paint?.(p); onPaint?.(p); },
        onAction: (row, meta) => stacks.get(meta.source)?.at(-1)?.act?.(row, meta.pick),
        async onAccept(row, meta) {
          if (row.cmd) return runCommand(ui, cmds, row.id, {source: 'search', defer});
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
      cmds?.removeEventListener('registry', reindexCommands);
      stacks.clear();
    },
  });
}

// <x3ui-app-search [commands] [sources="a,b"] [presentation="inline|dialog|sheet"] [keys="Mod+K"] [placeholder] [label]>
// Inline by default: a visible field with its results beneath, and Tab leaves it (no scope chips, so no trap).
function define(win) {
  if (win.customElements.get('x3ui-app-search')) return;
  win.customElements.define('x3ui-app-search', class X3Search extends win.HTMLElement {
    connectedCallback() {
      const g = n => this.getAttribute(n) ?? undefined;
      const presentation = g('presentation') ?? 'inline', inline = presentation === 'inline';
      const ui = uiOf(this), search = driverOf('app-search', this);
      if (!search) return;
      let from = null; // where Mod+K came from: Escape out of the field goes back there
      const opts = {
        container: this, commands: this.hasAttribute('commands'), placeholder: g('placeholder'), label: g('label') ?? undefined,
        sources: g('sources')?.split(',').map(s => s.trim()),
        onPick: (row, meta) => this.dispatchEvent(new CustomEvent('x3ui-pick', {bubbles: true, composed: true, detail: {...meta, row}})),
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
      const cmds = search.commands;
      this.off = keys.length && cmds ? cmds.register({
        name: `appSearch.open${this.id ? `.${this.id}` : ''}`, label: ui.i18n.cell(this, tr => tr('Search'), 'x3ui'), icon: 'search', group: 'App',
        keys, allowInEditable: true, listed: false, run: () => {
          if (!inline) return p.open();
          // An inline field the page hides (a phone layout) cannot take focus: the palette, if loaded, answers.
          if (this.checkVisibility()) { const a = deepActive(ui.doc); if (a !== p.input && a !== ui.doc.body) from = a; p.input.focus(); } else if (cmds.has('palette.open')) cmds.invoke('palette.open');
        },
      }) : null;
    }
    disconnectedCallback() { this.off?.(); this.pick?.dispose(); this.sheet?.()?.dispose(); this.pick = null; }
    open(text) { this.pick?.open(text); }
    close() { this.pick?.close(); }
  });
}

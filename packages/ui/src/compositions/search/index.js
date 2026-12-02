// @3sln/ui/search: a registry apps plug result sources into, and `<x3ui-search>` over `ui.pick`.
// Importing it registers `ui.search` and the element through install()'s seams; core never loads it.
//
//   ui.search.provide({id, label, search(text, {signal}) {...}})        a retrieving source (may stream)
//   ui.search.provide({id, label, documents: () => docs, open(doc)})    a source of documents an engine indexes
//   ui.search.configure({engine})                                       lexical() by default; the APP decides
//   ui.search.open(text)  /  <x3ui-search commands>                      the dialog / the inline field
//
// Sources are sections: scores are never compared across them. Failure, timeout and "still searching"
// are `ui.pick`'s contract (one final per source), so a failing source reads "unavailable", never "No results".
import {registerElements, registerService} from '../../core/registry.js';
import {DEV} from '#dev';
import {commandRow as cmdRow, runCommand} from '../pick/commands.js'; // shared with the palette
import {lexical, prepare, score} from './lexical.js';

export {lexical} from './lexical.js';

export function createSearch(ui) {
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
      for (const d of ui.commands.asSource().documents()) {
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
  const reindexCommands = () => { commands.ix = null; };
  const commands = {
    id: 'commands', label: tr => tr('Commands'), order: 1000, minQuery: 0, engine: lexical(),
    documents: () => ui.commands.asSource().documents(),
    toRow: d => { const s = ui.commands.get(d.id); return s?.enabled ? commandRow(s) : null; },
    suggest: () => ui.commands.list().filter(s => s.listed && s.label && s.enabled).sort((a, b) => b.priority - a.priority).slice(0, 6).map(commandRow),
  };
  ui.commands?.addEventListener('registry', reindexCommands);
  // The top hit comes only from available commands, and is decided in the same turn as the first paint.
  const top = {
    id: 'top', label: tr => tr('Top hit'), order: 2e4, limit: 1,
    search(text) {
      let best;
      for (const d of ui.commands.asSource().documents()) {
        const s = ui.commands.get(d.id), r = s?.enabled && score(text, prepare(d, {title: 1}), {title: 1});
        if (r && r.score >= 1.1 && (!best || r.score > best.r.score)) best = {s, r};
      }
      return best ? [{...commandRow(best.s), matches: best.r.matches}] : [];
    },
  };

  const commandRow = s => cmdRow(ui, s, {cmd: true, noRecent: true});

  return Object.assign(t, {
    get engine() { return engine; },
    /** The app decides the engine for every document source that does not name its own. */
    configure({engine: e} = {}) {
      if (!e) return;
      engine = e;
      changed();
    },
    /** Add a source. The same id stacks (the newest is live); the disposer pops back to the previous one. */
    provide(source) {
      if (DEV && (!source?.id || !(source.search || source.documents))) throw new TypeError('ui.search.provide: {id, label} and search() or documents()');
      const s = {...source}, list = stacks.get(s.id) ?? stacks.set(s.id, []).get(s.id);
      list.push(s);
      changed();
      return () => {
        const i = list.indexOf(s);
        if (i < 0) return;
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
     * A `ui.pick` over the registered sources: {sources?: ids, commands?: boolean, onPick(row, {source, doc}), ...pick options}.
     * `>` narrows to commands; the top hit is a command; each source is its own section.
     */
    pick({sources: ids, commands: withCommands, onPick, live, ...rest} = {}) {
      const p = ui.pick({
        label: tr => tr('Search'), ...rest,
        sources: text => {
          if (withCommands && text.startsWith('>')) return [toPick(commands, true)];
          const all = sources().filter(s => !ids || ids.includes(s.id)).map(s => (withCommands ? deduped(s) : toPick(s)));
          return withCommands ? [toPick(top), ...all, toPick(commands)] : all;
        },
        live: row => (row.cmd ? (ui.commands.get(row.id) && commandRow(ui.commands.get(row.id))) : live?.(row)),
        async onAccept(row, meta) {
          if (row.cmd) return runCommand(ui, row.id, {source: 'search'});
          const s = stacks.get(meta.source)?.at(-1), doc = (await s?.ix?.p)?.get(String(row.id)) ?? row;
          onPick?.(row, {source: meta.source, doc});
          await s?.open?.(doc, row);
          if (row.href) ui.win.location.assign(row.href);
          return 'close';
        },
      });
      p.track(t, {state: 'none', registry: 'change'}); // a source added or removed re-runs the search; ticks never do
      if (withCommands) p.track(ui.commands);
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
      ui.commands?.removeEventListener('registry', reindexCommands);
      stacks.clear();
    },
  });
}

registerService('search', ui => createSearch(ui));

// <x3ui-search [commands] [sources="a,b"] [presentation="inline|dialog|sheet"] [keys="Mod+K"] [placeholder] [label]>
// Inline by default: a visible field with its results beneath, and Tab leaves it (no scope chips, so no trap).
registerElements((ui, win) => {
  if (win.customElements.get('x3ui-search')) return;
  win.customElements.define('x3ui-search', class X3Search extends win.HTMLElement {
    connectedCallback() {
      const g = n => this.getAttribute(n) ?? undefined;
      const presentation = g('presentation') ?? 'inline', inline = presentation === 'inline';
      const p = this.pick = ui.search.pick({
        presentation, collapsible: inline, onEscape: () => this.pick.input.blur(), container: this, commands: this.hasAttribute('commands'), placeholder: g('placeholder'), label: g('label') ?? undefined,
        sources: g('sources')?.split(',').map(s => s.trim()),
        recents: inline ? undefined : {key: `search:${this.id || 'element'}`}, // never 'search' (ui.search.open's list)
        onPick: (row, meta) => this.dispatchEvent(new CustomEvent('x3ui-pick', {bubbles: true, composed: true, detail: {...meta, row}})),
      });
      const keys = (g('keys') ?? 'Mod+K').split(',').map(k => k.trim()).filter(Boolean);
      this.off = keys.length ? ui.commands.register({
        name: `search.open${this.id ? `.${this.id}` : ''}`, label: () => ui.i18n.text(this, tr => tr('Search'), 'x3ui'), icon: 'search', group: 'App',
        keys, allowInEditable: true, listed: false, run: () => {
          if (!inline) return p.open();
          // An inline field the page hides (a phone layout) cannot take focus: the palette, if loaded, answers.
          if (this.checkVisibility()) p.input.focus(); else if (ui.commands.has('palette.open')) ui.commands.invoke('palette.open');
        },
      }) : null;
    }
    disconnectedCallback() { this.off?.(); this.pick?.dispose(); this.pick = null; }
    open(text) { this.pick?.open(text); }
    close() { this.pick?.close(); }
  });
});

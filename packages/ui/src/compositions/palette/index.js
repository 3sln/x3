// @3sln/ui/palette: the commands view over a pick. `install(ui).open()`, `<x3ui-command-palette>` and the
// `palette.open` command (Mod+K, Mod+Shift+P, remappable) all open the same surface.
//
// Sections are command groups (groups that hold something live because of the current context come first,
// and such rows carry their context as chips). Unavailable commands are hidden unless `showUnavailable`.
// Toggles stay open and show their state; choice and range commands ask in the same field; a plain command
// runs after the palette has closed (focus and context are back where the user was). A leading `>` is
// ignored, so the same text works in a search that offers commands too.
import {single, uiOf} from '../../internal/driver.js';
import {fold, install as picker} from '../pick/index.js';
import {commandRow, runCommand} from '../pick/commands.js'; // shared with search

export {commandRow, runCommand};
export const KEYS = ['Mod+K', 'Mod+Shift+P'];

/** The commands source for a pick (search reuses it for `>`): `run(text)` lists or filters the registry. */
export function commandsSource(ui, {showUnavailable = false, label, order = 5} = {}) {
  const P = f => ui.i18n.text(ui.doc.body, f, 'x3ui.palette');
  const list = () => ui.commands.list().filter(s => s.listed && s.label && (s.enabled || showUnavailable));
  const api = {
    id: 'commands', order, label: label ?? (() => P(t => t('Commands'))), list,
    run(text) {
      const words = fold(text.replace(/^\s*>/, '')).split(/\s+/).filter(Boolean);
      const rows = [], groups = new Map();
      for (const s of list()) {
        const title = fold(s.label), at = words.map(w => title.indexOf(w));
        if (!words.every((w, i) => at[i] >= 0 || fold([s.group, s.description, ...s.aliases].join(' ')).includes(w))) continue;
        const row = commandRow(ui, s);
        if (words.length) rows.push({...row, at: Math.min(...at.map(i => (i < 0 ? 1e3 : i))), p: s.priority, matches: words.map((w, i) => at[i] >= 0 && [at[i], at[i] + w.length]).filter(Boolean)});
        else {
          const g = groups.get(s.group) ?? groups.set(s.group, {rows: [], here: false}).get(s.group);
          g.here ||= s.enabled && !!s.when;
          g.rows.push({...row, p: s.priority});
        }
      }
      if (words.length) return rows.sort((a, b) => a.at - b.at || b.p - a.p);
      return [...groups].flatMap(([label, g], i) => g.rows.sort((a, b) => b.p - a.p)
        .map(r => ({...r, section: {id: `g:${label}`, label, order: (g.here ? 2 : 1) - i / 1e3}})));
    },
  };
  return api;
}

/**
 * The palette for `ui`: `{open(text), close(), pick, css, dispose()}`. Registers `palette.open` (+ keys) and
 * defines `<x3ui-command-palette>`. Options: {keys, showUnavailable, presentation, placeholder, recents}.
 */
export function install(ui, options = {}) {
  return single('palette', ui, options, () => createPalette(ui, options), define);
}

export function createPalette(ui, {keys = KEYS, showUnavailable = false, presentation = 'auto', placeholder, recents = 'palette'} = {}) {
  const P = f => ui.i18n.text(ui.doc.body, f, 'x3ui.palette');
  const src = commandsSource(ui, {showUnavailable});
  const offs = [];
  let pick = null, after = null, shown = '';
  const ids = () => src.list().map(s => s.name).join();
  const build = () => {
    pick = picker(ui).create({
      sources: [src], presentation, recents: recents && {key: recents},
      label: () => P(t => t('Command palette')), placeholder: placeholder ?? (() => P(t => t('Run a command…'))), empty: () => P(t => t('No commands')),
      live: row => { const s = ui.commands.get(row.id); return s ? commandRow(ui, s) : {disabled: true, why: ''}; },
      onClose: () => { const name = after; after = null; if (name) setTimeout(() => ui.commands.invoke(name, undefined, {source: 'palette'}), 0); },
      onAccept: row => runCommand(ui, row.id, {defer: name => { after = name; }}),
    });
    // Ticks repaint rows; a registry change re-queries; so does a change in WHICH commands are available.
    offs.push(pick.track(ui.commands), (() => {
      const on = () => { if (pick.isOpen && ids() !== shown) { shown = ids(); pick.requery(); } };
      ui.commands.addEventListener('change', on);
      return () => ui.commands.removeEventListener('change', on);
    })());
    return pick;
  };
  const api = {
    open(text = '') { shown = ids(); (pick ?? build()).open(text); },
    close() { pick?.close(); },
    get pick() { return pick ?? build(); },
    css: {},
    dispose() { offs.splice(0).forEach(f => f()); off(); pick?.dispose(); },
  };
  const off = keys === false ? () => {} : ui.commands.register({
    name: 'palette.open', label: () => P(t => t('Command palette')), icon: 'command', group: 'App', keys,
    allowInEditable: true, listed: false, run: () => api.open(),
    priority: -10, // below <x3ui-search>'s Mod+K (priority 0): with both loaded Mod+K opens search; palette keeps Mod+Shift+P
  });
  return api;
}

function define(win) {
  if (win.customElements.get('x3ui-command-palette')) return;
  // <x3ui-command-palette keys="Mod+K, Mod+Shift+P" show-unavailable presentation="dialog">: its own palette, so
  // removing a second element leaves the first (and `palette.open`) intact: command registrations stack.
  win.customElements.define('x3ui-command-palette', class extends win.HTMLElement {
    #p = null;
    get palette() { return this.#p; }
    open(text) { this.#p?.open(text); }
    close() { this.#p?.close(); }
    connectedCallback() {
      this.style.display = 'none';
      const k = this.getAttribute('keys');
      const ui = uiOf(this);
      if (ui) this.#p = createPalette(ui, {
        keys: k == null ? KEYS : k.split(',').map(s => s.trim()).filter(Boolean),
        showUnavailable: this.hasAttribute('show-unavailable'), presentation: this.getAttribute('presentation') ?? 'auto',
        placeholder: this.getAttribute('placeholder') ?? undefined,
      });
    }
    disconnectedCallback() { this.#p?.dispose(); this.#p = null; }
  });
}

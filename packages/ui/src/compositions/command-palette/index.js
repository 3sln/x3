// @3sln/ui/command-palette: the commands view over a pick. `install(ui, {commands}).open()`, `<x3ui-command-palette>`
// and the `palette.open` command (Mod+K, Mod+Shift+P, remappable) all open the same surface.
//
// Sections are command groups (groups that hold something live because of the current flags come first,
// and such rows carry their flags as chips). Unavailable commands are hidden unless `showUnavailable`.
// A command with params asks them in the same field, one step per field; a plain command
// runs after the palette has closed (focus and flags are back where the user was). A leading `>` is
// ignored, so the same text works in a search that offers commands too.
import {DEV} from '#dev';
import {single, uiOf, driverOf, sheet} from '../../internal/driver.js';
import {fold, install as picker} from '../pick/index.js';
import {commandRow, runCommand} from '../pick/commands.js'; // shared with search
import {prepare, score} from '../app-search/lexical.js'; // the same matcher search uses: abbreviations, a transposition
import {matches} from '../../core/keys-identity.js';
import {hover} from '../../core/tokens.js';

export {commandRow, runCommand};
export const KEYS = ['Mod+K', 'Mod+Shift+P'];
// the "Add shortcut" row action (the pick's sibling action button): shown on the highlighted or hovered row, for a pointer; Alt+Enter from the field
const ADD_CSS = `${hover('.line:not(:hover) .row[aria-selected=false]+.act{visibility:hidden}')}
@media not (any-pointer:fine){.act{display:none}}
@container style(--x3-input:touch){.act{display:none}}`;

/** The commands source for a pick: `run(text)` lists or filters the commands driver. */
export function commandsSource(ui, commands, {showUnavailable = false, label, order = 5} = {}) {
  const P = f => ui.i18n.text(ui.doc.body, f, 'x3ui.command-palette');
  const list = () => commands.list().filter(s => s.listed && s.label && (s.enabled || showUnavailable));
  const api = {
    id: 'commands', order, label: label ?? (() => P(t => t('Commands'))), list,
    run(text) {
      const q = text.replace(/^\s*>/, '').trim(), F = {title: 1, keywords: 0.8, subtitle: 0.5, group: 0.5}, groups = new Map();
      for (const s of list()) {
        const row = commandRow(commands, s, {cmd: true}), g = groups.get(s.group) ?? groups.set(s.group, {rows: [], here: false, best: 0}).get(s.group);
        if (q) {
          const r = score(q, prepare({title: s.label, keywords: s.aliases.join(' '), subtitle: s.description, group: s.group}, F), F);
          if (!r || r.score < 0.2) continue;
          g.best = Math.max(g.best, r.score);
          g.rows.push({...row, sc: r.score, p: s.priority, matches: r.matches});
        } else {
          g.here ||= s.enabled && !!s.when;
          g.rows.push({...row, p: s.priority});
        }
      }
      // sections stay the command groups while typing: ranked within a group, and groups by their best hit
      return [...groups].filter(([, g]) => g.rows.length).flatMap(([label, g], i) => g.rows.sort((a, b) => b.sc - a.sc || b.p - a.p)
        .map(r => ({...r, section: {id: `g:${label}`, label, order: (q ? g.best : g.here ? 2 : 1) - i / 1e3}})));
    },
  };
  return api;
}

/**
 * The palette for `ui`: `{open(text), close(), pick, css, dispose()}`. Registers `palette.open` (+ shortcuts) and
 * defines `<x3ui-command-palette>`. Options: {commands (the commands driver), keymap (the keymap driver: rows get
 * "Add shortcut"), shortcuts, showUnavailable, presentation, placeholder, recents}.
 */
export function install(ui, options = {}) {
  return single('command-palette', ui, options, () => createPalette(ui, options), define);
}

export function createPalette(ui, {commands, keymap = null, shortcuts = KEYS, showUnavailable = false, presentation = 'auto', placeholder, recents = 'palette'} = {}) {
  if (DEV && !commands?.register) throw new TypeError('@3sln/ui/command-palette: install(ui, {commands}) needs the commands driver');
  const P = f => ui.i18n.text(ui.doc.body, f, 'x3ui.command-palette');
  const src = commandsSource(ui, commands, {showUnavailable});
  const offs = [];
  let pick = null, after = null, shown = '';
  const ids = () => src.list().map(s => s.name).join();
  // close, then open the shortcut editor at that command
  const addShortcut = name => { pick.close(); setTimeout(() => keymap.edit(name), 0); };
  const keyHint = () => P(t => t('{keys} adds a shortcut to the highlighted command', {keys: commands.bindings?.format('Alt+Enter') ?? 'Alt+Enter'}));
  const nameOf = row => row.id.split('\0').at(-1); // a Recent row's id carries its source
  const build = () => {
    pick = picker(ui).create({
      sources: [src], presentation, recents: recents && {key: recents}, flags: commands.flags,
      label: () => P(t => t('Command palette')), placeholder: placeholder ?? (() => P(t => t('Run a command…'))), empty: () => P(t => t('No commands')),
      live: row => {
        if (pick.step) return null;
        const s = commands.get(row.id), f = s ? commandRow(commands, s, {cmd: true}) : row.cmd ? {disabled: true, why: ''} : null;
        return keymap && commands.get(nameOf(row)) ? {...f, act: {icon: 'keyboard', label: P(t => t('Add shortcut')), hint: keyHint()}} : f;
      },
      onAction: row => addShortcut(nameOf(row)),
      onClose: () => { const name = after; after = null; if (name) setTimeout(() => commands.invoke(name, undefined, {source: 'palette'}), 0); },
      onAccept: row => runCommand(ui, commands, row.id, {defer: name => { after = name; }}),
    });
    if (keymap) {
      const root = pick.host.shadowRoot;
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet(ui, ADD_CSS)];
      pick.hint(t => t('{keys} adds a shortcut to the highlighted command', {keys: commands.bindings?.format('Alt+Enter') ?? 'Alt+Enter'}), 'x3ui.command-palette');
      // capture at the root, so the field's own Enter never sees it
      root.addEventListener('keydown', e => {
        const name = pick.active?.id;
        if (e.key !== 'Enter' || !e.altKey || e.ctrlKey || e.metaKey || e.isComposing || !commands.get(name)) return;
        e.preventDefault(); e.stopPropagation();
        addShortcut(name);
      }, true);
    }
    // the opening chord, pressed inside the open palette, closes it (the field keeps keys from the app's shortcuts)
    pick.host.shadowRoot.addEventListener('keydown', e => {
      const ks = shortcuts === false ? [] : commands.bindings?.keysOf?.('palette.open') ?? shortcuts, env = {mac: commands.bindings?.isMac};
      if (e.isComposing || !ks.some(k => { try { return matches(k, e, env); } catch { return false; } })) return;
      e.preventDefault(); e.stopPropagation();
      pick.close();
    }, true);
    // Ticks repaint rows; a registry change re-queries; so does a change in WHICH commands are available.
    offs.push(pick.track(commands), (() => {
      const on = () => { if (pick.isOpen && ids() !== shown) { shown = ids(); pick.requery(); } };
      commands.addEventListener('change', on);
      return () => commands.removeEventListener('change', on);
    })());
    return pick;
  };
  const api = {
    commands, keymap,
    open(text = '') { shown = ids(); (pick ?? build()).open(text); },
    /** Open at command `name`'s params (one step per field), then run it. Keys and bound controls without a payload come here. */
    async ask(name) {
      const r = await runCommand(ui, commands, name, {source: 'palette'}); // answered in the palette: it runs from there
      if (!r?.ask) return;
      api.open();
      pick.ask(r.ask);
    },
    close() { pick?.close(); },
    get pick() { return pick ?? build(); },
    css: {},
    dispose() { offs.splice(0).forEach(f => f()); off(); pick?.dispose(); },
  };
  offs.push(commands.configure({ask: name => api.ask(name)}));
  const off = shortcuts === false ? () => {} : commands.register({
    name: 'palette.open', label: ui.i18n.cell(ui.doc.body, t => t('Command palette'), 'x3ui.command-palette'), icon: 'command', group: ui.i18n.cell(ui.doc.body, t => t('App'), 'x3ui'), keys: shortcuts,
    allowInEditable: true, listed: false, run: () => api.open(),
    priority: -10, // below <x3ui-app-search>'s Mod+K (priority 0): with both loaded Mod+K opens search; palette keeps Mod+Shift+P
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
      const ui = uiOf(this), d = driverOf('command-palette', this), commands = d?.commands;
      if (ui && commands) this.#p = createPalette(ui, {
        commands, keymap: d.keymap, shortcuts: k == null ? KEYS : k.split(',').map(s => s.trim()).filter(Boolean),
        showUnavailable: this.hasAttribute('show-unavailable'), presentation: this.getAttribute('presentation') ?? 'auto',
        placeholder: this.getAttribute('placeholder') ?? undefined,
      });
    }
    disconnectedCallback() { this.#p?.dispose(); this.#p = null; }
  });
}

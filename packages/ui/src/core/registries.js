// The registries every install has: `ui.flags` (app context flags), `ui.bindings` (key bindings), `ui.commands` and
// `ui.prefs` (preferences over stores), and the elements over them: <x3ui-command>, <x3ui-command-keybinding> and
// <x3ui-preferences> (its screen, dodo and the adaptive fields load when the first one connects).
import {createFlags} from './flags.js';
import {createKeys} from './bindings.js';
import {createCommands, defineCommand, defineKeybinding} from './commands.js';
import {createPrefs} from './prefs.js';
import {localStore} from './stores.js';
import {schemaOf} from './fields.js';
import {uiOf} from './popover.js';

/** The localStorage key prefix of `app`'s preferences. */
export const prefsPrefix = app => `x3ui:v1:app:${app}:preferences:`;

/**
 * Mount the registries on `ui`. Options: `bindings: {platform, layout}` (the keyboard), `prefs: {stores, scope, link}`
 * (as `ui.prefs.configure`). Returns the disposer.
 */
export function registries(ui, {bindings, prefs} = {}) {
  const {win, doc, layers} = ui, fields = schemaOf(ui);
  const flags = ui.flags = createFlags({window: win});
  const keys = ui.bindings = createKeys({...bindings, window: win, layers});
  const commands = ui.commands = createCommands({flags, bindings: keys, fields, layers, doc});
  let storage = null;
  try { storage = win.localStorage; } catch { /* blocked: values last for the page */ }
  // a link is an href ('#…' stays in this document, whatever its base) or a command `{command, args}`
  const go = l => (typeof l === 'string' ? (l[0] === '#' ? win.location.hash = l : win.location.assign(l)) : commands.invoke(l.command, l.args, {source: 'preferences'}));
  ui.prefs = createPrefs({fields, local: localStore({storage, events: win, prefix: prefsPrefix(ui.app)}), go, group: ui.i18n.cell(doc.documentElement, t => t('General'), 'x3ui')});
  if (prefs) ui.prefs.configure(prefs);
  return () => { ui.prefs.dispose(); commands.dispose(); keys.dispose(); flags.dispose(); };
}

/** Define the registries' elements on `win`. */
export function defineRegistryElements(win) {
  defineCommand({window: win});
  defineKeybinding(win);
  if (win.customElements.get('x3ui-preferences')) return;
  // <x3ui-preferences [group]>: the screen
  win.customElements.define('x3ui-preferences', class extends win.HTMLElement {
    static observedAttributes = ['group'];
    #v = null; #gen = 0; #ready = Promise.resolve();
    /** The open group's label. Setting it opens that group. */
    get group() { return this.#v?.group ?? this.getAttribute('group'); }
    set group(g) { this.#v ? this.#v.open(g) : this.setAttribute('group', g); }
    /** Resolves once the screen has rendered (it loads on first connect). */
    get ready() { return this.#ready; }
    connectedCallback() {
      const ui = uiOf(this), g = ++this.#gen;
      // a removed iframe unloads its document but keeps its elements connected: never mount into it
      if (ui) this.#ready = import('./preferences-view.js').then(m => m.connect(this, ui, () => g === this.#gen && this.isConnected && !!this.ownerDocument.defaultView)).then(v => { if (v) this.#v = v; });
    }
    disconnectedCallback() { this.#gen++; this.#v?.dispose(); this.#v = null; }
    attributeChangedCallback(_, __, v) { if (v != null) this.#v?.open(v); }
  });
}

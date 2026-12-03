// @3sln/ui/settings: persistent, schema'd preferences for one app. `settings.install(ui, {fields, commands?,
// stores?, link?, keymap?, dodo?})` returns the prefs driver and defines <x3ui-settings>. Values live in stores (the
// Cell protocol: `{cell(id), set(id, value)}`); the built-in local store keeps them in localStorage under
// `x3ui:v1:app:<app>:settings:<id>`. With `commands`, toggles, choices and ranges are commands too.
import {DEV} from '#dev';
import {single, driverOf, uiOf} from '../../internal/driver.js';
import {createPrefs} from './prefs.js';
import {localStore} from './store.js';
import {settingsSource} from './source.js';
import {dodoFor} from '../../internal/dodo.js';

export {localStore} from './store.js';
export {createPrefs} from './prefs.js';

/** The localStorage key prefix of `app`'s settings. */
export const prefix = app => `x3ui:v1:app:${app}:settings:`;

/**
 * The settings driver for `ui`. Options: `fields` (required: the fields driver), `commands` (settings become
 * commands), `stores: {local?, synced?}` (local defaults to localStorage), `link(def)` (the default link back to
 * the app's own settings UI), `keymap` (the view links to the shortcuts editor), `app` (default `ui.app`), `toast` (the toast driver: "Reset all" offers Undo there, else inline), `dodo` (the
 * dodo instance <x3ui-settings> renders with; default: one shared instance, loaded when the first screen renders).
 */
export function install(ui, options = {}) {
  return single('settings', ui, options, () => {
    const {fields, commands = null, stores = {}, link = null, keymap = null, app = ui.app ?? 'app', dodo = null, toast = null} = options;
    if (DEV && !fields?.control) throw new TypeError('@3sln/ui/settings: install(ui, {fields}) needs the fields driver');
    let storage = null;
    try { storage = ui.win.localStorage; } catch { /* blocked: values last for the page */ }
    const local = stores.local ?? localStore({storage, events: ui.win, prefix: prefix(app)});
    // a '#…' link stays in the surface's own document (its base may be the embedding page's)
    const go = l => (typeof l === 'string' ? (l.startsWith('#') ? ui.win.location.hash = l : ui.win.location.assign(l)) : commands?.invoke(l.command, l.args, {source: 'settings'}));
    const prefs = createPrefs({fields, commands, stores: {local, synced: stores.synced}, link, go});
    return Object.assign(prefs, {
      keymap, dodo, toast,
      /** A search source over the listed settings: `search.provide(prefs.source())`. */
      source: o => settingsSource(ui, prefs, o),
      css: {},
    });
  }, defineView);
}

// <x3ui-settings [group]>: the screen (./view.js) and dodo load on demand when the first one connects.
function defineView(win) {
  if (win.customElements.get('x3ui-settings')) return;
  win.customElements.define('x3ui-settings', class X3Settings extends win.HTMLElement {
    static observedAttributes = ['group'];
    #v = null; #gen = 0;
    /** The open group's label. Setting it opens that group. */
    get group() { return this.#v?.group ?? this.getAttribute('group'); }
    set group(g) { this.#v ? this.#v.open(g) : this.setAttribute('group', g); }
    /** Resolves once the screen has rendered (it loads on first connect). */
    get ready() { return this.#ready; }
    #ready = Promise.resolve();
    connectedCallback() {
      const ui = uiOf(this), p = driverOf('settings', this), g = ++this.#gen;
      // a removed iframe unloads its document but keeps its elements connected: never mount into it
      if (p) this.#ready = Promise.all([import('./view.js'), dodoFor(p.dodo)]).then(([m, kit]) => { if (g === this.#gen && this.isConnected && this.ownerDocument.defaultView) this.#v = m.mount(this, ui, p, kit); });
    }
    disconnectedCallback() { this.#gen++; this.#v?.dispose(); this.#v = null; }
    attributeChangedCallback(_, __, v) { if (v != null) this.#v?.open(v); }
  });
}

// @3sln/ui/preferences: schema'd values the person chooses, for one app. `preferences.install(ui, {fields, commands?,
// stores?, scope?, link?, keymap?, dodo?})` returns the prefs driver and defines <x3ui-preferences>. Values live in
// stores (the Cell protocol: `{cell(id), set(id, value)}`), one per scope token; without `stores` there is one, `local`,
// which keeps them in localStorage under `x3ui:v1:app:<app>:preferences:<id>`.
import {DEV} from '#dev';
import {single, driverOf, uiOf} from '../../internal/driver.js';
import {createPrefs} from './prefs.js';
import {localStore} from './store.js';
import {preferencesSource} from './source.js';
import {dodoFor} from '../../internal/dodo.js';

export {localStore, memoryStore} from './store.js';
export {createPrefs} from './prefs.js';

/** The localStorage key prefix of `app`'s preferences. */
export const prefix = app => `x3ui:v1:app:${app}:preferences:`;

/**
 * The preferences driver for `ui`. Options: `fields` (required: the fields driver), `commands` (a `{command, args}` link
 * runs through it), `stores` (`{[scope]: store}`, or `local => ({...})` given the built-in localStorage store; default
 * `{local}`), `scope` (the token a preference without one uses; default: the only store), `link(def)` (the default link back to
 * the app's own preferences UI), `keymap` (the view links to the shortcuts editor), `app` (default `ui.app`), `toast` (the toast driver: "Reset all" offers Undo there, else inline), `dodo` (the
 * dodo instance <x3ui-preferences> renders with; default: one shared instance, loaded when the first screen renders).
 */
export function install(ui, options = {}) {
  return single('preferences', ui, options, () => {
    const {fields, commands = null, stores = null, scope = null, link = null, keymap = null, app = ui.app ?? 'app', dodo = null, toast = null} = options;
    if (DEV && !fields?.control) throw new TypeError('@3sln/ui/preferences: install(ui, {fields}) needs the fields driver');
    let storage = null;
    try { storage = ui.win.localStorage; } catch { /* blocked: values last for the page */ }
    const local = () => localStore({storage, events: ui.win, prefix: prefix(app)});
    const map = typeof stores === 'function' ? stores(local()) : stores ?? {local: local()};
    // a '#…' link stays in the surface's own document (its base may be the embedding page's)
    const go = l => (typeof l === 'string' ? (l.startsWith('#') ? ui.win.location.hash = l : ui.win.location.assign(l)) : commands?.invoke(l.command, l.args, {source: 'preferences'}));
    const prefs = createPrefs({fields, commands, stores: map, scope, link, go, group: ui.i18n.cell(ui.doc.documentElement, t => t('General'), 'x3ui')});
    return Object.assign(prefs, {
      keymap, dodo, toast,
      /** A search source over the listed preferences: `search.provide(prefs.source())`. */
      source: o => preferencesSource(ui, prefs, o),
      css: {},
    });
  }, defineView);
}

// <x3ui-preferences [group]>: the screen (./view.js) and dodo load on demand when the first one connects.
function defineView(win) {
  if (win.customElements.get('x3ui-preferences')) return;
  win.customElements.define('x3ui-preferences', class X3Preferences extends win.HTMLElement {
    static observedAttributes = ['group'];
    #v = null; #gen = 0;
    /** The open group's label. Setting it opens that group. */
    get group() { return this.#v?.group ?? this.getAttribute('group'); }
    set group(g) { this.#v ? this.#v.open(g) : this.setAttribute('group', g); }
    /** Resolves once the screen has rendered (it loads on first connect). */
    get ready() { return this.#ready; }
    #ready = Promise.resolve();
    connectedCallback() {
      const ui = uiOf(this), p = driverOf('preferences', this), g = ++this.#gen;
      // a removed iframe unloads its document but keeps its elements connected: never mount into it
      if (p) this.#ready = Promise.all([import('./view.js'), dodoFor(p.dodo)]).then(([m, kit]) => { if (g === this.#gen && this.isConnected && this.ownerDocument.defaultView) this.#v = m.mount(this, ui, p, kit); });
    }
    disconnectedCallback() { this.#gen++; this.#v?.dispose(); this.#v = null; }
    attributeChangedCallback(_, __, v) { if (v != null) this.#v?.open(v); }
  });
}

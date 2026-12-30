// @3sln/x3/install-app: an offer to install the app. `install(ui, options)` returns the driver: `state`, a cell ('ready': the browser's
// own dialog can open; 'manual': the steps can be shown; 'installed'; 'unavailable'), `show()` (does the one that fits),
// `offer()` (asks
// in a sheet or dialog, once ever), `card(el)` (the offer as a card in the page, until dismissed) and `steps`. While it can do something
// there is an `app.install` command, so the palette, "⋯" and a settings row have it. The card, the words and the pictures load lazily (view.js).
import {single} from '../../internal/driver.js';
import {cell, derive} from '../../internal/cells.js';
import {platformOf, apart, STEPS} from './platform.js';

export {platformOf, STEPS};

/**
 * The install driver for `ui`. Options: `name` (default: the page's application-name, else its title), `icon` (a URL; default
 * the page's touch icon or icon), `reasons` (a few short strings or cells), `note` (a line shown with the steps, such as how
 * to bring data along), `before` (what has to come first where the installed app starts empty: `{text, label, run, done}`, a line, its
 * button, what that does, and an optional cell that is true once it is done), `aliases` (other words that find the command) and `platform` (a key of `STEPS`, or null: overrides the browser's, for demos).
 */
export const install = (ui, options = {}) => single('install-app', ui, options, () => driver(ui, options));

function driver(ui, options) {
  const {win, doc} = ui, nav = win.navigator, ac = new win.AbortController(), o = {signal: ac.signal};
  const platform = 'platform' in options ? options.platform : platformOf({ua: nav.userAgent, touch: nav.maxTouchPoints});
  const mode = win.matchMedia('(display-mode:standalone),(display-mode:minimal-ui),(display-mode:window-controls-overlay)');
  let event = win.x3InstallPrompt ?? null, done = false, view = null, off = null; // the page's head can keep an event that came early
  const state = cell('unavailable');
  const sync = () => state.setValue(done || mode.matches || nav.standalone ? 'installed' : event ? 'ready' : STEPS[platform] ? 'manual' : 'unavailable');
  win.addEventListener('beforeinstallprompt', e => { e.preventDefault(); event = e; done = false; sync(); }, o);
  win.addEventListener('appinstalled', () => { done = true; event = null; sync(); }, o);
  mode.addEventListener('change', sync, o);
  sync();
  const offPref = ui.prefs?.define([{id: 'install.dismissed', type: 'toggle', label: 'dismissed', listed: false, default: false}]);
  const asked = () => ui.prefs?.cell('install.dismissed').getValue() === true;
  const can = () => state.getValue() === 'ready' || state.getValue() === 'manual';
  const load = () => (view ??= import('./view.js'));

  const command = () => {
    if (can() && !off) off = ui.commands?.register({name: 'app.install', icon: 'download', group: ui.i18n.cell(doc.documentElement, t => t('App'), 'x3'), aliases: options.aliases, label: ui.i18n.cell(doc.documentElement, t => t('Install app'), 'x3.install'), run: () => { d.show(); }}) ?? null;
    else if (!can() && off) { off(); off = null; }
  };
  const offState = state.onDirty(command);
  const offers = new Set();
  const d = {
    state,
    platform,
    /** Whether the app installed from here starts empty, with storage of its own. */
    apart: apart(platform),
    /** The current platform's steps when they are what `show()` shows, else []. */
    get steps() { return state.getValue() === 'manual' ? STEPS[platform] : []; },
    /**
     * Open the browser's install dialog (call it from a press), or show the steps. Resolves 'accepted', 'dismissed',
     * 'shown' (the steps, closed again) or 'unavailable'.
     */
    async show() {
      if (state.getValue() === 'manual') { return (await load()).open(ui, d, options); }
      const e = event;
      if (!e || !can()) return 'unavailable';
      event = null; // one prompt for each event: a refusal waits for the browser's next one
      try { delete win.x3InstallPrompt; await e.prompt(); } catch { sync(); return 'unavailable'; }
      const {outcome} = await e.userChoice;
      if (outcome === 'accepted') done = true;
      sync();
      return outcome;
    },
    /**
     * Offer to install in a dialog (a bottom sheet on a phone): call it after something the person did worked. It asks once, ever:
     * later calls, a browser that cannot install, or another open modal resolve 'unavailable' and show nothing. Else resolves as `show()`,
     * 'dismissed' for Not now.
     */
    async offer() {
      if (!can() || asked() || ui.layers?.modal) return 'unavailable';
      const m = await load();
      if (!can() || asked() || ui.layers?.modal) return 'unavailable';
      ui.prefs?.set('install.dismissed', true);
      return m.open(ui, d, options, true);
    },
    /**
     * Show the card in `el` while the app can be installed and nobody has dismissed it. `quiet`: a rule, a title, one line and the
     * buttons, for a page whose main action is another. Put it last on the page. Returns a function that takes it away.
     */
    card(el, {quiet = false} = {}) {
      let card = null, gone = false;
      const seen = ui.prefs?.cell('install.dismissed') ?? cell(false), want = derive([state, seen], (s, x) => (s === 'ready' || s === 'manual') && x !== true);
      const paint = async () => {
        if (gone || !want.getValue()) { card?.(); card = null; return; }
        const m = await load();
        if (!gone && want.getValue() && !card) card = m.card(ui, d, el, {...options, quiet}, () => { ui.prefs?.set('install.dismissed', true); stop(); });
      };
      const unwatch = want.onDirty(paint);
      const stop = () => { if (gone) return; gone = true; unwatch(); offers.delete(stop); paint(); };
      offers.add(stop);
      paint();
      return stop;
    },
    dispose() { ac.abort(); for (const s of [...offers]) s(); offState(); off?.(); offPref?.(); },
  };
  command();
  return d;
}

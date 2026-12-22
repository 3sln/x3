// @3sln/x3/nook: `install(ui, {toast, keymap, palette, search, tutorial, hint})` returns the nook driver and defines
// <x3-nook-frame>. The menu, nook options, and the touch and keyboard layers load
// on demand (see frame.js).
import {define, getOverride} from '../../core/icons-registry.js';
import {single, sheet} from '../../internal/driver.js';
import {install as adaptiveFields} from '../adaptive-fields/index.js';
import {NOOK_CSS, defineNook, scope} from './frame.js';
import {nookPreferences} from './preferences.js';

export {DEFAULTS} from './preferences.js';
export {quickSlots, menuGroups, capFor, isQuick} from './model.js';
export {SPOTS, orientationOf, resolveSpot} from './position.js';

/**
 * The nook driver for `ui`: `{frame, scope(name, defs, options), css: {frame}, dispose()}`. The nook shows and runs
 * `ui.commands` and the preferences of `ui.prefs` with `quick`, and keeps its own options there (`nook.*`). Options, all
 * optional, are the compositions it builds on: `tutorial` (the tour from `@3sln/x3/nook/tutorial`), `toast` (messages
 * beside the nook), `keymap` (hold strip, key hints, the shortcuts editor), `palette` and `search` (what "find" opens).
 */
export function install(ui, options = {}) {
  return single('nook', ui, options, () => {
    // the nook mark (an app may define its own `nook` icon first)
    if (!getOverride('nook')) define('nook', 'M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z');
    const {toast, keymap, palette, search, tutorial, hint = 'auto'} = options;
    const fields = adaptiveFields(ui), own = nookPreferences(ui, {fields, keymap});
    const driver = {
      /** The connected `<x3-nook-frame>` that owns the nook keys, or null. */
      frame: null,
      drivers: {toast, keymap, palette, search, tutorial},
      /** The adaptive fields the nook's fast paths and steps render with. */
      fields,
      /** The first-run hint for every frame: `'auto'` (default), `'off'` or `{text}` (the app's words). A frame's `hint` attribute turns it on or off. */
      hint,
      /** Nook's preference definitions by preference name (`enabled`, `portrait`, …). */
      preferenceDefs: own.defs,
      /** A cell: whether the connected frame lets people turn the nook off (it gates the `nook.enabled` preference). */
      optional: own.optional,
      /** A cell: `nook.enabled`'s default (false while the connected frame has `default="off"`). */
      onByDefault: own.onByDefault,
      blocked: own.blocked,
      css: {frame: sheet(ui, NOOK_CSS)},
      scope: (name, defs, o) => scope(ui, name, defs, o),
      /** Open the nook's menu at an element of the app (`{anchor, placement}`): see `<x3-nook-frame>.openMenu`. */
      openMenu: o => driver.frame?.openMenu(o) ?? Promise.resolve(null),
      dispose() { defineNook(ui, null); own.dispose(); },
    };
    return driver;
  }, (win, driver) => defineNook(ui, driver));
}

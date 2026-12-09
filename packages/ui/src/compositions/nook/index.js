// @3sln/ui/nook: `install(ui, {commands, preferences, toast, keymap, palette, search})` returns the nook driver and defines
// <x3ui-nook-frame>. The menu, nook options, and the touch and keyboard layers load
// on demand (see frame.js).
import {define, getOverride} from '../../core/icons-registry.js';
import {DEV} from '#dev';
import {single, sheet} from '../../internal/driver.js';
import {NOOK_CSS, defineNook, scope} from './frame.js';
import {nookPreferences} from './preferences.js';

export {DEFAULTS} from './preferences.js';
export {quickSlots, menuGroups, capFor, isQuick} from './model.js';
export {SPOTS, orientationOf, resolveSpot} from './position.js';

/**
 * The nook driver for `ui`: `{frame, scope(name, defs, options), css: {frame}, dispose()}`. Options are
 * the drivers nook builds on: `commands` (required: what the nook shows and runs; its keys and flags
 * drivers give nook its shortcuts and contexts), `preferences` (required: nook's own options are `nook.*` preferences
 * there), and optionally `tutorial` (the tour from `@3sln/ui/nook/tutorial`), `toast` (messages beside the nook),
 * `keymap` (hold strip, key hints, the shortcuts editor), `palette` and `search` (what "find" opens).
 */
export function install(ui, options = {}) {
  return single('nook', ui, options, () => {
    // the nook mark (an app may define its own `nook` icon first)
    if (!getOverride('nook')) define('nook', 'M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z');
    const {commands, preferences, toast, keymap, palette, search, tutorial, hint = 'off'} = options;
    if (DEV && !commands?.register) throw new TypeError('@3sln/ui/nook: install(ui, {commands}) needs the commands driver');
    if (DEV && !preferences?.define) throw new TypeError('@3sln/ui/nook: install(ui, {preferences}) needs the preferences driver (nook keeps its options there)');
    const own = nookPreferences(ui, {preferences, commands, keymap});
    const driver = {
      /** The connected `<x3ui-nook-frame>` that owns the nook keys, or null. */
      frame: null,
      drivers: {commands, preferences, toast, keymap, palette, search, tutorial},
      /** The first-run hint for every frame: `'off'` (default), `'auto'` or `{text}` (the app's words). A frame's `hint` attribute turns it on or off. */
      hint,
      /** Nook's preference definitions by preference name (`enabled`, `portrait`, …). */
      preferenceDefs: own.defs,
      /** A cell: whether the connected frame lets people turn the nook off (it gates the `nook.enabled` preference). */
      optional: own.optional,
      blocked: own.blocked,
      css: {frame: sheet(ui, NOOK_CSS)},
      scope: (name, defs, o) => scope(ui, commands, name, defs, o),
      /** Open the nook's menu at an element of the app (`{anchor, placement}`): see `<x3ui-nook-frame>.openMenu`. */
      openMenu: o => driver.frame?.openMenu(o) ?? Promise.resolve(null),
      dispose() { defineNook(ui, null); own.dispose(); },
    };
    return driver;
  }, (win, driver) => defineNook(ui, driver));
}

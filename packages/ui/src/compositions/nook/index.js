// @3sln/ui/nook: `install(ui, {commands, toast, keymap, palette, search})` returns the nook driver and defines
// <x3ui-nook-frame> and <x3ui-nook-dock>. The menu, nook options, and the touch and keyboard layers load
// on demand (see frame.js).
import {define, getOverride} from '../../core/icons-registry.js';
import {DEV} from '#dev';
import {single, sheet} from '../../internal/driver.js';
import {NOOK_CSS, defineNook, scope} from './frame.js';

export {readPrefs, writePrefs, resetPrefs, SHARED, appKey} from './prefs.js';
export {quickSlots, menuGroups, capFor, isQuick} from './model.js';

/**
 * The nook driver for `ui`: `{frame, scope(name, defs, options), css: {frame}, dispose()}`. Options are
 * the drivers nook builds on: `commands` (required: what the nook shows and runs; its keys and context
 * drivers give nook its shortcuts and contexts), and optionally `toast` (messages beside the nook),
 * `keymap` (hold strip, key hints, the shortcuts editor), `palette` and `search` (what "find" opens).
 */
export function install(ui, options = {}) {
  return single('nook', ui, options, () => {
    // the nook mark (an app may define its own `nook` icon first)
    if (!getOverride('nook')) define('nook', 'M5 19V11a6 6 0 0 1 6-6h8M9 19v-6a2 2 0 0 1 2-2h8');
    const {commands, toast, keymap, palette, search} = options;
    if (DEV && !commands?.register) throw new TypeError('@3sln/ui/nook: install(ui, {commands}) needs the commands driver');
    return {
      /** The connected `<x3ui-nook-frame>` that owns the nook keys, or null. */
      frame: null,
      drivers: {commands, toast, keymap, palette, search},
      css: {frame: sheet(ui, NOOK_CSS)},
      scope: (name, defs, o) => scope(ui, commands, name, defs, o),
      dispose() { defineNook(ui, null); },
    };
  }, (win, driver) => defineNook(ui, driver));
}

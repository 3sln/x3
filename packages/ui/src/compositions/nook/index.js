// @3sln/ui/nook: <x3ui-nook-frame>, <x3ui-nook-dock> and `scope()`. Importing this module registers the
// sheet and both elements through install()'s seams; install() never loads it. The menu, nook options,
// and the touch and keyboard layers load on demand (see frame.js).
import {registerSheet, registerElements} from '../../core/registry.js';
import {define, getOverride} from '../../core/icons-registry.js';
import {NOOK_CSS, defineNook} from './frame.js';

export {scope, NOOK_CSS} from './frame.js';
export {readPrefs, writePrefs, resetPrefs, SHARED, appKey} from './prefs.js';
export {quickSlots, menuGroups, capFor, isQuick} from './model.js';

// The nook mark (an app may define its own `nook` icon before importing this).
if (!getOverride('nook')) define('nook', 'M5 19V11a6 6 0 0 1 6-6h8M9 19v-6a2 2 0 0 1 2-2h8');
registerSheet('nook', NOOK_CSS);
registerElements((ui, win) => defineNook(ui, win));

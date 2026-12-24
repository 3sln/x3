// The overlay parts an installed app has and the page kit does not (D036 seams): tooltips (`<x3-tooltip>`, the `data-tip`
// service), `ui.contextMenu` and `ui.openMenu` (menus built from code, with shortcut text). Imported by install.js for its side effect.
import {registerElements, registerService} from './registry.js';
import {contextMenu, openMenu} from './menu.js';
import {makeTooltip, startTooltips} from './tooltip.js';

registerElements((ui, win) => { if (!win.customElements.get('x3-tooltip')) win.customElements.define('x3-tooltip', makeTooltip(win)); });
registerService('contextMenu', ui => (target, menu, options) => contextMenu(ui, target, menu, options));
registerService('openMenu', ui => (menu, options) => openMenu(ui, menu, options));
registerService('tooltips', (ui, options) => (options.tooltips === false || options.elements === false ? undefined : startTooltips(ui)));

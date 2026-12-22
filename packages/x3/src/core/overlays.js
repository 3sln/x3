// Registers the baseline overlays through install()'s seams (D036): their sheets, their custom
// elements (defined per window from that window's own HTMLElement) and the services
// `ui.dialog`, `ui.confirm`, `ui.acknowledge`, `ui.contextMenu`, `ui.openMenu` and `ui.tooltips`. Imported by install.js for its
// side effect; the package marks this file as the only one with side effects.
import {registerSheet, registerElements, registerService} from './registry.js';
import {POPOVER_CSS, makePopover} from './popover.js';
import {makeMenu, contextMenu, openMenu} from './menu.js';
import {createDialogs, makeDialog} from './dialog.js';
import {TOOLTIP_CSS, makeTooltip, startTooltips} from './tooltip.js';

registerSheet('popover', POPOVER_CSS);
registerSheet('tooltip', TOOLTIP_CSS);

registerElements((ui, win) => {
  if (win.customElements.get('x3-popover')) return; // one definition per window
  const Popover = makePopover(win);
  win.customElements.define('x3-popover', Popover);
  win.customElements.define('x3-menu', makeMenu(win, Popover));
  win.customElements.define('x3-dialog', makeDialog(win));
  win.customElements.define('x3-tooltip', makeTooltip(win));
});

const dialogs = new WeakMap(); // ui -> {dialog, confirm, acknowledge}
const of = ui => dialogs.get(ui) ?? dialogs.set(ui, createDialogs(ui)).get(ui);
registerService('dialog', ui => of(ui).dialog);
registerService('confirm', ui => of(ui).confirm);
registerService('acknowledge', ui => of(ui).acknowledge);
registerService('contextMenu', ui => (target, menu, options) => contextMenu(ui, target, menu, options));
registerService('openMenu', ui => (menu, options) => openMenu(ui, menu, options));
registerService('tooltips', (ui, options) => (options.tooltips === false || options.elements === false ? undefined : startTooltips(ui)));

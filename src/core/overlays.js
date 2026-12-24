// Registers the baseline overlays through install()'s seams (D036): their custom
// elements (defined per window from that window's own HTMLElement) and the services
// `ui.dialog`, `ui.confirm` and `ui.acknowledge`. Imported by core/ui.js for its side effect, so the page kit has them;
// install() adds the rest (overlays-app.js: tooltips, `ui.contextMenu`, `ui.openMenu`).
import {registerElements, registerService} from './registry.js';
import {makePopover} from './popover.js';
import {makeMenu} from './menu.js';
import {createDialogs, makeDialog} from './dialog.js';

registerElements((ui, win) => {
  if (win.customElements.get('x3-popover')) return; // one definition per window
  const Popover = makePopover(win);
  win.customElements.define('x3-popover', Popover);
  win.customElements.define('x3-menu', makeMenu(win, Popover));
  win.customElements.define('x3-dialog', makeDialog(win));
});

const dialogs = new WeakMap(); // ui -> {dialog, confirm, acknowledge}
const of = ui => dialogs.get(ui) ?? dialogs.set(ui, createDialogs(ui)).get(ui);
registerService('dialog', ui => of(ui).dialog);
registerService('confirm', ui => of(ui).confirm);
registerService('acknowledge', ui => of(ui).acknowledge);

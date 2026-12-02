// @3sln/ui/pick: the quick-pick shell (field + grouped listbox in the top layer) that palette, search
// and nook's menu share. `install(ui)` returns the picker: `create(options)` makes one pick.
import {single, sheet} from '../../internal/driver.js';
import {createPick, PICK_CSS} from './shell.js';

export {choiceStep, rangeStep} from './shell.js';
export {runSources, fold} from './sources.js';

/** The picker for `ui`: `{create(options) -> pick, css: {pick}, dispose()}` (dispose ends every pick it made). */
export const install = (ui, options = {}) => single('pick', ui, options, () => {
  const live = new Set(), css = {pick: sheet(ui, PICK_CSS)};
  return {css, create: o => createPick(ui, o, css.pick, live), dispose: () => live.forEach(p => p.dispose())};
});

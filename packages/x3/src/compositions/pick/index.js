// @3sln/x3/pick: the quick-pick shell (field + grouped listbox in the top layer) that palette, search
// and nook's menu share. `install(ui)` returns the picker: `create(options)` makes one pick.
import {single} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {createPick, PICK_CSS} from './shell.js';

export {choiceStep, rangeStep} from './shell.js';
export {runSources, fold} from './sources.js';

/** The picker for `ui`: `{create(options) -> pick, dispose()}` (dispose ends every pick it made). */
export const install = (ui, options = {}) => single('pick', ui, options, () => {
  const live = new Set();
  return {create: o => createPick(ui, o, PICK_SHEET, live), dispose: () => live.forEach(p => p.dispose())};
});

// the sheets (one copy per document)
const PICK_SHEET = /* @__PURE__ */ sheet(PICK_CSS);

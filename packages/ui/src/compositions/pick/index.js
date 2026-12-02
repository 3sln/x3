// @3sln/ui/pick: the quick-pick shell (field + grouped listbox in the top layer) that palette, search
// and nook's menu share. Importing it registers `ui.pick(options)` and its sheet through install()'s seams.
import {registerSheet, registerService} from '../../core/registry.js';
import {createPick, choiceStep, rangeStep, PICK_CSS} from './shell.js';

export {createPick, choiceStep, rangeStep} from './shell.js';
export {runSources, fold} from './sources.js';

registerSheet('pick', PICK_CSS);
registerService('pick', ui => {
  const live = new Set();
  const pick = options => {
    const p = createPick(ui, options);
    live.add(p);
    return p;
  };
  return Object.assign(pick, {dispose: () => { for (const p of live) p.dispose(); live.clear(); }});
});

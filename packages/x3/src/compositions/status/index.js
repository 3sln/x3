// @3sln/x3/status: the status pieces' stylesheet (badges, callouts, progress, spinners, meters, the segmented bar, content
// states). `install(ui)` adopts it into the document and adds it to `ui.css.shadow`, so a shadow root that adopts
// `ui.css.shadow` afterwards has it too. Its colours are theme tokens, which core declares whether or not this is installed.
import {single} from '../../internal/driver.js';
import {statusCss} from './css.js';

export {statusCss};

/** Returns `{css: {status}, dispose()}`: the sheet, and a dispose that takes it out of the document and `ui.css.shadow` again. */
export function install(ui) {
  return single('status', ui, {}, () => {
    const doc = ui.doc, s = ui.sheet(statusCss());
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, s];
    ui.css.shadow.push(s);
    return {
      css: {status: s},
      dispose() {
        doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(x => x !== s);
        const i = ui.css.shadow.indexOf(s);
        if (i >= 0) ui.css.shadow.splice(i, 1);
      },
    };
  });
}

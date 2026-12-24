// @3sln/x3/status: the status pieces' stylesheet (badges, callouts, progress, spinners, meters, the segmented bar, content
// states), the `sheet` `status`. `install(ui)` adopts it into the document; a shadow root that shows the pieces adopts
// `status(root)` itself (D611). Its colours are theme tokens, which core declares whether or not this is installed.
import {single} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {statusCss} from './css.js';

export {statusCss};

/** The status pieces' sheet: `status(node)` is the copy for that node's document. */
export const status = /* @__PURE__ */ sheet(statusCss);

/** Adopts `status` into `ui`'s document. Returns `{dispose()}`, which takes it out again. */
export function install(ui) {
  return single('status', ui, {}, () => {
    const doc = ui.doc, s = status(doc);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets.filter(x => x !== s), s];
    return {dispose() { doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(x => x !== s); }};
  });
}

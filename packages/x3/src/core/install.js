// install(document, options) -> the styling package (D004, D005, D036): the `ui` object (core/ui.js) with the
// registries mounted on it.
//
// Idempotent per Document, one instance per window: the registry lives at
// window[Symbol.for('@3sln/x3')], so a second copy of this module (an app plus a library that
// bundled its own) delegates to the first. A document the page kit (@3sln/x3/page) already set up
// gets the registries added to its `ui`.
import {tokensCss} from './tokens.js';
import {motion as sharedMotion, createMotion, anim, defineMotion} from './motion.js';
import {SHEETS} from './sheets.js';
import {sheet} from './sheet.js';
import {openUi, registryOf, complete, KEY, BREAKPOINTS} from './ui.js';
import {registries, defineRegistryElements} from './registries.js';
import {registerIcons} from './icons.js';
import {gesture} from './gesture.js';
import './overlays-app.js'; // tooltips and the menu services (the page kit has the rest of the overlays)

registerIcons(); // ui.icons + <x3-icon>, through the same seams as the overlays

export {KEY, BREAKPOINTS};

// the default tokens, never exported: custom properties inherit through shadow roots and @property registrations are the
// document's, so no shadow root adopts a tokens sheet
const tokens = /* @__PURE__ */ sheet(tokensCss());

/**
 * The page's sheets (D611): `sheets` (sheet functions; default SHEETS, all of core's) between the tokens and anim, first in the
 * document so layered app CSS ranks above them and unlayered app CSS always wins. If the server sent <style data-x3>, it stays
 * (no swap, no flash): anim alone, so runtime defineMotion() reaches the page.
 */
function adoptPage(ui, list) {
  const d = ui.doc;
  for (const s of list) if (typeof s !== 'function' || typeof s.css !== 'string') throw new TypeError('@3sln/x3 install: `sheets` takes sheet functions, such as SHEETS or buttons');
  const adopted = (d.querySelector('style[data-x3]') ? [anim] : [tokens, ...list, anim]).map(s => s(d));
  d.adoptedStyleSheets = [...adopted, ...d.adoptedStyleSheets.filter(s => !adopted.includes(s))];
  ui.onDispose(() => { d.adoptedStyleSheets = d.adoptedStyleSheets.filter(s => !adopted.includes(s)); });
}

function full(doc, options) {
  // the registries: ui.flags, ui.bindings, ui.commands, ui.prefs
  const mount = ui => {
    const win = ui.win;
    ui.gesture = gesture;
    ui.motion = win === globalThis ? sharedMotion : createMotion({window: win});
    adoptPage(ui, options.sheets ?? SHEETS);
    ui.onDispose(registries(ui, options));
  };
  const ui = openUi(doc, options, mount);
  if (!ui.commands) { mount(ui); complete(ui); } // the page kit made this ui: add the registries, icons, tooltips and menu services
  if (ui.options.elements !== false) defineRegistryElements(doc.defaultView);
  return ui;
}

/**
 * @param {Document} doc
 * @param {{dev?: boolean, app?: string, fonts?: {family: string, src: string, descriptors?: object}[], elements?: boolean,
 *   tooltips?: boolean, sheets?: Function[], nonce?: string, input?: 'touch', dodo?: object,
 *   bindings?: {platform?: boolean | string, layout?: {get(code): string}},
 *   prefs?: {stores?: object | Function, scope?: string, link?: Function}}} [options]
 */
export function install(doc = globalThis.document, options = {}) {
  const reg = registryOf(doc);
  reg.defineMotion ??= defineMotion;
  reg.install ??= full;
  return reg.install(doc, options);
}

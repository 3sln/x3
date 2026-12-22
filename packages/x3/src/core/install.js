// install(document, options) -> the styling package (D004, D005, D036): the `ui` object (core/ui.js) with the
// registries mounted on it.
//
// Idempotent per Document, one instance per window: the registry lives at
// window[Symbol.for('@3sln/x3')], so a second copy of this module (an app plus a library that
// bundled its own) delegates to the first. A document the page kit (@3sln/x3/page) already set up
// gets the registries added to its `ui`.
import {tokensCss, LAYERS} from './tokens.js';
import {motion as sharedMotion, createMotion, animSheet, defineMotion} from './motion.js';
import {normCss, baseCss} from './sheets.js';
import {openUi, registryOf, complete, KEY, BREAKPOINTS} from './ui.js';
import {registries, defineRegistryElements} from './registries.js';
import {registerIcons} from './icons.js';
import {gesture} from './gesture.js';
import './overlays-app.js'; // tooltips and the menu services (the page kit has the rest of the overlays)

registerIcons(); // sheet + ui.icons + <x3-icon>, through the same seams as the overlays

export {KEY, BREAKPOINTS};

const texts = () => ({norm: normCss(), tokens: tokensCss(), base: baseCss(), anim: doc => animSheet(doc, {prelude: LAYERS})});

function full(doc, options) {
  // the registries: ui.flags, ui.bindings, ui.commands, ui.prefs
  const mount = ui => {
    const {doc: d, win} = ui;
    ui.gesture = gesture;
    ui.motion = win === globalThis ? sharedMotion : createMotion({window: win});
    if (!ui.css.anim) { // the page kit made this ui: the motion keyframes join it
      const anim = ui.css.anim = animSheet(d, {prelude: LAYERS});
      d.adoptedStyleSheets = [anim, ...d.adoptedStyleSheets];
      ui.onDispose(() => { d.adoptedStyleSheets = d.adoptedStyleSheets.filter(s => s !== anim); });
    }
    ui.onDispose(registries(ui, options));
  };
  const ui = openUi(doc, options, texts, mount);
  if (!ui.commands) { mount(ui); complete(ui); } // the page kit made this ui: add the registries, icons, tooltips and menu services
  if (ui.options.elements !== false) defineRegistryElements(doc.defaultView);
  return ui;
}

/**
 * @param {Document} doc
 * @param {{dev?: boolean, app?: string, fonts?: {family: string, src: string, descriptors?: object}[], elements?: boolean,
 *   tooltips?: boolean, norm?: boolean, nonce?: string, input?: 'touch', dodo?: object,
 *   bindings?: {platform?: boolean | string, layout?: {get(code): string}},
 *   prefs?: {stores?: object | Function, scope?: string, link?: Function}}} [options]
 */
export function install(doc = globalThis.document, options = {}) {
  const reg = registryOf(doc);
  reg.defineMotion ??= defineMotion;
  reg.install ??= full;
  return reg.install(doc, options);
}

// Core's own wiring into install() (D036): component sheets, element definers and per-document
// services. Core modules register at load, before any install(); install() applies them all.
// Compositions do not use this: each has its own `install(ui)` returning a driver.
//
//   registerSheet('popover', css)           -> ui.css.popover (unlayered, opens with the layer order)
//   registerElements((ui, win) => {...})    -> run per install, with the window's own HTMLElement
//   registerService('icons', (ui, opts) => api) -> ui.icons = api (may return {dispose})
import {componentCss} from './tokens.js';
export {componentCss};

const sheets = new Map();
const definers = new Set();
const services = new Map();

export const registerSheet = (name, css) => { sheets.set(name, css); };
export const registerElements = definer => { definers.add(definer); };
export const registerService = (name, factory) => { services.set(name, factory); };

export function applySheet(ui, name, css) {
  const s = new ui.win.CSSStyleSheet();
  s.replaceSync(componentCss(css));
  ui.css[name] = s;
}

export function startService(ui, name, factory) {
  if (name in ui) return;
  const api = factory(ui, ui.options);
  if (api !== undefined) ui[name] = api;
}

export const registered = {sheets, definers, services};

// The seams other modules plug into install() through (D036): component sheets, element
// definers and per-document services. Registration is module-level and cheap; install()
// applies everything registered so far, and anything registered later is applied to the
// packages that are already live, so import order never matters.
//
//   registerSheet('menu', css)              -> ui.css.menu (unlayered, opens with the layer order)
//   registerElements((ui, win) => {...})    -> run per install, with the window's own HTMLElement
//   registerService('icons', (ui, opts) => api) -> ui.icons = api (may return {dispose})
import {componentCss} from './sheets.js';

const sheets = new Map();
const definers = new Set();
const services = new Map();
const live = new Set(); // WeakRef<ui>

export function trackPackage(ui) { live.add(new WeakRef(ui)); }

function eachLive(fn) {
  for (const ref of live) {
    const ui = ref.deref();
    if (ui && !ui.disposed && ui.doc.defaultView) fn(ui); // a detached iframe's package is skipped
    else if (ui && !ui.disposed) continue;
    else live.delete(ref);
  }
}

export function applySheet(ui, name, css) {
  if (ui.css[name]) ui.css[name].replaceSync(componentCss(css));
  else { const s = new ui.win.CSSStyleSheet(); s.replaceSync(componentCss(css)); ui.css[name] = s; }
}

export function registerSheet(name, css) {
  sheets.set(name, css);
  eachLive(ui => applySheet(ui, name, css));
}

export function registerElements(definer) {
  definers.add(definer);
  eachLive(ui => { if (ui.options.elements !== false) definer(ui, ui.win); });
  return () => definers.delete(definer);
}

export function registerService(name, factory) {
  services.set(name, factory);
  eachLive(ui => startService(ui, name, factory));
}

export function startService(ui, name, factory) {
  if (name in ui) return;
  const api = factory(ui, ui.options);
  if (api !== undefined) ui[name] = api;
}

export const registered = {sheets, definers, services};

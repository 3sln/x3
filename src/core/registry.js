// Core's own wiring into install() (D036): element definers and per-document
// services (an element's sheet is a `sheet` it adopts itself, D611). Core modules register at load, before any install(); install() applies them all.
// Compositions do not use this: each has its own `install(ui)` returning a driver.
//
//   registerElements((ui, win) => {...})    -> run per install, with the window's own HTMLElement
//   registerService('icons', (ui, opts) => api) -> ui.icons = api (may return {dispose})
const definers = new Set();
const services = new Map();

export const registerElements = definer => { definers.add(definer); };
export const registerService = (name, factory) => { services.set(name, factory); };

export function startService(ui, name, factory) {
  if (name in ui) return;
  const api = factory(ui, ui.options);
  if (api !== undefined) ui[name] = api;
}

export const registered = {definers, services};

// Composition drivers: `install(ui, options)` in each composition returns one driver per package, and
// the composition's custom elements (defined once per window) find the driver of their own document.
import {DEV} from '#dev';
import {uiOf} from '../core/popover.js';

export {uiOf}; // the package that owns `el`'s document

const all = new WeakMap(); // ui -> Map(name -> {driver, options})

/** The `name` driver installed for `el`'s document, or null. */
export const driverOf = (name, el) => all.get(uiOf(el))?.get(name)?.driver ?? null;

/** A component sheet built in `ui`'s realm, opening with the layer order (one per package and text). */
export const sheet = (ui, css) => ui.componentSheet(css);

const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(n => Object.is(a[n], b[n])); };

/**
 * The `name` driver for `ui`: made by `make()` on the first call, the same one on every later call
 * (a development build warns when the options differ). Its `dispose()` forgets it, so a later install makes a new one.
 * `define(win, driver)` runs once the driver is findable, so elements already in the page upgrade with it; not for
 * a document that has lost its window (a removed iframe, reached by a lazy install that resolved late), where
 * upgrading its elements throws in Firefox.
 */
export function single(name, ui, options, make, define) {
  if (DEV && !ui?.win) throw new TypeError(`@3sln/x3/${name}: install(ui) takes the package install(document) returned`);
  const m = all.get(ui) ?? all.set(ui, new Map()).get(ui), had = m.get(name);
  if (had) {
    if (DEV && !same(had.options, options)) console.warn(`@3sln/x3/${name}: installed again with different options; the first driver is returned`);
    return had.driver;
  }
  const driver = make(), end = driver.dispose;
  driver.dispose = () => { if (m.get(name)?.driver === driver) { m.delete(name); end?.(); } };
  m.set(name, {driver, options});
  if (ui.doc.defaultView) define?.(ui.win, driver);
  return driver;
}

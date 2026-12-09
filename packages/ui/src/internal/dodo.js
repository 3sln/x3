// The dodo seam for compositions that render with dodo (preferences, keymap). `dodoFor(option)` resolves the dodo kit
// `{dodo, watch}`: the instance an app passed (`install(ui, {dodo})`), else one default instance per realm, imported
// lazily on first use and shared by every dependent. Nothing is loaded until a dodo-rendered element renders.
// `watch` is built once per instance: a `special`'s identity is its descriptor, so two `watch`es would never
// reuse each other's nodes (dodo's settings.js); the default instance reuses dodo's own exported `watch`.

const kits = new WeakMap(); // passed instance -> Promise<kit>
let shared = null;          // Promise<kit> of the default instance
let loads = 0;

/** `{dodo, watch}` for a passed instance (or module namespace), else the shared default (a failed import is retried next time). */
export function dodoFor(option) {
  if (option) {
    let k = kits.get(option);
    if (!k) kits.set(option, k = import('@3sln/dodo/src/reactive.js').then(r => ({dodo: option, watch: r.default({dodo: option}).watch})));
    return k;
  }
  return shared ??= (loads++, Promise.all([import('@3sln/dodo'), import('@3sln/dodo/reactive')])
    .then(([dodo, r]) => ({dodo, watch: r.watch}), e => { shared = null; throw e; }));
}

/** How many times the default instance was imported (tests). */
export const defaultLoads = () => loads;

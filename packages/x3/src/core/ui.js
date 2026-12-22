// The `ui` object without the registries: sheets, layers, the viewport, i18n, the
// baseline overlays and icons (their elements and services). install() builds on it and mounts the
// registries; the page kit (@3sln/x3/page) uses it alone, with its sheets read from the server's style.
//
// Idempotent per Document, one instance per window: the registry lives at
// window[Symbol.for('@3sln/x3')], so a second copy of this module delegates to the first. Each
// document, an iframe included, gets its own sheets because a constructed sheet can only be adopted
// by the realm that built it.
import {LAYERS, registerProperties, componentCss} from './tokens.js';
import {createLayers} from './layers.js';
import {trackViewport, setOverlayInset} from './viewport.js';
import {place} from './place.js';
import {i18n} from './i18n.js';
import './overlays.js'; // registers the baseline overlays through the seams below
import {registered, applySheet, startService} from './registry.js';
import {trackKeys} from './focus.js';

export const KEY = Symbol.for('@3sln/x3');
export const VERSION = '0.0.0';
export const BREAKPOINTS = Object.freeze({compact: 640, expanded: 1024});

/** The window's registry (one per window, shared by every copy of x3), made on first use. */
export function registryOf(doc) {
  const win = doc?.defaultView;
  if (!win) throw new Error('@3sln/x3 install: the document has no window (use @3sln/x3/ssr for inert documents)');
  let reg = win[KEY];
  if (!reg) {
    reg = {version: VERSION, packages: new WeakMap()};
    Object.defineProperty(win, KEY, {value: reg, configurable: true});
  }
  return reg;
}

/** Pin the layer order first in <head>, so layered app CSS declared later always ranks above x3. */
function ensureOrder(doc, nonce) {
  if (doc.querySelector('style[data-x3-order]')) return;
  const style = doc.createElement('style');
  style.setAttribute('data-x3-order', '');
  if (nonce) style.nonce = nonce;
  style.textContent = LAYERS;
  (doc.head || doc.documentElement).prepend(style);
}

/** `texts()` -> {norm, tokens, base}: the sheet texts (install() has them as strings; the page kit reads the server's). */
function build(doc, options, texts, extend) {
  const win = doc.defaultView;
  const reg = win[KEY];
  const existing = reg.packages.get(doc);
  if (existing) return existing; // the first call's options win

  const make = text => { const s = new win.CSSStyleSheet(); s.replaceSync(text); return s; };
  const parts = new Map(); // css -> component sheet
  const disposers = [];
  registerProperties(win);
  ensureOrder(doc, options.nonce);

  // Sheets. Tokens are adopted internally and never exposed (they inherit through shadow roots).
  const t = texts(doc);
  const tokens = make(t.tokens);
  // `shadow`: what every library shadow root adopts first, the reset and base
  // `anim` (install's: the motion keyframes, so runtime defineMotion() reaches the document; the page kit has no motion)
  const norm = make(t.norm), base = make(t.base), anim = t.anim?.(doc), css = {norm, base, ...(anim && {anim}), shadow: [norm, base]};
  // If the server sent <style data-x3>, it stays (no swap, no flash): adopt only anim.
  const served = !!doc.querySelector('style[data-x3]');
  const adopted = (served ? [anim] : [norm, tokens, base, anim]).filter(s => s && (options.norm !== false || s !== norm));

  // `input: 'touch'` (a phone demo, a kiosk): the document behaves as touch whatever pointer it really has. The mouse is a finger
  // (every pointer event says `touch`), nothing hovers, and the input queries answer coarse.
  const touchMode = options.input === 'touch';
  const mq = q => touchMode && /pointer|hover/.test(q) ? /coarse|none/.test(q) : !!win.matchMedia?.(q)?.matches;

  const dev = options.dev === true; // development warnings (`install(doc, {dev: true})`, `page(doc, {dev: true})`)
  const ui = {
    get dev() { return dev; },
    version: VERSION, doc, win, options, css, disposed: false,
    /** The app id saved state is keyed by (`x3:v1:app:<app>:…`): nook preferences, keymap remaps, pick recents. */
    app: String(options.app ?? 'app'),
    /** Tagged template (or plain string): a sheet built in THIS document's realm. Raw text, so CSS escapes survive. */
    sheet: (strings, ...values) => make(typeof strings === 'string' ? strings : String.raw(strings, ...values)),
    /** A shared sheet for a component's shadow root (one per text), opening with x3's layer order. Don't mutate it. */
    componentSheet: css => parts.get(css) ?? parts.set(css, make(componentCss(css))).get(css),
    breakpoints: BREAKPOINTS,
    /** `matchMedia` for the input queries: with `input: 'touch'` the pointer is a finger whatever the device really has. */
    mq,
    env: () => ({touch: mq('(pointer:coarse)'), hover: mq('(hover:hover)'), compact: win.innerWidth < BREAKPOINTS.compact,
      expanded: win.innerWidth >= BREAKPOINTS.expanded, reducedMotion: mq('(prefers-reduced-motion:reduce)')}),
    layers: createLayers(doc),
    place,
    overlayInset: px => setOverlayInset(doc, px),
    i18n,
    /** Run `fn` when the ui is disposed (install() adds the registries' disposer here). */
    onDispose: fn => { disposers.push(fn); },
    dispose() {
      if (ui.disposed) return;
      ui.disposed = true;
      for (const name of registered.services.keys()) ui[name]?.dispose?.();
      for (const d of disposers.splice(0)) d();
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => !adopted.includes(s));
      reg.packages.delete(doc);
    },
  };
  disposers.push(trackViewport(doc), trackKeys(win), () => ui.layers.dispose());
  if (touchMode) {
    const root = doc.documentElement;
    root.setAttribute('data-x3-input', 'touch');
    root.style.setProperty('--x3-input', 'touch'); // hover styles ask for it (a style query reaches shadow roots; the attribute cannot)
    disposers.push(() => { root.removeAttribute('data-x3-input'); root.style.removeProperty('--x3-input'); });
    import('./touch-mode.js').then(m => ui.disposed || disposers.push(m.fingers(doc))); // lazy: only a phone demo or a kiosk
  }
  // While a modal or a sheet is open the page behind it does not scroll (a swipe on the scrim moves nothing).
  ui.layers.addEventListener('change', () => doc.documentElement.classList.toggle('x3-lock', ui.layers.all.some(e => e.modal || e.el.presentation === 'sheet')));
  disposers.push(() => doc.documentElement.classList.remove('x3-lock'));

  // x3 sheets first: layered app CSS then ranks above them, and unlayered app CSS always wins.
  doc.adoptedStyleSheets = [...adopted, ...doc.adoptedStyleSheets.filter(s => !adopted.includes(s))];

  for (const f of options.fonts ?? []) {
    try { const face = new win.FontFace(f.family, f.src, f.descriptors); doc.fonts.add(face); face.load().catch(() => {}); } catch { /* bad font: skip */ }
  }
  extend?.(ui); // install(): the registries, mounted before the services start and the elements upgrade
  reg.packages.set(doc, ui);
  complete(ui);
  return ui;
}

/**
 * Give `ui` every registered sheet, service and element it lacks: once when it is made, and again when install()
 * takes over a ui the page kit made (install's modules register more: icons, tooltips, the menu services).
 */
export function complete(ui) {
  for (const [name, text] of registered.sheets) if (!ui.css[name]) applySheet(ui, name, text);
  for (const [name, factory] of registered.services) startService(ui, name, factory);
  if (ui.options.elements !== false) for (const define of registered.definers) define(ui, ui.win);
}

/**
 * The `ui` for `doc` (or the existing one, whoever made it). `texts` supplies the sheets; `extend(ui)` runs on a new
 * ui before its services start (install() mounts the registries there).
 */
export function openUi(doc, options, texts, extend) {
  const reg = registryOf(doc);
  reg.open ??= build;
  return reg.open(doc, options, texts, extend);
}

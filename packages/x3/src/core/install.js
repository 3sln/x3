// install(document, options) -> the styling package (D004, D005, D036).
//
// Idempotent per Document, one instance per window: the registry lives at
// window[Symbol.for('@3sln/x3')], so a second copy of this module (an app plus a library that
// bundled its own) delegates to the first. Each document, an iframe included, gets its own
// sheets because a constructed sheet can only be adopted by the realm that built it.
import {LAYERS, tokensCss, registerProperties} from './tokens.js';
import {normCss, baseCss, componentCss} from './sheets.js';
import {motion as sharedMotion, createMotion, animSheet, defineMotion} from './motion.js';
import {createLayers} from './layers.js';
import {trackViewport, setOverlayInset} from './viewport.js';
import {place} from './place.js';
import {i18n} from './i18n.js';
import {gesture} from './gesture.js';
import './overlays.js'; // registers the baseline overlays through the seams below
import {registered, applySheet, startService} from './registry.js';
import {registerIcons} from './icons.js';
import {trackKeys} from './focus.js';
import {registries, defineRegistryElements} from './registries.js';

registerIcons(); // sheet + ui.icons + <x3-icon>, through the same seams as the overlays

export const KEY = Symbol.for('@3sln/x3');
export const VERSION = '0.0.0';
export const BREAKPOINTS = Object.freeze({compact: 640, expanded: 1024});

/** Pin the layer order first in <head>, so layered app CSS declared later always ranks above x3. */
function ensureOrder(doc, nonce) {
  if (doc.querySelector('style[data-x3-order]')) return;
  const style = doc.createElement('style');
  style.setAttribute('data-x3-order', '');
  if (nonce) style.nonce = nonce;
  style.textContent = LAYERS;
  (doc.head || doc.documentElement).prepend(style);
}

function build(doc, options) {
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
  const tokens = make(tokensCss());
  // `shadow`: what every library shadow root adopts first, the reset and base
  const norm = make(normCss()), base = make(baseCss()), css = {norm, base, anim: animSheet(doc, {prelude: LAYERS}), shadow: [norm, base]};
  // If the server sent <style data-x3>, it stays (no swap, no flash): adopt only anim, so
  // runtime defineMotion() still reaches the document.
  const served = !!doc.querySelector('style[data-x3]');
  const adopted = served ? [css.anim] : [norm, tokens, base, css.anim].filter(s => options.norm !== false || s !== norm);

  // `input: 'touch'` (a phone demo, a kiosk): the document behaves as touch whatever pointer it really has. The mouse is a finger
  // (every pointer event says `touch`), nothing hovers, and the input queries answer coarse.
  const touchMode = options.input === 'touch';
  const mq = q => touchMode && /pointer|hover/.test(q) ? /coarse|none/.test(q) : !!win.matchMedia?.(q)?.matches;

  const dev = options.dev === true;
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
    motion: win === globalThis ? sharedMotion : createMotion({window: win}),
    layers: createLayers(doc),
    place,
    overlayInset: px => setOverlayInset(doc, px),
    i18n,
    gesture,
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
  for (const [name, text] of registered.sheets) applySheet(ui, name, text);

  // x3 sheets first: layered app CSS then ranks above them, and unlayered app CSS always wins.
  doc.adoptedStyleSheets = [...adopted, ...doc.adoptedStyleSheets.filter(s => !adopted.includes(s))];

  for (const f of options.fonts ?? []) {
    try { const face = new win.FontFace(f.family, f.src, f.descriptors); doc.fonts.add(face); face.load().catch(() => {}); } catch { /* bad font: skip */ }
  }

  // the registries: ui.flags, ui.bindings, ui.commands, ui.prefs
  disposers.push(registries(ui, options));
  reg.packages.set(doc, ui);
  for (const [name, factory] of registered.services) startService(ui, name, factory);
  if (options.elements !== false) { for (const define of registered.definers) define(ui, win); defineRegistryElements(win); }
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
  const win = doc?.defaultView;
  if (!win) throw new Error('@3sln/x3 install: the document has no window (use @3sln/x3/ssr for inert documents)');
  let reg = win[KEY];
  if (!reg) {
    reg = {version: VERSION, install: build, defineMotion, packages: new WeakMap()};
    Object.defineProperty(win, KEY, {value: reg, configurable: true});
  }
  return reg.install === build ? build(doc, options) : reg.install(doc, options);
}

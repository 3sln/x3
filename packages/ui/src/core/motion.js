// `ui.motion` (D006): one registry of named keyframes, two outputs. WAAPI gets
// the frames (`motion.enter`, `play`, `spec`); CSS gets the same definitions
// compiled to `@keyframes x3-<name>` in a per-document `anim` sheet that
// `define()` rewrites live. Reduced motion swaps both. Importing is side-effect
// free and DOM-free; the DOM is touched only inside calls.
import {DEV} from '#dev';
import {compileAnim, reduceFrames} from './motion-css.js';

// Fallbacks for before the token sheet is present (the values the tokens bake).
const TOKENS = {
  '--x3-duration-1': '80ms', '--x3-duration-2': '140ms', '--x3-duration-3': '220ms',
  '--x3-duration-4': '320ms', '--x3-duration-5': '480ms',
  '--x3-ease-standard': 'cubic-bezier(.2,0,0,1)', '--x3-ease-enter': 'cubic-bezier(.05,.7,.1,1)',
  '--x3-ease-exit': 'cubic-bezier(.3,0,.8,.15)', '--x3-ease-move': 'cubic-bezier(.65,0,.35,1)',
};

const timing = (duration, easing, fill) => ({duration: `--x3-duration-${duration}`, easing: `--x3-ease-${easing}`, ...(fill && {fill})});
const registry = new Map();
const liveSheets = new Set(); // WeakRef<CSSStyleSheet>
const liveApis = new Set(); // WeakRef<api>, so define() on one exposes the name on all
const sheets = new WeakMap(); // Document -> CSSStyleSheet

function register(name, frames, tim, reduced) {
  if (DEV && (!Array.isArray(frames) || !frames.length)) throw new TypeError(`motion: "${name}" needs an array of keyframes`);
  registry.set(name, {
    frames: frames.map(f => ({...f})),
    timing: {...tim},
    reduced: reduced ? reduced.map(f => ({...f})) : reduceFrames(name, frames),
  });
}

register('fade', [{opacity: 0}, {opacity: 1}], timing(2, 'standard'));
register('fade-out', [{opacity: 1}, {opacity: 0}], timing(2, 'exit', 'forwards'));
register('rise', [{opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}], timing(3, 'enter'));
register('enter', [{opacity: 0, translate: '0 6px', scale: 0.98}, {opacity: 1, translate: '0 0', scale: 1}], timing(3, 'enter', 'backwards'));
register('exit', [{opacity: 1, translate: '0 0'}, {opacity: 0, translate: '0 4px'}], timing(2, 'exit', 'forwards'));
register('sheet-up', [{translate: '0 100%'}, {translate: '0 0'}], timing(4, 'enter', 'backwards'));
register('sheet-down', [{translate: '0 0'}, {translate: '0 100%'}], timing(3, 'exit', 'forwards'));
register('pop', [{opacity: 0, scale: 0.94}, {opacity: 1, scale: 1}], timing(3, 'enter', 'backwards'));

const need = name => {
  const m = registry.get(name);
  if (!m) throw new Error(`ui.motion: unknown "${name}"`);
  return m;
};
const toMs = v => (typeof v === 'number' ? v : String(v).endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000);

/** The anim sheet text for every registered motion (SSR: emit it in `<style data-x3ui-anim>`). */
export function animCss(options) {
  return compileAnim([...registry], options);
}

function refresh() {
  const css = animCss();
  for (const ref of liveSheets) {
    const sheet = ref.deref();
    if (sheet) sheet.replaceSync(css);
    else liveSheets.delete(ref);
  }
}

/**
 * The shared `anim` constructable sheet for a document, created in that
 * document's realm and kept current by `define()`. This is the seam for
 * `install()`: adopt it into the document (`adoptedStyleSheets`) and expose it
 * as `ui.css.anim` for shadow roots whose CSS names an `x3-*` animation. If the
 * server already sent the `animCss()` text, adopt only this sheet so runtime
 * `define()` reaches the page. `options.prelude` (first call per document) is
 * prepended, e.g. the `@layer x3.norm, x3.tokens, x3.base;` statement.
 */
export function animSheet(doc = globalThis.document, options) {
  let sheet = sheets.get(doc);
  if (sheet) return sheet;
  const Sheet = doc.defaultView?.CSSStyleSheet ?? globalThis.CSSStyleSheet;
  sheet = new Sheet();
  sheet.replaceSync(animCss(options));
  sheets.set(doc, sheet);
  liveSheets.add(new WeakRef(sheet));
  return sheet;
}

/**
 * A motion API bound to a window (default: resolved at call time). Element
 * calls use that element's own document and read tokens from the element, so
 * subtree-scoped themes and densities are honoured.
 */
export function createMotion({window: win} = {}) {
  const view = scope => win ?? scope?.ownerDocument?.defaultView ?? globalThis.window;
  const styleOf = scope => {
    const v = view(scope);
    const el = scope?.nodeType === 1 ? scope : v?.document?.documentElement;
    return el && v?.getComputedStyle ? v.getComputedStyle(el) : null;
  };
  const token = (v, cs) => {
    if (typeof v !== 'string' || !v.startsWith('--')) return v;
    return cs?.getPropertyValue(v).trim() || TOKENS[v] || v;
  };

  /** Reduced when the OS asks, or `--x3-motion-scale` is 0. */
  const reduced = scope => {
    if (view(scope)?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    return parseFloat(styleOf(scope)?.getPropertyValue('--x3-motion-scale')) === 0;
  };
  const frames = (name, scope) => {
    const m = need(name);
    return (reduced(scope) ? m.reduced : m.frames).map(f => ({...f}));
  };

  const api = {
    get names() { return [...registry.keys()]; },
    keyframes: frames,
    reduced,
    /** WAAPI effect timing from the tokens, read now: `{fill, duration (ms), easing, ...overrides}`. */
    timing(name, overrides = {}, scope) {
      const m = need(name);
      const cs = styleOf(scope);
      return {fill: 'none', ...m.timing, duration: toMs(token(m.timing.duration, cs)), easing: token(m.timing.easing, cs), ...overrides};
    },
    /** `el.animate` shorthand. */
    play(el, name, overrides) {
      return el.animate(frames(name, el), api.timing(name, overrides, el));
    },
    /**
     * A dodo `runAnimation`/`withPresence` spec. `animation` is a getter, so
     * dodo (which reads it when the transition starts) sees the reduced-motion
     * and token state of that moment, not of when the spec was built.
     */
    spec(name, overrides, scope) {
      need(name);
      return {get animation() { return {keyframes: frames(name, scope), options: api.timing(name, overrides, scope)}; }};
    },
    /** The CSS `animation` shorthand for the same motion: `x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards`. */
    shorthand(name) {
      const {duration, easing, fill} = need(name).timing;
      return [`x3-${name}`, `var(${duration})`, `var(${easing})`, fill].filter(Boolean).join(' ');
    },
    /**
     * Add or replace a motion and rewrite every live anim sheet. `tim` values
     * may be token names (`'--x3-duration-3'`) or plain values;
     * `options.reduced` supplies hand-written reduced frames.
     */
    define(name, keyframes, tim = {}, options = {}) {
      register(name, keyframes, {duration: '--x3-duration-3', easing: '--x3-ease-standard', ...tim}, options.reduced);
      for (const ref of liveApis) {
        const other = ref.deref();
        if (other) other._expose(name);
        else liveApis.delete(ref);
      }
      refresh();
      return api;
    },
    /** `animSheet` for this window's document. */
    sheet: (doc, options) => animSheet(doc ?? win?.document, options),
  };
  Object.defineProperty(api, '_expose', {
    value(name) {
      if (!Object.getOwnPropertyDescriptor(api, name)) Object.defineProperty(api, name, {get: () => frames(name), enumerable: true, configurable: true});
    },
  });
  for (const name of registry.keys()) api._expose(name);
  liveApis.add(new WeakRef(api));
  return api;
}

export const motion = createMotion();
export const defineMotion = (...args) => motion.define(...args);

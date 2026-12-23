// Core tokens (D010, D012, D025): the static scales, the registered property list,
// the density-derived sizes, and the precomputed default theme. The solver lives in
// @3sln/x3/theme and is never imported here; tokens.generated.js is its baked output.
import {DEFAULT_DECLS, FORCED_DECLS} from './tokens.generated.js';

export const LAYERS = '@layer x3.norm, x3.tokens, x3.base;';
/** Prefix a component sheet (unlayered, so it wins inside its own shadow root) with the layer order. */
export const componentCss = css => LAYERS + css;

const FONT = {
  sans: 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
};

const STATIC_TOKENS = () => `--x3-font-sans:${FONT.sans};--x3-font-serif:${FONT.serif};--x3-font-mono:${FONT.mono};
--x3-font-ui:var(--x3-font-sans);--x3-font-reading:var(--x3-font-serif);--x3-font-display:var(--x3-font-sans);
--x3-text-xs:.75rem;--x3-text-sm:.875rem;--x3-text-md:1rem;--x3-text-lg:1.125rem;--x3-text-xl:1.25rem;
--x3-text-2xl:1.5rem;--x3-text-3xl:1.875rem;--x3-text-4xl:2.25rem;--x3-text-5xl:3rem;
--x3-leading-tight:1.2;--x3-leading-snug:1.35;--x3-leading-normal:1.5;--x3-leading-relaxed:1.7;
--x3-weight-regular:400;--x3-weight-strong:600;
--x3-tracking-tight:-.02em;--x3-tracking-caps:.06em;--x3-measure:34em;
--x3-space-1:.25rem;--x3-space-2:.5rem;--x3-space-3:.75rem;--x3-space-4:1rem;--x3-space-5:1.5rem;
--x3-space-6:2rem;--x3-space-7:3rem;--x3-space-8:4rem;--x3-space-9:6rem;--x3-space-10:8rem;
--x3-radius-1:calc(4px * var(--x3-roundness));--x3-radius-2:calc(8px * var(--x3-roundness));
--x3-radius-3:calc(12px * var(--x3-roundness));--x3-radius-4:calc(16px * var(--x3-roundness));
--x3-radius-5:calc(24px * var(--x3-roundness));--x3-radius-full:9999px;
--x3-radius-control:var(--x3-radius-2);--x3-radius-card:var(--x3-radius-3);--x3-radius-float:var(--x3-radius-3);
--x3-radius-dialog:var(--x3-radius-4);--x3-radius-sheet:var(--x3-radius-5);
--x3-border:1px;--x3-border-thick:2px;--x3-focus-width:2px;--x3-focus-offset:2px;
--x3-shadow-1:0 1px 1px color-mix(in oklch,var(--x3-shadow-color) 10%,transparent),0 1px 3px color-mix(in oklch,var(--x3-shadow-color) 12%,transparent);
--x3-shadow-2:0 1px 2px color-mix(in oklch,var(--x3-shadow-color) 10%,transparent),0 6px 16px color-mix(in oklch,var(--x3-shadow-color) 14%,transparent);
--x3-shadow-3:0 2px 4px color-mix(in oklch,var(--x3-shadow-color) 8%,transparent),0 14px 32px color-mix(in oklch,var(--x3-shadow-color) 18%,transparent);
--x3-shadow-4:0 4px 8px color-mix(in oklch,var(--x3-shadow-color) 8%,transparent),0 24px 60px color-mix(in oklch,var(--x3-shadow-color) 26%,transparent);
--x3-tint:color-mix(in oklch,currentColor 10%,transparent);--x3-underline:color-mix(in oklch,currentColor 45%,transparent);
--x3-fg-disabled:color-mix(in oklab,var(--x3-fg-muted) 45%,transparent);--x3-inverse-hover:color-mix(in oklch,var(--x3-fg-inverse) 12%,transparent);
--x3-elevation-raised:var(--x3-shadow-1);--x3-elevation-float:var(--x3-shadow-2);
--x3-elevation-sheet:var(--x3-shadow-3);--x3-elevation-modal:var(--x3-shadow-4);
--x3-duration-1:80ms;--x3-duration-2:140ms;--x3-duration-3:220ms;--x3-duration-4:320ms;--x3-duration-5:480ms;
--x3-ease-standard:cubic-bezier(.2,0,0,1);--x3-ease-enter:cubic-bezier(.05,.7,.1,1);
--x3-ease-exit:cubic-bezier(.3,0,.8,.15);--x3-ease-move:cubic-bezier(.65,0,.35,1);
--x3-z-raised:1;--x3-z-sticky:10;--x3-z-chrome:20;--x3-z-fallback:1000;
--x3-inset-top:env(safe-area-inset-top,0px);--x3-inset-bottom:env(safe-area-inset-bottom,0px);
--x3-inset-left:env(safe-area-inset-left,0px);--x3-inset-right:env(safe-area-inset-right,0px);
--x3-app-inset-bottom:0px;--x3-overlay-inset-bottom:0px;
--x3-reserve-bottom:calc(var(--x3-inset-bottom) + var(--x3-app-inset-bottom) + var(--x3-overlay-inset-bottom));`;

/**
 * Registered properties: typed numbers and lengths only, never colours (a registered
 * initial value cannot use light-dark(), and registering would freeze the scheme).
 */
export const PROPERTIES = [
  {name: '--x3-motion-scale', syntax: '<number>', inherits: true, initialValue: '1'},
  {name: '--x3-density', syntax: '<number>', inherits: true, initialValue: '0'},
  {name: '--x3-contrast', syntax: '<number>', inherits: true, initialValue: '0'},
  {name: '--x3-roundness', syntax: '<number>', inherits: true, initialValue: '1'},
  {name: '--x3-icon-stroke', syntax: '<length>', inherits: true, initialValue: '1.5px'},
  {name: '--x3-hit', syntax: '<length>', inherits: true, initialValue: '24px'},
  {name: '--x3-keyboard-inset', syntax: '<length>', inherits: true, initialValue: '0px'},
  {name: '--x3-progress', syntax: '<percentage>', inherits: false, initialValue: '0%'},
];

// The registered properties' initial values, declared too: until JS registers them (server-rendered
// pages, no-JS pages) an unregistered `--x3-roundness` would make every `calc(8px * var(--x3-roundness))` invalid.
const INHERITED_DEFAULTS = () => PROPERTIES.filter(p => p.inherits).map(p => `${p.name}:${p.initialValue};`).join('');

/**
 * Density-derived sizes. var() in a custom property resolves where it is declared, so
 * these are declared on every element and shadow host (the `base` layer, P1.4), not on
 * :root: a local `--x3-density` then reaches them at any shadow depth.
 */
export const DENSITY_DERIVED = `--x3-control-h:calc(2.5rem + .5rem * var(--x3-density));
--x3-row-h:calc(2.5rem + .5rem * var(--x3-density));
--x3-control-px:calc(1rem + .1875rem * var(--x3-density));
--x3-control-gap:calc(.5rem + .125rem * min(var(--x3-density), 0));
--x3-control-text:calc(1rem + .125rem * min(var(--x3-density), 0));
--x3-icon-control:calc(1.25rem + .25rem * var(--x3-density));
--x3-pad-panel:calc(1.5rem + .5rem * min(var(--x3-density), 0) - .5rem * max(var(--x3-density), 0));`;

/** The density rule, for the base layer or any shadow root. */
export const densityCss = () => `:where(*,:host){${DENSITY_DERIVED}}`;

// Whether the browser parses custom-property style queries; one that does not keeps its hover styles (and loses only the touch-mode guard).
// Not a browser (SSR): unknown (null), since the text may reach any engine.
const SQ = typeof CSSStyleSheet == 'undefined' ? null : (() => { try { new CSSStyleSheet().insertRule('@container style(--a:b){}'); return true; } catch { return false; } })();

/**
 * The x3.tokens layer: static scales, the baked default theme, and the input/preference
 * defaults. Starts with the layer order so any subset a shadow root adopts orders correctly.
 */
/** A hover style: only where something hovers (`@media (hover:hover)`, so a tap leaves no sticky hover) and not in touch mode (`install(doc, {input: 'touch'})` sets `--x3-input`, which reaches shadow roots). */
// Server text (sq null) guards with the root attribute touch mode sets, through nesting, so it holds in an engine without style queries;
// a shadow root that adopts it (the page kit's) hovers through `:host`.
export const hover = (css, sq = SQ) => `@media (hover:hover){${sq === null ? `:where(:root:not([data-x3-input=touch]),:host){${css}}` : sq ? `@container not style(--x3-input:touch){${css}}` : css}}`;

/** A touch style: where the media query holds (default a coarse pointer) or in touch mode, which a media query cannot see. */
export const touch = (css, media = '(pointer:coarse)', sq = SQ) => `@media ${media}{${css}}${sq === null ? `:where(:root[data-x3-input=touch]){${css}}` : sq ? `@container style(--x3-input:touch){${css}}` : ''}`;

export const tokensCss = () => `${LAYERS}@layer x3.tokens{:root{${STATIC_TOKENS()}${DEFAULT_DECLS}${INHERITED_DEFAULTS()}}
@media (pointer:coarse){:root{--x3-density:1;--x3-hit:2.75rem}}
:root[data-x3-input=touch]{--x3-density:1;--x3-hit:2.75rem}
@media (prefers-reduced-motion:reduce){:root{--x3-motion-scale:0}}
@media (prefers-contrast:more){:root{--x3-contrast:1}}
@media (forced-colors:active){:root{${FORCED_DECLS}}}
}`;

/** Registers the typed properties on a window; safe to call repeatedly. */
export function registerProperties(win = globalThis) {
  for (const p of PROPERTIES) { try { win.CSS.registerProperty(p); } catch { /* already registered */ } }
}

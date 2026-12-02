/*
 * x3ui.proto.js — CONCEPT PROTOTYPE of the @3sln/ui install factory (revision 2).
 *
 * A single classic script (no imports, no build, opens from file://). It exposes
 * `window.X3UI = {install, ssr, defineIcon, defineMotion, ...}` (no colour solver: see x3ui-theme). The real
 * package would be ESM split into modules (theme, sheets, icons, layers, keys,
 * place, elements/*); everything is in one file so the concept reads top to bottom.
 *
 * Icons: Lucide (ISC licence, https://lucide.dev), path data copied verbatim from
 * lucide v0.547.0 and renamed to semantic keys. See CONCEPT.md §6.
 */
(() => {
  'use strict';
  const VERSION = '0.1.0-concept';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const REG = Symbol.for('@3sln/ui');

  /* ===================================================================== *
   * 0. One instance per window                                             *
   * ===================================================================== */
  // A second copy (bundler duplicate, nook's local dep) must not install a second
  // sprite, sheet set or key registry. The first copy registers itself on the
  // window under a global symbol; later copies delegate to it. Same major: silent.
  // Different major: warn, and still delegate (two registries is always worse).
  {
    const prior = window[REG];
    if (prior?.api) {
      if (String(prior.VERSION).split('.')[0] !== VERSION.split('.')[0] || String(prior.VERSION).split('.')[1] !== VERSION.split('.')[1]) {
        console.warn(`@3sln/ui: ${VERSION} loaded after ${prior.VERSION}; using ${prior.VERSION}. Dedupe the dependency.`);
      }
      window.X3UI = prior.api;
      return;
    }
  }

  /* ===================================================================== *
   * 1–2. No colour math here. The solver lives in the separate theme module
   * (`@3sln/ui/theme`, x3ui-theme.proto.js). The default theme is PRECOMPUTED at
   * build time and baked in below, so apps that never theme never load the solver.
   * ===================================================================== */
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const DEFAULT_DECLS = /* precomputed by build.mjs from x3ui-theme defaultDecls() */ "color-scheme:light dark;--x3-bg:light-dark(oklch(98.6% 0.004 75.0),oklch(18.5% 0.006 75.0));--x3-surface-1:light-dark(oklch(95.8% 0.004 75.0),oklch(21.3% 0.006 75.0));--x3-surface-2:light-dark(oklch(92.8% 0.004 75.0),oklch(24.3% 0.006 75.0));--x3-surface-3:light-dark(oklch(89.1% 0.004 75.0),oklch(28.0% 0.006 75.0));--x3-surface-float:light-dark(oklch(100.0% 0.000 75.0),oklch(25.0% 0.006 75.0));--x3-fg:color-mix(in oklch,light-dark(oklch(20.2% 0.008 75.0),oklch(96.1% 0.008 75.0)),light-dark(oklch(23.4% 0.008 75.0),oklch(93.5% 0.008 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-fg-muted:color-mix(in oklch,light-dark(oklch(48.9% 0.006 75.0),oklch(65.2% 0.006 75.0)),light-dark(oklch(38.6% 0.006 75.0),oklch(77.0% 0.006 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-fg-subtle:color-mix(in oklch,light-dark(oklch(58.4% 0.006 75.0),oklch(55.2% 0.006 75.0)),light-dark(oklch(48.9% 0.006 75.0),oklch(65.2% 0.006 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-line:color-mix(in oklch,light-dark(oklch(89.8% 0.006 75.0),oklch(28.6% 0.006 75.0)),light-dark(oklch(83.4% 0.006 75.0),oklch(34.3% 0.006 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-line-strong:color-mix(in oklch,light-dark(oklch(58.4% 0.006 75.0),oklch(55.2% 0.006 75.0)),light-dark(oklch(48.9% 0.006 75.0),oklch(65.2% 0.006 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-state-hover:color-mix(in oklch,light-dark(oklch(20.2% 0.008 75.0 / 0.055),oklch(96.1% 0.008 75.0 / 0.08)),light-dark(oklch(23.4% 0.008 75.0 / 0.055),oklch(93.5% 0.008 75.0 / 0.08)) calc(var(--x3-contrast,0) * 100%));--x3-state-press:color-mix(in oklch,light-dark(oklch(20.2% 0.008 75.0 / 0.1),oklch(96.1% 0.008 75.0 / 0.14)),light-dark(oklch(23.4% 0.008 75.0 / 0.1),oklch(93.5% 0.008 75.0 / 0.14)) calc(var(--x3-contrast,0) * 100%));--x3-surface-inverse:light-dark(oklch(25.0% 0.006 75.0),oklch(93.0% 0.006 75.0));--x3-fg-inverse:light-dark(oklch(90.4% 0.006 75.0),oklch(27.6% 0.006 75.0));--x3-fg-inverse-muted:color-mix(in oklch,light-dark(oklch(67.9% 0.006 75.0),oklch(47.1% 0.006 75.0)),light-dark(oklch(78.2% 0.006 75.0),oklch(38.3% 0.006 75.0)) calc(var(--x3-contrast,0) * 100%));--x3-accent:color-mix(in oklch,light-dark(oklch(57.0% 0.150 42.0),oklch(72.0% 0.130 48.0)),light-dark(oklch(47.4% 0.143 42.0),oklch(72.1% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-accent-hover:color-mix(in oklch,light-dark(oklch(52.5% 0.150 42.0),oklch(76.5% 0.130 48.0)),light-dark(oklch(42.9% 0.130 42.0),oklch(76.6% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-accent-ink:light-dark(oklch(99.5% 0.003 42.0),oklch(20.0% 0.020 48.0));--x3-accent-text:color-mix(in oklch,light-dark(oklch(50.4% 0.150 42.0),oklch(72.0% 0.130 48.0)),light-dark(oklch(39.8% 0.121 42.0),oklch(78.1% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-accent-graphic:color-mix(in oklch,light-dark(oklch(57.0% 0.150 42.0),oklch(72.0% 0.130 48.0)),light-dark(oklch(50.4% 0.150 42.0),oklch(72.0% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-focus:color-mix(in oklch,light-dark(oklch(57.0% 0.150 42.0),oklch(72.0% 0.130 48.0)),light-dark(oklch(50.4% 0.150 42.0),oklch(72.0% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-accent-soft:light-dark(oklch(92.6% 0.040 42.0),oklch(27.5% 0.059 48.0));--x3-accent-soft-ink:color-mix(in oklch,light-dark(oklch(50.4% 0.150 42.0),oklch(72.0% 0.130 48.0)),light-dark(oklch(39.8% 0.120 42.0),oklch(78.1% 0.130 48.0)) calc(var(--x3-contrast,0) * 100%));--x3-danger-soft:light-dark(oklch(93.6% 0.032 27.0),oklch(26.5% 0.050 27.0));--x3-danger-text:color-mix(in oklch,light-dark(oklch(51.0% 0.180 27.0),oklch(67.2% 0.180 27.0)),light-dark(oklch(40.6% 0.166 27.0),oklch(78.4% 0.126 27.0)) calc(var(--x3-contrast,0) * 100%));--x3-warning-soft:light-dark(oklch(93.6% 0.042 70.0),oklch(26.5% 0.042 70.0));--x3-warning-text:color-mix(in oklch,light-dark(oklch(49.4% 0.107 70.0),oklch(65.9% 0.143 70.0)),light-dark(oklch(39.0% 0.085 70.0),oklch(77.8% 0.150 70.0)) calc(var(--x3-contrast,0) * 100%));--x3-success-soft:light-dark(oklch(93.6% 0.039 152.0),oklch(26.5% 0.039 152.0));--x3-success-text:color-mix(in oklch,light-dark(oklch(47.5% 0.125 152.0),oklch(63.6% 0.140 152.0)),light-dark(oklch(37.5% 0.099 152.0),oklch(75.4% 0.140 152.0)) calc(var(--x3-contrast,0) * 100%));--x3-info-soft:light-dark(oklch(93.6% 0.033 245.0),oklch(26.5% 0.036 245.0));--x3-info-text:color-mix(in oklch,light-dark(oklch(48.7% 0.123 245.0),oklch(64.9% 0.130 245.0)),light-dark(oklch(38.4% 0.097 245.0),oklch(76.7% 0.128 245.0)) calc(var(--x3-contrast,0) * 100%));--x3-danger:color-mix(in oklch,light-dark(oklch(56.0% 0.190 27.0),oklch(56.0% 0.190 27.0)),light-dark(oklch(48.2% 0.190 27.0),oklch(48.2% 0.190 27.0)) calc(var(--x3-contrast,0) * 100%));--x3-danger-ink:light-dark(oklch(99.5% 0.003 42.0),oklch(99.5% 0.003 48.0));--x3-shadow-color:light-dark(oklch(18.0% 0.009 75.0 / 0.55),oklch(18.0% 0.009 75.0 / 1));--x3-scrim:light-dark(oklch(12.0% 0.006 75.0 / 0.36),oklch(12.0% 0.006 75.0 / 0.62));--x3-edge-light:light-dark(oklch(100.0% 0.000 0.0 / 0.6),oklch(100.0% 0.000 0.0 / 0.07));";

  /* ===================================================================== *
   * 3. Static tokens                                                        *
   * ===================================================================== */
  const FONT = {
    sans: 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
    serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  };
  const STATIC_TOKENS = `
  --x3-font-sans:${FONT.sans};--x3-font-serif:${FONT.serif};--x3-font-mono:${FONT.mono};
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

  // Density is a NUMBER (--x3-density: -1 compact, 0 comfortable, 1 touch), registered so it
  // inherits through shadow roots and rejects junk. Sizes are calc()'d from it. They are
  // declared per element (in `base`, which every root adopts), because var() in a custom
  // property resolves where it is declared: on :root alone, `.inspector{--x3-density:-1}`
  // would not reach --x3-control-h. Only calc-computable values follow density; layout
  // changes keyed to density would need container style queries, so we don't do them.
  const DENSITY_DERIVED = `
    --x3-control-h:calc(2.5rem + .5rem * var(--x3-density));
    --x3-row-h:calc(2.5rem + .5rem * var(--x3-density));
    --x3-control-px:calc(1rem + .1875rem * var(--x3-density));
    --x3-control-gap:calc(.5rem + .125rem * min(var(--x3-density), 0));
    --x3-control-text:calc(1rem + .125rem * min(var(--x3-density), 0));
    --x3-icon-control:calc(1.25rem + .25rem * var(--x3-density));
    --x3-pad-panel:calc(1.5rem + .5rem * min(var(--x3-density), 0) - .5rem * max(var(--x3-density), 0));`;

  /* ===================================================================== *
   * 4. Sheets                                                               *
   * ===================================================================== */
  // Every x3 sheet starts with the FULL layer-order statement, so any subset a
  // shadow root adopts orders correctly (layer order is per tree scope; the <head>
  // pin only covers the document). Rule: x3 sheets first in adoptedStyleSheets.
  // All x3 sheets live in cascade layers so app CSS wins. The ORDER statement is
  // also emitted as the first <style> in <head> (install() and ssr.head()), so
  // layered app CSS (Tailwind v4, @layer app) declared later always ranks above x3.
  const LAYERS = '@layer x3.norm, x3.tokens, x3.base;';
  const X3_HOSTS = 'x3ui-popover,x3ui-menu,x3ui-tooltip,x3ui-toasts';
  const NORM = `${LAYERS}@layer x3.norm{
  *,::before,::after,::backdrop{box-sizing:border-box;margin:0;padding:0;border:0 solid;}
  html,:host{line-height:var(--x3-leading-normal,1.5);-webkit-text-size-adjust:100%;tab-size:4;
    font-family:var(--x3-font-ui);-webkit-tap-highlight-color:transparent;}
  html{background:var(--x3-bg);color:var(--x3-fg);}
  body{min-block-size:100dvh;-webkit-font-smoothing:antialiased;}
  hr{block-size:0;color:inherit;border-top-width:1px;}
  h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit;text-wrap:balance;}
  p{text-wrap:pretty;}
  a{color:inherit;text-decoration:inherit;}
  b,strong{font-weight:var(--x3-weight-strong);}
  code,kbd,samp,pre{font-family:var(--x3-font-mono);font-size:1em;}
  ol,ul,menu{list-style:none;} /* Safari drops list semantics: add role=list where it matters (or use .x3-prose) */
  img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle;}
  img,video{max-inline-size:100%;block-size:auto;}
  button,input,select,optgroup,textarea,::file-selector-button{font:inherit;letter-spacing:inherit;color:inherit;background:transparent;border-radius:0;}
  button,[role=button]{cursor:pointer;}
  :disabled{cursor:default;}
  textarea{resize:vertical;}
  ::placeholder{opacity:1;color:var(--x3-fg-subtle);}
  table{border-collapse:collapse;text-indent:0;}
  [hidden]:where(:not([hidden=until-found])){display:none!important;}
  /* Keep the UA centring of native overlays (no-JS pages): "*{margin:0}" would pin them to (0,0). */
  :where(dialog,[popover]):not(${X3_HOSTS}){margin:auto;}
  }`;

  const BASE = `${LAYERS}@layer x3.base{
  :where(*,:host){${DENSITY_DERIVED}}
  :where(:root,:host){accent-color:var(--x3-accent-graphic);scrollbar-color:var(--x3-line-strong) transparent;}
  ::selection{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);}
  :where(:focus-visible){outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset);}
  :where(kbd){display:inline-flex;align-items:center;min-inline-size:1.6em;justify-content:center;padding:0 .4em;
    font:var(--x3-weight-regular) .8em/1.6 var(--x3-font-sans);color:var(--x3-fg-muted);background:var(--x3-surface-2);
    border-radius:var(--x3-radius-1);box-shadow:inset 0 -1px 0 var(--x3-line);}
  :where(hr){border-color:var(--x3-line);}
  /* Shortcut hints only where a keyboard-ish pointer exists (iPad + trackpad keeps them). */
  @media not (any-pointer:fine){:where(button,[role=menuitem]) kbd{display:none}}
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)) kbd{margin-inline-start:auto;font-weight:var(--x3-weight-regular);background:color-mix(in oklch,currentColor 10%,transparent);color:inherit;box-shadow:none;opacity:.8}

  /* Links: styled in prose and when asked (Q2 default: prose only), not on every <a>. */
  /* Styling hooks are CLASSES (x3- prefix, one class per role); attributes only carry behaviour or state. */
  :where(.x3-prose a:not([class]),.x3-link){color:var(--x3-accent-text);text-decoration:underline;
    text-decoration-thickness:1px;text-underline-offset:.2em;text-decoration-color:color-mix(in oklch,currentColor 45%,transparent);}
  :where(.x3-link):hover{text-decoration-color:currentColor;}

  /* Buttons: native <button> or <a>, opt in with ONE role class: .x3-primary | .x3-secondary | .x3-quiet | .x3-danger
     (+ .x3-round). No wrapper element, no base class to forget. */
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)){position:relative;display:inline-flex;align-items:center;justify-content:center;
    gap:var(--x3-control-gap);min-block-size:var(--x3-control-h);padding-inline:var(--x3-control-px);
    font-size:var(--x3-control-text);font-weight:var(--x3-weight-strong);line-height:1;white-space:nowrap;
    border-radius:var(--x3-radius-control);color:var(--x3-fg);background-color:var(--x3-surface-2);text-decoration:none;
    --x3-icon-size:var(--x3-icon-control);user-select:none;
    transition:background-color var(--x3-duration-2) var(--x3-ease-standard),scale var(--x3-duration-1) var(--x3-ease-standard),color var(--x3-duration-2);}
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger))::after{content:"";position:absolute;
    inset:min(0px,calc((var(--x3-control-h) - var(--x3-hit)) / 2));}
  @media (hover:hover){:where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)):where(:hover:not(:disabled)){background-image:linear-gradient(var(--x3-state-hover),var(--x3-state-hover));}}
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)):where(:active:not(:disabled)){background-image:linear-gradient(var(--x3-state-press),var(--x3-state-press));scale:calc(1 - .03 * var(--x3-motion-scale));}
  :where(.x3-primary){background-color:var(--x3-accent);color:var(--x3-accent-ink);}
  @media (hover:hover){:where(.x3-primary:hover:not(:disabled)){background-color:var(--x3-accent-hover);background-image:none;}}
  :where(.x3-quiet){background-color:transparent;color:var(--x3-fg-muted);}
  :where(.x3-quiet:hover){color:var(--x3-fg);}
  :where(.x3-danger){background-color:var(--x3-danger);color:var(--x3-danger-ink);}
  /* Icon-only = labelled + a lone icon. Unlabelled icon buttons stay text-shaped (and fail review). */
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)[aria-label]:has(> x3ui-icon:only-child,> svg.x3-icon:only-child)){inline-size:var(--x3-control-h);padding:0;}
  :where(.x3-round){border-radius:var(--x3-radius-full);}
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)[aria-pressed=true]){background-color:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);--x3-icon-fill:currentColor;}
  :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger):disabled,:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)[aria-disabled=true]){opacity:.45;cursor:not-allowed;}
  :where(.x3-tone-danger){color:var(--x3-danger-text);}

  /* Fields: styled by default; intrinsic width (forms set their own). */
  :where(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden],[type=button],[type=submit]),select,textarea){
    min-block-size:var(--x3-control-h);padding:0 calc(var(--x3-control-px) * .75);max-inline-size:100%;
    font-size:max(var(--x3-control-text),var(--x3-field-min-text,0px));color:var(--x3-fg);background:var(--x3-surface-1);
    border:1px solid var(--x3-line-strong);border-radius:var(--x3-radius-control);}
  :where(textarea){padding-block:.5em;line-height:var(--x3-leading-normal);}
  :where(input,select,textarea):focus-visible{outline-offset:0;border-color:var(--x3-focus);}
  @media (pointer:coarse){:where(:root){--x3-field-min-text:16px;}}

  /* Native dialog, styled directly (x3ui-dialog / ui.dialog only enhance it). */
  :where(dialog){inline-size:min(32rem,calc(100vw - 2rem));max-block-size:calc(100dvh - 2rem);padding:var(--x3-space-5);
    color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-dialog);
    box-shadow:var(--x3-elevation-modal),inset 0 1px 0 var(--x3-edge-light);overflow:auto;overscroll-behavior:contain;}
  /* Open/close are CSS transitions (+ @starting-style), not keyframes: no keyframes sheet to share. */
  :where(dialog){opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px);
    transition:opacity var(--x3-duration-2) var(--x3-ease-exit),translate var(--x3-duration-2) var(--x3-ease-exit),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
  :where(dialog[open]){opacity:1;translate:0 0;transition-duration:var(--x3-duration-4);transition-timing-function:var(--x3-ease-enter);}
  @starting-style{:where(dialog[open]){opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
  :where(dialog)::backdrop{background:var(--x3-scrim);opacity:0;transition:opacity var(--x3-duration-3),overlay var(--x3-duration-3) allow-discrete,display var(--x3-duration-3) allow-discrete;}
  :where(dialog[open])::backdrop{opacity:1}
  @starting-style{:where(dialog[open])::backdrop{opacity:0}}
  :where(dialog[data-presentation=sheet]){margin:auto 0 var(--x3-keyboard-inset);inline-size:100%;max-inline-size:none;
    border-radius:var(--x3-radius-sheet) var(--x3-radius-sheet) 0 0;padding:var(--x3-space-4) var(--x3-space-4) calc(var(--x3-space-4) + var(--x3-inset-bottom));}
  :where(dialog[data-presentation=sheet]){translate:0 calc(var(--x3-motion-scale) * 100%)}
  :where(dialog[data-presentation=sheet][open]){translate:0 0}
  @starting-style{:where(dialog[data-presentation=sheet][open]){translate:0 calc(var(--x3-motion-scale) * 100%)}}

  /* Native popovers (SSR / no-JS menus): a float surface; anchored with CSS where supported. */
  :where([popover]:not(${X3_HOSTS})){padding:var(--x3-space-1);color:var(--x3-fg);background:var(--x3-surface-float);
    border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);}
  @supports (position-area:block-end){
    :where([popover].x3-anchored:not(${X3_HOSTS})){inset:auto;margin:6px 0;position-area:block-end span-inline-end;
      position-try-fallbacks:flip-block,flip-inline;}
  }

  /* Prose recipe: descriptions, markdown cards, manuscript. Not a utility class. */
  :where(.x3-prose){line-height:var(--x3-leading-relaxed);max-inline-size:var(--x3-measure);}
  :where(.x3-prose) :where(p,ul,ol,blockquote,pre,figure,table){margin-block:0 1em;}
  :where(.x3-prose) :where(h1,h2,h3,h4){font-weight:var(--x3-weight-strong);line-height:var(--x3-leading-tight);letter-spacing:var(--x3-tracking-tight);margin-block:1.5em .5em;}
  :where(.x3-prose) :where(h1){font-size:var(--x3-text-2xl)} :where(.x3-prose) :where(h2){font-size:var(--x3-text-xl)}
  :where(.x3-prose) :where(h3){font-size:var(--x3-text-lg)} :where(.x3-prose) :where(ul){list-style:disc;padding-inline-start:1.4em}
  :where(.x3-prose) :where(ol){list-style:decimal;padding-inline-start:1.4em}
  :where(.x3-prose) :where(blockquote){padding-inline-start:1em;border-inline-start:3px solid var(--x3-line);color:var(--x3-fg-muted)}
  :where(.x3-prose) :where(code){padding:.1em .3em;border-radius:var(--x3-radius-1);background:var(--x3-surface-2);font-size:.9em}

  /* SSR icons: same look as <x3ui-icon> without JS. */
  :where(svg.x3-icon){display:inline-block;inline-size:var(--x3-icon-size,1.25em);block-size:var(--x3-icon-size,1.25em);
    vertical-align:-.25em;vertical-align:calc((1cap - var(--x3-icon-size,1.25em)) / 2);flex:none;fill:none;stroke:currentColor;
    stroke-width:var(--x3-icon-stroke,1.5px);stroke-linecap:round;stroke-linejoin:round;}
  :where(svg.x3-icon *){vector-effect:non-scaling-stroke;}
  :where(svg.x3-icon[data-paint=fill]){fill:currentColor;stroke:none;}
  :where(svg.x3-icon .solid){fill:var(--x3-icon-fill,none);}
  :where(svg.x3-icon .accent){stroke:var(--x3-icon-color-2,currentColor);}
  :where(.x3-sr-only){position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
  .x3-context{-webkit-touch-callout:none;}

  /* Forced colors: boundaries and states that were drawn with shadow or tint. */
  @media (forced-colors:active){
    :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)){border:1px solid ButtonText;}
    :where([aria-pressed=true],[aria-current]:not([aria-current=false]),[aria-checked=true],[aria-selected=true]){
      forced-color-adjust:none!important;background:Highlight!important;color:HighlightText!important;}
    :where(dialog,[popover]:not(${X3_HOSTS})){border:1px solid CanvasText;}
  }
  }`;

  const PROPERTIES = [
    {name: '--x3-motion-scale', syntax: '<number>', inherits: true, initialValue: '1'},
    {name: '--x3-density', syntax: '<number>', inherits: true, initialValue: '0'},
    {name: '--x3-contrast', syntax: '<number>', inherits: true, initialValue: '0'},
    {name: '--x3-roundness', syntax: '<number>', inherits: true, initialValue: '1'},
    {name: '--x3-icon-stroke', syntax: '<length>', inherits: true, initialValue: '1.5px'},
    {name: '--x3-hit', syntax: '<length>', inherits: true, initialValue: '24px'},
    {name: '--x3-keyboard-inset', syntax: '<length>', inherits: true, initialValue: '0px'},
    {name: '--x3-progress', syntax: '<percentage>', inherits: false, initialValue: '0%'},
  ];

  /* ===================================================================== *
   * 5. Icons: SETS, a CSS-selected chain, per-key fallthrough, lazy shards  *
   * ===================================================================== */
  // A set = metrics + a manifest (key -> shard) + lazily loaded glyphs. Registering a set
  // costs nothing until a key resolves to one of its shards. The chain comes from the
  // inherited custom property --x3-icons ("storia-brand, material"); the default set
  // (lucide) is always last; defineIcon() overrides sit on top of every set.
  const ICON_ALL = {"close":[["path",{"d":"M18 6 6 18"}],["path",{"d":"m6 6 12 12"}]],"back":[["path",{"d":"m12 19-7-7 7-7"}],["path",{"d":"M19 12H5"}]],"forward":[["path",{"d":"M5 12h14"}],["path",{"d":"m12 5 7 7-7 7"}]],"chevron-down":[["path",{"d":"m6 9 6 6 6-6"}]],"chevron-up":[["path",{"d":"m18 15-6-6-6 6"}]],"chevron-left":[["path",{"d":"m15 18-6-6 6-6"}]],"chevron-right":[["path",{"d":"m9 18 6-6-6-6"}]],"more":[["circle",{"cx":"12","cy":"12","r":"1"}],["circle",{"cx":"19","cy":"12","r":"1"}],["circle",{"cx":"5","cy":"12","r":"1"}]],"more-vertical":[["circle",{"cx":"12","cy":"12","r":"1"}],["circle",{"cx":"12","cy":"5","r":"1"}],["circle",{"cx":"12","cy":"19","r":"1"}]],"menu":[["path",{"d":"M4 5h16"}],["path",{"d":"M4 12h16"}],["path",{"d":"M4 19h16"}]],"search":[["path",{"d":"m21 21-4.34-4.34"}],["circle",{"cx":"11","cy":"11","r":"8"}]],"add":[["path",{"d":"M5 12h14"}],["path",{"d":"M12 5v14"}]],"remove":[["path",{"d":"M5 12h14"}]],"check":[["path",{"d":"M20 6 9 17l-5-5"}]],"edit":[["path",{"d":"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}],["path",{"d":"m15 5 4 4"}]],"delete":[["path",{"d":"M10 11v6"}],["path",{"d":"M14 11v6"}],["path",{"d":"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"}],["path",{"d":"M3 6h18"}],["path",{"d":"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"}]],"copy":[["rect",{"width":"14","height":"14","x":"8","y":"8","rx":"2","ry":"2"}],["path",{"d":"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"}]],"share":[["path",{"d":"M12 2v13"}],["path",{"d":"m16 6-4-4-4 4"}],["path",{"d":"M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"}]],"download":[["path",{"d":"M12 15V3"}],["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["path",{"d":"m7 10 5 5 5-5"}]],"upload":[["path",{"d":"M12 3v12"}],["path",{"d":"m17 8-5-5-5 5"}],["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}]],"external":[["path",{"d":"M15 3h6v6"}],["path",{"d":"M10 14 21 3"}],["path",{"d":"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"}]],"link":[["path",{"d":"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"}],["path",{"d":"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"}]],"settings":[["path",{"d":"M10 5H3"}],["path",{"d":"M12 19H3"}],["path",{"d":"M14 3v4"}],["path",{"d":"M16 17v4"}],["path",{"d":"M21 12h-9"}],["path",{"d":"M21 19h-5"}],["path",{"d":"M21 5h-7"}],["path",{"d":"M8 10v4"}],["path",{"d":"M8 12H3"}]],"filter":[["path",{"d":"M2 5h20"}],["path",{"d":"M6 12h12"}],["path",{"d":"M9 19h6"}]],"sort":[["path",{"d":"m21 16-4 4-4-4"}],["path",{"d":"M17 20V4"}],["path",{"d":"m3 8 4-4 4 4"}],["path",{"d":"M7 4v16"}]],"refresh":[["path",{"d":"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],["path",{"d":"M21 3v5h-5"}],["path",{"d":"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],["path",{"d":"M8 16H3v5"}]],"undo":[["path",{"d":"M9 14 4 9l5-5"}],["path",{"d":"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"}]],"redo":[["path",{"d":"m15 14 5-5-5-5"}],["path",{"d":"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"}]],"drag":[["circle",{"cx":"9","cy":"12","r":"1"}],["circle",{"cx":"9","cy":"5","r":"1"}],["circle",{"cx":"9","cy":"19","r":"1"}],["circle",{"cx":"15","cy":"12","r":"1"}],["circle",{"cx":"15","cy":"5","r":"1"}],["circle",{"cx":"15","cy":"19","r":"1"}]],"expand":[["path",{"d":"M15 3h6v6"}],["path",{"d":"m21 3-7 7"}],["path",{"d":"m3 21 7-7"}],["path",{"d":"M9 21H3v-6"}]],"collapse":[["path",{"d":"m14 10 7-7"}],["path",{"d":"M20 10h-6V4"}],["path",{"d":"m3 21 7-7"}],["path",{"d":"M4 14h6v6"}]],"play":[["path",{"d":"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"}]],"pause":[["rect",{"x":"14","y":"3","width":"5","height":"18","rx":"1"}],["rect",{"x":"5","y":"3","width":"5","height":"18","rx":"1"}]],"skip-back":[["path",{"d":"M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"}],["path",{"d":"M3 20V4"}]],"skip-forward":[["path",{"d":"M21 4v16"}],["path",{"d":"M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"}]],"replay":[["path",{"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{"d":"M3 3v5h5"}]],"forward-skip":[["path",{"d":"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"}],["path",{"d":"M21 3v5h-5"}]],"volume":[["path",{"d":"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"}],["path",{"d":"M16 9a5 5 0 0 1 0 6"}],["path",{"d":"M19.364 18.364a9 9 0 0 0 0-12.728"}]],"mute":[["path",{"d":"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"}],["line",{"x1":"22","x2":"16","y1":"9","y2":"15"}],["line",{"x1":"16","x2":"22","y1":"9","y2":"15"}]],"record":[["circle",{"cx":"12","cy":"12","r":"10"}]],"stop":[["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2"}]],"headphones":[["path",{"d":"M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"}]],"mic":[["path",{"d":"M12 19v3"}],["path",{"d":"M19 10v2a7 7 0 0 1-14 0v-2"}],["rect",{"x":"9","y":"2","width":"6","height":"13","rx":"3"}]],"speed":[["path",{"d":"m12 14 4-4"}],["path",{"d":"M3.34 19a10 10 0 1 1 17.32 0"}]],"timer":[["line",{"x1":"10","x2":"14","y1":"2","y2":"2"}],["line",{"x1":"12","x2":"15","y1":"14","y2":"11"}],["circle",{"cx":"12","cy":"14","r":"8"}]],"chapters":[["path",{"d":"M16 5H3"}],["path",{"d":"M11 12H3"}],["path",{"d":"M11 19H3"}],["path",{"d":"M21 16V5"}],["circle",{"cx":"18","cy":"16","r":"3"}]],"waveform":[["path",{"d":"M2 10v3"}],["path",{"d":"M6 6v11"}],["path",{"d":"M10 3v18"}],["path",{"d":"M14 8v7"}],["path",{"d":"M18 5v13"}],["path",{"d":"M22 10v3"}]],"book":[["path",{"d":"M12 7v14"}],["path",{"d":"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"}]],"library":[["path",{"d":"m16 6 4 14"}],["path",{"d":"M12 6v14"}],["path",{"d":"M8 8v12"}],["path",{"d":"M4 4v16"}]],"bookmark":[["path",{"d":"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"}]],"list":[["path",{"d":"M3 5h.01"}],["path",{"d":"M3 12h.01"}],["path",{"d":"M3 19h.01"}],["path",{"d":"M8 5h13"}],["path",{"d":"M8 12h13"}],["path",{"d":"M8 19h13"}]],"file":[["path",{"d":"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"}],["path",{"d":"M14 2v4a2 2 0 0 0 2 2h4"}]],"folder":[["path",{"d":"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"}]],"image":[["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2","ry":"2"}],["circle",{"cx":"9","cy":"9","r":"2"}],["path",{"d":"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"}]],"text":[["path",{"d":"M12 4v16"}],["path",{"d":"M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"}],["path",{"d":"M9 20h6"}]],"bold":[["path",{"d":"M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"}]],"italic":[["line",{"x1":"19","x2":"10","y1":"4","y2":"4"}],["line",{"x1":"14","x2":"5","y1":"20","y2":"20"}],["line",{"x1":"15","x2":"9","y1":"4","y2":"20"}]],"heading":[["path",{"d":"M6 12h12"}],["path",{"d":"M6 20V4"}],["path",{"d":"M18 20V4"}]],"quote":[["path",{"d":"M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"}],["path",{"d":"M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"}]],"code":[["path",{"d":"m16 18 6-6-6-6"}],["path",{"d":"m8 6-6 6 6 6"}]],"annotate":[["path",{"d":"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"}],["path",{"d":"M7 11h10"}],["path",{"d":"M7 15h6"}],["path",{"d":"M7 7h8"}]],"highlight":[["path",{"d":"m9 11-6 6v3h9l3-3"}],["path",{"d":"m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"}]],"info":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M12 16v-4"}],["path",{"d":"M12 8h.01"}]],"warning":[["path",{"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{"d":"M12 9v4"}],["path",{"d":"M12 17h.01"}]],"error":[["circle",{"cx":"12","cy":"12","r":"10"}],["line",{"x1":"12","x2":"12","y1":"8","y2":"12"}],["line",{"x1":"12","x2":"12.01","y1":"16","y2":"16"}]],"success":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"m9 12 2 2 4-4"}]],"help":[["circle",{"cx":"12","cy":"12","r":"10"}],["path",{"d":"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"}],["path",{"d":"M12 17h.01"}]],"lock":[["rect",{"width":"18","height":"11","x":"3","y":"11","rx":"2","ry":"2"}],["path",{"d":"M7 11V7a5 5 0 0 1 10 0v4"}]],"unlock":[["rect",{"width":"18","height":"11","x":"3","y":"11","rx":"2","ry":"2"}],["path",{"d":"M7 11V7a5 5 0 0 1 9.9-1"}]],"show":[["path",{"d":"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"}],["circle",{"cx":"12","cy":"12","r":"3"}]],"hide":[["path",{"d":"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"}],["path",{"d":"M14.084 14.158a3 3 0 0 1-4.242-4.242"}],["path",{"d":"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"}],["path",{"d":"m2 2 20 20"}]],"star":[["path",{"d":"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"}]],"heart":[["path",{"d":"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"}]],"bell":[["path",{"d":"M10.268 21a2 2 0 0 0 3.464 0"}],["path",{"d":"M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"}]],"bell-dot":[["path",{"d":"M10.268 21a2 2 0 0 0 3.464 0"}],["path",{"d":"M13.916 2.314A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.74 7.327A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673 9 9 0 0 1-.585-.665"}],["circle",{"cx":"18","cy":"8","r":"3"}]],"offline":[["path",{"d":"M12 20h.01"}],["path",{"d":"M8.5 16.429a5 5 0 0 1 7 0"}],["path",{"d":"M5 12.859a10 10 0 0 1 5.17-2.69"}],["path",{"d":"M19 12.859a10 10 0 0 0-2.007-1.523"}],["path",{"d":"M2 8.82a15 15 0 0 1 4.177-2.643"}],["path",{"d":"M22 8.82a15 15 0 0 0-11.288-3.764"}],["path",{"d":"m2 2 20 20"}]],"cloud":[["path",{"d":"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"}]],"cloud-download":[["path",{"d":"M12 13v8l-4-4"}],["path",{"d":"m12 21 4-4"}],["path",{"d":"M4.393 15.269A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.436 8.284"}]],"user":[["path",{"d":"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"}],["circle",{"cx":"12","cy":"7","r":"4"}]],"users":[["path",{"d":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"}],["path",{"d":"M16 3.128a4 4 0 0 1 0 7.744"}],["path",{"d":"M22 21v-2a4 4 0 0 0-3-3.87"}],["circle",{"cx":"9","cy":"7","r":"4"}]],"home":[["path",{"d":"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"}],["path",{"d":"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"}]],"discover":[["path",{"d":"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"}],["circle",{"cx":"12","cy":"12","r":"10"}]],"layers":[["path",{"d":"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"}],["path",{"d":"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"}],["path",{"d":"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"}]],"study":[["path",{"d":"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"}],["path",{"d":"M22 10v6"}],["path",{"d":"M6 12.5V16a6 3 0 0 0 12 0v-3.5"}]],"light":[["circle",{"cx":"12","cy":"12","r":"4"}],["path",{"d":"M12 2v2"}],["path",{"d":"M12 20v2"}],["path",{"d":"m4.93 4.93 1.41 1.41"}],["path",{"d":"m17.66 17.66 1.41 1.41"}],["path",{"d":"M2 12h2"}],["path",{"d":"M20 12h2"}],["path",{"d":"m6.34 17.66-1.41 1.41"}],["path",{"d":"m19.07 4.93-1.41 1.41"}]],"dark":[["path",{"d":"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"}]],"system":[["rect",{"width":"20","height":"14","x":"2","y":"3","rx":"2"}],["line",{"x1":"8","x2":"16","y1":"21","y2":"21"}],["line",{"x1":"12","x2":"12","y1":"17","y2":"21"}]],"keyboard":[["path",{"d":"M10 8h.01"}],["path",{"d":"M12 12h.01"}],["path",{"d":"M14 8h.01"}],["path",{"d":"M16 12h.01"}],["path",{"d":"M18 8h.01"}],["path",{"d":"M6 8h.01"}],["path",{"d":"M7 16h10"}],["path",{"d":"M8 12h.01"}],["rect",{"width":"20","height":"16","x":"2","y":"4","rx":"2"}]],"command":[["path",{"d":"M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"}]],"calendar":[["path",{"d":"M8 2v4"}],["path",{"d":"M16 2v4"}],["rect",{"width":"18","height":"18","x":"3","y":"4","rx":"2"}],["path",{"d":"M3 10h18"}]],"clock":[["path",{"d":"M12 6v6l4 2"}],["circle",{"cx":"12","cy":"12","r":"10"}]],"flag":[["path",{"d":"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"}]],"inspector":[["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2"}],["path",{"d":"M15 3v18"}]],"cast":[["path",{"d":"M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"}],["path",{"d":"M2 12a9 9 0 0 1 8 8"}],["path",{"d":"M2 16a5 5 0 0 1 4 4"}],["line",{"x1":"2","x2":"2.01","y1":"20","y2":"20"}]]};            // lucide data (prototype stand-in for its shard modules)
  const MATERIAL_ROUNDED = {"semantic":{"back":"arrow_back","add":"add","delete":"delete","download":"download","upload":"upload","bell":"notifications","edit":"edit","close":"close","check":"check","warning":"warning","info":"info"},"vendor":{"arrow_back":"m313-440 196 196q12 12 11.5 28T508-188q-12 11-28 11.5T452-188L188-452q-6-6-8.5-13t-2.5-15q0-8 2.5-15t8.5-13l264-264q11-11 27.5-11t28.5 11q12 12 12 28.5T508-715L313-520h447q17 0 28.5 11.5T800-480q0 17-11.5 28.5T760-440H313Z","add":"M440-440H240q-17 0-28.5-11.5T200-480q0-17 11.5-28.5T240-520h200v-200q0-17 11.5-28.5T480-760q17 0 28.5 11.5T520-720v200h200q17 0 28.5 11.5T760-480q0 17-11.5 28.5T720-440H520v200q0 17-11.5 28.5T480-200q-17 0-28.5-11.5T440-240v-200Z","delete":"M280-120q-33 0-56.5-23.5T200-200v-520q-17 0-28.5-11.5T160-760q0-17 11.5-28.5T200-800h160q0-17 11.5-28.5T400-840h160q17 0 28.5 11.5T600-800h160q17 0 28.5 11.5T800-760q0 17-11.5 28.5T760-720v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM428.5-291.5Q440-303 440-320v-280q0-17-11.5-28.5T400-640q-17 0-28.5 11.5T360-600v280q0 17 11.5 28.5T400-280q17 0 28.5-11.5Zm160 0Q600-303 600-320v-280q0-17-11.5-28.5T560-640q-17 0-28.5 11.5T520-600v280q0 17 11.5 28.5T560-280q17 0 28.5-11.5ZM280-720v520-520Z","download":"M465-339.5q-7-2.5-13-8.5L308-492q-12-12-11.5-28t11.5-28q12-12 28.5-12.5T365-549l75 75v-286q0-17 11.5-28.5T480-800q17 0 28.5 11.5T520-760v286l75-75q12-12 28.5-11.5T652-548q11 12 11.5 28T652-492L508-348q-6 6-13 8.5t-15 2.5q-8 0-15-2.5ZM240-160q-33 0-56.5-23.5T160-240v-80q0-17 11.5-28.5T200-360q17 0 28.5 11.5T240-320v80h480v-80q0-17 11.5-28.5T760-360q17 0 28.5 11.5T800-320v80q0 33-23.5 56.5T720-160H240Z","upload":"M240-160q-33 0-56.5-23.5T160-240v-80q0-17 11.5-28.5T200-360q17 0 28.5 11.5T240-320v80h480v-80q0-17 11.5-28.5T760-360q17 0 28.5 11.5T800-320v80q0 33-23.5 56.5T720-160H240Zm200-486-75 75q-12 12-28.5 11.5T308-572q-11-12-11.5-28t11.5-28l144-144q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l144 144q12 12 11.5 28T652-572q-12 12-28.5 12.5T595-571l-75-75v286q0 17-11.5 28.5T480-320q-17 0-28.5-11.5T440-360v-286Z","notifications":"M200-200q-17 0-28.5-11.5T160-240q0-17 11.5-28.5T200-280h40v-280q0-83 50-147.5T420-792v-28q0-25 17.5-42.5T480-880q25 0 42.5 17.5T540-820v28q80 20 130 84.5T720-560v280h40q17 0 28.5 11.5T800-240q0 17-11.5 28.5T760-200H200Zm280-300Zm0 420q-33 0-56.5-23.5T400-160h160q0 33-23.5 56.5T480-80ZM320-280h320v-280q0-66-47-113t-113-47q-66 0-113 47t-47 113v280Z","edit":"M200-200h57l391-391-57-57-391 391v57Zm-40 80q-17 0-28.5-11.5T120-160v-97q0-16 6-30.5t17-25.5l505-504q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L313-143q-11 11-25.5 17t-30.5 6h-97Zm600-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z","close":"M480-424 284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l196 196 196-196q11-11 28-11t28 11q11 11 11 28t-11 28L536-480l196 196q11 11 11 28t-11 28q-11 11-28 11t-28-11L480-424Z","check":"m382-354 339-339q12-12 28-12t28 12q12 12 12 28.5T777-636L410-268q-12 12-28 12t-28-12L182-440q-12-12-11.5-28.5T183-497q12-12 28.5-12t28.5 12l142 143Z","warning":"M109-120q-11 0-20-5.5T75-140q-5-9-5.5-19.5T75-180l370-640q6-10 15.5-15t19.5-5q10 0 19.5 5t15.5 15l370 640q6 10 5.5 20.5T885-140q-5 9-14 14.5t-20 5.5H109Zm69-80h604L480-720 178-200Zm330.5-51.5Q520-263 520-280t-11.5-28.5Q497-320 480-320t-28.5 11.5Q440-297 440-280t11.5 28.5Q463-240 480-240t28.5-11.5Zm0-120Q520-383 520-400v-120q0-17-11.5-28.5T480-560q-17 0-28.5 11.5T440-520v120q0 17 11.5 28.5T480-360q17 0 28.5-11.5ZM480-460Z","info":"M508.5-291.5Q520-303 520-320v-160q0-17-11.5-28.5T480-520q-17 0-28.5 11.5T440-480v160q0 17 11.5 28.5T480-280q17 0 28.5-11.5Zm0-320Q520-623 520-640t-11.5-28.5Q497-680 480-680t-28.5 11.5Q440-657 440-640t11.5 28.5Q463-600 480-600t28.5-11.5ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"}}; // Material Symbols Rounded (Apache-2.0) stand-in: semantic map + paths by vendor name
  const LUCIDE_VENDOR = {"map":{"close":"x","back":"arrow-left","forward":"arrow-right","chevron-down":"chevron-down","chevron-up":"chevron-up","chevron-left":"chevron-left","chevron-right":"chevron-right","more":"ellipsis","more-vertical":"ellipsis-vertical","menu":"menu","search":"search","add":"plus","remove":"minus","check":"check","edit":"pencil","delete":"trash-2","copy":"copy","share":"share","download":"download","upload":"upload","external":"external-link","link":"link","settings":"sliders-horizontal","filter":"list-filter","sort":"arrow-up-down","refresh":"refresh-cw","undo":"undo-2","redo":"redo-2","drag":"grip-vertical","expand":"maximize-2","collapse":"minimize-2","play":"play","pause":"pause","skip-back":"skip-back","skip-forward":"skip-forward","replay":"rotate-ccw","forward-skip":"rotate-cw","volume":"volume-2","mute":"volume-x","record":"circle","stop":"square","headphones":"headphones","mic":"mic","speed":"gauge","timer":"timer","chapters":"list-music","waveform":"audio-lines","book":"book-open","library":"library","bookmark":"bookmark","list":"list","file":"file","folder":"folder","image":"image","text":"type","bold":"bold","italic":"italic","heading":"heading","quote":"quote","code":"code","annotate":"message-square-text","highlight":"highlighter","info":"info","warning":"triangle-alert","error":"circle-alert","success":"circle-check","help":"circle-help","lock":"lock","unlock":"lock-open","show":"eye","hide":"eye-off","star":"star","heart":"heart","bell":"bell","bell-dot":"bell-dot","offline":"wifi-off","cloud":"cloud","cloud-download":"cloud-download","user":"user","users":"users","home":"house","discover":"compass","layers":"layers","study":"graduation-cap","light":"sun","dark":"moon","system":"monitor","keyboard":"keyboard","command":"command","calendar":"calendar","clock":"clock","flag":"flag","inspector":"panel-right","cast":"cast"},"extras":{"audio-waveform":[["path",{"d":"M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"}]],"sparkles":[["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}],["path",{"d":"M20 2v4"}],["path",{"d":"M22 4h-4"}],["circle",{"cx":"4","cy":"20","r":"2"}]],"feather":[["path",{"d":"M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"}],["path",{"d":"M16 8 2 22"}],["path",{"d":"M17.5 15H9"}]]}};      // semantic -> lucide vendor name, + catalogue-only extras
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  // Shared layer vocabulary every set maps into. Missing layers render in the base colour.
  //   base   — --x3-icon-color (default currentColor)
  //   accent — --x3-icon-color-2 / --x3-icon-fill-2 (second colour)
  //   solid  — --x3-icon-fill (the designed solid state; aria-pressed turns it on)
  const LAYER_VOCAB = ['base', 'accent', 'solid'];
  const DEFAULT_SET = 'lucide';
  const DEFAULT_METRICS = {viewBox: '0 0 24 24', paint: 'stroke', strokeScale: 1, scale: 1, shift: 0, layers: LAYER_VOCAB};
  const SETS = new Map();
  const OVERRIDES = {}; // defineIcon(): key -> glyph
  const MISSING = {nodes: [['rect', {x: '4', y: '4', width: '16', height: '16', rx: '3', 'stroke-dasharray': '3 2.5'}], ['path', {d: 'M8.5 15.5l7-7'}]]};
  const livePackages = new Set();
  const wired = new WeakSet(), closeWired = new WeakSet(); // dialog enhancement bookkeeping (not attributes)
  const warned = new Set();
  const warnOnce = (k, msg) => { if (!warned.has(k)) { warned.add(k); console.warn(msg); } };
  /** Normalise any glyph form: nodes array, raw markup string, Material-style path string, or {nodes, layers}. */
  const glyphOf = (v, metrics) => (v && v.nodes ? v : Array.isArray(v) ? {nodes: v} : typeof v === 'string'
    ? (v.trim().startsWith('<') ? {nodes: v} : {nodes: [['path', {d: v}]]}) : null);

  /**
   * registerIconSet(name, {metrics, shards, glyphs, ssr, catalogue, catalogueSsr}) — manifests only; nothing loads.
   *   shards:    SEMANTIC index — {id: {keys: [semantic keys], load}}; glyphs = always-present semantic glyphs
   *   catalogue: VENDOR index — {vendorName: load} (one module per icon), used only by pins "<set>:<vendor-name>"
   */
  function registerIconSet(name, {metrics = {}, shards = {}, glyphs = {}, ssr, catalogue = {}, catalogueSsr} = {}) {
    const set = {name, metrics: {...DEFAULT_METRICS, ...metrics}, manifest: {}, shards: {}, glyphs: {}, ssr, catalogueSsr,
      cat: {manifest: {}, glyphs: {}}};
    for (const [vendor, load] of Object.entries(catalogue)) { set.cat.manifest[vendor] = `cat/${vendor}`; set.shards[`cat/${vendor}`] = {keys: [vendor], load, status: 'idle', catalogue: true}; }
    for (const [k, v] of Object.entries(glyphs)) set.glyphs[k] = glyphOf(v);
    for (const [id, sh] of Object.entries(shards)) addShard(set, id, sh);
    SETS.set(name, set);
    for (const pkg of livePackages) pkg.icons.refresh();
    return set;
  }
  function addShard(set, id, {keys, names, load}) {
    const list = [...(keys || names)];
    set.shards[id] = {keys: list, load, status: 'idle'};
    for (const k of list) if (!(k in set.glyphs)) set.manifest[k] = id;
  }
  /** registerIconShard(id, {names, load}, set = 'lucide') — add a shard to a set (icon packs, tests). */
  function registerIconShard(id, def, setName = DEFAULT_SET) {
    const set = SETS.get(setName);
    if (!set) throw new Error(`no icon set "${setName}"`);
    addShard(set, id, def);
  }
  /** One fetch per shard per WINDOW, shared by every document; concurrent requests dedupe; failures retry. */
  function loadSetShard(set, id) {
    const sh = set.shards[id];
    if (!sh) return Promise.reject(new Error(`no shard "${id}" in set "${set.name}"`));
    if (sh.status === 'loaded' || sh.status === 'loading') return sh.promise;
    sh.status = 'loading';
    sh.promise = Promise.resolve().then(sh.load).then(data => {
      if (sh.catalogue) { set.cat.glyphs[sh.keys[0]] = glyphOf(data); sh.status = 'loaded'; return; } // a per-icon vendor module
      for (const [k, v] of Object.entries(data)) if (!(k in set.glyphs)) set.glyphs[k] = glyphOf(v);
      sh.status = 'loaded';
    }, err => { sh.status = 'error'; sh.error = err; sh.promise = null; throw err; });
    return sh.promise;
  }
  /** "a, b" -> ['a', 'b', 'lucide'] (the default is always last). */
  function chainOf(value) {
    const names = String(value || '').split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    return [...new Set([...names.filter(n => n !== DEFAULT_SET), DEFAULT_SET])];
  }
  /**
   * Resolve a key. Semantic key: override -> chain sets in order -> unknown. PINNED key
   * "<set>:<vendor-name>": that set's vendor catalogue only — bypasses the chain, overrides and
   * theming, but still lazy-loads. Synchronous.
   */
  function resolveIcon(key, chain = [DEFAULT_SET]) {
    const pin = /^([\w-]+):(.+)$/.exec(key || '');
    if (pin) {
      const set = SETS.get(pin[1]);
      if (!set) return {kind: 'unknown', reason: 'unknown-set', pinned: true};
      const vendor = pin[2];
      if (vendor in set.cat.glyphs) return {kind: 'ready', set, glyph: set.cat.glyphs[vendor], metrics: set.metrics, pinned: true};
      const id = set.cat.manifest[vendor];
      if (id) return {kind: set.shards[id].status === 'error' ? 'error' : 'pending', set, shard: id, metrics: set.metrics, pinned: true};
      return {kind: 'unknown', pinned: true};
    }
    if (key in OVERRIDES) return {kind: 'ready', set: null, glyph: OVERRIDES[key].glyph, metrics: OVERRIDES[key].metrics};
    for (const name of chain) {
      const set = SETS.get(name);
      if (!set) { warnOnce('set:' + name, `x3ui-icon: unknown icon set "${name}" in --x3-icons (skipped).`); continue; }
      if (key in set.glyphs) return {kind: 'ready', set, glyph: set.glyphs[key], metrics: set.metrics};
      const id = set.manifest[key];
      if (id) return {kind: set.shards[id].status === 'error' ? 'error' : 'pending', set, shard: id, metrics: set.metrics};
    }
    return {kind: 'unknown'};
  }
  /** 'ready' | 'pending' | 'error' | 'unknown' for a key through a chain (default: lucide only). Synchronous. */
  const iconStatus = (key, chain) => resolveIcon(key, chainOf(chain ? [].concat(chain).join(',') : '')).kind;
  /** preload(keys | shardId, {chain}) -> Promise<{loaded, failed}> (never rejects). */
  function preloadIcons(what, {chain} = {}) {
    const sets = chainOf(chain ? [].concat(chain).join(',') : '').map(n => SETS.get(n)).filter(Boolean);
    let jobs = [];
    const byShard = typeof what === 'string' ? sets.filter(s => s.shards[what]).map(s => [s, what]) : [];
    if (byShard.length) jobs = byShard;
    else for (const key of [].concat(what)) { const r = resolveIcon(key, sets.map(s => s.name)); if (r.shard) jobs.push([r.set, r.shard]); }
    jobs = [...new Map(jobs.map(j => [j[0].name + '/' + j[1], j])).values()];
    return Promise.allSettled(jobs.map(([s, id]) => loadSetShard(s, id))).then(rs => ({
      loaded: jobs.filter((_, i) => rs[i].status === 'fulfilled').map(([s, id]) => s.name === DEFAULT_SET ? id : `${s.name}/${id}`),
      failed: jobs.filter((_, i) => rs[i].status === 'rejected').map(([s, id]) => s.name === DEFAULT_SET ? id : `${s.name}/${id}`)}));
  }
  function iconInner(glyph) {
    if (!glyph) return '';
    if (typeof glyph.nodes === 'string') return glyph.nodes;
    return glyph.nodes.map(([tag, a], i) => {
      const cls = (glyph.layers?.[i] || '').split(/\s+/).filter(x => x && x !== 'base').join(' ');
      const attrs = Object.entries(a).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
      return `<${tag}${attrs}${cls ? ` class="${cls}"` : ''}/>`;
    }).join('');
  }
  const svgAttrs = m => `viewBox="${m.viewBox}" data-paint="${m.paint}"${m.scale !== 1 || m.shift ? ` style="transform:translateY(${m.shift}em) scale(${m.scale})"` : ''}`;
  /** SSR: the chain is explicit; servers import every shard of the sets they name (set.ssr). */
  function iconSvg(key, {label, size, sets = []} = {}) {
    const chain = chainOf([].concat(sets).join(','));
    let g = null, m = DEFAULT_METRICS;
    const pin = /^([\w-]+):(.+)$/.exec(key);
    if (pin) { const set = SETS.get(pin[1]); const v = set && (set.cat.glyphs[pin[2]] || set.catalogueSsr?.(pin[2])); if (v) { g = glyphOf(v); m = set.metrics; } }
    else if (key in OVERRIDES) ({glyph: g, metrics: m} = OVERRIDES[key]);
    if (!g && !pin) for (const name of chain) {
      const set = SETS.get(name); if (!set) continue;
      const v = set.glyphs[key] || (set.ssr && set.ssr(key));
      if (v) { g = glyphOf(v); m = set.metrics; break; }
    }
    if (!g) { warnOnce('unknown:' + key, `x3ui-icon: unknown key "${key}".`); g = MISSING; m = DEFAULT_METRICS; }
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    const style = size ? ` style="--x3-icon-size:${esc(size)}"` : '';
    return `<svg class="x3-icon" ${svgAttrs(m).replace(/ style="[^"]*"/, '')} ${a11y}${style}>${iconInner(g)}</svg>`;
  }
  /** defineIcon(name, nodes | markup | pathD, layers?, metrics?) — synchronous, above every set. */
  function defineIcon(name, def, layers, metrics) {
    const g = glyphOf(def); if (layers) g.layers = layers;
    OVERRIDES[name] = {glyph: g, metrics: {...DEFAULT_METRICS, ...metrics}};
    for (const pkg of livePackages) { pkg.icons._forget('@override', name); pkg.icons.refresh(); }
  }

  // ---- The built-in default set: Lucide (ISC). Core glyphs present; groups sharded.
  const CORE_ICONS = ['close', 'back', 'more', 'more-vertical', 'chevron-down', 'chevron-up', 'chevron-left', 'chevron-right',
    'check', 'add', 'search', 'menu', 'help', 'error', 'warning', 'info'];
  const ICON_GROUPS = {
    nav: ['forward', 'home', 'discover', 'library', 'inspector', 'expand', 'collapse', 'external', 'link', 'layers'],
    actions: ['remove', 'edit', 'delete', 'copy', 'share', 'download', 'upload', 'settings', 'filter', 'sort', 'refresh', 'undo', 'redo', 'drag', 'flag', 'cloud', 'cloud-download'],
    media: ['play', 'pause', 'skip-back', 'skip-forward', 'replay', 'forward-skip', 'volume', 'mute', 'record', 'stop', 'headphones', 'mic', 'speed', 'timer', 'chapters', 'waveform', 'cast'],
    content: ['book', 'bookmark', 'list', 'file', 'folder', 'image', 'text', 'bold', 'italic', 'heading', 'quote', 'code', 'annotate', 'highlight'],
    status: ['success', 'lock', 'unlock', 'show', 'hide', 'star', 'heart', 'bell', 'bell-dot', 'offline'],
    system: ['user', 'users', 'study', 'light', 'dark', 'system', 'keyboard', 'command', 'calendar', 'clock'],
  };
  // Lucide layer annotations, mapped into the shared vocabulary.
  const LUCIDE_LAYERS = {
    'bell-dot': {2: 'accent solid'}, 'cloud-download': {0: 'accent', 1: 'accent'}, success: {0: 'accent solid'}, offline: {6: 'accent'},
    heart: {0: 'solid'}, bell: {1: 'solid'}, dark: {0: 'solid'}, flag: {0: 'solid'}, star: {0: 'solid'}, bookmark: {0: 'solid'},
    record: {0: 'accent solid'}, stop: {0: 'solid'}, 'skip-back': {0: 'solid'}, 'skip-forward': {1: 'solid'}, play: {0: 'solid'}, pause: {0: 'solid', 1: 'solid'},
  };
  const lucideGlyph = n => (ICON_ALL[n] ? {nodes: ICON_ALL[n], layers: LUCIDE_LAYERS[n]} : null);
  const protoLoader = {delay: 40, calls: 0}; // prototype stand-in for `() => import('./icons/lucide/<group>.js')`
  const fakeImport = (names, get = lucideGlyph) => () => new Promise(res => { protoLoader.calls++; setTimeout(() => res(Object.fromEntries(names.map(n => [n, get(n)]))), protoLoader.delay); });
  {
    const shards = Object.fromEntries(Object.entries(ICON_GROUPS).map(([g, names]) => { const ok = names.filter(n => ICON_ALL[n]); return [g, {keys: ok, load: fakeImport(ok)}]; }));
    const grouped = new Set([...CORE_ICONS, ...Object.values(ICON_GROUPS).flat()]);
    const misc = Object.keys(ICON_ALL).filter(n => !grouped.has(n));
    if (misc.length) shards.misc = {keys: misc, load: fakeImport(misc)};
    // Vendor catalogue: every lucide name -> its own module (prototype: the 94 mapped + a few extras).
    const vendorData = {...Object.fromEntries(Object.entries(LUCIDE_VENDOR.map).map(([sem, v]) => [v, lucideGlyph(sem)])), ...LUCIDE_VENDOR.extras};
    const perIcon = v => () => new Promise(res => { protoLoader.calls++; setTimeout(() => res(vendorData[v]), protoLoader.delay); });
    registerIconSet(DEFAULT_SET, {metrics: {viewBox: '0 0 24 24', paint: 'stroke'}, glyphs: Object.fromEntries(CORE_ICONS.filter(n => ICON_ALL[n]).map(n => [n, lucideGlyph(n)])), shards, ssr: lucideGlyph,
      catalogue: Object.fromEntries(Object.keys(vendorData).map(v => [v, perIcon(v)])), catalogueSsr: v => vendorData[v]});
  }
  /**
   * Optional set, shipped as its own entry (`@3sln/ui/icons/material`): Material Symbols Rounded,
   * Apache-2.0 (see LICENSES/). Fill paint on a 960 grid; scaled slightly down so its heavier
   * filled shapes sit at the same visual weight and cap height as Lucide's strokes.
   */
  function registerMaterialRounded(name = 'material') {
    const {semantic, vendor} = MATERIAL_ROUNDED, keys = Object.keys(semantic);
    const perIcon = v => () => new Promise(res => { protoLoader.calls++; setTimeout(() => res(vendor[v]), protoLoader.delay); });
    return registerIconSet(name, {
      metrics: {viewBox: '0 -960 960 960', paint: 'fill', scale: 0.92, shift: 0, layers: ['base']},
      // Semantic index: semantic key -> this set's own glyph (e.g. bell -> notifications).
      shards: {semantic: {keys, load: fakeImport(keys, k => vendor[semantic[k]])}},
      ssr: k => vendor[semantic[k]],
      // Vendor index, for pins like "material:notifications": one module per icon.
      catalogue: Object.fromEntries(Object.keys(vendor).map(v => [v, perIcon(v)])), catalogueSsr: v => vendor[v],
    });
  }

  /* ===================================================================== *
   * 6a. Context: named, labelled UI flags for when-clauses                  *
   * ===================================================================== */
  // Three sources, no global observers: focus (one capture focusin/focusout pair,
  // composedPath, so shadow roots work), visibility (one IntersectionObserver per
  // tracked element) and manual set(). Command surfaces (palette, search, nook menu:
  // layers pushed with {surface:true}) never count as a focus change, so a command
  // picked from the palette sees the context the app had when the palette opened.
  function createContext(win, pkg) {
    const doc = win.document;
    const t = new win.EventTarget();
    const defs = new Map(), manual = new Map(), tracked = new Map();
    let focused = new Set(), pend = false;
    const changed = () => { if (pend) return; pend = true; win.queueMicrotask(() => { pend = false; t.dispatchEvent(new win.Event('change')); }); };
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const deepPath = () => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; const p = []; for (let n = a; n; n = n.parentNode || n.host) p.push(n); return p; };
    function refocus(path) {
      if (path.some(n => pkg.layers.isSurface(n))) return;
      const next = new Set();
      for (const [name, set] of tracked) for (const r of set) if (r.focus && path.includes(r.el)) { next.add(name); r.at = ++seq; }
      if (next.size !== focused.size || [...next].some(n => !focused.has(n))) { focused = next; changed(); }
    }
    let seq = 0;
    doc.addEventListener('focusin', e => refocus(e.composedPath()), true);
    doc.addEventListener('focusout', e => { if (!e.relatedTarget) win.setTimeout(() => refocus(deepPath())); }, true);
    const kindOf = id => defs.get(id)?.kind ?? (id.endsWith('.focused') ? 'focus' : id.endsWith('.visible') ? 'visible' : 'manual');
    const base = id => id.replace(/\.(focused|visible)$/, '');
    function has(id) {
      const k = kindOf(id), n = base(id);
      if (k === 'focus' && tracked.has(n)) return focused.has(n);
      if (k === 'visible' && tracked.has(n)) return [...tracked.get(n)].some(r => r.visibleNow);
      return !!manual.get(id);
    }
    const terms = when => (typeof when === 'string' ? when.trim().split(/\s+/) : Array.isArray(when) ? when : []).filter(Boolean);
    const WEIGHT = {focus: 4, manual: 2, visible: 1};
    return Object.assign(t, {
      define(id, {label, not, kind} = {}) { defs.set(id, {label, not, kind}); changed(); return t; },
      set(id, v = true) { if (!!manual.get(id) === !!v) return; manual.set(id, !!v); changed(); },
      has,
      /** when: undefined | 'a !b' | ['a', '!b'] (all-of, ! negates) | (ctx) => bool (escape hatch) */
      matches(when, ctx) { if (!when) return true; if (typeof when === 'function') return !!when(ctx); return terms(when).every(x => (x[0] === '!' ? !has(x.slice(1)) : has(x))); },
      /** Most-specific wins: each term weighs by what it tests: focus 4 > manual 2 > visible 1 (a negation
       *  weighs like its term: `!card.revealed` is as specific as `card.revealed`); a function counts 1. */
      specificity(when) { if (!when) return 0; if (typeof when === 'function') return 1; return terms(when).reduce((s, x) => s + WEIGHT[kindOf(x[0] === '!' ? x.slice(1) : x)], 0); },
      terms,
      label(term) { const neg = term[0] === '!'; const id = neg ? term.slice(1) : term; const d = defs.get(id); const l = d?.label ?? id; return neg ? (d?.not ?? `Not: ${l.charAt(0).toLowerCase() + l.slice(1)}`) : l; },
      /** track(el, 'table', {focus, visible}) → disposer. Defines '<name>.focused' / '<name>.visible'. */
      track(el, name, {focus = true, visible = false, threshold = 0.25, labels = {}} = {}) {
        const r = {el, focus, visible, visibleNow: false, at: 0};
        (tracked.get(name) ?? tracked.set(name, new Set()).get(name)).add(r);
        if (focus && !defs.has(`${name}.focused`)) defs.set(`${name}.focused`, {label: labels.focused ?? `${cap(name)} is focused`, kind: 'focus'});
        if (visible && !defs.has(`${name}.visible`)) defs.set(`${name}.visible`, {label: labels.visible ?? `${cap(name)} visible`, kind: 'visible'});
        let io = null;
        if (visible) {
          io = new win.IntersectionObserver(es => { const e = es.at(-1); const v = e.isIntersecting && e.intersectionRatio >= Math.min(threshold, 0.999); if (v !== r.visibleNow) { r.visibleNow = v; changed(); } }, {threshold: [0, threshold]});
          io.observe(el);
        }
        if (focus) refocus(deepPath());
        changed();
        return () => { tracked.get(name)?.delete(r); if (!tracked.get(name)?.size) tracked.delete(name); io?.disconnect(); focused.delete(name); changed(); };
      },
      /** The tracked element that holds focus for a name (for payloads), else null. */
      target(name) { const s = [...(tracked.get(name) ?? [])].filter(r => r.focus && focused.has(name)).sort((a, b) => b.at - a.at); return s[0]?.el ?? null; },
      active() { const out = []; for (const [n, s] of tracked) { if (focused.has(n)) out.push(`${n}.focused`); if ([...s].some(r => r.visibleNow)) out.push(`${n}.visible`); } for (const [id, v] of manual) if (v) out.push(id); return out.map(id => ({id, label: t.label(id)})); },
    });
  }

  /* ===================================================================== *
   * 6. Keyboard registry (the nook seam)                                    *
   * ===================================================================== */
  function createKeys(win, pkg) {
    const nav = win.navigator;
    const isMac = /Mac|iPhone|iPad/.test(nav.platform || nav.userAgent);
    const t = new win.EventTarget();
    const binds = new Map(), overrides = new Map();
    let order = 0, pending = null, depth = 0, seqTimer = 0, layoutMap = null;
    const cfg = {sequenceTimeout: 1500};
    nav.keyboard?.getLayoutMap?.().then(m => { layoutMap = m; }).catch(() => {});
    const GLYPH = isMac ? {Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘'} : {Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Meta: 'Win'};
    const ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta']; // Apple: ⌃⌥⇧⌘
    const KEYNAME = {ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Space', Escape: 'Esc', Enter: '↵'};
    const ALIAS = {Control: 'Ctrl', Option: 'Alt', Cmd: 'Meta', Command: 'Meta', Space: ' ', Esc: 'Escape', Spacebar: ' ', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Minus: '-', Equal: '='};
    const US = {Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<'};
    const RESERVED = ['Mod+W', 'Mod+T', 'Mod+N', 'Mod+Q', 'Mod+L', 'Mod+R', 'Mod+Shift+T', 'Mod+Shift+N', 'Mod+Tab', 'Alt+F4', 'F5', 'Tab', 'Shift+Tab', 'Escape'];
    const NAVKEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
    const ACTIVATES = 'button,a[href],summary,select,[role=button],[role=link],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=tab],[role=checkbox],[role=switch],[role=option]';
    const ARROWS = 'input[type=range],[role=slider],[role=radio],[role=tab],[role=option],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],select,[role=listbox],[role=grid],[role=tree]';
    const editable = el => el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type)));
    const isSym = k => k.length === 1 && !/[a-z0-9 ]/i.test(k);

    /**
     * THE key-identity rule. Matcher, recorder (identify) and display (format) all use it,
     * so what you record is what fires, on every layout:
     *  1. digits by position (code): AZERTY's unshifted &é" row and ⌥1 are 1, 2, 3;
     *  2. printable ASCII e.key = what the key types (AZERTY Ctrl+A is A, QWERTZ Z is Z),
     *     with or without Alt (Windows/Linux Alt never mangles e.key);
     *  3. named keys by name (Space, Enter, F5, MediaPlayPause…);
     *  4. non-ASCII or dead e.key (Mac ⌥ chars like ≤ å, Cyrillic): the layout's base
     *     character for that position (getLayoutMap), else the US character for the code.
     * Symbols ignore Shift (? on every layout); letters, digits and named keys keep it.
     */
    function keyOf(e) {
      const k = e.key ?? '', c = e.code ?? '';
      if (/^(Digit|Numpad)\d$/.test(c)) return c.slice(-1);
      if (k.length === 1 && /^[\x21-\x7e]$/.test(k)) return k.toLowerCase();
      if (k === ' ' || c === 'Space') return ' ';
      if (k.length > 1 && !/^(Dead|Unidentified|Process)$/.test(k)) return k;
      const b = layoutMap?.get?.(c);
      if (b && /^[\x21-\x7e]$/.test(b)) return b.toLowerCase();
      if (c.startsWith('Key')) return c.slice(3).toLowerCase();
      return US[c] ?? k;
    }
    function eventMods(e) {
      const altGr = e.getModifierState?.('AltGraph');
      return {Ctrl: e.ctrlKey && !altGr, Alt: e.altKey && !altGr, Shift: e.shiftKey, Meta: e.metaKey};
    }
    /** "Mod+Shift+K" -> {mods:Set<Ctrl|Alt|Shift|Meta>, key}. Mod resolves per platform. */
    function chord(str) {
      const parts = str.split('+').filter((p, i, a) => p !== '' || i === a.length - 1);
      let key = parts.pop();
      if (key === '') key = '+';
      key = ALIAS[key] ?? key;
      const mods = new Set(parts.map(p => (p === 'Mod' ? (isMac ? 'Meta' : 'Ctrl') : ALIAS[p] ?? p)));
      return {mods, key};
    }
    const parse = combo => combo.trim().split(/\s+/).map(chord);
    const canon = (mods, key) => { const k = key.length === 1 ? key.toLowerCase() : key; return [...ORDER.filter(m => mods.has(m) && !(m === 'Shift' && isSym(k))), k].join('+'); };
    const norm = ch => canon(ch.mods, ch.key);
    const normCombo = combo => parse(combo).map(norm).join(' ');
    const eventCanon = e => { const m = eventMods(e); return canon(new Set(ORDER.filter(x => m[x])), keyOf(e)); };
    const matches = (ch, e) => norm(ch) === eventCanon(e);
    /** identify(keydownEvent) → 'Mod+Shift+K' (the recorder's output; same rule as matching). */
    function identify(e) {
      const m = eventMods(e), key = keyOf(e), mods = [];
      if (isMac ? m.Meta : m.Ctrl) mods.push('Mod');
      if (isMac && m.Ctrl) mods.push('Ctrl');
      if (!isMac && m.Meta) mods.push('Meta');
      if (m.Alt) mods.push('Alt');
      if (m.Shift && !isSym(key)) mods.push('Shift');
      return [...mods, key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key].join('+');
    }
    const combosOf = b => overrides.get(b.id) ?? [].concat(b.keys);
    /** format(combo, {t}) — t translates WORD forms only (Ctrl, Shift, Win, Space, Esc, then): Apple glyphs never change.
     *  The i18n chain lives in core, so composites pass t = w => ui.i18n.t(w, 'x3ui.keymap'). */
    function format(combo, {t: tw = w => w} = {}) {
      return parse(combo).map(ch => {
        const mods = ORDER.filter(x => ch.mods.has(x)).map(x => (isMac ? GLYPH[x] : tw(GLYPH[x])));
        let k = KEYNAME[ch.key] ?? ch.key;
        if (k === 'Space' || k === 'Esc') k = tw(k);
        if (k.length === 1) k = k.toUpperCase();
        return isMac ? mods.join('') + k : [...mods, k].join('+');
      }).join(` ${tw('then')} `);
    }
    const formatAria = aria => aria.split(' ').map(c => format(c.replace(/\bControl\b/g, 'Ctrl'))).join(' / ');
    function syncAria(b) {
      if (!b.target) return;
      const v = combosOf(b).filter(c => !/\s/.test(c.trim()))
        .map(c => [...chord(c).mods].sort((a, z) => ORDER.indexOf(a) - ORDER.indexOf(z)).map(m => (m === 'Ctrl' ? 'Control' : m)).concat(chord(c).key === ' ' ? 'Space' : chord(c).key).join('+'));
      b.target.setAttribute('aria-keyshortcuts', v.join(' '));
    }
    /** validate(id, keys, {when}) -> problems; duplicates/prefixes only count when the two whens can be live together. */
    function validate(id, keys, {when} = {}) {
      const problems = [];
      const reserved = new Set(RESERVED.map(normCombo));
      const self = binds.get(id);
      const w = when ?? self?.when;
      const disjoint = (a, b) => { const A = pkg.context.terms(a), B = pkg.context.terms(b); return A.some(x => B.includes(x[0] === '!' ? x.slice(1) : '!' + x)); };
      for (const combo of [].concat(keys)) {
        let n;
        try { n = normCombo(combo); } catch { problems.push({combo, reason: 'invalid', with: []}); continue; }
        if (!n) { problems.push({combo, reason: 'invalid', with: []}); continue; }
        if (reserved.has(n)) problems.push({combo, reason: 'reserved', with: []});
        const dup = [], pre = [], shadow = [];
        for (const b of binds.values()) {
          if (b.id === id) continue;
          for (const other of combosOf(b)) {
            const o = normCombo(other);
            const sameWhen = JSON.stringify(pkg.context.terms(b.when).sort()) === JSON.stringify(pkg.context.terms(w).sort()) && typeof b.when !== 'function' && typeof w !== 'function';
            if (o === n) (sameWhen ? dup : shadow).push(b.id);
            else if ((o.startsWith(n + ' ') || n.startsWith(o + ' ')) && !disjoint(b.when, w)) pre.push(b.id);
          }
        }
        if (dup.length) problems.push({combo, reason: 'duplicate', with: dup});
        if (shadow.length) problems.push({combo, reason: 'context', with: shadow}); // same key, different context: allowed (most specific wins)
        if (pre.length) problems.push({combo, reason: 'prefix', with: pre});
      }
      return {ok: !problems.some(p => p.reason !== 'duplicate' && p.reason !== 'context'), problems};
    }
    const live = b => pkg.context.matches(b.when) && !(b.enabled && !b.enabled());
    const rank = (a, b) => (pkg.context.specificity(b.b.when) - pkg.context.specificity(a.b.when)) || (b.b.priority - a.b.priority) || (b.b.order - a.b.order);
    const best = list => list.sort(rank)[0];
    function eligible(e, origin) {
      const inField = editable(origin);
      const blocking = pkg.layers.blocking;
      const activates = origin?.closest?.(ACTIVATES) && (e.key === ' ' || e.key === 'Enter');
      const arrows = origin?.closest?.(ARROWS) && /^Arrow|^Home$|^End$/.test(e.key);
      return [...binds.values()].filter(b => live(b) && !(inField && !b.allowInEditable) && !(blocking && !b.inLayer)
        && !(e.repeat && !b.repeat) && !((activates || arrows) && !b.overrideControls));
    }
    function run(c, e) {
      e.preventDefault(); reset();
      c.b.run(e);
      t.dispatchEvent(new win.CustomEvent('run', {detail: {id: c.b.id}}));
    }
    function onKey(e) {
      const modified = e.ctrlKey || e.metaKey || e.altKey;
      if (e.defaultPrevented || e.isComposing || e.key === 'Process' || (e.key === 'Dead' && !modified)) return;
      if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'].includes(e.key)) return;
      const origin = e.composedPath()[0];
      if (pending) {
        // A sequence never continues inside a field: the key types, the sequence ends.
        if (editable(origin)) { reset({cancelled: true}); return; }
        const next = pending.filter(c => matches(c.chords[depth], e));
        if (next.length) {
          const done = next.filter(c => c.chords.length === depth + 1);
          if (done.length) return run(best(done), e);
          e.preventDefault(); pending = next; depth++; arm(next);
          return;
        }
        // Dead end (ruling): plain key -> swallowed; modified chord -> processed fresh;
        // navigation -> cancelled, native action kept; Escape -> cancelled, swallowed.
        const prefix = pending[0].chords.slice(0, depth).map(norm).join(' ');
        reset({deadEnd: true, prefix});
        if (e.key === 'Escape') { e.preventDefault(); return; }
        if (NAVKEYS.has(e.key)) return;
        if (!modified) { e.preventDefault(); return; }
      }
      const pool = eligible(e, origin).flatMap(b => combosOf(b).map(combo => ({b, combo, chords: parse(combo)})));
      const first = pool.filter(c => matches(c.chords[0], e));
      if (!first.length) return;
      const singles = first.filter(c => c.chords.length === 1);
      if (singles.length) return run(best(singles), e);
      e.preventDefault(); pending = first; depth = 1; arm(first);
    }
    function arm(list) {
      win.clearTimeout(seqTimer);
      if (Number.isFinite(cfg.sequenceTimeout)) seqTimer = win.setTimeout(() => reset({timeout: true}), cfg.sequenceTimeout);
      t.dispatchEvent(new win.CustomEvent('pending', {detail: {depth, prefix: list[0].chords.slice(0, depth).map(norm).join(' '),
        candidates: list.map(c => ({id: c.b.id, label: c.b.label, keys: format(c.combo), next: c.combo.trim().split(/\s+/).slice(depth).join(' ')}))}}));
    }
    function reset(info) {
      if (!pending) return;
      pending = null; depth = 0; win.clearTimeout(seqTimer);
      t.dispatchEvent(new win.CustomEvent('pending', {detail: info?.deadEnd ? {deadEnd: true, prefix: info.prefix} : null}));
    }
    win.document.addEventListener('keydown', onKey);
    // A pending sequence ends on any pointer press or focus move (so it can't complete in a field later).
    win.document.addEventListener('pointerdown', () => reset({cancelled: true}), true);
    win.document.addEventListener('focusin', () => reset({cancelled: true}), true);
    win.addEventListener('blur', () => reset({cancelled: true}));
    const entry = b => ({id: b.id, label: b.label, group: b.group, priority: b.priority, keys: combosOf(b), display: combosOf(b).map(format),
      when: b.when, whenLabels: typeof b.when === 'function' ? ['(custom condition)'] : pkg.context.terms(b.when).map(pkg.context.label), live: live(b)});
    return Object.defineProperties(t, {
      isMac: {value: isMac},
      bind: {value(def) {
        const b = {repeat: false, group: 'General', priority: 0, ...def, order: ++order};
        const v = validate(b.id, combosOf(b), {when: b.when});
        if (v.problems.some(p => !['duplicate', 'context'].includes(p.reason))) console.warn(`ui.keys.bind("${b.id}"):`, v.problems.map(p => `${p.combo} ${p.reason}${p.with.length ? ' with ' + p.with.join(',') : ''}`).join('; '));
        binds.set(b.id, b); syncAria(b);
        t.dispatchEvent(new win.Event('change'));
        return () => { if (binds.get(b.id) === b) { binds.delete(b.id); b.target?.removeAttribute('aria-keyshortcuts'); t.dispatchEvent(new win.Event('change')); } };
      }},
      remap: {value(id, keys) { keys ? overrides.set(id, [].concat(keys)) : overrides.delete(id); const b = binds.get(id); if (b) syncAria(b); t.dispatchEvent(new win.Event('change')); }},
      validate: {value: validate},
      configure: {value(o = {}) { Object.assign(cfg, o); return {...cfg}; }},
      /** cancel() ends a pending sequence without synthesising any key event. */
      cancel: {value: () => reset({cancelled: true})},
      pending: {get: () => !!pending},
      list: {value: () => [...binds.values()].map(entry)},
      /** keysOf(id) → effective combos (remaps applied), without evaluating any `when`. */
      keysOf: {value: id => { const b = binds.get(id); return b ? combosOf(b) : []; }},
      /** candidates({mods:['Alt'] | prefix:'g', inField}) → live bindings that could follow the partial input. */
      candidates: {value({mods, prefix, inField = false} = {}) {
        const want = mods ? new Set([...mods].map(m => (m === 'Mod' ? (isMac ? 'Meta' : 'Ctrl') : ALIAS[m] ?? m))) : null;
        const out = [];
        for (const b of binds.values()) {
          if (!live(b) || (inField && !b.allowInEditable) || (pkg.layers.blocking && !b.inLayer)) continue;
          combosOf(b).forEach(combo => {
            const ch = parse(combo);
            if (prefix != null) { if (ch.length > 1 && norm(ch[0]) === normCombo(prefix)) out.push({id: b.id, label: b.label, keys: format(combo), next: combo.trim().split(/\s+/).slice(1).join(' ')}); }
            else if (want && ch.length === 1 && ch[0].mods.size === want.size && [...want].every(m => ch[0].mods.has(m))) out.push({id: b.id, label: b.label, keys: format(combo), key: ch[0].key});
          });
        }
        // one entry per key: the binding that would win now
        const byKey = new Map();
        for (const c of out) { const k = c.key ?? c.next; const prev = byKey.get(k); if (!prev || rank({b: binds.get(c.id)}, {b: binds.get(prev.id)}) < 0) byKey.set(k, c); }
        return [...byKey.values()];
      }},
      identify: {value: identify},
      keyOf: {value: keyOf},
      format: {value: format},
      formatAria: {value: formatAria},
      reserved: {get: () => [...RESERVED]},
    });
  }

  /* ===================================================================== *
   * 7. Layers + placement                                                   *
   * ===================================================================== */
  // Layers = what x3 opened (with modal/passive flags) PLUS native overlays it did
  // not open (dialog[open], :popover-open in the document). Computed on read, so it
  // can never go stale; 'change' fires on x3 pushes and on native toggle/close.
  function createLayers(win, doc) {
    const stack = [];
    const t = new win.EventTarget();
    const emit = () => t.dispatchEvent(new win.Event('change'));
    doc.addEventListener('toggle', e => { if (e.target?.matches?.('[popover]:not(x3ui-tooltip,x3ui-toasts), dialog')) emit(); }, true);
    doc.addEventListener('close', emit, true);
    // A plain dialog.showModal() (not via ui.dialog) fires no toggle in older engines, but it always moves
    // focus into the dialog: re-check the set of open modals on focusin and emit only if it changed.
    let modalSig = '';
    const sig = () => [...doc.querySelectorAll('dialog[open]')].map(d => (d.matches(':modal') ? 'm' : 'd')).join('');
    doc.addEventListener('focusin', () => { const s = sig(); if (s !== modalSig) { modalSig = s; emit(); } }, true);
    const nonLayer = 'x3ui-tooltip,x3ui-toasts,[data-x3-layer=none]';
    const native = () => [...doc.querySelectorAll('dialog[open],:popover-open')]
      .filter(el => !el.matches(nonLayer) && !stack.some(s => s.el === el || s.container === el))
      .map(el => ({el, container: el, modal: el.matches(':modal'), passive: el.matches('[popover=manual],[popover=hint]'), native: true}));
    const all = () => [...stack.filter(s => s.container.isConnected && (s.container.matches(':popover-open') || s.container.open)), ...native()];
    const inside = (entry, node) => { for (let n = node; n; n = n.parentNode || n.host) if (n === entry.container || n === entry.el) return true; return false; };
    return Object.defineProperties(t, {
      /** surface:true = a command surface (palette, search, nook menu): ui.context ignores focus inside it,
       *  and ui.commands keeps commands available under it (only their keys pause). */
      push: {value(el, {modal = false, passive = false, container = el, surface = false} = {}) {
        if (!stack.some(s => s.el === el)) stack.push({el, container, modal, passive, surface});
        emit();
      }},
      remove: {value(el) { const i = stack.findIndex(s => s.el === el); if (i >= 0) stack.splice(i, 1); emit(); }},
      all: {get: all},
      depth: {get: () => all().length},
      top: {get: () => all().at(-1)?.el ?? null},
      modal: {get: () => all().some(s => s.modal)},
      topModal: {get: () => [...all()].reverse().find(s => s.modal) ?? null},
      /** Any open, non-passive layer (menus, popovers, dialogs): app keys pause. */
      blocking: {get: () => all().some(s => s.modal || !s.passive)},
      contains: {value: node => all().some(s => inside(s, node))},
      isSurface: {value: node => stack.some(s => s.surface && (s.el === node || s.container === node))},
    });
  }
  function visibleRect(win) {
    const vv = win.visualViewport;
    return vv ? {x: vv.offsetLeft, y: vv.offsetTop, w: vv.width, h: vv.height} : {x: 0, y: 0, w: win.innerWidth, h: win.innerHeight};
  }
  /** Is the anchor still visible inside every clipping ancestor and the viewport? */
  function anchorVisible(win, el) {
    if (!el?.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    const vp = visibleRect(win);
    const boxes = [{left: vp.x, top: vp.y, right: vp.x + vp.w, bottom: vp.y + vp.h}];
    for (let n = el.parentElement || el.getRootNode().host; n && n !== win.document.documentElement; n = n.parentElement || n.getRootNode().host) {
      const s = win.getComputedStyle(n);
      if (/(auto|scroll|hidden|clip)/.test(s.overflow + s.overflowX + s.overflowY)) boxes.push(n.getBoundingClientRect());
    }
    return boxes.every(b => r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right);
  }
  /**
   * place(floating, anchor, opts): position a top-layer element next to an element or
   * point inside the *visible* viewport. Flips, shifts, and caps size via custom
   * properties (--x3-place-max-*) so the component's own CSS max still applies.
   * Logical alignment: start/end follow the anchor's direction (RTL).
   */
  function place(win, el, anchor, {placement = 'bottom-start', offset = 6, margin = 8} = {}) {
    if (!anchor || !el?.isConnected) return null;
    const isEl = typeof anchor.getBoundingClientRect === 'function';
    if (isEl && !anchor.isConnected) return null;
    if (!isEl && !(Number.isFinite(anchor.x) && Number.isFinite(anchor.y))) return null;
    const r = isEl ? anchor.getBoundingClientRect()
      : {left: anchor.x, top: anchor.y, right: anchor.x + (anchor.width || 0), bottom: anchor.y + (anchor.height || 0), width: anchor.width || 0, height: anchor.height || 0};
    const vp = visibleRect(win);
    let [side, align = 'center'] = placement.split('-');
    const rtl = win.getComputedStyle(isEl ? anchor : el).direction === 'rtl';
    if (rtl && (align === 'start' || align === 'end')) align = align === 'start' ? 'end' : 'start';
    const vertical = side === 'top' || side === 'bottom';
    el.style.setProperty('--x3-place-max-inline', `${Math.max(0, vp.w - margin * 2)}px`);
    el.style.removeProperty('--x3-place-max-block');
    const w0 = el.offsetWidth, h0 = el.offsetHeight;
    const room = {
      top: r.top - vp.y - offset - margin, bottom: vp.y + vp.h - r.bottom - offset - margin,
      left: r.left - vp.x - offset - margin, right: vp.x + vp.w - r.right - offset - margin,
    };
    const opp = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};
    if (room[side] < (vertical ? h0 : w0) && room[opp[side]] > room[side]) side = opp[side];
    let x, y;
    if (vertical) {
      const maxH = Math.max(80, room[side]);
      if (h0 > maxH) el.style.setProperty('--x3-place-max-block', `${maxH}px`);
      const h = Math.min(h0, maxH);
      y = side === 'bottom' ? r.bottom + offset : r.top - offset - h;
      x = align === 'start' ? r.left : align === 'end' ? r.right - w0 : r.left + r.width / 2 - w0 / 2;
    } else {
      const w = Math.min(w0, Math.max(120, room[side]));
      x = side === 'right' ? r.right + offset : r.left - offset - w;
      y = align === 'start' ? r.top : align === 'end' ? r.bottom - h0 : r.top + r.height / 2 - h0 / 2;
    }
    x = clamp(x, vp.x + margin, vp.x + vp.w - margin - Math.min(w0, vp.w - margin * 2));
    y = clamp(y, vp.y + margin, Math.max(vp.y + margin, vp.y + vp.h - margin - Math.min(el.offsetHeight, vp.h - margin * 2)));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    return side;
  }

  /* ===================================================================== *
   * 7b. Motion: a JS registry for the Web Animations API                    *
   * ===================================================================== */
  // Keyframes are JS objects (no @keyframes sheet, so no cross-scope lookup);
  // timing is derived from the duration/easing TOKENS at call time, so a theme or
  // density change is picked up. Reduced motion (or --x3-motion-scale: 0) strips
  // movement (translate/scale/rotate) and keeps opacity; an all-movement effect
  // degrades to a fade. Module-level, so shared per window like icons.
  const MOTION = {
    fade: {keyframes: [{opacity: 0}, {opacity: 1}], timing: {duration: '--x3-duration-2', easing: '--x3-ease-standard'}},
    'fade-out': {keyframes: [{opacity: 1}, {opacity: 0}], timing: {duration: '--x3-duration-2', easing: '--x3-ease-exit', fill: 'forwards'}},
    rise: {keyframes: [{opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}], timing: {duration: '--x3-duration-3', easing: '--x3-ease-enter'}},
    enter: {keyframes: [{opacity: 0, translate: '0 6px', scale: 0.98}, {opacity: 1, translate: '0 0', scale: 1}], timing: {duration: '--x3-duration-3', easing: '--x3-ease-enter', fill: 'backwards'}},
    exit: {keyframes: [{opacity: 1, translate: '0 0'}, {opacity: 0, translate: '0 4px'}], timing: {duration: '--x3-duration-2', easing: '--x3-ease-exit', fill: 'forwards'}},
    'sheet-up': {keyframes: [{translate: '0 100%'}, {translate: '0 0'}], timing: {duration: '--x3-duration-4', easing: '--x3-ease-enter', fill: 'backwards'}},
    'sheet-down': {keyframes: [{translate: '0 0'}, {translate: '0 100%'}], timing: {duration: '--x3-duration-3', easing: '--x3-ease-exit', fill: 'forwards'}},
    pop: {keyframes: [{opacity: 0, scale: 0.94}, {opacity: 1, scale: 1}], timing: {duration: '--x3-duration-3', easing: '--x3-ease-enter', fill: 'backwards'}},
  };
  const MOVEMENT = ['translate', 'scale', 'rotate', 'transform'];
  const kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  /** Strip movement, keep opacity; all-movement effects degrade to a fade. Shared by JS and CSS. */
  function reducedFrames(name) {
    const m = MOTION[name];
    const kept = m.keyframes.map(f => Object.fromEntries(Object.entries(f).filter(([k]) => !MOVEMENT.includes(k))));
    if (kept.some(f => 'opacity' in f)) return kept;
    const out = /down|out|exit/.test(name);
    return [{opacity: out ? 1 : 0}, {opacity: out ? 0 : 1}];
  }
  const ruleFor = (name, frames) => `@keyframes x3-${name}{${frames.map((f, i) => {
    const at = f.offset ?? (frames.length === 1 ? 1 : i / (frames.length - 1));
    const decls = Object.entries(f).filter(([k]) => !['offset', 'easing', 'composite'].includes(k)).map(([k, v]) => `${kebab(k)}:${v}`).join(';');
    return `${+(at * 100).toFixed(3)}%{${decls}}`;
  }).join('')}}`;
  /** ui.css.anim: the SAME registry compiled to @keyframes x3-<name>, plus a reduced-motion variant. */
  const animCss = () => `${LAYERS}${Object.keys(MOTION).map(n => ruleFor(n, MOTION[n].keyframes)).join('\n')}
  @media (prefers-reduced-motion:reduce){${Object.keys(MOTION).map(n => ruleFor(n, reducedFrames(n))).join('\n')}}`;
  /** defineMotion(name, keyframes, timing) — timing values may be token names ('--x3-duration-3'). */
  function defineMotion(name, keyframes, timing = {}) {
    MOTION[name] = {keyframes, timing: {duration: '--x3-duration-3', easing: '--x3-ease-standard', ...timing}};
    for (const pkg of livePackages) { pkg.motion._expose(name); pkg.css.anim.replaceSync(animCss()); } // updates every root that adopted it
  }
  function createMotion(win, doc) {
    const root = () => win.getComputedStyle(doc.documentElement);
    const reduced = () => win.matchMedia('(prefers-reduced-motion: reduce)').matches || parseFloat(root().getPropertyValue('--x3-motion-scale')) === 0;
    const tok = (v, cs) => (typeof v === 'string' && v.startsWith('--') ? cs.getPropertyValue(v).trim() : v);
    const ms = v => (typeof v === 'number' ? v : v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000);
    const frames = name => {
      const m = MOTION[name];
      if (!m) throw new Error(`ui.motion: unknown "${name}"`);
      return reduced() ? reducedFrames(name) : m.keyframes;
    };
    const api = {
      define: defineMotion,
      get names() { return Object.keys(MOTION); },
      keyframes: frames,
      /** Effect timing from tokens: {duration(ms), easing, fill}. */
      timing(name, overrides = {}) {
        const m = MOTION[name]; if (!m) throw new Error(`ui.motion: unknown "${name}"`);
        const cs = root();
        return {fill: 'none', ...m.timing, duration: ms(tok(m.timing.duration, cs)), easing: tok(m.timing.easing, cs), ...overrides};
      },
      /** el.animate shorthand. */
      play(el, name, overrides) { return el.animate(frames(name), api.timing(name, overrides)); },
      /** A dodo runAnimation/withPresence spec: {animation: {keyframes, options}}. */
      spec(name, overrides) { return {animation: {keyframes: frames(name), options: api.timing(name, overrides)}}; },
      _expose(name) { if (!Object.getOwnPropertyDescriptor(api, name)) Object.defineProperty(api, name, {get: () => frames(name), enumerable: true}); },
    };
    for (const n of Object.keys(MOTION)) api._expose(n);
    return api;
  }

  /* ===================================================================== *
   * 8. Elements (one class factory per realm)                               *
   * ===================================================================== */
  const pkgFor = node => (node.ownerDocument?.defaultView?.[REG]?.packages.get(node.ownerDocument)) ?? null;

  const ICON_CSS = `
  :host{display:inline-block;inline-size:var(--x3-icon-size,1.25em);block-size:var(--x3-icon-size,1.25em);
    vertical-align:-.25em;vertical-align:calc((1cap - var(--x3-icon-size,1.25em)) / 2);flex:none;contain:strict;}
  :host([size=sm]){--x3-icon-size:1rem}:host([size=md]){--x3-icon-size:1.25rem}:host([size=lg]){--x3-icon-size:1.5rem}
  svg{display:block;inline-size:100%;block-size:100%;overflow:visible;fill:none;stroke:var(--x3-icon-color,currentColor);
    stroke-width:calc(var(--x3-icon-stroke,1.5px) * var(--x3-icon-stroke-scale,1));stroke-linecap:round;stroke-linejoin:round;transform-origin:50% 50%;}
  svg>*{vector-effect:non-scaling-stroke;transition:fill var(--x3-duration-2,140ms);}
  /* Shared layer vocabulary: base (default) · accent · solid. Missing layers = base colour. */
  .solid{fill:var(--x3-icon-fill,none)}
  .accent{stroke:var(--x3-icon-color-2,var(--x3-icon-color,currentColor))}
  .accent.solid{fill:var(--x3-icon-fill-2,var(--x3-icon-fill,none))}
  svg[data-paint=fill]{fill:var(--x3-icon-color,currentColor);stroke:none}
  svg[data-paint=fill] .accent{fill:var(--x3-icon-color-2,var(--x3-icon-color,currentColor))}
  :host(:state(error)) svg{stroke:var(--x3-icon-error-color,currentColor);opacity:.55}
  @media (forced-colors:active){svg{stroke:CanvasText}.solid{fill:none}svg[data-paint=fill]{fill:CanvasText}}`;

  // Hosts carry only positioning (document rules beat :host); surfaces are inner parts.
  const POPOVER_CSS = `
  :host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;color:var(--x3-fg);
    font-size:var(--x3-control-text);
    max-inline-size:min(var(--x3ui-popover-max-inline-size,22rem),var(--x3-place-max-inline,100vw));
    max-block-size:var(--x3-place-max-block,none);}
  :host{opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px));
    transition:opacity var(--x3-duration-2) var(--x3-ease-exit),translate var(--x3-duration-2) var(--x3-ease-exit),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
  :host(:popover-open){display:flex;flex-direction:column;opacity:1;translate:0 0;transition-duration:var(--x3-duration-3);transition-timing-function:var(--x3-ease-enter);}
  @starting-style{:host(:popover-open){opacity:0;translate:0 calc(var(--x3-motion-scale) * var(--x3-rise-from,6px))}}
  :host(:state(top)){--x3-rise-from:-6px}
  .surface{flex:1 1 auto;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-1);min-inline-size:min(12rem,100%);
    background:var(--x3-surface-float);border-radius:var(--x3-radius-float);
    box-shadow:var(--x3-elevation-float),inset 0 1px 0 var(--x3-edge-light),0 0 0 1px var(--x3-line);}
  :host(:state(sheet)){inset:auto 0 var(--x3-keyboard-inset) 0;inline-size:100%;max-inline-size:none;
    max-block-size:min(85dvh,calc(100dvh - var(--x3-keyboard-inset) - 3rem));}
  :host(:state(sheet)){--x3-rise-from:100%;transition-duration:var(--x3-duration-3)}
  :host(:state(sheet):popover-open){transition-duration:var(--x3-duration-4)}
  :host(:state(sheet)) .surface{min-inline-size:0;border-radius:var(--x3-radius-sheet) var(--x3-radius-sheet) 0 0;
    padding:var(--x3-space-2) var(--x3-space-2) calc(var(--x3-space-3) + var(--x3-inset-bottom));box-shadow:var(--x3-elevation-sheet);}
  :host(:state(sheet))::backdrop{background:var(--x3-scrim);opacity:0;transition:opacity var(--x3-duration-3),overlay var(--x3-duration-3) allow-discrete,display var(--x3-duration-3) allow-discrete;}
  :host(:state(sheet):popover-open)::backdrop{opacity:1}
  @starting-style{:host(:state(sheet):popover-open)::backdrop{opacity:0}}
  .grip{display:none}
  :host(:state(sheet)) .grip{display:block;block-size:1.25rem;margin:-.25rem 0 .25rem;touch-action:none;cursor:grab;}
  :host(:state(sheet)) .grip::before{content:"";display:block;inline-size:2.25rem;block-size:4px;border-radius:2px;background:var(--x3-line-strong);margin:.5rem auto 0;}
  .head{display:none}
  :host(:state(sheet)) .head:not(:empty){display:block;padding:0 var(--x3-space-3) var(--x3-space-2);
    font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);}
  @media (forced-colors:active){.surface{border:1px solid CanvasText}}
  `;

  const MENU_CSS = `
  /* Self-sufficient: menus may live in shadow trees that never adopted norm. */
  ::slotted(button){border:0;background:none;font:inherit;cursor:pointer;margin:0;display:flex;align-items:center;gap:var(--x3-space-3);inline-size:100%;min-block-size:var(--x3-row-h);
    padding:0 var(--x3-space-3);border-radius:calc(var(--x3-radius-float) - var(--x3-space-1));text-align:start;
    font-size:var(--x3-control-text);color:var(--x3-fg);--x3-icon-size:var(--x3-icon-control);--x3-icon-color:var(--x3-fg-muted);outline-offset:-2px;}
  ::slotted(button:hover),::slotted(button:focus-visible){background:var(--x3-state-hover);}
  ::slotted(button:focus-visible){outline:none;}
  ::slotted(button.x3-tone-danger){color:var(--x3-danger-text);--x3-icon-color:var(--x3-danger-text);}
  ::slotted(hr){margin:var(--x3-space-1) var(--x3-space-3);border:0;border-top:1px solid var(--x3-line);}
  ::slotted([role=presentation]){padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-1);font-size:var(--x3-text-xs);
    color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);letter-spacing:var(--x3-tracking-caps);text-transform:uppercase;}
  :host(:state(sheet)) ::slotted(button){min-block-size:3rem;font-size:var(--x3-text-md);}
  @media (forced-colors:active){::slotted(button:focus-visible){outline:2px solid Highlight}}
  `;

  const TOOLTIP_CSS = `
  :host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;max-inline-size:18rem;}
  :host{opacity:0;transition:opacity var(--x3-duration-2) var(--x3-ease-standard),overlay var(--x3-duration-2) allow-discrete,display var(--x3-duration-2) allow-discrete;}
  :host(:popover-open){display:block;opacity:1}
  @starting-style{:host(:popover-open){opacity:0}}
  .b{display:flex;align-items:center;gap:.5rem;padding:.3rem .55rem;font:var(--x3-weight-regular) var(--x3-text-xs)/1.4 var(--x3-font-ui);
    color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-2);box-shadow:var(--x3-elevation-float);}
  .k:empty{display:none}
  .k{color:var(--x3-fg-inverse-muted);font-family:var(--x3-font-sans);letter-spacing:.04em;}
  @media (forced-colors:active){.b{border:1px solid CanvasText}}`;

  const TOAST_CSS = `
  :host{position:fixed;inset:auto 0 0 0;inline-size:100%;margin:0;padding:0;border:0;pointer-events:none;background:none;overflow:visible;}
  :host(:popover-open){display:block}
  .list{display:grid;justify-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-4) calc(var(--x3-space-4) + var(--x3-reserve-bottom) + var(--x3-keyboard-inset));}
  .t{pointer-events:auto;display:flex;align-items:center;gap:var(--x3-space-3);min-block-size:2.75rem;padding:.5rem .5rem .5rem 1rem;
    max-inline-size:min(32rem,100%);color:var(--x3-fg-inverse);background:var(--x3-surface-inverse);border-radius:var(--x3-radius-3);
    box-shadow:var(--x3-elevation-sheet);font-size:var(--x3-text-sm);
    transition:opacity var(--x3-duration-3) var(--x3-ease-enter),translate var(--x3-duration-3) var(--x3-ease-enter);}
  @starting-style{.t{opacity:0;translate:0 calc(var(--x3-motion-scale) * 8px)}}
  .t.out{opacity:0;transition-duration:var(--x3-duration-2);transition-timing-function:var(--x3-ease-exit);}
  .t button{font:inherit;font-weight:var(--x3-weight-strong);color:var(--x3-fg-inverse);padding:.4rem .7rem;border:0;background:none;border-radius:var(--x3-radius-2);cursor:pointer;}
  .t button:hover{background:color-mix(in oklch,var(--x3-fg-inverse) 12%,transparent);}
  .t button:focus-visible{outline:2px solid var(--x3-fg-inverse);outline-offset:1px}
  .t .msg{flex:1;padding-inline-end:.5rem}
  @media (forced-colors:active){.t{border:1px solid CanvasText}}`;

  const TOOLBAR_CSS = `
  :host{display:flex;align-items:center;gap:var(--x3-space-1);min-inline-size:0;overflow:hidden;}
  ::slotted(*){flex:none}
  .more{flex:none}
  .more[hidden]{display:none}
  ::slotted([hidden]){display:none!important}`;

  function defineElements(pkg) {
    const win = pkg.window, reg = win.customElements;
    const H = win.HTMLElement;
    const P = el => pkgFor(el) ?? pkg;
    // Granular selection, the same way an app shadow root does it: x3 sheets first.
    const sheetsFor = (el, ...names) => { const c = P(el).css; return [c.base, ...names.map(n => c[n])]; };
    const deepActive = root => { let a = root.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

    class X3Icon extends H {
      static observedAttributes = ['key', 'label'];
      #svg; #int = null; #pendingTimer = 0; #failed = false; #sig = null;
      /** Name of the set that rendered ('override' for defineIcon, null while pending/error). */
      iconSet = null;
      constructor() {
        super();
        try { this.#int = this.attachInternals(); } catch {}
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = [P(this).css.icon];
        this.#svg = this.ownerDocument.createElementNS(SVGNS, 'svg');
        this.#svg.setAttribute('viewBox', '0 0 24 24');
        this.#svg.setAttribute('part', 'svg');
        root.append(this.#svg);
      }
      // Resolution needs the computed --x3-icons chain: queued and batched per frame (reads, then writes).
      connectedCallback() { P(this).icons._queue(this, this.#failed); }
      attributeChangedCallback() { if (this.isConnected) P(this).icons._queue(this, true); }
      #state(name, on) {
        const st = this.#int?.states; if (!st) return;
        try { on ? st.add(name) : st.delete(name); } catch { try { on ? st.add(`--${name}`) : st.delete(`--${name}`); } catch {} }
      }
      #paint(setName, key, glyph, m) {
        this.#svg.setAttribute('viewBox', m.viewBox);
        this.#svg.dataset.paint = m.paint;
        this.#svg.style.transform = m.scale !== 1 || m.shift ? `translateY(${m.shift}em) scale(${m.scale})` : '';
        this.#svg.style.setProperty('--x3-icon-stroke-scale', m.strokeScale);
        this.#svg.replaceChildren(P(this).icons.fragment(setName, key, glyph));
      }
      #error(key, reason) {
        this.iconSet = null;
        this.#paint('@missing', 'x3-missing', MISSING, DEFAULT_METRICS);
        this.#state('pending', false); this.#state('error', true);
        this.#failed = reason === 'load';
        warnOnce(reason + ':' + key, reason === 'load' ? `x3ui-icon: icon shard failed to load for "${key}". Will retry on next connect/preload.`
          : reason === 'unknown-set' ? `x3ui-icon: "${key}" pins an unregistered icon set.` : `x3ui-icon: unknown key "${key}". Add it with X3UI.defineIcon(), a set, or a shard.`);
        this.dispatchEvent(new (this.ownerDocument.defaultView.CustomEvent)('x3ui-icon-error', {bubbles: true, composed: true, detail: {key, reason}}));
      }
      /** Called by the per-frame flush with this element's computed --x3-icons. */
      _resolve(chainValue, force) {
        const key = this.getAttribute('key') ?? '';
        if (!key) { this.#sig = null; this.iconSet = null; this.#svg.replaceChildren(); return; } // no key yet: quiet empty box
        const r = resolveIcon(key, chainOf(chainValue));
        const sig = `${r.kind}|${r.set?.name ?? (r.kind === 'ready' ? '@override' : '')}|${key}`;
        if (!force && sig === this.#sig) return;
        this.#sig = sig; this.#failed = false;
        clearTimeout(this.#pendingTimer);
        this.#state('error', false); this.#state('pending', false);
        if (r.kind === 'ready') { this.iconSet = r.set?.name ?? 'override'; this.#paint(r.set ? (r.pinned ? r.set.name + ':' : r.set.name) : '@override', key, r.glyph, r.metrics); }
        else if (r.kind === 'unknown') this.#error(key, r.reason || 'unknown');
        else {
          // pending (or a previously failed shard: retried). Same box, empty; state only after 100ms.
          this.iconSet = null;
          this.#svg.replaceChildren();
          this.#pendingTimer = setTimeout(() => this.#state('pending', true), 100);
          loadSetShard(r.set, r.shard).then(
            () => { if (this.getAttribute('key') === key) P(this).icons._queue(this, true); },
            () => { if (this.getAttribute('key') === key) { clearTimeout(this.#pendingTimer); this.#error(key, 'load'); } });
        }
        const label = this.getAttribute('label');
        if (label) { this.setAttribute('role', 'img'); this.setAttribute('aria-label', label); this.removeAttribute('aria-hidden'); }
        else { this.removeAttribute('role'); this.removeAttribute('aria-label'); this.setAttribute('aria-hidden', 'true'); }
      }
    }

    class X3Popover extends H {
      anchor = null;
      #cleanup = null; #restore = null; #int = null; #pres = 'popover';
      /** Resolved presentation ('popover' | 'sheet'); exposed to CSS as :state(sheet). */
      get presentation() { return this.#pres; }
      _state(name, on) { const st = this.#int?.states; if (!st) return; try { on ? st.add(name) : st.delete(name); } catch { try { on ? st.add(`--${name}`) : st.delete(`--${name}`); } catch {} } }
      constructor() {
        super();
        try { this.#int = this.attachInternals(); } catch {}
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = sheetsFor(this, 'popover', ...(this.constructor.extraSheets || []));
        root.innerHTML = '<div class="surface" part="surface"><div class="grip" part="grip"></div><div class="head" part="head"></div><slot></slot></div>';
        this.addEventListener('beforetoggle', e => this.#beforeToggle(e));
        this.addEventListener('toggle', e => this.#onToggle(e));
        this.#wireGrip(root.querySelector('.grip'));
      }
      connectedCallback() { if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto'); }
      get placement() { return this.getAttribute('placement') || 'bottom-start'; }
      get presentationFor() {
        const p = this.getAttribute('presentation') || 'auto';
        return p === 'auto' ? (P(this).env().compact ? 'sheet' : 'popover') : p;
      }
      show(anchor) { if (anchor) this.anchor = anchor; if (!this.matches(':popover-open')) this.showPopover(); }
      hide() { if (this.matches(':popover-open')) this.hidePopover(); }
      toggle(anchor) { this.matches(':popover-open') ? this.hide() : this.show(anchor); }
      #beforeToggle(e) {
        if (e.newState !== 'open') return;
        const pk = P(this), root = this.getRootNode();
        if (!this.anchor && this.id) {
          // Same tree first (shadow roots included): popovertarget IDREFs are tree-scoped.
          const inv = pk.lastInvoker;
          this.anchor = inv?.getRootNode() === root && inv.getAttribute('popovertarget') === this.id ? inv : root.querySelector?.(`[popovertarget="${this.id}"]`) ?? null;
        }
        const pres = this.presentationFor;
        this.#pres = pres; this._state('sheet', pres === 'sheet');
        this.shadowRoot.querySelector('.head').textContent = pres === 'sheet' ? this.getAttribute('label') || '' : '';
        if (pres === 'sheet') { this.style.left = this.style.top = ''; }
        this.#restore = deepActive(this.ownerDocument);
      }
      #onToggle(e) {
        const pk = P(this), w = this.ownerDocument.defaultView;
        if (e.newState === 'open') {
          pk.layers.push(this, {modal: false, passive: this.getAttribute('popover') === 'manual'});
          if (this.#pres !== 'sheet' && this.anchor) {
            let raf = 0;
            const isEl = typeof this.anchor.getBoundingClientRect === 'function';
            const reposition = () => {
              raf = 0;
              if (!this.matches(':popover-open') || !this.anchor) return;
              if (isEl && !anchorVisible(w, this.anchor)) { this.hide(); return; } // anchor left its clip: close
              this._state('top', place(w, this, this.anchor, {placement: this.placement}) === 'top');
            };
            const schedule = () => { if (!raf) raf = w.requestAnimationFrame(reposition); };
            reposition();
            const ro = new w.ResizeObserver(schedule); ro.observe(this);
            if (isEl) ro.observe(this.anchor);
            w.addEventListener('scroll', schedule, true); w.addEventListener('resize', schedule);
            w.visualViewport?.addEventListener('resize', schedule); w.visualViewport?.addEventListener('scroll', schedule);
            this.#cleanup = () => {
              if (raf) w.cancelAnimationFrame(raf);
              ro.disconnect();
              w.removeEventListener('scroll', schedule, true); w.removeEventListener('resize', schedule);
              w.visualViewport?.removeEventListener('resize', schedule); w.visualViewport?.removeEventListener('scroll', schedule);
            };
          }
          this.dispatchEvent(new w.CustomEvent('x3ui-open', {bubbles: true, composed: true}));
          this.opened?.();
        } else {
          pk.layers.remove(this);
          this.#cleanup?.(); this.#cleanup = null;
          this.anchor = this.getAttribute('anchor') ? this.getRootNode().getElementById?.(this.getAttribute('anchor')) ?? null : null;
          const ae = deepActive(this.ownerDocument);
          if (this.#restore?.isConnected && (!ae || ae === this.ownerDocument.body || this.contains(ae) || this.shadowRoot.contains(ae))) this.#restore.focus({preventScroll: true});
          this.dispatchEvent(new w.CustomEvent('x3ui-close', {bubbles: true, composed: true}));
        }
      }
      #wireGrip(grip) {
        let y0 = 0, t0 = 0, dy = 0, id = null;
        grip.addEventListener('pointerdown', e => { id = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; grip.setPointerCapture(id); this.style.transition = 'none'; });
        grip.addEventListener('pointermove', e => { if (e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0); this.style.translate = `0 ${dy}px`; });
        const end = e => {
          if (e.pointerId !== id) return; id = null;
          const v = dy / (performance.now() - t0);
          this.style.transition = 'translate var(--x3-duration-3) var(--x3-ease-standard),opacity var(--x3-duration-3)';
          if (dy > this.offsetHeight * 0.3 || v > 0.6) {
            // Reduced motion: fade rather than slide (distance scaled by --x3-motion-scale).
            this.style.translate = '0 calc(100% * var(--x3-motion-scale))'; this.style.opacity = '0';
            setTimeout(() => { this.hide(); this.style.translate = this.style.transition = this.style.opacity = ''; }, 200);
          } else this.style.translate = '';
        };
        grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      }
    }

    class X3Menu extends X3Popover {
      static extraSheets = ['menu'];
      #typed = ''; #typedAt = 0;
      constructor() {
        super();
        this.addEventListener('keydown', e => this.#key(e));
        this.addEventListener('click', e => {
          const item = e.target.closest('button');
          if (!item || !this.contains(item) || item.disabled) return;
          const w = this.ownerDocument.defaultView;
          this.dispatchEvent(new w.CustomEvent('x3ui-select', {bubbles: true, composed: true, detail: {value: item.value || item.textContent.trim(), item}}));
          this.hide();
        });
      }
      connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'menu'); }
      get items() { return [...this.querySelectorAll(':scope > button:not([disabled]):not([hidden])')]; }
      opened() {
        for (const b of this.querySelectorAll(':scope > button')) { if (!b.hasAttribute('role')) b.setAttribute('role', 'menuitem'); b.tabIndex = -1; }
        if (this.presentation === 'sheet') { this.tabIndex = -1; this.focus({preventScroll: true}); }
        else this.items[0]?.focus({preventScroll: true});
      }
      #key(e) {
        const items = this.items, i = items.indexOf(this.getRootNode().activeElement); // tree-scoped: works in shadow roots
        const go = n => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
        if (e.key === 'ArrowDown') go(i + 1);
        else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1);
        else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(-1);
        else if (e.key === 'Tab') this.hide();
        else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) {
          const now = performance.now();
          this.#typed = (now - this.#typedAt < 600 ? this.#typed : '') + e.key.toLowerCase(); this.#typedAt = now;
          const hit = items.find(b => b.textContent.trim().toLowerCase().startsWith(this.#typed));
          if (hit) { e.preventDefault(); hit.focus(); }
        }
      }
    }

    class X3Tooltip extends H {
      constructor() {
        super();
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = sheetsFor(this, 'tooltip');
        root.innerHTML = '<div class="b" part="surface"><span class="l"></span><span class="k"></span></div>';
      }
      connectedCallback() {
        // popover=hint never closes auto popovers (open menus) and never needs a light-dismiss stack.
        const probe = this.ownerDocument.createElement('div'); probe.popover = 'hint';
        this.setAttribute('popover', probe.popover === 'hint' ? 'hint' : 'manual');
        this.setAttribute('role', 'tooltip'); this.id ||= 'x3ui-tooltip';
      }
      showFor(target, label, keys) {
        this.shadowRoot.querySelector('.l').textContent = label;
        this.shadowRoot.querySelector('.k').textContent = keys || '';
        if (!this.matches(':popover-open')) this.showPopover();
        place(this.ownerDocument.defaultView, this, target, {placement: target.dataset.tipPlacement || 'top-center', offset: 8});
      }
      hide() { if (this.matches(':popover-open')) this.hidePopover(); }
    }

    class X3Toasts extends H {
      constructor() {
        super();
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = sheetsFor(this, 'toast');
        root.innerHTML = '<div class="list" role="status" aria-live="polite" part="list"></div>';
      }
      connectedCallback() { this.setAttribute('popover', 'manual'); this.dataset.x3Layer = 'none'; }
    }

    /** Enhances a light-DOM <dialog>, so form[method=dialog], autofocus and returnValue are native. */
    class X3Dialog extends H {
      connectedCallback() { this.style.display = 'contents'; }
      // Lazy: a parser-created element connects before its children exist.
      get dialog() {
        let d = this.querySelector(':scope > dialog');
        if (!d) { d = this.ownerDocument.createElement('dialog'); d.append(...this.childNodes); this.append(d); }
        return d;
      }
      get presentation() { return this.getAttribute('presentation') || 'auto'; }
      show() { return P(this).dialog(this.dialog, {presentation: this.presentation, layer: this}).show(); }
      close(v = '') { this.querySelector(':scope > dialog')?.close(v); }
    }

    /* Toolbar: keeps the highest-priority children that fit; the rest fold into ⋯.
       Buttons are mirrored (aria-pressed -> menuitemcheckbox); other controls
       (select, range) are pinned and never fold. */
    class X3Toolbar extends H {
      #more; #menu; #ro;
      constructor() {
        super();
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = sheetsFor(this, 'toolbar');
        root.innerHTML = `<slot></slot><button class="more x3-quiet" part="more" aria-label="More actions" aria-haspopup="menu"><x3ui-icon key="more"></x3ui-icon></button><x3ui-menu part="menu" placement="bottom-end"></x3ui-menu>`;
        this.#more = root.querySelector('.more');
        this.#menu = root.querySelector('x3ui-menu');
        this.#more.addEventListener('click', () => this.#menu.toggle(this.#more));
        this.setAttribute('role', 'toolbar');
        this.addEventListener('keydown', e => this.#rove(e));
      }
      connectedCallback() {
        this.#ro = new (this.ownerDocument.defaultView.ResizeObserver)(() => this.layout());
        this.#ro.observe(this);
        this.#menu.setAttribute('label', this.getAttribute('label') || 'More actions');
      }
      disconnectedCallback() { this.#ro?.disconnect(); }
      // Roving focus with ←/→/Home/End across visible controls + ⋯ (APG toolbar).
      #rove(e) {
        if (!/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key) || e.composedPath().some(n => n === this.#menu)) return;
        const ctrls = [...this.children].filter(c => !c.hidden && c.matches('button,[tabindex],select,input')).concat(this.#more.hidden ? [] : [this.#more]);
        const cur = this.shadowRoot.activeElement === this.#more ? this.#more : this.getRootNode().activeElement;
        if (cur?.matches?.('select,input')) return; // fields keep their own arrows
        const at = ctrls.indexOf(cur);
        const rtl = getComputedStyle(this).direction === 'rtl';
        const step = {ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1}[e.key];
        const n = e.key === 'Home' ? 0 : e.key === 'End' ? ctrls.length - 1 : (at + step + ctrls.length) % ctrls.length;
        e.preventDefault(); ctrls[n]?.focus();
      }
      layout() {
        const kids = [...this.children];
        kids.forEach(k => { if (k.dataset.x3Overflowed) { k.hidden = false; delete k.dataset.x3Overflowed; } });
        this.#more.hidden = true;
        const gap = parseFloat(getComputedStyle(this).columnGap) || 0;
        const avail = this.clientWidth;
        const widths = new Map(kids.map(k => [k, k.offsetWidth + gap]));
        const total = [...widths.values()].reduce((a, b) => a + b, 0);
        if (total <= avail + 0.5) { this.#menu.replaceChildren(); return; }
        this.#more.hidden = false;
        let budget = avail - this.#more.offsetWidth - gap;
        const sep = k => k.tagName === 'HR' || k.getAttribute('role') === 'separator';
        const pinned = k => !sep(k) && k.tagName !== 'BUTTON';
        const keep = new Set(kids.filter(pinned));
        for (const k of keep) budget -= widths.get(k);
        const order = kids.filter(k => !sep(k) && !pinned(k)).map((k, i) => ({k, i, p: +(k.dataset.priority ?? 0)})).sort((a, b) => b.p - a.p || a.i - b.i);
        for (const {k} of order) { if (widths.get(k) <= budget) { keep.add(k); budget -= widths.get(k); } else budget = -1; }
        const doc = this.ownerDocument; const entries = [];
        kids.forEach((k, idx) => {
          if (sep(k)) {
            const prev = kids.slice(0, idx).reverse().find(x => !sep(x)), next = kids.slice(idx + 1).find(x => !sep(x));
            if (!(prev && keep.has(prev) && next && keep.has(next))) { k.hidden = true; k.dataset.x3Overflowed = '1'; }
            return;
          }
          if (keep.has(k)) return;
          k.hidden = true; k.dataset.x3Overflowed = '1';
          const icon = k.querySelector('x3ui-icon')?.getAttribute('key');
          const b = doc.createElement('button');
          if (k.hasAttribute('aria-pressed')) { b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', k.getAttribute('aria-pressed')); }
          b.innerHTML = icon ? `<x3ui-icon key="${esc(icon)}"></x3ui-icon>` : '';
          b.append(k.getAttribute('aria-label') || k.textContent.trim());
          b.onclick = () => k.click();
          entries.push(b);
        });
        this.#menu.replaceChildren(...entries);
      }
    }

    const defs = {'x3ui-icon': X3Icon, 'x3ui-popover': X3Popover, 'x3ui-menu': X3Menu, 'x3ui-tooltip': X3Tooltip, 'x3ui-toasts': X3Toasts, 'x3ui-dialog': X3Dialog, 'x3ui-toolbar': X3Toolbar};
    for (const [name, cls] of Object.entries(defs)) if (!reg.get(name)) reg.define(name, cls);
  }

  /* ===================================================================== *
   * 9. install(document, opts) -> package                                  *
   * ===================================================================== */
  const COMPONENT_CSS = {icon: ICON_CSS, popover: POPOVER_CSS, menu: MENU_CSS, tooltip: TOOLTIP_CSS, toast: TOAST_CSS, toolbar: TOOLBAR_CSS}; // unlayered: they win inside their own shadow root

  function windowRegistry(win) {
    if (!win[REG]) Object.defineProperty(win, REG, {value: {VERSION, api: API, packages: new WeakMap()}, configurable: true});
    return win[REG];
  }
  /** The x3.tokens layer: static scales + the precomputed DEFAULT theme. Apps override with their own sheets (themeCss). */
  function tokensCss() {
    // Scheme is the native color-scheme property (light-dark() follows it at any depth);
    // density/contrast/motion are registered numbers; hit size follows the pointer only.
    return `${LAYERS}@layer x3.tokens{:root{${STATIC_TOKENS}${DEFAULT_DECLS}--x3-hit:24px}
      @media (pointer:coarse){:root{--x3-density:1;--x3-hit:2.75rem}}
      @media (prefers-reduced-motion:reduce){:root{--x3-motion-scale:0}}
      @media (prefers-contrast:more){:root{--x3-contrast:1}}
      }`;
  }
  function ensureOrder(doc, nonce) {
    if (doc.querySelector('style[data-x3ui-order]')) return;
    const s = doc.createElement('style');
    s.dataset.x3uiOrder = '';
    if (nonce) s.nonce = nonce;
    s.textContent = LAYERS;
    (doc.head || doc.documentElement).prepend(s);
  }

  function install(doc, opts = {}) {
    const win = doc.defaultView;
    if (!win) throw new Error('x3ui.install: document has no window (use ssr.* for inert documents)');
    const wreg = windowRegistry(win);
    const existing = wreg.packages.get(doc);
    if (existing) return existing; // idempotent per document, across library copies (first call's options win)
    const make = text => { const s = new win.CSSStyleSheet(); s.replaceSync(text); return s; };
    const breakpoints = {compact: 640, expanded: 1024};

    for (const p of PROPERTIES) { try { win.CSS.registerProperty(p); } catch { /* already registered */ } }


    ensureOrder(doc, opts.nonce);
    // ui.css.{norm, tokens, base, anim, …components}: constructed sheets for granular adoption.
    // Tokens (defaults, x3.tokens layer): adopted into the document internally, never exposed.
    // A theme is the app's own sheet from themeCss(); scheme/density/contrast are attributes.
    const tokensSheet = make(tokensCss());
    const css = {
      norm: make(NORM),
      anim: make(animCss()), // @keyframes x3-<name>, compiled from ui.motion (one per document)
      base: make(BASE),
      ...Object.fromEntries(Object.entries(COMPONENT_CSS).map(([k, v]) => [k, make(LAYERS + v)])),
    };
    // SSR: if the server already sent <style data-x3ui> (norm + tokens + base + anim), it simply
    // stays — no swap, no flash. Only `anim` is adopted so runtime defineMotion() reaches the document.
    const ssrPresent = !!doc.querySelector('style[data-x3ui]');
    const docSheets = ssrPresent ? [css.anim] : [css.norm, tokensSheet, css.base, css.anim];
    if (opts.norm === false && !ssrPresent) docSheets.shift();
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets.filter(s => !docSheets.includes(s)), ...docSheets];

    for (const f of opts.fonts || []) { try { const ff = new win.FontFace(f.family, f.src, f.descriptors); doc.fonts.add(ff); ff.load(); } catch {} }

    // Sprite: the default set's core glyphs as real <symbol>s (light-DOM <use href="#x3-i-close">, SSR parity).
    let sprite = doc.querySelector('svg[data-x3ui-sprite]');
    if (!sprite) {
      sprite = doc.createElementNS(SVGNS, 'svg');
      sprite.setAttribute('aria-hidden', 'true');
      sprite.setAttribute('data-x3ui-sprite', VERSION);
      sprite.style.cssText = 'position:absolute;inline-size:0;block-size:0;overflow:hidden';
      const core = SETS.get(DEFAULT_SET);
      sprite.innerHTML = Object.entries(core.glyphs).map(([n, g]) => `<symbol id="x3-i-${n}" viewBox="0 0 24 24">${iconInner(g)}</symbol>`).join('');
      const mount = () => (doc.body || doc.documentElement).append(sprite);
      doc.body ? mount() : doc.addEventListener('DOMContentLoaded', mount, {once: true});
    }
    // Per-document parsed glyph cache (set:key -> <template>-like svg), cloned per icon.
    const glyphCache = new Map();
    // Per-frame batch: read every queued icon's computed --x3-icons first, then render (no thrash).
    const queue = new Map(); let raf = 0;
    const stats = {flushes: 0, last: {count: 0, ms: 0}};
    const flush = () => {
      raf = 0;
      const t0 = performance.now();
      const items = [...queue]; queue.clear();
      const chains = items.map(([el]) => (el.isConnected ? win.getComputedStyle(el).getPropertyValue('--x3-icons') : ''));
      items.forEach(([el, force], i) => { if (el.isConnected) el._resolve(chains[i], force); });
      stats.flushes++; stats.last = {count: items.length, ms: +(performance.now() - t0).toFixed(2)};
    };
    const deepIcons = root => {
      const out = [];
      const walk = r => { for (const el of r.querySelectorAll('*')) { if (el.localName === 'x3ui-icon') out.push(el); if (el.shadowRoot) walk(el.shadowRoot); } };
      walk(root); return out;
    };
    const icons = {
      /** Every KNOWN semantic key (any registered set or override). */
      get names() { const n = new Set(Object.keys(OVERRIDES)); for (const s of SETS.values()) { for (const k in s.glyphs) n.add(k); for (const k in s.manifest) n.add(k); } return [...n]; },
      has: k => resolveIcon(k, [...SETS.keys()]).kind !== 'unknown',
      status: iconStatus,
      preload: preloadIcons,
      registerSet: registerIconSet,
      registerShard: registerIconShard,
      get sets() {
        return Object.fromEntries([...SETS.values()].map(s => [s.name, {metrics: s.metrics,
          shards: Object.fromEntries(Object.entries(s.shards).filter(([, v]) => !v.catalogue).map(([k, v]) => [k, {status: v.status, size: v.keys.length}])),
          catalogue: Object.keys(s.cat.manifest).length}]));
      },
      get shards() { return this.sets[DEFAULT_SET].shards; },
      /** Re-resolve icons (e.g. after changing --x3-icons): there is no CSS change event. */
      refresh(root = doc) { for (const el of deepIcons(root.documentElement ? root : root)) icons._queue(el, true); return icons; },
      svg: iconSvg,
      define: defineIcon,
      stats,
      fragment(setName, key, glyph) {
        const k = setName + '\u0000' + key;
        let tpl = glyphCache.get(k);
        if (!tpl) { tpl = doc.createElementNS(SVGNS, 'svg'); tpl.innerHTML = iconInner(glyph); glyphCache.set(k, tpl); }
        const frag = doc.createDocumentFragment();
        for (const c of tpl.childNodes) frag.append(c.cloneNode(true));
        return frag;
      },
      _forget(setName, key) { glyphCache.delete(setName + '\u0000' + key); },
      _queue(el, force) { queue.set(el, (queue.get(el) || false) || !!force); if (!raf) raf = win.requestAnimationFrame(flush); },
    };

    // Viewport provider. Pinch-zoom shrinks visualViewport too: only trust it at scale≈1.
    const vv = win.visualViewport;
    let lastKb = 0;
    const syncViewport = () => {
      if (!vv) return;
      if (Math.abs(vv.scale - 1) < 0.01) lastKb = Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop));
      doc.documentElement.style.setProperty('--x3-keyboard-inset', `${lastKb}px`);
      doc.documentElement.style.setProperty('--x3-vv-height', `${Math.round(vv.height)}px`);
    };
    vv?.addEventListener('resize', syncViewport); vv?.addEventListener('scroll', syncViewport); syncViewport();

    const layers = createLayers(win, doc);
    const pkg = new win.EventTarget();
    // 'theme' = "resolved colours may have changed" (for ui.color() consumers): system scheme or
    // contrast changes, and inline style changes on <html> (color-scheme, --x3-contrast). Apps that swap their own theme
    // sheet know when they did it.
    const emitTheme = () => pkg.dispatchEvent(new win.Event('theme'));
    win.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', emitTheme);
    win.matchMedia('(prefers-contrast: more)').addEventListener?.('change', emitTheme);
    new win.MutationObserver(emitTheme).observe(doc.documentElement, {attributes: true, attributeFilter: ['style', 'class']});
    let toasts = null;
    const api = {
      version: VERSION, document: doc, window: win, css, icons, layers, breakpoints, lastInvoker: null,
      /** Tagged template: an app sheet constructed in THIS document's realm. */
      sheet: (strings, ...vals) => make(String.raw(strings, ...vals)),
      env() {
        return {
          touch: win.matchMedia('(pointer: coarse)').matches,
          hover: win.matchMedia('(any-hover: hover)').matches,
          compact: win.innerWidth < breakpoints.compact,
          expanded: win.innerWidth >= breakpoints.expanded,
          reducedMotion: win.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
      },
      place: (el, anchor, o) => place(win, el, anchor, o),
      /** Resolve a token to a concrete colour string (canvas, WebGL, meters). */
      color(name, el = doc.documentElement) {
        const probe = doc.createElement('span');
        probe.style.cssText = `color:var(${name});display:none`;
        el.append(probe);
        const v = win.getComputedStyle(probe).color; probe.remove(); return v;
      },
      /** Enhance any native <dialog>: presentation (data-presentation: a native element can't carry custom states), layers, scrim dismiss. Returns {show(): Promise<returnValue>, close(v)}. */
      dialog(dlg, {presentation = 'auto', layer = dlg} = {}) {
        const res = {
          show() {
            dlg.dataset.presentation = presentation === 'auto' ? (api.env().compact ? 'sheet' : 'dialog') : presentation;
            if ('closedBy' in win.HTMLDialogElement.prototype) dlg.setAttribute('closedby', dlg.getAttribute('closedby') || 'any');
            else if (!wired.has(dlg)) {
              wired.add(dlg);
              let downOnScrim = false; // a text-selection drag that ends outside must not close
              dlg.addEventListener('pointerdown', e => { downOnScrim = e.target === dlg && outside(e); });
              dlg.addEventListener('click', e => { if (downOnScrim && e.target === dlg && outside(e)) dlg.close(''); downOnScrim = false; });
            }
            if (!closeWired.has(dlg)) {
              closeWired.add(dlg);
              dlg.addEventListener('click', e => { const b = e.target.closest?.('button[data-close]'); if (b && !b.form?.method?.match(/dialog/i)) dlg.close(b.value || b.dataset.close || ''); });
            }
            dlg.returnValue = '';
            dlg.showModal();
            layers.push(layer, {modal: true, container: dlg});
            return new Promise(r => dlg.addEventListener('close', () => { layers.remove(layer); r(dlg.returnValue); }, {once: true}));
          },
          close: v => dlg.close(v),
        };
        const outside = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
        return res;
      },
      /** Toasts mount inside the topmost modal while one is open (else they'd be inert). */
      toast(message, {action, timeout} = {}) {
        if (!toasts) toasts = doc.createElement('x3ui-toasts');
        const host = layers.topModal?.container ?? doc.body;
        if (toasts.parentNode !== host) { if (toasts.matches?.(':popover-open')) toasts.hidePopover(); host.append(toasts); }
        if (toasts.matches(':popover-open')) toasts.hidePopover(); // re-show: top of the top layer
        toasts.showPopover();
        const list = toasts.shadowRoot.querySelector('.list');
        const el = doc.createElement('div');
        el.className = 't';
        el.innerHTML = '<span class="msg"></span>';
        let timer = 0, gone = false;
        const dismiss = () => { if (gone) return; gone = true; clearTimeout(timer); el.classList.add('out'); setTimeout(() => { el.remove(); if (!list.children.length && toasts.matches(':popover-open')) toasts.hidePopover(); }, 160); };
        if (action) {
          const b = doc.createElement('button');
          b.textContent = action.label;
          b.onclick = () => { action.run?.(); dismiss(); };
          el.append(b);
        }
        const life = timeout ?? (action ? 10000 : 4000); // actions need time (WCAG 2.2.1); paused on hover/focus
        const arm = ms => { clearTimeout(timer); timer = setTimeout(dismiss, ms); };
        el.addEventListener('pointerenter', () => clearTimeout(timer));
        el.addEventListener('pointerleave', () => arm(2000));
        el.addEventListener('focusin', () => clearTimeout(timer));
        el.addEventListener('focusout', () => arm(2000));
        // Insert after the region is laid out so screen readers hear the first message.
        win.requestAnimationFrame(() => { list.append(el); el.firstChild.textContent = message; arm(life); });
        return dismiss;
      },
      async confirm({title, body, confirm = 'OK', cancel = 'Cancel', danger = false}) {
        const d = doc.createElement('x3ui-dialog');
        d.innerHTML = `<dialog><form method="dialog" style="display:grid;gap:var(--x3-space-4)"><h2 style="font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)"></h2><p style="color:var(--x3-fg-muted)"></p>
          <div style="display:flex;gap:var(--x3-space-2);justify-content:flex-end;flex-wrap:wrap-reverse">
          <button class="x3-secondary" value="cancel"></button><button class="${danger ? 'x3-danger' : 'x3-primary'}" value="ok"></button></div></form></dialog>`;
        d.querySelector('h2').textContent = title; d.querySelector('p').textContent = body || '';
        const [c, ok] = d.querySelectorAll('button'); c.textContent = cancel; ok.textContent = confirm;
        (danger ? c : ok).setAttribute('autofocus', '');
        (layers.topModal?.container ?? doc.body).append(d);
        const v = await d.show();
        d.remove();
        return v === 'ok';
      },
      /** Right-click, long-press (touch/pen), Shift+F10/ContextMenu. Returns a disposer. {for} = delegate to items. */
      contextMenu(target, menu, {onOpen, for: selector} = {}) {
        const ac = new win.AbortController(), o = {signal: ac.signal};
        const item = e => (selector ? e.composedPath().find(n => n.matches?.(selector) && target.contains(n)) : target);
        let t = 0, sx = 0, sy = 0, suppress = false;
        const open = (pt, src) => { onOpen?.(src); menu.anchor = pt; menu.show(); };
        if (!selector) target.classList.add('x3-context');
        target.addEventListener('contextmenu', e => { const it = item(e); if (!it) return; e.preventDefault(); if (!menu.matches(':popover-open')) open({x: e.clientX, y: e.clientY}, it); }, o);
        target.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse') return;
          const it = item(e); if (!it) return;
          it.classList.add('x3-context');
          sx = e.clientX; sy = e.clientY;
          t = setTimeout(() => { suppress = true; open({x: sx, y: sy}, it); win.navigator.vibrate?.(8); }, 480);
        }, o);
        const cancel = e => { if (!e || Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clearTimeout(t); };
        target.addEventListener('pointermove', cancel, o);
        target.addEventListener('pointerup', () => clearTimeout(t), o);
        target.addEventListener('pointercancel', () => clearTimeout(t), o);
        target.addEventListener('click', e => { if (suppress) { e.preventDefault(); e.stopPropagation(); suppress = false; } }, {capture: true, signal: ac.signal});
        target.addEventListener('keydown', e => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            const it = item(e); if (!it) return;
            e.preventDefault(); const r = e.composedPath()[0].getBoundingClientRect(); open({x: r.left + 16, y: r.bottom}, it);
          }
        }, o);
        return () => ac.abort();
      },
    };
    for (const [k, v] of Object.entries(Object.getOwnPropertyDescriptors(api))) Object.defineProperty(pkg, k, {...v, enumerable: true});
    pkg.context = createContext(win, pkg);
    pkg.keys = createKeys(win, pkg);
    // Context changes alter which bindings are LIVE, not the registry: a separate 'live' event (no list rebuilds).
    pkg.context.addEventListener('change', () => pkg.keys.dispatchEvent(new win.Event('live')));
    pkg.motion = createMotion(win, doc);
    wreg.packages.set(doc, pkg);
    livePackages.add(pkg);

    // When a modal closes, bring the toast region back to <body>.
    layers.addEventListener('change', () => {
      if (toasts && toasts.parentNode !== doc.body && !(toasts.parentNode?.open)) {
        const open = toasts.matches(':popover-open'); if (open) toasts.hidePopover();
        doc.body.append(toasts); if (open && toasts.shadowRoot.querySelector('.list').children.length) toasts.showPopover();
      }
    });
    // Track the last popover invoker (composedPath: works for invokers inside shadow roots).
    const track = e => { const inv = e.composedPath()[0]?.closest?.('[popovertarget]'); if (inv) pkg.lastInvoker = inv; };
    doc.addEventListener('pointerdown', track, true);
    doc.addEventListener('keydown', track, true);

    if (opts.elements !== false) defineElements(pkg);
    if (opts.tooltips !== false) wireTooltips(pkg);
    return pkg;
  }

  function wireTooltips(pkg) {
    const doc = pkg.document, win = pkg.window;
    let tip = null, timer = 0, hideTimer = 0, warmUntil = 0, current = null, lastPointer = 'mouse';
    const get = () => { if (!tip) { tip = doc.createElement('x3ui-tooltip'); doc.body.append(tip); } return tip; };
    const findTarget = path => {
      for (const n of path) {
        if (!(n instanceof win.Element)) continue;
        if (n.hasAttribute('data-tip')) return n;
        if (n.matches('button[aria-label],a[aria-label]') && !n.textContent.trim()) return n;
      }
      return null;
    };
    const blocked = () => false;
    const show = (el, delay) => {
      clearTimeout(timer); clearTimeout(hideTimer);
      if (blocked()) return;
      timer = setTimeout(() => {
        current = el;
        const ks = el.getAttribute('aria-keyshortcuts');
        get().showFor(el, el.getAttribute('data-tip') || el.getAttribute('aria-label'), ks ? pkg.keys.formatAria(ks) : '');
      }, performance.now() < warmUntil ? 0 : delay);
    };
    const hide = () => { clearTimeout(timer); clearTimeout(hideTimer); if (current) warmUntil = performance.now() + 400; current = null; tip?.hide(); };
    doc.addEventListener('pointerdown', e => { lastPointer = e.pointerType; hide(); }, true);
    // Hover: per-event pointerType (an iPad with a trackpad gets tooltips). The tooltip
    // itself is hoverable (WCAG 1.4.13): moving onto it keeps it open.
    doc.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      const path = e.composedPath();
      if (tip && path.includes(tip)) { clearTimeout(hideTimer); return; }
      const t = findTarget(path);
      if (t && t !== current) show(t, 550);
      else if (!t && current) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 150); }
    });
    doc.addEventListener('focusin', e => { const t = findTarget(e.composedPath()); if (t && lastPointer !== 'touch' && t.matches(':focus-visible')) show(t, 250); else hide(); });
    doc.addEventListener('focusout', hide);
    doc.addEventListener('keydown', e => { if (e.key === 'Escape' && current) hide(); }, true);
    doc.addEventListener('scroll', hide, true);
  }

  /* ===================================================================== *
   * 10. SSR helpers (pure strings; storia Worker)                          *
   * ===================================================================== */
  const ssr = {
    /** First child of <head>: pins x3 below any later-declared app layer. Never removed. */
    orderStyle: ({nonce} = {}) => `<style data-x3ui-order${nonce ? ` nonce="${esc(nonce)}"` : ''}>${LAYERS}</style>`,
    /** norm + default tokens + base + anim: what install() would adopt. */
    styleText: () => `${NORM}${tokensCss()}${BASE}${animCss()}`,
    /** Everything x3 needs in <head>: order style first, x3 styles, optional prepaint. The app's
        own theme (`<style>${themeCss(seeds)}</style>`) goes after it. All of it just stays. */
    head({nonce, schemeKey} = {}) {
      const n = nonce ? ` nonce="${esc(nonce)}"` : '';
      return ssr.orderStyle({nonce}) + `<style data-x3ui${n}>${ssr.styleText()}</style>`
        + (schemeKey ? `<script${n}>${ssr.prepaint(schemeKey)}</script>` : '');
    },
    iconSvg,
    /** <link rel=modulepreload> for the shards a page will need (static path: iconSvg inlines anyway). */
    /** <link rel=modulepreload> for the shards a page will need: semantic keys through `sets`, or pins. */
    iconPreloads: (keys, {sets = [], base = '/node_modules/@3sln/ui/src/icons/'} = {}) => {
      const hrefs = new Set();
      for (const k of keys) { const r = resolveIcon(k, chainOf([].concat(sets).join(','))); if (r.shard) hrefs.add(`${base}${r.set.name}/${r.shard}.js`); }
      return [...hrefs].map(h => `<link rel="modulepreload" href="${esc(h)}">`).join('');
    },
    prepaint: (key = 'x3:scheme') => `try{var s=localStorage.getItem(${JSON.stringify(key)});if(s==='light'||s==='dark')document.documentElement.style.colorScheme=s}catch(e){}`,
  };

  const API = {VERSION, install, ssr, iconSvg, defineIcon, defineMotion,
    get iconNames() { return [...new Set([...Object.keys(SETS.get(DEFAULT_SET).glyphs), ...Object.keys(SETS.get(DEFAULT_SET).manifest)])]; },
    preloadIcons, registerIconShard, registerIconSet, registerMaterialRounded, iconStatus, _protoIconLoader: protoLoader, FONT, registryKey: REG};
  windowRegistry(window);
  window.X3UI = API;
})();

// The x3 sheets that are plain text (D004): `norm` and `base`, each opening with the full
// layer-order statement so any subset a shadow root adopts orders correctly. DOM-free, so the
// SSR entry emits exactly the strings install() constructs sheets from.
import {LAYERS, densityCss, tokensCss, hover, touch, componentCss} from './tokens.js';
import {animCss} from './motion.js';

// Custom-element hosts position only; their surfaces live on an inner part. The native-overlay
// rules below must not reach them (components style themselves).
const X3_HOSTS = 'x3-popover,x3-menu,x3-tooltip,x3-toasts';
// the hosts once their element is defined: before that (no script) a server-rendered `<x3-menu popover>` is a native popover
const DEFINED = `:is(${X3_HOSTS}):defined`;
// Menu items are light-DOM children: their rules live here, not in a ::slotted() rule that any outer
// author rule (the norm button reset included) would beat across the shadow boundary.
const M = ':where(x3-menu)', I = ':is(button,[role^=menuitem])';
// a status piece's neutral tone, declared on each piece (tones are custom properties, which inherit); a tone class after it replaces both
const NEUTRAL = '--x3-tone-soft:var(--x3-surface-2);--x3-tone-text:var(--x3-fg-muted);';
// the role classes with a ground (R), and with the lightest one (RP)
const R = '.x3-primary,.x3-secondary,.x3-quiet,.x3-danger,.x3-ghost', RP = R + ',.x3-plain';

// CSS comments, kept out of the shipped string:
//  Safari drops list semantics: add role=list where it matters (or use .x3-prose)
//  Keep the UA centring of native overlays (no-JS pages): "*{margin:0}" would pin them to (0,0).
const NORM = `@layer x3.norm{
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
  ol,ul,menu{list-style:none;}  img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle;}
  img,video{max-inline-size:100%;block-size:auto;}
  button,input,select,optgroup,textarea,::file-selector-button{font:inherit;letter-spacing:inherit;color:inherit;background:transparent;border-radius:0;}
  button,[role=button]{cursor:pointer;}
  :disabled{cursor:default;}
  textarea{resize:vertical;}
  ::placeholder{opacity:1;color:var(--x3-fg-subtle);}
  table{border-collapse:collapse;text-indent:0;}
  :where(dialog,[popover]):not(${DEFINED}){margin:auto;}
  }`;

// CSS comments, kept out of the shipped string:
//  Shortcut hints only where a keyboard-ish pointer exists (iPad + trackpad keeps them).
//  Links: styled in prose and when asked (Q2 default: prose only), not on every <a>.
//  Styling hooks are CLASSES (x3- prefix, one class per role); attributes only carry behaviour or state.
//  Buttons: native <button> or <a>, opt in with ONE role class: .x3-primary | .x3-secondary | .x3-quiet | .x3-danger | .x3-ghost (+ .x3-round). No wrapper element, no base class to forget.
//  .x3-ghost: tertiary, accent text with no ground and no border (none in forced colours either).
//  role=switch (a button or a checkbox): a track whose thumb is a gradient, so a checkbox needs no pseudo-element; a filled system-colour track in forced colours.
//  .x3-file-drop: a <label> whose file input covers it (invisible): a drop, a press or a key on it picks files without script; the visible choose control is the author's text.
//  An undefined <x3-icon> (before its element loads, or a server-rendered page) already takes its box.
//  Before its element is defined (no script), <x3-menu popover> is a native popover with the float surface, anchored to its invoker where CSS can.
//  Form controls without script: checkbox and radio are native (accent colour) at the control size, in a label row of the hit height; invalid
//  (aria-invalid or :user-invalid) is a danger border, or a danger ring on a box; a single select draws its own chevron (native in forced colours).
//  .x3-field: a label, a control, an optional .x3-hint and .x3-error line (the ssr helpers write it). .x3-choices: a fieldset of choice rows.
//  .x3-stepper and .x3-secret: a control with buttons the page kit shows (hidden without script). summary: a chevron that turns when open.
//  Status pieces (no script): .x3-badge, .x3-callout (icon, a body of words then actions, an optional dismiss), .x3-state (a content state),
//  native progress and meter (Chromium's meter bar sits between two grid lines at half height: grid-row 1/-1 fills it), .x3-meter (label,
//  value line, bar), .x3-segments with .x3-legend (parts of a total, as text), .x3-spinner; .x3-tone-* come after the pieces they recolour.
//  Role classes reset the UA button's border, block padding and font themselves, so they look the same in a shadow root without the norm sheet.
//  .x3-plain: the lightest role, plain muted text (no ground, no box) that underlines on hover; its ::after keeps the hit area.
//  Icon-only = labelled + a lone icon. Unlabelled icon buttons stay text-shaped (and fail review).
//  Fields: styled by default; intrinsic width (forms set their own).
//  Native dialog, styled directly (x3-dialog / ui.dialog only enhance it).
//  Open/close are CSS transitions (+ @starting-style), not keyframes: no keyframes sheet to share.
//  Sheet grip (ui.dialog adds it); the sheet's title (its first heading) in the popover sheet's head style.
//  Native popovers (SSR / no-JS menus): a float surface; anchored with CSS where supported.
//  Prose recipe: descriptions, markdown cards, manuscript. Not a utility class.
//  SSR icons: same look as <x3-icon> without JS.
//  Busy (aria-busy=true on a role class): dimmed with a progress cursor, still focusable; nothing moves; a dashed border in forced colours.
//  Role colours go through --x3-role-fg, so a role class on <a> keeps its colour (!important) against an app's element rule such as a{color}.
//  [hidden] lives in base, not norm: it holds with `norm: false` too.
//  Forced colors: boundaries and states that were drawn with shadow or tint.
//  Forced colors: the one primary action keeps a filled system-colour face; the other roles are outlined.
const BASE = sq => `@layer x3.base{
  ${densityCss()}
  [hidden]:not([hidden=until-found]){display:none!important}
  :where(:root,:host){accent-color:var(--x3-accent-graphic);scrollbar-color:var(--x3-line-strong) transparent;}
  ::selection{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);}
  :where(:focus-visible){outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset);}
  :where(kbd){display:inline-flex;align-items:center;min-inline-size:1.6em;justify-content:center;padding:0 .4em;
    font:var(--x3-weight-regular) .8em/1.6 var(--x3-font-sans);color:var(--x3-fg-muted);background:var(--x3-surface-2);
    border-radius:var(--x3-radius-1);box-shadow:inset 0 -1px 0 var(--x3-line);direction:ltr;}
  :where(hr){border-color:var(--x3-line);}
  :where([role^=menuitem]) kbd{margin-inline-start:auto;padding:0;background:none;box-shadow:none;font-size:var(--x3-text-xs);color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums}
  ${touch(':where(button,[role=menuitem]) kbd{display:none}', 'not (any-pointer:fine)', sq)}
  :is([role^=menuitem],${R}):dir(rtl)>kbd{margin-inline:0 auto;}
  :where(${R}) kbd{margin-inline-start:auto;font-weight:var(--x3-weight-regular);background:var(--x3-tint);color:inherit;box-shadow:none;opacity:.8}

  :where(.x3-prose a:not([class]),.x3-link){color:var(--x3-accent-text);text-decoration:underline;
    text-decoration-thickness:1px;text-underline-offset:.2em;text-decoration-color:var(--x3-underline);}

  :where(${RP}){position:relative;display:inline-flex;align-items:center;justify-content:center;
    gap:var(--x3-control-gap);min-block-size:var(--x3-control-h);padding:0 var(--x3-control-px);border:0;
    font-family:inherit;font-size:var(--x3-control-text);font-weight:var(--x3-weight-strong);line-height:1;white-space:nowrap;
    border-radius:var(--x3-radius-control);--x3-role-fg:var(--x3-fg);color:var(--x3-role-fg);background-color:var(--x3-surface-2);text-decoration:none;
    --x3-icon-size:var(--x3-icon-control);user-select:none;
    transition:background-color var(--x3-duration-2) var(--x3-ease-standard),scale var(--x3-duration-1) var(--x3-ease-standard),color var(--x3-duration-2);}
  :where(${RP})::after{content:"";position:absolute;
    inset:min(0px,calc((var(--x3-control-h) - var(--x3-hit)) / 2));}
  ${hover(`:where(${R}):where(:hover:not(:disabled)){background-image:linear-gradient(var(--x3-state-hover),var(--x3-state-hover));}:where(.x3-link):hover{text-decoration-color:currentColor;}`, sq)}
  :where(${R}):where(:active:not(:disabled)){background-image:linear-gradient(var(--x3-state-press),var(--x3-state-press));scale:calc(1 - .03 * var(--x3-motion-scale));}
  :where(.x3-primary){background-color:var(--x3-accent);--x3-role-fg:var(--x3-accent-ink);}
  :where(.x3-quiet,.x3-plain){background-color:transparent;--x3-role-fg:var(--x3-fg-muted);}
  :where(.x3-ghost){background-color:transparent;--x3-role-fg:var(--x3-accent-text);}
  :where(.x3-danger){background-color:var(--x3-danger);--x3-role-fg:var(--x3-danger-ink);}
  a:where(${RP}){color:var(--x3-role-fg)!important}
  :where(.x3-plain){padding:0 .25em;font:inherit;}
  ${hover(':where(.x3-primary:hover:not(:disabled)){background-color:var(--x3-accent-hover);background-image:none;}:where(.x3-quiet,.x3-plain):where(:hover){--x3-role-fg:var(--x3-fg);}:where(.x3-plain:hover){text-decoration:underline;}', sq)}
  :where(:is(${R})[aria-label]:has(>x3-icon:only-child,>svg.x3-icon:only-child)){inline-size:var(--x3-control-h);padding:0;}
  :where(.x3-round){border-radius:var(--x3-radius-full);}
  :where(:is(${R})[aria-pressed=true]){background-color:var(--x3-accent-soft);--x3-role-fg:var(--x3-accent-soft-ink);--x3-icon-fill:currentColor;}
  :where(:is(${RP}):is(:disabled,[aria-disabled=true])){opacity:.45;cursor:not-allowed;}
  :where(:is(${RP})[aria-busy=true]){opacity:.7;cursor:progress;}
  :where(.x3-tone-danger){color:var(--x3-danger-text);--x3-role-fg:var(--x3-danger-text);}

  :where([role=switch]:is(button,input)){appearance:none;position:relative;flex:none;inline-size:2.75rem;block-size:1.6rem;padding:0;
    border:1px solid var(--x3-line-strong);border-radius:999px;cursor:pointer;--x3-thumb:var(--x3-fg-muted);
    background:radial-gradient(circle closest-side,var(--x3-thumb) 95%,#0000) .15rem 50%/1.3rem 1.3rem no-repeat var(--x3-surface-3);
    transition:background-color var(--x3-duration-2) var(--x3-ease-standard),background-position var(--x3-duration-2) var(--x3-ease-standard);}
  :where(button[role=switch])::before{content:"";position:absolute;inset:-.6rem -.2rem;}
  :where([role=switch]:is([aria-checked=true],:checked)){background-color:var(--x3-accent);border-color:var(--x3-accent);--x3-thumb:var(--x3-accent-ink);background-position-x:calc(100% - .15rem);}
  :where([role=switch]:dir(rtl)){scale:-1 1;}
  :where([role=switch]:is(:disabled,[aria-disabled=true])){opacity:.45;cursor:not-allowed;}

  :where(.x3-file-drop){position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:var(--x3-space-2);
    min-block-size:6rem;padding:var(--x3-space-4);border:1px dashed var(--x3-line-strong);border-radius:var(--x3-radius-2);color:var(--x3-fg-muted);text-align:center;}
  :where(.x3-file-drop)>[type=file]{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;cursor:pointer;}
  :where(.x3-file-drop:has(>:focus-visible)){outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset);}
  ${hover(':where(.x3-file-drop:hover){border-color:var(--x3-accent);background:var(--x3-state-hover);}', sq)}
  :where(.x3-file-drop:has(>:disabled)){opacity:.45;}

  :where(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden],[type=button],[type=submit]),select,textarea){
    min-block-size:var(--x3-control-h);padding:0 calc(var(--x3-control-px) * .75);max-inline-size:100%;
    font-size:max(var(--x3-control-text),var(--x3-field-min-text,0px));color:var(--x3-fg);background:var(--x3-surface-1);
    border:1px solid var(--x3-line-strong);border-radius:var(--x3-radius-control);}
  :where(textarea){padding-block:.5em;line-height:var(--x3-leading-normal);}
  :where(input,select,textarea):focus-visible{outline-offset:0;border-color:var(--x3-focus);}
  :where(input,select,textarea):is([aria-invalid=true],:user-invalid){border-color:var(--x3-danger);}
  @media (pointer:coarse){:where(:root){--x3-field-min-text:16px;}}
  :where(select:not([multiple],[size])){appearance:none;padding-inline-end:2.25rem;background-repeat:no-repeat;background-size:.375rem .375rem;
    background-image:linear-gradient(45deg,#0000 calc(50% - .75px),var(--x3-fg-muted) 0 calc(50% + .75px),#0000 0),linear-gradient(-45deg,#0000 calc(50% - .75px),var(--x3-fg-muted) 0 calc(50% + .75px),#0000 0);
    background-position:right 1.125rem center,right .75rem center;}
  :where(select:not([multiple],[size])):dir(rtl){background-position:left .75rem center,left 1.125rem center;}
  :where(select:disabled,textarea:disabled,input:disabled:not([type=checkbox],[type=radio])){opacity:.45;cursor:not-allowed;}
  :where([type=checkbox]:not([role=switch]),[type=radio]){flex:none;inline-size:calc(1.125rem + .125rem * var(--x3-density));block-size:calc(1.125rem + .125rem * var(--x3-density));cursor:pointer;}
  :where([type=checkbox],[type=radio]):is([aria-invalid=true],:user-invalid){outline:2px solid var(--x3-danger);outline-offset:1px;}
  :where([role=switch]):is([aria-invalid=true],:user-invalid){border-color:var(--x3-danger);}
  :where(label:has(>[type=checkbox],>[type=radio])){display:inline-flex;align-items:center;gap:var(--x3-space-2);min-block-size:var(--x3-hit);cursor:pointer;}
  :where(label:has(>:disabled),fieldset:disabled label){color:var(--x3-fg-muted);cursor:not-allowed;}
  :where(fieldset){display:grid;gap:var(--x3-space-2);min-inline-size:0;}
  :where(legend){padding:0;margin-block-end:var(--x3-space-1);font-weight:var(--x3-weight-strong);}
  :where(.x3-field){display:grid;gap:var(--x3-space-1);justify-items:start;align-content:start;min-inline-size:0;}
  :where(.x3-field)>:where(label,legend){font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);}
  :where(.x3-choices){gap:0;}
  :where(.x3-choices) :where(label){font-size:var(--x3-control-text);font-weight:var(--x3-weight-regular);}
  :where(.x3-hint,.x3-error){display:block;font-size:var(--x3-text-sm);color:var(--x3-fg-muted);}
  :where(.x3-error){color:var(--x3-danger-text);}
  :where(.x3-stepper,.x3-secret){display:inline-flex;align-items:center;gap:var(--x3-space-1);max-inline-size:100%;}
  :where(.x3-stepper)>input{inline-size:6rem;text-align:center;}
  :where(.x3-stepper:has(>button:not([hidden])))>input{appearance:textfield;}
  :where(.x3-secret)>input{inline-size:min(20rem,100%);font-family:var(--x3-font-mono);}
  :where(.x3-toast){padding:var(--x3-space-2) var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-surface-2);}

  :where(.x3-badge){display:inline-flex;align-items:center;gap:.3em;min-block-size:1.6em;padding:0 .6em;border-radius:var(--x3-radius-full);
    font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong);line-height:1.2;white-space:nowrap;vertical-align:middle;--x3-icon-size:1.1em;
    ${NEUTRAL}background:var(--x3-tone-soft);color:var(--x3-tone-text);}
  :where(.x3-callout){display:flex;align-items:flex-start;gap:var(--x3-space-3);padding:var(--x3-space-3) var(--x3-space-4);
    border-radius:var(--x3-radius-card);${NEUTRAL}background:var(--x3-tone-soft);color:var(--x3-fg);}
  :where(.x3-callout)>:is(svg.x3-icon,x3-icon){color:var(--x3-tone-text);margin-block:.125em;}
  :where(.x3-callout)>div{flex:1;display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-2) var(--x3-space-4);min-inline-size:0;}
  :where(.x3-callout)>div>:first-child{flex:1 1 16rem;min-inline-size:0;}
  :where(.x3-callout) :where(.x3-secondary){background-color:var(--x3-surface-1);}
  :where(.x3-callout)>:is(button,form){flex:none;margin-block:calc((1.5em - var(--x3-control-h)) / 2);margin-inline-end:calc(var(--x3-space-2) * -1);}
  :where(.x3-state){display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--x3-space-2);
    padding:var(--x3-space-6) var(--x3-space-4);text-align:center;color:var(--x3-fg-muted);--x3-icon-size:1.5rem;}
  :where(.x3-state)>:is(svg.x3-icon,x3-icon,.x3-spinner){color:var(--x3-fg-subtle);font-size:1.5rem;}
  :where(.x3-state)>strong{color:var(--x3-fg);}
  :where(.x3-state)>p{max-inline-size:var(--x3-measure);}
  :where(.x3-state)>div{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--x3-space-2);margin-block-start:var(--x3-space-2);}

  :where(progress,meter,.x3-segments){appearance:none;display:block;inline-size:100%;block-size:.5rem;border:0;border-radius:var(--x3-radius-full);
    overflow:hidden;background:var(--x3-surface-3);--x3-tone-graphic:var(--x3-accent-progress);color:var(--x3-tone-graphic);
    --x3-meter-ok:var(--x3-accent-progress);--x3-meter-high:var(--x3-warning-text);--x3-meter-over:var(--x3-danger-text);}
  :where(progress)::-webkit-progress-bar{background:none;}
  :where(progress)::-webkit-progress-value{background:currentColor;border-radius:var(--x3-radius-full);}
  :where(progress)::-moz-progress-bar{background:currentColor;border-radius:var(--x3-radius-full);}
  :where(progress:indeterminate:not(.x3-spinner)){background:linear-gradient(currentColor 0 0) no-repeat var(--x3-surface-3);background-size:40% 100%;
    animation:x3-sweep 1.5s var(--x3-ease-move) infinite;}
  :where(progress:indeterminate:dir(rtl)){animation-direction:reverse;}
  :where(progress:indeterminate)::-moz-progress-bar{background:none;}
  :where(meter)::-webkit-meter-bar{grid-row:1/-1;border:0;border-radius:0;background:none;}
  :where(meter)::-webkit-meter-optimum-value{background:var(--x3-meter-ok);border-radius:var(--x3-radius-full);}
  :where(meter)::-webkit-meter-suboptimum-value{background:var(--x3-meter-high);border-radius:var(--x3-radius-full);}
  :where(meter)::-webkit-meter-even-less-good-value{background:var(--x3-meter-over);border-radius:var(--x3-radius-full);}
  :where(meter)::-moz-meter-bar{background:var(--x3-meter-ok);border-radius:var(--x3-radius-full);}
  :where(meter:-moz-meter-sub-optimum)::-moz-meter-bar{background:var(--x3-meter-high);}
  :where(meter:-moz-meter-sub-sub-optimum)::-moz-meter-bar{background:var(--x3-meter-over);}
  :where(.x3-segments){display:flex;gap:2px;}
  :where(.x3-segments)>*{flex:none;inline-size:var(--x3-share);background:var(--x3-part);}
  :where(.x3-segments,.x3-legend)>*{--x3-part:var(--x3-accent-progress);}
  :where(.x3-segments,.x3-legend)>:nth-child(3n+2){--x3-part:var(--x3-fg-subtle);}
  :where(.x3-segments,.x3-legend)>:nth-child(3n){--x3-part:var(--x3-fg);}
  :where(.x3-legend){display:flex;flex-wrap:wrap;gap:var(--x3-space-1) var(--x3-space-4);font-size:var(--x3-text-sm);color:var(--x3-fg-muted);}
  :where(.x3-legend)>*{display:inline-flex;align-items:center;gap:.4em;unicode-bidi:plaintext;}
  :where(.x3-legend)>::before{content:"";inline-size:.75em;block-size:.75em;border-radius:2px;background:var(--x3-part);}
  :where(.x3-meter){display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:var(--x3-space-1) var(--x3-space-3);min-inline-size:0;}
  :where(.x3-meter)>:first-child{font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);}
  :where(.x3-meter)>:nth-child(2){font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-variant-numeric:tabular-nums;unicode-bidi:plaintext;}
  :where(.x3-meter)>:nth-child(n+3){grid-column:1/-1;}
  :where(.x3-spinner){display:inline-block;flex:none;inline-size:1em;block-size:1em;padding:0;vertical-align:-.125em;border-radius:50%;
    border:max(2px,.125em) solid var(--x3-tint);border-block-start-color:currentColor;background:none;color:inherit;animation:x3-spin .8s linear infinite;}
  :where(.x3-spinner)::-webkit-progress-value{background:none;}
  :where(.x3-spinner)::-moz-progress-bar{background:none;}
  @keyframes x3-sweep{from{background-position:-70% 0}to{background-position:170% 0}}
  @keyframes x3-spin{to{rotate:1turn}}
  @keyframes x3-pulse{to{opacity:.35}}
  @media (prefers-reduced-motion:reduce){
    :where(progress:indeterminate:not(.x3-spinner)){background:repeating-linear-gradient(90deg,currentColor 0 .75rem,#0000 0 1.25rem) var(--x3-surface-3);}
    :where(progress:indeterminate,.x3-spinner){animation:x3-pulse 1.2s ease-in-out infinite alternate;}
  }
  :where(.x3-tone-info){--x3-tone-soft:var(--x3-info-soft);--x3-tone-text:var(--x3-info-text);--x3-tone-graphic:var(--x3-info-text);}
  :where(.x3-tone-success){--x3-tone-soft:var(--x3-success-soft);--x3-tone-text:var(--x3-success-text);--x3-tone-graphic:var(--x3-success-text);}
  :where(.x3-tone-warning){--x3-tone-soft:var(--x3-warning-soft);--x3-tone-text:var(--x3-warning-text);--x3-tone-graphic:var(--x3-warning-text);}
  :where(.x3-tone-attention){--x3-tone-soft:var(--x3-danger-soft);--x3-tone-text:var(--x3-danger-text);--x3-tone-graphic:var(--x3-danger-text);}
  :where(summary){display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:var(--x3-hit);cursor:pointer;list-style:none;}
  :where(summary)::-webkit-details-marker{display:none;}
  :where(summary)::before{content:"";flex:none;inline-size:.45em;block-size:.45em;margin-inline:.2em .1em;border:solid currentColor;border-width:0 1.5px 1.5px 0;
    rotate:-45deg;transition:rotate var(--x3-duration-2) var(--x3-ease-standard);}
  :where(summary:dir(rtl))::before{rotate:135deg;}
  :where(details[open]>summary)::before{rotate:45deg;}

  :where(dialog){inline-size:min(32rem,calc(100vw - 2rem));max-block-size:calc(100dvh - 2rem);padding:var(--x3-space-5);
    color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-dialog);
    box-shadow:var(--x3-elevation-modal),inset 0 1px 0 var(--x3-edge-light);overflow:auto;overscroll-behavior:contain;}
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

  :where(.x3-grip){display:none;min-block-size:2.75rem;margin:-1rem -1rem -1.25rem;touch-action:none;cursor:grab;inline-size:calc(100% + 2rem);padding:0 0 1.25rem;border:0;background:none;}
  :where(dialog[data-presentation=sheet]>.x3-grip){display:block;}
  :where(dialog[data-presentation=sheet]>.x3-grip+*) :where(h1,h2):first-child,:where(dialog[data-presentation=sheet]>.x3-grip+:is(h1,h2)){margin:0;font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);}
  :where(button,${X3_HOSTS}){-webkit-tap-highlight-color:transparent;}
  :where(.x3-grip)::before{content:"";display:block;inline-size:2.25rem;block-size:4px;border-radius:2px;background:var(--x3-line-strong);margin:0 auto;position:relative;inset-block-start:-.25rem;}

  :where([popover]:not(${DEFINED})){padding:var(--x3-space-1);color:var(--x3-fg);background:var(--x3-surface-float);
    border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);}
  @supports (position-area:block-end){
    :where([popover]:is(.x3-anchored,x3-menu):not(${DEFINED})){inset:auto;margin:6px 0;position-area:block-end span-inline-end;
      position-try-fallbacks:flip-block,flip-inline;}
  }

  :where(.x3-prose){line-height:var(--x3-leading-relaxed);max-inline-size:var(--x3-measure);}
  :where(.x3-prose) :where(p,ul,ol,blockquote,pre,figure,table){margin-block:0 1em;}
  :where(.x3-prose) :where(h1,h2,h3,h4){font-weight:var(--x3-weight-strong);line-height:var(--x3-leading-tight);letter-spacing:var(--x3-tracking-tight);margin-block:1.5em .5em;}
  :where(.x3-prose) :where(h1){font-size:var(--x3-text-2xl)} :where(.x3-prose) :where(h2){font-size:var(--x3-text-xl)}
  :where(.x3-prose) :where(h3){font-size:var(--x3-text-lg)} :where(.x3-prose) :where(ul){list-style:disc;padding-inline-start:1.4em}
  :where(.x3-prose) :where(ol){list-style:decimal;padding-inline-start:1.4em}
  :where(.x3-prose) :where(blockquote){padding-inline-start:1em;border-inline-start:3px solid var(--x3-line);color:var(--x3-fg-muted)}
  :where(.x3-prose) :where(code){padding:.1em .3em;border-radius:var(--x3-radius-1);background:var(--x3-surface-2);font-size:.9em}

  :where(svg.x3-icon,x3-icon:not(:defined)){display:inline-block;inline-size:var(--x3-icon-size,1.25em);block-size:var(--x3-icon-size,1.25em);
    vertical-align:-.25em;vertical-align:calc((1cap - var(--x3-icon-size,1.25em)) / 2);flex:none;fill:none;stroke:currentColor;
    stroke-width:calc(var(--x3-icon-stroke,1.5px) * var(--x3-icon-stroke-scale,1));stroke-linecap:round;stroke-linejoin:round;transform-origin:50% 50%;}
  :where(svg.x3-icon *){vector-effect:non-scaling-stroke;}
  :where(svg.x3-icon[data-paint=fill]){fill:currentColor;stroke:none;}
  :where(svg.x3-icon .solid){fill:var(--x3-icon-fill,none);}
  :where(svg.x3-icon .accent){stroke:var(--x3-icon-color-2,currentColor);}
  :where(.x3-sr-only){position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
  .x3-context{-webkit-touch-callout:none;}
  :where(.x3-pressing){background-color:var(--x3-state-press);}
  :where(.x3-lock){overflow:hidden;scrollbar-gutter:stable;}
  :where(dialog,[popover]) :where(.x3-secondary){background-color:var(--x3-state-press);}

  ${M}>${I}{display:flex;align-items:center;gap:var(--x3-space-3);inline-size:100%;min-block-size:var(--x3-row-h);padding:0 var(--x3-space-3);
    border-radius:calc(var(--x3-radius-float) - var(--x3-space-1));text-align:start;font-size:var(--x3-control-text);color:var(--x3-fg);
    --x3-icon-size:var(--x3-icon-control);--x3-icon-color:var(--x3-fg-muted);}
  ${M}>${I} small{display:block;font-size:var(--x3-text-xs);line-height:var(--x3-leading-tight);color:var(--x3-fg-muted);}
  ${M}>${I}:has(small){padding-block:var(--x3-space-2);}
  ${M}>.x3-tone-danger{color:var(--x3-danger-text);--x3-icon-color:currentColor;}
  ${M}>${I}:is(:focus-visible,[aria-expanded=true]){background:var(--x3-state-hover);outline-offset:-2px;}
  ${hover(`${M}>${I}:hover{background:var(--x3-state-hover);outline-style:none;}`, sq)}
  ${M}>:is(:disabled,[aria-disabled=true]){color:var(--x3-fg-subtle);--x3-icon-color:currentColor;cursor:default;}
  ${M}>[aria-checked]::before,:where(x3-menu:has(x3-icon)>${I}:not(:has(x3-icon)))::before{content:"";inline-size:var(--x3-icon-size);flex:none;text-align:center;}
  ${M}>[aria-checked=true]::before{content:"\\2713";content:"\\2713"/"";}
  ${M}>[aria-haspopup=menu]::after{content:"\\203A";content:"\\203A"/"";margin-inline-start:auto;}
  ${M}>[aria-haspopup=menu]:has(+x3-menu:state(flip))::after{content:"\\2039"/"";}
  ${M}>hr{margin:var(--x3-space-1) var(--x3-space-3);}
  ${M}>[role=presentation]{padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-1);font-size:var(--x3-text-xs);
    color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);letter-spacing:var(--x3-tracking-caps);text-transform:uppercase;}
  :where(x3-menu:state(sheet))>${I}{min-block-size:3rem;padding-inline:var(--x3-space-4);font-size:var(--x3-text-md);}
  :where(x3-menu[grid])::part(surface){display:flex;flex-wrap:wrap;align-content:start;gap:2px}
  :where(x3-menu[grid])>*{flex-basis:100%}
  :where(x3-menu[grid])>${I}{flex:none;justify-content:center;inline-size:2.75rem;min-block-size:2.75rem;padding:0;font-size:var(--x3-text-xl)}
  :where(x3-menu[grid])>${I}::before{content:none}
  :where(x3-menu[grid])>[aria-checked=true]{background:var(--x3-accent-soft)}
  @media (forced-colors:active){:where(x3-menu[grid])>[aria-checked=true]{border:2px solid Highlight}}

  @media (forced-colors:active){
    :where(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger){border:1px solid ButtonText;}
    :where(.x3-plain){--x3-role-fg:LinkText;}
    :where(.x3-primary){forced-color-adjust:none;background:ButtonText;--x3-role-fg:ButtonFace}
    :where(.x3-primary:focus-visible){outline-color:Highlight}
    :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)[aria-busy=true]){border-style:dashed;}
    :where([role=switch]){forced-color-adjust:none;border-color:ButtonText;background-color:Canvas;--x3-thumb:ButtonText;}
    :where([role=switch]:is([aria-checked=true],:checked)){border-color:Highlight;background-color:Highlight;--x3-thumb:HighlightText;}
    :where(select:not([multiple],[size])){appearance:auto;background-image:none;padding-inline-end:0;}
    :where(input,select,textarea):is([aria-invalid=true],:user-invalid){border-width:2px;}
    :where(.x3-toast,.x3-badge,.x3-callout){border:1px solid CanvasText;}
    :where(progress,meter,.x3-segments){forced-color-adjust:none;background:Canvas;outline:1px solid CanvasText;color:CanvasText;
      --x3-meter-ok:CanvasText;--x3-meter-high:CanvasText;--x3-meter-over:CanvasText;}
    :where(.x3-segments,.x3-legend)>*{forced-color-adjust:none;--x3-part:CanvasText;}
    :where(.x3-spinner){forced-color-adjust:none;outline:0;background:none;border-color:GrayText;border-block-start-color:CanvasText;}
    :where([aria-pressed=true],[aria-current]:not([aria-current=false]),[aria-checked=true]:not([role=switch]),[aria-selected=true]){
      forced-color-adjust:none!important;background:Highlight!important;color:HighlightText!important;}
    :where(dialog,[popover]:not(${DEFINED})){border:1px solid CanvasText;}
    :where(.x3-grip)::before{background:CanvasText;}
    ${M}>${I}[aria-expanded=true]:not(:focus-visible){outline:1px dashed CanvasText;outline-offset:-2px;}
    ${M}>:is(:disabled,[aria-disabled=true]){color:GrayText;}
  }
  }`;

/** Tailwind-preflight-like reset (layer `x3.norm`), keeping the UA centring of native overlays. */
export const normCss = () => LAYERS + NORM;

/** Native-element styling and the `.x3-*` role classes (layer `x3.base`), plus the density-derived sizes. */
export const baseCss = () => LAYERS + BASE(undefined);
/** The base text for a server (`ssr`): no style queries, since it may reach any engine (tokens.js `hover`). */
export const serverBaseCss = () => LAYERS + BASE(null);

export {componentCss};

/** What install() adopts into a document, as one string for a server: norm, default tokens, base (its server form), anim. */
export const styleText = () => normCss() + tokensCss() + serverBaseCss() + animCss({prelude: LAYERS});

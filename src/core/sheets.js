// The x3 sheets that are plain text (D004, D611): `norm` and the base layer's granular sheets, each opening with the
// full layer-order statement so any subset a shadow root adopts orders correctly. DOM-free, so the
// SSR entry emits exactly the strings install() constructs sheets from.
import {LAYERS, densityCss, tokensCss, hover, touch} from './tokens.js';
import {anim} from './motion.js';
import {sheet} from './sheet.js';

// Custom-element hosts position only; their surfaces live on an inner part. The native-overlay
// rules below must not reach them (components style themselves).
const X3_HOSTS = 'x3-popover,x3-menu,x3-tooltip,x3-toasts';
// the hosts once their element is defined: before that (no script) a server-rendered `<x3-menu popover>` is a native popover
const DEFINED = `:is(${X3_HOSTS}):defined`;
// a base sheet's rules, in the x3.base layer
const base = rules => `@layer x3.base{${rules}}`;
const M = ':where(x3-menu)', I = ':is(button,[role^=menuitem])';
// the role classes with a ground (R), and with the lightest one (RP)
const R = '.x3-primary,.x3-secondary,.x3-quiet,.x3-danger,.x3-ghost', RP = R + ',.x3-plain';

// CSS comments, kept out of the shipped string:
//  Safari drops list semantics: add role=list where it matters (or use .x3-prose)
//  text-wrap:pretty: never where one writes (nor where one could: a text whose contenteditable goes on and off must not break its lines elsewhere), nor in WebKit (`-apple-system-body` is its own), which can crash on such a paragraph.
//  Keep the UA centring of native overlays (no-JS pages): "*{margin:0}" would pin them to (0,0).
const NORM = `@layer x3.norm{
  *,::before,::after,::backdrop{box-sizing:border-box;margin:0;padding:0;border:0 solid;}
  html,:host{line-height:var(--x3-leading-normal,1.5);-webkit-text-size-adjust:100%;tab-size:4;
    font-family:var(--x3-font-ui);-webkit-tap-highlight-color:transparent;}
  html{background:var(--x3-bg);color:var(--x3-fg);}
  body{min-block-size:100dvh;-webkit-font-smoothing:antialiased;}
  hr{block-size:0;color:inherit;border-top-width:1px;}
  h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit;text-wrap:balance;}
  @supports not (font:-apple-system-body){p:read-only:not([contenteditable],[contenteditable] *){text-wrap:pretty;}}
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

// The base layer is granular (D612): one sheet per concern, so a shadow root adopts only the sheets for what it renders.
// Each is `x3.base` rules, a `sheet` (sheet.js); in a document they all apply, in SHEETS order, which keeps their cascade.
// CSS comments, kept out of the shipped string:
//  Styling hooks are CLASSES (x3- prefix, one class per role); attributes only carry behaviour or state.
//  page: the document's own defaults (the accent and scrollbar colours inherit into shadow roots; a rule, a page that is locked while a sheet is open).
//  states: the selection colour, and in forced colours the system-colour mark of pressed, current, checked and selected.
//  kbd: shortcut hints only where a keyboard-ish pointer exists (iPad + trackpad keeps them).
//  prose: links styled in prose and when asked (.x3-link), not on every <a>. The prose recipe: descriptions, markdown cards, manuscript. Not a utility class.
//  buttons: native <button> or <a>, opt in with ONE role class: .x3-primary | .x3-secondary | .x3-quiet | .x3-danger | .x3-ghost | .x3-plain (+ .x3-round).
//   No wrapper element, no base class to forget. .x3-ghost: tertiary, accent text with no ground and no border (none in forced colours either).
//   .x3-plain: the lightest role, plain muted text (no ground, no box) that underlines on hover; its ::after keeps the hit area.
//   Role classes reset the UA button's border, block padding and font themselves, so they look the same in a shadow root without the norm sheet.
//   Words break onto a second line only where the button would be wider than its container (large text on a phone); not in a table's cell.
//   Icon-only = labelled + a lone icon; a rule cannot see bare text beside the icon, so what is in it is the minimum width; an app that sets a size gets it. Unlabelled icon buttons stay text-shaped (and fail review).
//   Busy (aria-busy=true on a role class): dimmed with a progress cursor, still focusable; nothing moves; a dashed border in forced colours.
//   Role colours go through --x3-role-fg, so a role class on <a> keeps its colour (!important) against an app's element rule such as a{color}.
//   Forced colors: the one primary action keeps a filled system-colour face; the other roles are outlined.
//  switches: role=switch (a button or a checkbox): a track whose thumb is a gradient, so a checkbox needs no pseudo-element; a filled system-colour track in forced colours.
//  fileDrop: a <label> whose file input covers it (invisible): a drop, a press or a key on it picks files without script; the visible choose control is the author's text.
//  fields: styled by default; intrinsic width (forms set their own). Without script, checkbox and radio are native (accent colour) at the control size, in a
//   label row of the hit height; invalid (aria-invalid or :user-invalid) is a danger border, or a danger ring on a box; a single select draws its own
//   chevron (native in forced colours). .x3-field: a label, a control, an optional .x3-hint and .x3-error line (the ssr helpers write it). .x3-choices: a
//   fieldset of choice rows. .x3-stepper and .x3-secret: a control with buttons the page kit shows (hidden without script).
//  details: summary, a chevron that turns when open.
//  surfaces: the native dialog, styled directly (x3-dialog / ui.dialog only enhance it); open/close are CSS transitions (+ @starting-style), not keyframes.
//   Native popovers (SSR / no-JS menus): a float surface, anchored with CSS where supported; before its element is defined (no script),
//   <x3-menu popover> is one. The server's notice (.x3-toast).
//  grip: the sheet grip (ui.dialog adds it; the popover's is in its shadow root); a sheet's title (its first heading) in the popover sheet's head style.
//  icons: SSR icons, the same look as <x3-icon> without JS; an undefined <x3-icon> (before its element loads, or a server-rendered page) already takes its box.
//  hidden: [hidden] in the base layer, not norm, so it holds without the reset; .x3-sr-only after the role classes, so it beats their display.
//  menu: menu items are light-DOM children of <x3-menu>: their rules are for the tree the menu is in, not in a ::slotted() rule that any outer
//   author rule (the norm button reset included) would beat across the shadow boundary. A list's long-press (.x3-context, .x3-pressing).
const DENSITY = () => base(densityCss());
export const density = /* @__PURE__ */ sheet(() => DENSITY());
const PAGE = () => base(`:where(:root){accent-color:var(--x3-accent-graphic);scrollbar-color:var(--x3-line-strong) transparent;}
  :where(hr){border-color:var(--x3-line);}
  :where(.x3-lock){overflow:hidden;}
  :where(.x3-lock.x3-bar){scrollbar-gutter:stable;}`);
export const page = /* @__PURE__ */ sheet(() => PAGE());
const STATES = () => base(`::selection{background:var(--x3-selection);color:var(--x3-fg);}
  @media (forced-colors:active){:where([aria-pressed=true],[aria-current]:not([aria-current=false]),[aria-checked=true]:not([role=switch]),[aria-selected=true]){
    forced-color-adjust:none!important;background:Highlight!important;color:HighlightText!important;}}`);
export const states = /* @__PURE__ */ sheet(() => STATES());
const FOCUS = () => base(`:where(:focus-visible){outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset);}`);
export const focus = /* @__PURE__ */ sheet(() => FOCUS());
const KBD = sq => base(`:where(kbd){display:inline-flex;align-items:center;min-inline-size:1.6em;justify-content:center;padding:0 .4em;
    font:var(--x3-weight-regular) .8em/1.6 var(--x3-font-sans);color:var(--x3-fg-muted);background:var(--x3-surface-2);
    border-radius:var(--x3-radius-1);box-shadow:inset 0 -1px 0 var(--x3-line);direction:ltr;}
  :where([role^=menuitem]) kbd{margin-inline-start:auto;padding:0;background:none;box-shadow:none;font-size:var(--x3-text-xs);color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums}
  ${touch(':where(button,[role=menuitem]) kbd{display:none}', 'not (any-pointer:fine)', sq)}
  :is([role^=menuitem],${R}):dir(rtl)>kbd{margin-inline:0 auto;}
  :where(${R}) kbd{margin-inline-start:auto;font-weight:var(--x3-weight-regular);background:var(--x3-tint);color:inherit;box-shadow:none;opacity:.8}`);
export const kbd = /* @__PURE__ */ sheet(() => KBD());
const PROSE = sq => base(`:where(.x3-prose a:not([class]),.x3-link){color:var(--x3-accent-text);text-decoration:underline;
    text-decoration-thickness:1px;text-underline-offset:.2em;text-decoration-color:var(--x3-underline);}
  ${hover(':where(.x3-link):hover{text-decoration-color:currentColor;}', sq)}
  :where(.x3-prose){line-height:var(--x3-leading-relaxed);max-inline-size:var(--x3-measure);}
  :where(.x3-prose) :where(p,ul,ol,blockquote,pre,figure,table){margin-block:0 1em;}
  :where(.x3-prose) :where(h1,h2,h3,h4){font-weight:var(--x3-weight-strong);line-height:var(--x3-leading-tight);letter-spacing:var(--x3-tracking-tight);margin-block:1.5em .5em;}
  :where(.x3-prose) :where(h1){font-size:var(--x3-text-2xl)} :where(.x3-prose) :where(h2){font-size:var(--x3-text-xl)}
  :where(.x3-prose) :where(h3){font-size:var(--x3-text-lg)} :where(.x3-prose) :where(ul){list-style:disc;padding-inline-start:1.4em}
  :where(.x3-prose) :where(ol){list-style:decimal;padding-inline-start:1.4em}
  :where(.x3-prose) :where(blockquote){padding-inline-start:1em;border-inline-start:3px solid var(--x3-line);color:var(--x3-fg-muted)}
  :where(.x3-prose) :where(code){padding:.1em .3em;border-radius:var(--x3-radius-1);background:var(--x3-surface-2);font-size:.9em}`);
export const prose = /* @__PURE__ */ sheet(() => PROSE());
const BUTTONS = sq => base(`:where(${RP}){position:relative;display:inline-flex;align-items:center;justify-content:center;
    gap:var(--x3-control-gap);min-block-size:var(--x3-control-h);padding:.25em var(--x3-control-px);border:0;
    flex-shrink:0;max-inline-size:100%;text-align:center;white-space:normal;
    font-family:inherit;font-size:var(--x3-control-text);font-weight:var(--x3-weight-strong);line-height:var(--x3-leading-tight);
    border-radius:var(--x3-radius-control);--x3-role-fg:var(--x3-fg);color:var(--x3-role-fg);background-color:var(--x3-surface-2);text-decoration:none;
    --x3-icon-size:var(--x3-icon-control);user-select:none;
    transition:background-color var(--x3-duration-2) var(--x3-ease-standard),scale var(--x3-duration-1) var(--x3-ease-standard),color var(--x3-duration-2);}
  :where(${RP})::after{content:"";position:absolute;
    inset:min(0px,calc((var(--x3-control-h) - var(--x3-hit)) / 2));}
  ${hover(`:where(${R}):where(:hover:not(:disabled)){background-image:linear-gradient(var(--x3-state-hover),var(--x3-state-hover));}`, sq)}
  :where(${R}):where(:active:not(:disabled)){background-image:linear-gradient(var(--x3-state-press),var(--x3-state-press));scale:calc(1 - .03 * var(--x3-motion-scale));}
  :where(.x3-primary){background-color:var(--x3-accent);--x3-role-fg:var(--x3-accent-ink);}
  :where(.x3-quiet,.x3-plain){background-color:transparent;--x3-role-fg:var(--x3-fg-muted);}
  :where(.x3-ghost){background-color:transparent;--x3-role-fg:var(--x3-accent-text);}
  :where(.x3-danger){background-color:var(--x3-danger);--x3-role-fg:var(--x3-danger-ink);}
  a:where(${RP}){color:var(--x3-role-fg)!important}
  :where(.x3-plain){padding:0 .25em;font:inherit;}
  ${hover(':where(.x3-primary:hover:not(:disabled)){background-color:var(--x3-accent-hover);background-image:none;}:where(.x3-quiet,.x3-plain):where(:hover){--x3-role-fg:var(--x3-fg);}:where(.x3-plain:hover){text-decoration:underline;}', sq)}
  :where(:is(${R})[aria-label]:has(>x3-icon:only-child,>svg.x3-icon:only-child)){inline-size:var(--x3-control-h);min-inline-size:fit-content;padding:0 .25rem;}
  :where(td,th) :where(${RP}){white-space:nowrap;}
  :where(.x3-round){border-radius:var(--x3-radius-full);}
  :where(:is(${R})[aria-pressed=true]){background-color:var(--x3-accent-soft);--x3-role-fg:var(--x3-accent-soft-ink);--x3-icon-fill:currentColor;}
  :where(:is(${RP}):is(:disabled,[aria-disabled=true])){opacity:.45;cursor:not-allowed;}
  :where(:is(${RP})[aria-busy=true]){opacity:.7;cursor:progress;}
  :where(.x3-tone-danger){color:var(--x3-danger-text);--x3-role-fg:var(--x3-danger-text);}
  :where(button,${X3_HOSTS}){-webkit-tap-highlight-color:transparent;}
  :where(dialog,[popover]) :where(.x3-secondary){background-color:var(--x3-state-press);}
  @media (forced-colors:active){
    :where(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger){border:1px solid ButtonText;}
    :where(.x3-plain){--x3-role-fg:LinkText;}
    :where(.x3-primary){forced-color-adjust:none;background:ButtonText;--x3-role-fg:ButtonFace}
    :where(.x3-primary:focus-visible){outline-color:Highlight}
    :where(:is(.x3-primary,.x3-secondary,.x3-quiet,.x3-danger)[aria-busy=true]){border-style:dashed;}
  }`);
export const buttons = /* @__PURE__ */ sheet(() => BUTTONS());
const SWITCHES = () => base(`:where([role=switch]:is(button,input)){appearance:none;position:relative;flex:none;inline-size:2.75rem;block-size:1.6rem;padding:0;
    border:1px solid var(--x3-line-strong);border-radius:999px;cursor:pointer;--x3-thumb:var(--x3-fg-muted);
    background:radial-gradient(circle closest-side,var(--x3-thumb) 95%,#0000) .15rem 50%/1.3rem 1.3rem no-repeat var(--x3-surface-3);
    transition:background-color var(--x3-duration-2) var(--x3-ease-standard),background-position var(--x3-duration-2) var(--x3-ease-standard);}
  :where(button[role=switch])::before{content:"";position:absolute;inset:-.6rem -.2rem;}
  :where([role=switch]:is([aria-checked=true],:checked)){background-color:var(--x3-accent);border-color:var(--x3-accent);--x3-thumb:var(--x3-accent-ink);background-position-x:calc(100% - .15rem);}
  :where([role=switch]:dir(rtl)){scale:-1 1;}
  :where([role=switch]:is(:disabled,[aria-disabled=true])){opacity:.45;cursor:not-allowed;}
  :where([role=switch]):is([aria-invalid=true],:user-invalid){border-color:var(--x3-danger);}
  @media (forced-colors:active){
    :where([role=switch]){forced-color-adjust:none;border-color:ButtonText;background-color:Canvas;--x3-thumb:ButtonText;}
    :where([role=switch]:is([aria-checked=true],:checked)){border-color:Highlight;background-color:Highlight;--x3-thumb:HighlightText;}
  }`);
export const switches = /* @__PURE__ */ sheet(() => SWITCHES());
const FILE_DROP = sq => base(`:where(.x3-file-drop){position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:var(--x3-space-2);
    min-block-size:6rem;padding:var(--x3-space-4);border:1px dashed var(--x3-line-strong);border-radius:var(--x3-radius-2);color:var(--x3-fg-muted);text-align:center;}
  :where(.x3-file-drop)>[type=file]{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;cursor:pointer;}
  :where(.x3-file-drop:has(>:focus-visible)){outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset);}
  ${hover(':where(.x3-file-drop:hover){border-color:var(--x3-accent);background:var(--x3-state-hover);}', sq)}
  :where(.x3-file-drop:has(>:disabled)){opacity:.45;}`);
export const fileDrop = /* @__PURE__ */ sheet(() => FILE_DROP());
const FIELDS = () => base(`:where(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden],[type=button],[type=submit]),select,textarea){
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
  :where(input[readonly],textarea[readonly]){background:none;border-style:dashed;}
  :where([type=checkbox]:not([role=switch]),[type=radio]){flex:none;inline-size:calc(1.125rem + .125rem * var(--x3-density));block-size:calc(1.125rem + .125rem * var(--x3-density));cursor:pointer;}
  :where([type=checkbox],[type=radio]):is([aria-invalid=true],:user-invalid){outline:2px solid var(--x3-danger);outline-offset:1px;}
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
  @media (forced-colors:active){
    :where(select:not([multiple],[size])){appearance:auto;background-image:none;padding-inline-end:0;}
    :where(input,select,textarea):is([aria-invalid=true],:user-invalid){border-width:2px;}
  }`);
export const fields = /* @__PURE__ */ sheet(() => FIELDS());
const DETAILS = () => base(`:where(summary){display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:var(--x3-hit);cursor:pointer;list-style:none;}
  :where(summary)::-webkit-details-marker{display:none;}
  :where(summary)::before{content:"";flex:none;inline-size:.45em;block-size:.45em;margin-inline:.2em .1em;border:solid currentColor;border-width:0 1.5px 1.5px 0;
    rotate:-45deg;transition:rotate var(--x3-duration-2) var(--x3-ease-standard);}
  :where(summary:dir(rtl))::before{rotate:135deg;}
  :where(details[open]>summary)::before{rotate:45deg;}`);
export const details = /* @__PURE__ */ sheet(() => DETAILS());
const SURFACES = () => base(`:where(.x3-toast){padding:var(--x3-space-2) var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-surface-2);}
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
  :where(dialog[data-presentation=sheet]){margin:auto 0 var(--x3-keyboard-inset);inline-size:100%;max-inline-size:none;max-block-size:calc(100dvh - var(--x3-keyboard-inset) - 2rem);
    border-radius:var(--x3-radius-sheet) var(--x3-radius-sheet) 0 0;padding:var(--x3-space-4) var(--x3-space-4) calc(var(--x3-space-4) + var(--x3-inset-bottom));}
  :where(dialog[data-presentation=sheet])::backdrop{background:linear-gradient(var(--x3-surface-float),var(--x3-surface-float)) bottom/100% var(--x3-keyboard-inset) no-repeat var(--x3-scrim);}
  :where(dialog[data-presentation=sheet]){translate:0 calc(var(--x3-motion-scale) * 100%)}
  :where(dialog[data-presentation=sheet][open]){translate:0 0}
  @starting-style{:where(dialog[data-presentation=sheet][open]){translate:0 calc(var(--x3-motion-scale) * 100%)}}
  :where([popover]:not(${DEFINED})){padding:var(--x3-space-1);color:var(--x3-fg);background:var(--x3-surface-float);
    border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);}
  @supports (position-area:block-end){
    :where([popover]:is(.x3-anchored,x3-menu):not(${DEFINED})){inset:auto;margin:6px 0;position-area:block-end span-inline-end;
      position-try-fallbacks:flip-block,flip-inline;}
  }
  @media (forced-colors:active){
    :where(.x3-toast){border:1px solid CanvasText;}
    :where(dialog,[popover]:not(${DEFINED})){border:1px solid CanvasText;}
  }`);
export const surfaces = /* @__PURE__ */ sheet(() => SURFACES());
const GRIP = () => base(`:where(.x3-grip){display:none;min-block-size:2.75rem;margin:-1rem -1rem -1.25rem;touch-action:none;cursor:grab;inline-size:calc(100% + 2rem);padding:0 0 1.25rem;border:0;background:none;}
  :where(dialog[data-presentation=sheet]>.x3-grip){display:flow-root;}
  :where(dialog[data-presentation=sheet]>.x3-grip+*) :where(h1,h2):first-child,:where(dialog[data-presentation=sheet]>.x3-grip+:is(h1,h2)){margin:0;font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);}
  :where(.x3-grip)::before{content:"";display:block;inline-size:2.25rem;block-size:4px;border-radius:2px;background:var(--x3-line-strong);margin:6px auto 0;}
  @media (forced-colors:active){:where(.x3-grip)::before{background:CanvasText;}}`);
export const grip = /* @__PURE__ */ sheet(() => GRIP());
const ICONS = () => base(`:where(svg.x3-icon,x3-icon:not(:defined)){display:inline-block;inline-size:var(--x3-icon-size,1.25em);block-size:var(--x3-icon-size,1.25em);
    vertical-align:-.25em;vertical-align:calc((1cap - var(--x3-icon-size,1.25em)) / 2);flex:none;fill:none;stroke:currentColor;
    stroke-width:calc(var(--x3-icon-stroke,1.5px) * var(--x3-icon-stroke-scale,1));stroke-linecap:round;stroke-linejoin:round;transform-origin:50% 50%;}
  :where(svg.x3-icon *){vector-effect:non-scaling-stroke;}
  :where(svg.x3-icon[data-paint=fill]){fill:currentColor;stroke:none;}
  :where(svg.x3-icon .solid){fill:var(--x3-icon-fill,none);}
  :where(svg.x3-icon .accent){stroke:var(--x3-icon-color-2,currentColor);}`);
export const icons = /* @__PURE__ */ sheet(() => ICONS());
const HIDDEN = () => base(`[hidden]:not([hidden=until-found]){display:none!important}
  :where(.x3-sr-only){position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}`);
export const hidden = /* @__PURE__ */ sheet(() => HIDDEN());
const MENU = sq => base(`.x3-context{-webkit-touch-callout:none;}
  :where(.x3-pressing){background-color:var(--x3-state-press);}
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
  ${M}>hr{margin:var(--x3-space-1) var(--x3-space-3);border-color:var(--x3-line);}
  ${M}>[role=presentation]{padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-1);font-size:var(--x3-text-xs);
    color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);letter-spacing:var(--x3-tracking-caps);text-transform:uppercase;}
  :where(x3-menu:state(sheet))>${I}{min-block-size:3rem;padding-inline:var(--x3-space-4);font-size:var(--x3-text-md);}
  :where(x3-menu[grid])::part(surface){display:flex;flex-wrap:wrap;align-content:start;gap:2px}
  :where(x3-menu[grid])>*{flex-basis:100%}
  :where(x3-menu[grid])>${I}{flex:none;justify-content:center;inline-size:2.75rem;min-block-size:2.75rem;padding:0;font-size:var(--x3-text-xl)}
  :where(x3-menu[grid])>${I}::before{content:none}
  :where(x3-menu[grid])>[aria-checked=true]{background:var(--x3-accent-soft)}
  @media (forced-colors:active){
    :where(x3-menu[grid])>[aria-checked=true]{border:2px solid Highlight}
    ${M}>${I}[aria-expanded=true]:not(:focus-visible){outline:1px dashed CanvasText;outline-offset:-2px;}
    ${M}>:is(:disabled,[aria-disabled=true]){color:GrayText;}
  }`);
export const menu = /* @__PURE__ */ sheet(() => MENU());

/** Tailwind-preflight-like reset (layer `x3.norm`), keeping the UA centring of native overlays. */
export const norm = /* @__PURE__ */ sheet(NORM);

/** Core's sheets for a page, in the order they cascade: install()'s default `sheets` (a shadow root adopts the ones it renders, in this order). */
export const SHEETS = /* @__PURE__ */ Object.freeze([norm, density, page, states, focus, kbd, prose, buttons, switches, fileDrop, fields, details, surfaces, grip, icons, hidden, menu]);

// each base sheet's text from the same source, with `sq` null: the server form, with no style queries (it may reach any engine)
const SERVER = [DENSITY, PAGE, STATES, FOCUS, KBD, PROSE, BUTTONS, SWITCHES, FILE_DROP, FIELDS, DETAILS, SURFACES, GRIP, ICONS, HIDDEN, MENU];

/**
 * What install() adopts into a document, as one string for a server: default tokens, core's sheets (`norm.css`, then each
 * base sheet's server form, in SHEETS order), anim.
 */
export const styleText = () => tokensCss() + norm.css + SERVER.map(f => LAYERS + f(null)).join('') + anim.css;

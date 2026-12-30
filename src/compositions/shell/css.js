// The classic shell's stylesheet, DOM-free: one text for `<x3-shell>` (adopted into its root), `ssr.styleText({shell: true})`
// and in-page tabs. In the base layer. The layout follows the shell's own width (a container query), never the device:
// below 40rem a bottom bar, from 40rem a rail, from 64rem a sidebar with labels beside the icons. `[data-nook=on]` (the nook
// frame around it is on) hides the navigation: the nook holds it. `[data-nav=off]` hides it for a page that asks. Everything sits inside the safe area (`--x3-inset-*`).
// The header and `main` share one page column: `--x3-shell-page-max-inline-size` (a length; unset, no cap) caps it and
// centres it, as their inline padding (at least the shell's own padding and the safe area), so the two always line up.
//   x3-shell > .x3-shell-skip, nav.x3-shell-nav > ul > li > a (destinations; the last li is the nook's More or the bar's
//   overflow disclosure), header.x3-shell-head (Back, h1, "⋯" .x3-shell-actions), then main (the app's page, all of it).
import {LAYERS, hover} from '../../core/tokens.js';

const S = ':where(x3-shell)', N = `${S}>:where(nav)`, M = `${S}>:where(main)`, H = ':where(.x3-shell-head)', P = `${S}>:where(.x3-shell-head,main)`;
const L = `${N} :where(a,button,summary)`; // a destination, More, the overflow's summary
const PILL = ':where(x3-icon,svg.x3-icon)';
const B = `${S}>:where(.x3-shell-brand)`; // the app's name or mark, over the top of the rail or the sidebar
const BTN = `${H}>:where(a,button)`; // Back and "⋯"

/** The shell sheet's text: the layer order, then its rules in `x3.base`. `sq`: whether style queries parse (null: the server form). */
export const shellCss = sq => `${LAYERS}@layer x3.base{
${S}{display:grid;grid-template:auto 1fr auto/auto minmax(0,1fr);min-block-size:100dvh;container:x3-shell/inline-size;position:relative;
  --x3sh-s:var(--x3-inset-left);--x3sh-e:var(--x3-inset-right);--x3sh-pad:var(--x3-space-4)}
${S}:dir(rtl){--x3sh-s:var(--x3-inset-right);--x3sh-e:var(--x3-inset-left)}
:where(.x3-shell-skip){position:absolute;z-index:calc(var(--x3-z-sticky) + 1);inset-block-start:calc(var(--x3-inset-top) + var(--x3-space-2));inset-inline-start:calc(var(--x3sh-s) + var(--x3-space-2));
  padding:var(--x3-space-2) var(--x3-space-3);border-radius:var(--x3-radius-control);background:var(--x3-surface-float);color:var(--x3-fg);box-shadow:var(--x3-elevation-float)}
:where(.x3-shell-skip:not(:focus)){inline-size:1px;block-size:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${N}{grid-area:3/1/4/3;position:sticky;inset-block-end:0;z-index:var(--x3-z-sticky);background:var(--x3-surface-1);border-block-start:var(--x3-border) solid var(--x3-line);
  padding:0 var(--x3-inset-right) var(--x3-inset-bottom) var(--x3-inset-left)}
${N} :where(ul){margin:0;padding:0;list-style:none}
${N}>:where(ul){display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
${L}{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.125rem;inline-size:100%;min-block-size:3.5rem;
  padding:var(--x3-space-1);border:0;border-radius:var(--x3-radius-control);background:none;color:var(--x3-fg-muted);font:inherit;font-size:var(--x3-text-xs);
  text-decoration:none;text-align:center;cursor:pointer;list-style:none;-webkit-tap-highlight-color:transparent}
${L}::-webkit-details-marker{display:none}
${L}>:where(span){max-inline-size:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${L}>${PILL}{--x3-icon-size:1.375rem;box-sizing:content-box;padding:.25rem 1rem;border-radius:var(--x3-radius-full)}
${L}{position:relative}
:where(.x3-shell-badge){position:absolute;inset-block-start:.125rem;inset-inline-start:calc(50% + .375rem);box-sizing:border-box;min-inline-size:1.125rem;padding-inline:.3125rem;border-radius:var(--x3-radius-full);
  background:var(--x3-accent);color:var(--x3-accent-ink);font:var(--x3-weight-strong) .6875rem/1.125rem var(--x3-font-ui);text-align:center;white-space:nowrap}
:where(.x3-shell-overflow) ul :where(.x3-shell-badge){position:static;margin-inline-start:auto}
${N} :where([aria-current=page]){color:var(--x3-fg);font-weight:var(--x3-weight-strong)}
${N} :where([aria-current=page])>${PILL}{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
${hover(`${L}:where(:hover){color:var(--x3-fg)}${L}:where(:hover)>${PILL}{background:var(--x3-state-hover)}${N} :where([aria-current=page]):where(:hover)>${PILL}{background:var(--x3-accent-soft)}`, sq)}
${N}>:where(ul)>:where(.x3-shell-overflow){display:none}
${N}>:where(ul:has(>li:nth-child(7)),ul:has(>.x3-shell-menu))>:where(li:nth-child(n+5):not(:last-child)){display:none}
${N}>:where(ul:has(>li:nth-child(7)))>:where(.x3-shell-overflow){display:block}
:where(.x3-shell-overflow)>details>ul{position:absolute;inset-block-end:100%;inset-inline-end:calc(var(--x3sh-e) + var(--x3-space-2));min-inline-size:12rem;max-inline-size:calc(100% - 2 * var(--x3-space-2));
  margin-block-end:var(--x3-space-2);padding:var(--x3-space-1);border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float)}
:where(.x3-shell-overflow) ul :where(a){flex-direction:row;justify-content:flex-start;gap:var(--x3-space-3);min-block-size:2.75rem;padding-inline:var(--x3-space-3);font-size:var(--x3-text-md)}
:where(.x3-shell-overflow) ul :where(a)>${PILL}{padding:0;--x3-icon-size:1.25rem;background:none}
${P}{min-inline-size:0;--x3sh-c:calc((100% - var(--x3-shell-page-max-inline-size,100%)) / 2);
  --x3sh-ps:max(calc(var(--x3sh-pad) + var(--x3sh-s)),var(--x3sh-c));--x3sh-pe:max(calc(var(--x3sh-pad) + var(--x3sh-e)),var(--x3sh-c))}
${M}{grid-area:2/1/3/3;padding-block:0 var(--x3-space-6);padding-inline:var(--x3sh-ps) var(--x3sh-pe)}
${M}:focus{outline:none}
${S}:where([data-nook=on],[data-nav=off])>:where(nav),${B}{display:none}
${S}:where([data-nook=on],[data-nav=off])>:where(main){grid-area:2/1/4/3;padding-block-end:calc(var(--x3-space-6) + var(--x3-inset-bottom))}
@container x3-shell (width>=40rem){
  ${N}{grid-area:1/1/4/2;inline-size:5.5rem;box-sizing:border-box;border-block-start:0;border-inline-end:var(--x3-border) solid var(--x3-line);
    padding-block:calc(var(--x3-inset-top) + var(--x3-space-3)) calc(var(--x3-inset-bottom) + var(--x3-space-3));padding-inline:calc(var(--x3sh-s) + var(--x3-space-2)) var(--x3-space-2)}
  ${N}>:where(ul){display:flex;flex-direction:column;gap:var(--x3-space-1);position:sticky;inset-block-start:calc(var(--x3-inset-top) + var(--x3-space-3))}
  ${N}>:where(ul)>:where(li){display:block}
  ${N}>:where(ul)>:where(.x3-shell-overflow){display:none}
  ${S}:not([data-nook=on],[data-nav=off])>:where(.x3-shell-head,main){grid-column:2/3;--x3sh-s:0px;--x3sh-pad:var(--x3-space-6)}
  ${S}:not([data-nook=on],[data-nav=off])>:where(main){grid-row:2/4;padding-block-end:calc(var(--x3-space-6) + var(--x3-inset-bottom))}
  ${S}:not([data-nook=on],[data-nav=off])>:where(.x3-shell-brand){grid-area:1/1/4/2;align-self:start;position:sticky;inset-block-start:0;z-index:calc(var(--x3-z-sticky) + 1);box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:var(--x3-space-3);
    min-inline-size:0;block-size:calc(3.5rem + var(--x3-inset-top));padding-block:var(--x3-inset-top) 0;padding-inline:calc(var(--x3sh-s) + var(--x3-space-2)) var(--x3-space-2);color:var(--x3-fg);font-weight:var(--x3-weight-strong);text-decoration:none;--x3-icon-size:1.75rem}
  ${B}>:where(span){position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  ${S}:where(:has(>.x3-shell-brand))>:where(nav){padding-block-start:calc(var(--x3-inset-top) + 3.5rem)}
  ${S}:where(:has(>.x3-shell-brand))>:where(nav)>:where(ul){inset-block-start:calc(var(--x3-inset-top) + 3.5rem)}
}
@container x3-shell (width>=64rem){
  ${N}{inline-size:15rem}
  ${S}:not([data-nook=on],[data-nav=off])>:where(.x3-shell-brand){justify-content:flex-start;padding-inline:calc(var(--x3sh-s) + var(--x3-space-5)) var(--x3-space-2)}
  ${B}>:where(span){position:static;inline-size:auto;block-size:auto;clip-path:none;text-overflow:ellipsis}
  ${L}{flex-direction:row;justify-content:flex-start;gap:var(--x3-space-3);min-block-size:2.75rem;padding-inline:var(--x3-space-3);font-size:var(--x3-text-md);text-align:start}
  ${L}>${PILL}{--x3-icon-size:1.25rem;padding:0;background:none}
  ${N} :where(.x3-shell-badge){position:static;margin-inline-start:auto}
  ${N} :where([aria-current=page]){background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
  ${hover(`${L}:where(:hover){background:var(--x3-state-hover)}${N} :where([aria-current=page]):where(:hover){background:var(--x3-accent-soft)}`, sq)}
}
${H}{grid-area:1/1/2/3;display:flex;align-items:center;gap:var(--x3-space-2);box-sizing:border-box;min-block-size:calc(3.5rem + var(--x3-inset-top));
  padding-block:var(--x3-inset-top) 0;padding-inline:calc(var(--x3sh-ps) - var(--x3-space-2)) calc(var(--x3sh-pe) - var(--x3-space-2))}
${H}>:where(h1){flex:1;min-inline-size:0;margin:0;padding-inline:var(--x3-space-2);font-size:var(--x3-text-xl);line-height:var(--x3-leading-tight);overflow-wrap:anywhere}
${H}>:where(h1):focus{outline:none}
${H}>:where(.x3-shell-end){flex:none;display:flex;align-items:center;gap:var(--x3-space-1)}
${H}>:where([hidden],.x3-shell-end:empty){display:none}
${BTN}{flex:none;display:inline-grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;padding:0;border:0;border-radius:var(--x3-radius-full);
  background:none;color:var(--x3-fg-muted);cursor:pointer;--x3-icon-size:1.25rem;-webkit-tap-highlight-color:transparent}
${BTN}:where([aria-expanded=true]){background:var(--x3-state-press);color:var(--x3-fg)}
${hover(`${BTN}:where(:hover){background:var(--x3-state-hover);color:var(--x3-fg)}`, sq)}
:where(.x3-shell-back):dir(rtl)>*{scale:-1 1}
:where(.x3-tabs){display:flex;gap:var(--x3-space-1);overflow-x:auto;scrollbar-width:none;border-block-end:var(--x3-border) solid var(--x3-line)}
:where(.x3-tabs)>:where([role=tab]){flex:none;display:inline-flex;align-items:center;gap:var(--x3-space-2);min-block-size:2.75rem;padding:0 var(--x3-space-3);margin-block-end:calc(-1 * var(--x3-border));
  border:0;border-block-end:var(--x3-border-thick) solid transparent;background:none;color:var(--x3-fg-muted);font:inherit;text-decoration:none;cursor:pointer;white-space:nowrap}
:where(.x3-tabs)>:where([aria-selected=true]){color:var(--x3-fg);font-weight:var(--x3-weight-strong);border-block-end-color:var(--x3-accent)}
${hover(':where(.x3-tabs)>:where([role=tab]):where(:hover){color:var(--x3-fg)}', sq)}
:where([role=tabpanel][hidden]){display:none}
@media (prefers-reduced-motion:no-preference){${L}>${PILL},${BTN}{transition:background-color var(--x3-duration-2) var(--x3-ease-standard)}}
@media (forced-colors:active){
  ${N} :where([aria-current=page])>${PILL}{forced-color-adjust:none;background:Highlight;color:HighlightText}
  :where(.x3-shell-badge){border:var(--x3-border) solid CanvasText}
  ${BTN}:where([aria-expanded=true]){outline:var(--x3-border) solid CanvasText}
  :where(.x3-tabs)>:where([aria-selected=true]){border-block-end-color:Highlight}
  :where(.x3-shell-overflow)>details>ul{border:var(--x3-border) solid CanvasText}
}
@container x3-shell (width>=64rem){@media (forced-colors:active){${N} :where([aria-current=page]){forced-color-adjust:none;background:Highlight;color:HighlightText}}}
}`;

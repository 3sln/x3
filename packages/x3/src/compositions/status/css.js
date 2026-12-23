// The status pieces' stylesheet (D607), DOM-free: one text for `install(ui)` (@3sln/x3/status), `ssr.styleText({status: true})`
// and so the page kit, which reads its shadow sheets from the served style. In the base layer, after core's base rules.
// The colours are theme tokens (the tones' soft and text colours, the meter regions, their forced-colours values).
//  Pieces: .x3-badge, .x3-callout (icon, a body of words then actions, an optional dismiss), .x3-state (a content state),
//  native progress and meter (Chromium's meter bar sits between two grid lines at half height: grid-row 1/-1 fills it), .x3-meter (label,
//  value line, bar), .x3-segments with .x3-legend (parts of a total, as text), .x3-spinner; .x3-tone-* come after the pieces they recolour.
//  A meter's regions: optimum --x3-meter-ok, suboptimum --x3-meter-high (warning), even less good --x3-meter-over (attention).
import {LAYERS} from '../../core/tokens.js';

// a piece's neutral tone, declared on each piece (tones are custom properties, which inherit); a tone class after it replaces both
const NEUTRAL = '--x3-tone-soft:var(--x3-surface-2);--x3-tone-text:var(--x3-fg-muted);';

/** The status sheet's text: the layer order, then its rules in `x3.base`. */
export const statusCss = () => `${LAYERS}@layer x3.base{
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
    overflow:hidden;background:var(--x3-surface-3);--x3-tone-graphic:var(--x3-accent-progress);color:var(--x3-tone-graphic);}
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
  @media (forced-colors:active){
    :where(.x3-badge,.x3-callout){border:1px solid CanvasText;}
    :where(progress,meter,.x3-segments){forced-color-adjust:none;background-color:Canvas;outline:1px solid CanvasText;color:CanvasText;}
    :where(.x3-segments,.x3-legend)>*{forced-color-adjust:none;--x3-part:CanvasText;}
    :where(.x3-spinner){forced-color-adjust:none;outline:0;background:none;border-color:GrayText;border-block-start-color:CanvasText;}
  }
}`;

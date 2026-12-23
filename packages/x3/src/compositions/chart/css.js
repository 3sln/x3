// The chart sheet's text (D626, D627), DOM-free: one source for the `charts` sheet (@3sln/x3/chart) and `ssr.styleText({chart: true})`.
// The colours are theme tokens (--x3-chart-1..3, -grid, -axis; system colours in forced colours). Series differ by more
// than colour: lines solid, dashed, dotted; markers a disc, a square, a diamond; bars solid, light with an edge, an edge alone.
import {LAYERS} from '../../core/tokens.js';

const C = ':where(.x3-chart)';
/** The chart sheet's text: the layer order, then its rules in `x3.base`. */
export const chartCss = () => `${LAYERS}@layer x3.base{
${C}{display:flex;flex-direction:column;gap:var(--x3-space-2);margin:0;min-inline-size:0;font-size:var(--x3-text-sm);--x3-s:var(--x3-chart-1)}
${C} .x3-s2{--x3-s:var(--x3-chart-2)}${C} .x3-s3{--x3-s:var(--x3-chart-3)}
${C}>figcaption{display:flex;flex-direction:column;gap:2px}
${C}>figcaption>strong{font-weight:var(--x3-weight-strong)}
${C}>figcaption>span,${C}>p{margin:0;color:var(--x3-fg-muted)}
:where(.x3-chart-key){display:flex;flex-wrap:wrap;gap:var(--x3-space-1) var(--x3-space-4);margin:0;padding:0;list-style:none;font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
:where(.x3-chart-key)>li{display:inline-flex;align-items:center;gap:.4em}
:where(.x3-chart-key) i{inline-size:.75em;block-size:.75em;border-radius:2px;background:var(--x3-s)}
:where([data-kind=line]) :where(.x3-chart-key) i{inline-size:1.25em;block-size:0;border-radius:0;background:none;border-block-start:2px solid var(--x3-s)}
:where([data-kind=line]) :where(.x3-chart-key) .x3-s2 i{border-block-start-style:dashed}
:where([data-kind=line]) :where(.x3-chart-key) .x3-s3 i{border-block-start-style:dotted}
:where([data-kind=bar]) :where(.x3-chart-key) :is(.x3-s2,.x3-s3) i{box-sizing:border-box;border:1.5px solid var(--x3-s);background:none}
:where([data-kind=bar]) :where(.x3-chart-key) .x3-s2 i::before{content:"";display:block;block-size:100%;background:var(--x3-s);opacity:.3}
:where(.x3-chart-body){display:grid;grid-template:1fr auto/auto 1fr;column-gap:var(--x3-space-2);flex:1 1 8rem;min-block-size:4rem;margin-block-start:.5rem}
:where(.x3-chart-y,.x3-chart-x){font-size:var(--x3-text-xs);line-height:1rem;color:var(--x3-fg-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
:where(.x3-chart-y,.x3-chart-x)>*,:where(.x3-chart-data) td,.x3-chart-readout>*{unicode-bidi:plaintext}
:where(.x3-chart-y){display:flex;flex-direction:column;justify-content:space-between;margin-block:-.5rem;text-align:end}
:where(.x3-chart-x){grid-column:2;position:relative;block-size:1.5rem}
:where(.x3-chart-x)>span{position:absolute;inset-block-start:.25rem;inline-size:0;display:flex;justify-content:center}
:where(.x3-chart-x)>[data-edge=start]{justify-content:flex-start}:where(.x3-chart-x)>[data-edge=end]{justify-content:flex-end}
:where(.x3-chart-plot,.x3-spark){position:relative;min-inline-size:0}
:where(.x3-chart-plot,.x3-spark)>svg{position:absolute;inset:0;inline-size:100%;block-size:100%;overflow:visible}
:where(.x3-chart-plot,.x3-spark):dir(rtl)>svg{scale:-1 1}
:where(.x3-chart) :where(line,path,rect){vector-effect:non-scaling-stroke}
:where(.x3-chart-grid){stroke:var(--x3-chart-grid)}:where(.x3-chart-axis){stroke:var(--x3-chart-axis)}
:where(.x3-chart-line){fill:none;stroke:var(--x3-s);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
:where(.x3-s2)>:where(.x3-chart-line){stroke-dasharray:6 4}:where(.x3-s3)>:where(.x3-chart-line){stroke-dasharray:0 5}
:where(.x3-chart-area){fill:var(--x3-s);fill-opacity:.12}
:where(.x3-chart-bar){fill:var(--x3-s);stroke:var(--x3-s);stroke-width:1.5}
:where(.x3-s2)>:where(.x3-chart-bar){fill-opacity:.3}:where(.x3-s3)>:where(.x3-chart-bar){fill:none}
:where(.x3-chart-plot,.x3-spark,.x3-chart-pt,.x3-chart-readout) i{position:absolute;inline-size:0;block-size:0;display:flex;align-items:center;justify-content:center}
:where(.x3-chart-plot,.x3-spark,.x3-chart-pt,.x3-chart-readout) i::before{content:"";flex:none;inline-size:8px;block-size:8px;border-radius:50%;background:var(--x3-s);box-shadow:0 0 0 2px var(--x3-bg)}
:where(.x3-chart,.x3-chart-readout) i:where(.x3-s2)::before{border-radius:1px}
:where(.x3-chart,.x3-chart-readout) i:where(.x3-s3)::before{inline-size:7px;block-size:7px;border-radius:1px;rotate:45deg}
:where(.x3-chart-pts){position:absolute;inset:0}
:where(.x3-chart-pt){position:absolute;inset-block:0;border-radius:var(--x3-radius-1);outline-offset:-2px}
:where(.x3-chart-pt):focus-visible{outline:var(--x3-focus-width) solid var(--x3-focus)}
:where(.x3-chart-pt)>i{inset-inline-start:50%;visibility:hidden}
:where(.x3-chart-pt:is([data-on],:focus))>i{visibility:visible}
:where(.x3-chart-pt:is([data-on],:focus))::after{content:"";position:absolute;inset-block:0;inset-inline-start:50%;border-inline-start:1px solid var(--x3-chart-axis)}
.x3-chart-readout{position:fixed;inset:auto;margin:0;padding:var(--x3-space-1) var(--x3-space-2);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);
  background:var(--x3-surface-float);color:var(--x3-fg);box-shadow:var(--x3-elevation-float);font:var(--x3-text-xs)/1.4 var(--x3-font-ui);pointer-events:none;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.x3-chart-readout>span{display:flex;align-items:center;gap:var(--x3-space-2)}
.x3-chart-readout i{position:static;inline-size:8px;block-size:8px}
:where(.x3-chart-data)>summary{inline-size:max-content;font-size:var(--x3-text-xs);color:var(--x3-fg-muted);cursor:pointer}
:where(.x3-chart-data) table{margin-block-start:var(--x3-space-2);border-collapse:collapse;font-size:var(--x3-text-xs)}
:where(.x3-chart-data) :is(th,td){padding:var(--x3-space-1) var(--x3-space-3);border-block-end:1px solid var(--x3-line);text-align:start;font-weight:inherit}
:where(.x3-chart-data) :is(td,thead th){text-align:end;font-variant-numeric:tabular-nums}:where(.x3-chart-data) thead th{font-weight:var(--x3-weight-strong)}
:where(.x3-spark){display:inline-block;font-size:inherit;inline-size:5em;block-size:1.25em;vertical-align:middle}
:where(.x3-spark) .x3-chart-line{stroke-width:1.5}:where(.x3-spark) i::before{inline-size:5px;block-size:5px;box-shadow:none}
@media (prefers-reduced-motion:no-preference){:where(.x3-chart:not(.x3-chart-still)) svg>g{animation:x3-chart-in calc(var(--x3-duration-5) * var(--x3-motion-scale,1)) var(--x3-ease-enter) both}}
@keyframes x3-chart-in{from{clip-path:inset(0 100% 0 0)}}
@media (forced-colors:active){
  :where(.x3-chart,.x3-chart-readout) :where(svg,i){forced-color-adjust:none}
  :where(.x3-chart-area){fill:none}
  :where(.x3-chart-plot,.x3-spark,.x3-chart-pt,.x3-chart-readout) i::before{box-shadow:0 0 0 2px Canvas}
  .x3-chart-readout{border-color:CanvasText}
}
}`;

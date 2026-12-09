// Styles of the audio timeline demo. Sizes come from tokens: --x3-hit makes every hit area 44px on
// touch, and each clip chooses what to show from its own width (container queries).
export const STYLE = `
.demo-try .touch{display:none}
@media (pointer:coarse){.demo-try .touch{display:inline}.demo-try .fine{display:none}}
.cv{container:cv/inline-size;display:flex;flex-direction:column;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);overflow:clip;font-size:var(--x3-text-sm);background:var(--x3-bg)}
.cv[data-phone]{max-inline-size:22rem}
.cv-top{display:flex;align-items:baseline;gap:var(--x3-space-2);padding:var(--x3-space-2) var(--x3-space-3) 0}
.cv-top h3{flex:1;min-inline-size:0;margin:0;font-size:inherit}
.cv-clock{font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)}
.cv-bars{display:flex;align-items:center;gap:var(--x3-space-1);padding:var(--x3-space-1) var(--x3-space-2)}
.cv-bars x3-toolbar{flex:1;min-inline-size:0}
.cv-bars input[type=range]{inline-size:6rem;min-block-size:var(--x3-hit);touch-action:pan-y}
.cv-actions{display:flex;align-items:center;gap:var(--x3-space-1);padding:0 var(--x3-space-2);border-block-start:1px solid var(--x3-line)}
.cv-actions x3-toolbar{flex:1;min-inline-size:0}
.cv-sel,.cv-done{display:none}
.cv-sel{padding-inline:var(--x3-space-1);font-weight:var(--x3-weight-strong);white-space:nowrap}
.cv[data-compact] .cv-actions{order:5;padding-block:var(--x3-space-1);border-block-start:1px solid var(--x3-line-strong);background:var(--x3-surface-float)}
.cv[data-compact] .cv-actions:not([data-on]){display:none}
.cv[data-compact] .cv-sel,.cv[data-compact] .cv-done{display:block}
.cv-sel b{font-weight:inherit}
.cv-sel:empty,.cv-actions:not([data-on]) .cv-needs{display:none!important}
/* a narrow bar keeps Play: the count shrinks to its number (still read in full) */
@container cv (width < 24rem){.cv-sel .cv-w{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.cv-done{padding-inline:var(--x3-space-2)}}
.cv:not([data-compact]) .cv-play{display:none}
.cv:not([data-compact]) .cv-sel{display:block;font-weight:var(--x3-weight-regular);color:var(--x3-fg-muted)}

.cv-scroll{--total:60;--head:10rem;--head-min:6rem;scroll-padding-inline-start:var(--head-min);border-block-start:1px solid var(--x3-line);overflow-x:auto;overscroll-behavior-inline:contain;touch-action:pan-x pan-y;-webkit-user-select:none;user-select:none}
.cv[data-compact] .cv-scroll{--head:min(7rem,30cqi);--head-min:max(2.75rem,var(--x3-hit))}
.cv-body{position:relative;inline-size:max-content;min-inline-size:100%}
.cv-probe{position:absolute;visibility:hidden;block-size:0;pointer-events:none}
.cv-row{display:grid;grid-template-columns:var(--head) calc(var(--total) * var(--px) + var(--tail,0px));inline-size:max-content;min-inline-size:100%;min-block-size:max(var(--x3-row-h),calc(var(--x3-hit) + 8px))}
.cv-grid .cv-row+.cv-row{border-block-start:1px solid var(--x3-line)}
.cv-head{position:sticky;inset-inline-start:0;z-index:2;box-sizing:border-box;inline-size:var(--head);container:cvhead/inline-size;
  display:flex;align-items:stretch;background:var(--x3-bg)}
.cv-head::after{content:'';position:absolute;inset-block:0;inset-inline-end:0;inline-size:1px;background:var(--x3-line);pointer-events:none}
@supports (animation-timeline:scroll()){.cv-head{animation:cv-head linear both;animation-timeline:scroll(nearest inline);animation-range:0 calc(var(--head) - var(--head-min))}}
@supports not (animation-timeline:scroll()){.cv-head{inline-size:max(var(--head-min),calc(var(--head) - var(--cv-x,0px)))}}
@keyframes cv-head{to{inline-size:var(--head-min)}}
@media (hover:hover){.cv-head:hover:not(.cv-ruler *){animation:none;inline-size:var(--head);box-shadow:var(--x3-elevation-float)}}
.cv-head:has(:focus-visible):not(.cv-ruler *){animation:none;inline-size:var(--head);box-shadow:var(--x3-elevation-float)}
.cv-rowhead{flex:1;min-inline-size:0;display:flex;align-items:center;gap:var(--x3-space-1);padding-inline:var(--x3-space-2) var(--x3-space-1);cursor:pointer;font-weight:var(--x3-weight-strong);outline:none}
.cv-rowhead[aria-expanded=true]{box-shadow:inset 0 0 0 2px var(--x3-accent-graphic)}
.cv-rowhead:focus-visible{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:-3px}
.cv-name{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cv-ini{display:none}
.cv-marks{display:inline-flex;align-items:center;gap:2px;flex:none}
/* Mute and Solo appear with the pointer on the row or focus on its header, and stay (filled) while engaged; without hover they are always there */
@media (hover:hover){.cv-tools button:not([aria-pressed=true]){display:none}
  .cv-row:hover .cv-tools button,.cv-head:has(:focus-visible) .cv-tools button{display:inline-grid}}
.cv-tools{display:inline-flex;gap:2px;align-items:center;padding-inline-end:var(--x3-space-1)}
.cv-tools button{min-inline-size:var(--x3-hit);block-size:var(--x3-hit);padding:0}
.cv-tools [aria-pressed=true],.cv-sheet-tools [aria-pressed=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);box-shadow:inset 0 0 0 1px currentColor}
@container cvhead (width < 8.5rem){.cv-tools{display:none}}
.cv-tools x3-icon{--x3-icon-size:var(--x3-icon-control)}
@container cvhead (width < 4.5rem){.cv-name{display:none}.cv-ini{display:block}.cv-rowhead{padding:0;gap:0;flex-direction:column;justify-content:center;line-height:1}.cv-marks{--x3-icon-size:.75rem}}
.cv-lane{position:relative}
.cv-ruler{min-block-size:1.75rem;color:var(--x3-fg-subtle);font-size:var(--x3-text-xs);font-variant-numeric:tabular-nums;cursor:pointer}
.cv-ruler{border-block-end:1px solid var(--x3-line)}
.cv-ruler .cv-head{padding-inline-start:var(--x3-space-2);align-items:center;white-space:nowrap;overflow:hidden}
.cv-tick{position:absolute;inset-block:0;inset-inline-start:calc(var(--t) * var(--px));display:flex;align-items:center;padding-inline-start:4px;border-inline-start:1px solid var(--x3-line)}
.cv-guide{position:absolute;inset-block:0;inset-inline-start:calc(var(--head) + var(--g,0) * var(--px) - 1px);inline-size:2px;z-index:3;pointer-events:none;
  background:repeating-linear-gradient(to bottom,var(--x3-warning-text) 0 6px,transparent 6px 10px)}
.cv-guide[hidden]{display:none}
.cv-status{display:none;box-sizing:border-box;block-size:4.75rem;border-block-start:1px solid var(--x3-line)}
.cv[data-toast] .cv-status{display:block}
.cv[data-compact] .cv-status{order:4}
.cv-playhead{position:absolute;inset-block:0;inset-inline-start:calc(var(--head) + var(--ph) * var(--px) - 1px);inline-size:2px;background:var(--x3-accent-graphic);z-index:1;pointer-events:none}

.cv-clip{position:absolute;inset-block:0;box-sizing:border-box;display:flex;cursor:pointer;outline:none}
.cv-vis{position:relative;flex:none;box-sizing:border-box;margin-block:4px;margin-inline-start:var(--vm);inline-size:var(--vw);container-type:inline-size;overflow:hidden;
  border:1px solid var(--x3-line-strong);border-radius:var(--x3-radius-1);background:var(--x3-surface-2);color:var(--x3-fg)}
.cv-clip[data-state=warning] .cv-vis{background:var(--x3-warning-soft);color:var(--x3-warning-text)}
.cv-clip[data-state=error] .cv-vis{background:var(--x3-danger-soft);color:var(--x3-danger-text)}
.cv-row[data-muted] .cv-vis{background-image:repeating-linear-gradient(135deg,transparent 0 5px,var(--x3-line-strong) 5px 6px)}
.cv-vis::after{content:'';position:absolute;inset:0;border:2px solid var(--x3-accent-graphic);border-radius:inherit;display:none}
.cv-clip[aria-selected=true] .cv-vis::after{display:block}
.cv-clip[aria-expanded=true] .cv-vis{box-shadow:0 0 0 2px var(--x3-bg),0 0 0 4px var(--x3-accent-graphic)}
.cv-clip:focus-visible .cv-vis{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:2px}
.cv-clip.x3-pressing .cv-vis{filter:brightness(.92)}
.cv[data-mode] .cv-clip[aria-selected=true]{touch-action:none}
.cv-glyph,.cv-marks x3-icon{flex:none;--x3-icon-size:var(--x3-icon-control)}
.cv-marks [data-state=warning]{color:var(--x3-warning-text)}.cv-marks [data-state=error]{color:var(--x3-danger-text)}
[data-state=modified]:is(.cv-glyph,.cv-marks x3-icon){color:var(--x3-fg-muted)}
.cv-glyph[data-state=working]{animation:cv-spin 1.2s linear infinite}
@keyframes cv-spin{to{rotate:360deg}}
@media (prefers-reduced-motion:reduce){.cv-glyph[data-state=working]{animation:none}}
.cv-in{display:flex;align-items:center;gap:4px;block-size:100%;padding-inline:6px}
.cv-label{min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-count{margin-inline-start:auto;padding-inline:5px;border:1px solid currentColor;border-radius:var(--x3-radius-full);font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong)}
.cv-n{font-variant-numeric:tabular-nums;font-weight:var(--x3-weight-strong)}
@container (width < 7rem){.cv-count{display:none}}
@container (width < 4rem){.cv-label{display:none}.cv-in{justify-content:center;padding:0}}
@container (width < 1.5rem){.cv-glyph{--x3-icon-size:.75rem}.cv-in{padding:0;justify-content:center}}

.cv-detail{display:grid;gap:var(--x3-space-2);padding:var(--x3-space-2);max-inline-size:22rem}
.cv-detail[data-sheet]{max-inline-size:none;padding:0}
.cv-detail h4{margin:0;font-size:var(--x3-text-md);outline:none}.cv-detail ul{margin:0;padding-inline-start:1.2em;list-style:disc}
.cv-dh{display:flex;align-items:center;gap:var(--x3-space-2)}.cv-dh h4{flex:1;min-inline-size:0;overflow-wrap:anywhere}
.cv-detail:not([data-sheet]) .cv-close{display:none}
.cv-close{flex:none;min-inline-size:var(--x3-hit);min-block-size:var(--x3-hit);padding:0}
.cv-sheet{padding:var(--x3-space-2) var(--x3-space-3) calc(var(--x3-space-3) + env(safe-area-inset-bottom,0px))}
.cv-meta{color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}
.cv-acts{display:flex;flex-wrap:wrap;gap:var(--x3-space-1)}
.cv-issue{display:flex;justify-content:flex-start;align-items:flex-start;gap:var(--x3-space-2);inline-size:100%;block-size:auto;min-block-size:var(--x3-row-h);padding-block:var(--x3-space-1);white-space:normal;text-align:start}
.cv-issue span{flex:1;min-inline-size:0;overflow-wrap:anywhere}
@media (forced-colors:active){
  .cv-vis{border-color:ButtonText}
  .cv-vis::after{border-color:Highlight}
  .cv-clip:focus-visible .cv-vis{outline-color:Highlight}
  .cv-clip[aria-expanded=true] .cv-vis{box-shadow:none;outline:2px dashed Highlight;outline-offset:3px}
  .cv-playhead{background:Highlight}
  .cv-row[data-muted] .cv-vis{forced-color-adjust:none;background-color:Canvas;color:CanvasText;border-color:ButtonText;border-style:dashed;background-image:repeating-linear-gradient(135deg,transparent 0 5px,GrayText 5px 6px)}
  .cv-tools [aria-pressed=true]{outline:2px solid Highlight}
}`;

import {install} from '@3sln/x3';
import {deriveTheme, themeCss, parseColor, BRAND_GRADIENT} from '@3sln/x3/theme';
import * as select from '@3sln/x3/select';
import {TOAST_CSS} from '@3sln/x3/toast';
import {FIELDS_CSS} from '@3sln/x3/adaptive-fields';
import {PALETTES} from '../demos/palettes.js';

// Dev-only page: the same specimen under each logo palette, light and dark, side by side.
// Not part of the deck: no card, no search entry, not in the build.
const ui = install(document, {dev: true});
select.install(ui);
const fields = ui.sheet`${FIELDS_CSS}`, toasts = ui.sheet`${TOAST_CSS}`;
document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...[ui.css.norm, ui.css.base, ui.css.anim, fields].filter(Boolean)];

const CSS = `
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(20rem,1fr));gap:12px}
.pal{display:grid;gap:12px;align-content:start;padding:16px;border-radius:12px;background:var(--x3-bg);color:var(--x3-fg);border:1px solid var(--x3-line)}
.pal h2{margin:0;font-size:15px;display:flex;justify-content:space-between;gap:8px}.pal h2 small{font-weight:400;color:var(--x3-fg-muted)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ring{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset)}
input.ring{outline-offset:0;border-color:var(--x3-focus)}
.list{display:grid;border:1px solid var(--x3-line);border-radius:8px;overflow:hidden;background:var(--x3-surface-1)}
.list div{padding:8px 12px;display:flex;justify-content:space-between}.list div+div{border-top:1px solid var(--x3-line)}
.list [aria-selected=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.list span{color:var(--x3-fg-muted)}.list [aria-selected=true] span{color:inherit}
.bar{position:relative;block-size:6px;border-radius:3px;background:var(--x3-line-strong)}
.bar i{position:absolute;inset-block:0;inset-inline-start:0;inline-size:62%;border-radius:inherit;background:var(--x3-accent-progress)}
@media (forced-colors:active){.bar{border:1px solid CanvasText}.bar i{forced-color-adjust:none;background:Highlight}}
.err input{border-color:var(--x3-danger)}.err p{margin:4px 0 0;color:var(--x3-danger-text);font-size:var(--x3-text-sm)}
.err label{display:grid;gap:4px}
.nook{position:relative;block-size:72px;overflow:hidden;border:1px dashed var(--x3-line);border-radius:8px;background:var(--x3-surface-1)}
.nook b{position:absolute;inset-inline-end:-32px;inset-block-end:-32px;inline-size:64px;block-size:64px;border-radius:50%;background:var(--x3-surface-float);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);color:var(--x3-fg);display:grid;place-items:center}
.nook b x3-icon{translate:-16px -16px;--x3-icon-size:1.25rem}
.nook small{position:absolute;inset:8px auto auto 12px;color:var(--x3-fg-muted)}
.meta{font-size:var(--x3-text-xs);color:var(--x3-fg-muted);line-height:1.5}
.brand{display:flex;gap:12px;align-items:center;margin-block-end:16px;color:var(--x3-fg-muted)}
.brand i{display:block;flex:none;inline-size:40px;block-size:40px;border-radius:10px;background:var(--x3-brand-gradient)}
`;

const SPECIMEN = `
<div class="row"><button class="x3-primary">Save</button><button class="x3-secondary">Share</button><button class="x3-quiet">Cancel</button><button class="x3-secondary ring">Focused</button></div>
<input class="ring" value="A focused field" aria-label="A focused field">
<div class="list" role="listbox" aria-label="Episodes"><div role="option">Designing for thumbs <span>38 min</span></div>
  <div role="option" aria-selected="true">Colour that works in the dark <span>41 min</span></div><div role="option">Quiet chrome <span>29 min</span></div></div>
<div class="row"><button class="x3f-switch" role="switch" aria-checked="true" aria-label="Autoplay"></button> Autoplay
  <button class="x3f-switch" role="switch" aria-checked="false" aria-label="Captions"></button> Captions</div>
<div class="bar" role="progressbar" aria-valuenow="62" aria-label="Played"><i></i></div>
<div class="toasts"></div>
<div class="err"><label>Email <input value="ray@" aria-invalid="true"></label><p>Enter a whole address, like name@example.com.</p></div>
<div class="nook"><small>nook handle</small><b><x3-icon key="nook"></x3-icon></b></div>
<x3-select value="sea" aria-label="Label colour"><option value="ink">Ink</option><option value="sea">Sea</option><option value="moss">Moss</option></x3-select>
<p style="margin:0">Episode 12 is about designing for thumbs. Read the <a class="x3-link" href="#">show notes</a> for links.</p>`;

const TOASTS = [['info', 'Saved to your library'], ['success', 'Uploaded 3 files'], ['warning', 'You are offline'], ['error', 'Could not send']];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const facts = (seeds, level) => {
  const {report: r, tokens: t} = deriveTheme({seeds, contrast: level});
  const gap = Math.min(...['danger', 'warning', 'success', 'info'].map(n => hueGap(parseColor(t['--x3-accent']).h, parseColor(t[`--x3-${n}-text`]).h)));
  const fails = r.pairs.filter(p => !p.pass).map(p => p.name);
  return `${level}: ${fails.length ? `<b>fails ${fails.join(', ')}</b>` : `all ${r.pairs.length} pairs pass`}; links ${r.accentText}:1, label ${r.accentInk}:1, focus ${r.focus}:1, fill ${r.fillVsGround}:1 on ground; nearest status hue ${gap.toFixed(0)}°`;
};

const lab = document.getElementById('lab');
const styles = document.createElement('style');
styles.textContent = CSS + PALETTES.map(([, seeds], i) => themeCss({seeds}, `.p${i}`)).join('');
lab.append(styles);
lab.insertAdjacentHTML('beforeend', `<div class="brand"><i></i><code>--x3-brand-gradient: ${BRAND_GRADIENT}</code></div>`);
for (const scheme of ['light', 'dark']) {
  const grid = Object.assign(document.createElement('div'), {className: 'grid'});
  grid.style.marginBlockEnd = '12px';
  PALETTES.forEach(([name, seeds], i) => {
    const s = seeds[scheme];
    const pal = Object.assign(document.createElement('section'), {className: `pal p${i}`});
    pal.style.colorScheme = scheme;
    pal.innerHTML = `<h2>${name} <small>${scheme} · accent ${s.accent}</small></h2>${SPECIMEN}
      <div class="meta">${['normal', 'more'].map(l => facts(s, l)).join('<br>')}</div>`;
    const host = pal.querySelector('.toasts');
    host.style.cssText = 'position:static;display:block;max-inline-size:none;pointer-events:auto';
    const root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [ui.css.base, toasts];
    root.innerHTML = `<div class="list" style="padding:0;justify-items:stretch">${TOASTS.map(([kind, msg]) => `<div class="t" data-kind="${kind}"><span class="msg">${msg}</span><button>${kind === 'error' ? 'Retry' : 'Undo'}</button></div>`).join('')}</div>`;
    grid.append(pal);
  });
  lab.append(grid);
}

// More contrast: the prefers-contrast: more solve, as an app or the system would set it. Forced colours: use the
// browser's rendering emulation (Chromium DevTools > Rendering > forced-colors).
const more = Object.assign(document.createElement('input'), {type: 'checkbox'});
more.addEventListener('change', () => document.documentElement.style.setProperty('--x3-contrast', more.checked ? '1' : '0'));
const label = document.createElement('label');
label.append(more, ' More contrast (--x3-contrast: 1)');
document.getElementById('props').append(label, 'Forced colours: emulate them in the browser\'s developer tools.');

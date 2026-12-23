import {norm, buttons, fields, sheet} from '@3sln/x3';
import {adopt} from './adopt.js';
import {explain} from './explain.js';

// One settings card, written once with tokens, shown in three scopes: an inspector at density -1,
// the default 0 and a touch screen's 1. Each card renders inside its own shadow root. Scheme and
// contrast are set once on the outer element and reach all three.
const CARD = `<div class="card">
  <div class="head"><strong>Playback</strong><span class="count">3</span></div>
  <p class="meta">Applies to every episode in this library.</p>
  <label>Speed <select><option>1×</option><option selected>1.25×</option><option>1.5×</option></select></label>
  <div class="acts"><button class="x3-quiet">Reset</button><button class="x3-primary">Save</button></div></div>`;
const CSS = `.card{display:grid;gap:var(--x3-control-gap);padding:var(--x3-pad-panel);border-radius:var(--x3-radius-card);
    background:var(--x3-surface-1);color:var(--x3-fg)}
  .head{display:flex;justify-content:space-between}.meta{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
  .count{color:var(--x3-fg-subtle);font-size:var(--x3-text-sm)}
  label{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-control-gap)}
  .acts{display:flex;gap:var(--x3-control-gap);justify-content:flex-end}`;
const SCOPES = [['-1', 'Inspector · density -1'], ['0', 'Default · density 0'], ['1', 'Touch · density 1']];

export default driver => {
  const scheme$ = driver.property('Scheme (light, dark or blank for system)', {type: 'text', defaultValue: ''});
  const contrast$ = driver.property('More contrast', {type: 'checkbox', defaultValue: false});
  driver.panel('Density and contrast', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>
        .scopes{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:var(--x3-space-4);align-items:start;
          padding:var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-bg);color:var(--x3-fg)}
        .scopes figure{margin:0;display:grid;gap:var(--x3-space-2)}.scopes figcaption{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
      </style>
      <div class="scopes">${SCOPES.map(([d, label]) => `<figure style="--x3-density:${d}"><figcaption>${label}</figcaption><div class="host"></div></figure>`).join('')}</div>`;
    const card = sheet(CSS);
    for (const host of container.querySelectorAll('.host')) {
      const root = host.attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [norm(root), buttons(root), fields(root), card(root)]; // the sheets it renders; no token sheet: tokens and the density sizes inherit
      root.innerHTML = CARD;
    }
    const {hint} = explain(container);
    container.prepend(hint('One markup and stylesheet; only <code>--x3-density</code> differs. Scheme and More contrast are in Properties.'));
    const scopes = container.querySelector('.scopes');
    const subs = [
      scheme$.subscribe(v => {
        const s = (v || '').trim();
        scopes.style.colorScheme = s === 'light' || s === 'dark' ? s : '';
      }),
      contrast$.subscribe(v => {
        scopes.style.setProperty('--x3-contrast', v ? '1' : '');
      }),
    ];
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); container.replaceChildren(); });
  });
};

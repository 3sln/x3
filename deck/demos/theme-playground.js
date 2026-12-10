import {deriveTheme, themeCss, schemesFor, GROUNDS, GROUND_CHROMA_MAX} from '@3sln/x3/theme';
import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {PALETTES} from './palettes.js';

// Seeds in, theme out: a small app screen themed with the generated tokens (light and dark side
// by side, or one fixed scheme) and the generator's contrast report in plain words.
const APP = `<div class="app"><header><strong>Library</strong><button class="x3-primary">New list</button></header>
  <div class="row sel"><span>Designing for thumbs</span><span class="meta">Ep. 12 · 38 min</span></div>
  <div class="row"><span>Colour that works <span class="link">in the dark</span></span><span class="meta">Ep. 11 · 41 min</span></div>
  <div class="foot"><span class="meta">2 of 24</span><button class="x3-danger">Delete</button></div></div>`;
const CSS = `.app{display:grid;gap:var(--x3-space-1);padding:var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-bg);color:var(--x3-fg);font-size:var(--x3-text-sm)}
  .app header,.app .foot,.app .row{display:flex;justify-content:space-between;align-items:center;gap:var(--x3-space-2);flex-wrap:wrap}
  .app .row{padding:var(--x3-space-2);border-radius:var(--x3-radius-1);background:var(--x3-surface-1)}
  .app .sel{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}.app .meta{color:var(--x3-fg-muted)}
  .app .link{color:var(--x3-accent-text);text-decoration:underline}`;

const summary = (name, r) => {
  const failing = r.pairs.filter(p => !p.pass);
  const fixes = [r.accentNudged && 'the accent fill was adjusted so its label stays readable', r.accentTextNudged && 'link text was adjusted to stay readable on the ground'].filter(Boolean);
  return `<li><b>${name}:</b> ${failing.length ? `${failing.length} of ${r.pairs.length} pairs fail` : `all ${r.pairs.length} text and colour pairs pass`}.
    Body ${r.fg}:1, links ${r.accentText}:1, label on accent ${r.accentInk}:1.${fixes.length ? ` To get there, ${fixes.join(' and ')}.` : ''}
    ${r.warnings.map(w => `<br>⚠ ${w}`).join('')}</li>`;
};

export default driver => {
  const accent$ = driver.property('Accent', {type: 'color', defaultValue: '#4d53d9'});
  const ground$ = driver.property('Background (blank: light and dark on the Ground row)', {type: 'text', defaultValue: ''});
  driver.panel('Preview', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>${CSS}.previews{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:var(--x3-space-3)}
      .presets,.ground{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;margin-block-end:var(--x3-space-3)}
      .ground label{display:inline-flex;gap:var(--x3-space-1);align-items:center;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
      .report{margin:var(--x3-space-3) 0 0;padding-inline-start:0;list-style:none;display:grid;gap:var(--x3-space-2);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}</style>
      <style id="theme"></style><div class="presets" role="group" aria-label="Presets">${PALETTES.map(([name], i) => `<button type="button" class="x3-quiet" data-i="${i}" aria-pressed="false">${name}</button>`).join('')}</div>
      <div class="ground" role="group" aria-label="Ground">${Object.keys(GROUNDS).map(n => `<button type="button" class="x3-quiet" data-ground="${n}" aria-pressed="false">${n[0].toUpperCase() + n.slice(1)}</button>`).join('')}
        <label>Hue <input type="range" name="h" min="0" max="359" step="1"></label>
        <label>Chroma <input type="range" name="c" min="0" max="${GROUND_CHROMA_MAX}" step="0.0005"></label><output></output></div>
      <div class="previews"></div><ul class="report"></ul>`;
    const {hint} = explain(container);
    container.prepend(hint('Pick an Accent in Properties or a preset; try a hard one such as <code>#ffee00</code>.'));
    const $ = s => container.querySelector(s);
    const state = {accent: '#4d53d9', ground: '', preset: null, seed: {...GROUNDS.slate}};
    const render = () => {
      const ground = state.ground.trim(), {h, c} = state.seed;
      for (const b of container.querySelectorAll('.presets button')) b.setAttribute('aria-pressed', String(state.preset === +b.dataset.i));
      for (const b of container.querySelectorAll('.ground button')) b.setAttribute('aria-pressed', String(GROUNDS[b.dataset.ground].h === h && GROUNDS[b.dataset.ground].c === c));
      $('.ground [name=h]').value = h;
      $('.ground [name=c]').value = c;
      $('.ground output').textContent = ground ? 'Background in Properties wins' : `--x3-ground-hue: ${h}; --x3-ground-chroma: ${c}`;
      try {
        const input = ground ? {seeds: {bg: ground, accent: state.accent}} : {seeds: state.preset == null ? schemesFor(state.accent, state.seed) : {...PALETTES[state.preset][1], ground: state.seed}};
        const t = deriveTheme(input);
        const schemes = t.scheme === 'light-dark' ? [['Light', 'light', t.light.report], ['Dark', 'dark', t.dark.report]] : [[t.scheme === 'dark' ? 'Dark' : 'Light', '', t.report]];
        $('#theme').textContent = themeCss(input, '.themed');
        $('.previews').innerHTML = schemes.map(([, cs]) => `<div class="themed" style="${cs ? `color-scheme:${cs}` : ''}">${APP}</div>`).join('');
        $('.report').innerHTML = schemes.map(([name, , r]) => summary(name, r)).join('');
      } catch (e) {
        $(".report").replaceChildren(Object.assign(document.createElement("li"), {textContent: `The generator could not use these seeds: ${e.message}`}));
      }
    };
    $('.ground').addEventListener('click', e => {
      const b = e.target.closest('button[data-ground]');
      if (b) { state.seed = {...GROUNDS[b.dataset.ground]}; render(); }
    });
    $('.ground').addEventListener('input', e => {
      state.seed = {...state.seed, [e.target.name]: +e.target.value};
      render();
    });
    container.querySelector('.presets').addEventListener('click', e => {
      const b = e.target.closest('button[data-i]');
      if (b) { state.preset = +b.dataset.i; state.ground = ''; render(); }
    });
    const subs = [
      accent$.subscribe(v => { state.accent = v || '#4d53d9'; state.preset = null; render(); }),
      ground$.subscribe(v => { state.ground = v || ''; if (state.ground.trim()) state.preset = null; render(); }),
    ];
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); container.replaceChildren(); });
  });
};

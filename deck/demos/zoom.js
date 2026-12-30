import {adopt} from './adopt.js';
import * as zoom from '@3sln/x3/zoom';

// A floor plan with a mark on it that stays on its room, and the app's own zoom buttons.
export default driver => {
  driver.panel('Floor plan', (container, signal) => {
    const ui = adopt(container), z = zoom.install(ui);
    const room = (x, y, w, h, name) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/><text x="${x + w / 2}" y="${y + h / 2}" stroke="none" fill="var(--x3-fg)" text-anchor="middle" font-size="9">${name}</text>`;
    container.innerHTML = `<style>x3-zoom{block-size:20rem;background:var(--x3-surface-1);border-radius:var(--x3-radius-card)}.marks{position:relative;pointer-events:none}.marks button{position:absolute;inset-inline-start:71%;inset-block-start:8%;pointer-events:auto}.zb{display:flex;gap:var(--x3-space-2);align-items:center;margin-block-start:var(--x3-space-2)}.zb output{color:var(--x3-fg-muted);font-size:var(--x3-text-sm);min-inline-size:4em;text-align:center}</style>
      <x3-zoom label="Floor plan"><svg viewBox="0 0 320 200" role="img" aria-label="Floor plan with four rooms"><g fill="var(--x3-surface-float)" stroke="var(--x3-fg-muted)" stroke-width="2">${room(10, 10, 150, 110, 'Living room')}${room(160, 10, 150, 80, 'Kitchen')}${room(10, 120, 150, 70, 'Bedroom')}${room(160, 90, 150, 100, 'Study')}</g></svg>
      <div class="marks"><button class="x3-quiet x3-round" aria-label="Note on the kitchen"><x3-icon key="info"></x3-icon></button></div></x3-zoom>
      <div class="zb"><button class="x3-quiet x3-round" id="out" aria-label="Zoom out"><x3-icon key="zoom-out"></x3-icon></button><output>100%</output><button class="x3-quiet x3-round" id="in" aria-label="Zoom in"><x3-icon key="zoom-in"></x3-icon></button></div>`;
    const el = container.querySelector('x3-zoom'), $ = s => container.querySelector(s), o = {signal};
    const say = () => { $('output').textContent = `${Math.round(el.zoom * 100)}%`; $('#out').disabled = !el.zoomed; $('#in').disabled = el.zoom >= el.max; };
    $('#in').addEventListener('click', () => { el.zoom *= 1.5; }, o);
    $('#out').addEventListener('click', () => { el.zoom /= 1.5; }, o);
    el.addEventListener('x3-zoom', say, o);
    say();
    signal.addEventListener('abort', () => { z.dispose(); container.replaceChildren(); });
  });
};

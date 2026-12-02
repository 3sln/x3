import {adopt} from './adopt.js';
// Live demo: drag-free placement playground. Move the anchor with the sliders and
// watch the popover flip, shift and cap; the readout shows ui.layers.
import {place} from '../../packages/ui/src/core/place.js';
import {createLayers} from '../../packages/ui/src/core/layers.js';

export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  driver.panel('Place', (container, signal) => {
    adopt(container);
    const layers = createLayers(document);
    container.innerHTML = `
      <div style="position:relative;height:320px;overflow:auto;border:1px solid currentColor;border-radius:8px">
        <div style="height:640px;position:relative">
          <button class="x3-secondary" id="a" style="position:absolute;left:40%;top:40px">Anchor</button>
        </div>
      </div>
      <p id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></p>
      <div popover="manual" id="p" style="padding:12px;width:220px;margin:0">A popover placed with ui.place. Scroll the box until the anchor leaves it: the popover closes.</div>`;
    const a = container.querySelector('#a'), p = container.querySelector('#p'), out = container.querySelector('#out');
    let stop = null, placement = 'bottom-start';
    const report = () => { if (!p.matches(':popover-open')) out.textContent = ''; };
    layers.addEventListener('change', report);
    const open = () => {
      stop?.();
      p.showPopover();
      stop = place.track(p, a, {placement, onPlace: r => { out.textContent = `Placed ${r.side}${r.flipped ? ' (flipped to fit)' : ''}`; }});
    };
    a.addEventListener('click', () => (p.matches(':popover-open') ? p.hidePopover() : open()));
    p.addEventListener('toggle', e => { if (e.newState === 'closed') { stop?.(); stop = null; } report(); });
    const sub = placement$.subscribe(v => { placement = v || 'bottom-start'; if (p.matches(':popover-open')) open(); });
    report();
    signal.addEventListener('abort', () => {
      sub.unsubscribe(); stop?.(); layers.dispose();
      if (p.matches(':popover-open')) p.hidePopover();
      container.replaceChildren();
    });
  });
};

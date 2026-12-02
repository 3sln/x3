import {adopt} from './adopt.js';

// An anchored popover: pick a placement and a presentation, scroll the box until the anchor
// leaves it (the popover closes), or force the bottom sheet.
export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  const sheet$ = driver.property('Bottom sheet', {type: 'checkbox', defaultValue: false});
  driver.panel('Popover', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `
      <div style="position:relative;height:260px;overflow:auto;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)">
        <div style="height:520px;position:relative;padding:24px">
          <button class="x3-secondary" id="a" popovertarget="p">Filters</button>
          <x3ui-popover id="p" label="Filters" placement="bottom-start">
            <div style="display:grid;gap:8px;padding:8px;min-inline-size:12rem">
              <label><input type="checkbox" checked> Unread</label>
              <label><input type="checkbox"> Starred</label>
              <button class="x3-primary" data-done>Done</button>
            </div>
          </x3ui-popover>
        </div>
      </div>
      <p id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></p>`;
    const p = container.querySelector('x3ui-popover'), out = container.querySelector('#out');
    const report = () => { out.textContent = p.open ? `Open as a ${p.presentation}` : ''; };
    p.addEventListener('x3ui-open', report);
    p.addEventListener('x3ui-close', report);
    p.querySelector('[data-done]').addEventListener('click', () => p.hide());
    const subs = [
      placement$.subscribe(v => p.setAttribute('placement', v || 'bottom-start')),
      sheet$.subscribe(v => p.setAttribute('presentation', v ? 'sheet' : 'auto')),
    ];
    report();
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); p.hide(); container.replaceChildren(); });
  });
};

import {adopt} from './adopt.js';

// Tooltips come from the markup: an icon-only control with aria-label (and aria-keyshortcuts)
// or data-tip. Hover with a mouse or pen, or Tab to it. They never show on touch.
export default driver => {
  driver.panel('Tooltips', (container, signal) => {
    adopt(container);
    container.innerHTML = `
      <div style="display:flex;gap:8px;padding:48px 16px;font-size:var(--x3-text-sm);align-items:center">
        <button class="x3-quiet" aria-label="Save" aria-keyshortcuts="Control+S"><x3ui-icon key="check"></x3ui-icon></button>
        <button class="x3-quiet" aria-label="Search" aria-keyshortcuts="Control+K Meta+K"><x3ui-icon key="search"></x3ui-icon></button>
        <button class="x3-quiet" aria-label="More"><x3ui-icon key="more"></x3ui-icon></button>
        <span tabindex="0" data-tip="A plain element with data-tip" data-tip-placement="bottom">hover or focus me</span></div>`;
    signal.addEventListener('abort', () => container.replaceChildren());
  });
};

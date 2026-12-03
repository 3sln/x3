import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A note editor's format toolbar. No tooltip is written anywhere: each icon-only button has an
// aria-label (and aria-keyshortcuts), and the word count has data-tip.
const TOOLS = [['bold', 'Bold', 'Control+B Meta+B'], ['italic', 'Italic', 'Control+I Meta+I'], ['link', 'Add link', 'Control+K Meta+K'],
  null, ['undo', 'Undo', 'Control+Z Meta+Z'], ['redo', 'Redo', 'Control+Shift+Z Meta+Shift+Z']];

export default driver => {
  driver.panel('Editor', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>
        .ed{max-inline-size:32rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);background:var(--x3-surface-1)}
        .ed [role=toolbar]{display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-1);padding:var(--x3-space-1);border-block-end:1px solid var(--x3-line)}
        .ed .sep{inline-size:1px;align-self:stretch;margin:var(--x3-space-1);background:var(--x3-line)}
        .ed .count{margin-inline-start:auto;padding-inline:var(--x3-space-2);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .ed textarea{display:block;inline-size:100%;border:0;background:none;resize:vertical}
        .ed textarea.b{font-weight:var(--x3-weight-strong)}.ed textarea.i{font-style:italic}
      </style>
      <div class="ed"><div role="toolbar" aria-label="Format">
        ${TOOLS.map(t => (t ? `<button class="x3-quiet" data-tool="${t[0]}" aria-label="${t[1]}" aria-keyshortcuts="${t[2]}"${t[0] === 'bold' || t[0] === 'italic' ? ' aria-pressed="false"' : ''}><x3ui-icon key="${t[0]}"></x3ui-icon></button>` : '<span class="sep"></span>')).join('')}
        <span class="count" tabindex="0" data-tip="About 1 minute to read" data-tip-placement="bottom">19 words</span>
      </div><textarea rows="4" aria-label="Note">Follow up with the design team about the launch date. Bring the revenue numbers and the draft press release.</textarea></div>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Hover a toolbar button with a mouse: the tooltip is its aria-label plus the shortcut, written for your platform (⌘B on a Mac).',
      'Slide along to the next button: once one tooltip has shown, the next appears at once.',
      'Press <kbd>Tab</kbd> into the toolbar: keyboard focus shows tooltips too. Hover the word count: any element with data-tip gets one.',
      'On touch (device toolbar with touch), a tap just presses. Press and hold a button to see its name (no shortcut, there is no keyboard); lifting does not press it.',
    ));
    const say = narrate();
    const area = container.querySelector('textarea');
    const toggle = tool => {
      const b = container.querySelector(`[data-tool=${tool}]`), on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      area.classList.toggle(tool[0], on);
      say(`${b.getAttribute('aria-label')} is ${on ? 'on' : 'off'}. The button looks pressed from aria-pressed; its tooltip still says "${b.getAttribute('aria-label')}", because a label names the action, not its state.`);
    };
    // Add link wraps the selection as a Markdown link; the button and its shortcut run the same function.
    const link = () => {
      const {selectionStart: a, selectionEnd: z, value} = area;
      area.setRangeText(`[${value.slice(a, z) || 'link'}](https://example.com)`, a, z, 'select');
      area.focus();
      area.dispatchEvent(new Event('input'));
      say('Add link wrapped the selection as a Markdown link. The button and its shortcut run the same function.');
    };
    container.querySelector('[role=toolbar]').addEventListener('click', e => {
      const tool = e.target.closest?.('[data-tool]')?.dataset.tool;
      if (tool === 'bold' || tool === 'italic') toggle(tool);
      else if (tool === 'link') link();
      else if (tool === 'undo' || tool === 'redo') { area.focus(); document.execCommand(tool); }
    }, {signal});
    area.addEventListener('keydown', e => {
      const tool = {b: 'bold', i: 'italic', k: 'link'}[e.key.toLowerCase()];
      if (tool && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) { e.preventDefault(); tool === 'link' ? link() : toggle(tool); }
    }, {signal});
    area.addEventListener('input', () => { container.querySelector('.count').textContent = `${area.value.split(/\s+/).filter(Boolean).length} words`; }, {signal});
    signal.addEventListener('abort', () => container.replaceChildren());
  });
};

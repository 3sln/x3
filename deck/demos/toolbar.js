import {adopt} from './adopt.js';
import * as toolbar from '@3sln/ui/toolbar';

// A formatting toolbar bound to commands. Drag the width slider: the lowest priority actions fold into
// the more menu, in a fixed order, and the entries share their command (state shows in both). The select
// is pinned and never folds. Arrow keys, Home and End move across the controls; Tab leaves the bar.
export default driver => {
  driver.panel('Toolbar', (container, signal) => {
    const ui = adopt(container);
    toolbar.install(ui);
    container.innerHTML = `
      <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font-size:var(--x3-text-sm)">
        <label style="display:flex;gap:8px;align-items:center">Width <input type="range" id="w" min="6" max="34" value="22" step="0.5" style="inline-size:min(14rem,50%)"> <output id="wv">22rem</output></label>
        <div id="frame" style="inline-size:22rem;max-inline-size:100%;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);padding:4px">
          <x3ui-toolbar aria-label="Format" id="bar">
            <button class="x3-quiet" data-command="tbdemo.undo" data-priority="6"><x3ui-icon key="undo"></x3ui-icon></button>
            <button class="x3-quiet" data-command="tbdemo.redo" data-priority="5"><x3ui-icon key="redo"></x3ui-icon></button>
            <hr>
            <button class="x3-quiet" data-command="tbdemo.bold" data-priority="4"><x3ui-icon key="bold"></x3ui-icon></button>
            <button class="x3-quiet" data-command="tbdemo.italic" data-priority="3"><x3ui-icon key="italic"></x3ui-icon></button>
            <button class="x3-quiet" data-command="tbdemo.code" data-priority="2"><x3ui-icon key="code"></x3ui-icon></button>
            <hr>
            <button class="x3-quiet" data-command="tbdemo.quote" data-priority="1"><x3ui-icon key="quote"></x3ui-icon></button>
            <button class="x3-quiet" data-command="tbdemo.heading"><x3ui-icon key="heading"></x3ui-icon></button>
            <select aria-label="Size"><option>Body</option><option>Large</option></select>
          </x3ui-toolbar>
        </div>
        <label><input type="checkbox" id="lock"> Lock the document (disables every command)</label>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output>
      </div>`;
    const q = s => container.querySelector(s);
    const on = {bold: false, italic: false, code: false};
    let locked = false;
    const offs = [];
    const mk = (name, label, extra = {}) => offs.push(ui.commands.register({name: `tbdemo.${name}`, label, disabled: () => locked && 'The document is locked',
      run: () => { q('#out').textContent = `ran ${name}`; }, ...extra}));
    mk('undo', 'Undo'); mk('redo', 'Redo'); mk('quote', 'Quote'); mk('heading', 'Heading');
    for (const k of Object.keys(on)) mk(k, k[0].toUpperCase() + k.slice(1), {kind: 'toggle', value: () => on[k], run: v => { on[k] = v; q('#out').textContent = `${k} is ${v ? 'on' : 'off'}`; }});
    q('#w').addEventListener('input', e => { q('#frame').style.inlineSize = `${e.target.value}rem`; q('#wv').textContent = `${e.target.value}rem`; }, {signal});
    q('#lock').addEventListener('change', e => { locked = e.target.checked; ui.commands.changed(); }, {signal});
    signal.addEventListener('abort', () => { offs.forEach(o => o()); container.replaceChildren(); });
  });
};

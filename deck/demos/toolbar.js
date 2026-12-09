import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as toolbar from '@3sln/x3/toolbar';
import * as select from '@3sln/x3/select';
import {cell, derive} from '@3sln/dodo/reactive';

// A note editor with a format toolbar. Every button is a command, so the keyboard, the button and its
// entry in More share one state. The pane width stands in for a window being resized.
export default driver => {
  driver.panel('Editor', (container, signal) => {
    const ui = adopt(container), {commands, bindings} = ui;
    toolbar.install(ui);
    select.install(ui);
    const {hint} = explain(container);
    container.append(hint(`Narrow the pane: the least important buttons fold into More. In the note, <kbd>${bindings.format('Mod+B')}</kbd> is Bold.`));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .ed{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-3);font-size:var(--x3-text-sm)}
        .ed label{display:flex;gap:var(--x3-space-2);align-items:center;color:var(--x3-fg-muted)}
        @media (pointer:coarse){.ed input[type=range]{min-block-size:var(--x3-hit)}}
        .ed .pane{inline-size:100%;max-inline-size:100%;box-sizing:border-box;background:var(--x3-surface-2);border-radius:var(--x3-radius-2);padding:var(--x3-space-1)}
        .ed textarea{display:block;inline-size:100%;box-sizing:border-box;margin-block-start:var(--x3-space-1);border:0;resize:none;background:none}
      </style>
      <div class="ed">
        <label>Pane width <input type="range" id="w" min="15" max="100" value="100"></label>
        <div class="pane">
          <x3-toolbar aria-label="Format">
            <button class="x3-quiet" data-command="note.undo" data-priority="4"><x3-icon key="undo"></x3-icon></button>
            <button class="x3-quiet" data-command="note.redo" data-priority="3"><x3-icon key="redo"></x3-icon></button>
            <hr>
            <button class="x3-quiet" data-command="note.bold" data-priority="6"><x3-icon key="bold"></x3-icon></button>
            <button class="x3-quiet" data-command="note.italic" data-priority="5"><x3-icon key="italic"></x3-icon></button>
            <button class="x3-quiet" data-command="note.code" data-priority="2"><x3-icon key="code"></x3-icon></button>
            <hr>
            <button class="x3-quiet" data-command="note.quote" data-priority="1"><x3-icon key="quote"></x3-icon></button>
            <x3-select aria-label="Text size"><option>Body</option><option>Large</option></x3-select>
          </x3-toolbar>
          <textarea rows="3" aria-label="Note">Meeting notes: ship the beta on Friday, then plan the docs sprint.</textarea>
        </div>
      </div>`;
    container.append(app);
    const $ = s => app.querySelector(s), note = $('textarea');
    // the editor's state is one cell: the format plus its undo and redo stacks; commands derive from it
    const doc = cell({fmt: {bold: false, italic: false, code: false, quote: false}, past: [], future: []});
    const apply = () => {
      const {fmt} = doc.getValue();
      // pressed state is the editor's own: it marks its buttons from its format (the toolbar's menu entries follow them)
      for (const k of Object.keys(fmt)) app.querySelector(`[data-command="note.${k}"]`)?.setAttribute('aria-pressed', String(fmt[k]));
      Object.assign(note.style, {fontWeight: fmt.bold ? '700' : '', fontStyle: fmt.italic || fmt.quote ? 'italic' : '',
        fontFamily: fmt.code ? 'var(--x3-font-mono, monospace)' : '', paddingInlineStart: fmt.quote ? '1em' : ''});
    };
    const offApply = doc.onDirty(apply);
    const set = (k, v) => doc.update(d => ({fmt: {...d.fmt, [k]: v}, past: [...d.past, d.fmt], future: []}));
    const toggle = (k, label, keys) => ({name: `note.${k}`, label, keys, allowInEditable: true, run: () => set(k, !doc.getValue().fmt[k])});
    const offs = [commands.register([
      {name: 'note.undo', label: 'Undo', keys: ['Mod+Z'], allowInEditable: true, disabled: derive([doc], d => !d.past.length && 'Nothing to undo'),
        run: () => doc.update(d => ({fmt: d.past.at(-1), past: d.past.slice(0, -1), future: [...d.future, d.fmt]}))},
      {name: 'note.redo', label: 'Redo', keys: ['Mod+Shift+Z'], allowInEditable: true, disabled: derive([doc], d => !d.future.length && 'Nothing to redo'),
        run: () => doc.update(d => ({fmt: d.future.at(-1), future: d.future.slice(0, -1), past: [...d.past, d.fmt]}))},
      toggle('bold', 'Bold', ['Mod+B']), toggle('italic', 'Italic', ['Mod+I']), toggle('code', 'Code', ['Mod+E']), toggle('quote', 'Quote', ['Mod+>']),
    ])];
    $('#w').addEventListener('input', e => { $('.pane').style.inlineSize = `${e.target.value}%`; }, {signal});
    apply();
    signal.addEventListener('abort', () => { offs.forEach(o => o()); offApply(); container.replaceChildren(); });
  });
};

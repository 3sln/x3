import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import * as toolbar from '@3sln/ui/toolbar';
import * as select from '@3sln/ui/select';
import {cell, derive} from '@3sln/dodo/reactive';

// A note editor with a format toolbar. Every button is a command, so the keyboard, the button and its
// entry in More share one state. The pane width stands in for a window being resized.
export default driver => {
  driver.panel('Editor', (container, signal) => {
    const ui = adopt(container), {commands, bindings} = commandSystem(ui);
    toolbar.install(ui, {commands});
    select.install(ui);
    const {steps, narrate} = explain(container);
    const mod = bindings.format('Mod+B');
    container.append(steps(
      'Drag <b>Pane width</b> down: the least important buttons fold into <b>More</b> (⋯), always in the same order. The text size select goes last, into a Text size submenu of <b>More</b>.',
      `<span class="fine">Click in the note and press <kbd>${mod}</kbd>: Bold turns on, and the B button (or its entry in More) shows it. Then press <kbd>${bindings.format('Mod+Z')}</kbd> to undo it.</span><span class="touch">Tap <b>Bold</b>: the note turns bold and the button shows it. Tap <b>⋯</b> for the folded buttons: tapping one runs it.</span>`,
      '<span class="fine">Hover a dimmed button to read why it is unavailable, and press <kbd>Tab</kbd> into the toolbar to move along it with the arrow keys.</span><span class="touch">Undo and Redo are dimmed until there is something to undo or redo. Open <b>⋯</b> to read the reason under each one, or press and hold a dimmed button on the bar; hold any button to read its name.</span>'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .demo-try .touch{display:none}
        @media (pointer:coarse){.demo-try .touch{display:inline}.demo-try .fine{display:none}}
        .ed{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-2);font-size:var(--x3-text-sm)}
        @media (pointer:coarse){.ed input[type=range]{min-block-size:var(--x3-hit)}}
        .ed .pane{inline-size:100%;max-inline-size:100%;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);padding:var(--x3-space-1)}
        .ed textarea{display:block;inline-size:100%;box-sizing:border-box;border:0;border-block-start:1px solid var(--x3-line);border-radius:0;resize:none;background:none}
      </style>
      <div class="ed">
        <label>Pane width <input type="range" id="w" min="15" max="100" value="100"></label>
        <div class="pane">
          <x3ui-toolbar aria-label="Format">
            <button class="x3-quiet" data-command="note.undo" data-priority="4"><x3ui-icon key="undo"></x3ui-icon></button>
            <button class="x3-quiet" data-command="note.redo" data-priority="3"><x3ui-icon key="redo"></x3ui-icon></button>
            <hr>
            <button class="x3-quiet" data-command="note.bold" data-priority="6"><x3ui-icon key="bold"></x3ui-icon></button>
            <button class="x3-quiet" data-command="note.italic" data-priority="5"><x3ui-icon key="italic"></x3ui-icon></button>
            <button class="x3-quiet" data-command="note.code" data-priority="2"><x3ui-icon key="code"></x3ui-icon></button>
            <hr>
            <button class="x3-quiet" data-command="note.quote" data-priority="1"><x3ui-icon key="quote"></x3ui-icon></button>
            <x3ui-select aria-label="Text size"><option>Body</option><option>Large</option></x3ui-select>
          </x3ui-toolbar>
          <textarea rows="3" aria-label="Note">Meeting notes: ship the beta on Friday, then plan the docs sprint.</textarea>
        </div>
      </div>`;
    container.append(app);
    const say = narrate();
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
    const toggle = (k, label, keys) => ({name: `note.${k}`, label, keys, allowInEditable: true, run: (_, m) => {
      const v = !doc.getValue().fmt[k];
      set(k, v);
      say(`${label} turned ${v ? 'on' : 'off'} ${m.source === 'key' ? 'from the keyboard' : 'from the toolbar'}. The button and its menu entry follow the editor's format, whichever way the command ran.`);
    }});
    const offs = [commands.register([
      {name: 'note.undo', label: 'Undo', keys: ['Mod+Z'], allowInEditable: true, disabled: derive([doc], d => !d.past.length && 'Nothing to undo'),
        run: () => doc.update(d => ({fmt: d.past.at(-1), past: d.past.slice(0, -1), future: [...d.future, d.fmt]}))},
      {name: 'note.redo', label: 'Redo', keys: ['Mod+Shift+Z'], allowInEditable: true, disabled: derive([doc], d => !d.future.length && 'Nothing to redo'),
        run: () => doc.update(d => ({fmt: d.future.at(-1), future: d.future.slice(0, -1), past: [...d.past, d.fmt]}))},
      toggle('bold', 'Bold', ['Mod+B']), toggle('italic', 'Italic', ['Mod+I']), toggle('code', 'Code', ['Mod+E']), toggle('quote', 'Quote', ['Mod+>']),
    ])];
    const bar = $('x3ui-toolbar');
    $('#w').addEventListener('input', e => { $('.pane').style.inlineSize = `${e.target.value}%`; }, {signal});
    bar.addEventListener('x3ui-overflow', e => {
      const n = e.detail.folded.length;
      say(n ? `${n} button${n > 1 ? 's' : ''} folded into More: the lowest data-priority goes first. A fold never leaves a gap, and More lists them in toolbar order.`
        : 'Everything fits again, so More is gone.');
    }, {signal});
    apply();
    signal.addEventListener('abort', () => { offs.forEach(o => o()); offApply(); container.replaceChildren(); });
  });
};

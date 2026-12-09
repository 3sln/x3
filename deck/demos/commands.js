import {adopt} from './adopt.js';
import {commandSystem} from './command-system.js';
import {explain} from './explain.js';
import {cell, derive} from '@3sln/dodo/reactive';

// A note editor. Its state is cells: the format and the undo history. Bold, Italic and Undo are
// registered once as commands (dispatches: they hold no state); the toolbar buttons and the keyboard shortcuts are
// two ways of running the same command. The B and I buttons' pressed state is the editor's own: it sets
// aria-pressed from its format cell. Undo's `when` is a UI flag that
// follows the history cell, so it is available only while there is an edit to undo.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {commands, flags, bindings} = commandSystem(ui);
    const {steps, narrate} = explain(container);
    const k = combo => `<kbd>${bindings.format(combo)}</kbd>`;
    container.append(steps(
      `Type in the note. <b>Undo</b> lights up: there is now something to undo.`,
      `Press ${k('Mod+B')} while typing. The note turns bold and the <b>B</b> button turns on with it.`,
      `Hover a button to see its shortcut, then click <b>Undo</b> or press ${k('Mod+Z')} until it dims again.`,
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .note{display:grid;gap:var(--x3-space-2);max-inline-size:36rem}
        .note .bar{display:flex;gap:var(--x3-space-1)}
        .note textarea{inline-size:100%;min-block-size:5.5rem}
        .note .b{font-weight:700} .note .i{font-style:italic}
      </style>
      <div class="note">
        <div class="bar">
          <button class="x3-quiet" data-command="note.bold"></button>
          <button class="x3-quiet" data-command="note.italic"></button>
          <button class="x3-quiet" data-command="note.undo"></button>
        </div>
        <textarea aria-label="Note">Pick up eggs, milk and coffee on the way home.</textarea>
      </div>`;
    container.append(app);
    const say = narrate();
    const note = app.querySelector('textarea');
    // The editor's own state, as cells: change a cell and every bound control repaints.
    const fmt = cell({b: false, i: false}), history = cell([]);
    let last = 0;
    const paint = () => {
      const f = fmt.getValue();
      note.classList.toggle('b', f.b); note.classList.toggle('i', f.i);
      // content state is the app's: its own buttons show it
      app.querySelector('[data-command="note.bold"]').setAttribute('aria-pressed', String(f.b));
      app.querySelector('[data-command="note.italic"]').setAttribute('aria-pressed', String(f.i));
    };
    const offPaint = fmt.onDirty(paint);
    const remember = () => history.update(h => [...h, {text: note.value, ...fmt.getValue()}]);
    note.addEventListener('beforeinput', () => {
      if (!history.getValue().length) say('The note has an edit now, so the editor sets its “can undo” flag and Undo becomes available.');
      if (Date.now() - last > 1000) remember(); // one undo step per burst of typing
      last = Date.now();
    }, {signal});
    // Keep focus in the note when a toolbar button is pressed.
    app.querySelector('.bar').addEventListener('mousedown', e => e.preventDefault(), {signal});

    flags.define('note.canUndo', {label: 'There is an edit to undo'});
    flags.set('note.canUndo', derive([history], h => h.length > 0)); // the flag follows the history
    const toggle = (name, label, icon, key, prop) => ({
      name, label, icon, group: 'Format', keys: [key], allowInEditable: true,
      run: () => { remember(); fmt.update(f => ({...f, [prop]: !f[prop]})); },
    });
    const off = commands.register([
      toggle('note.bold', 'Bold', 'bold', 'Mod+B', 'b'),
      toggle('note.italic', 'Italic', 'italic', 'Mod+I', 'i'),
      {name: 'note.undo', label: 'Undo', icon: 'undo', group: 'Edit', keys: ['Mod+Z'], allowInEditable: true,
        when: flags.cell('note.canUndo'), unavailable: 'Nothing to undo',
        run: () => {
          const h = history.getValue(), {text, b, i} = h.at(-1);
          note.value = text;
          fmt.setValue({b, i});
          history.setValue(h.slice(0, -1));
        }},
    ]);
    const unbind = commands.bindAll(app);
    paint();

    const from = s => (s === 'key' ? 'from the keyboard' : 'from the toolbar');
    commands.addEventListener('invoke', ({detail: d}) => {
      if (!d.name.startsWith('note.')) return;
      if (d.name === 'note.undo') say(history.getValue().length ? `Undone ${from(d.source)}. More edits are left to undo.` : 'Nothing left to undo: the history cell is empty, so the flag that follows it turns off, the button dims and the shortcut stops.');
      else say(`${d.name === 'note.bold' ? 'Bold' : 'Italic'} turned ${fmt.getValue()[d.name === 'note.bold' ? 'b' : 'i'] ? 'on' : 'off'} ${from(d.source)}. The button follows the editor's format, whichever way the command ran.`);
    }, {signal});
    commands.addEventListener('refused', ({detail: d}) => {
      if (d.name === 'note.undo') say(`Undo is unavailable (“${d.why}”). Edit the note first.`);
    }, {signal});

    signal.addEventListener('abort', () => { unbind(); off(); offPaint(); flags.set('note.canUndo', false); container.replaceChildren(); });
  });
};

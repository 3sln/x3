import {adopt} from './adopt.js';
import {spine} from './spine.js';
import {explain} from './explain.js';

// A note editor. Bold, Italic and Undo are registered once as commands; the toolbar buttons and the
// keyboard shortcuts are two ways of running the same command, so they always agree. Undo is
// available only while the note has an edit to undo (a context flag the editor sets from its history).
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {commands, context, keys} = spine(ui);
    const {steps, narrate} = explain(container);
    const k = combo => `<kbd>${keys.format(combo)}</kbd>`;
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
    let fmt = {b: false, i: false}, history = [], last = 0;

    // The editor's own state. After changing it, tell the registry so every bound control repaints.
    const paint = () => { note.classList.toggle('b', fmt.b); note.classList.toggle('i', fmt.i); };
    const remember = () => { history.push({text: note.value, ...fmt}); context.set('note.canUndo', true); };
    note.addEventListener('beforeinput', () => {
      if (!history.length) say('The note has an edit now, so the editor sets its “can undo” flag and Undo becomes available.');
      if (Date.now() - last > 1000) remember(); // one undo step per burst of typing
      last = Date.now();
    }, {signal});
    // Keep focus in the note when a toolbar button is pressed.
    app.querySelector('.bar').addEventListener('mousedown', e => e.preventDefault(), {signal});

    context.define('note.canUndo', {label: 'There is an edit to undo'});
    const toggle = (name, label, icon, key, prop) => ({
      name, label, icon, kind: 'toggle', group: 'Format', keys: [key], allowInEditable: true,
      value: () => fmt[prop],
      run: on => { remember(); fmt = {...fmt, [prop]: on}; paint(); },
    });
    const off = commands.register([
      toggle('note.bold', 'Bold', 'bold', 'Mod+B', 'b'),
      toggle('note.italic', 'Italic', 'italic', 'Mod+I', 'i'),
      {name: 'note.undo', label: 'Undo', icon: 'undo', group: 'Edit', keys: ['Mod+Z'], allowInEditable: true,
        when: 'note.canUndo', unavailable: 'Nothing to undo',
        run: () => {
          const {text, b, i} = history.pop();
          note.value = text;
          fmt = {b, i};
          paint();
          context.set('note.canUndo', history.length > 0);
        }},
    ]);
    const unbind = commands.bindAll(app);

    const from = s => (s === 'key' ? 'from the keyboard' : 'from the toolbar');
    commands.addEventListener('invoke', ({detail: d}) => {
      if (!d.name.startsWith('note.')) return;
      if (d.name === 'note.undo') say(history.length ? `Undone ${from(d.source)}. More edits are left to undo.` : 'Nothing left to undo, so the editor clears its flag: the button dims and the shortcut stops.');
      else say(`${d.name === 'note.bold' ? 'Bold' : 'Italic'} turned ${d.value ? 'on' : 'off'} ${from(d.source)}. The button follows because button and key run the same command.`);
    }, {signal});
    commands.addEventListener('refused', ({detail: d}) => {
      if (d.name === 'note.undo') say(`Undo is unavailable (“${d.why}”). Edit the note first.`);
    }, {signal});

    signal.addEventListener('abort', () => { unbind(); off(); context.set('note.canUndo', false); container.replaceChildren(); });
  });
};

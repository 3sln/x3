import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import * as km from '@3sln/ui/keymap';
import {cell} from '@3sln/dodo/reactive';

// A voice recorder with its "Keyboard shortcuts" preferences. The app registers commands with default
// shortcuts (Skip has two: L forward, J back, the same command with a different value for its parameter); Export has none.
// The keymap shows shortcuts while Alt is held or a sequence waits, and the editor lets the user change,
// remove and add them. Changes are saved for this app ("deck-keymap-demo"), so they survive a reload.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {bindings, commands, flags} = commandSystem(ui), keymap = km.install(ui, {commands});
    const {steps, narrate} = explain(container);
    const k = c => `<kbd>${bindings.format(c)}</kbd>`;
    const held = fam => (fam === 'Alt' ? (bindings.isMac ? '⌥' : 'Alt') : bindings.isMac ? '⌘' : 'Ctrl');
    container.append(steps(
      `Press ${k('l')} and ${k('j')}: the playhead jumps 10 s either way. Both are shortcuts of one command, <b>Skip</b>, each carrying its own value for the command's one parameter.`,
      `Under <b>Keyboard shortcuts</b>, <b>Export</b> has none: press <b>Add shortcut</b>, then a chord. It works at once and survives a reload. (Recording needs a keyboard.)`,
      `Press a shortcut in the list to change or remove it. Under <b>Advanced</b>, choose when it works (for example only while recording).`,
      `Hold <kbd>${held('Alt')}</kbd> for half a second: the shortcuts that work right now appear.`,
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .rec{display:grid;gap:var(--x3-space-3);max-inline-size:40rem}
        .rec .bar{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap}
        .rec h4{margin:0}
      </style>
      <div class="rec">
        <div class="bar">
          <button class="x3-primary" data-command="rec.toggle">Record</button>
          <button class="x3-secondary" data-command="rec.export">Export</button>
          <button class="x3-quiet" data-edit>Keyboard shortcuts…</button>
          <span id="status"></span>
        </div>
        <h4>Keyboard shortcuts</h4>
      </div>
      <x3ui-key-hints></x3ui-key-hints>`;
    container.append(app);
    app.querySelector('[data-edit]').addEventListener('click', () => keymap.edit());
    const say = narrate();
    const status = app.querySelector('#status');
    const recording = cell(false), at = cell(60);
    const paint = () => {
      status.textContent = `${recording.getValue() ? 'Recording · ' : ''}at ${at.getValue()} s of 300`;
      app.querySelector('[data-command="rec.toggle"]').setAttribute('aria-pressed', String(recording.getValue())); // the recorder's own state
    };

    keymap.load('deck-keymap-demo'); // apply this user's saved changes
    flags.define('rec.recording', {label: 'Recording'});
    flags.set('rec.recording', recording); // the flag follows the recorder's own cell
    const off = commands.register([
      {name: 'rec.toggle', label: 'Record', group: 'Recorder', keys: ['Alt+R'],
        run: () => { recording.setValue(!recording.getValue()); paint(); }},
      {name: 'rec.skip', label: 'Skip', group: 'Recorder', params: [{id: 'seconds', label: 'Seconds', type: 'number', min: -300, max: 300, default: 10}],
        keys: [{keys: 'l', args: {seconds: 10}}, {keys: 'j', args: {seconds: -10}}],
        run: ({seconds}) => { at.setValue(Math.max(0, Math.min(300, at.getValue() + seconds))); paint(); say(`Skip ran with its shortcut's own value (${seconds > 0 ? '+' : ''}${seconds} s): now at ${at.getValue()} s.`); }},
      {name: 'rec.export', label: 'Export', group: 'Recorder', run: () => say('Exported. Your shortcut runs the same command as the button.')},
      {name: 'rec.go.library', label: 'Go to Library', group: 'Navigate', keys: ['g l'], run: () => say('Library.')},
    ]);
    const unbind = commands.bindAll(app);
    const editor = document.createElement('x3ui-keymap-editor');
    editor.filter = row => row.id.startsWith('rec.');
    app.querySelector('.rec').append(editor);
    paint();

    keymap.addEventListener('hold', ({detail}) => {
      if (detail) say(`Holding ${held(detail.fam)} lists what it can do right now. Nothing runs until you press a letter; a quick tap shows nothing.`);
    }, {signal});
    keymap.addEventListener('change', () => say('Saved for this app. The buttons, the hints and the shortcut itself follow at once.'), {signal});

    signal.addEventListener('abort', () => {
      unbind();
      off();
      flags.set('rec.recording', false);
      container.replaceChildren();
    });
  });
};

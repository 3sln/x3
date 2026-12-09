import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as km from '@3sln/x3/keymap';
import {cell} from '@3sln/dodo/reactive';

// A voice recorder with its "Keyboard shortcuts" preferences. The app registers commands with default
// shortcuts (Skip has two: L forward, J back, the same command with a different value for its parameter); Export has none.
// The keymap shows shortcuts while Alt is held or a sequence waits, and the editor lets the user change,
// remove and add them. Changes are saved for this app ("deck-keymap-demo"), so they survive a reload.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {bindings, commands, flags} = ui, keymap = km.install(ui);
    const {hint, narrate} = explain(container);
    const k = c => `<kbd>${bindings.format(c)}</kbd>`;
    container.append(hint(`Press ${k('l')} or ${k('j')} to skip, or hold <kbd>${bindings.isMac ? '⌥' : 'Alt'}</kbd> to see what works now.`));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .rec{display:grid;gap:var(--x3-space-3);max-inline-size:40rem}
        .rec .bar{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap}
        .rec h4{margin:0}
      </style>
      <div class="rec">
        <div class="bar">
          <button class="x3-primary" data-command="rec.toggle">Record</button>
          <button class="x3-quiet" data-command="rec.export">Export</button>
          <span id="status"></span>
        </div>
      </div>
      <x3-key-hints></x3-key-hints>`;
    container.append(app);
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
        run: ({seconds}) => { at.setValue(Math.max(0, Math.min(300, at.getValue() + seconds))); paint(); }},
      {name: 'rec.export', label: 'Export', group: 'Recorder', run: () => say('Exported.')},
      {name: 'rec.go.library', label: 'Go to Library', group: 'Navigate', keys: ['g l'], run: () => say('Library.')},
    ]);
    const unbind = commands.bindAll(app);
    const editor = document.createElement('x3-keymap-editor');
    editor.filter = row => row.id.startsWith('rec.');
    app.querySelector('.rec').append(editor);
    paint();

    keymap.addEventListener('change', () => say('Saved for this app: it survives a reload.'), {signal});

    signal.addEventListener('abort', () => {
      unbind();
      off();
      flags.set('rec.recording', false);
      container.replaceChildren();
    });
  });
};

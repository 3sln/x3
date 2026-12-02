import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import * as km from '@3sln/ui/keymap';
import {cell} from '@3sln/ui/cell';

// A voice recorder with its "Keyboard shortcuts" settings. The app registers commands with default
// keys; the keymap shows them while Alt is held or a sequence is waiting, and the editor lets the user
// change them. Changes are saved for this app ("deck-keymap-demo"), so they survive a reload.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {keys, commands, context} = spine(ui), keymap = km.install(ui, {keys});
    const {steps, narrate} = explain(container);
    const k = c => `<kbd>${keys.format(c)}</kbd>`;
    const held = fam => (fam === 'Alt' ? (keys.isMac ? '⌥' : 'Alt') : keys.isMac ? '⌘' : 'Ctrl');
    container.append(steps(
      `Hold <kbd>${held('Alt')}</kbd> for half a second: the shortcuts that work right now appear. Start recording and hold it again: <b>Add marker</b> joins them.`,
      `Press ${k('g')} and wait: the keys that can follow appear.`,
      `Under <b>Keyboard shortcuts</b>, press <b>Record</b> on a row, then a new chord. It works at once and is still there after a reload.`,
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
          <button class="x3-secondary" data-command="rec.marker">Add marker</button>
          <span id="status"></span>
        </div>
        <h4>Keyboard shortcuts</h4>
      </div>
      <x3ui-key-hints></x3ui-key-hints>`;
    container.append(app);
    const say = narrate();
    const status = app.querySelector('#status');
    const recording = cell(false);
    let markers = 0, page = 'Library';
    const paint = () => { status.textContent = `${page}${recording.getValue() ? ` · recording · ${markers} marker${markers === 1 ? '' : 's'}` : ''}`; };

    keymap.load('deck-keymap-demo'); // apply this user's saved remaps
    context.define('rec.recording', {label: 'Recording'});
    context.set('rec.recording', recording); // the flag follows the recorder's own cell
    const go = name => ({name: `rec.go.${name.toLowerCase()}`, label: `Go to ${name}`, group: 'Navigate', keys: [`g ${name[0].toLowerCase()}`],
      run: () => { page = name; paint(); }});
    const off = commands.register([
      {name: 'rec.toggle', label: 'Record', kind: 'toggle', group: 'Recorder', keys: ['Alt+R'], value: recording,
        run: on => { markers = 0; recording.setValue(on); paint(); }},
      {name: 'rec.marker', label: 'Add marker', group: 'Recorder', keys: ['Alt+M'], when: context.cell('rec.recording'), unavailable: 'Start recording first',
        run: () => { markers++; paint(); }},
      go('Library'), go('Settings'),
    ]);
    const unbind = commands.bindAll(app);
    const editor = document.createElement('x3ui-keymap-editor');
    editor.filter = entry => entry.id.startsWith('rec.');
    app.querySelector('.rec').append(editor);
    paint();

    keymap.addEventListener('hold', ({detail}) => {
      if (detail) say(`Holding ${held(detail.fam)} lists what it can do right now. Nothing runs until you press a letter; a quick tap shows nothing.`);
    }, {signal});
    keymap.addEventListener('change', () => say('Saved for this app. The buttons, the hints and the shortcut itself use the new keys straight away.'), {signal});
    keys.addEventListener('pending', ({detail}) => {
      if (detail && !detail.deadEnd) say(`${keys.format(detail.prefix)} starts a sequence; the hint waits a moment, so typing it quickly never flashes.`);
    }, {signal});

    signal.addEventListener('abort', () => {
      unbind();
      off();
      context.set('rec.recording', false);
      container.replaceChildren();
    });
  });
};

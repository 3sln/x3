import {adopt} from './adopt.js';
import * as km from '@3sln/ui/keymap';

// A tiny "app" with chords in three contexts (always, recording, a sequence), the passive
// hold-modifier hint, the sequence hint and the editor. Remaps persist in localStorage under
// x3ui:v1:app:deck-keymap-demo:keys, so reload the page and they are still there.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), keymap = km.install(ui);
    const {keys, context} = ui;
    container.innerHTML = `
      <style>
        .km{font-size:var(--x3-text-sm);display:grid;gap:12px;max-inline-size:44rem}
        .km .row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
        .km ol{margin:0;padding-inline-start:1.1rem;max-block-size:6rem;overflow:auto}
        .km kbd{font:var(--x3-text-xs) var(--x3-font-mono,ui-monospace,monospace)}
      </style>
      <div class="km">
        <p style="margin:0">Hold <kbd id="alt"></kbd> for about half a second: the chords that work right now appear, and go when you let go.
          Tap it and nothing happens. Press <kbd id="g"></kbd> and wait: the keys that can follow appear.
          Tick "Recording" and <kbd id="r"></kbd> joins the Alt list.</p>
        <div class="row">
          <label><input type="checkbox" id="rec"> Recording (a context flag)</label>
          <label><input type="checkbox" id="hold" checked> Hold hints</label>
          <label><input type="checkbox" id="mod"> Hold the Mod key too (900 ms)</label>
          <label>Alt delay <select id="delay"><option value="450">450 ms</option><option value="250">250 ms</option><option value="800">800 ms</option></select></label>
        </div>
        <ol id="log" aria-label="What ran"></ol>
        <x3ui-keymap-editor></x3ui-keymap-editor>
        <x3ui-key-hints></x3ui-key-hints>
      </div>`;
    const q = s => container.querySelector(s);
    const log = text => { const li = document.createElement('li'); li.textContent = text; q('#log').prepend(li); };

    context.define('demo.recording', {label: 'Recording'});
    keymap.load('deck-keymap-demo');

    const defs = [
      ['demo.bold', 'Alt+B', 'Bold', 'Text'],
      ['demo.note', 'Alt+N', 'New note', 'Text'],
      ['demo.record', 'Alt+R', 'Stop recording', 'Recording', 'demo.recording'],
      ['demo.marker', 'Alt+M', 'Add marker', 'Recording', 'demo.recording'],
      ['demo.save', 'Mod+Shift+L', 'Save a copy', 'File'],
      ['demo.home', 'g h', 'Go home', 'Navigate'],
      ['demo.docs', 'g d', 'Go to docs', 'Navigate'],
      ['demo.search', '/', 'Search', 'Navigate'],
    ];
    const offs = defs.map(([id, k, label, group, when]) => keys.bind({id, keys: k, label, group, when, run: () => log(`${label} (${keys.format(keys.keysOf(id)[0])})`)}));
    q('#alt').textContent = keys.isMac ? '⌥' : 'Alt';
    q('#g').textContent = keys.format('g');
    q('#r').textContent = keys.format('Alt+R');

    const apply = () => keymap.configure({holdHints: q('#hold').checked, holdMod: q('#mod').checked, holdDelay: {Alt: Number(q('#delay').value)}});
    apply();
    for (const id of ['#hold', '#mod', '#delay']) q(id).addEventListener('change', apply, {signal});
    q('#rec').addEventListener('change', e => context.set('demo.recording', e.target.checked), {signal});

    signal.addEventListener('abort', () => {
      offs.forEach(o => o());
      for (const [id] of defs) keys.remap(id, null); // the page's registry only; the saved remaps stay in storage
      keymap.configure({holdHints: true, holdMod: null, holdDelay: {Alt: 450, Mod: 900}});
      context.set('demo.recording', false);
      container.replaceChildren();
    });
  });
};

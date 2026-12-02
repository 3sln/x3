import {adopt} from './adopt.js';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import * as km from '@3sln/ui/keymap';

// A small tomo-like app inside <x3ui-nook-frame>: a tab bar whose last cell is a <x3ui-nook-dock>
// ("More" is the fallback when the nook is off), commands for the tabs and a couple of verbs with
// `quick` slots, and the app's own CSS hiding the tab bar while the nook floats. The switch is bound to
// the `nook.enabled` command, the same one the palette and nook's own menu use. "Open a dialog"
// suspends the nook; "Open the reader" registers a nook scope for its dialog, so the nook moves in.
// "The guide" opens nook's hands-on guide; "First-run hint again" forgets that the hint was shown.
export default driver => {
  driver.panel('Nook frame', (container, signal) => {
    const ui = adopt(container);
    const n = nook.install(ui, {toast: toast.install(ui), keymap: km.install(ui)});
    container.innerHTML = `
      <style>
        .app{display:grid;gap:12px;font-size:var(--x3-text-sm);max-inline-size:36rem}
        .tabbar{display:flex;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);overflow:hidden}
        .tabbar > *{flex:1;display:grid;place-items:center;min-block-size:3rem;text-decoration:none;color:inherit}
        .tabbar [aria-current]{color:var(--x3-accent-text);font-weight:600}
        x3ui-nook-frame:state(floating) .tabbar{display:none}
        .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      </style>
      <x3ui-nook-frame app="nook-demo">
        <div class="app">
          <div class="bar">
            <button class="x3-secondary" data-command="nook.enabled">Nook</button>
            <label><input type="checkbox" id="dock" checked> The app offers a dock</label>
            <button class="x3-secondary" id="modal">Open a dialog</button>
            <button class="x3-secondary" id="reader">Open the reader</button>
            <button class="x3-secondary" id="guide">The guide</button>
            <button class="x3-secondary" id="hint">First-run hint again</button>
          </div>
          <p style="margin:0">Turn the nook on. With the dock it is the tab bar's last cell; without it the handle floats in the
            page corner and the tab bar hides (app CSS on <code>:state(floating)</code>). Click it for everything, right-click for
            nook options. The field keeps its text: nothing remounts.</p>
          <input placeholder="Type here, then toggle the nook" style="inline-size:100%">
          <nav class="tabbar" aria-label="Sections">
            <a href="#home" data-tab="home" aria-current="page">Home</a><a href="#library" data-tab="library">Library</a>
            <x3ui-nook-dock label="More"><a href="#more">More</a></x3ui-nook-dock>
          </nav>
          <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output>
        </div>
        <dialog id="d" aria-label="A dialog"><form method="dialog" style="display:grid;gap:12px">
          <p>The nook is suspended while this dialog is open.</p><button class="x3-primary">Close</button></form></dialog>
        <dialog id="r" aria-label="Reader"><div style="display:grid;gap:12px;min-inline-size:16rem;max-inline-size:24rem;padding-block-end:4rem">
          <p id="page">Chapter one. The nook moved into this dialog and shows only the reader's items.</p></div></dialog>
      </x3ui-nook-frame>`;
    const $ = s => container.querySelector(s);
    const say = t => { $('#out').textContent = t; };
    let tab = 'home', playing = false, dark = false;
    const go = name => () => {
      tab = name;
      for (const a of container.querySelectorAll('[data-tab]')) a.toggleAttribute('aria-current', a.dataset.tab === name);
      say(`went to ${name}`);
    };
    const offs = [ui.commands.register([
      {name: 'demo.go.home', label: 'Home', icon: 'home', group: 'Go to', quick: 30, current: () => tab === 'home', run: go('home')},
      {name: 'demo.go.library', label: 'Library', icon: 'book', group: 'Go to', quick: 20, run: go('library')},
      {name: 'demo.search', label: 'Search', icon: 'search', group: 'Go to', quick: 10, run: () => say('search')},
      {name: 'demo.play', label: () => (playing ? 'Pause' : 'Play'), icon: () => (playing ? 'pause' : 'play'), group: 'Now playing', quick: 90,
        run: () => { playing = !playing; say(playing ? 'playing' : 'paused'); }},
      {name: 'demo.dark', kind: 'toggle', label: 'Dark reading', icon: 'dark', group: 'View', quick: 5, value: () => dark, run: v => { dark = v; say(`dark ${v}`); }},
      {name: 'demo.sync', label: 'Sync now', icon: 'download', group: 'App', disabled: () => 'offline', run() {}},
    ])];
    offs.push(ui.commands.bindAll(container));
    $('#dock').addEventListener('change', e => $('x3ui-nook-dock').toggleAttribute('disabled', !e.target.checked), {signal});
    $('#modal').addEventListener('click', () => $('#d').showModal(), {signal});
    const r = $('#r');
    let size = 'M';
    offs.push(n.scope('reader', [
      {name: 'demo.reader.size', kind: 'choice', label: 'Text size', icon: 'bold', quick: 2,
        options: [{value: 'M', label: 'Medium'}, {value: 'L', label: 'Large'}], value: () => size,
        run: v => { size = v; $('#page').style.fontSize = v === 'L' ? '1.25rem' : ''; }},
      {name: 'demo.reader.close', label: 'Close the reader', icon: 'close', quick: 1, run: () => r.close()},
    ], {layer: r}));
    $('#reader').addEventListener('click', () => r.showModal(), {signal});
    // the guide is nook's own (also in nook options and on Alt+G); the hint shows once per app, so the demo can forget it
    $('#guide').addEventListener('click', () => n.frame?.open('guide'), {signal});
    $('#hint').addEventListener('click', () => n.frame?.setPref({hinted: false}), {signal});
    signal.addEventListener('abort', () => { offs.forEach(f => f()); for (const d of container.querySelectorAll('dialog[open]')) d.close(); container.replaceChildren(); });
  });
};

import {adopt} from './adopt.js';
import {createPalette, install} from '@3sln/ui/palette';

// The command palette over a handful of commands: a plain one, a toggle that stays open, a choice and a range that
// ask in the same field, one that only exists while a context flag is on (its chip says why), and a disabled one that
// "Show unavailable" lists dimmed. Mod+K or Mod+Shift+P opens it, from anywhere on the page.
export default driver => {
  driver.panel('Command palette', (container, signal) => {
    const ui = adopt(container), palette = install(ui);
    const {commands, context} = ui;
    container.innerHTML = `
      <div style="display:grid;gap:12px;font-size:var(--x3-text-sm);max-inline-size:36rem">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button class="x3-secondary" id="open">Open the palette</button>
          <label><input type="checkbox" id="sel"> A row is selected (a context flag)</label>
          <label><input type="checkbox" id="all"> Show unavailable</label></div>
        <p style="margin:0">Press <kbd id="hint"></kbd> anywhere. Type to filter, <b>&gt;</b> is optional. Toggle “Dark mode” and watch it stay open; pick “Theme” or “Volume” to choose in the same field; tick the box to make “Delete row” appear with its context chip.</p>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output>
      </div>`;
    const q = s => container.querySelector(s);
    const say = t => { q('#out').textContent = t; };
    let dark = false, theme = 'auto', volume = 40;
    context.define('demo.selected', {label: 'A row is selected'});
    const offs = commands.register([
      {name: 'demo.hello', label: 'Say hello', description: 'A plain command', group: 'Demo', icon: 'bell', run: () => say('hello')},
      {name: 'demo.dark', label: 'Dark mode', kind: 'toggle', group: 'View', value: () => dark, run: v => { dark = v; say(`dark mode ${v ? 'on' : 'off'}`); }},
      {name: 'demo.theme', label: 'Theme', kind: 'choice', group: 'View', value: () => theme, run: v => { theme = v; say(`theme ${v}`); },
        options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}, {value: 'auto', label: 'Match system'}]},
      {name: 'demo.volume', label: 'Volume', kind: 'range', group: 'View', min: 0, max: 100, step: 5, bigStep: 20, value: () => volume, format: v => `${v}%`, run: v => { volume = v; say(`volume ${v}%`); }},
      {name: 'demo.delete', label: 'Delete row', group: 'Edit', when: 'demo.selected', keys: ['Alt+Shift+D'], run: () => say('row deleted')},
      {name: 'demo.locked', label: 'Publish', group: 'Demo', disabled: 'Sign in first', run() {}},
    ]);
    let own = null;
    q('#open').addEventListener('click', () => { (own ?? palette).open(); }, {signal});
    q('#sel').addEventListener('change', e => context.set('demo.selected', e.target.checked), {signal});
    q('#all').addEventListener('change', e => {
      own?.dispose();
      own = e.target.checked ? createPalette(ui, {keys: false, showUnavailable: true}) : null;
    }, {signal});
    q('#hint').textContent = ui.keys.format('Mod+K');
    signal.addEventListener('abort', () => { offs(); own?.dispose(); context.set('demo.selected', false); container.replaceChildren(); });
  });
};

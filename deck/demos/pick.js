import {adopt} from './adopt.js';
import {choiceStep, rangeStep, install} from '@3sln/ui/pick';

// The quick-pick shell with five sources: a sync list, a slow one that appends below, a failing one, a hanging one
// ("still searching…", then "timed out"), and 120 numbers (Show N more). Rows: a switch that stays open, a choice and a
// range that ask in the same field, and picks that close and are remembered under "Recent".
export default driver => {
  driver.panel('Quick pick', (container, signal) => {
    const ui = adopt(container), picker = install(ui);
    container.innerHTML = `
      <div style="display:grid;gap:12px;font-size:var(--x3-text-sm)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="x3-secondary" id="open">Open the pick</button>
          <button class="x3-secondary" id="sheet">As a bottom sheet</button></div>
        <p style="margin:0;max-inline-size:34rem">Type to filter. The slow source arrives after the rows settle and lands below them; nothing already painted moves. Arrow, then watch.</p>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output></div>`;
    const out = container.querySelector('#out');
    let dark = false, volume = 40, theme = 'auto';
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const has = (r, t) => !t || r.title.toLowerCase().includes(t.toLowerCase());
    const sources = [
      {id: 'settings', label: 'Settings', order: 5, run: t => [
        {id: 'dark', title: 'Dark mode', icon: 'dark', state: 'off'},
        {id: 'theme', title: 'Theme', value: theme},
        {id: 'volume', title: 'Volume', value: `${volume}%`},
      ].filter(r => has(r, t))},
      {id: 'fruit', label: 'Fruit', order: 3, run: t => ['Apple', 'Banana', 'Cherry', 'Damson', 'Elderberry'].map(f => ({id: f, title: f, subtitle: 'A fruit'})).filter(r => has(r, t))},
      {id: 'server', label: 'Server', order: 9, slowAfter: 600, run: async t => { await sleep(900); return [{id: 'srv', title: `Server result for “${t}”`, subtitle: 'arrived late: appended below'}].filter(() => t); }},
      {id: 'flaky', label: 'Catalogue', run: async t => { if (!t) return []; await sleep(150); throw new Error('503'); }},
      {id: 'hang', label: 'Archive', timeout: 2500, slowAfter: 700, run: t => (t === 'hang' ? new Promise(() => {}) : [])},
      {id: 'numbers', label: 'Numbers', order: 1, run: t => Array.from({length: 120}, (_, i) => ({id: i, title: `Number ${i + 1}`})).filter(r => has(r, t))},
    ];
    const live = row => (row.id === 'dark' ? {state: dark ? 'on' : 'off'} : row.id === 'theme' ? {value: theme} : row.id === 'volume' ? {value: `${volume}%`} : null);
    const make = presentation => picker.create({
      sources, live, presentation, label: 'Quick pick', placeholder: 'Pick something…', recents: {key: 'demo'},
      onAccept(row, meta) {
        if (row.id === 'dark' && meta.source === 'settings') { dark = !dark; out.textContent = `dark mode ${dark ? 'on' : 'off'}`; meta.pick.refresh(); return 'stay'; }
        if (row.id === 'theme') return {ask: choiceStep(ui, {title: 'Theme', value: theme, options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}, {value: 'auto', label: 'Match system'}],
          onPick: v => { theme = v; out.textContent = `theme ${v}`; return 'close'; }})};
        if (row.id === 'volume') return {ask: rangeStep(ui, {title: 'Volume', value: volume, min: 0, max: 100, step: 5, bigStep: 20, format: v => `${v}%`,
          onPick: v => { volume = v; out.textContent = `volume ${v}%`; return 'close'; }})};
        out.textContent = `picked ${row.title}`;
        return 'close';
      },
    });
    const pick = make('auto');
    const sheet = make('sheet');
    container.querySelector('#open').addEventListener('click', () => { pick.open(); });
    container.querySelector('#sheet').addEventListener('click', () => { sheet.open(); });
    signal.addEventListener('abort', () => { pick.dispose(); sheet.dispose(); container.replaceChildren(); });
  });
};

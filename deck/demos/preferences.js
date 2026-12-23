import {explain} from './explain.js';
import {deviceFrame, installOnDevice} from './device.js';
import * as appSearch from '@3sln/x3/app-search';
import * as keymap from '@3sln/x3/keymap';
import {cell} from '@3sln/dodo/reactive';

// A reader app's preferences, as its own page (an iframe) so its stores are its own. Each preference's scope names
// its store: `account` follows the person to every device (a store over a pretend server that answers later, or
// refuses while offline); `device` (the default) stays on this device (localStorage). The header search finds
// preferences; a linked one's arrow opens it on the app's own preferences page (here: its group, with the row flashed).
// With the keymap installed the screen has a "Keyboard shortcuts" section: the app's commands, edited in place.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const {frame: page, stage, bar} = deviceFrame(container, signal, {title: 'A reader app’s preferences'});
    const {hint} = explain(container);
    container.append(hint('Tick <b>Work offline</b>, then change <b>Text size</b>: the write fails, the size goes back and the row says why.'), bar, stage);
    stage.layout();
    const doc = page.contentDocument;
    doc.documentElement.style.colorScheme = 'light dark';

    // The account store: the Cell protocol over a pretend server (700 ms per write; refuses while offline). The
    // server's memory is localStorage under its own key, so a synced value survives a reload like a real one would.
    const cells = new Map(), offline = () => doc.querySelector('.off')?.checked, KEY = 'x3-demo:pretend-server:';
    const store = page.contentWindow.localStorage;
    const kept = id => { try { const raw = store.getItem(KEY + id); return raw == null ? undefined : JSON.parse(raw); } catch { return undefined; } };
    const synced = {
      where: 'All your devices', // what the preferences screen says beside a preference kept here
      cell: id => cells.get(id) ?? cells.set(id, cell(kept(id))).get(id),
      set: (id, v) => new Promise((ok, no) => setTimeout(() => {
        if (offline()) return no(new Error('you are offline'));
        try { v === undefined ? store.removeItem(KEY + id) : store.setItem(KEY + id, JSON.stringify(v)); } catch { /* blocked: this page only */ }
        synced.cell(id).setValue(v); ok();
      }, 700)),
    };
    // another tab's write arrives as a storage event: the cell follows, like any change from elsewhere (a removed key too)
    const stored = e => { for (const id of e.key == null ? [...cells.keys()] : e.key.startsWith(KEY) ? [e.key.slice(KEY.length)] : []) cells.get(id)?.setValue(kept(id)); };
    page.contentWindow.addEventListener('storage', stored);
    const ui = installOnDevice(doc, {app: 'reader-demo', prefs: {stores: device => ({device, account: synced}), scope: 'device', link: d => `#preferences/${d.id}`}});
    const preferences = ui.prefs;
    appSearch.install(ui);
    keymap.install(ui).load();
    const flash = () => { doc.querySelector('article')?.animate([{opacity: 0.4}, {opacity: 1}], {duration: 250}); }; // the sample page answers a shortcut
    const offCmds = ui.commands.register([
      {name: 'reader.next', label: 'Next page', group: 'Reading', keys: ['j'], run: flash},
      {name: 'reader.prev', label: 'Previous page', group: 'Reading', keys: ['k'], run: flash},
      {name: 'reader.bookmark', label: 'Bookmark this page', group: 'Reading', keys: ['b'], run: flash},
      {name: 'reader.contents', label: 'Go to Contents', group: 'Navigate', keys: ['g c'], run: flash},
    ]);
    doc.body.innerHTML = `<style>
        body{margin:0;padding:calc(16px + var(--x3-inset-top)) calc(16px + var(--x3-inset-right)) calc(16px + var(--x3-inset-bottom)) calc(16px + var(--x3-inset-left));background:var(--x3-bg);color:var(--x3-fg)}
        header{display:flex;gap:8px;flex-wrap:wrap;align-items:start;margin-block-end:12px}
        header label{display:flex;gap:8px;align-items:center;min-block-size:max(2.75rem,var(--x3-hit,0px))}
        header input{inline-size:1.5rem;block-size:1.5rem;margin:0}
        x3-app-search{flex:1 1 14rem}
        article{margin-block-start:12px;padding:12px;border-radius:var(--x3-radius-3)}
      </style>
      <header><x3-app-search placeholder="Search preferences"></x3-app-search><label><input type="checkbox" class="off"> Work offline</label></header>
      <x3-preferences></x3-preferences>
      <article>It was the best of times, it was the worst of times… <small class="by"></small></article>`;
    const SIZES = [['s', 'Small', '.9rem'], ['m', 'Medium', '1rem'], ['l', 'Large', '1.25rem']];
    preferences.define([
      {id: 'size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', scope: 'account', keywords: ['font'], description: 'How large the text reads.', options: SIZES.map(([value, label]) => ({value, label}))},
      {id: 'justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false, scope: 'account', description: 'Align both edges of every paragraph.'},
      {id: 'zoom', label: 'Line spacing', group: 'Reading', type: 'range', min: 1, max: 2, step: 0.1, default: 1.5, format: v => `${v}×`, description: 'Space between lines.'},
      {id: 'name', label: 'Reader name', group: 'Appearance', type: 'text', default: 'Reader', maxLength: 20, description: 'Signs the sample page.'},
      {id: 'margin', label: 'Page margin', group: 'Appearance', type: 'number', min: 0, max: 8, step: 1, default: 1, description: 'In rem.'},
      {id: 'theme', label: 'Theme', group: 'Appearance', type: 'choice', default: 'system', description: 'Light, dark, or whatever the device uses.', options: [{value: 'system', label: 'Match the system'}, {value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}]},
      {id: 'tint', label: 'Page tint', group: 'Appearance', type: 'color', default: '#ffffff', link: null, description: 'The page behind the text.'},
    ]);

    // The page follows the preferences' cells: no repaint calls.
    const article = doc.querySelector('article'), by = doc.querySelector('.by'), v = id => preferences.cell(id).getValue();
    // the sample follows Theme too: dark (chosen, or the device's under "Match the system") darkens the page and keeps the tint in it
    const system = container.ownerDocument.defaultView.matchMedia('(prefers-color-scheme: dark)');
    const dark = () => v('theme') === 'dark' || (v('theme') === 'system' && system.matches);
    const paint = () => {
      by.textContent = `— ${v('name')}`;
      Object.assign(article.style, {lineHeight: v('zoom'), padding: `${v('margin')}rem`, fontSize: SIZES.find(s => s[0] === v('size'))[2], textAlign: v('justify') ? 'justify' : 'start',
        color: 'var(--x3-fg)', background: dark() ? `color-mix(in oklab, ${v('tint')} 14%, var(--x3-bg))` : v('tint')});
    };
    system.addEventListener('change', paint, {signal});
    const scheme = () => { doc.documentElement.style.colorScheme = v('theme') === 'system' ? 'light dark' : v('theme'); };
    const offs = ['size', 'justify', 'tint', 'zoom', 'margin', 'name', 'theme'].map(id => preferences.cell(id).onDirty(paint));
    offs.push(preferences.cell('theme').onDirty(scheme));
    paint(); scheme();
    // the app answers its own link: open the preference's group, bring the row into view and flash it
    const screen = doc.querySelector('x3-preferences');
    page.contentWindow.addEventListener('hashchange', async () => {
      const hash = page.contentWindow.location.hash, def = preferences.field(hash.replace('#preferences/', ''));
      if (!def) return;
      if (screen.group !== def.group) screen.group = def.group;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const row = [...screen.shadowRoot.querySelectorAll('.row')].find(r => r.dataset.id === def.id);
      row?.scrollIntoView({block: 'center'});
      row?.animate([{outline: '3px solid var(--x3-focus)', outlineOffset: '-3px'}, {outline: '3px solid transparent', outlineOffset: '-3px'}], {duration: 1600, easing: 'ease-out'});
    });
    // once a list or sheet has opened, the frame is brought into view so the popup is whole on screen
    doc.addEventListener('x3-open', () => page.scrollIntoView({block: 'nearest'}));
    signal.addEventListener('abort', () => { offs.forEach(o => o()); offCmds(); ui.dispose(); container.replaceChildren(); });
  });
};

import {fillMenu} from '@3sln/ui';
import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A file list. Each row has one menu, reached two ways: right-click or long-press the row
// (ui.contextMenu), or press its ⋯ button (an <x3ui-menu> opened by popovertarget). Both read
// the same item list, so they always offer the same actions.
const FILES = [['Quarterly notes', 'Inbox'], ['Reading list', 'Inbox'], ['Trip plan', 'Archive']];
const FOLDERS = ['Inbox', 'Archive', 'Shared'];

export default driver => {
  driver.panel('Files', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .files{margin:0;padding:0;list-style:none;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);max-inline-size:28rem}
        .files li{display:flex;align-items:center;gap:var(--x3-space-3);padding-inline:var(--x3-space-3) var(--x3-space-1);min-block-size:var(--x3-row-h)}
        .files li+li{border-block-start:1px solid var(--x3-line)}
        .files .name{flex:1;min-inline-size:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.files .meta{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
        @media (hover:hover) and (pointer:fine){.files li:not(:hover,:focus-within) button{opacity:0}} /* desktop: the ⋯ shows on hover or focus (right-click and Shift+F10 reach the menu too); touch always shows it */
        .files [data-starred=true] .name::after{content:' ★';color:var(--x3-accent-text)}
      </style>
      <ul class="files" id="list">${FILES.map(([name, folder]) => `<li tabindex="0" data-folder="${folder}">
        <x3ui-icon key="file"></x3ui-icon><span class="name">${name}</span><span class="meta">${folder}</span>
        <button class="x3-quiet" aria-label="More actions" popovertarget="m"><x3ui-icon key="more"></x3ui-icon></button></li>`).join('')}</ul>
      <x3ui-menu id="m" placement="bottom-end"></x3ui-menu>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Right-click or hold a file.',
      'Or press its <b>⋯</b>.',
      'On a focused row: <kbd>Shift+F10</kbd> menu, <kbd>Mod+Backspace</kbd> delete.',
    ));
    const say = narrate();
    const list = container.querySelector('#list'), menu = container.querySelector('#m');
    const name = row => row.querySelector('.name').textContent;
    const del = row => { say(`Deleted "${name(row)}".`); (row.nextElementSibling ?? row.previousElementSibling)?.focus(); row.remove(); };

    // One item list per row, built when the menu opens.
    const itemsFor = row => [
      {label: 'Open', icon: 'external', run: () => say(`Opened "${name(row)}".`)},
      {label: 'Rename', icon: 'edit', run: () => say(`Rename "${name(row)}": an app would open its rename dialog here.`)},
      {label: 'Move to', icon: 'folder', items: FOLDERS.map(f => ({label: f, disabled: f === row.dataset.folder, run: () => {
        row.dataset.folder = f; row.querySelector('.meta').textContent = f;
        say(`Moved "${name(row)}" to ${f}. Its current folder was disabled in the submenu.`);
      }}))},
      {label: 'Star', checked: row.dataset.starred === 'true', run: () => {
        row.dataset.starred = String(row.dataset.starred !== 'true');
        say(`A checkbox item: "${name(row)}" is ${row.dataset.starred === 'true' ? 'starred' : 'no longer starred'}, and the item shows it next time.`);
      }},
      '-',
      {label: 'Delete', icon: 'delete', keys: 'Mod+Backspace', run: () => del(row)},
    ];

    // ⋯ button: fill the shared menu for its row just before popovertarget opens it (or moves it there).
    list.addEventListener('click', e => {
      const row = e.target.closest?.('button[popovertarget]')?.closest('li');
      if (!row) return;
      fillMenu(menu, itemsFor(row));
      menu.setAttribute('label', name(row)); // names the menu, and titles it as a phone sheet
    }, {signal});
    // The shortcut the Delete item shows works on a focused row.
    list.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && (e.metaKey || e.ctrlKey) && e.target.matches('li')) { e.preventDefault(); del(e.target); }
    }, {signal});

    // Right-click, long-press, Shift+F10: the same items, at the pointer or under the focused row.
    const HOW = {pointer: 'Right-click opened it at the pointer.', keyboard: 'Shift+F10 opened it under the focused row.',
      'long-press': 'A long-press opened it. Lifting your finger does not pick an item: the menu owns that touch.'};
    const off = ui.contextMenu(list, ({item, source}) => { say(HOW[source] ?? ''); return itemsFor(item); }, {for: 'li', label: ({item}) => name(item)});

    signal.addEventListener('abort', () => { off(); menu.hide(); container.replaceChildren(); });
  });
};

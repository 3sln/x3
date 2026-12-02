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
        .files .name{flex:1;min-inline-size:0}.files .meta{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
        .files [data-starred=true] .name::after{content:' ★';color:var(--x3-accent-text)}
      </style>
      <ul class="files" id="list">${FILES.map(([name, folder]) => `<li tabindex="0" data-folder="${folder}">
        <x3ui-icon key="file"></x3ui-icon><span class="name">${name}</span><span class="meta">${folder}</span>
        <button class="x3-quiet" aria-label="More actions" popovertarget="m"><x3ui-icon key="more"></x3ui-icon></button></li>`).join('')}</ul>
      <x3ui-menu id="m" placement="bottom-end"></x3ui-menu>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Right-click a file. On touch, press and hold it (on desktop: the device toolbar with touch on).',
      'Or press a row\'s <b>⋯</b> button: the same menu, anchored to the button.',
      'Focus a row and press <kbd>Shift+F10</kbd>. In the menu, arrows move, a letter jumps, the forward arrow opens <b>Move to</b>.',
    ));
    const say = narrate();
    const list = container.querySelector('#list'), menu = container.querySelector('#m');
    const name = row => row.querySelector('.name').textContent;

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
      {label: 'Delete', icon: 'delete', danger: true, keys: 'Mod+Backspace', run: () => { say(`Deleted "${name(row)}".`); row.remove(); }},
    ];

    // ⋯ button: fill the shared menu for its row just before popovertarget opens it.
    list.addEventListener('click', e => {
      const btn = e.target.closest?.('button[popovertarget]');
      if (!btn || menu.open) return;
      fillMenu(menu, itemsFor(btn.closest('li')));
    }, {signal});

    // Right-click, long-press, Shift+F10: the same items, at the pointer or under the focused row.
    const HOW = {pointer: 'Right-click opened it at the pointer.', keyboard: 'Shift+F10 opened it under the focused row.',
      'long-press': 'A long-press opened it. Lifting your finger does not pick an item: the menu owns that touch.'};
    const off = ui.contextMenu(list, ({item, source}) => { say(HOW[source] ?? ''); return itemsFor(item); }, {for: 'li'});

    signal.addEventListener('abort', () => { off(); menu.hide(); container.replaceChildren(); });
  });
};

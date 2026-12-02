import {adopt} from './adopt.js';

// A menu button with a submenu, and a context menu on a list (right-click, long-press on touch,
// Shift+F10 or the context-menu key) built from an item list at open time.
export default driver => {
  driver.panel('Menus', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `
      <div style="display:grid;gap:12px;font-size:var(--x3-text-sm)">
        <div><button class="x3-secondary" id="b" popovertarget="m">Actions</button>
          <x3ui-menu id="m" placement="bottom-start">
            <button value="rename">Rename</button><button value="dup">Duplicate</button>
            <button aria-haspopup="menu" value="move">Move to</button>
            <x3ui-menu><button value="inbox">Inbox</button><button value="archive">Archive</button></x3ui-menu>
            <hr><button value="delete" class="x3-tone-danger">Delete</button>
          </x3ui-menu></div>
        <ul id="list" style="margin:0;padding:0;list-style:none;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);max-inline-size:20rem">
          <li data-id="1" style="padding:10px 12px">Quarterly notes</li>
          <li data-id="2" style="padding:10px 12px;border-block-start:1px solid var(--x3-line)">Reading list</li>
          <li data-id="3" style="padding:10px 12px;border-block-start:1px solid var(--x3-line)">Trip plan</li></ul>
        <p>Right-click a row, long-press it on touch, or focus a row and press Shift+F10.</p>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output></div>`;
    const out = container.querySelector('#out');
    const menu = container.querySelector('#m');
    menu.addEventListener('x3ui-select', e => { out.textContent = `picked ${e.detail.value}`; });
    const list = container.querySelector('#list');
    for (const li of list.children) li.tabIndex = 0;
    const off = ui.contextMenu(list, ({item}) => [
      {group: `Item ${item.dataset.id}`},
      {label: 'Open', run: () => { out.textContent = `open ${item.dataset.id}`; }},
      {label: 'Pin', checked: item.dataset.pinned === 'true', run: () => { item.dataset.pinned = item.dataset.pinned === 'true' ? 'false' : 'true'; out.textContent = `pin ${item.dataset.pinned}`; }},
      {label: 'Share', items: [{label: 'Copy link', run: () => { out.textContent = 'copied'; }}, {label: 'Email'}]},
      '-',
      {label: 'Delete', danger: true, keys: 'Mod+Backspace', run: () => { out.textContent = `delete ${item.dataset.id}`; }},
    ], {for: 'li'});
    signal.addEventListener('abort', () => { off(); menu.hide(); container.replaceChildren(); });
  });
};

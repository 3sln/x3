---
title: Menu and context menu
summary: "<x3-menu> is a list of actions with submenus; ui.contextMenu() opens one on right-click, long-press or the menu key."
tags: [core]
slug: menu
---

# Menu and context menu

`<x3-menu>` is a list of actions in a [popover](./?c=%2Fpopover.md), with submenus, type-ahead and full keyboard support; on a phone it is a bottom sheet. `ui.contextMenu()` opens one on right-click, long-press or Shift+F10.

<deck-demo id="x3-menu" src="/demos/menu.js"></deck-demo>

```js
import {install, fillMenu} from '@3sln/x3';

const ui = install(document);
const menu = document.querySelector('x3-menu');   // opened by <button popovertarget="…">
fillMenu(menu, [
  {label: 'Open', icon: 'external', run: () => open()},
  {label: 'Star', checked: false, run: () => toggleStar()},
  {label: 'Move to', items: folders.map(f => ({label: f, run: () => move(f)}))},
  '-',
  {label: 'Delete', icon: 'delete', keys: 'Mod+Backspace', run: () => remove()},
]);
```

An item takes `label` (a string or `tr => string`), `icon`, `run`, `disabled`, `keys` (a shortcut hint), `checked` (a checkbox item) and `items` (a submenu). `'-'` is a separator.

You can also write the menu as HTML: buttons are items, `<hr>` is a separator, and a nested `<x3-menu>` right after a button with `aria-haspopup="menu"` is its submenu. Choosing an item fires a bubbling `x3-select` event with `{value, item}`.

## Attributes

- `label`: names the menu, and titles it as a phone sheet. Set it to the object the actions are for.
- `placement`: where it opens, default `bottom-start` ([Place and layers](./?c=%2Fplace-layers.md)).
- `grid`: lays the items out as fixed 44 px cells that wrap, for a palette of short choices such as emoji reactions.

## Grid menus

<deck-demo id="x3-menu-grid" src="/demos/menu-grid.js"></deck-demo>

```js
const picker = document.querySelector('x3-menu[grid]');   // <x3-menu grid label="React">
fillMenu(picker, ['👍', '❤️', '😂', '🎉'].map(e => ({label: e, checked: mine.has(e), run: () => toggle(e)})));
```

Each item is a cell; a `checked` item has a tinted ground instead of a check mark (a Highlight border in forced colours). The arrow keys move along the cells, and up and down move by a row. Separators and group labels take a whole row. On a phone it is a bottom sheet of the same cells.

## Context menus

```js
const off = ui.contextMenu(list, ({item}) => itemsFor(item), {for: 'li', label: ({item}) => item.dataset.name});
```

`menu` is an `<x3-menu>`, an item list, or a function called at open time. `for` is a selector, so one call covers every row of a long list. It works inside dialogs. Shift+F10 and the menu key open it for the focused row: x3 sends any focused element a `contextmenu` at its box, so a plain `contextmenu` handler of your own works from the keyboard too.

## Gotchas

- A menu inside a shadow root needs `ui.css.base` adopted there for its item styles.
- `keys` only shows the hint and sets `aria-keyshortcuts`; make the shortcut itself work where the item is offered.
- Several buttons can share one menu through `popovertarget`; fill it for the right row in the button's click handler, before it opens.
- A press outside an open menu only closes it; the thing under the press is not activated.
- A destructive item looks like any other; prefer [undo](./?c=%2Ftoast.md) to a confirmation.

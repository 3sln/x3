---
title: Menu and context menu
summary: "<x3-menu> is a list of actions with submenus; ui.contextMenu() opens one on right-click, long-press or the menu key, and ui.openMenu() from code."
tags: [core]
slug: menu
---

# Menu and context menu

`<x3-menu>` is a list of actions in a [popover](./?c=%2Fpopover.md), with submenus, type-ahead and full keyboard support; on a phone it is a bottom sheet. `ui.contextMenu()` opens one on right-click, long-press or Shift+F10, and `ui.openMenu()` opens one from your own code.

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
  {label: 'Delete', icon: 'delete', keys: 'Mod+Backspace', danger: true, run: () => remove()},
]);
```

An item takes `label` (a string or `tr => string`), `description`, `icon`, `run`, `disabled`, `keys` (a shortcut hint), `checked` (a checkbox item), `danger` and `items` (a submenu). `'-'` is a separator.

- `description` is a second, quieter line under the label ("Opens their site"). The item's name stays the label; screen readers read the line as its description.
- `danger: true` marks a destructive item: its label is in the danger text colour. Keep it last, after a separator.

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

## Opening a menu from code

```js
ui.bindings.bind({id: 'row.menu', keys: 'm', when: flags.cell('rows.focused'),
  run: () => ui.openMenu(itemsFor(row), {anchor: row, label: row.dataset.name})});
```

`ui.openMenu(menu, {anchor, label, placement})` opens an `<x3-menu>` or an item list against an element or a point `{x, y}`, and returns the menu (or `null` when there is nothing to show or it is already open). A menu built from a list is removed once it closes. Focus moves into it and returns to where it was.

## Context menus

```js
const off = ui.contextMenu(list, ({item}) => itemsFor(item), {for: 'li', label: ({item}) => item.dataset.name});
```

`menu` is an `<x3-menu>`, an item list, or a function called at open time. `for` is a selector, so one call covers every row of a long list. It works inside dialogs. Shift+F10 and the menu key open it for the focused row: x3 sends any focused element a `contextmenu` at its box, so a plain `contextmenu` handler of your own works from the keyboard too.

For list rows with a quiet "⋯" button as well, use [List rows](./?c=%2Frow-menu.md).

## Gotchas

- A menu inside a shadow root needs the `menu` sheet adopted there for its item styles (`kbd` for shortcut hints, `states` for checked marks in forced colours).
- `keys` only shows the hint and sets `aria-keyshortcuts`; make the shortcut itself work where the item is offered.
- Several buttons can share one menu through `popovertarget`; fill it for the right row in the button's click handler, before it opens.
- A press outside an open menu only closes it; the thing under the press is not activated.
- Prefer [undo](./?c=%2Ftoast.md) to a confirmation after a destructive item.
- On a phone the sheet's grip is for fingers only. Escape, Android Back and a press outside close the menu, and a screen reader finds a **Close** after the last item. It isn't visible.

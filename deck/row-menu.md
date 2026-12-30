---
title: List rows
summary: "A list row with a primary action and a quiet ⋯ button; rowMenu() opens the row's menu from ⋯, right-click, a long-press or Shift+F10."
tags: [core]
slug: row-menu
---

# List rows

A row of a list (a team member, a passkey, a saved search) does one thing when you press it, and offers the rest in a menu. The row pattern is two classes for your markup, and `rowMenu()` from `@3sln/x3/row-menu`, which opens the row's menu from its "⋯" button, a right-click, a long-press on touch, and Shift+F10 or the menu key.

<deck-demo id="x3-row-menu" src="/demos/row-menu.js"></deck-demo>

```html
<ul class="team">
  <li class="x3-row" data-id="m1">
    <a href="/team/m1">Ada Lovelace</a>
    <button type="button" class="x3-quiet x3-round x3-row-more"><x3-icon key="more"></x3-icon></button>
  </li>
</ul>
```

```js
import {install} from '@3sln/x3';
import {rowMenu} from '@3sln/x3/row-menu';

const ui = install(document);
const rows = rowMenu(ui, document.querySelector('.team'), row => [
  {label: 'Message', run: () => message(row.dataset.id)},
  {label: 'Change role', description: 'Admin, member or viewer', run: () => changeRole(row.dataset.id)},
  '-',
  {label: 'Remove from team', danger: true, run: () => remove(row.dataset.id)},
]);
```

The markup can come from the server: `rowMenu()` works on the rows already in the list and on rows you add later. After rendering new rows, call `rows.refresh()` so their "⋯" buttons are named.

## Markup

- `.x3-row` is the row: a flex line at least one touch target tall, with a hover tint. Put the primary action first (a link or a button); it fills the row. A `<tr>` keeps its table layout and gets only the "⋯" rules.
- `.x3-row-text` keeps text on one line and cuts it with an ellipsis. Set `--x3-row-lines: 2` on the list where a second line is needed to tell two rows apart. Put it on any text people or files can make long (a shop's name, a file's name), once for the title and once for the detail under it. Opening the row shows the rest.
- `.x3-row-more` is the "⋯" button, last in the row. Give it `.x3-quiet` and `.x3-round` for the quiet round look, and the `more` icon.

## `rowMenu(ui, list, menu, options)`

`menu` is a [`fillMenu`](./?c=%2Fmenu.md) item list, or a function `row => items` called when the menu opens. Items take `description` (a quieter second line) and `danger` (a destructive item, last after a separator).

| Option | Default | |
|---|---|---|
| `rows` | `'.x3-row'` | The row selector. |
| `more` | `'.x3-row-more'` | The "⋯" selector. |
| `label` | the row's `aria-label`, else its primary action's text | `row => string`: the row's name. It titles the menu and names "⋯". |
| `placement` | `bottom-start` | Where the menu opens ([Place and layers](./?c=%2Fplace-layers.md)). |

It returns `{refresh(), dispose()}`. It adopts the row styles (the `row` sheet from `@3sln/x3/row-menu`) into the list's root, the document or a shadow root. A shadow root also adopts what the rows render: `focus`, `buttons` for "⋯", `hidden`, and `menu` for the long-press ([Sheets](./?c=%2Finstall.md)).

## What users see

- **With a mouse or trackpad**, "⋯" is hidden until the pointer is over the row or focus is inside it, and it stays while its menu is open.
- **On touch**, in [touch mode](./?c=%2Fmobile-desktop.md) and on devices without hover, "⋯" is always shown.
- **A long-press** on the row (480 ms) opens the menu where the finger is. The row looks pressed while held. Lifting does not press the row's link or button, and the system callout and text selection stay away. Moving the finger (a scroll) cancels the long-press.
- **Right-click** opens the menu at the pointer.

## Keyboard

Shift+F10 and the menu key open the menu for the row that has focus. When the menu closes, focus goes back to "⋯" if the menu was opened from it, and otherwise to the row: its primary action, or the row itself when the row is a focus stop.

- **A plain list** gives each row two tab stops, the primary action and "⋯". This suits short lists.
- **A roving grid** makes the whole list one tab stop. Mark the list `role="grid"`, each row `role="row"` with a `data-key`, and wrap the primary action and "⋯" each in a `role="gridcell"`. The arrow keys then move between rows and reach "⋯":

```js
import {rovingGrid} from '@3sln/x3/roving-grid';

const grid = rovingGrid(list);   // see Table for the options
render(); rows.refresh(); grid.refresh();
```

## Accessibility

"⋯" is named "More actions for Ada Lovelace" (translated), from the row's label, and says it opens a menu. A "⋯" with its own `aria-label` keeps it. In right-to-left text "⋯" sits at the row's left end. In forced colours it is a system-coloured button like any other.

[`<x3-table>`](./?c=%2Ftable.md) uses the same row menu for its rows.

See also: [Menu and context menu](./?c=%2Fmenu.md), [Where actions go](./?c=%2Fwhere-actions-go.md).

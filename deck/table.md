---
title: Table
summary: "<x3-table> is a data table for consoles: sortable columns, row selection, row menus, bulk actions with Undo, pages, and a list layout on narrow screens."
tags: [composition]
slug: table
---

# Table

`<x3-table>` shows records as a sortable grid with row selection, a menu on every row, and bulk actions over the selection. Long lists come in pages. When the table is narrower than 40rem, the same rows lay out as a list. Use it for the lists an operator or support console works through: accounts, invoices, sessions.

<deck-demo id="x3-table" src="/demos/table.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import {cell, derive} from '@3sln/dodo/reactive';
import * as table from '@3sln/x3/table';
import * as toast from '@3sln/x3/toast';

const ui = install(document), toaster = toast.install(ui);
table.install(ui);   // defines <x3-table>

const accounts = cell(rows), sort = cell(null), selection = cell([]);
const el = document.querySelector('x3-table');   // <x3-table label="Accounts" selectable="multi">
el.columns = [
  {id: 'name', label: 'Name', sort: true},
  {id: 'email', label: 'Email'},
  {id: 'status', label: 'Status', list: 'end'},
  {id: 'storage', label: 'Storage', sort: 'descending', align: 'end'},
];
el.actions = [{id: 'open', label: 'Open'}, '-', {id: 'delete', label: 'Delete', danger: true, bulk: true}];
el.sort = sort;
el.selection = selection;
el.rows = derive([accounts, sort], (rows, s) => table.sortRows(rows, s));

el.addEventListener('x3-sort', e => sort.setValue(e.detail));
el.addEventListener('x3-selection', e => selection.setValue(e.detail.ids));
el.addEventListener('x3-action', e => run(e.detail.action, e.detail.ids));
```

The table only renders and reports. Your app owns the rows, the sort and the selection as [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md) (or plain values), and answers each event by changing them. It never fetches, and it does not sort: sort the rows yourself, or with `sortRows`.

## Properties

- `columns`: `{id, label, sort, align, list}` for each column. The first column names the row: it is the row header, the list title and the menu's title. `sort: true` makes the header a sort button that starts ascending; `sort: 'descending'` starts descending (sizes, dates). `align: 'end'` for numbers. `list` places the column in the list layout: `line` (the default) on the second line, `end` in a slot at the row's end (a status or a number), or `hide` to leave it out of the list.
- `rows`: a cell or array of records. Each has an `id`, a value per column id, and optionally `href` (the first cell becomes a link), `label` (the row's name, when the first cell is not enough) and `actions` (the action ids this row offers). A value is text, a number, or `{text, sub, tone, icon, value}`: `sub` is a quieter second line, `tone` is `muted`, `warning` or `danger`, `icon` an icon key, and `value` the sort key when the text is formatted ("2.4 GB").
- `sort`: a cell of `{column, direction}` (`ascending` or `descending`), or `null`.
- `selection`: a cell of the selected ids, an array or a Set.
- `actions`: `{id, label, icon, description, danger, bulk}` items and `'-'` separators. They fill each row's menu; `bulk: true` also puts the action in the selection bar.
- `page`: the page shown, from 0.

## Attributes

- `label`: the table's accessible name.
- `selectable`: `multi` adds a checkbox column with a select-all; `single` selects one row by clicking it.
- `page-size`: rows per page, default 50. The pager shows "1–50 of 1,000" with Previous and Next, and only when there is more than one page. A new sort goes back to the first page.
- `list`: `medium` switches to the list layout below 64rem instead of 40rem, for a table with many columns.

## Events

| Event | `detail` | When |
|---|---|---|
| `x3-sort` | `{column, direction}` | A sortable header is pressed. `detail` is the next sort. |
| `x3-selection` | `{ids}` | A checkbox, select-all, Space, Mod+A, Escape, a click (`single`) or Clear selection. `ids` is the whole new selection. |
| `x3-action` | `{action, ids}` | An action is chosen from a row's menu (that row) or the selection bar (the selected rows). |
| `x3-open` | `{id}` | Enter on a row, a double-click, or a tap in the list layout. A row with `href` follows its link instead. |

If you ignore `x3-selection`, the checkboxes go back to what your selection cell says.

## Bulk actions and Undo

Selecting rows shows a bar above the table with the count ("3 selected"), the `bulk` actions and **Clear selection**. Apply the action at once, then offer Undo in a [toast](./?c=%2Ftoast.md) that restores the rows and the selection:

```js
el.addEventListener('x3-action', ({detail: {action, ids}}) => {
  if (action !== 'delete') return;
  const before = accounts.getValue(), picked = selection.getValue(), gone = new Set(ids);
  accounts.setValue(before.filter(a => !gone.has(a.id)));
  selection.setValue(picked.filter(id => !gone.has(id)));
  toaster.show(`Deleted ${ids.length}`, {undo: () => { accounts.setValue(before); selection.setValue(picked); }});
});
```

## States

While the rows cell has no value, the table shows "Loading…" and is `aria-busy`. With no rows it shows "No results", or your own content in the `empty` slot:

```html
<x3-table label="Invoices"><p slot="empty">No invoices yet. They appear after the first payment.</p></x3-table>
```

## Narrow screens

The layout follows the table's own width, not the device. Below 40rem (or 64rem with `list="medium"`) each row is one item: the first column as its title, every other column on a line under it ("Plus · 27.2 GB"), the `end` columns at the row's end, and the menu button. Only columns with `list: 'hide'` are left out. Checkboxes appear once a selection exists; until then a tap opens the row, and the row's menu (or a long-press) offers **Select**. While selecting, a tap toggles the row.

## Keyboard and screen readers

The table is one tab stop with `role="grid"`. Arrow keys move between cells, Home and End go to the row's ends, Ctrl+Home and Ctrl+End to the first and last cell, and PageUp and PageDown move ten rows. A cell that holds a control (a checkbox, a sort button, a link, the menu button) focuses the control. In right-to-left text the side arrows swap, and a Latin or numeric value ("27.2 GB") keeps its own order. When the rows change (a sort, an edit), focus stays on the same row and column.

| Key | Does |
|---|---|
| Space | Selects or clears the focused row (`Shift+Space` and Shift+click on a checkbox select a range) |
| Mod+A | Selects every row on the page |
| Escape | Clears the selection; with nothing selected it is left to the page |
| Enter | Opens the row |
| Shift+F10, the menu key | Opens the focused row's menu |

Right-click and a long-press also open the row's menu. Screen readers hear the sort state of each sortable column (`aria-sort`), each row's selected state, and the selection count as a polite status.

## Styling

The header stays at the top while the page scrolls. Set `--x3-table-top` to the height of a sticky app bar above it, and `--x3-table-head-bg` when the table sits on a ground other than `--x3-bg`. The selection bar, the table and the pager are the parts `bar`, `table` and `pager`:

```css
x3-table { --x3-table-top: 3.5rem; }
x3-table::part(bar) { border-radius: 0; }
```

## Roving grid

The keyboard model is also a helper of its own, `@3sln/x3/roving-grid`, for any grid you render yourself (a calendar, a tile picker, a timeline):

```js
import {rovingGrid} from '@3sln/x3/roving-grid';

const grid = rovingGrid(element, {focus: 'cell', page: 10});
render(); grid.refresh();   // after each render
```

It finds rows by `[role=row]` and cells by `[role=gridcell]`, `[role=columnheader]` and `[role=rowheader]` (change them with the `rows` and `cells` selectors), and skips any that are hidden. Give each row a `data-key` so the active row survives a re-render. `focus: 'row'` makes rows the stops: ArrowRight enters a row's cells and ArrowLeft from the first cell goes back to the row. Keys inside a text field are left to the field. It returns `{refresh(), focus(row, col), position(), dispose()}`, and `gridStep(at, key, options)` is the pure key rule.

See also: [Complex views](./?c=%2Fcomplex-views.md), [Menu and context menu](./?c=%2Fmenu.md).

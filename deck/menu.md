---
title: Menu and context menu
summary: "<x3ui-menu> and ui.contextMenu() give you menus with submenus, typeahead, right-click, long-press and keyboard support."
tags: [core, menu, overlay]
slug: menu
---

# Menu and context menu

`<x3ui-menu>` is a list of actions in a [popover](./?c=%2Fpopover.md). Pair it with `ui.contextMenu()` for right-click and long-press menus.

<deck-demo id="x3ui-menu" src="/demos/menu.js"></deck-demo>

```html
<button popovertarget="m">Actions</button>
<x3ui-menu id="m">
  <button value="rename">Rename</button>
  <button aria-haspopup="menu" value="move">Move to</button>
  <x3ui-menu><button value="inbox">Inbox</button></x3ui-menu>   <!-- the submenu: right after its trigger -->
  <hr>
  <button value="delete">Delete</button>
</x3ui-menu>
```

Buttons become `role="menuitem"`, `<hr>` is a separator and a `role="presentation"` element is a group label. Choosing an item fires `x3ui-select` (bubbling, composed) with `detail: {value, item}` and closes the menu and its parents; a `role="menuitemcheckbox"` item toggles `aria-checked` first. Name the menu with `label` (also the title of its phone sheet) or `aria-label` (default: the translated "Menu").

Item styles come from the base sheet, so a menu inside a shadow root needs `ui.css.base` adopted there. Items line up in one text column: when any item has an icon, items without one keep the icon space, and a checkbox item shows its check there. A submenu trigger ends in a chevron that points the way the submenu opens (mirrored in RTL, and reversed when the submenu flips to the other side near a screen edge). The keyboard-focused item has a 2px focus ring inside its box; hover and the open submenu's trigger show a fill only. Shortcut hints keep their chord order in RTL, and sit at the end of the row. Delete and other destructive items look like any other item; save red for the confirmation step (see [Dialog](./?c=%2Fdialog.md)).

## Keyboard and pointer

| Key | Action |
|---|---|
| Arrow keys, Home, End | Move through enabled items, wrapping at the ends |
| A letter | Jump to the next item starting with it |
| Forward arrow (Right in LTR, Left in RTL), Enter, Space | On a submenu trigger: open it and focus its first item |
| Back arrow | Close the submenu and return to its trigger |
| Escape | Close the top menu only (a submenu before its parent) and return focus. The key stops there: app shortcuts under the menu never see it |
| Tab, Shift+Tab | Close the whole menu stack and move focus on from the control that opened it: to the next (or previous) focusable element |

With a mouse or pen, the hovered item is the active item, so arrow keys and Enter continue from it. Hovering a submenu trigger opens it after a short delay. Moving towards an open submenu, even across other items, keeps it open; it switches once the pointer rests on another item.

Several buttons can open one shared menu with `popovertarget`. While it is open, pressing another of them moves it there in one press.

## Building items from data

```js
import {fillMenu} from '@3sln/ui';
fillMenu(menuEl, [
  {group: 'Item'},
  {label: 'Open', value: 'open', icon: 'open', run: e => open()},
  {label: 'Pin', checked: false},
  {label: 'Share', items: [{label: 'Copy link'}]},   // submenu
  '-',                                               // separator
  {label: 'Delete', keys: 'Mod+Backspace'},
]);
```

Items take `label, value, icon, keys, checked, disabled, run, items`. `label` is a string or `tr => tr('Open')`. `checked` makes a checkbox item and `items` a submenu. `keys` sets `aria-keyshortcuts` and shows a platform-formatted `<kbd>`, hidden unless a mouse or trackpad is present. Screen readers hear the label only; the shortcut is announced from `aria-keyshortcuts`, written with real key names for both platforms (`Mod+Backspace` gives `Control+Backspace Meta+Backspace`). Make the shortcut work where the item is offered (for example on the focused row).

## ui.contextMenu

```js
const off = ui.contextMenu(target, menu, {for: 'li', label: ({item}) => item.dataset.name, onOpen, placement});
off();   // remove the listeners
```

`menu` is an `<x3ui-menu>`, an item list, or a function `({item, x, y, source}) => items | element | null` called at open time. It opens on right-click, on long-press (touch and pen, 480 ms, cancelled by moving 8 px) and on Shift+F10 or the context-menu key, anchored to the pointer or the focused element.

- `{for: selector}` opens for matching descendants of `target`, so a long list needs one set of listeners.
- `label` (a string or `({item, x, y, source}) => string`) names the menu and titles its phone sheet, so the user sees which object the actions are for. It defaults to the item's `aria-label`, else its first line of text.
- The item gets the `x3-pressing` class (a pressed tint) while a long-press is held and while its menu is open.
- A generated menu is removed when it closes. It opens inside the topmost open modal, so it works from within dialogs.
- The click from lifting a long-press is ignored. The target gets the `x3-context` class so iOS does not show its own callout.

## On phones

**Closing.** A menu has no close control: choosing an item, Escape, a click outside and Android Back close it, and on a phone the sheet's grip button does too ([Closing](./?c=%2Fmobile-desktop.md)). A row's "More actions" ⋯ button shows on hover or focus with a fine pointer (it stays in the tab order) and is always visible on touch.

A menu closes on a press outside it like a [popover](./?c=%2Fpopover.md): a press in a submenu keeps its menu, and a press on anything marked `data-x3-keep-open` leaves it open.

Below 40rem a menu is a bottom sheet with 48px rows, titled by its `label`. A submenu opens as a second sheet titled with its trigger's label. A tap on the dimmed parent sheet, or dragging the submenu sheet down, goes back to the parent without choosing anything. A menu sheet drags down from its head, its grip or any of its items (a tap on an item still chooses it); a menu too long to fit scrolls instead when dragged from an item.

## Layers and forced colours

An open menu is a blocking layer in `ui.layers`. In forced colours the focused item gets a `Highlight` outline, the item whose submenu is open a dashed `CanvasText` outline, and disabled items use `GrayText`.

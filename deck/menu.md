---
title: Menu and context menu
summary: "<x3ui-menu> and ui.contextMenu(): roving focus that works in shadow roots, submenus, typeahead, right-click, long-press and the context-menu key."
tags: [core, menu, overlay]
slug: menu
---

# Menu and context menu

A menu is a [popover](./?c=%2Fpopover.md) whose children are buttons. Plain buttons get `role="menuitem"`; `hr` separates; a `role="presentation"` element is a group label.

<deck-demo id="x3ui-menu" src="/demos/menu.js"></deck-demo>

```html
<button popovertarget="m">Actions</button>
<x3ui-menu id="m">
  <button value="rename">Rename</button>
  <button aria-haspopup="menu" value="move">Move to</button>
  <x3ui-menu><button value="inbox">Inbox</button></x3ui-menu>   <!-- the submenu: right after its trigger -->
  <hr>
  <button value="delete" class="x3-tone-danger">Delete</button>
</x3ui-menu>
```

Selecting fires `x3ui-select` (bubbling, composed) with `detail: {value, item}` and closes the whole chain; `role="menuitemcheckbox"` items toggle `aria-checked` first. The menu is named by `aria-label` (default: the translated "Menu").

## Keyboard

Arrow keys, Home and End move through the enabled items and wrap; typing a letter jumps to the item that starts with it; Tab closes; Escape closes the top menu and returns focus. In a submenu, the forward arrow (right in LTR, left in RTL) opens it and focuses its first item, the back arrow closes it and returns to the trigger; Enter and Space open it too. Roving uses the menu's own root's `activeElement`, so it works in any shadow root, including a menu inside another component's shadow tree. Hovering a submenu trigger opens it after a short delay (mouse and pen).

## Building items from data

```js
import {fillMenu} from '@3sln/ui';
fillMenu(menuEl, [
  {group: 'Item'},
  {label: 'Open', value: 'open', icon: 'open', run: e => open()},
  {label: 'Pin', checked: false},
  {label: 'Share', items: [{label: 'Copy link'}]},   // submenu
  '-',
  {label: 'Delete', danger: true, keys: 'Mod+Backspace'},
]);
```

`label` is a string or `tr => tr('Open')` (translated for the menu's locale). `keys` is shown as a `<kbd>` formatted for the platform (hidden unless an `any-pointer: fine` device exists, so touch sheets stay clean) and set as `aria-keyshortcuts`.

## ui.contextMenu

```js
const off = ui.contextMenu(target, menu, {for: 'li', onOpen, placement});
```

`menu` is an `<x3ui-menu>`, an item list, or a function `({item, x, y, source}) => items | element | null` evaluated at open time. It opens on right-click, on **long-press** (touch and pen, 480 ms, cancelled by moving 8 px; a mouse never long-presses) and on **Shift+F10 or the context-menu key**, anchored to the pointer or to the focused element.

- `{for: selector}` delegates to matching descendants, so a list of 500 rows needs one set of listeners.
- A generated menu is removed when it closes. It mounts inside the topmost open modal, because anything outside a modal `<dialog>` is inert.
- The long-press claims the pointer through [`ui.gesture`](./?c=%2Fgesture.md): the click that follows the lift is swallowed and the lift does not dismiss the menu. The target gets `-webkit-touch-callout: none` (the `x3-context` class) so iOS's own callout does not race it.
- The disposer removes the listeners; afterwards the browser's own menu is untouched.

## Layers and forced colours

An open menu is a blocking layer (`ui.layers`). In forced colours the focused item gets a `Highlight` outline and disabled items use `GrayText`, since background tints disappear.

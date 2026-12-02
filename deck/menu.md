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
  <button value="delete" class="x3-tone-danger">Delete</button>
</x3ui-menu>
```

Buttons become `role="menuitem"`, `<hr>` is a separator and a `role="presentation"` element is a group label. Choosing an item fires `x3ui-select` (bubbling, composed) with `detail: {value, item}` and closes the menu and its parents; a `role="menuitemcheckbox"` item toggles `aria-checked` first. Name the menu with `aria-label` (default: the translated "Menu").

## Keyboard and pointer

| Key | Action |
|---|---|
| Arrow keys, Home, End | Move through enabled items, wrapping at the ends |
| A letter | Jump to the next item starting with it |
| Forward arrow (Right in LTR, Left in RTL), Enter, Space | On a submenu trigger: open it and focus its first item |
| Back arrow | Close the submenu and return to its trigger |
| Escape | Close the top menu and return focus |
| Tab | Close the menu |

Hovering a submenu trigger with a mouse or pen opens it after a short delay. All of this works inside shadow roots.

## Building items from data

```js
import {fillMenu} from '@3sln/ui';
fillMenu(menuEl, [
  {group: 'Item'},
  {label: 'Open', value: 'open', icon: 'open', run: e => open()},
  {label: 'Pin', checked: false},
  {label: 'Share', items: [{label: 'Copy link'}]},   // submenu
  '-',                                               // separator
  {label: 'Delete', danger: true, keys: 'Mod+Backspace'},
]);
```

Items take `label, value, icon, keys, checked, disabled, danger, run, items`. `label` is a string or `tr => tr('Open')`. `checked` makes a checkbox item and `items` a submenu. `keys` sets `aria-keyshortcuts` and shows a platform-formatted `<kbd>`, hidden unless a mouse or trackpad is present.

## ui.contextMenu

```js
const off = ui.contextMenu(target, menu, {for: 'li', onOpen, placement});
off();   // remove the listeners
```

`menu` is an `<x3ui-menu>`, an item list, or a function `({item, x, y, source}) => items | element | null` called at open time. It opens on right-click, on **long-press** (touch and pen, 480 ms, cancelled by moving 8 px) and on **Shift+F10** or the context-menu key, anchored to the pointer or the focused element.

- `{for: selector}` opens for matching descendants of `target`, so a long list needs one set of listeners.
- A generated menu is removed when it closes. It opens inside the topmost open modal, so it works from within dialogs.
- The click from lifting a long-press is ignored. The target gets the `x3-context` class so iOS does not show its own callout.

## Layers and forced colours

An open menu is a blocking layer in `ui.layers`. In forced colours the focused item gets a `Highlight` outline and disabled items use `GrayText`.

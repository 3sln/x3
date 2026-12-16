---
title: Popover
summary: "<x3-popover> is a panel anchored to a button or a point that becomes a bottom sheet on small screens."
tags: [core]
slug: popover
---

# Popover

`<x3-popover>` shows a panel next to a button or a point, such as a filter panel; on a narrow screen it becomes a bottom sheet. It closes on a press outside, Escape or Android Back, and stays on screen as the page scrolls. A press outside a popover still reaches the page, but a press outside a [menu](./?c=%2Fmenu.md) only closes the menu. The [menu](./?c=%2Fmenu.md) is built on it.

<deck-demo id="x3-popover" src="/demos/popover.js"></deck-demo>

```html
<button popovertarget="filters">Filters</button>
<x3-popover id="filters" label="Filters">
  <label><input type="checkbox" name="unread"> Unread</label>
</x3-popover>
```

From code: `popover.show(anchor)` (an element or a point `{x, y}`), `hide()` and `toggle(anchor)`. It fires `x3-open` and `x3-close`.

## Attributes

- `label`: its accessible name and the title of its sheet.
- `placement`: `side[-align]`, default `bottom-start` ([Place and layers](./?c=%2Fplace-layers.md)). It flips to fit.
- `presentation`: `auto` (a sheet on narrow screens), `popover` or `sheet`.
- `popover="manual"`: stays open until you hide it, and does not block app keys.

Style it through the `surface` part and the `:state(sheet)` custom state.

## Gotchas

- A press on your own floating chrome (a toolbar, a drawer) closes open popovers. Mark that chrome `data-x3-keep-open` to let it work while a menu is open. On a popover itself, the same attribute keeps it open on outside presses, for a sheet holding unsaved input.
- A popover has no close button. A one-step panel like a filter applies its changes at once, with no Apply button.
- Native `popover="auto"` elements of your own still light-dismiss on presses inside x3's surfaces; use `<x3-popover>` instead.

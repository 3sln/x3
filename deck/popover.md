---
title: Popover
summary: "<x3ui-popover> is a surface anchored to an element or a point that becomes a bottom sheet on small screens."
tags: [core, popover, overlay]
slug: popover
---

# Popover

`<x3ui-popover>` shows content next to an element or a point, such as a filter panel or a picker; on small screens it becomes a bottom sheet. It uses the native Popover API, so it closes on an outside click or Escape. The [menu](./?c=%2Fmenu.md) is built on it.

<deck-demo id="x3ui-popover" src="/demos/popover.js"></deck-demo>

```html
<button popovertarget="filters">Filters</button>
<x3ui-popover id="filters" placement="bottom-start" label="Filters">...</x3ui-popover>
```

```js
popover.show(anchorElementOrPoint);
popover.hide();
popover.toggle(anchor);
```

## Attributes

| Attribute | Meaning |
|---|---|
| `placement` | `side[-align]`, default `bottom-start`. `end-start` opens beside the anchor. See [Place and layers](./?c=%2Fplace-layers.md) |
| `presentation` | `auto` (default: a bottom sheet below 40rem, a popover above), `popover` or `sheet` |
| `anchor` | id of the anchor element in the same tree, used when there is no `popovertarget` |
| `label` | the popover's accessible name (`role="dialog"` unless you set a role) and the title at the top of its sheet |
| `popover` | `auto` (default, light dismiss) or `manual` (stays open until you hide it; does not block keys) |
| `surface` | marks the popover as a command surface (`ui.layers.isSurface`) |

`popover.presentation` reports `popover` or `sheet` while open.

**Events:** `x3ui-open` and `x3ui-close`, both bubbling and composed.

**Styling:** parts `surface`, `grip` and `head`; custom states `:state(sheet)`, `:state(top)` (flipped above its anchor) and `:state(free)` (no anchor, centred).

## Behaviour

**Closing.** A popover has no close control: a click outside, Escape and Android Back close it, and on a sheet the grip button does too ([Closing](./?c=%2Fmobile-desktop.md)).

- The anchor passed to `show()` wins, then the `popovertarget` invoker that opened it (this works across shadow roots), then the `anchor` attribute. Pass a point `{x, y}` to anchor a context menu.
- While open it follows the anchor: it flips and shifts to stay on screen and follows scroll (in any ancestor or shadow root), resize and the on-screen keyboard. Maximum sizes come from `--x3-place-max-*`. If the anchor scrolls out of view inside its container, or is removed, the popover closes.
- Focus returns to the element that had it before opening, unless you moved focus somewhere else.
- The sheet docks to the bottom above the keyboard, with a scrim, a grip button (the `grip` part, named "Close": a tap or Enter closes; it takes no band of its own, the content starts right under its bar) and its title, and takes focus when it opens. Drag its top (the edge, grip and title, at least 44px tall) down to dismiss (a fast flick or past 30%); otherwise it springs back. While a sheet is open the page behind it does not scroll.
- In a sheet, checkbox and radio rows (a `<label>` wrapping the input) are at least 44px tall on touch screens. With reduced motion it fades instead of sliding (see [Motion](./?c=%2Fmotion.md)). The drag never fights a scroller underneath (see [Gesture](./?c=%2Fgesture.md)).
- While open it is a layer in `ui.layers` and blocks app keys, unless `popover="manual"`. Escape closes it and stops there, even with focus still on the button that opened it: app shortcuts never see that Escape. Content inside that handles Escape itself (calls `preventDefault()`) keeps it.
- When several `popovertarget` buttons share one popover, pressing another of them while it is open moves it to that button.
- In forced colours the surface gets a `CanvasText` border on `Canvas`.

Plain `[popover]` elements are anchored by the base stylesheet with CSS anchor positioning (class `x3-anchored`) where the browser supports it. They do not close when the anchor leaves view; use `<x3ui-popover>` when you need that.

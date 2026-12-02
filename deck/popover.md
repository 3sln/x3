---
title: Popover
summary: "<x3ui-popover>: a top-layer surface anchored to an element or a point, flipping, shifting, closing when its anchor leaves its clip, and a bottom sheet on small screens."
tags: [core, popover, overlay]
slug: popover
---

# Popover

`<x3ui-popover>` is the base of every anchored surface (the [menu](./?c=%2Fmenu.md) extends it). It uses the native Popover API for the top layer, light dismiss and Escape, and [`ui.place`](./?c=%2Fplace-layers.md) for position. It works inside shadow roots.

<deck-demo id="x3ui-popover" src="/demos/popover.js"></deck-demo>

```html
<button popovertarget="filters">Filters</button>
<x3ui-popover id="filters" placement="bottom-start" label="Filters">...</x3ui-popover>
```

```js
popover.show(anchorElementOrPoint); popover.hide(); popover.toggle(anchor);
```

## Attributes and state

| Attribute | Meaning |
|---|---|
| `placement` | `side[-align]`, default `bottom-start` (see Place and layers; `end-start` opens beside the anchor) |
| `presentation` | `auto` (a bottom sheet below 40rem, else a popover), `popover` or `sheet` |
| `anchor` | id of the anchor in the same tree, when there is no `popovertarget` |
| `label` | the title shown at the top of the sheet |
| `popover` | `auto` (default: light dismiss) or `manual` (passive, a toast-like surface) |
| `surface` | registers the layer as a command surface (`ui.layers.isSurface`) |

Custom states for your own CSS: `:state(sheet)`, `:state(top)` (flipped above its anchor) and `:state(free)` (no anchor: centred). Parts: `surface`, `grip`, `head`. Events: `x3ui-open` and `x3ui-close`, both bubbling and composed. `popover.presentation` reports what it resolved to while open.

## Behaviour

- **Anchor.** `show(anchor)` wins; otherwise the invoker that opened it (`popovertarget`, tree-scoped, so shadow roots work), otherwise the `anchor` attribute. A point `{x, y}` anchors a context menu.
- **Placement** is tracked while open: flip, shift, caps through `--x3-place-max-*` (never inline max sizes), scroll in any ancestor or shadow root, resize, the keyboard. When the anchor scrolls out of its clip, or is removed, the popover **closes** rather than hanging at the edge of the screen.
- **Focus** returns to what had it before opening, unless you moved it somewhere real; this works for triggers inside shadow roots.
- **Sheet.** Docked to the bottom above the keyboard, with a scrim and a grip. Dragging the grip down dismisses it (a fast flick or past 30%), springs back otherwise; both go through [`ui.motion`](./?c=%2Fmotion.md), so reduced motion fades instead of sliding. The drag uses [`ui.gesture`](./?c=%2Fgesture.md), so it never fights a scroller underneath.
- **Layers.** While open it is an entry in `ui.layers` (blocking unless `popover=manual`), so app keys pause.
- **Forced colours.** The surface gets a `CanvasText` border and `Canvas` background; shadows and tints are not relied on.

**Anchoring in CSS.** Native `[popover]` elements without JS are anchored by the base sheet through CSS anchor positioning where the engine has it (class `x3-anchored`). `<x3ui-popover>` keeps the JS path: it needs the same flip and caps for points, and it must close when the anchor leaves its clip, which CSS cannot report.

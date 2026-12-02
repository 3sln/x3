---
title: Place and layers
summary: "ui.place positions a floating element next to an anchor inside the visible viewport; ui.layers tells you what is open on top of the page."
tags: [core, place, layers]
slug: place-layers
---

# Place and layers

Two services that overlays build on. `ui.place` decides where a floating element goes. `ui.layers` tells you what is open on top of the page right now, including dialogs the app opened itself.

<deck-demo id="x3ui-place-basic" src="/demos/place-basic.js"></deck-demo>

## ui.place

```js
ui.place(el, anchor, {placement: 'bottom-start', offset: 6, margin: 8, flip: true});
const stop = ui.place.track(el, anchor, {placement, onPlace, onClose});
```

- `anchor` is an element, a function returning one, or a point `{x, y, width?, height?}` (for a context-menu click).
- `place` positions once and returns `{side, x, y, maxInline, maxBlock, flipped}`, or `null` when there is nothing to place against (no anchor, a detached one, or a non-finite point).
- `track` keeps the element placed and returns a stop function.

**Placement** is `side[-align]`. Sides are `top`, `bottom`, `left`, `right`, and the logical `start` and `end`, which follow the anchor's text direction. On `top` and `bottom`, alignment (`start`, `center`, `end`) is logical too: `bottom-start` lines up with the anchor's leading edge and mirrors in right-to-left text. On `left` and `right`, alignment runs along the block axis and does not mirror.

**Rules**

- The element stays inside the **visible** viewport, so pinch zoom and the on-screen keyboard are respected. A menu that no longer fits above an open keyboard flips.
- It **flips** to the opposite side only when the preferred side is too small and the other side has more room. It **shifts** to keep `margin` from every edge.
- Available space is published as `--x3-place-max-inline` and `--x3-place-max-block`, not as inline `max-*` styles. Use them in your CSS so your own maximum still applies: `max-inline-size: min(22rem, var(--x3-place-max-inline, 100vw))`.
- The caps never go below 96px block and 120px inline; on very small viewports the element is clamped instead.
- The element gets `position: fixed; inset: auto; margin: 0`, overriding the browser's default popover centring.

**Tracking** repositions on scroll in any ancestor (inside shadow roots too), on window and visual-viewport resize and scroll, and when the element or anchor changes size. It **closes the element when the anchor is no longer visible**: scrolled out of a clipping ancestor or the viewport, removed, or collapsed to nothing. By default closing hides the popover; pass `onClose` to do something else. Calling the stop function is always safe, whatever happened to the anchor.

## ui.layers

`ui.layers` lists open modal dialogs, open popovers and layers pushed by x3 components. It is read from the document every time, so it is never out of date, and a dialog opened with a plain `dialog.showModal()` counts like any other.

| Member | Meaning |
|---|---|
| `all` | Entries `{el, container, modal, passive, surface, native}`, bottom to top (a fresh snapshot per read) |
| `depth`, `top` | The number of layers; the topmost element or `null` |
| `modal`, `topModal` | Whether any modal is open; the topmost modal entry |
| `blocking` | Whether any modal or non-passive layer is open: app keys should pause |
| `contains(node)` | Whether the node is inside a layer (crosses shadow roots) |
| `isSurface(node)` | Whether it is inside a pushed command surface (palette, search) |
| `push(el, {modal, passive, surface, container})`, `remove(el)` | Register a layer you open yourself |
| `observe(shadowRoot)` | Also watch dialogs and popovers inside a shadow root; returns a stop function |
| `change` event | Fires whenever a layer opens, closes or changes, including native dialogs and popovers |

**What counts as a layer**

- A modal `<dialog>`.
- An open `[popover]`. `auto` popovers are blocking; `manual` and `hint` are passive.
- A pushed element while it is connected (and open, if it is a popover or dialog).

A non-modal `dialog.show()` is page content, not a layer. Tooltips, toasts and anything with `data-x3-layer="none"` are left out.

**Order** is the order things opened, matching the browser's top layer rather than DOM order. Two overlays opened in the same synchronous run are listed in DOM order until the next microtask.

**Shadow roots.** Dialogs and popovers in a shadow root are invisible to the document. A component that renders one there calls `ui.layers.observe(root)`.

## Insets

These custom properties are kept on the root element:

| Property | Value |
|---|---|
| `--x3-keyboard-inset` | Height of the on-screen keyboard. Held at its last value while the page is pinch-zoomed, so sheets and toasts do not jump. |
| `--x3-vv-height` | Height of the visible viewport. |
| `--x3-overlay-inset-bottom` | Space taken by floating bottom chrome such as nook's strip. Set it with `ui.overlayInset(px)`. |
| `--x3-app-inset-bottom` | Space taken by the app's own dock. Set by the app. |

## Without install

`install()` sets these up for you. To wire them yourself:

```js
import {place, createLayers, trackViewport, setOverlayInset} from '@3sln/ui';

const layers = createLayers(document);          // what ui.layers is
const stopViewport = trackViewport(document);   // keyboard inset and viewport height
const overlayInset = px => setOverlayInset(document, px);
// place works with any document as is
```

See also [Mobile vs desktop](./?c=%2Fmobile-desktop.md) for when an overlay becomes a sheet instead of being placed, and [Install and styling](./?c=%2Finstall.md).

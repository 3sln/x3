---
title: Place and layers
summary: "ui.place positions a floating element next to an anchor inside the visible viewport; ui.layers tells you what is open on top of the page."
tags: [core]
slug: place-layers
---

# Place and layers

Two services that overlays build on. `ui.place` decides where a floating element goes. `ui.layers` tells you what is open on top of the page right now.

<deck-demo id="x3ui-place-basic" src="/demos/place-basic.js"></deck-demo>

## ui.place

```js
ui.place(el, anchor, {placement: 'bottom-start', offset: 6, margin: 8, flip: true});
const stop = ui.place.track(el, anchor, {placement, onPlace, onClose});
```

- `anchor` is an element, a function returning one, or a point `{x, y, width?, height?}` (for a context-menu click).
- `place` positions once and returns `{side, x, y, maxInline, maxBlock, flipped}`, or `null` when there is nothing to place against (no anchor, a detached one, or a non-finite point).
- `track` keeps the element placed and returns a stop function.

Placement is `side[-align]`. Sides are `top`, `bottom`, `left`, `right`, and the logical `start` and `end`, which follow the anchor's text direction. On `top` and `bottom`, alignment (`start`, `center`, `end`) is logical too: `bottom-start` lines up with the anchor's leading edge and mirrors in right-to-left text. On `left` and `right`, alignment runs along the block axis and does not mirror.

Placement rules:

- The element stays inside the visible viewport, so pinch zoom and the on-screen keyboard are respected. A menu that no longer fits above an open keyboard flips.
- It flips to the opposite side only when the preferred side is too small and the other side has more room. It shifts to keep `margin` from every edge.
- Available space is published as `--x3-place-max-inline` and `--x3-place-max-block`, not as inline `max-*` styles. Use them in your CSS so your own maximum still applies: `max-inline-size: min(22rem, var(--x3-place-max-inline, 100vw))`.
- The caps never go below 96px block and 120px inline; on very small viewports the element is clamped instead.
- The element gets `position: fixed; inset: auto; margin: 0`, overriding the browser's default popover centring.

`track` repositions on scroll in any ancestor (inside shadow roots too), on window and visual-viewport resize and scroll, and when the element or anchor changes size. It closes the element when the anchor is no longer visible: scrolled out of a clipping ancestor or the viewport, removed, or collapsed to nothing. By default closing hides the popover; pass `onClose` to do something else. Calling the stop function is always safe, whatever happened to the anchor.

## ui.layers

`ui.layers` lists open modal dialogs, open popovers and layers pushed by x3 components. It reads the document on every access, so a dialog opened with a plain `dialog.showModal()` counts too.

| Member | Meaning |
|---|---|
| `all` | Entries `{el, container, modal, passive, surface, native}`, bottom to top (a fresh snapshot per read) |
| `depth`, `top` | The number of layers; the topmost element or `null` |
| `modal`, `topModal` | Whether any modal is open; the topmost modal entry |
| `blocking` | Whether any modal or non-passive layer is open: app keys should pause |
| `contains(node)` | Whether the node is inside a layer (crosses shadow roots) |
| `inClosed(node)` | Whether the node sits in a dialog or popover that is not open (crosses shadow roots) |
| `isSurface(node)` | Whether it is inside a pushed command surface (palette, search) |
| `push(el, {modal, passive, surface, container})`, `remove(el)` | Register a layer you open yourself |
| `observe(shadowRoot)` | Also watch dialogs and popovers inside a shadow root; returns a stop function |
| `change` event | Fires whenever a layer opens, closes or changes, including native dialogs and popovers; `event.opened` lists the elements that entered the stack since the last event |

What counts as a layer:

- A modal `<dialog>`.
- An open `[popover]`. `auto` popovers and ui's own popovers and menus (light dismiss) are blocking; `manual` and `hint` are passive.
- A pushed element while it is connected (and open, if it is a popover or dialog).

A non-modal `dialog.show()` is page content, not a layer. Tooltips, toasts and anything with `data-x3-layer="none"` are left out.

Layers are ordered by when they opened, matching the browser's top layer rather than DOM order. Two overlays opened in the same synchronous run are listed in DOM order until the next microtask.

Dialogs and popovers in a shadow root are invisible to the document; a component that renders one there calls `ui.layers.observe(root)`.

## Insets

These custom properties are kept on the root element:

| Property | Value |
|---|---|
| `--x3-keyboard-inset` | Height of the on-screen keyboard. Held at its last value while the page is pinch-zoomed, so sheets and toasts do not jump. |
| `--x3-vv-height` | Height of the visible viewport. |
| `--x3-overlay-inset-bottom` | Space taken by floating bottom chrome such as nook's strip. Set it with `ui.overlayInset(px)`. |
| `--x3-app-inset-bottom` | Space taken by the app's own dock (a mini-player). Set by the app. |
| `--x3-reserve-bottom` | Their sum plus the safe area; toasts and sheets use it. |

## Top overlay

`import {overlay} from '@3sln/x3/overlay'`. One popover per document that stays above everything else in the top layer while anything holds a lease on it: something floating that must stay reachable whatever the app opens (the feedback capture toolbar uses it).

```js
const lease = overlay(ui).lease({label: 'my widget', order: 0});
lease.root.append(myWidget); // position it yourself, usually position: fixed
// ...
lease.release();
```

- `overlay(ui)` is the same object for every caller on a document. `lease({label?, order?})` returns `{root, release()}`; render into `root` (an element with `display: contents`).
- Leases stack by `order` (lower first, default 0), then by the time taken: the latest is on top. The overlay shows while a lease is held and hides with the last `release()`.
- The overlay itself does not take the pointer; only what you render does, so the app stays usable around it. A press on a lease's content is never a press outside for ui's popovers and menus: an open menu stays open while the user presses your widget.
- When a popover, menu, select popup, tooltip or dialog opens after it, including one inside a shadow root (reported by the layers registry's `change`), the overlay is shown again on top, at most once a frame and six times a second. While a modal dialog or sheet is open the overlay lives inside the topmost one (a modal makes everything outside it unusable) and moves back to the page when it closes. Elements that mark themselves `data-x3-top` and do the same never trigger each other.

## Keeping popovers open: `data-x3-keep-open`

ui's popovers and menus close on a press outside them. Put `data-x3-keep-open` on an element (a floating toolbar, a drawer, a tour backdrop) and a press on it, or anything inside it (shadow roots included), never counts as outside, so the popovers and menus that were open stay open. The press still reaches your element as normal. Put it on a ui popover itself and no press closes that popover, though what opened above it still closes. A press in a modal dialog opened above the popovers never closes them either. It only affects ui's own light dismiss: native `popover="auto"` elements that your app makes still close on any outside press.

## Without install

`install()` sets these up for you. To wire them yourself:

```js
import {place, createLayers, trackViewport, setOverlayInset} from '@3sln/x3';

const layers = createLayers(document);          // what ui.layers is
const stopViewport = trackViewport(document);   // keyboard inset and viewport height
const overlayInset = px => setOverlayInset(document, px);
// place works with any document as is
```

See also [Mobile vs desktop](./?c=%2Fmobile-desktop.md) for when an overlay becomes a sheet instead of being placed, and [Install and styling](./?c=%2Finstall.md).

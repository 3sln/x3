---
title: Place and layers
summary: "ui.place positions overlays inside the visible viewport; ui.layers is the computed top-layer stack, including plain dialog.showModal()."
tags: [core, place, layers]
slug: place-layers
---

# Place and layers

Two small services every overlay builds on: `ui.place` decides where a floating element goes, and `ui.layers` answers "what is open on top of the page right now?".

## ui.place

```js
ui.place(el, anchor, {placement: 'bottom-start', offset: 6, margin: 8, flip: true});
const stop = ui.place.track(el, anchor, {placement, onPlace, onClose});
```

`anchor` is an element, a getter returning one, or a point `{x, y, width?, height?}` (a context-menu click). `place` positions once and returns `{side, x, y, maxInline, maxBlock, flipped}`, or `null` when there is nothing to place against (no anchor, detached, non-finite point). `track` keeps it placed and returns a disposer.

**Placement** is `side[-align]`: `top | bottom | left | right`, plus the logical `start | end` (the anchor's inline direction decides which physical side). Alignment `start | center | end` along the inline axis is logical too: `bottom-start` hugs the anchor's leading edge, so it mirrors in RTL. Alignment on `left`/`right` sides follows the block axis and is not mirrored.

**Rules**

- It places inside the **visible** viewport (`visualViewport`), so pinch zoom and the on-screen keyboard are respected. An open keyboard flips a menu that no longer fits.
- **Flip** to the opposite side only when the preferred side is too small and the other has more room. **Shift** to keep a margin from every edge.
- **Caps** are published as `--x3-place-max-inline` and `--x3-place-max-block`, never as inline `max-*`. Component CSS consumes them, so its own maximum still applies: `max-inline-size: min(22rem, var(--x3-place-max-inline, 100vw))`. The element is measured again after capping, because wrapped text changes its height.
- A minimum cap (96px block, 120px inline) prevents a sliver; very small viewports clamp instead.
- The element is made `position: fixed` with `inset: auto; margin: 0` so the user-agent popover centring never wins.

**Tracking** repositions (one animation frame per burst) on scroll in any ancestor, including inside shadow roots, window resize, visual-viewport resize and scroll, and size changes of the element or the anchor. It **closes the element when the anchor leaves its clip**: scrolled out of a clipping ancestor or the viewport, removed, or collapsed to nothing. The default close hides the popover; pass `onClose` to do something else. After the disposer runs no frame is pending and nothing throws, whatever happened to the anchor.

## ui.layers

The stack is computed from the document on every read: open modal dialogs, open popovers, and anything an x3 element pushed. Nothing can go stale, and a dialog an app opened with a plain `dialog.showModal()` is a layer like any other.

| Member | Meaning |
|---|---|
| `all` | Entries `{el, container, modal, passive, surface, native}`, bottom to top (a fresh snapshot per read) |
| `depth`, `top` | Count, and the topmost element or `null` |
| `modal`, `topModal` | Any open modal; the topmost modal entry |
| `blocking` | Any modal or non-passive layer: app keys should pause |
| `contains(node)` | Is the node inside a layer (crosses shadow roots)? |
| `isSurface(node)` | Is it inside a pushed command surface (palette, search)? |
| `push(el, {modal, passive, surface, container})`, `remove(el)` | Register a layer x3 opens itself |
| `observe(shadowRoot)` | Also watch native dialogs and popovers inside a shadow root; returns a disposer |
| `change` event | Fires whenever the set or a flag changes, including native open and close |

**What counts.** A modal `<dialog>`, an open `[popover]` (auto is blocking; `manual` and `hint` are passive), and pushed layers while connected (and open, if they are popovers or dialogs). A non-modal `dialog.show()` is ordinary page content and not a layer. Tooltips, toasts and anything marked `data-x3-layer="none"` are excluded.

**Order** is open order, which is the top layer's own order, not DOM order. Entries are stamped by observers the moment they open (a microtask for dialogs, the `toggle` event for popovers), so two overlays opened in the same synchronous run read in DOM order until the next microtask.

**Native detection** watches the `open` attribute (set by `showModal()`) with a MutationObserver and `toggle` events for popovers, rather than depending on focus movement. A dialog with nothing focusable still emits `change`. Shadow roots are not reachable from the document, so a component that renders a dialog in its shadow root calls `observe(root)`.

## Insets

`--x3-keyboard-inset` and `--x3-vv-height` are kept on the root element from `visualViewport`. Pinch zoom shrinks the visual viewport just like a keyboard, so the keyboard inset only updates while the page scale is 1 and keeps its last value while zoomed, so sheets and toasts do not jump. `--x3-overlay-inset-bottom` is written by floating bottom chrome (nook's strip) through `ui.overlayInset(px)`; the app's own dock uses `--x3-app-inset-bottom`, so the two never clobber each other.

## Using them from install

```js
const layers = createLayers(document);          // ui.layers
const stopViewport = trackViewport(document);   // keyboard inset
ui.place = place;                               // already document-agnostic: it reads el.ownerDocument.defaultView
ui.overlayInset = px => setOverlayInset(document, px);
```

## Live demo

<deck-demo id="x3ui-place-basic" src="/demos/place-basic.js"></deck-demo>

See also [Mobile vs desktop](./?c=%2Fmobile-desktop.md) for when an overlay becomes a sheet instead of being placed, and [Install and styling](./?c=%2Finstall.md) for the package.

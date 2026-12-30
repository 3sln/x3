---
title: Place and layers
summary: "ui.place positions a floating element next to an anchor inside the visible viewport; ui.layers tells you what is open on top of the page."
tags: [core]
slug: place-layers
---

# Place and layers

The two services x3's overlays build on. `ui.place` puts a floating element next to an anchor and keeps it inside the visible viewport. `ui.layers` tells you what is open on top of the page. Reach for them only when you build a floating element of your own; [`<x3-popover>`](./?c=%2Fpopover.md) and the menus already use them.

<deck-demo id="x3-place-basic" src="/demos/place-basic.js"></deck-demo>

```js
import {install} from '@3sln/x3';

const ui = install(document);
const picker = document.querySelector('#due-picker');   // a [popover]
let stop;
picker.addEventListener('toggle', e => {
  if (e.newState === 'open') stop = ui.place.track(picker, dueButton, {placement: 'bottom-start'});
  else stop?.();
});
```

`track` keeps the element placed as the page scrolls or resizes and closes it when the anchor leaves the screen. `ui.place(el, anchor, options)` places once.

## Options

- `placement`: `side[-align]`, such as `bottom-start` or `top-end`. `start` and `end` follow the text direction, so `bottom-start` mirrors in right-to-left text. The sides can also be logical: `block-start`, `block-end`, `inline-start`, `inline-end`.
- `offset` and `margin`: the gap to the anchor and to the viewport edges.
- `anchor` can be an element, a function returning one, or a point `{x, y}` for a context menu.
- `onClose`: what to do when the anchor goes away (default: hide the popover). `onPlace(result)` reports the side used.

The element flips to the other side only when the preferred one is too small. The space left is published as `--x3-place-max-inline` and `--x3-place-max-block`; use them with your own limit: `max-block-size: min(24rem, var(--x3-place-max-block))`.

## Callouts

With `arrow`, the element becomes a callout: a box with an arrow that points at the anchor, like the nook's first-run banner, the tour's card and a tooltip with `data-tip-arrow`.

```js
ui.place.track(note, saveButton, {placement: 'block-end', arrow: {size: 8, gap: 4}});
```

- `arrow`: `true`, or `{size, gap, aim}`. `size` is the arrow's length and half its base (8 px); `gap` is the space from its tip to the anchor (4 px); `aim` is the point inside the anchor it points at, or a function returning one (the anchor's centre by default).
- `placement` can be a list of sides to try in order. A single side tries its opposite, then the two sides across.
- The arrow sits straight across from the aim when it can. When the box had to shift to stay on screen, the arrow leans so its tip still lands on the aim. If a side would need a lean past 45°, a side that needs less wins. An arrow longer than three times its size is not drawn.
- The callout stays inside the visible viewport and the safe area (`--x3-inset-*`).
- The result has `arrow`: `{side, base, tip, lean, length}`, or null when there is none.
- An SVG drawn behind the content, as its first child, paints the box and its arrow as one shape. Give the box `background: none` and set `--x3-arrow-bg` to its colour. `--x3-arrow-line` and `--x3-arrow-shadow` set the outline and the shadow. The box gets `data-x3-arrow`, with the arrow's side as its value. In forced colours the outline is CanvasText.

## ui.layers

`ui.layers` lists what is open on top of the page: modal dialogs, open popovers, and layers x3 components push, including ones you open with plain `dialog.showModal()`.

```js
addEventListener('keydown', e => {
  if (ui.layers.blocking) return;   // a modal or menu is open: app keys pause
  // ...
});
ui.layers.addEventListener('change', () => updateChrome(ui.layers.depth));
```

`ui.layers.back()` takes one step back in what is on top, as Escape or a phone's Back does: it closes a menu, or asks a dialog to close, which may refuse or go back one view. It returns `true` when something was open. Use it for the browser's Back button, which knows nothing of open dialogs:

```js
addEventListener('popstate', () => {
  if (ui.layers.back()) history.forward();   // the page stays; put back the entry that Back left
  else router.show(location);
});
```

Going forward fires `popstate` too, so skip the one you caused.

The members people use: `blocking`, `modal`, `top`, `depth`, `contains(node)`, and the `change` event. Register an overlay of your own with `ui.layers.push(el, {modal})` and `ui.layers.remove(el)`.

## Gotchas

- Dialogs and popovers inside a shadow root are invisible to the document: call `ui.layers.observe(shadowRoot)` from the component that renders them.
- A press on an element marked `data-x3-keep-open` (a floating toolbar, a drawer) never counts as outside, so x3's open popovers and menus stay open.
- For something that must stay above everything the app opens, take a lease on the top overlay: `import {overlay} from '@3sln/x3/overlay'`, then `overlay(ui).lease()` returns `{root, release()}`; render into `root`.

See also: [Mobile and desktop](./?c=%2Fmobile-desktop.md), for when an overlay becomes a sheet instead.

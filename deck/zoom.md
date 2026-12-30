---
title: Zoom
summary: "<x3-zoom> is a box to look closely at a picture or a page in, by pinching, dragging, double-tapping or keys."
tags: [composition]
slug: zoom
---

# Zoom

`<x3-zoom>` from `@3sln/x3/zoom` shows all of a picture, a drawing or a page of a document, and lets people zoom in and move about.

<deck-demo id="x3-zoom" src="/demos/zoom.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as zoom from '@3sln/x3/zoom';

zoom.install(install(document));
```

```html
<x3-zoom id="receipt" label="Receipt" style="block-size: 70dvh">
  <img src="receipt.jpg" alt="Receipt from Lidl, 23.40">
</x3-zoom>
```

Give the box a size. The first child is what is shown: an image, a video, an SVG with a `viewBox`, a canvas, or any element with `data-width` and `data-height`. More children lie over it, stretched to the same size, so marks placed in percentages stay on their spot. Buttons and links on them work.

## In and out

| | |
|---|---|
| Two fingers, or a trackpad's pinch | Zooms at that point |
| Double tap or double click | Zooms in there, or back to all of it |
| Ctrl and the wheel | Zooms at the pointer |
| `+`, `-` and `0` with the box focused | In, out, all of it |
| One finger, a drag, the arrow keys, the scrollbars | Move about |

From code: `el.zoom` (1 shows all of it) reads and sets it, `el.max` is the most it can be, `el.zoomed` says whether it is zoomed in, and `el.reset()` goes back at once. `x3-zoom` fires on a change (`detail: {zoom, max}`). `:state(zoomed)` styles it.

Add your own zoom buttons: not everyone can pinch or double-tap.

```js
plus.addEventListener('click', () => { receipt.zoom *= 1.5; });
```

## Gotchas

- In [`<x3-views swipe>`](./?c=%2Fviews.md), a swipe turns the page until it is zoomed in; then it moves the page. Call `reset()` on the page that was left.
- What is in the box is laid out larger, not scaled as a picture. An SVG stays sharp. Draw a canvas again at the new size on `x3-zoom`.

---
title: Gesture ownership
summary: "ui.gesture.drag builds custom drags that react only to gestures starting on the control, and keep the pointer until it lifts."
tags: [core]
slug: gesture
---

# Gesture ownership

Use `ui.gesture.drag` for every custom drag: sheets, scrubbers, handles. A control reacts only to a drag that starts on it, and once it claims the pointer it owns it until the pointer lifts: nothing else reacts, the page does not scroll, and the click after the drag is swallowed.

<deck-demo id="x3-gesture-basic" src="/demos/gesture.js"></deck-demo>

```js
import {install} from '@3sln/x3';

const ui = install(document);
const off = ui.gesture.drag(seekBar, {
  axis: 'x',                                // a vertical swipe still scrolls the page
  onMove: e => seekTo(fractionAt(seekBar, e)),
  onTap: e => seekTo(fractionAt(seekBar, e)),
});
// later: off()
```

## Options people set

- `axis`: `'x'`, `'y'` or `'both'` (default). It sets `touch-action`, so the other axis still scrolls until the drag claims the pointer.
- `onStart`, `onMove`, `onEnd`: the drag. Return `false` from `onStart` to decline it (for example, a sheet that is already at the top).
- `onTap`: a press that never became a drag.
- `onCancel`: the system, or `off.abort()`, cancelled the drag.
- `capture: false`: leave taps on buttons inside the element alone; the pointer is captured only once the drag starts.
- `underlay: true`: cover the page for the length of the drag, for a control that moves or hides itself mid-gesture.

## Gotchas

- Don't build a drag from `pointermove` on `window`, and don't `preventDefault` the click after it: the claim already swallows it.
- Each finger is its own pointer; a second finger on a control that already owns one is ignored.
- A drag claims its pointer with pointer capture, which a synthetic `PointerEvent` cannot take, so tests drive drags with real input: touch through the Chrome DevTools Protocol (`Input.dispatchTouchEvent`) in Chromium, or the test runner's real mouse (Playwright's `page.mouse`) in Firefox.

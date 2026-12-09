---
title: Gesture ownership
summary: "ui.gesture.drag handles drags so a control reacts only to gestures that start on it, and one owner keeps a pointer until it lifts."
tags: [core]
slug: gesture
---

# Gesture ownership

Use `ui.gesture.drag` for every custom drag: sheets, scrubbers, handles. It applies two rules:

- Origin: a control reacts only to a gesture that starts on it (`pointerdown` on the control, then pointer capture). Hovering over it or dragging onto it from elsewhere does nothing.
- Exclusive claim: until the pointer travels past the threshold, the browser may still scroll. Once a control claims the pointer, it owns it until the pointer lifts: nothing else can claim it, the click after the drag is swallowed, and the page does not scroll.

Related: a scrim closes a dialog only if the pointer also went down on the scrim; after a long-press opens a context menu, the following click is ignored; system gestures (edge-back) and native long-press text selection are left alone.

<deck-demo id="x3ui-gesture-basic" src="/demos/gesture.js"></deck-demo>

## API

`ui.gesture.drag(el, options)` returns a disposer.

```js
const off = ui.gesture.drag(el, {
  threshold: 8,        // px of travel before the claim (default 8)
  axis: 'x',           // 'x' | 'y' | 'both' (default 'both')
  capture: true,       // capture the pointer on press; false captures it when the drag starts, so taps on controls inside el stay taps
  underlay: false,     // show a layer that swallows other input during the claim
  below: () => [menu], // popovers to keep above the underlay
  onDown(e, g) {},     // pointerdown on el
  onStart(e, g) {},    // threshold crossed; return false to decline the gesture
  onMove(e, g) {},     // after the claim
  onEnd(e, g) {},      // pointerup after a claim
  onTap(e, g) {},      // pointerup with no claim
  onCancel(e, g) {},   // pointercancel, or abort() (e is null for abort)
});

off.abort(); // end an in-flight gesture: onCancel runs, onEnd does not
off();       // stop listening (also aborts) and restore touch-action
```

`ui.gesture.active` is a live array of current claims, `{pointerId, owner}`. `ui.gesture.addEventListener('claim' | 'release', fn)` reports changes, with the claim in `event.detail`.

## Behaviour

- A pointer has at most one owner. A later claim is refused, and that control's `onMove` never runs.
- A claim ends when its pointer goes up or is cancelled, wherever that happens.
- The click after a claimed drag is swallowed, for at most 350 ms and only until the next `pointerdown`, so a quick tap elsewhere still lands. A plain tap is not swallowed and calls `onTap`. This works for controls inside iframes too.
- `drag()` sets `touch-action`: `axis: 'x'` gives `pan-y` (the page can still scroll vertically until you claim), `'y'` gives `pan-x`, `'both'` gives `none`. The disposer restores the previous value.
- Each finger is its own pointer. A second finger on a control that already owns one is ignored.
- With `underlay: true`, a transparent top-layer element covers the page for the length of the claim and swallows other pointers, wheel and hover. Use it when the control moves or hides itself mid-gesture.

## Do and don't

- Native `<input type=range>` already follows these rules.
- Don't listen to `mousemove` or `pointermove` on `window` to build a drag.
- Don't call `preventDefault` on `click` to hide a drag; the claim already does it.

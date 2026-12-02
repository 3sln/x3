---
title: Gesture ownership
summary: "ui.gesture.drag: a control reacts only to gestures that start on it, and a claimed pointer belongs to one owner until it lifts."
tags: [core, gesture]
slug: gesture
---

# Gesture ownership

Two rules, from [Conventions](./?c=%2Fconventions.md), implemented once in core so every drag (sheets, scrubbers, the nook handle) behaves the same.

- **Rule A, origin.** A control reacts only to a gesture that begins in its own hit area: `pointerdown` on it, then pointer capture. Never to hover, never to a drag that started elsewhere.
- **Rule B, exclusive claim.** Before the threshold the browser may still scroll. Once a component claims, it owns that pointer until it lifts: no other owner can claim it, the click that trails the drag is swallowed, and the page does not scroll.

<deck-demo id="x3ui-gesture-basic" src="/demos/gesture.js"></deck-demo>

## API

`ui.gesture.drag(el, options)` is the only public way to take a gesture. It returns a disposer.

```js
const off = ui.gesture.drag(el, {
  threshold: 8,        // px of travel before the claim (default 8)
  axis: 'x',           // 'x' | 'y' | 'both' (default 'both')
  underlay: false,     // opt in to the swallowing layer, see below
  below: () => [menu], // popovers to keep above the underlay
  onDown(e, g) {},     // pointerdown on el
  onStart(e, g) {},    // threshold crossed; return false to decline (not my gesture)
  onMove(e, g) {},     // after the claim
  onEnd(e, g) {},      // pointerup after a claim
  onTap(e, g) {},      // pointerup with no claim
  onCancel(e, g) {},   // pointercancel, or abort(): e is null for abort
});

off.abort(); // end an in-flight gesture from outside: onCancel runs, onEnd does not
off();       // stop listening (also aborts) and restore touch-action
```

`ui.gesture.active` is a live array of current claims (`{pointerId, owner}`), useful in tests. `ui.gesture.addEventListener('claim' | 'release', fn)` reports changes (`event.detail` is the claim).

## Behaviour

- **First claim wins.** A pointer has at most one owner; a later claim on it is refused and the loser's `onMove` never runs.
- **Auto-release.** A claim always ends when its pointer goes up or is cancelled, wherever that happens. Components never release by hand, so a forgotten release cannot leak. Claiming itself is internal; `drag()` is the API.
- **Click suppression.** The click that trails a claimed drag is swallowed (for 350 ms at most, and only until the next pointerdown, so a quick tap on something else is delivered); a plain tap is not, and reports `onTap`. The guard listens on the owner element's own window, so owners inside iframes work.
- **`touch-action`.** `drag()` sets it for you: `axis: 'x'` gives `pan-y` (the page can still scroll vertically until you claim), `'y'` gives `pan-x`, `'both'` gives `none`. The previous value is restored by the disposer.
- **Multi-touch.** Each finger is its own pointer; a second finger on a control that already owns the first is ignored, and a control never reacts to a finger that started elsewhere.
- **Underlay (opt-in).** `underlay: true` shows a transparent top-layer element for the length of the claim that swallows other pointers, wheel and hover. Measurements showed pointer capture plus Rule A alone stop every leak in Chromium and Firefox, so it is off by default; use it for owners that re-parent or hide themselves mid-gesture. WebKit is not yet measured.

## Do and don't

- Do begin every custom drag with `ui.gesture.drag`; native `<input type=range>` already follows the rules.
- Don't listen to `mousemove` or `pointermove` on `window` to implement a drag.
- Don't call `preventDefault` on `click` yourself to hide a drag; the claim already does.

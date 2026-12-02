---
title: Motion
summary: "One definition, two outputs: ui.motion for WAAPI and the same keyframes in ui.css.anim; reduced-motion policy."
tags: [core, motion]
slug: motion
---

# Motion

Motion is defined once and delivered two ways. Durations and easings come from the [motion tokens](./?c=%2Ftokens.md).

## The registry

`ui.motion` holds named keyframes: `fade`, `fade-out`, `rise`, `enter`, `exit`, `pop`, `sheet-up`, `sheet-down`. `ui.motion.timing(name)` reads the duration and easing tokens at call time (pass an element as the third argument to read them from its subtree; `play` does).

| Call | Returns |
|---|---|
| `ui.motion.<name>`, `keyframes(name, el?)` | WAAPI keyframes, already reduced when motion is reduced |
| `timing(name, overrides?, el?)` | `{fill, duration (ms), easing}` from the tokens |
| `play(el, name, overrides?)` | the `Animation` from `el.animate` |
| `spec(name, overrides?, el?)` | a dodo spec, `{animation: {keyframes, options}}` |
| `shorthand(name)` | the CSS `animation` value, `x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards` |
| `reduced(el?)` | whether motion is reduced right now |
| `define(name, keyframes, timing?, {reduced?})` | adds a motion to both outputs |
| `names` | every registered name |

<deck-demo id="x3ui-motion" src="/demos/motion.js"></deck-demo>

```js
// Web Animations API
el.animate(ui.motion.enter, ui.motion.timing('enter'));
ui.motion.play(el, 'enter');

// dodo presence animation
withPresence(open$, view, {spawn: ui.motion.spec('enter'), despawn: ui.motion.spec('exit')});
```

```css
/* the same definitions as CSS, from ui.css.anim */
.thing { animation: x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards; }
```

`spec()` is lazy: dodo reads it when each transition starts, so the reduced-motion and token state of that moment applies, not that of when the view was built. The exit motions use `fill: forwards` and the enters `backwards`, which is what `withPresence` wants (the exit holds until the node is hidden).

`ui.css.anim` compiles every motion into `@keyframes x3-<name>`. WAAPI use needs no sheet; a shadow root whose CSS names an `x3-*` animation adopts `ui.css.anim` ([Install and styling](./?c=%2Finstall.md)).

## Custom motions

`ui.motion.define(name, keyframes, timing)` (also the `defineMotion` export of `@3sln/ui`) adds to the registry and rewrites every document's `anim` sheet, so roots that adopted it update live. Keyframes are an array of WAAPI frames (`offset`, `easing` and camelCase properties are compiled; `composite` is dropped). `timing` values are token names (`'--x3-duration-3'`) or plain values. A name that matches `down|out|exit|leave|close|hide` degrades to a fade-out when reduced, any other to a fade-in; pass `{reduced: frames}` to say exactly what the reduced version is.

Server rendering: `animCss()` returns the sheet text for a `<style>` element, and the document's sheet is `animSheet(document)`. Both are DOM-free to import.

## Overlays use transitions

Popovers, menus, sheets, dialogs, tooltips and toasts open and close with CSS **transitions** and `@starting-style` (with `allow-discrete` for exits where supported), not keyframes. Distances are multiplied by `--x3-motion-scale`. Component-owned loops (spinners, shimmer) keep their `@keyframes` inside that component's own shadow sheet.

## Reduced motion

Honoured by `prefers-reduced-motion` or `--x3-motion-scale: 0`:

- In JS, `ui.motion.<name>` returns frames with movement (translate, scale, rotate) removed and opacity kept; a pure-movement effect degrades to a fade.
- In CSS, `ui.css.anim` contains a `@media (prefers-reduced-motion: reduce)` block redefining each `x3-<name>` with the same reduced frames. A CSS media query cannot see `--x3-motion-scale`, so on the CSS side that token only scales the distances that overlays compute with it; use the media query for keyframes.

Guidelines: motion explains a change (where something came from or went); it never decorates. Exits are shorter than enters. Never make motion the only signal of a state change.

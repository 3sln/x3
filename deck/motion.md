---
title: Motion
summary: "One definition, two outputs: ui.motion for WAAPI and the same keyframes in ui.css.anim; reduced-motion policy."
tags: [core, motion]
slug: motion
---

# Motion

Motion is defined once and delivered two ways. Durations and easings come from the [motion tokens](./?c=%2Ftokens.md).

## The registry

`ui.motion` holds named keyframes: `fade`, `fade-out`, `rise`, `enter`, `exit`, `pop`, `sheet-up`, `sheet-down`. `ui.motion.timing(name)` reads the duration and easing tokens at call time.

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

`ui.css.anim` compiles every motion into `@keyframes x3-<name>`. WAAPI use needs no sheet; a shadow root whose CSS names an `x3-*` animation adopts `ui.css.anim` ([Install and styling](./?c=%2Finstall.md)).

## Custom motions

`ui.motion.define(name, keyframes, timing)` (also `X3UI.defineMotion`) adds to the per-window registry and rewrites every document's `anim` sheet, so roots that adopted it update live.

## Overlays use transitions

Popovers, menus, sheets, dialogs, tooltips and toasts open and close with CSS **transitions** and `@starting-style` (with `allow-discrete` for exits where supported), not keyframes. Distances are multiplied by `--x3-motion-scale`. Component-owned loops (spinners, shimmer) keep their `@keyframes` inside that component's own shadow sheet.

## Reduced motion

Honoured by `prefers-reduced-motion` or `--x3-motion-scale: 0`:

- In JS, `ui.motion.<name>` returns frames with movement (translate, scale, rotate) removed and opacity kept; a pure-movement effect degrades to a fade.
- In CSS, `ui.css.anim` contains a `@media (prefers-reduced-motion: reduce)` block redefining each `x3-<name>` with the same reduced frames.

Guidelines: motion explains a change (where something came from or went); it never decorates. Exits are shorter than enters. Never make motion the only signal of a state change.

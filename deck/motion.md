---
title: Motion
summary: "Named enter and exit animations you can play from JS or use as CSS keyframes, with reduced motion handled for you."
tags: [core]
slug: motion
---

# Motion

`ui.motion` is a small library of named animations (`fade`, `fade-out`, `rise`, `enter`, `exit`, `pop`, `sheet-up`, `sheet-down`). Play one from JS, or use the same keyframes in CSS. Timing comes from the [motion tokens](./?c=%2Ftokens.md), and reduced motion is handled for you.

<deck-demo id="x3-motion" src="/demos/motion.js"></deck-demo>

```js
import {install} from '@3sln/x3';

const ui = install(document);
ui.motion.play(row, 'enter');                                   // returns the Animation
await ui.motion.play(row, 'exit').finished.catch(() => {});
row.remove();
```

```css
.badge.bump { animation: x3-pop var(--x3-duration-3) var(--x3-ease-enter) backwards; }
```

`ui.motion.shorthand(name)` gives that CSS value. In a shadow root, adopt `anim(root)` (`import {anim} from '@3sln/x3'`) for the keyframes ([Install and styling](./?c=%2Finstall.md)).

## The calls you use

- `spec(name)`: a spec for [dodo's `withPresence`](https://github.com/3sln/dodo/blob/main/deck/animate.md), so an element plays `enter` as it appears and `exit` before it is removed.
- `define(name, keyframes, timing)`: add your own motion to both JS and CSS. Timing values can be token names.
- `reduced(el)`: whether motion is reduced for that element right now.

```js
import {div} from '@3sln/dodo';
import {cell} from '@3sln/dodo/reactive';
import {withPresence} from '@3sln/dodo/animate';

const open = cell(false);
const panel = withPresence(open, () => div('Filters').classes('panel'), {
  spawn: ui.motion.spec('enter'), despawn: ui.motion.spec('exit'), mode: 'remove',
});
```

## Reduced motion

When the user asks for reduced motion, or `--x3-motion-scale` is `0`, every motion keeps its fade and drops its movement.

## Gotchas

- CSS keyframes follow only the media query: a media query cannot read `--x3-motion-scale`, so setting it to `0` reduces JS motions and overlay movement, not `animation: x3-*` in your CSS.
- Popovers, menus, sheets, dialogs, tooltips and toasts animate with their own CSS transitions; you do not call `ui.motion` for them.

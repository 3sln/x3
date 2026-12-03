---
title: Motion
summary: "Named enter and exit animations you can play from JS or use as CSS keyframes, with reduced motion handled for you."
tags: [core, motion]
slug: motion
---

# Motion

`ui.motion` is a set of named animations. Play one with the Web Animations API (WAAPI), hand it to a dodo presence transition, or use the same keyframes in CSS through `ui.css.anim`. Durations and easings come from the [motion tokens](./?c=%2Ftokens.md).

Built-in names: `fade`, `fade-out`, `rise`, `enter`, `exit`, `pop`, `sheet-up`, `sheet-down`.

<deck-demo id="x3ui-motion" src="/demos/motion.js"></deck-demo>

```js
// Web Animations API
el.animate(ui.motion.enter, ui.motion.timing('enter'));
ui.motion.play(el, 'enter');
```

```css
/* the same keyframes in CSS, from ui.css.anim */
.thing { animation: x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards; }
```

## API

| Call | Returns |
|---|---|
| `ui.motion.<name>`, `keyframes(name, el?)` | WAAPI keyframes, already reduced when motion is reduced |
| `timing(name, overrides?, el?)` | `{fill, duration (ms), easing}`, read from the tokens at call time |
| `play(el, name, overrides?)` | the `Animation` from `el.animate` |
| `spec(name, overrides?, el?)` | a dodo spec, `{animation: {keyframes, options}}` |
| `shorthand(name)` | the CSS `animation` value, e.g. `x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards` |
| `reduced(el?)` | whether motion is reduced right now |
| `define(name, keyframes, timing?, {reduced?})` | adds a motion to both JS and CSS |
| `names` | every registered name |

Pass an element as `el` to read tokens and reduced-motion state from its subtree; `play` always does.

- `spec()` is read when each transition starts, so the tokens and reduced-motion state of that moment apply.
- Exit motions use `fill: forwards` and enter motions `backwards`, so with `withPresence` the exit holds until the node is hidden.

## With dodo

`spec(name)` returns a spec for [dodo's `withPresence`](https://github.com/3sln/dodo/blob/main/deck/animate.md): the element plays `enter` as it appears and `exit` before it is removed.

```js
import {div} from '@3sln/dodo';
import {cell} from '@3sln/dodo/reactive';
import {withPresence} from '@3sln/dodo/animate';

const open = cell(false);
const panel = withPresence(open, () => div('Filters…').classes('panel'), {
  spawn: ui.motion.spec('enter'),
  despawn: ui.motion.spec('exit'),
  mode: 'remove',
});
```

## CSS

`ui.css.anim` contains `@keyframes x3-<name>` for every motion. WAAPI use needs no stylesheet. A shadow root whose CSS uses an `x3-*` animation adopts `ui.css.anim` ([Install and styling](./?c=%2Finstall.md)).

For server rendering, `animCss()` returns the sheet text for a `<style>` element, and `animSheet(document)` returns the document's sheet. Both can be imported without a DOM.

## Custom motions

```js
ui.motion.define('slide-in', [{transform: 'translateX(-1rem)', opacity: 0}, {transform: 'none', opacity: 1}], {duration: '--x3-duration-2'});
```

`ui.motion.define(name, keyframes, timing?, {reduced?})` (also exported as `defineMotion`) adds the motion and updates every document's `anim` sheet, so shadow roots that adopted it update live.

- `keyframes` is an array of WAAPI frames. `offset`, `easing` and camelCase properties are compiled to CSS; `composite` is dropped.
- `timing` values are token names (`'--x3-duration-3'`) or plain values. Defaults: `--x3-duration-3` and `--x3-ease-standard`.
- When motion is reduced, a name matching `down|out|exit|leave|close|hide` becomes a fade-out and any other name a fade-in. Pass `{reduced: frames}` to choose the reduced frames yourself.

## Overlays

Popovers, menus, sheets, dialogs, tooltips and toasts open and close with CSS transitions and `@starting-style`, not with these keyframes. Their distances are multiplied by `--x3-motion-scale`. Spinners and shimmer keep their own `@keyframes` inside their component.

## Reduced motion

Motion is reduced when the user sets `prefers-reduced-motion`, or when `--x3-motion-scale` is `0`.

- In JS, `ui.motion.<name>` drops movement (translate, scale, rotate) and keeps opacity. A motion that is only movement becomes a fade.
- In CSS, `ui.css.anim` redefines each `x3-<name>` with the same reduced frames inside `@media (prefers-reduced-motion: reduce)`. CSS media queries cannot read `--x3-motion-scale`, so in CSS that token only affects overlay distances; keyframes follow the media query.

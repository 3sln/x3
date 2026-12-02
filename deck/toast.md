---
title: Toasts
summary: "ui.toast(message, {undo, action, timeout, kind}) from @3sln/ui/toast: a polite live region that stays clickable inside modals and is placed by purpose through anchors."
tags: [composition, toast, overlay]
slug: toast
---

# Toasts

A toast is a short message that confirms something and, when the act can be reversed, offers **Undo**. Toasts are a composition: nothing loads until you import `@3sln/ui/toast`, which registers `ui.toast` and the `<x3ui-toasts>` element for every package `install()` makes (before or after the import).

<deck-demo id="x3ui-toast" src="/demos/toast.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/toast';

const ui = install(document);
const dismiss = ui.toast('Deleted 3 items', {undo: () => restore()});
ui.toast('Could not reach the server', {kind: 'error', timeout: 0});
```

## API

`ui.toast(message, options)` returns a function that dismisses that toast.

| Option | Meaning |
|---|---|
| `message` | A string, or `tr => tr('…')` translated in the `x3ui` scope |
| `undo` | A function. Sugar for an action labelled with the translated **Undo** |
| `action` | `{label, run}`; `label` is a string or `tr => message`. Runs once, then the toast goes |
| `timeout` | Milliseconds. Default 5000, or 10000 when there is an action (WCAG 2.2.1). `0` keeps it until dismissed, and adds a labelled dismiss button |
| `kind` | `info` (default), `success`, `warning`, `error`: a leading edge colour, never the only signal (put the meaning in the words) |

`ui.toast.clear()` dismisses everything; `ui.toast.region` is the `<x3ui-toasts>` element once one has been shown. At most four toasts show at once and the oldest makes way.

## Behaviour

- **Polite live region.** The region holds one `role="status"` with `aria-live="polite"` and a translated label ("Notifications"). Each toast is added after the region is laid out so the first message is announced too.
- **Time to act.** The timer pauses while a toast is hovered or has focus and resumes with a two second grace period. Escape inside a toast dismisses it. The region sits at the end of the page (or of the open dialog), so Tab reaches an action after the page's own controls.
- **Inside modals.** Everything outside an open modal is inert, so a toast shown there could not be clicked. While a modal is open the region mounts inside the topmost modal; when that modal closes, or another opens, it moves with the stack. A toast never counts as a layer: `ui.layers` ignores it and it blocks no keys.
- **Reduced motion.** Toasts enter and leave with a short fade and rise scaled by `--x3-motion-scale`; with reduced motion they appear and disappear at once.
- **Forced colours.** A `Canvas` surface with a `CanvasText` border.
- **Chrome text** ("Undo", "Dismiss", "Notifications") comes from the shipped catalogue and re-renders if the catalogue arrives after the toast. Your own messages are yours to translate.

## Where it appears

A toast is placed by **purpose**, not by an element you pass. The region asks the anchors seam for `status`:

- **Default.** Bottom centre of the visible viewport, above the bottom reserve (`--x3-reserve-bottom`: safe area, the app's dock, floating chrome such as nook's strip). The visual viewport already excludes the on-screen keyboard, and the position follows scroll, resize and pinch zoom.
- **Providers.** Chrome may answer `status` with its own geometry (nook will, on narrow screens, so an Undo is under the thumb that just acted). The highest priority eligible provider wins.
- **Eligibility** is decided every time, never cached: the provider's `when()` is not false, its element is connected and has a box, and its element is **not inert under the topmost modal**. That last check applies even if the provider answers with a plain rectangle, so a nook that is suspended under a dialog never captures a toast.

Anchors are an internal seam (`@3sln/ui/internal/anchors`, not public API): `anchors(ui).provide(purpose, {id, element, rect, placement, when, priority, offset})` and `resolve(purpose, {shape})`. Placement is `side[-align]` as in [Place and layers](./?c=%2Fplace-layers.md), either a string or `{row, column}` by the consumer's shape. It becomes public when a second provider outside our own compositions needs it.

## Tokens

Surface `--x3-surface-inverse` with `--x3-fg-inverse` (the contrast pair also used by tooltips), `--x3-elevation-sheet`, `--x3-radius-3`, durations and easings from [Motion](./?c=%2Fmotion.md).

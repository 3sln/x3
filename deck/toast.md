---
title: Toasts
summary: "@3sln/x3/toast shows a short status message, with an optional Undo or action."
tags: [composition]
slug: toast
---

# Toasts

A toast is a short message that confirms something happened and, when it can be reversed, offers **Undo**. `install(ui)` returns the **toaster** and defines the `<x3-toasts>` element.

<deck-demo id="x3-toast" src="/demos/toast.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as toast from '@3sln/x3/toast';

const ui = install(document);
const toaster = toast.install(ui);
const dismiss = toaster.show('Deleted 3 items', {undo: () => restore()});
toaster.show('Could not reach the server', {kind: 'error', timeout: 0});
```

## API

`toaster.show(message, options)` returns a function that dismisses that toast.

| Option | Meaning |
|---|---|
| `message` | A string, or `tr => tr('…')` translated in the `x3` scope |
| `undo` | A function; shorthand for an action labelled with the translated **Undo** |
| `action` | `{label, run}`; `label` is a string or `tr => message`. Runs once, then the toast closes |
| `timeout` | Milliseconds. Default 5000, or 10000 with an action. `0` keeps it until dismissed and adds a dismiss button |
| `onClose` | Called once when the toast goes, by timeout, dismissal or its action |
| `kind` | `info` (default), `success`, `warning` or `error`. Sets `data-kind` on the toast; the look is the same for every kind, so say the meaning in the words |

Install option `anchor: () => Element | null`: while it answers an element with a box, toasts sit just below it at its inline end instead of the viewport's bottom (use it to keep them off a view's controls). On a coarse pointer the buttons are at least 44px tall.

`toaster.clear()` dismisses all toasts. `toaster.region` is the `<x3-toasts>` element once a toast has been shown. At most four show at once; the oldest makes way. `toaster.css.toast` is the region's stylesheet (it adopts it itself), and `toaster.dispose()` removes the region.

## Behaviour

- Toasts live in a `role="status"`, `aria-live="polite"` region labelled "Notifications".
- The timer pauses while a toast is hovered or focused, and resumes with two seconds' grace. Escape inside a toast dismisses it. The region sits at the end of the page, so Tab reaches its actions after the page's own controls.
- While a modal is open, toasts appear inside the topmost one so they stay clickable, and follow as modals open and close. A toast is not a layer: `ui.layers` ignores it and it blocks no keys.
- "Undo", "Dismiss" and "Notifications" come from the shipped catalogue. Translate your own messages.

## Where it appears

By default toasts sit at the bottom centre of the visible viewport, above the on-screen keyboard and the bottom reserve (`--x3-reserve-bottom`: safe area, the app's dock, floating chrome). They follow scroll, resize and pinch zoom. App chrome such as nook can take over the position on narrow screens, so an Undo appears under the thumb that just acted; chrome hidden behind an open modal never does.

## Tokens

`--x3-surface-inverse` with `--x3-fg-inverse`, `--x3-elevation-sheet`, `--x3-radius-3`, and durations and easings from [Motion](./?c=%2Fmotion.md).

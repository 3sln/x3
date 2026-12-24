---
title: Toasts
summary: "A short message that confirms something happened, with Undo when it can be reversed."
tags: [composition]
slug: toast
---

# Toasts

A toast is a short message that confirms something happened and, when it can be reversed, offers **Undo**. Act at once and offer Undo, rather than asking "Are you sure?" first.

<deck-demo id="x3-toast" src="/demos/toast.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as toast from '@3sln/x3/toast';

const toaster = toast.install(install(document));
toaster.show('Deleted 3 items', {undo: () => restore()});
```

## Options

`toaster.show(message, options)` returns a function that dismisses the toast.

- `undo`: a function, shown as a translated **Undo** button.
- `action: {label, run}`: any other single action, such as Retry.
- `timeout`: how long it stays, in ms: 5 seconds by default, 10 with an action. `0` keeps it until dismissed. Use that for errors the user must see.
- `kind`: `info`, `success`, `warning` or `error`. Every kind looks the same, so say the meaning in the words.

`message` and `label` are strings or `tr => string`. `toaster.clear()` dismisses them all.

Every toast ends in an **✕** that dismisses it at once, so it never keeps covering something the user needs.

Text that needs more than two lines beside the buttons turns the toast into a box: the text at full width, the action and the ✕ in a row beneath it. It happens by itself, from the room there is. Still keep messages short: a toast is read in passing.

```js
toaster.show('Could not save: you are offline', {kind: 'error', timeout: 0, action: {label: 'Retry', run: save}});
toaster.show('Playing in another tab', {timeout: 0, action: {label: 'Use here', run: takeOver}});
```

An action is any one thing that answers the message: **Retry** after a failure, **Use here** to take a live session over from another tab, **View** for something just made. The toast closes and then `run` runs. When the action is also a [command](./?c=%2Fcommands.md), run it through the registry (`run: () => ui.commands.invoke('inbox.useHere')`) so the toast, its button in the page and the command palette do the same thing ([Connection states](./?c=%2Fmedia-empty-states.md)).

## A toast that changes

For work that takes a moment, keep what `show` returns and `update` it when the state changes:

```js
const toast = toaster.show('Saving…', {timeout: 0});
try {
  await save();
  toast.update('Saved');
} catch {
  toast.update('Could not save', {kind: 'error', timeout: 0, action: {label: 'Retry', run: retry}});
}
```

While the toast shows, it changes in place. If the user has dismissed it, or it timed out, the new state appears as a new toast, so they still learn how it ended. The options are the new state's own: an action or `timeout` is not carried over. Only `onClose` is kept while the same toast shows, unless you pass another.

Update when the state changes, not on every step of a progress count: each update would bring back a toast the user had dismissed.

## Gotchas

- While a toast shows, **F6** moves focus to its action, or to the ✕ when it has none; Escape there dismisses it. **Mod+Z** (outside text fields) runs the newest Undo. When the toast goes, focus returns to where it was before it entered the toast.
- While a modal is open, toasts show inside it so they stay clickable.
- App chrome such as the [nook](./?c=%2Fnook.md) can move toasts beside it on narrow screens, so Undo appears under the thumb that just acted. To place them under a view's own header, install with `anchor: () => element`.

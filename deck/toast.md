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

Show none when the result is already in view: an item that was just added to the list says so itself. The same goes for "All done" boxes. Speak up for work that goes on, stopped, failed or left something out, and for what can be undone.

## Options

`toaster.show(message, options)` returns a function that dismisses the toast.

- `undo`: a function, shown as a translated **Undo** button.
- `action: {label, run}`: any other single action, such as Retry.
- `timeout`: how long it stays, in ms: 5 seconds by default, 10 with an action. `0` keeps it until dismissed. Use that for errors the user must see.
- `kind`: `info`, `success`, `warning` or `error`. Every kind looks the same, so say the meaning in the words.

`message` and `label` are strings or `tr => string`. `toaster.clear()` dismisses them all.

## Several at once

Toasts stack. The newest is in front, and the edges of the ones behind it show above it. A control on top of the stack opens the full list:

- With a finger, a grip: drag it up or tap it. Drag it down, or tap it again, to close the list.
- With a mouse, a button: **Show 2 more**, then **Show less**.

The open list shows a few toasts at a time and scrolls; an end with more beyond it fades. It also has **Clear all**, which dismisses every toast.

Escape on the controls or a press outside also closes the list.

Every toast gets its full time in front. While another toast covers it, its clock waits, then runs on when it is back in front. All clocks wait while the list is open. A toast with `timeout: 0` in front holds the ones behind it until it goes.

## Dismissing

A toast that just passes has nothing to press and lets clicks and taps through to what is under it. That is one that is alone, short, has no action and stays 5 seconds or less, such as "Copied". Every other toast ends in an **✕**: one that stays longer, has an action or long text, or has shared the screen with another. Once a toast has its ✕ it keeps it.

| | The front toast | All of them |
|---|---|---|
| Mouse | ✕ | **Clear all** in the open list |
| Finger | ✕, or swipe right | Swipe left (the whole stack follows the finger), or **Clear all** |
| Keyboard | **Alt+X** | **Alt+Shift+X** |

In the open list, a swipe right dismisses the toast under the finger. In right-to-left text the two directions swap. The keys work anywhere outside a text field, while a toast shows, and people can change them in the [shortcut editor](./?c=%2Fkeymap.md). Dismissing never runs the action.

## Long text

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

While the toast shows, it changes in place, and comes to the front if another covers it. If the user has dismissed it, or it timed out, the new state appears as a new toast, so they still learn how it ended. The options are the new state's own: an action or `timeout` is not carried over. Only `onClose` is kept while the same toast shows, unless you pass another.

Update when the state changes, not on every step of a progress count: each update would bring back a toast the user had dismissed.

## Gotchas

- A press on a toast's buttons leaves the focus where it is. While someone is writing, so does a press on its words, and a phone's keyboard stays up.
- While a toast shows, **F6** moves focus to its action, or to the ✕ when it has none (a passing toast gets its ✕ then, and waits while it has focus); Escape there dismisses it. **Mod+Z** (outside text fields) runs the newest Undo, also when its toast is behind another. Shift+Tab from the front toast reaches the controls above the list. A new toast never covers one that has focus: the list opens instead. When the toast goes, focus returns to where it was before it entered the toast.
- While a modal is open, toasts show inside it so they stay clickable. Over a bottom sheet they show at the top of the screen, clear of the sheet's buttons.
- App chrome such as the [nook](./?c=%2Fnook.md) can move toasts beside it on narrow screens, so Undo appears under the thumb that just acted. To place them under a view's own header, install with `anchor: () => element`.

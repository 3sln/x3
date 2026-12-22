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
- `timeout`: `0` keeps it until dismissed, with a dismiss button. Use it for errors the user must see.
- `kind`: `info`, `success`, `warning` or `error`. Every kind looks the same, so say the meaning in the words.

`message` and `label` are strings or `tr => string`. `toaster.clear()` dismisses them all.

```js
toaster.show('Could not save: you are offline', {kind: 'error', timeout: 0, action: {label: 'Retry', run: save}});
toaster.show('Playing in another tab', {timeout: 0, action: {label: 'Use here', run: takeOver}});
```

An action is any one thing that answers the message: **Retry** after a failure, **Use here** to take a live session over from another tab, **View** for something just made. The toast closes and then `run` runs. When the action is also a [command](./?c=%2Fcommands.md), run it through the registry (`run: () => ui.commands.invoke('inbox.useHere')`) so the toast, its button in the page and the command palette do the same thing ([Connection states](./?c=%2Fmedia-empty-states.md)).

## Gotchas

- While a toast with an action shows, **F6** moves focus to the action and **Mod+Z** (outside text fields) runs the newest Undo. When the toast goes, focus returns to where it was before it entered the toast.
- While a modal is open, toasts show inside it so they stay clickable.
- App chrome such as the [nook](./?c=%2Fnook.md) can move toasts beside it on narrow screens, so Undo appears under the thumb that just acted. To place them under a view's own header, install with `anchor: () => element`.

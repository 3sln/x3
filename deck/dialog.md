---
title: Dialog and confirm
summary: "ui.dialog() turns a native dialog into a promise and a bottom sheet on phones; ui.confirm() and ui.acknowledge() ask a question."
tags: [core]
slug: dialog
---

# Dialog and confirm

Write a native `<dialog>` and open it with `ui.dialog()`: it becomes a bottom sheet on small screens and gives you a promise of the result. `<form method="dialog">`, `autofocus` and `returnValue` work as usual. `ui.confirm()` asks a yes or no question, and `ui.acknowledge()` asks once for agreement to a notice.

<deck-demo id="x3-dialog" src="/demos/dialog.js"></deck-demo>

```html
<dialog id="rename" aria-labelledby="t"><form method="dialog">
  <h2 id="t">Rename</h2><input name="name" autofocus>
  <button value="save">Save</button>
  <button type="button" data-close="cancel">Cancel</button>
</form></dialog>
```

```js
import {install} from '@3sln/x3';

const ui = install(document);
const dlg = document.getElementById('rename');
const result = await ui.dialog(dlg).show();   // '' when dismissed with Escape, the scrim or a drag
if (result === 'save') rename(dlg.querySelector('input').value);
```

`<x3-dialog>` wraps a `<dialog>` and has the same `show()` and `close(value)`.

## Options

- `show({presentation})`: `auto` (a sheet below 40rem), `dialog` or `sheet`. The choice is set as `data-presentation` on the `<dialog>` for your CSS.
- `ui.dialog(el, {dirty: () => boolean})`: while `dirty()` is true, a press on the scrim does not close it; Escape and Cancel still do.
- `ui.dialog(el, {returnFocus: () => element})`: what takes focus after closing when the control that opened it has gone, for example because saving removed its row. Focus otherwise returns to that control.

## While it is open

- With `auto`, the dialog follows the window: rotating a tablet or resizing the window turns a sheet into a centred dialog and back. Content, focus, scrolling and typed text stay.
- When its content gets taller or shorter, the dialog glides to the new height; with reduced motion it changes at once. A dialog you lay out with `display: flex` or `grid` changes at once too.
- The on-screen keyboard makes a sheet shorter, and the field being typed in stays in view.

## Asking a question

```js
if (await ui.confirm({title: 'Send the invoice to Ana?', confirm: 'Send'})) send();
```

`title`, `body`, `confirm` and `cancel` are strings or `tr => string`. `danger: true` styles the confirm button as destructive and focuses Cancel. `focus: 'cancel'` or `focus: 'confirm'` chooses which button takes focus first. Use a confirmation only for what cannot be undone; for the rest, act at once and offer **Undo** in a [toast](./?c=%2Ftoast.md).

`ui.acknowledge(id, {title, text, version})` asks once; every later call resolves `true` with no UI, until `version` changes. Pass `record(detail)` to store the acceptance on your server: if it throws, the modal stays open and asks the user to try again.

```js
if (!(await ui.acknowledge('sync.terms', {title: 'Sync', text: 'Your notes are stored on our servers.'}))) return;
```

## Content your app renders

`views.dialog({title, render})` from [`@3sln/x3/views`](./?c=%2Fviews.md) makes the `<dialog>`, names it, renders into it, tracks unsaved input and cleans up. It can go deeper, from one view to the next.

## Gotchas

- Enter in a text field submits with the form's **first** submit button. Put Save first, or make Cancel `type="button"` with `data-close="cancel"`.
- There is no ✕: Escape, the scrim and a sheet's grip close it. The grip is for fingers only and never takes the focus, so give every dialog a button that closes it. A form keeps its Cancel; a dialog that saves as it changes keeps one quiet **Done**.
- Put `autofocus` on what people do first. Without it, a sheet takes the focus itself, and Tab goes to its first control.
- On a sheet, lay the actions out full width: `dialog[data-presentation=sheet] .actions > * {flex: 1}`.

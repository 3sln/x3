---
title: Dialog and confirm
summary: "Native light-DOM <dialog> enhanced by ui.dialog() or <x3ui-dialog>: bottom sheet on small screens, drag to dismiss, promise result; plus ui.confirm()."
tags: [core, dialog, overlay]
slug: dialog
---

# Dialog and confirm

Dialogs are the native `<dialog>`, styled by the base sheet. Because it stays in the light DOM, `<form method="dialog">`, `autofocus`, `returnValue` and Escape are the platform's own. x3 only enhances it.

<deck-demo id="x3ui-dialog" src="/demos/dialog.js"></deck-demo>

```js
const result = await ui.dialog(dialogEl).show({presentation: 'auto'});   // returnValue
ui.dialog(dialogEl).close('saved');
```

```html
<x3ui-dialog presentation="auto">
  <dialog aria-labelledby="t"><form method="dialog">
    <h2 id="t">Rename</h2><input autofocus>
    <button value="cancel">Cancel</button><button value="save">Save</button>
  </form></dialog>
</x3ui-dialog>
```

`<x3ui-dialog>` wraps a `<dialog>` (it creates one around its children if you wrote none): `.dialog` is the native element, `show()` returns the promise, `close(value)`, `open`. `ui.dialog(el)` returns the same handle every time.

## What the enhancement does

- **Presentation** (`data-presentation` on the dialog, because a native element cannot carry custom states): `dialog`, `sheet`, or `auto`, which is a bottom sheet below 40rem and a centred dialog above, decided when it opens.
- **Sheet.** Full width at the bottom, above the keyboard, with a grip that drags it down to dismiss (a flick or past 30%; otherwise it springs back). Motion goes through [`ui.motion`](./?c=%2Fmotion.md) so reduced motion fades; the drag goes through [`ui.gesture`](./?c=%2Fgesture.md).
- **Light dismiss** is native `closedby="any"` where the engine has it. Elsewhere a small fallback closes on a click on the scrim only when the press started there too, so a text-selection drag that ends outside does not close it.
- **`data-close`** on a button closes the dialog with that value, outside a form.
- **Layers.** It is a modal entry in `ui.layers` while open. `returnValue` is reset on each open and is the promise's value, so a form's submitter value, Escape (`''`) and a scrim click are all distinguishable.
- **Forced colours.** The dialog and the grip keep a `CanvasText` boundary.

## ui.confirm

```js
if (await ui.confirm({title: 'Delete this note?', body: 'It cannot be undone.', confirm: 'Delete', danger: true})) …
```

Resolves `true` on confirm, `false` on cancel, Escape or scrim. `title`, `body`, `confirm` and `cancel` are strings or `tr => message`; the button defaults are the translated "OK" and "Cancel". With `danger`, the confirm button is destructive and **Cancel** takes the initial focus. The dialog is labelled and described for assistive tech and is mounted inside the topmost open modal, so confirming from within a dialog works (anything outside a modal is inert). The element is removed afterwards.

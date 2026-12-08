---
title: Dialog and confirm
summary: "ui.dialog() and <x3ui-dialog> enhance a native <dialog> with a mobile bottom sheet and a promise result; ui.confirm() asks a yes/no question."
tags: [core, dialog, overlay]
slug: dialog
---

# Dialog and confirm

Write a native `<dialog>` and enhance it with `ui.dialog()` or `<x3ui-dialog>`, which add a bottom sheet on small screens, drag to dismiss and a promise for the result. `<form method="dialog">`, `autofocus` and `returnValue` keep their native behaviour. For a yes/no question use `ui.confirm()`.

<deck-demo id="x3ui-dialog" src="/demos/dialog.js"></deck-demo>

```js
const result = await ui.dialog(dialogEl).show({presentation: 'auto'});   // the returnValue
ui.dialog(dialogEl).close('saved');
```

```html
<x3ui-dialog presentation="auto">
  <dialog aria-labelledby="t"><form method="dialog">
    <h2 id="t">Rename</h2><input autofocus>
    <button type="button" data-close="cancel">Cancel</button><button value="save">Save</button>
  </form></dialog>
</x3ui-dialog>
```

## API

`ui.dialog(el)` returns the same handle every time. `<x3ui-dialog>` wraps a `<dialog>` (creating one around its children if needed) and has the same members:

| Member | Meaning |
|---|---|
| `show({presentation})` | Opens it as a modal; returns a promise of the `returnValue` |
| `close(value)` | Closes it with that value |
| `open` | Whether it is open |
| `.dialog` | The native `<dialog>` (on `<x3ui-dialog>`) |

`returnValue` is reset on each open, so the result tells a submit button's value, Escape (`''`) and a scrim click apart. A button with `data-close="value"` closes the dialog with that value, unless it submits a `method="dialog"` form (which closes it with its own value).

Pressing Enter in a text field submits the form with its **first** submit button. Make Cancel `type="button"` with `data-close="cancel"`, as above, so Enter saves.

## Behaviour

- Presentation is `dialog`, `sheet` or `auto` (default: a bottom sheet below 40rem, a centred dialog above, decided when it opens). The result is set as `data-presentation` on the `<dialog>` for your CSS.
- A sheet is full width at the bottom, above the on-screen keyboard, with a grip button named "Close" (a 44px box whose top edge holds the small bar; the content starts right under the bar and covers the rest of the box, so controls near the top stay reachable): tap it (or press Enter on it) to close, or drag its top 44px (edge and grip) or its heading (the `aria-labelledby` element, else the first heading) down to dismiss; controls in the content never start a drag (a flick or past 30%); otherwise it springs back. With reduced motion it fades (see [Motion](./?c=%2Fmotion.md)); the drag never fights a scroller (see [Gesture](./?c=%2Fgesture.md)).
- Clicking the scrim closes it, unless the dialog has unsaved input (see `dirty`), but only when the press also started on the scrim, so a text selection that ends outside does not close it.
- Escape closes it with `''` and stops there: app shortcuts under the dialog never see it. A control inside that handles Escape itself (calls `preventDefault()`) keeps it.
- While open it is a modal layer in `ui.layers`, and the page behind it does not scroll.
- On a sheet, lay the action row out full width for the thumb, Cancel first: `dialog[data-presentation=sheet] .actions > * {flex: 1}`.

**Closing.** Escape, the grip button on a sheet and a click on the scrim close it; a form keeps its Cancel and a dialog that saves as it changes keeps one quiet **Done**. There is no ✕. See [Closing](./?c=%2Fmobile-desktop.md). Pass `ui.dialog(el, {dirty: () => boolean})` for a form with unsaved input: while `dirty()` is true a press on the scrim does nothing (Escape, Back, the grip and Cancel still close it).

## ui.confirm

```js
if (await ui.confirm({title: 'Delete this note?', body: 'It cannot be undone.', confirm: 'Delete', danger: true})) …
```

Resolves `true` on confirm and `false` on cancel, Escape or a scrim click. It is a centred alert on every screen size (never a sheet, so it has no grip); on a phone the two buttons fill the row.

| Option | Meaning |
|---|---|
| `title`, `body` | Strings or `tr => message` |
| `confirm`, `cancel` | Button labels; strings or `tr => message`. Default the translated "OK" and "Cancel" |
| `danger` | Styles the confirm button as destructive and puts initial focus on **Cancel** |

It works when called from inside another open dialog. On a sheet its two buttons fill the row. Focus returns to the button that asked; if your answer hides or removes that button (a deleted row), focus moves to the first visible control of the nearest ancestor that has one (through shadow roots), never to `<body>`.

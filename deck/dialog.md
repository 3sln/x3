---
title: Dialog and confirm
summary: "ui.dialog() and <x3ui-dialog> enhance a native <dialog> with a mobile bottom sheet and a promise result; ui.confirm() asks a yes/no question; ui.acknowledge() asks once for agreement to a notice."
tags: [core]
slug: dialog
---

# Dialog and confirm

Write a native `<dialog>` and enhance it with `ui.dialog()` or `<x3ui-dialog>`, which add a bottom sheet on small screens, drag to dismiss and a promise for the result. `<form method="dialog">`, `autofocus` and `returnValue` keep their native behaviour. For a yes/no question use `ui.confirm()`; for something a person must accept once, `ui.acknowledge()`.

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

## ui.acknowledge

For anything a person must see or accept once (a privacy notice, terms, a first-use explanation). The first call asks in a small modal; once accepted, every later call resolves `true` at once with no UI.

```js
if (!(await ui.acknowledge('sync.terms', {title: 'Sync', text: 'Your notes are stored on our servers.', version: 2}))) return;
```

| Option | Meaning |
|---|---|
| `text` | The notice; a string or `tr => message`. Line breaks show |
| `title` | Optional heading; a string or `tr => message` |
| `accept`, `decline` | Button labels. Default the translated "Agree" and "Cancel" |
| `version` | What was accepted (default `1`). A different version asks again |
| `scope` | The preferences store the answer lives in. Default the default scope |
| `record(detail)` | Awaited before an acceptance is stored. If it throws, the modal stays open and says "Couldn't save your answer. Try again." |
| `onDecide(detail)` | Called with every decision |

- **Accept** resolves `true`. **Decline**, Escape or the scrim resolve `false`, and the next call asks again.
- It is a sheet on a phone and a centred dialog elsewhere. Concurrent calls with one id share one modal.
- The answer is the preference `ack.<id>` in [`ui.prefs`](./?c=%2Fpreferences.md), `{version, hash}`. It is unlisted: never in the preferences screen or its search. To ask again, remove it from its store (`ui.prefs.stores.local.set('ack.<id>', undefined)` for the built-in one).

Every decision fires `x3ui-acknowledge` on the document (it bubbles and is composed), and `onDecide` and `record` get the same `detail`:

| Field | Meaning |
|---|---|
| `id`, `version` | As passed |
| `accepted` | `true` for accept; `false` for decline, Escape or the scrim |
| `text`, `title`, `accept` | The exact strings shown, translated (`title` is null without one) |
| `locale` | The locale they were shown in |
| `hash` | SHA-256 of `text`, as hex; null where the page has no `crypto.subtle` (an insecure origin) |
| `time` | ISO timestamp |

```js
ui.acknowledge('privacy', {text: tr => tr('We keep your email to reply.'), record: d => fetch('/consent', {method: 'POST', body: JSON.stringify(d)}).then(r => { if (!r.ok) throw r; })});
```

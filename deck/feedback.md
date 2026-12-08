---
title: Feedback and screenshots
summary: "A feedback form for any app: a kind, a message, files and screenshots of the app itself, handed to a submit function you write."
tags: [composition, feedback, capture, drivers]
slug: feedback
---

# Feedback and screenshots

`@3sln/ui/feedback` is a form people use to report a bug or suggest a change. They choose a kind, write a message, and attach files or screenshots of your app as it looks to them. The form gives your `submit` function one report object; your app decides where it goes. `@3sln/ui/capture` is the screenshot part on its own.

The demo below sends nothing anywhere: `submit` prints the report it received.

<deck-demo id="x3ui-feedback" src="/demos/feedback.js"></deck-demo>

```js
import * as feedback from '@3sln/ui/feedback';

const fb = feedback.install(ui, {
  commands, toast,
  submit: async (report, {signal}) => {
    const res = await fetch('/feedback', {method: 'POST', body: toFormData(report), signal});
    if (!res.ok) throw new Error('The server said no');   // the draft stays and the message is shown
  },
});
fb.open();
```

## Install

`feedback.install(ui, options)` returns the driver and, when you pass `commands`, registers the `feedback.open` command (default key `Alt+Shift+F`), so it shows in the [palette](./?c=%2Fpalette.md) and the [nook](./?c=%2Fnook.md).

| Option | Meaning | Default |
|---|---|---|
| `submit(report, {signal})` | Required. Resolve when delivered; throw to keep the draft and show the error. `signal` aborts on uninstall | |
| `attach(files, {signal})` | Prepare or upload picked files; return the files to keep (or nothing to keep the originals) | keep the files |
| `capture` | `false` for no capture, or a session `{capture({signal, name}) → File, start?({signal}), stop?()}`; with `start`, the browser's chooser opens from the press on **Capture app view** | a [tab capture session](#capture) where the browser offers one |
| `accept` | The file picker's `accept` for **Attach files** | any file |
| `maxFiles`, `maxFileBytes` | Attachment limits | 5, 10 MiB |
| `types` | `[{value, label}]`; `label` is a string or `tr => message` | Bug report, UI / usability, Feature request, Other |
| `context` | An object, or a function returning one, for `report.context` | page address, title, language, window size, time |
| `attachments` | `false` removes the file and screenshot controls | on |
| `successMessage` | The in-form thanks text | "Your feedback has been sent." |
| `commands` | The [commands](./?c=%2Fcommands.md) driver | no command |
| `toast` | The [toast](./?c=%2Ftoast.md) driver: success is a toast and the form closes | success shows in the form |
| `shortcuts` | Keys for `feedback.open`; `false` for none | `['Alt+Shift+F']` |
| `share` | `false` to ignore files shared to the app (see [below](#screenshots-shared-from-android)) | watch for them |

Driver members: `open()` (a promise; the form loads on first use), `close()`, `addToDraft(files, {kind})`, `drainShared()`, `isOpen`, `capturing`, `persistent`, `dialog` (the `<dialog>` once opened) and `dispose()`. Disposing aborts a pending submit or capture, releases the screenshots and removes the form.

## The report

```js
{
  type: 'bug',                      // the chosen kind's value
  message: 'The save button does nothing',
  attachments: [{kind: 'screenshot' | 'file', file}],   // File objects (or what attach() returned)
  context: {url, title, lang, viewport: {width, height, pixelRatio}, time},
}
```

`kind` is `screenshot` for images from a capture or **Add screenshot**, and `file` for **Attach files**.

## What people see

- The form is a dialog on wide screens and a bottom sheet on narrow ones. Focus starts in the message. The form is one scroller: the title scrolls with it, **Cancel** and **Send** stay pinned at the bottom, and the message's label stays above its box. It is never taller than the space above the on-screen keyboard (in portrait and landscape, up to the full visible height; at short heights its spacing tightens and the message box shrinks so Send stays in view), and at large text sizes it scrolls only vertically. Footer buttons stack before a label would break inside a word.
- Kinds are radio buttons. The message's label is the question "What happened, and what did you expect?". The message is required: an empty one shows an error under the field and focuses it.
- **Capture app view** (where the browser can capture the screen), **Add screenshot** ("Take a screenshot first, then add it here.") and **Attach files** sit side by side, with the screenshot hint underneath, when the form is wide enough, and one under the other otherwise. **Add screenshot** opens the image picker and takes images only; a file of another kind is refused with the reason. **Attach files** opens the file picker. The pickers keep focus on their button and say what was added. Each attachment shows a preview (images) or an icon, its name and size, and a Remove button. Going over the count or size limit adds what fits and names what did not ("Not added: report.log, over the limit of 5 files."); when one pick breaks both limits, both are named in one message ("Too large: a.mov. Over the 5-file limit: c.png, d.png.").
- Screenshots from a capture are named **Screenshot 1**, **Screenshot 2**, ... in the list and in the Remove buttons; a name is not reused within a draft.
- **Send** shows "Sending…" (announced politely), keeps focus where it was and ignores further presses; the shortcut is shown on the button on desktop. On failure the error appears above the buttons (with your error's message), focus moves to it, and the message and attachments stay. Ctrl or Cmd+Enter in the message also sends.
- There is no ✕ in the header: Escape, **Cancel**, the grip on a phone and (while the message and attachments are empty) a click outside close the form; a press on the scrim never closes a form that holds a draft. Closing keeps the draft for the next opening and says "Draft saved." (a toast with the `toast` driver, dismissed when the form opens again; else a polite announcement for screen readers only: pass `toast` so everyone sees it). Closing the form, by any route and also after a capture session, returns focus to what opened it. Success clears it. **Discard draft** (a secondary button at the end of the form, shown while there is anything in the draft) asks first, then clears the form and returns focus to the message.
- If the form is closed while a send is in flight, the result still arrives: a toast with the `toast` driver, else the form reopens on the thank-you (or on the error, with the draft).
- Success shows a thank-you with **Done**, or a toast when you pass `toast`. The dialog's name becomes the thank-you heading and focus moves to it.
- Removing an attachment from the list is announced ("Screenshot 2 removed.").

## The draft

A draft, screenshots and files included, stays on this device until it is sent or discarded. It survives closing the form, reloading the page and closing the window, and every tab of the app shows the same draft: another tab's change appears when the form opens or the window regains focus.

- The draft is stored in IndexedDB under the app id (`x3ui:v1:app:<app>:feedback`, the app id from `install(document, {app})`): one draft per app. Typing is saved after a short pause; adding or removing an attachment is saved at once.
- Sending successfully, or **Discard draft**, deletes it. A failed send keeps it. Only what the report carried is deleted, by the id of each attachment, from the draft as it is stored when the send finishes: a file added in this or another tab while the send was in flight stays in the draft (and so does text another tab typed after the submit), and the thank-you (or toast) says "1 screenshot kept for your next report."
- Where IndexedDB is not available (some private modes), the draft is kept in memory for the page and the form works the same. `fb.persistent` says which.
- `fb.addToDraft(files, {kind: 'screenshot' | 'file'})` appends files to the draft and opens the form. It resolves to `{added, rejected}`: files over the count or size limit are left out, the first ones that fit are kept, and the form names those not added. The form opens with focus on the title and the new attachment in view. Use it to hand the form screenshots your app received some other way.

## Screenshots shared from Android

On Android, an installed web app can appear in the system share sheet. Someone takes a screenshot, taps Share in the preview, picks your app, and the screenshot is added to their current feedback draft; the form opens with their message and earlier attachments intact. Where the browser does not offer share targets (for example iOS), nothing changes: the app is not listed and the form works as before.

Add the share target to the web app manifest. `shareTarget()` from `@3sln/ui/feedback/share` returns the member:

```json
"share_target": {
  "action": "/share",
  "method": "POST",
  "enctype": "multipart/form-data",
  "params": {"files": [{"name": "media", "accept": ["image/*"]}]}
}
```

The share arrives as a POST to your service worker, not to the page. Two lines in the worker's `fetch` handler take it:

```js
import {handleShare} from '@3sln/ui/feedback/share';

self.addEventListener('fetch', event => {
  if (handleShare(event, {action: '/share', app: 'notes', redirect: '/'})) return;
  // ...the rest of your caching
});
```

`handleShare` returns `true` when it took the request. It reads the form's files, stores them in an IndexedDB inbox for `app` (the id you pass to `install(document, {app})`; database `x3ui:v1:app:<app>:feedback-inbox`) and answers with a 303 redirect to `redirect` (default: the worker's scope) with `?x3ui-feedback=shared` added. The module has no DOM and imports nothing from ui, so it runs in the worker as is.

On the page, the feedback driver does the rest. When the page opens with the marker, or an already open window receives it through `launchQueue` (a manifest with `"launch_handler": {"client_mode": "focus-existing"}`), the driver:

- takes the files out of the inbox (each file is taken once, even with several tabs open);
- adds them to the persisted [draft](#the-draft) as screenshots, within the same count and size limits as any attachment, naming the files that do not fit ("Not added: shot.png, over the limit of 5 files.");
- opens the form;
- removes `x3ui-feedback` from the address with `history.replaceState`, keeping the rest of it.

`fb.drainShared()` does the same on request and resolves to `{added, rejected}`. Pass `share: false` to `install` if your app uses `launchQueue` itself.

The demo's **Simulate a share** button writes a picture to the inbox and calls `drainShared()`. It is a simulation of what the service worker and the page do; no phone is involved.

- Where IndexedDB is not available in the worker or the page (some private modes), the shared file cannot be stored: the app opens without the marker and without the screenshot.
- Only files are used; the shared title, text and URL are ignored.
- Browsers decide when an installed app is offered as a share target, and a manifest change may need the app to be reinstalled.

## Capture

**Capture app view** shows when the browser offers screen capture (`navigator.mediaDevices.getDisplayMedia` is a function). The first press opens the browser's own chooser; pick this tab. The browser decides what can be shared, so the shot is of the surface the person picked.

- The press opens the browser's chooser at once, with the form still showing. When the person agrees the form closes and a small toolbar floats over the app (in the inline-end corner, centred on narrow screens, above `--x3-app-inset-bottom`): "Use the app, then press Capture. Done returns to your report.", then **Capture**, a count, **Done**. The app stays usable, so people can scroll to the problem and capture again. Pressing Alt+Shift+F (or whatever opens the form) during a session moves focus to the toolbar. Starting is announced ("Capturing: use the app, then press Capture."), and the toolbar is described by that instruction. **Done** is a button like the others; when the row wraps, Capture and Done stay together and the count is what wraps, and the buttons on each line share its width.
- The toolbar and the previews always fit the visible screen, at 320 px wide, with large text and in landscape: the buttons wrap onto more lines, and the previews scroll inside their panel while the toolbar stays in view. In landscape the previews are a compact row per snapshot (a small picture, its name and a Remove button) so every Remove button is whole (at least 40 px, never taller than its row, even with large text on a touch screen).
- The count opens the previews: a large preview and a tile per snapshot, each with a Remove button on its corner (named "Remove Screenshot 2"). Focus moves into the previews on open and stays on a neighbouring tile after a removal; The count (it toggles them, `aria-expanded`) or Escape closes them and returns focus to the count. Escape with no previews ends the session; so does Android Back, which steps the same way (previews, then the session) and never leaves the page.
- When the draft reaches the attachment limit the toolbar says so, once, with how to free a slot ("Attachment limit reached (5). Remove a screenshot in the previews, or press Done."), and focus moves from Capture to the count (or Done). When a removal frees a slot, Capture works again. A full draft does not start a session: the message appears by the button.
- Focus never falls to the page: when the control it was on stops being usable it moves to the nearest one that is.
- The toolbar is always the topmost thing on the page: when your app opens a popover, menu, sheet or dialog during a session it is shown again above it, and while a modal dialog is open it lives inside that dialog (a modal makes everything outside it unusable) and returns to the page when the dialog closes. Escape on the toolbar never closes your dialog. The toolbar renders into the shared [top overlay](./?c=%2Fplace-layers.md).
- Each shot hides ui's own surfaces (the toolbar, the form, toasts, popovers, the nook's button) while it is taken; your app stays in the picture.
- Routine messages go to a live region, not the screen, one per change ("Screenshot 2 added."; pressing Capture says nothing until the shot is in). A failure in the middle of a session shows beside the toolbar.
- **Done** returns to the form, with the snapshots attached, and stops the sharing; it is announced ("Back to your report, 2 screenshots attached."). Ending the sharing from the browser has the same effect on the next press: the chooser opens again.
- If the browser refuses (the person cancelled, or the page is not allowed), the form stays with a message beside the button and the draft untouched; the button stays so they can try again. If the browser reports it cannot capture (`NotSupportedError` or `TypeError`), the button goes away until the page reloads. **Add screenshot** is always there, so a screenshot taken with the device works everywhere.

The toolbar is a labelled `role="toolbar"`: Left and Right (reversed in right-to-left) move along it.

### @3sln/ui/capture

```js
import {createTabCaptureSession, supported} from '@3sln/ui/capture';

supported(window);                          // true when getDisplayMedia exists
const session = createTabCaptureSession({window});
await session.start({signal});                                    // the chooser alone, from a press
const file = await session.capture({signal, name: 'bug.png'});   // a PNG File
session.stop();
```

One chooser prompt serves every `capture()` (`start()` shows it ahead of the first, inside the press that asks); the stream is reused and stopped by `stop()`, by aborting the `signal` you passed, or when the person stops sharing. A `capture()` while another is running throws. It needs a user gesture to start. `supported` only checks that the browser offers the API.

To use your own renderer instead, pass `capture: {capture: async ({signal, name}) => file}` to the form.

## Accessibility and text

- The dialog is labelled by its title (by the thank-you heading once sent); the message, attachments and errors are named and described (`aria-invalid`, `aria-describedby`, `role="alert"`). Progress ("Sending…", "Added: a.png.", "Screenshot 2 added.", "Draft saved.") is announced politely from a status outside the busy form.
- Focus never lands on the page behind: pickers, the toolbar and the previews keep it on a control that still works.
- Strings are in the `x3ui.feedback` i18n scope, with Spanish shipped; see [i18n](./?c=%2Fi18n.md).
- Controls use the theme, density, coarse-pointer sizes and forced-colours styles of the rest of ui (Send and Capture stay distinguishable as the primary action), and the toolbar sits above the keyboard.

## See also

[Dialog and confirm](./?c=%2Fdialog.md), [Toasts](./?c=%2Ftoast.md), [Commands](./?c=%2Fcommands.md).

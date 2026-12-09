---
title: Feedback and screenshots
summary: "A chat-style feedback composer for any app: a message, files and screenshots of the app itself, handed to a submit function you write."
tags: [composition]
slug: feedback
---

# Feedback and screenshots

`@3sln/x3/feedback` is a composer people use to report a bug or suggest a change. They write a message in one box, as in a chat app, and attach files or screenshots of your app as it looks to them. The composer gives your `submit` function one report object; your app decides where it goes. `@3sln/x3/capture` is the screenshot part on its own, documented under Capture below.

The demo below sends nothing anywhere: `submit` prints the report it received.

<deck-demo id="x3-feedback" src="/demos/feedback.js"></deck-demo>

```js
import * as feedback from '@3sln/x3/feedback';

const fb = feedback.install(ui, {
  toast,
  submit: async (report, {signal}) => {
    const res = await fetch('/feedback', {method: 'POST', body: toFormData(report), signal});
    if (!res.ok) throw new Error('The server said no');   // the draft stays and the message is shown
  },
});
fb.open({anchor: button});   // placed at the button that opened it
```

## Install

`feedback.install(ui, options)` returns the driver and registers the `feedback.open` command (default key `Alt+Shift+F`), so it shows in the [command palette](./?c=%2Fcommand-palette.md) and the [nook](./?c=%2Fnook.md). The command opens the composer at its invoker: the nook's handle when it runs from the nook, or the control bound to it.

| Option | Meaning | Default |
|---|---|---|
| `submit(report, {signal})` | Required. Resolve when delivered; throw to keep the draft and show the error. `signal` aborts on uninstall | |
| `attach(files, {signal})` | Prepare or upload picked files; return the files to keep (or nothing to keep the originals) | keep the files |
| `capture` | `false` for no capture, or a session `{capture({signal, name}) → File, start?({signal}), stop?()}`; with `start`, the browser's chooser opens from the press on **Capture app view** | a tab capture session (see Capture) where the browser offers one |
| `accept` | The file picker's `accept` for **File** | any file |
| `maxFiles`, `maxFileBytes` | Attachment limits | 5, 10 MiB |
| `types` | The kinds, `[{value, label, placeholder?, default?}]`: `label` and `placeholder` are strings or `tr => message`; `default: true` chooses that kind at first | no kinds |
| `context` | An object, or a function returning one, for `report.context` | page address, title, language, window size, time |
| `attachments` | `false` removes **File** and **Photo** | on |
| `successMessage` | The thanks text in the composer | "Your feedback has been sent." |
| `toast` | The [toast](./?c=%2Ftoast.md) driver: success is a toast and the composer closes | success shows in the composer |
| `shortcuts` | Keys for `feedback.open`; `false` for none | `['Alt+Shift+F']` |
| `share` | `false` to ignore files shared to the app (see Screenshots shared from Android) | watch for them |
| `notice` | A notice people agree to once, before their first send: `{text, version?, title?, accept?, decline?, record?, onDecide?}` (see A notice) | none |

Driver members: `open({anchor})` (a promise; the composer loads on first use; `anchor` is the element it opens at on desktop), `close()`, `addToDraft(files, {kind})`, `drainShared()`, `isOpen`, `capturing`, `persistent`, `surface` (the composer's `<x3-popover>` once opened) and `dispose()`. Disposing aborts a pending submit or capture, releases the screenshots and removes the composer.

## The report

```js
{
  type: 'bug',                      // the chosen kind's value, or null
  message: 'The save button does nothing',
  attachments: [{kind: 'screenshot' | 'file', file}],   // File objects (or what attach() returned)
  context: {url, title, lang, viewport: {width, height, pixelRatio}, time},
}
```

Once a `notice` has been accepted, `context` also has `notice: {id: 'feedback.notice', version, hash}`.

`kind` is `screenshot` for images from a capture or **Photo**, and `file` for **File**. `type` is null when the app defines no kinds or none is chosen: a kind is optional.

## What people see

- **One box.** A borderless box that grows with each line up to about 40% of the visible height above the keyboard, then scrolls. Its placeholder is the chosen kind's `placeholder`, else "Write your feedback…". **Enter** starts a new line; **Ctrl+Enter** (**⌘+Enter** on a Mac) sends.
- **(+)** at the start of the box ("Add attachment") offers **Capture app view** (where the browser offers screen capture) and, on a phone (a compact viewport), **Photo** (the image picker; the app's `accept` adds **File** there too), elsewhere **File**, each with an icon, as a menu (a sheet on a phone). With only one of them, (+) runs it at once.
- **Send** at the end of the box: an arrow ("Send feedback"), mirrored in right-to-left languages. It is enabled once there is a message; while sending it shows progress and ignores presses. A failure shows above the box and keeps the message and attachments. An empty message shows "Please describe your feedback." under the box and focuses it.
- **Attachments** are a strip above the box: a thumbnail for an image, an icon and the name for a file, each with a × ("Remove shot.png"). The strip scrolls sideways when full. Going over the count or size limit adds what fits and names what did not, in the strip.
- **Kinds**, when you pass `types`: a row of chips above the strip. Pressing a chip chooses it; pressing it again clears it. None is chosen unless one has `default: true`.
- **On desktop** it is a popover about 24rem wide at the element that opened it (`open({anchor})`, or the command's invoker), placed toward the larger side of the screen and kept inside it, like a menu. Opened by a key with no visible invoker, it sits at the top centre of the window. "Feedback" names it but is visually hidden; a ⋯ at the end of the chip row has **Discard draft** while there is a draft.
- **On a phone** (and in touch mode) it is a bottom sheet with only the grip, the chips, the strip and the box, right above the keyboard and only as tall as its content. Opening it focuses the box, which brings up the keyboard. **Discard draft** is the last item of the (+) menu while there is a draft.
- **Closing.** Escape, Android Back, a click outside and, on a phone, the grip close it and keep the draft; on a phone a press outside closes it only while it is empty. Focus returns to the anchor. Closing with a draft says "Draft saved." (a toast with the `toast` driver; else a screen-reader announcement, so pass `toast`). **Discard draft** asks first, then clears the composer.
- Success shows a thank-you with **Done**, or a toast when you pass `toast`. If the composer is closed while a send is in flight, the result still arrives: a toast, else the composer reopens on the thank-you or the error.

## A notice

Pass `notice` when people must agree to something before their feedback is sent (where it goes, what it includes). The first Send asks with [`ui.acknowledge`](./?c=%2Fdialog.md) (id `feedback.notice`); after they agree it never asks again until you change `version`. If they decline, nothing is sent and the draft stays. Opening the composer and typing never wait for it.

```js
feedback.install(ui, {submit, notice: {text: 'Your message goes to our support team with this page\'s address.', version: 1}});
```

## The draft

A draft, screenshots and files included, stays on this device until it is sent or discarded. It survives closing the composer, reloading the page and closing the window, and every tab of the app shows the same draft: another tab's change appears when the composer opens or the window regains focus.

- The draft is stored in IndexedDB under the app id (`x3:v1:app:<app>:feedback`, the app id from `install(document, {app})`): one draft per app. Typing is saved after a short pause; adding or removing an attachment is saved at once.
- Sending successfully, or **Discard draft**, deletes it. A failed send keeps it. Only what the report carried is deleted, by the id of each attachment, from the draft as it is stored when the send finishes: a file added in this or another tab while the send was in flight stays in the draft (and so does text another tab typed after the submit), and the thank-you (or toast) says "1 screenshot kept for your next report."
- Where IndexedDB is not available (some private modes), the draft is kept in memory for the page and the composer works the same. `fb.persistent` says which.
- `fb.addToDraft(files, {kind: 'screenshot' | 'file'})` appends files to the draft and opens the composer with focus in the box and the new attachment in the strip. It resolves to `{added, rejected}`: files over the count or size limit are left out, the first ones that fit are kept, and the strip names those not added. Use it to hand the composer screenshots your app received some other way.

## Screenshots shared from Android

On Android, an installed web app can appear in the system share sheet. Someone takes a screenshot, taps Share in the preview, picks your app, and the screenshot is added to their current feedback draft; the composer opens with their message and earlier attachments intact. Where the browser does not offer share targets (for example iOS), nothing changes: the app is not listed and the composer works as before.

Add the share target to the web app manifest. `shareTarget()` from `@3sln/x3/feedback/share` returns the member:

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
import {handleShare} from '@3sln/x3/feedback/share';

self.addEventListener('fetch', event => {
  if (handleShare(event, {action: '/share', app: 'notes', redirect: '/'})) return;
  // ...the rest of your caching
});
```

`handleShare` returns `true` when it took the request. It reads the form's files, stores them in an IndexedDB inbox for `app` (the id you pass to `install(document, {app})`; database `x3:v1:app:<app>:feedback-inbox`) and answers with a 303 redirect to `redirect` (default: the worker's scope) with `?x3-feedback=shared` added. The module has no DOM and imports nothing from x3, so it runs in the worker as is.

On the page, the feedback driver does the rest. When the page opens with the marker, or an already open window receives it through `launchQueue` (a manifest with `"launch_handler": {"client_mode": "focus-existing"}`), the driver:

- takes the files out of the inbox (each file is taken once, even with several tabs open);
- adds them to the persisted draft (see The draft) as screenshots, within the same count and size limits as any attachment, naming the files that do not fit ("Not added: shot.png, over the limit of 5 files.");
- opens the composer;
- removes `x3-feedback` from the address with `history.replaceState`, keeping the rest of it.

`fb.drainShared()` does the same on request and resolves to `{added, rejected}`. Pass `share: false` to `install` if your app uses `launchQueue` itself.

The demo's **Simulate a share** button writes a picture to the inbox and calls `drainShared()`. It is a simulation of what the service worker and the page do; no phone is involved.

- Where IndexedDB is not available in the worker or the page (some private modes), the shared file cannot be stored: the app opens without the marker and without the screenshot.
- Only files are used; the shared title, text and URL are ignored.
- Browsers decide when an installed app is offered as a share target, and a manifest change may need the app to be reinstalled.

## Capture

**Capture app view** shows when the browser offers screen capture (`navigator.mediaDevices.getDisplayMedia` is a function). The first press opens the browser's own chooser; the person picks this tab. **Screenshot** is always there, so a screenshot taken with the device works everywhere.

- When the person agrees, the composer steps aside and a small toolbar floats over the app: "Use the app, then press Capture. Done returns to your report.", then **Capture**, a count, **Done**. The app stays usable, so people can scroll to the problem and capture again. The toolbar is a labelled `role="toolbar"` and fits the visible screen at 320 px wide, with large text and in landscape.
- The count opens previews: a large preview and a tile per snapshot, each with a Remove button ("Remove Screenshot 2"). The count or Escape closes them; Escape with no previews ends the session, and so does Android Back, which never leaves the page.
- When the draft reaches the attachment limit the toolbar says so and how to free a slot; a full draft does not start a session.
- The toolbar is always the topmost thing on the page: it renders into the shared [top overlay](./?c=%2Fplace-layers.md), is shown again above any popover, menu, sheet or dialog your app opens, and lives inside an open modal dialog. Escape on it never closes your dialog.
- Each shot hides x3's own surfaces (the toolbar, the composer, toasts, popovers, the nook's button) while it is taken; your app stays in the picture.
- **Done** brings the composer back, where it was, with the snapshots in the strip, and stops the sharing. If the browser refuses (cancelled, or not allowed), the composer stays with a message in the strip and the draft untouched. If it reports it cannot capture (`NotSupportedError` or `TypeError`), **Capture app view** goes away until the page reloads.

### @3sln/x3/capture

```js
import {createTabCaptureSession, supported} from '@3sln/x3/capture';

supported(window);                          // true when getDisplayMedia exists
const session = createTabCaptureSession({window});
await session.start({signal});                                    // the chooser alone, from a press
const file = await session.capture({signal, name: 'bug.png'});   // a PNG File
session.stop();
```

One chooser prompt serves every `capture()` (`start()` shows it ahead of the first, inside the press that asks); the stream is reused and stopped by `stop()`, by aborting the `signal` you passed, or when the person stops sharing. A `capture()` while another is running throws. It needs a user gesture to start. `supported` only checks that the browser offers the API.

To use your own renderer instead, pass `capture: {capture: async ({signal, name}) => file}` to `install`.

## Accessibility and text

- The composer is a `role="dialog"` named "Feedback" (by the thank-you heading once sent), and so is the box; (+), Send, the chips and each × have names; errors are alerts and an empty message marks the box `aria-invalid`. Progress ("Sending…", "Added: a.png.", "Screenshot 2 added.", "Draft saved.") is announced politely from a status outside the busy form.
- Focus moves into the box when it opens and back to the anchor when it closes; script focus shows a ring only after a key.
- Focus never lands on the page behind: pickers, the toolbar and the previews keep it on a control that still works.
- Strings are in the `x3.feedback` i18n scope, translated in every [shipped language](./?c=%2Fi18n.md).
- Controls use the theme, density, coarse-pointer sizes and forced-colours styles of the rest of x3 (Send and Capture stay distinguishable as the primary action), and the toolbar sits above the keyboard.

## See also

[Popover](./?c=%2Fpopover.md), [Dialog and confirm](./?c=%2Fdialog.md), [Toasts](./?c=%2Ftoast.md), [Commands](./?c=%2Fcommands.md).

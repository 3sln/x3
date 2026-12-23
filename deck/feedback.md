---
title: Feedback and screenshots
summary: "A chat-style feedback composer for any app: a message, files and screenshots of the app itself, handed to a submit function you write."
tags: [composition]
slug: feedback
---

# Feedback and screenshots

`@3sln/x3/feedback` is a composer for reporting a bug or suggesting a change. People write a message in one box, as in a chat app, and attach files or screenshots of your app; your `submit` function gets one report and decides where it goes.

<deck-demo id="x3-feedback" src="/demos/feedback.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as feedback from '@3sln/x3/feedback';

const ui = install(document, {app: 'notes'});
const fb = feedback.install(ui, {
  submit: async (report, {signal}) => {
    const body = new FormData();
    body.append('report', JSON.stringify({...report, attachments: undefined}));
    for (const a of report.attachments) body.append(a.kind, a.file);
    const res = await fetch('/feedback', {method: 'POST', body, signal});
    if (!res.ok) throw new Error('The server said no');   // the draft stays and the error shows
  },
});
helpButton.addEventListener('click', () => fb.open({anchor: helpButton}));
```

Installing the composition registers the `feedback.open` command (`Alt+Shift+F`), so it is in the [command palette](./?c=%2Fcommand-palette.md) and the [nook](./?c=%2Fnook.md). Pass `shortcuts: false` for the command without keys, or `command: false` for no command at all (open it with `fb.open()`). Nothing else in x3 installs it. On desktop the composer is a popover at its anchor; on a phone it is a bottom sheet above the keyboard.

The report is `{type, message, attachments: [{kind: 'screenshot' | 'file', file}], context}`, where `context` holds the page address, title, language, window size and time.

## Options people set

- `submit(report, {signal})`: required. Resolve when delivered; throw to keep the draft and show the error.
- `types`: kinds as chips, `[{value, label, placeholder?, default?}]`, for example Bug and Idea.
- `toast`: the [toast](./?c=%2Ftoast.md) driver. Pass it: success and "Draft saved" then show as toasts.
- `notice`: `{text, version}`, a notice people agree to once, before their first send (below).
- `account`: a Cell of the signed-in account's id. Each account has its own draft: after a switch the composer shows that account's draft, never the last one's. Anything entered in the moment before that draft has loaded is kept, after the draft's own text and attachments.
- `context`: an object, or a function returning one, for `report.context`.
- `attach(files, {signal})`: prepare or upload picked files; return the files to keep.
- `maxFiles`, `maxFileBytes`, `accept`: attachment limits and the file picker's filter.
- `capture: false` or `attachments: false`: no screenshots, or no attachments at all.
- `command: false`, `shortcuts`: no `feedback.open` command, or its keys (`false` for none).

The draft, attachments included, is kept on this device (IndexedDB, per app, or per account with `account`) until it is sent or discarded, so closing the composer or reloading loses nothing. `fb.addToDraft(files, {kind})` adds files your app got some other way and opens the composer.

## Recipe: a notice before the first send

```js
feedback.install(ui, {submit, toast, notice: {text: 'Your message goes to our support team with this page’s address.', version: 1}});
```

The first Send asks through [`ui.acknowledge`](./?c=%2Fdialog.md); after people agree it never asks again until you change `version`. If they decline, nothing is sent and the draft stays. The report's `context.notice` records the version they agreed to.

## Recipe: screenshots shared from Android

An installed web app can be a share target, so people can take a screenshot, tap Share and pick your app; the screenshot lands in their feedback draft. Add the member that `shareTarget()` from `@3sln/x3/feedback/share` returns to your manifest:

```json
"share_target": {"action": "/share", "method": "POST", "enctype": "multipart/form-data",
  "params": {"files": [{"name": "media", "accept": ["image/*"]}]}}
```

Then take the share in your service worker:

```js
import {handleShare} from '@3sln/x3/feedback/share';

self.addEventListener('fetch', event => {
  if (handleShare(event, {action: '/share', app: 'notes', redirect: '/'})) return;
  // the rest of your fetch handling
});
```

`app` is the id you pass to `install(document, {app})`. The page's feedback driver picks the files up and opens the composer. Pass `share: false` if your app uses `launchQueue` itself.

## Screenshots of the app

**Capture app view** appears where the browser offers screen capture. People pick this tab in the browser's chooser; a small toolbar then floats over the app so they can scroll to the problem and capture as often as they like, and **Done** brings the composer back with the shots. x3's own surfaces are hidden from each shot.

To use the capture on its own:

```js
import {createTabCaptureSession, supported} from '@3sln/x3/capture';

if (supported(window)) {
  const session = createTabCaptureSession({window});
  const file = await session.capture({name: 'bug.png'});   // a PNG File; call from a press
  session.stop();
}
```

## Gotchas

- The first `capture()` shows the browser's chooser, which needs a user gesture: call it from a press. Later captures reuse the stream until `stop()`.
- A failed send keeps the draft; only a successful send or **Discard draft** clears it.

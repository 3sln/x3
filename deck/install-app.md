---
title: Install offer
summary: "Offers to install the app: the browser's own dialog where there is one, and animated steps for the browser where there is not."
tags: [composition]
slug: install-app
---

# Install offer

`@3sln/x3/install-app` offers people to install your web app. Where the browser has an install dialog (Chrome, Edge and Samsung Internet), the offer opens it. Where people have to do it by hand (Safari, and every browser on an iPhone), it shows the steps for their browser with a small animated drawing.

<deck-demo id="x3-install-app" src="/demos/install-app.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as installApp from '@3sln/x3/install-app';

const ui = install(document, {app: 'tally'});
const app = installApp.install(ui, {name: 'Tally', reasons: ['Works offline', 'Opens like any other app']});

// after something worked, such as the first saved receipt
await saveReceipt();
app.offer();
```

`offer()` asks in a bottom sheet on a phone and a dialog on a desktop. **Show me how** turns the same sheet into the steps. It asks once, ever: after that, or where the app can't be installed, or while another dialog is open, it shows nothing. So you can call it after every save. It resolves `'accepted'`, `'dismissed'`, `'shown'` (the steps) or `'unavailable'`.

To leave the offer in the page instead, `app.card(element)` puts a card there until someone presses **Not now** or was asked by `offer()`. It returns a function that removes the card.

## Options

- `name` and `icon` (a URL): default to the page's `application-name` (else its title) and its touch icon.
- `reasons`: two or three short reasons, strings or cells.
- `note`: a line under the steps, for what people must know first.

## State

`app.state` is a cell:

| State | Meaning | `app.show()` |
|---|---|---|
| `ready` | The browser can open its install dialog | Opens it. Call it from a press |
| `manual` | People install it by hand in this browser | Shows the steps |
| `installed` | It runs as an installed app, or was just installed | Does nothing |
| `unavailable` | This browser can't install it, or not now | Does nothing |

While the state is `ready` or `manual` there is an `app.install` [command](./?c=%2Fcommands.md), "Install app", so the command palette has it, and a page can name it in its "⋯" or a settings row, also after the offer was dismissed.

The browser allows one dialog for each time it says the app can be installed. After a refusal the state is `unavailable` until it says so again.

## Browsers

| Browser | What people get |
|---|---|
| Chrome, Edge, Samsung Internet (desktop and Android) | The browser's dialog, once the browser finds the app installable |
| Safari on iPhone and iPad | Steps: Share, Add to Home Screen |
| Chrome, Edge and Firefox on iPhone and iPad (iOS 16.4 or later) | The same, from their own Share button or menu |
| Safari 17 or later on a Mac | Steps: File, Add to Dock |
| Firefox on Android | Steps: the menu, Install |
| Firefox on a desktop, a browser inside another app, anything unknown | Nothing |

## Catch an early event

The browser can say the app is installable before your code runs. Keep that event in the page's head:

```html
<script>addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.x3InstallPrompt = e; }, {once: true});</script>
```

## When to offer it

- Offer after something worked, not on arrival.
- On an iPhone or iPad, offer it **before** people enter data. An app on the Home Screen has storage of its own there, so it opens empty. If there is data already, use `note` to say how to bring it along: "Make a backup first, then restore it in the installed app."
- Give your manifest an `id`, `description`, `screenshots` and a maskable icon. Browsers use them in their install dialogs.

## Accessibility

The drawing is decoration: the numbered steps say everything. It plays twice and rests; pressing a step stops it and shows that step. With reduced motion it doesn't play by itself.

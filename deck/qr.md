---
title: QR code
summary: "<x3-qr> draws a link or a short text as a QR code that cameras can read in every theme."
tags: [composition]
slug: qr
---

# QR code

`<x3-qr>` from `@3sln/x3/qr` draws a link or a short text for another device to scan.

<deck-demo id="x3-qr" src="/demos/qr.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as qr from '@3sln/x3/qr';

qr.install(install(document));
```

```html
<x3-qr value="https://app.example/invite/4821" label="Invitation code"></x3-qr>
```

- `value`: what the code says, up to 2,331 bytes. Change it and the code changes. Shorter is easier to scan.
- `label`: its name for screen readers. Always set one.

It is 16rem wide, and narrower where there is less room. Set `inline-size` for another size, but keep it above 10rem for a link.

The code is dark on white in every theme, with an empty edge around it, because many cameras miss anything else. Don't recolour it.

Always offer another way: the link to share or copy, or a short code to type. Not everyone can point a camera at the screen, and a phone can't scan itself.

`encode(text)` gives the squares alone, as rows of booleans, to draw them yourself. Leave an edge of four squares empty.

See also: [Device link](./?c=%2Fdevice-link.md).

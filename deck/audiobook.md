---
title: Audiobook
summary: "An audiobook player: chapters across files, speed, sleep timer, downloads for offline listening, and playback that survives a flaky connection."
tags: [composition]
slug: audiobook
---

# Audiobook

`<x3-audiobook>` plays a book made of one or more audio files: it shows the chapter you are in, seeks and skips across files, remembers the speed, has a sleep timer, and can keep the book on the device for offline listening. Its engine, `@3sln/audiobook`, has no DOM, so the same player logic runs in a page, a service worker or a test.

<deck-demo id="x3-audiobook" src="/demos/audiobook.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as audiobook from '@3sln/x3/audiobook';

const ui = install(document);
audiobook.install(ui);   // defines <x3-audiobook>

const player = document.querySelector('x3-audiobook');
player.load({
  id: 'book-1', title: 'The Long Way', author: 'A. Writer', cover: '/covers/book-1.jpg',
  files: [
    {url: '/media/book-1/0.m4b', duration: 5400, size: 52_000_000, chapters: [{title: 'Arrival', start: 0}, {title: 'The Road', start: 2710}]},
    {url: '/media/book-1/1.m4b', duration: 4800, size: 46_000_000, title: 'Home'},
  ],
}, {position: savedPosition});
```

```html
<x3-audiobook></x3-audiobook>
```

A file without `chapters` is one chapter named by its `title`. `duration` and `size` are in seconds and bytes; a file whose duration you don't know yet is measured when it loads. Positions are in book time: seconds from the start of the first file.

## What you set

- `load(book, {position, autoplay})`: the book and where to start. Returns a promise that settles once the first file is loaded.
- `downloads`: a downloads store (below). With one, the player shows **Download** and plays a downloaded file from the device.
- `player`: the engine. It is a [player controls](./?c=%2Fplayer-controls.md) transport (`playing`, `position`, `duration`, `rate`, `title` and `sleep` cells, plus `chapter`, `chapters` and `status`), so your own mini player, a lock screen or a tab bar can show and drive the same book.

Save progress from its events:

```js
player.addEventListener('x3-audiobook-progress', e => saveProgress(e.detail));   // {id, position, progress, finished, at}
addEventListener('pagehide', () => player.player.flush());
```

The progress event fires at most every 10 seconds while playing, and at once on pause and at the end.

The buttons are the player [commands](./?c=%2Fcommands.md), so `K`, `J`, `L`, the palette and the [nook](./?c=%2Fnook.md) work too. Space and the arrows act while focus is in the player. To put the player in the nook's quick items, attach it again with your options:

```js
import * as playerControls from '@3sln/x3/player-controls';

playerControls.install(ui).attach(player.player, {
  quick: {toggle: 99, back: 95}, skip: [10, 30], focused: ui.flags.cell('player.focused'),
});
```

## Downloads

```js
import {createDownloads} from '@3sln/audiobook';

const downloads = createDownloads({owner: user.id, records: myIndexedDbRecords});
await downloads.load();          // what this device already has
player.downloads = downloads;
```

A book downloads one file at a time into Cache Storage, straight to disk as the bytes arrive, so a large file never sits in memory. A cancelled or failed download resumes at the first unfinished file. `records` is where the list of downloads persists (`all()`, `put(record)`, `delete(id)`); without it the list lasts until the page reloads. After `load()`, a book whose bytes the browser cleared shows **Download** again. The first download asks the browser to keep stored data (`navigator.storage.persist()`), where the browser supports it.

When files come from presigned URLs, pass `sign: id => api.signBook(id)`: each file is fetched with a freshly signed URL.

## Streaming through a service worker

Point the files at stable URLs on your own origin, `/stream/<book id>/<file index>`, and let your service worker answer them. It serves a downloaded file from Cache Storage (with seeking), and otherwise forwards the request to your storage with a presigned URL it keeps fresh, retrying once with a new signature if one is refused:

```js
// sw.js (bundled with your worker)
import {streamer} from '@3sln/audiobook/sw';

const media = streamer({sign: id => fetch(`/api/books/${id}/play`).then(r => r.json()), owner: () => currentUserId});
self.addEventListener('fetch', e => {
  const m = media.match(e.request.url);
  if (m) e.respondWith(media.handle(e.request, m.id, m.index));
});
```

`sign` returns `{issuedAt, expiresAt, files: [{url}]}`. In the page, `signedUrls(sign)` from `@3sln/audiobook` keeps the same signatures fresh for downloads and for players without a service worker.

## Gotchas

- Only a downloaded book plays offline. Show the rest of your library as needing a connection.
- Moving the element in the page keeps it playing; removing it pauses and saves progress.
- One page has one set of OS media controls: the most recently loaded player owns them.

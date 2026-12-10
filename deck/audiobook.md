---
title: Audiobook
summary: "An audiobook player: chapters across files, speed, sleep timer, downloads for offline listening, and playback that survives a flaky connection."
tags: [composition]
slug: audiobook
---

# Audiobook

`<x3-audiobook>` plays a book made of one or more audio files: it shows the chapter you are in, seeks and skips across files, remembers the speed, has a sleep timer, and can keep the book on the device for offline listening. Its engine, `@3sln/audiobook`, has no DOM, so the same player logic runs in a page, a worker or a test.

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
- `media-session` (or `player.mediaSession = true`): this player's book owns the OS media controls (lock screen, headset buttons). Off by default; a page has one set, so set it on the one player that should have them.
- `player`: the engine. It is a [player controls](./?c=%2Fplayer-controls.md) transport (`playing`, `position`, `duration`, `rate`, `title` and `sleep` cells, plus `chapter`, `chapters` and `status`), so your own mini player, a lock screen or a tab bar can show and drive the same book.

Save progress from its events:

```js
player.addEventListener('x3-audiobook-progress', e => saveProgress(e.detail));   // {id, position, progress, finished, at}
addEventListener('pagehide', () => player.player.flush());
```

The progress event fires at most every 10 seconds while playing, and at once on pause and at the end.

The player's buttons act on its own book, so a page can show several players. It registers no [commands](./?c=%2Fcommands.md) and binds no keys: to make keys, the palette and the [nook](./?c=%2Fnook.md) reach a player, register commands over its `player` yourself, as [player controls](./?c=%2Fplayer-controls.md) shows.

## Downloads

```js
import {createDownloads} from '@3sln/audiobook';

const downloads = createDownloads({owner: user.id, records: myIndexedDbRecords});
await downloads.load();          // what this device already has
player.downloads = downloads;
```

A book downloads one file at a time into Cache Storage, straight to disk as the bytes arrive, so a large file never sits in memory. A cancelled or failed download resumes at the first unfinished file. `records` is where the list of downloads persists (`all()`, `put(record)`, `delete(id)`); without it the list lasts until the page reloads. After `load()`, a book whose bytes the browser cleared shows **Download** again. The first download asks the browser to keep stored data (`navigator.storage.persist()`), where the browser supports it.

When files come from presigned URLs, pass `sign: id => api.signBook(id)`: each file is fetched with a freshly signed URL.

## Signed URLs

When files come from presigned URLs, keep them fresh with `signedUrls(sign)` from `@3sln/audiobook`, and set the element's `recover` to return the book with new URLs, so a refused URL is re-signed and playback carries on:

```js
player.recover = book => api.signBook(book.id).then(s => ({...book, files: book.files.map((f, i) => ({...f, url: s.files[i].url}))}));
```

With the engine alone, pass the same function as `createPlayer`'s `onRecover`. `sign` returns `{issuedAt, expiresAt, files: [{url}]}`.

Downloaded files live in Cache Storage under `MEDIA_CACHE`, keyed by `offlineKey(id, index, owner)`, if your own service worker wants to serve them.

## Gotchas

- Only a downloaded book plays offline. Show the rest of your library as needing a connection.
- Moving the element in the page keeps it playing; removing it pauses and saves progress.
- One page has one set of OS media controls: give `media-session` to one player. If several have it, the most recently loaded one owns them.

---
title: Media
summary: "@3sln/ui/media: player verbs as commands, the OS media session, and a seek scrubber for any player."
tags: [composition, media, commands]
slug: media
---

# Media

`@3sln/ui/media` connects any player (an `<audio>` element, an audiobook player, a custom engine) to commands, the OS media controls and a scrubber.

`install(ui, {commands})` takes the [commands](./?c=%2Fcommands.md) driver, defines the scrubber and returns the media driver: `commands(transport, options)` and `session(transport, options)` (the two functions below, bound to `ui` and that commands driver), `css.scrubber` (the scrubber's stylesheet, which it adopts itself) and `dispose()`.

```js
import {install} from '@3sln/ui';
import * as media from '@3sln/ui/media';

const ui = install(document);
const player = media.install(ui, {commands: cmd});
const transport = media.fromMediaElement(audio);
const offs = [player.commands(transport, {quick: {toggle: 99, seek: 85}}), player.session(transport)];
```

The full audiobook player, `<x3ui-audiobook>`, is built on these.

<deck-demo id="x3ui-media" src="/demos/media.js"></deck-demo>

## Transport

Anything that can play implements this. Its state is [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), so the player commands, the scrubber and the OS media session follow it without being told:

```js
transport.playing, transport.position, transport.duration, transport.rate, transport.title  // cells
transport.sleep        // a cell, with setSleep: 'off' | '15' | '30' | 'chapter'
transport.play()       // idempotent
transport.pause()      // idempotent; there is no toggle
transport.seek(seconds)
transport.setRate(rate)
// optional: skipBy(delta), next(), prev(), setSleep(value)
```

`snapshot(transport)` reads them all into a plain object, `{playing, position, …}`.

A transport is **loaded** once it has a `title` or a known `duration`. Until then every verb is disabled with the reason "Nothing is loaded". Your own `when` cell is checked separately, so its reasons show too.

For a media element, use `fromMediaElement(audioOrVideo, {title})`: its cells follow the element's media events. `title` is a cell or a string (default: the element's `title` attribute). Add anything the element can't know with `Object.assign(fromMediaElement(el), {next, prev})`. Call `transport.dispose()` to detach its listeners.

## `mediaCommands(ui, transport, {commands, ...options}) -> dispose`

Registers the player verbs with the commands driver passed as `commands`, so buttons (`bind()` or `data-command`), the palette, the [nook](./?c=%2Fnook.md) and the keyboard share one state and one set of keys. It doesn't touch the OS media session.

| Command | Kind | Default keys |
|---|---|---|
| `player.toggle` | do (label follows state: Play, Pause) | `Space`, `K`, `MediaPlayPause` |
| `player.back` | do (Back 10 seconds) | `J`, `ArrowLeft` |
| `player.forward` | do (Forward 30 seconds) | `L`, `ArrowRight` |
| `player.seek` | range (0 to duration) | none (use the scrubber) |
| `player.rate` | choice (0.8, 1, 1.25, 1.5, 2) | none |
| `player.sleep` | choice, only if the transport has `setSleep` | none |
| `player.next`, `player.prev` | do, only if the transport has them | `MediaTrackNext`, `Shift+N`; `MediaTrackPrevious`, `Shift+P` |

| Option | Default | Meaning |
|---|---|---|
| `prefix` | `player` | Command name prefix |
| `when` | none | A `Cell<boolean>` every verb needs, in addition to a loaded transport (e.g. `flags.cell('player.visible')`) |
| `skip` | `[10, 30]` | Back and forward amounts, in seconds |
| `rates` | `[0.8, 1, 1.25, 1.5, 2]` | Options for `player.rate` |
| `quick` | none | Nook quick priorities by verb, e.g. `{toggle: 99, seek: 85}` |
| `keys` | defaults above | `false` for no keys, or per-verb overrides such as `{toggle: ['Space']}` |

Labels are translated under the `x3ui.media` i18n scope, and durations are formatted for the page's locale. People can remap the keys in [Keys](./?c=%2Fkeys.md). The usual key rules apply: no shortcuts while typing in a field, a focused slider keeps its arrow keys, and keys pause under a dialog.

## `mediaSession(ui, transport, options) -> dispose`

Connects the transport to the OS media controls (lock screen, headset buttons, notification shade). A page has only one media session, so starting a new one disposes the previous one. Disposing an old session that has already been replaced leaves the new one alone.

- A Bluetooth "pause" while already paused never starts playback. `stop` pauses.
- `seekto`, `seekbackward` and `seekforward` go straight to the transport.
- `policy: 'skip'` (default) makes the previous and next track buttons skip back and forward by `skip` (default `[10, 30]` seconds). This suits audiobooks, where a book is one track and Android shows only four buttons. `policy: 'chapter'` moves between chapters, and leaves those buttons out if the transport has no `next` or `prev`.
- `metadata: snapshot => ({title, artist, album, artwork})` (default: the title) is sent with playback state on every change. Position is sent when it jumps or when the rate, duration or play state changes, and never while the duration is unknown.
- Disposing clears every handler, the metadata, the position and the playback state.

## `<x3ui-media-scrubber>`

A slider over any range command of the commands driver the media driver was installed with. `command` defaults to `player.seek`.

```html
<x3ui-media-scrubber command="player.seek"></x3ui-media-scrubber>
```

- It reacts only to a pointer that went down on its track ([gesture ownership](./?c=%2Fgesture.md)); a drag that starts elsewhere and crosses it does nothing. After 4 px of sideways movement it takes the pointer; before that the page can still scroll vertically.
- While dragging it previews the value (a tooltip shows the time) and runs the command once on release, so one Undo undoes it. A tap commits where it landed. The `x3ui-scrub` event (bubbles, composed) reports `{value, previous}` on each commit.
- Arrow keys move by the command's `step` (5 s for `player.seek`), `PageUp` and `PageDown` by its big step (30 s), and `Home` and `End` jump to the ends. Arrow keys are mirrored in right-to-left layouts.
- `role="slider"`, named by the command's label, with `aria-valuenow` in seconds and an `aria-valuetext` such as "1:05 of 1:00:00" in the page's locale. When the command is unavailable it is `aria-disabled` and not interactive.
- States `:state(dragging)` and `:state(disabled)`; parts `track`, `rail`, `fill`, `knob` and `tip`; hit area size `--x3-hit`.

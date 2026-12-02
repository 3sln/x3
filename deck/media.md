---
title: Media
summary: "@3sln/ui/media: a Transport contract any player can implement, mediaCommands (player verbs as commands), mediaSession (the page's one OS media session) and <x3ui-media-scrubber>."
tags: [composition, media, commands]
slug: media
---

# Media

`@3sln/ui/media` is the generic player layer that audiobook players, the Plume transport and any `<audio>` element share. It is an opt-in import (`install()` never loads it) and has four parts: a **Transport** contract, **`mediaCommands`**, **`mediaSession`** and **`<x3ui-media-scrubber>`**. The full audiobook player (`<x3ui-audiobook>`) is built on top of these and is separate.

<deck-demo id="x3ui-media" src="/demos/media.js"></deck-demo>

## Transport

Anything that can play implements this; nothing else in the package knows what a player is.

```js
transport.state()      // {playing, position, duration, rate, title?, chapters?, chapter?, buffering?, sleep?}
transport.play()       // explicit, idempotent
transport.pause()      // explicit, idempotent: there is no toggle in the contract
transport.seek(seconds)
transport.setRate(rate)
transport.addEventListener('change', fn)   // an EventTarget; fire it whenever state() would differ
// optional: skipBy(delta), next(), prev(), setSleep('off' | '15' | '30' | 'chapter')
```

A transport is **loaded** while it has a `title` or a known `duration`; until then every verb is disabled, with the reason "Nothing is loaded" (the app's `when` stays a separate when-clause, so its own labels show too). `fromMediaElement(audioOrVideo, {title})` adapts a media element (the title defaults to its `title` attribute); add anything the element cannot know with `Object.assign(fromMediaElement(el), {next, prev})`. Call `transport.dispose()` to detach its listeners.

## `mediaCommands(ui, transport, options) -> dispose`

Registers the player verbs in `ui.commands`, so buttons (`bind()` or `data-command`), the palette, the nook strip and the keyboard all share one state, one availability rule and one set of keys. It never touches the OS media session.

| Command | Kind | Default keys |
|---|---|---|
| `player.toggle` | do (label follows state: Play, Pause) | `Space`, `K`, `MediaPlayPause` |
| `player.back` | do (Back 10 seconds) | `J`, `ArrowLeft` |
| `player.forward` | do (Forward 30 seconds) | `L`, `ArrowRight` |
| `player.seek` | range (0 to duration) | none (use the scrubber) |
| `player.rate` | choice (0.8, 1, 1.25, 1.5, 2) | none |
| `player.sleep` | choice, only if the transport has `setSleep` | none |
| `player.next`, `player.prev` | do, only if the transport has them | `MediaTrackNext`, `Shift+N`; `MediaTrackPrevious`, `Shift+P` |

Options: `prefix` (default `player`), `when` (context tags or a function, for example `'player.visible'`: every verb needs it, and a loaded transport), `skip` (`[10, 30]` seconds), `rates`, `quick` (nook strip priorities by verb, for example `{toggle: 99, seek: 85}`), `keys` (`false` for none, or `{toggle: ['Space']}` to override per verb). Labels are translated under the `x3ui.media` scope and durations are formatted for the page's locale. Keys are the defaults only: users remap them in [Keys](./?c=%2Fkeys.md), and the usual guards apply (never while typing in a field, never on a focused slider's arrows, paused under a dialog).

## `mediaSession(ui, transport, options) -> dispose`

The page has one OS media session (lock screen, headset buttons, notification shade), so it has one owner: starting a session disposes the previous owner, and disposing a replaced owner leaves the new one alone.

- **Explicit `play` and `pause`.** A Bluetooth "pause" while already paused never starts playback; `stop` pauses.
- **`seekto`, `seekbackward`, `seekforward`** go straight to the transport.
- **Skip policy.** `policy: 'skip'` (default) makes previous and next track skip back and forward by the in-app amounts (`skip: [10, 30]`), because a book is one "track" and Android shows only four actions. `policy: 'chapter'` moves between chapters and claims neither action if the transport has no `next` or `prev`.
- **State.** Playback state and metadata (`metadata: state => ({title, artist, album, artwork})`, default the title) on every change; position state only when the position jumps or the rate, duration or play state changes, and never with an unknown duration.
- **Cleanup.** Dispose clears every handler, the metadata, the position and the playback state.

## `<x3ui-media-scrubber command="player.seek">`

A slider over any range command (default `player.seek`).

- **Gesture ownership.** It reacts only to a pointer that went down on its track ([Gesture ownership](./?c=%2Fgesture.md)): a drag that starts elsewhere and sweeps across it does nothing. After 4 px of horizontal travel it claims the pointer; before that the page can still scroll vertically.
- **One commit.** It previews while dragging (a tooltip shows the time) and runs the command once on release, so one undo. A tap commits where it landed. `x3ui-scrub` (bubbles, composed) reports `{value, previous}` on each commit.
- **Keyboard.** Arrow keys take the command's `step` (5 s for `player.seek`), `PageUp` and `PageDown` its big step (30 s), `Home` and `End` jump. Arrow keys are mirrored in right-to-left layouts.
- **Accessibility.** `role="slider"` with the command's label, `aria-valuenow` in seconds and `aria-valuetext` such as "1:05 of 1:00:00" in the page's locale. Unavailable: `aria-disabled`, not interactive.
- **Styling.** Custom states `:state(dragging)` and `:state(disabled)`; parts `track`, `rail`, `fill`, `knob` and `tip`; the hit area is `--x3-hit`.

## Budget and tests

4 KB gzipped, on top of core. DOM-free tests cover the commands and the session against a scripted transport; DOM tests drive a real `<audio>` element with an in-memory WAV, real mouse and keyboard input, a shadow root and right-to-left, in Chromium and Firefox.

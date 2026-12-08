---
title: Media
summary: "@3sln/ui/media: player verbs as commands, the OS media session, and a seek scrubber for any player."
tags: [composition, media, commands]
slug: media
---

# Media

`@3sln/ui/media` connects any player (an `<audio>` element, an audiobook player, a custom engine) to commands, the OS media controls and a scrubber.

<deck-demo id="x3ui-media" src="/demos/media.js"></deck-demo>

`install(ui, {commands})` takes the [commands](./?c=%2Fcommands.md) driver, defines the scrubber and returns the media driver: `commands(transport, options)`, `session(transport, options)` and `radios(group, options)` (bound to `ui` and that commands driver), `css.scrubber` (the scrubber's stylesheet, which it adopts itself) and `dispose()`. `mediaCommands(ui, transport, {commands, ...options})` and `mediaSession(ui, transport, options)` are the same two functions unbound, for use without `install()`.

```js
import {install} from '@3sln/ui';
import * as uiFlags from '@3sln/ui/ui-flags';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
import * as media from '@3sln/ui/media';

const ui = install(document);
const flags = uiFlags.install(ui);
const cmd = commands.install(ui, {keys: keys.install(ui), flags});
const player = media.install(ui, {commands: cmd});
const transport = media.fromMediaElement(audio);
playerElement.tabIndex = -1;                    // a click on the player's own text puts focus in it
flags.track(playerElement, 'player');           // player.focused: focus is inside the player
const offs = [
  player.commands(transport, {quick: {toggle: 99, seek: 85}, focused: flags.cell('player.focused')}),
  player.session(transport),
  player.radios(speedGroup),                      // the speed as a radio group
];
```

The full audiobook player, `<x3ui-audiobook>`, is built on these.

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

## `player.commands(transport, options) -> dispose`

Registers the player verbs with the commands driver passed as `commands`, so buttons (`bind()` or `data-command`), the palette, the [nook](./?c=%2Fnook.md) and the keyboard share one state and one set of keys. It doesn't touch the OS media session.

| Command | Kind | Default keys |
|---|---|---|
| `player.toggle` | do (label follows state: Play, Pause) | `Space`, `K`, `MediaPlayPause` |
| `player.back` | do (Back 10 seconds) | `J`, `ArrowLeft` |
| `player.forward` | do (Forward 10 seconds) | `L`, `ArrowRight` |
| `player.backBig`, `player.forwardBig` | do (30 seconds) | `Shift+J`, `Shift+ArrowLeft`; `Shift+L`, `Shift+ArrowRight` |
| `player.seek` | range (0 to duration, steps 10 and 30 seconds) | none (use the scrubber) |
| `player.rate` | choice (0.8, 1, 1.25, 1.5, 2) | none |
| `player.sleep` | choice, only if the transport has `setSleep` | none |
| `player.next`, `player.prev` | do, only if the transport has them | `MediaTrackNext`, `Shift+N`; `MediaTrackPrevious`, `Shift+P` |

| Option | Default | Meaning |
|---|---|---|
| `prefix` | `player` | Command name prefix |
| `when` | none | A `Cell<boolean>` every verb needs, in addition to a loaded transport (e.g. `flags.cell('player.visible')`) |
| `focused` | none | A `Cell<boolean>`, true while focus is inside the player (`flags.track(el, 'player')`, then `flags.cell('player.focused')`). `Space`, the arrows and their Shift forms work only then; without it they stay unbound, so the page keeps them |
| `skip` | `[10, 30]` | One step in seconds (back, forward, the scrubber's arrows) and the big step (Shift, `PageUp`, `PageDown`) |
| `rates` | `[0.8, 1, 1.25, 1.5, 2]` | Options for `player.rate` |
| `quick` | none | Nook quick priorities by verb, e.g. `{toggle: 99, seek: 85}` |
| `keys` | defaults above | `false` for no keys, or per-verb overrides such as `{toggle: ['Space']}` |

Labels are translated under the `x3ui.media` i18n scope, and durations are formatted for the page's locale. Left and right are symmetric: the arrows, `J` and `L` all move 10 seconds, and Shift makes it 30. `Space` and the arrows are also how a page scrolls, so they act on the player only while focus is inside it; `K`, `J`, `L`, `Shift+N`, `Shift+P` and the hardware media keys work wherever the player is the active one. People can remap the keys in [Keys](./?c=%2Fkeys.md). The usual key rules apply: no shortcuts while typing in a field, a focused slider, radio or scrolling area keeps its arrow keys, and keys pause under a dialog. Media keys show as words in tooltips ("Media Play Pause"), translated.

## `player.session(transport, options) -> dispose`

Connects the transport to the OS media controls (lock screen, headset buttons, notification shade). A page has only one media session, so starting a new one disposes the previous one. Disposing an old session that has already been replaced leaves the new one alone.

- A Bluetooth "pause" while already paused never starts playback. `stop` pauses.
- `seekto`, `seekbackward` and `seekforward` go straight to the transport.
- `policy: 'skip'` (default) makes the previous and next track buttons skip back and forward by `skip` (default `[10, 10]` seconds). This suits audiobooks, where a book is one track and Android shows only four buttons. `policy: 'chapter'` moves between chapters, and leaves those buttons out if the transport has no `next` or `prev`.
- `metadata: snapshot => ({title, artist, album, artwork})` (default: the title) is sent with playback state on every change. Position is sent when it jumps or when the rate, duration or play state changes, and never while the duration is unknown.
- Disposing clears every handler, the metadata, the position and the playback state.

## `<x3ui-media-scrubber>`

A slider over any range command of the commands driver the media driver was installed with. `command` defaults to `player.seek`.

```html
<x3ui-media-scrubber command="player.seek"></x3ui-media-scrubber>
```

- It reacts only to a pointer that went down on its track ([gesture ownership](./?c=%2Fgesture.md)); a drag that starts elsewhere and crosses it does nothing. After 4 px of sideways movement it takes the pointer; before that the page can still scroll vertically.
- A time bubble shows where you are: above the thumb while dragging (higher on touch, never below the finger: with no room above it sits at the top edge of the visible area, and a scrolling pane never clips it), and above a hovering mouse before any click. The bubble is hidden from assistive technology; during a drag the slider's own value follows the preview, and Escape restores it.
- While dragging it previews the value and runs the command once on release, so one Undo undoes it. A tap commits where it landed. A preview that was shown is kept: moving off the rail sideways or vertically, or the browser taking the touch to scroll, still commits it. `Escape` cancels the drag (nothing commits, and the key goes no further). The `x3ui-scrub` event (bubbles, composed) reports `{value, previous}` on each commit.
- Arrow keys move by the command's `step` (10 s for `player.seek`, the same as `J` and `L`), Shift and `PageUp`/`PageDown` by its big step (30 s), and `Home` and `End` jump to the ends.
- Time runs left to right in right-to-left pages too: the rail, the knob, a tap's position and the arrow keys are not mirrored (nor are the transport icons; keep a transport row in left-to-right order, as the demo does). Text and the layout around them mirror as usual; isolate an "elapsed / total" readout as left to right too (`direction:ltr; unicode-bidi:isolate`) so it keeps that order.
- `role="slider"`, named by the command's label, with `aria-valuenow` in seconds and an `aria-valuetext` such as "1:05 of 1:00:00" in the page's locale. The position moves on every tick, but the ARIA value does not: it updates on your input, on a jump, on focus, when playback pauses, and otherwise at most every 15 seconds, so a screen reader is not reading the time aloud. When the command is unavailable it is `aria-disabled` and not interactive.
- The played part is a thicker, darker (in dark themes lighter) line than the unplayed rail, and the rail meets 3:1 against the page, so progress shows without colour. The knob has a gap cut out of the rails around it, so it follows whatever surface it sits on; `--x3-scrubber-halo` paints that gap a colour instead. Its grow-on-drag follows reduced motion.
- States `:state(dragging)` and `:state(disabled)`; parts `track`, `rail`, `fill`, `knob` and `tip`; hit area size `--x3-hit`.

## `player.radios(group, {command, className}) -> off`

Fills `group` with one button per option of a choice command (`player.rate` by default) as a radio group: `role="radiogroup"` named by the command, `role="radio"` buttons with `aria-checked` and one tab stop. Each label reads left to right, so "1.25×" keeps its order in right-to-left pages. The arrow keys move and select (following what you see in right-to-left rows), `Home` and `End` jump, and the player's own arrow shortcuts leave them alone.

On a phone a row of five speeds costs a whole line: show the current rate as one button that opens the choices (a [menu](./?c=%2Fmenu.md) or a [select](./?c=%2Fselect.md)) and keep `radios` for desktop. The demo above does this.

Style the checked radio with something besides colour (the demo uses a fill and an underline bar on `[role="radio"][aria-checked="true"]`).

See also [Tooltips](./?c=%2Ftooltip.md).

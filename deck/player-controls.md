---
title: Player controls
summary: "A seek scrubber, speed radios and the OS media session over a transport, for any audio or video player, and the player verbs as commands."
tags: [composition]
slug: player-controls
---

# Player controls

`@3sln/x3/player-controls` connects any player (an `<audio>` element, a custom engine) to a scrubber, a speed control and the OS media controls. They talk to a transport and need nothing else. The player's verbs are [commands](./?c=%2Fcommands.md) too, for keys, the palette and the [nook](./?c=%2Fnook.md).

<deck-demo id="x3ui-player-controls" src="/demos/player-controls.js"></deck-demo>

```js
import * as playerControls from '@3sln/x3/player-controls';

const controls = playerControls.install(ui);
const transport = playerControls.fromMediaElement(audio);
scrubber.transport = transport;               // <x3ui-player-scrubber>
const offs = [
  controls.radios(speedGroup, transport),     // the speed as a radio group
  controls.session(transport),                // the OS media controls
];
```

`install(ui)` defines `<x3ui-player-scrubber>` and returns the driver:

| Member | |
|---|---|
| `attach(transport, options)` | register the player commands for the transport with options (below); returns a disposer |
| `radios(group, transport, options)` | the transport's speed as a radio group; returns a disposer |
| `session(transport, options)` | connect the OS media session; returns a disposer |
| `css.scrubber` | the scrubber's stylesheet (it adopts it itself) |
| `dispose()` | |

`mediaSession(ui, transport, options)` is `session` unbound, for use without `install()`. `RATES` is the default list of speeds, `[0.8, 1, 1.25, 1.5, 2]`. `KEYS` and `SCOPED_KEYS` are the commands' default keys.

## Transport

Anything that can play implements this. Its state is [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), so the scrubber, the speed radios, the OS media session and the player commands follow it without being told:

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

A transport is **loaded** once it has a `title` or a known `duration`. Until then the scrubber and the speed radios are disabled, and so are the player commands.

For a media element, use `fromMediaElement(audioOrVideo, {title})`: its cells follow the element's media events. `title` is a cell or a string (default: the element's `title` attribute). Add anything the element can't know with `Object.assign(fromMediaElement(el), {next, prev})`. Call `transport.dispose()` to detach its listeners.

## `<x3ui-player-scrubber>`

A seek slider over a transport: set its `transport` property. Its range is 0 to the `duration`, its value the `position`, and a commit calls `transport.seek(seconds)`. Without a transport, or until it is loaded, it is disabled.

```html
<x3ui-player-scrubber label="Seek" step="10" big-step="30"></x3ui-player-scrubber>
```

| Attribute | Default | |
|---|---|---|
| `label` | "Seek" | the slider's accessible name |
| `step` | `10` | seconds for an arrow key |
| `big-step` | `30` | seconds for Shift with an arrow, `PageUp` and `PageDown` |

- It reacts only to a pointer that went down on its track ([gesture ownership](./?c=%2Fgesture.md)). A time bubble shows the value while dragging and while a mouse hovers.
- While dragging it previews the value and seeks once, on release. A tap seeks where it landed. Escape cancels the drag. The `x3ui-scrub` event (bubbles, composed) reports `{value, previous}` on each commit; `scrubber.value` is the position.
- Arrow keys move by `step`, Shift and `PageUp`/`PageDown` by `big-step`, and `Home` and `End` jump to the ends.
- Time runs left to right in right-to-left pages too: the rail, the knob and the arrow keys are not mirrored (nor are transport icons; keep a transport row left to right). Isolate an "elapsed / total" readout as left to right too (`direction:ltr; unicode-bidi:isolate`).
- `role="slider"`, with `aria-valuenow` in seconds and an `aria-valuetext` such as "1:05 of 1:00:00". The ARIA value updates on your input, on a jump, on focus, when playback pauses, and otherwise at most every 15 seconds, so a screen reader is not reading the time aloud.
- Style hooks: `--x3-scrubber-halo` paints the gap cut around the knob a colour instead of following the surface.
- States `:state(dragging)` and `:state(disabled)`; parts `track`, `rail`, `fill`, `knob` and `tip`; hit area size `--x3-hit`.

## `controls.radios(group, transport, {rates, label, className}) -> off`

Fills `group` with one button per speed in `rates` (default `RATES`), the transport's `rate` checked, and sets the rate with `transport.setRate(rate)`: `role="radiogroup"` named `label` (default "Speed"), `role="radio"` buttons (class `className`, default `x3-quiet`) with `aria-checked` and one tab stop. Each label reads left to right, so "1.25×" keeps its order in right-to-left pages. The arrow keys move and select (following what you see in right-to-left rows), `Home` and `End` jump, and the player's own arrow shortcuts leave them alone. Until the transport is loaded the radios are `aria-disabled`.

On a phone, show the current rate as one button that opens the choices (a [menu](./?c=%2Fmenu.md) or a [select](./?c=%2Fselect.md)) and keep `radios` for desktop, as the demo does. Style the checked radio with something besides colour (`[role="radio"][aria-checked="true"]`).

## `controls.session(transport, options) -> dispose`

Connects the transport to the OS media controls (lock screen, headset buttons, notification shade). A page has only one media session, so starting a new one disposes the previous one. Disposing an old session that has already been replaced leaves the new one alone.

- A Bluetooth "pause" while already paused never starts playback. `stop` pauses.
- `seekto`, `seekbackward` and `seekforward` go straight to the transport.
- `policy: 'skip'` (default) makes the previous and next track buttons skip back and forward by `skip` (default `[10, 10]` seconds). This suits audiobooks, where a book is one track and Android shows only four buttons. `policy: 'chapter'` moves between chapters, and leaves those buttons out if the transport has no `next` or `prev`.
- `metadata: snapshot => ({title, artist, album, artwork})` (default: the title) is sent with playback state on every change. Position is sent when it jumps or when the rate, duration or play state changes, and never while the duration is unknown.
- Disposing clears every handler, the metadata, the position and the playback state.

## The player commands: `controls.attach(transport, options) -> dispose`

The player verbs are registered in `ui.commands`, so buttons (`bind()` or `data-command`), the command palette, the [nook](./?c=%2Fnook.md) and the keyboard run the same transport. A connected `<x3ui-player-scrubber>` with a transport, `radios()` and `session()` register them with the defaults while attached; `controls.attach(transport, options)` registers them with options instead.

```js
playerElement.tabIndex = -1;                  // a click on the player's own text puts focus in it
const {flags} = ui;
flags.track(playerElement, 'player');         // player.focused: focus is inside the player
offs.push(controls.attach(transport, {quick: {toggle: 99, seek: 85}, focused: flags.cell('player.focused')}));
```

The commands hold no state: Play/Pause is a label cell, and a verb that takes a value has one [param](./?c=%2Fcommands.md) whose `default` is the transport's current value, so the palette or the nook's strip starts there. Every verb is disabled with the reason "Nothing is loaded" until the transport is loaded; your own `when` cell is checked separately, so its reasons show too. It doesn't touch the OS media session.

| Command | Params | Default keys |
|---|---|---|
| `player.toggle` | none (its label and icon follow the transport: Play, Pause) | `Space`, `K`, `MediaPlayPause` |
| `player.back` | none (Back 10 seconds) | `J`, `ArrowLeft` |
| `player.forward` | none (Forward 10 seconds) | `L`, `ArrowRight` |
| `player.backBig`, `player.forwardBig` | none (30 seconds) | `Shift+J`, `Shift+ArrowLeft`; `Shift+L`, `Shift+ArrowRight` |
| `player.seek` | `time`: a range from 0 to the duration, steps 10 and 30 seconds, default the position | none |
| `player.rate` | `rate`: a choice of `RATES`, default the current rate | none |
| `player.sleep` | `sleep`: a choice of `off`, `15`, `30`, `chapter`, default the current timer; only if the transport has `setSleep` | none |
| `player.next`, `player.prev` | none; only if the transport has them | `MediaTrackNext`, `Shift+N`; `MediaTrackPrevious`, `Shift+P` |

`ui.commands.invoke('player.seek', {time: 90})` seeks to 1:30; a shortcut can carry the same payload (`{keys: 'Shift+1', args: {rate: 1}}`). The rate is the transport's: to keep a speed across sessions, define a [preference](./?c=%2Fpreferences.md) and set the transport from it.

| Option | Default | Meaning |
|---|---|---|
| `prefix` | `player` | Command name prefix |
| `when` | none | A `Cell<boolean>` every verb needs, in addition to a loaded transport (e.g. `flags.cell('player.visible')`) |
| `focused` | none | A `Cell<boolean>`, true while focus is inside the player (`flags.track(el, 'player')`, then `flags.cell('player.focused')`). `Space`, the arrows and their Shift forms work only then; without it they stay unbound, so the page keeps them |
| `skip` | `[10, 30]` | One step in seconds (back, forward) and the big step (Shift) |
| `rates` | `RATES` | Options for `player.rate` |
| `quick` | none | Nook quick priorities by verb, e.g. `{toggle: 99, seek: 85}` |
| `keys` | defaults above | `false` for no keys, or per-verb overrides such as `{toggle: ['Space']}` |

Labels are translated under the `x3ui.player-controls` i18n scope, and durations are formatted for the page's locale. Left and right are symmetric: the arrows, `J` and `L` all move 10 seconds, and Shift makes it 30. `Space` and the arrows are also how a page scrolls, so they act on the player only while focus is inside it; `K`, `J`, `L`, `Shift+N`, `Shift+P` and the hardware media keys work wherever the player is the active one. People can remap the keys in the [keymap](./?c=%2Fkeymap.md) editor. The usual [key rules](./?c=%2Fkey-bindings.md) apply: no shortcuts while typing in a field, a focused slider or radio keeps its arrow keys, and keys pause under a dialog.

See also [Tooltips](./?c=%2Ftooltip.md).

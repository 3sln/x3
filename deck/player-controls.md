---
title: Player controls
summary: "A seek scrubber, speed control, OS media controls and player commands for any audio or video player, all driven by one transport."
tags: [composition]
slug: player-controls
---

# Player controls

`@3sln/x3/player-controls` connects any player (an `<audio>` element, a custom engine) to a seek scrubber, a speed control and the OS media controls (lock screen, headset buttons). They all talk to one **transport**, and while it is attached its verbs (play, skip, seek, speed) are [commands](./?c=%2Fcommands.md), so keys, the palette and the [nook](./?c=%2Fnook.md) reach them too.

<deck-demo id="x3-player-controls" src="/demos/player-controls.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as playerControls from '@3sln/x3/player-controls';

const ui = install(document);
const controls = playerControls.install(ui);   // defines <x3-player-scrubber>
const transport = playerControls.fromMediaElement(document.querySelector('audio'));

document.querySelector('x3-player-scrubber').transport = transport;
controls.radios(document.querySelector('#speed'), transport);   // the speed as a radio group
controls.session(transport);                                     // the OS media controls
```

```html
<x3-player-scrubber></x3-player-scrubber>
<div id="speed"></div>
<button class="x3-primary" data-command="player.toggle"></button>
```

Each call returns a disposer. Buttons with `data-command` bind with `ui.commands.bindAll(root)`.

## The transport

A transport's state is [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md) (`playing`, `position`, `duration`, `rate`, `title`) and its verbs are `play()`, `pause()`, `seek(seconds)` and `setRate(rate)`, with optional `next()`, `prev()`, `skipBy(delta)` and `setSleep(value)`. `fromMediaElement(el)` makes one for an `<audio>` or `<video>`; add what the element cannot know yourself:

```js
const transport = Object.assign(playerControls.fromMediaElement(audio), {next: nextChapter, prev: previousChapter});
```

Until the transport has a `title` or a known `duration`, the controls and commands are disabled.

## The commands

The scrubber, the radios and the session each register the player commands while they hold a transport. Call `controls.attach(transport, options)` to register them with options instead:

```js
ui.flags.track(playerElement, 'player');   // player.focused: focus is inside the player
controls.attach(transport, {focused: ui.flags.cell('player.focused'), quick: {toggle: 99, seek: 85}});
```

The verbs are `player.toggle` (`K`, `Space`), `player.back` and `player.forward` (`J`, `L`, the arrows; with Shift, the big step), `player.seek`, `player.rate`, and `player.next`, `player.prev` and `player.sleep` when the transport has them. `ui.commands.invoke('player.seek', {time: 90})` seeks to 1:30.

Options people set:

- `focused`: a `Cell<boolean>` that is true while focus is in the player. `Space` and the arrows act only then, so the page keeps scrolling; without it they stay unbound.
- `quick`: nook priorities by verb.
- `when`: a `Cell<boolean>` every verb also needs.
- `skip`: the step and big step in seconds, default `[10, 30]`.
- `keys`: `false`, or per-verb keys such as `{toggle: ['Space']}`.

The labels (Play, Speed, …) are in the language of the element the player is attached for: pass `element` in the options (`controls.attach(transport, {element: playerElement})`), so a player inside `lang="de"` speaks German in an English page. The scrubber and the radios pass themselves. Passing only `element` keeps the other options as they are. Without one, labels follow the document.

In `controls.session(transport, {policy: 'chapter'})`, the policy makes the previous and next buttons move between chapters; the default skips by seconds, which suits an audiobook that is one long track. `metadata: s => ({title, artist, artwork})` sets what the lock screen shows.

## Gotchas

- A page has one OS media session: starting a new one disposes the old.
- The scrubber's rail is inset half the thumb (0.5rem) from each side, so the thumb stays inside it at 0 and 100%; pad an "elapsed / left" row by the same 0.5rem to line up with the rail's ends.
- Time runs left to right in right-to-left pages too: keep the transport row and an "elapsed / total" readout left to right (`direction: ltr; unicode-bidi: isolate`).
- On a phone, show the speed as one button that opens a [menu](./?c=%2Fmenu.md) rather than a row of radios, as the demo does.
- To keep a speed across sessions, store it in a [preference](./?c=%2Fpreferences.md) and set the transport from it.

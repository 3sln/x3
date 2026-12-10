---
title: Player controls
summary: "A seek scrubber, speed control and OS media controls for any audio or video player, each driven by its own transport."
tags: [composition]
slug: player-controls
---

# Player controls

`@3sln/x3/player-controls` connects any player (an `<audio>` element, a custom engine) to a seek scrubber, a speed control and the OS media controls (lock screen, headset buttons). Each view talks to its own **transport**, so a page can show several players and none acts on another. Keys, the palette and the [nook](./?c=%2Fnook.md) reach a player only through [commands](./?c=%2Fcommands.md) your app registers for the player it chooses.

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
```

Each call returns a disposer.

## Views and commands

The scrubber seeks its own `transport`, the radios set its rate, and [`<x3-audiobook>`](./?c=%2Faudiobook.md)'s buttons call its own engine. None of them registers a command, binds a key or takes the OS media controls. Their labels (Seek, Speed, …) are in the language of the element they sit in.

## The transport

A transport's state is [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md) (`playing`, `position`, `duration`, `rate`, `title`) and its verbs are `play()`, `pause()`, `seek(seconds)` and `setRate(rate)`, with optional `next()`, `prev()`, `skipBy(delta)` and `setSleep(value)`. `fromMediaElement(el)` makes one for an `<audio>` or `<video>`; add what the element cannot know yourself:

```js
const transport = Object.assign(playerControls.fromMediaElement(audio), {next: nextChapter, prev: previousChapter});
```

Until the transport has a `title` or a known `duration`, the controls and commands are disabled.

## Commands for a player

Which player a key should reach is your app's call, so x3 registers no player commands. Register your own with [`ui.commands.register`](./?c=%2Fcommands.md) for the transport you choose, with your own labels and keys. For example:

```js
import {derive} from '@3sln/dodo/reactive';

const playerCommands = transport => {
  const {playing, position} = transport;
  const skip = d => transport.seek(Math.max(0, position.getValue() + d));
  return ui.commands.register([
    {name: 'player.toggle', group: 'Player', keys: ['K', 'MediaPlayPause'],
      label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')),
      run: () => (playing.getValue() ? transport.pause() : transport.play())},
    {name: 'player.forward', group: 'Player', label: 'Forward 10 seconds', icon: 'forward-skip', keys: ['L'], repeat: true,
      run: () => skip(10)},
  ]);
};

let release = playerCommands(transport);   // later, for another player: release(); release = playerCommands(other);
```

`<button data-command="player.toggle">` then binds with `ui.commands.bindAll(root)`. Keys such as Space and the arrows, which the page uses to scroll, are best bound with a `when` that holds only while focus is in the player (`ui.flags.track(el, 'player')` makes `player.focused`).

## The OS media controls

A page has one OS media session (lock screen, headset buttons), so it is also your call: `controls.session(transport, options)` gives it to one transport, and starting a new one disposes the old. With `{policy: 'chapter'}` the previous and next buttons move between chapters; the default skips by seconds, which suits an audiobook that is one long track. `metadata: s => ({title, artist, artwork})` sets what the lock screen shows.

## Gotchas

- The scrubber's rail is inset half the thumb (0.5rem) from each side, so the thumb stays inside it at 0 and 100%; pad an "elapsed / left" row by the same 0.5rem to line up with the rail's ends.
- Time runs left to right in right-to-left pages too: keep the transport row and an "elapsed / total" readout left to right (`direction: ltr; unicode-bidi: isolate`).
- On a phone, show the speed as one button that opens a [menu](./?c=%2Fmenu.md) rather than a row of radios, as the demo does.
- To keep a speed across sessions, store it in a [preference](./?c=%2Fpreferences.md) and set the transport from it.

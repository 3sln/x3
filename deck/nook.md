---
title: Nook
summary: "An alternative, minimal interface people can turn on: one launcher at the edge of the screen in place of the app's navigation and page actions."
tags: [composition]
slug: nook
---

# Nook

The nook is an alternative interface for an app, for power users and people who want less on screen. It folds the app's navigation and page actions into one small launcher at the edge of the screen, which opens everything the app can do or go to: its [commands](./?c=%2Fcommands.md), with a row of quick items and a search. People turn it on in the app's preferences.

It is not the interface to start with. Build the complete, discoverable one first, such as the [app shell](./?c=%2Fshell.md), and make sure everything can be done there. Most apps can add the nook later, and some never need it: it reads the same commands, so adding it changes nothing in the app's pages.

<deck-demo id="x3-nook" src="/demos/nook.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as toast from '@3sln/x3/toast';
import * as keymap from '@3sln/x3/keymap';
import * as appSearch from '@3sln/x3/app-search';
import * as shell from '@3sln/x3/shell';
import * as nook from '@3sln/x3/nook';

const ui = install(document, {app: 'tomo'});
const n = nook.install(ui, {toast: toast.install(ui), keymap: keymap.install(ui), search: appSearch.install(ui)});
shell.install(ui, {nook: n});

ui.commands.register([
  {name: 'go.library', label: 'Library', icon: 'library', group: 'Go to', href: '/library', run: showLibrary},
  {name: 'player.toggle', label: 'Play', icon: 'play', group: 'Playback', quick: 90, run: toggle},
]);
```

```html
<x3-nook-frame>
  <x3-shell label="Sections"><main>…the page…</main></x3-shell>
</x3-nook-frame>
```

The nook starts off, and people turn it on. The choice is the preference `nook.enabled`: it shows in the [preferences screen](./?c=%2Fpreferences.md), and an app with a settings page of its own can set it with `ui.prefs.set('nook.enabled', true)`. While the nook is on, the shell hides its navigation and "⋯"; off, they are back.

`<x3-nook-frame>` wraps the app. The nook overlays it, so nothing in the app makes room. The other drivers are optional: `toast` shows messages beside the nook, `keymap` adds key hints and the shortcut editor, and `search` makes the menu's search the [app search](./?c=%2Fapp-search.md) (or pass `palette` for a [command palette](./?c=%2Fcommand-palette.md)).

The nook's handle is not a Tab stop. The app shell's "More" button opens the same menu while the nook is off. An app without the shell can call `n.openMenu({anchor: button})` from a button of its own, which works with the nook on or off and is how screen-reader users reach the menu.

The frame's `mode` is a cell of `'on'` or `'off'`, and `state` a cell of `{mode, suspended, handle, prefs, position}`, so an app that draws its own navigation can hide it while the nook is on. While focus is in the nook (its handle or one of its surfaces) the [app context flag](./?c=%2Fcommands.md) `nook.focused` holds, for `when` clauses:

```js
const frame = document.querySelector('x3-nook-frame');
const tabs = derive([frame.mode], m => m === 'off'); // show the app's own navigation
ui.bindings.bind({id: 'list.next', keys: 'j', when: not(ui.flags.cell('nook.focused')), run: next});
```

## Options

- **`hint`** (install option): the first-run banner beside the nook that says what it is, with a ✕. It shows until the nook is first opened. `'auto'` (default), `'off'`, or `{text}` for the app's own words. When someone turns the nook on, the banner says instead that navigation and page actions are in the nook now, and how to turn it off.
- **The handle is the person's choice** (`nook.handle`, in the nook options and the preferences screen; the app does not set it): `'small'` (default), a small dot inside the safe area touching its edge (at a corner, where two safe edges meet), in a 44 px target; `'large'`, a round button clipped by the screen edge; `'hidden'`, nothing drawn, and the nook opens by a press and hold where it sits, its keys, holding Alt or the app's `openMenu`. While it is hidden the first-run banner does not show.
- **`tutorial`** (install option) and the `tutorial` attribute: the nook tour (below).
- **Spots.** The nook sits in a corner or at the middle of a long edge. It starts in the bottom corner on the `hand` side (`right` by default, or `left`), and people move it from there. It remembers one spot per orientation.
- **Blocked spots.** Block the spots where the app's own controls would sit under the handle with `blocked-portrait` and `blocked-landscape` (spot names separated by spaces), or the `blockedPositions` property:

  ```html
  <x3-nook-frame blocked-landscape="bottom-center bottom-left bottom-right">
  ```

- **`default="on"`**: the nook starts on for people who haven't chosen. They can still turn it off.
- **`always`**: the nook is always on and nobody can turn it off. Only for an app with no other interface.
- **`swipe-zone`**: on touch, where a press and hold counts. By default it is where a tap opens the nook: the handle and what is within a thumb of it. A number makes it a circle of that radius in px; `off` leaves only the handle. Near the handle, a tap or a hold goes to whichever it is nearer to, each measured against its own size: one squarely on a small control stays the control's, while one near the handle over a row or another large control is the nook's.
- **`app`**: the id its preferences and shortcuts are saved under. It defaults to the `app` given to `install(document, {app})`.

## Quick items

A command or a [preference](./?c=%2Fpreferences.md) with an `icon` and `quick` is a quick item: a shortcut in the row at the top of the menu and in the one a press and hold opens. It also stays in its group, so the groups always list everything. `quick` is `true`, a rank (higher comes first), or `{rank, when}` with `when` a cell over [app context flags](./?c=%2Fcommands.md), so each part of the app gets its own row:

```js
const playing = ui.flags.cell('player.playing'), library = ui.flags.cell('view.library');
ui.commands.register([
  {name: 'player.speed', label: 'Speed', icon: 'speed', group: 'Playback', quick: {rank: 90, when: playing}, run: setSpeed},
  {name: 'library.sort', label: 'Sort', icon: 'sort', group: 'Library', quick: {rank: 90, when: library}, run: sort},
]);
ui.prefs.define({id: 'look.dark', label: 'Dark theme', type: 'toggle', default: false, icon: 'dark', group: 'App', quick: 10});
```

People can pin, unpin and reorder their own quick items; their choice beats the app's ranks. A quick item that needs a value (a preference that is a choice or range, or a command with [params](./?c=%2Fcommands.md)) asks for it in place.

Put the app's actions and destinations in the nook, and only the few preferences people change often.

## Scopes

A scope is a set of commands that lasts as long as a mode, such as a study session. With `takeover: true` its quick items are the only ones while it lasts:

```js
const end = n.scope('study', [
  {name: 'study.again', label: 'Again', icon: 'replay', quick: 1, run: again},
], {takeover: true});
// … when the session ends
end();
```

## The nook tour

The tour is its own import, built on [guided tours](./?c=%2Ftour.md). Add your own steps after the built-in ones; a step's `target` can name a command, a group or a quick slot in the menu:

```js
import {tutorial} from '@3sln/x3/nook/tutorial';

const n = nook.install(ui, {tutorial: tutorial({
  steps: [{id: 'sleep', text: 'The sleep timer stops the book by itself.', target: {command: 'player.sleep'}}],
})});
```

The frame's `tutorial` attribute decides how it starts: `auto` starts it once by itself, `offer` asks once, in a small bubble that points at the handle ("Want a quick tour of the nook?", with **Take the tour** and an ✕ for "Not now", which counts as an answer; it shows in place of the first-run hint), and without the attribute it never starts by itself. The bubble leaves the page usable: it takes no focus and has no backdrop. Screen readers hear its question once. It is the next stop after the handle in tab order, and Escape inside it means "Not now". It follows the handle, stays clear of the middle of a phone screen, and steps aside while a nook surface is open. "Reset nook for this app" asks again. People can always replay it from the nook options, and `frame.tour()` starts it from code.

## Using the nook

- **Tap or click** the handle to open the menu: every item by group, with search.
- **Press and hold** the handle, or just beside it, until the quick items open with a short vibration (where the phone supports it), in a row clear of your finger. Then slide along and let go to run one. Let go without sliding and nothing happens. Move before it opens and it is an ordinary scroll or swipe.
- **Groups** is the first in the row: let go for the menu, or swipe away from the handle to open the groups beside your finger. Slide to one, then inward for its items. An item marked with a small arrow opens its options or its slider the same way. Moving back the way you came cancels.
- The caption names what your finger is on, and the swipe that opens more of it.
- To **move the nook**, tap it, open its options (the gear) and choose **Move nook**, then tap a spot. With a mouse, drag the handle.
- On desktop, **hold Alt** for the numbered quick items, or press **Alt+1** to **Alt+9**. **Alt+arrows** open them as a list, sideways for the quick items and up or down for the groups; arrows move, and **Enter** or **Space** opens a group or runs an item, with Alt still held or not. **Alt+M** opens the menu and **Mod+K** searches. Every nook key can be remapped in the shortcut editor (`?`).
- In the menu, **1** to **9** run the numbered rows while nothing is typed. **Escape** steps back one level (it clears a search, leaves the nook options), then closes.
- A press outside the open nook only closes it: the link or button under it is not activated.

Nothing needs a gesture or a held key: a single tap or click opens the menu, which lists everything.

<deck-demo id="x3-nook-touch" src="/demos/nook-touch.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

<deck-demo id="x3-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

## Gotchas

- While an app's modal dialog or sheet is open, the nook sits under it, inert. A modal in a shadow root other than the frame's needs `ui.layers.observe(root)`.
- Use one `<x3-nook-frame>` per document. Two apps on one origin need different app ids, or they share nook preferences.
- A control flush against the very edge where the dot sits can pad itself with the frame's `--x3-nook-inset-<spot>` property (for example `--x3-nook-inset-bottom-right`). Nothing else needs it.
- The handle trusts the safe area (`--x3-inset-*`, from `env(safe-area-inset-*)`). To emulate or override it, as a demo phone frame does, set `--x3-inset-top`, `-right`, `-bottom` and `-left` on the root.
- To get the touch gestures on a device without a touch screen, such as a kiosk, install with `install(document, {input: 'touch'})`.

See also: [App shell](./?c=%2Fshell.md), [Where actions go](./?c=%2Fwhere-actions-go.md), [Keymap](./?c=%2Fkeymap.md), [Mobile and desktop](./?c=%2Fmobile-desktop.md).

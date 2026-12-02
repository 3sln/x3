---
title: Nook
summary: "<x3ui-nook-frame> and <x3ui-nook-dock> from @3sln/ui/nook: one learnable corner for everything an app can do, opt-in per user and per app, styled by :state() so nothing remounts."
tags: [composition, nook, commands]
slug: nook
---

# Nook

The nook is one button in a bottom corner (or the last cell of the app's bottom bar) that holds everything the app can **do** or **go to**. It is the same in every 3sln app, so people learn it once. It is **opt-in**: off by default unless the app says otherwise, and each person turns it on per app (or everywhere). When it is on, the app hides its own chrome with CSS; when it is off, the app's conventional UI is simply there. Nothing remounts either way.

Nook's items are [commands](./?c=%2Fcommands.md): the toolbar button, the palette row, the shortcut and the nook slot are views of one registration, so state, availability and Undo cannot drift.

<deck-demo id="x3ui-nook" src="/demos/nook.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/nook';

const ui = install(document);
ui.commands.register([
  {name: 'go.library', label: 'Library', icon: 'book', group: 'Go to', quick: 20, run: showLibrary},
  {name: 'player.toggle', label: () => (playing ? 'Pause' : 'Play'), icon: () => (playing ? 'pause' : 'play'), quick: 90, run: toggle},
]);
```
```html
<x3ui-nook-frame app="tomo">
  …the app…
  <nav class="tabbar"><a href="/">Home</a> <a href="/library">Library</a>
    <x3ui-nook-dock label="More"><a href="/more">More</a></x3ui-nook-dock></nav>
</x3ui-nook-frame>
```
```css
x3ui-nook-frame:state(floating) .tabbar { display: none }
```

## The frame

`<x3ui-nook-frame>` wraps the app (a `<slot>`: the app's own elements stay where they are) and provides the nook overlay. One per document; it sets `ui.nook` while connected.

| Attribute | Meaning |
|---|---|
| `app` | The app id: the storage key for this app's nook preferences |
| `default` | `on` makes the nook on for people who have not chosen (default off) |
| `hand` | The default hand, `right` (default) or `left`, until the person picks one |

**States** for the app's CSS: `:state(on)` or `:state(off)`, and while on, `:state(docked)` or `:state(floating)`. Hide chrome with a selector (any depth, any media query), never by re-rendering: `x3ui-nook-frame:state(floating) .toolbar .extra { display: none }`. **Event** `x3ui-nook-change` (bubbles, composed) with `{mode, suspended, prefs}` for apps that must re-render instead.

**On and off is a command.** The frame registers `nook.enabled` (a toggle that stays reachable under app dialogs), so an app's Settings switch is just `<button data-command="nook.enabled">` and the palette lists it too. It also registers `nook.menu` and `nook.options` (unavailable, with a reason, while the nook is off or suspended).

## The dock

`<x3ui-nook-dock>` marks a spot in the app's chrome where the handle can dock (tomo's tab bar, a studio status bar). Its **children are the fallback**: they show whenever the nook is not docked there, and they stay connected the whole time. While docked, the dock shows the nook cell instead: the nook mark and its `label` (default "More"), named by that visible text and described as "Nook". Styling hook: `:state(docked)`. A dock that is `disabled`, or that the app's CSS hides (say at desktop widths), is not offered.

## The handle

- **Mode.** The person's preference is `auto` (docked when the app offers a visible dock, else floating), `docked` or `floating`. There is no hidden mode: turning the nook off serves people who want keys only.
- **Side.** The floating handle sits in the bottom corner of the person's hand, a physical side (right stays right in a right-to-left page).
- **Clear of system gestures.** Its centre is at least 48 px from the side edge and 56 px from the bottom, above the safe area and the app's own bottom chrome (`--x3-app-inset-bottom`). Its hit area grows **inward and upward only**, never toward the edge where Android's back gesture and the iOS home swipe live; the web cannot read how wide those zones are.
- **Insets.** While floating, the nook reserves `--x3-overlay-inset-bottom` (so toasts and mini players sit above it); docked or off, it reserves nothing.
- **Idle.** On devices with a hovering pointer the floating handle fades to 45% while the mouse is more than 160 px away, and comes back on approach, hover or keyboard focus.

Click (or tap, or Enter) opens the menu; right-click, Shift+F10 or the context-menu key opens nook options.

## Quick items

A command is a quick item when it says so: `quick: number` (higher comes first) or `quick: true` (counts as 0), and it has an icon. Ties keep registration order. Priority is never a quick signal.

**Slots are stable.** They are computed from what is registered, not from what is available: an item whose `when` is false keeps its place, dimmed, and says why when picked, so slot N means the same thing every time (blind flicks, Alt+N). On touch the number of slots is set by room (4 at 320 px, 5 at 390, 6 at 430); with a keyboard up to 9. The menu's quick row shows exactly these slots.

Picking a quick item: a `do` runs, a toggle flips, a two-option choice flips; a choice with three or more options, or a range, asks instead of guessing.

## Surfaces

Each loads on first use, so the frame itself stays small.

- **Menu.** A popover above the handle (a bottom sheet on narrow screens): the quick row, then every listed command grouped (groups live because of where the person is come first, nook's own last), with a field to find an action. Unavailable commands stay listed, dimmed, with their reason: this is the annotated "everything", unlike the [palette](./?c=%2Fpalette.md), which hides them. It is a command surface: commands stay available to pick from it and the app's context is frozen while it is open. With `@3sln/ui/search` loaded, a Search button opens it.
- **Nook options.** Nook's own menu, which the app cannot add to: Guide, Keyboard shortcuts (only when `@3sln/ui/keymap` is loaded, the app has bindings and there is a keyboard-class pointer), side, button mode, turn off, and reset for this app.
- **Find and palette.** `ui.nook.open('find')` opens [search](./?c=%2Fsearch.md) when loaded, else the [palette](./?c=%2Fpalette.md), else the menu.

## Touch

On a device with a touch screen the frame loads its touch layer on first use. Every gesture starts on the handle (or the docked cell) and **belongs to it** until the finger lifts ([gesture ownership](./?c=%2Fgesture.md)): nothing under the finger reacts, not even a seek bar the swipe crosses, and the click that follows a swipe is swallowed.

<deck-demo id="x3ui-nook-touch" src="/demos/nook-touch.js"></deck-demo>

| Gesture | Does |
|---|---|
| Tap | The menu (screen readers: double-tap, the same menu; the strip is never required) |
| Hold until the ring fills, then let go | Nook options. Only on release, and only if the finger did not move: moving after the hold is still a swipe |
| Swipe sideways, toward the middle | The quick strip, **above the finger**: icon only, slot 1 nearest the thumb, the slot under the finger lit with its name above. Let go to run it |
| Swipe up, or diagonally | The menu, once the finger has gone 80 px up or flicked |
| Slide back to where you started | Cancels (the origin ring turns red: "Let go to cancel") |
| Rest on a choice or range, then slide up | A choice shows its options above the strip, picked by height; a range shows a scrubber |

- **Sideways or up** is decided once the finger has travelled the lock distance (16 px; the **Swipe sensitivity** item in the menu's Nook group makes it 26 px, gentle, or 10 px, quick), by angle: under 35° from horizontal is sideways.
- **Selection is geometry.** The slot is worked out from how far the finger is from the handle's centre, so a quick blind flick picks the same slot as a slow drag, and slots never move (see Quick items).
- **What release does** follows the item's kind: a `do` runs, a toggle flips, a two-option choice flips. A choice with more options leaves its options up as buttons to tap (nothing changes until you pick). A range does nothing on a plain release; it says how to adjust it.
- **Rest, then slide up** is guarded against the accidental seek a rising thumb arc used to cause. "Up" is measured across the line of the swipe itself, so an arcing sideways swipe never counts as up. The finger must rest 150 ms on the slot first, so sweeping past it never arms it. A range commits only after a deliberate sideways scrub inside the scrubber (higher up is finer), and with [toasts](./?c=%2Ftoast.md) loaded the change comes with Undo. Slide back down to return to the strip.
- **Out of the way of the system.** The strip runs inward from the handle, away from the screen edge where Android's back gesture and iOS's edge swipe live, and it sits 92 px above the touch point so neither the fingertip nor the thumb pad covers it.
- **Haptics.** Where the browser can vibrate (Android), each slot change, a full hold ring and a slide up give a short tick; iOS has no API, so blind use there relies on the geometry.
- **Nothing runs late.** If the nook turns off, re-docks or suspends under a dialog mid-swipe, the gesture is cancelled and its release runs nothing.

With a mouse the same drags work (hold is a long press). Apps that want the gestures on a device without a touch screen (a demo, a kiosk) attach the layer themselves: `ui.nook.use((await import('@3sln/ui/nook/touch')).default)`.

## Under an app's modal

While an app's modal dialog is open (a plain `dialog.showModal()` included) the nook **suspends**: the handle hides, its surfaces close, any gesture in flight is cancelled, its anchors step aside, and none of its keys or gestures act (Escape belongs to the dialog).

A modal that wants the nook registers a **scope** tied to it. While that modal is the top one, the nook mounts inside it (so it is not inert there), floating, with only that scope's items:

```js
import {scope} from '@3sln/ui/nook';
const off = scope(ui, 'reader', [
  {name: 'reader.size', kind: 'choice', label: 'Text size', icon: 'bold', quick: 2, options, value, run},
  {name: 'reader.close', label: 'Close', icon: 'close', quick: 1, run: () => reader.close()},
], {layer: readerDialog});
```

`scope(ui, name, commands, {layer, takeover})` returns a disposer. `{takeover: true}` without a layer makes the scope's quick items the whole strip while it lives (a recording mode, a grading session). `ui.nook.scope(…)` is the same call.

## Anchors

The nook answers the `hints` anchor (the hold-a-modifier overlay from [Keymap](./?c=%2Fkeymap.md) sits beside the handle) and, on narrow screens, `status` (toasts appear beside the thumb that just acted, see [Toasts](./?c=%2Ftoast.md)). It names its own element, so the anchors' inert check skips it under a modal, and it provides nothing while off or suspended.

## Preferences

Stored in `localStorage`, apart from the app's own storage, and synced across tabs:

| Key | Holds |
|---|---|
| `nook:v1:shared` | `hand` (left or right) and an "everywhere" `enabled`: they belong to the person, not the app |
| `nook:v1:app:<app>` | this app's `enabled` and `handle` (auto, docked, floating) |

On or off resolves app, then everywhere, then the frame's `default`. `ui.nook.setPref({enabled, hand, handle}, {everywhere})` writes; `ui.nook.reset()` forgets this app's record. A stored value from another version is ignored (no migration).

## Element API

`ui.nook` (the frame): `mode` (`off`, `docked`, `floating`), `suspended`, `scoped`, `prefs`, `handle` (the element the person reaches it by, or null), `quick()`, `runQuick(i, {source, signal})`, `open(view, {at})` with `menu`, `options`, `find`, `palette`, `keys`, `guide`, `close()`, `toggle(view)`, `setPref()`, `reset()`, `scope()`, `say(message, options)` (a toast, loading `@3sln/ui/toast` on first use).

For the touch and keyboard layers: `interaction()` returns `{signal, end}`, whose signal aborts when the nook changes mode, turns off, suspends or disconnects, so a release after that runs nothing; `use(factory)` attaches a layer whose `handle(el)` wires each handle element. The frame loads its own touch layer when the device has a coarse pointer and its keyboard layer when it has a fine one.

**Disconnect** leaves nothing behind: the commands, anchors, inset, window listeners and `ui.nook` all go, and docks show their children again.

## Not yet

Touch: a switch for the haptic ticks, the first-run hint, and hiding the handle while the on-screen keyboard is up. The keyboard layer (hold Alt for numbered quick items, shortcuts for every nook surface, the sequences overlay, the hands-on guide) builds on this frame next.

## Text and tokens

Chrome text is in the `x3ui.nook` i18n scope (English and Spanish ship). Surfaces use `--x3-surface-float`, `--x3-elevation-float`, `--x3-line`, the radius and motion tokens; nothing nook-specific to theme.

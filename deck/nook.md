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

**On and off is a command.** The frame registers `nook.enabled` (a toggle that stays reachable under app dialogs), so an app's Settings switch is just `<button data-command="nook.enabled">` and the palette lists it too. It also registers `nook.menu` and `nook.options` (unavailable, with a reason, while the nook is off or suspended); their keys come with the keyboard layer (below).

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

## On desktop: the keyboard

With a mouse or trackpad the frame loads its keyboard layer, and with it [`@3sln/ui/keymap`](./?c=%2Fkeymap.md) (the hold controller, the hints overlay, the shortcut editor and this app's saved remaps). Every nook surface has a default key, registered as a command, so the shortcut editor lists it and the person can remap it:

| Surface | Command | Default |
|---|---|---|
| Quick item N | `quick.1` … `quick.9` | Alt+1 … Alt+9 (⌥1 … ⌥9) |
| Everything (the menu) | `nook.menu` | Alt+M (⌥M) |
| Nook options | `nook.options` | Alt+, (⌥,) |
| Find | `nook.find` | Mod+K: [search](./?c=%2Fsearch.md) or the [palette](./?c=%2Fpalette.md) own it when loaded (the palette keeps Mod+Shift+P); without them it opens the menu's field |
| Keyboard shortcuts (the editor) | `nook.keys` | ? |
| Guide | `nook.guide` | Alt+G (⌥G) |

They follow the [keys](./?c=%2Fkeys.md) rules: digits by position (AZERTY and ⌥ work), letters by what the key types, never while typing in a field (shadow-DOM fields included), Space and Enter left to a focused control, and none of them act while the nook is off or suspended under a dialog.

- **Hold Alt (⌥)** for about half a second and the quick items appear beside the nook, **numbered 1 to N from left to right** like the digit row (in a right-to-left page too), unavailable ones dimmed in place, with the app's other Alt shortcuts listed below. Press a digit while holding to run that item; let go and they disappear. A quick tap does nothing (Windows keeps its menu-bar Alt). It is the keymap's hold controller, so Alt+Shift (switching keyboard layouts), Option-click and Alt-drag, VoiceOver's Control+Option, AltGr, Option-typing in a field and Alt+Tab never show it. **Alt+digit** works without the hold.
- **Sequences** (`g d`, `c c`): the keys that can follow appear beside the nook after a short pause, and the sequence then waits for the next key, Escape, a click or a blur, with no timeout, so a slow typist still gets there.
- **The handle with keyboard focus** shows the same numbered strip: a digit picks, ↑ opens the menu, Enter opens it too. Its tooltip names the menu's shortcut and sits beside the handle, clear of the strip.
- **A choice with three or more options, or a range,** picked by key opens the menu and asks there (the options, or the value), instead of guessing.

The nook mounts its own `<x3ui-key-hints>` while it is on, so an app with the nook should not add another. If the app has not called `ui.keymap.load(app)`, the nook loads the remaps saved for its own `app` id.

<deck-demo id="x3ui-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

The demo is a small flashcard app: decks reached by `g 1` … `g 3`, deck verbs as quick items, and a study session that takes the strip over, so Alt+1 … Alt+4 grade (Again, Hard, Good, Easy) once the answer shows.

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

The touch gestures (sideways for the strip above the finger, up for the menu, hold for options, rest then slide up on a choice or range) and the hands-on guide build on this frame next. Inside a modal with a nook scope, Alt+digit and the handle's strip work but holding Alt shows nothing yet (the hold controller never arms under a modal).

## Text and tokens

Chrome text is in the `x3ui.nook` i18n scope (English and Spanish ship). Surfaces use `--x3-surface-float`, `--x3-elevation-float`, `--x3-line`, the radius and motion tokens; nothing nook-specific to theme.

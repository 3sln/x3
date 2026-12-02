---
title: Nook
summary: "@3sln/ui/nook: one learnable corner for everything an app can do. <x3ui-nook-frame> and <x3ui-nook-dock>, quick items, touch gestures, the keyboard layer, the guide, preferences, and recipes for each app."
tags: [composition, nook, commands]
slug: nook
---

# Nook

The nook is one button in a bottom corner, or the last cell of the app's bottom bar, that holds everything the app can **do** or **go to**. It is the same in every 3sln app, so people learn it once:

> Every 3sln app has a nook: a button at the end of the bottom bar, or floating in a bottom corner on your side. Everything the app can do is behind it. Tap or swipe it; on a keyboard, hold Alt.

It is **opt-in**: off unless the app says otherwise, and each person turns it on per app (or everywhere). When it is on, the app hides its own chrome with CSS; when it is off, the app's usual UI is simply there. Nothing remounts either way.

Nook's items are [commands](./?c=%2Fcommands.md): the toolbar button, the palette row, the shortcut and the nook slot are views of one registration, so state, availability and Undo cannot drift. The nook holds the app's verbs, never its settings pages or panels.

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

## The model

Three depths, the same in every app:

| Depth | Touch | Keyboard | Holds |
|---|---|---|---|
| Quick | swipe sideways from the nook | hold Alt (⌥), then a digit, or Alt+digit | the few things done most here, as icons in fixed places |
| Everything | tap, or swipe up | click, or Alt+M | every command, grouped, unavailable ones dimmed with the reason |
| Find | the field at the top of the menu | Mod+K | [search](./?c=%2Fsearch.md) or the [palette](./?c=%2Fpalette.md) when the app loads one |

Nook's **own** menu (hold and let go on touch; right-click, Shift+F10 or Alt+, on desktop) holds the guide and the person's preferences. The app cannot add to it.

## The frame

`<x3ui-nook-frame>` wraps the app (a `<slot>`: the app's own elements stay where they are) and provides the nook. Normally one per document; it sets `ui.nook` while connected. It claims only the `<x3ui-nook-dock>` spots **inside its own subtree** (shadow roots included), so a page that shows several frames (a docs page, say) never has one frame dock into another's spot. Frames in one document still share that window's command registry: the most recently connected one owns `ui.nook` and the nook keys. Give each its own window (an iframe, as the demos below do) when they must be fully apart.

| Attribute | Meaning |
|---|---|
| `app` | The app id its preferences are stored under; default: the id given to [`install(document, {app})`](./?c=%2Finstall.md), else `app`. Set it only to override that one id |
| `default` | `on` makes the nook on for people who have not chosen (default off) |
| `hand` | The default hand, `right` (default) or `left`, until the person picks one |

**States** for the app's CSS: `:state(on)` or `:state(off)`, and while on, `:state(docked)` or `:state(floating)`. Hide chrome with a selector (any depth, any media query), never by re-rendering: `x3ui-nook-frame:state(floating) .toolbar .extra { display: none }`.

**Events** (bubbling, composed): `x3ui-nook-change` with `{mode, suspended, prefs}` whenever the mode, suspension or any preference changes, for apps that must re-render instead; `x3ui-nook-open` with `{view}` when a nook surface opens (`menu`, `options`, `find`, `palette`, `keys`, `guide`, and `quick` when the hold strip shows).

**On and off is a command.** The frame registers `nook.enabled` (a toggle that stays reachable under app dialogs), so an app's Settings switch is `<button data-command="nook.enabled">` and the palette lists it too. It also registers `nook.menu` and `nook.options`, unavailable with a reason while the nook is off or suspended; their keys come with the keyboard layer.

## The dock

`<x3ui-nook-dock>` marks a spot in the app's chrome where the handle can dock (tomo's tab bar, a studio status bar). Its **children are the fallback**: they show whenever the nook is not docked there and stay connected the whole time. While docked, the dock shows the nook cell instead: the nook mark and its `label` (default "More"), named by that visible text and described as "Nook". Styling hook: `:state(docked)`. A dock that is `disabled`, or that the app's CSS hides (say at desktop widths), is not offered.

## The handle

- **Mode.** `auto` (docked when the app offers a visible dock, else floating), `docked` or `floating`. There is no hidden mode: turning the nook off serves people who want the keyboard only (a stored legacy `hidden` reads as `auto`).
- **Side.** The floating handle sits in the bottom corner of the person's hand, a physical side (right stays right in a right-to-left page).
- **Clear of system gestures.** Its centre is at least 48 px from the side edge and 56 px from the bottom, above the safe area and the app's own bottom chrome (`--x3-app-inset-bottom`). Its hit area grows **inward and upward only**, never toward the edge where Android's back gesture and the iOS home swipe live; the web cannot read how wide those zones are, so geometry is the only defence. A floating action button must not sit on the nook's side.
- **Insets.** While floating, the nook reserves `--x3-overlay-inset-bottom` (toasts and mini players sit above it); docked or off, it reserves nothing.
- **Idle.** With a hovering pointer the floating handle fades to 45% while the mouse is more than 160 px away and comes back on approach, hover or keyboard focus.
- **On-screen keyboard.** On touch the floating handle steps aside while the on-screen keyboard is up, so it never covers the field being typed in.

Click (or tap, or Enter) opens the menu; right-click, Shift+F10 or the context-menu key opens nook options.

## Quick items

A command is a quick item when it says so: `quick: number` (higher comes first) or `quick: true` (counts as 0), and it has an icon. Ties keep registration order. Priority is never a quick signal.

**Slots are stable.** They are computed from what is registered, not from what is available: an item whose `when` is false keeps its place, dimmed, and says why when picked, so slot N means the same thing every time (blind flicks, Alt+N). On touch the number of slots is set by room (4 at 320 px, 5 at 390, 6 at 430); with a keyboard up to 9.

Picking a quick item: a `do` runs, a toggle flips, a two-option choice flips; a choice with three or more options, or a range, asks instead of guessing. Two rules people can predict: **acts close, switches stay open**, and **no icon, no strip**. Play/Pause is a `do` with a label that follows state; toggles keep a static label.

## Surfaces

Each loads on first use, so the frame stays small.

- **Menu.** A popover above the handle (a bottom sheet on narrow screens): the quick row, then every listed command grouped (groups live because of where the person is come first, nook's own last), with a field to find an action. Unavailable commands stay listed, dimmed, with their reason: this is the annotated "everything", unlike the palette, which hides them. It is a command surface: commands stay pickable from it and the app's context is frozen while it is open. With search loaded, a Search button opens it.
- **The quick row** shows exactly the strip's slots, in the strip's order and direction: on touch slot 1 sits nearest the thumb (so it reads right to left for a right-handed person), with a keyboard 1 is leftmost like the digit row. Arrow keys, Home and End move along it as drawn; state ticks repaint it in place, so focus survives.
- **Nook options.** Nook's own menu: Guide, Keyboard shortcuts (with [`@3sln/ui/keymap`](./?c=%2Fkeymap.md) loaded, bindings present and a keyboard-class pointer), Side, Button, Swipe sensitivity and Vibration (touch), Hints while holding a key (keyboard), Turn the nook off, and Reset nook for this app.
- **Find and palette.** `ui.nook.open('find')` opens search when loaded, else the palette, else the menu's field.

## The guide and the first-run hint

**The guide** (nook options, Alt+G, or the hint's "Show me") is short and hands-on, and it is different for touch and for a keyboard. It says what the nook is and where it lives, then lists the moves; while it is open the real nook mounts inside it with three practice items (Star, Bell, Speed), and each step ticks as the person actually does it:

| Touch | Keyboard |
|---|---|
| Tap the nook, or swipe up: everything | Click the nook (Alt+M): everything |
| Swipe sideways, slide to an item, let go | Hold Alt: the numbered quick items |
| Swipe to Speed, rest, slide up, pick | Press a number while holding (or Alt+digit) |
| Hold until the ring fills, let go: options | `g` then `s`: a sequence, with its hints |
| | Mod+K: find; `?`: every shortcut; right-click: options |

Shortcuts in the keyboard guide are read from the live keymap, so they follow the platform and the person's remaps. The guide is never started on its own.

**The first-run hint** shows once per app, the first time the nook appears there: one line beside the handle ("This is the nook: tap it for everything here, or swipe it sideways for your quick items"), with **Show me** and **Got it**, and on touch a one-tap **Left-handed?** (or Right-handed?) switch, because the side is the one preference that matters before anything else. It is recorded as shown the moment it appears, and it goes on its buttons, on the first touch of the nook, or when any nook surface opens. It never comes back unless the person resets the nook for the app.

## Touch

On a device with a touch screen the frame loads its touch layer. Every gesture starts on the handle (or the docked cell) and **belongs to it** until the finger lifts ([gesture ownership](./?c=%2Fgesture.md)): nothing under the finger reacts, not even a seek bar the swipe crosses, and the click that follows a swipe is swallowed.

In the phone below, swipe sideways from More for the quick strip and up for everything; tap for the menu, or hold and let go for nook options. Rest on Seek or Speed, then slide up. A mouse drag works the same.

<deck-demo id="x3ui-nook-touch" src="/demos/nook-touch.js"></deck-demo>

| Gesture | Does |
|---|---|
| Tap | The menu (screen readers: double-tap, the same menu; the strip is never required) |
| Hold until the ring fills, then let go | Nook options. Only on release, and only if the finger did not move: moving after the hold is still a swipe |
| Swipe sideways, toward the middle | The quick strip, **above the finger**: icon only, slot 1 nearest the thumb, the slot under the finger lit with its name above. Let go to run it |
| Swipe up, or diagonally | The menu, once the finger has gone 80 px up or flicked |
| Slide back to where you started | Cancels (the origin ring turns red: "Let go to cancel"); so does sliding well past the last slot |
| Rest on a choice or range, then slide up | A choice shows its options above the strip, picked by height; a range shows a scrubber |

- **Sideways or up** is decided once the finger has travelled the lock distance (16 px; the **Swipe sensitivity** preference makes it 26 px, gentle, or 10 px, quick), by angle: under 35° from horizontal is sideways. Up and diagonal go to the menu, the larger and safer target; the strip runs things.
- **Selection is geometry.** The slot is worked out from how far the finger is from the handle's centre (56 px slots, shrinking to 44 to fit; 6 px of hysteresis), so a quick blind flick picks the same slot as a slow drag, and slots never move.
- **What release does** follows the item's kind: a `do` runs, a toggle flips, a two-option choice flips. A choice with more options leaves its options up as buttons to tap (nothing changes until one is picked). A range does nothing on a plain release; it says how to adjust it.
- **Rest, then slide up** is guarded against the accidental seek a rising thumb arc used to cause. "Up" is measured across the line of the swipe itself, so an arcing sideways swipe never counts. The finger must rest 150 ms on the slot first, so sweeping past it never arms it (its little caret lights when armed). A range commits only after a deliberate sideways scrub inside the scrubber (higher up is finer), and with [toasts](./?c=%2Ftoast.md) loaded the change comes with Undo. Slide back down to return to the strip.
- **Out of the way of the system.** The strip runs inward from the handle, away from the screen edge, and sits 92 px above the touch point so neither the fingertip nor the thumb pad covers it. The handle has `touch-action: none` (no scroll or pull-to-refresh from it) and no long-press callout or text selection.
- **No quick items?** A sideways swipe opens the menu on release instead, so no gesture is ever dead.
- **Haptics.** Where the browser can vibrate (Android), each slot change, a full hold ring and a slide up give a short tick, unless the person turns **Vibration** off. iOS has no API, so blind use there relies on the geometry.
- **Nothing runs late.** If the nook turns off, re-docks or suspends under a dialog mid-swipe, the gesture is cancelled and its release runs nothing.

With a mouse the same drags work (hold is a long press). Apps that want the gestures on a device without a touch screen (a demo, a kiosk) attach the layer themselves: `ui.nook.use((await import('@3sln/ui/nook/touch')).default)`.

The thresholds are the concept's and are not yet tuned on real phones; they are claims to test: an arcing thumb never expands Seek, 35° separates sideways from up, the lit slot is never under the thumb, and the docked cell never sits in Android's back zone.

## On desktop: the keyboard

With a mouse or trackpad the frame loads its keyboard layer, and with it [`@3sln/ui/keymap`](./?c=%2Fkeymap.md) (the hold controller, the hints overlay, the shortcut editor and this app's saved remaps). Every nook surface has a default key, registered as a command, so the shortcut editor lists it and the person can remap it:

| Surface | Command | Default |
|---|---|---|
| Quick item N | `quick.1` … `quick.9` | Alt+1 … Alt+9 (⌥1 … ⌥9) |
| Everything (the menu) | `nook.menu` | Alt+M (⌥M) |
| Nook options | `nook.options` | Alt+, (⌥,) |
| Find | `nook.find` | Mod+K: a mounted `<x3ui-search>` or a loaded palette takes it first (the palette keeps Mod+Shift+P); without them it opens the menu's field. Works inside a text field |
| Keyboard shortcuts (the editor) | `nook.keys` | ? |
| Guide | `nook.guide` | Alt+G (⌥G) |

They follow the [keys](./?c=%2Fkeys.md) rules: digits by position (AZERTY and ⌥ work), letters by what the key types, never while typing in a field (shadow-DOM fields included; Find's Mod+K is the one exception), Space and Enter left to a focused control, and none of them act while the nook is off or suspended under a dialog. Every app item is reachable by Find and `?`; "everything has a default key" applies to nook's own surfaces, not to every app command.

- **Hold Alt (⌥)** for about half a second and the quick items appear beside the nook in **one row**, each icon with a small quiet digit under it, **1 to N from left to right** like the digit row (in a right-to-left page too), and its label; unavailable ones dimmed in place. The row never wraps: on a narrow window it shows the slots that fit (Alt+digit still runs the rest). The app's other live Alt shortcuts follow as a quiet list below. Press a digit while holding to run that item; let go and they disappear. A quick tap does nothing (Windows keeps its menu-bar Alt). It is the keymap's hold controller, so Alt+Shift (switching keyboard layouts), Option-click and Alt-drag, VoiceOver's Control+Option, AltGr, Option-typing in a field and Alt+Tab never show it. **Alt+digit** works without the hold. The person can turn these hints off (**Hints while holding a key**); Alt+digit keeps working.
- **Sequences** (`g d`, `c c`): the keys that can follow appear beside the nook after a short pause, and the sequence then waits for the next key, Escape, a click or a blur, with no timeout, so a slow typist still gets there. Conventions across apps: `g x` goes somewhere, `c x` creates.
- **The handle with keyboard focus** shows the same numbered strip: a digit picks, ↑ opens the menu, Enter opens it too. Its tooltip names the menu's shortcut and sits beside the handle, clear of the strip; `aria-keyshortcuts` carries the same keys.
- **A choice with three or more options, or a range,** picked by key opens the menu and asks there (the options, or the value), instead of guessing.

**Alt+digit and the browser.** On Linux (and ChromeOS) the browser may take Alt+1 … 9 to switch tabs. The shortcut editor refuses Alt+digit there for app commands, but never for `quick.1` … `quick.9`: they are Alt+digit by design, so after any remap the person can record Alt+N back (or Reset). On Windows and Mac, Alt+digit is free and any command may take it. Key names in tooltips, menus, the strip and the hints are translated (Shift is Mayús in Spanish).

The nook mounts its own `<x3ui-key-hints>` while it is on, so an app with the nook should not add another. If the app has not called `ui.keymap.load()`, the nook loads the remaps saved for its own `app` id (the same id, unless the frame's attribute overrides it). The shortcut editor it opens lists `quick.N` only for slots that hold an item.

<deck-demo id="x3ui-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

The demo is a small flashcard app in its own iframe (so its nook, keys and commands are its own and the floating handle sits in its corner; click inside it first): decks reached by `g 1` … `g 3`, deck verbs as quick items, and a study session that takes the strip over, so Alt+1 … Alt+4 grade (Again, Hard, Good, Easy) once the answer shows.

## Under an app's modal

While an app's modal dialog is open (a plain `dialog.showModal()` included) the nook **suspends**: the handle hides, its surfaces close, any gesture in flight is cancelled, its anchors step aside, and none of its keys or gestures act (Escape belongs to the dialog). Nook's own dialogs (the guide, the shortcut editor) suspend it the same way but are not closed by that. A frame inside a shadow root watches that root for modals too (`ui.layers.observe`), so an app rendered in a shadow root needs nothing extra; a modal in some other shadow root needs `ui.layers.observe(root)` from the app.

A modal that wants the nook registers a **scope** tied to it. While that modal is closed, the scope's items are left out of the strip and the menu; while it is the top one, the nook mounts inside it (so it is not inert there), floating, with only that scope's items plus nook's own; Alt+digit, the handle's strip and holding Alt all work there:

```js
import {scope} from '@3sln/ui/nook';
const off = scope(ui, 'reader', [
  {name: 'reader.size', kind: 'choice', label: 'Text size', icon: 'bold', quick: 2, options, value, run},
  {name: 'reader.close', label: 'Close', icon: 'close', quick: 1, run: () => reader.close()},
], {layer: readerDialog});
```

`scope(ui, name, commands, {layer, takeover})` returns a disposer: register when the view mounts, dispose when it goes. `{takeover: true}` without a layer makes the scope's quick items the whole strip while it lives (a recording mode, a grading session); mount such a scope only for the mode, or its placeholders take the strip over for good. `ui.nook.scope(…)` is the same call.

## Plugging nook into the apps

Sketches of how each app uses it (the migrations themselves are separate work, per app).

**A shared player.** Storia and tomo get their player verbs from [`mediaCommands`](./?c=%2Fmedia.md) with quick priorities, so the two cannot drift: `mediaCommands(ui, transport, {quick: {toggle: 99, back: 95, forward: 90, seek: 85, rate: 80}, when: 'player.loaded'})`. Before playback starts the strip keeps its slots, dimmed with the reason "Nothing is loaded".

**Tomo** (phone first). The tab bar keeps its nouns (Home, Library, Search, Downloads) and its last cell is a dock labelled "More"; on wide screens, where the rail replaces the tab bar, the dock is hidden by CSS and the nook floats. Routes are `go` commands with `g` sequences, the visible Search tab stays, and contextual verbs use `when`:

```js
for (const [id, label, icon, key] of ROUTES) ui.commands.register({name: `go.${id}`, label, icon, group: 'Go to', keys: [`G ${key}`], href: `/${id}`, current: () => route === id});
ui.commands.register({name: 'book.download', label: 'Download for offline', icon: 'download', when: 'book.selected', run: download});
ui.search.provide({id: 'books', label: 'Books', search: (q, o) => library.search(q, o)}); // Find
```

**Storia** (player, reader, console, discover; one origin, so the shared preferences really are shared). The player preset as above; the reader is a modal with a scope (text size, reader theme, play, close), so the quick controls stay reachable inside it, and a confirm dialog with no scope simply suspends the nook. The console's wizard steps are `go` commands in a scope mounted with the wizard; discover keeps its visible search field.

**Donki** (desktop first; what the desktop demo runs). Decks are `go` commands on `g 1` … `g 9` (a search source dedupes against them by `href` or `dedupe`), deck verbs (study, add card) are quick items, and a study session is a takeover scope whose strip is the grade bar: dimmed until the answer shows, so a thumb grades from the corner on a phone and Alt+1 … 4 grade on a keyboard. Editor fields in shadow roots never fire single-key shortcuts, and Alt+Shift (switching between Japanese and English input) never shows the strip.

**Plume Studio.** Docked in the status bar on desktop (no floating circle over the editor's corner). Workspaces on `g` sequences, undo and redo, the manuscript tools in a scope for the writing view, and **recording as its own takeover scope** (stop, mark in, mark out, retake), mounted only while a take records. Alt-drag and Option-click in the timeline never show the strip. The studio's hand-written shortcut sheet becomes `?` and its own nook plumbing (blocking, insets, the Escape chain) goes to the frame and [layers](./?c=%2Fplace-layers.md).

## Preferences

Stored in `localStorage` under @3sln/ui's one key scheme ([install](./?c=%2Finstall.md)), apart from the app's own storage, synced across tabs, and never trusted: a stored value from another version or of the wrong shape is ignored (no migration).

| Key | Holds |
|---|---|
| `x3ui:v1:shared:nook` | what belongs to the person, for every 3sln app on this origin: `hand` (left or right), an "everywhere" `enabled`, `sensitivity` (gentle, normal, quick), `haptics` (vibration, default on) and `holdHints` (unset until chosen: the app's keymap setting stands) |
| `x3ui:v1:app:<app>:nook` | this app's `enabled`, `handle` (auto, docked, floating) and `hinted` (the first-run hint was shown) |

On or off resolves app, then everywhere, then the frame's `default`. `ui.nook.setPref(patch, {everywhere})` writes (`everywhere` sends `enabled` to the shared record); `ui.nook.reset()` forgets this app's record (on or off, the button, the hint) and keeps the shared one. Apps on different origins cannot share; there is no export or import.

## Accessibility

- **Nothing needs a gesture or a held key.** A tap or Enter opens the menu, which lists every command with its state and reason; the strip, the hold strip and the gestures are shortcuts to the same commands. Screen readers get the menu on a double-tap; the touch layer and the hold strip are `aria-hidden` and never take focus.
- **Names.** The handle is a button named "Nook" with `aria-haspopup` and `aria-expanded`; a docked cell is named by its visible label and described as "Nook"; the quick row is a labelled toolbar of buttons with `aria-pressed` for toggles; menu groups are labelled groups; shortcuts go in `aria-keyshortcuts`, not the name.
- **Keyboard.** Tab reaches the handle; the numbered strip shows on focus so digits and arrows work without holding a modifier (Sticky Keys and motor-impaired users).
- **Motion and contrast.** Animations follow the reduced-motion scale; forced-colours mode draws borders on the handle and the floating cards. Text scales with the page.
- **Undo** for every range committed from the strip (with toasts loaded). Nothing runs after the nook is turned off or suspended mid-gesture.
- **The hint and guide** are text with real buttons; the guide announces each step as it is done.

## Customising

- **Hide chrome by state**, never by re-rendering (see The frame). Reserve the app's own bottom chrome in `--x3-app-inset-bottom`.
- **Theme** with the usual tokens: surfaces use `--x3-surface-float`, `--x3-elevation-float`, `--x3-line`, the accent, radius and motion tokens. There is nothing nook-specific to theme; the handle is exposed as `::part(handle)` and a dock cell as `::part(cell)`.
- **The mark.** Define a `nook` icon before importing `@3sln/ui/nook` (`ui.icons.define('nook', …)`) to draw your own.
- **Text.** Chrome text is in the `x3ui.nook` i18n scope (English and Spanish ship); add a catalogue for that scope to translate or reword it.
- **Layers.** `ui.nook.use(factory)` attaches a layer of your own: `factory(nook)` returns `{handle(el) -> cleanup, dispose()}`; `handle` is called for the floating handle and every dock cell. A layer that handles a click itself calls `preventDefault()` on it so the frame does not also open the menu; gestures and held keys take `ui.nook.interaction()`.

## Anchors

The nook answers the `hints` anchor (the hold-a-modifier overlay from [Keymap](./?c=%2Fkeymap.md) sits beside the handle) and, on narrow screens, `status` (toasts appear beside the thumb that just acted, see [Toasts](./?c=%2Ftoast.md)). It names its own element, so the anchors' inert check skips it under a modal, and it provides nothing while off or suspended.

## Element API

`ui.nook` (the frame): `mode` (`off`, `docked`, `floating`), `suspended`, `scoped`, `prefs`, `handle` (the element the person reaches it by, or null), `root` (the shadow root its overlay lives in), `quick()`, `runQuick(i, {source, signal})`, `open(view, {at})` with `menu`, `options`, `find`, `palette`, `keys`, `guide`, `close()`, `toggle(view)`, `setPref()`, `reset()`, `scope()`, `say(message, options)` (a toast, loading `@3sln/ui/toast` on first use), `t(text)` (nook chrome text).

For layers: `interaction()` returns `{signal, end}`, whose signal aborts when the nook changes mode, turns off, suspends or disconnects, so a release after that runs nothing; `use(factory)` (see Customising). The frame loads its own touch layer when the device has a coarse pointer and its keyboard layer when it has a fine one.

Module exports: `scope`, `readPrefs`, `writePrefs`, `resetPrefs`, `SHARED`, `appKey` (DOM-free), and `quickSlots`, `menuGroups`, `capFor`, `isQuick` (the DOM-free model, for tests and tools).

**Disconnect** leaves nothing behind: the commands, anchors, inset, window listeners and `ui.nook` all go, and docks show their children again.

## Sizes

The frame and dock are about 6.4 KB (gzipped, core not counted). Everything else loads on first use: the menu (2.7), nook options (1.6), the guide and hint (3.0), the touch layer (5.4, touch devices only) and the keyboard layer (4.2, plus the keymap composition).

## Not yet

Real-phone tuning of the touch thresholds, and WebKit. Landscape phones: a five-option column can reach the top edge at 390 px of height. The floating handle's side footprint is not yet published as an inline inset for mini players that sit beside it.

---
title: Nook
summary: "@3sln/ui/nook: one button, the same in every 3sln app, that holds everything the app can do or go to."
tags: [composition, nook, commands]
slug: nook
---

# Nook

The nook is a navigation and actions surface that people learn once and use in every 3sln app. It is one button, either the last cell of the app's bottom bar or floating in the bottom corner on the person's side. Everything the app can **do** or **go to** is behind it.

The nook is **opt-in**. It is off unless the app turns it on by default, and each person can turn it on or off in each app. When it is on, the app hides its own chrome with CSS.

<deck-demo id="x3ui-nook" src="/demos/nook.js"></deck-demo>

## Using the nook

The nook has three depths, the same in every app:

| Depth | Touch | Mouse | Keyboard | Holds |
|---|---|---|---|---|
| Quick | swipe sideways from the nook | click the nook, then the menu's top row | hold Alt (⌥), then a digit, or Alt+digit | the few things done most here, as icons in fixed places |
| Everything | tap, or swipe up | click the nook | Alt+M | every command, grouped; unavailable ones dimmed with the reason |
| Find | the field at the top of the menu | the field at the top of the menu | Mod+K | [search](./?c=%2Fsearch.md), or the [palette](./?c=%2Fpalette.md), when nook is given one |

**Nook options** is the nook's own menu: the guide and the nook's preferences for this app. Open it by holding and letting go on touch, or with right-click, Shift+F10 or Alt+, on desktop. Apps cannot add to it. Side, Button and Swipe sensitivity are groups of radio items, one checked in each; Vibration and Hints while holding a key are checkbox items. Escape or ← in the Side or Button list closes just that list, with focus back on its row; a second Escape closes the menu and returns focus to the nook. On a tablet the touch popover has a Close button, as the phone sheet does; a menu opened with a finger or the mouse shows no focus ring until a key is pressed.

**The menu's top row** repeats the quick items as buttons, slot 1 nearest the thumb on touch and leftmost with a pointer. The buttons shrink to fit (down to 44 px) and wrap to a second row if they must, so every quick item is there and none is cut off. Closing the menu, by Escape or by picking a row, puts focus back where it was: on the nook if that had it, otherwise on the element it left.

**Quick items keep their places.** Slot 3 is always the same item, even when that item can't run right now. It stays in place, dimmed, and says why when picked. Touch screens show 4 to 6 slots depending on width (4 at 320 px, 5 at 390 px, 6 at 430 px and on tablets, which never show more than 6); with a keyboard there are up to 9. A strip only shows the slots that fit between the nook and the far edge of the screen at 44 px each; the rest are in the menu.

**What picking a quick item does:** a plain action runs, a toggle flips, and a two-option choice flips. A choice with three or more options, a range (like a seek position) or a command with [parameters](./?c=%2Fcommands.md) asks instead of guessing, in the most direct way for the input: the options in place of the strip, options that follow the finger, the hold-Alt row, a small panel, or the menu's field. The [fields](./?c=%2Ffields.md) resolver picks which, and the [nook lab](./?c=%2Fnook-lab.md) shows every case. Actions close the nook; switches keep it open.

### On touch

Every gesture starts on the nook and belongs to it until the finger lifts. Nothing underneath reacts, not even a seek bar the swipe crosses.

Try it in the phone below, an audiobook app with the nook docked in its tab bar. Its width toggle (320, 390, 430) shows the 4, 5 and 6 slot cases. A mouse drag works the same way.

<deck-demo id="x3ui-nook-touch" src="/demos/nook-touch.js"></deck-demo>

| Gesture | Does |
|---|---|
| Tap | Opens the menu. Screen readers: double-tap opens the same menu |
| Swipe sideways, toward the middle of the screen | Shows the quick strip **above your finger**: icons only, slot 1 nearest your thumb. The slot under your finger lights up with its name. Let go to run it |
| Swipe up, or diagonally | Ready once your finger has gone 80 px up (the pill reads "Let go to open the menu"); the menu opens when you let go. A quick flick up opens it too |
| Hold until the ring fills, then let go without moving | Opens nook options. Moving after the hold is still a swipe |
| Slide back to where you started | Cancels (the ring turns red: "Let go to cancel"). Sliding past the end of the strip by more than half a slot also cancels, and so does going on to the screen edge when the strip ends close to it |
| Let go on a choice, range or command with parameters | A few options replace the strip, as buttons to tap, with Back on your thumb's side (they wrap to a second row when the screen is narrow; more than two rows open the menu instead); a range gets − and + around a slider. Several parameters open a small panel above the nook with Run on your thumb's side. Many options or typed values open the menu, asking in its field |
| Rest on a choice or range, then slide up | Its options appear above your finger and away from your thumb. Keep sliding up to move through them and let go to pick. A range shows its value above your finger: up is more, down is less |

Details you can feel:

- **Sideways or up** is decided after the finger moves 16 px, by angle: less than 35° from horizontal is sideways. The **Swipe sensitivity** option changes that distance to 26 px (gentle) or 10 px (quick).
- **The slot depends only on distance** from the nook (56 px slots, shrinking to 44 px to fit), so a fast blind flick picks the same slot as a slow drag.
- **The strip sits 92 px above your finger** and runs inward, away from the screen edge, so your thumb never covers it. It rises with your finger, so the gap stays; the strip, its captions, the magnified option or value and the cancel cue always stay inside the screen and its safe areas, and a value that can't fit above your finger moves beside it.
- **A short drag is not a tap.** A drag that moves past 10 px but never becomes a swipe (down, outward, or back to where you started) does nothing; only a tap opens the menu.
- **A swipe that starts with a small upward drift** and then clearly goes sideways (under 35° from horizontal) before it is 80 px up becomes the strip.
- **Past the end of the strip** the "Let go to cancel" cue follows your finger and the strip dims. The strip's own end is what counts: more than half a slot beyond it cancels, however close the strip ends to the screen edge.
- **Sliding up from a slot.** Rest 150 ms on the slot first; sweeping past doesn't arm it (a small caret lights when it's armed), and slide up 60 px. Nothing is ever under your fingertip: the options sit above it and to the side, 36 px apart at the least (near the top of the screen they slide down beside your finger rather than overlap), and the one you are on shows magnified above your finger. What you pick depends only on how far you have slid since they appeared (36 px per option), so a short or long first slide picks the same way. Back to where they appeared, or far off to the side, says "Let go to cancel". Slide back down to return to the strip. A changed range comes with Undo when nook has the [toast](./?c=%2Ftoast.md) driver. Items without a drag form (several parameters, typed values) say "Let go to choose" and open their tap form.
- **No quick items?** A sideways swipe opens the menu on release instead.
- **Vibration.** On Android, slot and option changes, a full hold ring and a slide up give a short tick, unless **Vibration** is off in nook options. iOS browsers can't vibrate.
- **Interrupted gestures run nothing.** If the nook turns off, moves, the screen rotates or resizes, or a dialog opens mid-swipe, letting go does nothing.
- **No tooltip** appears on the nook during or after a touch gesture; holding it is how you get its options.
- The floating nook stays clear of the system's edge gestures, and steps aside while the on-screen keyboard is up.

### On desktop

- **Hold Alt (⌥)** for about half a second. The quick items appear beside the nook in one row, numbered **1 to N from left to right** like the digit row, each with its label. Press a digit while holding to run that item (a quick item you gave another key shows that key in place of its digit). Let go and the row disappears. The app's other Alt shortcuts are listed quietly below.
- **Alt+digit** runs a quick item without waiting for the hold.
- A quick tap of Alt does nothing, and Alt doesn't show the row when used for something else: Alt+Shift (switching keyboard layout), Option-click, Alt-drag, VoiceOver's Control+Option, AltGr, typing with Option in a field, or Alt+Tab.
- On a narrow window the row shows the slots that fit; Alt+digit still runs the rest.
- **Sequences** such as `g d`: after a short pause, the keys that can follow appear beside the nook. The sequence waits for the next key, Escape, a click or a blur, with no timeout. By convention `g x` goes somewhere and `c x` creates something.
- **When the nook button has keyboard focus**, the numbered strip shows: a digit picks, ↑ or Enter opens the menu. The button's tooltip stays away while the strip or a value row shows, for a mouse hover too.
- **A quick item that asks, picked by key** (Alt+digit, or a digit on the focused nook button), answers in the same row. A choice turns the row into its options, numbered 1 to n, the current one marked: press a digit to pick; let go of Alt or press Escape to pick nothing. A range turns it into its value (with an Alt badge in the header only when the row was opened with Alt held): ← → step it (Shift for ×10, Home and End for the ends); let go of Alt (or press Enter) to set it, Escape to leave it as it was. Screen readers hear the options or value. A choice with more than nine options, a typed value or several parameters opens a panel at the nook (Tab between fields, Enter runs, Escape closes) or the menu's field.
- **Hints while holding a key** (in nook options) turns the hold row and sequence hints off. Alt+digit keeps working.

Every nook surface has a shortcut, and the person can remap any of them in the shortcut editor (`?`):

| Surface | Command | Default |
|---|---|---|
| Quick item N | `quick.1` … `quick.9` | Alt+1 … Alt+9 (⌥1 … ⌥9). The editor lists the slots that hold an item |
| Everything (the menu) | `nook.menu` | Alt+M (⌥M) |
| Nook options | `nook.options` | Alt+, (⌥,) |
| Find | `nook.find` | Mod+K. Works inside a text field |
| Keyboard shortcuts (the editor) | `nook.keys` | ? |
| Guide | `nook.guide` | Alt+G (⌥G) |

Mod+K goes to a mounted `<x3ui-search>` or an installed palette first (the palette also keeps Mod+Shift+P); without either, it opens the menu's find field.

These keys follow the [keys](./?c=%2Fkeys.md) rules: digits match by key position (so AZERTY and ⌥ work), letters match by what the key types, and none fire while typing in a field (Mod+K is the exception) or while the nook is off or a dialog is open.

On Linux and ChromeOS the browser may take Alt+1 … 9 to switch tabs. The shortcut editor there won't assign Alt+digit to app commands, but always lets the person record Alt+N back onto `quick.1` … `quick.9`.

The docked nook has the same hover tooltip as the floating button (its name and the shortcut). A message about why a quick item is unavailable appears beside the nook; picking a dimmed item in the open menu shows the reason under the quick row instead.

The demo below is a flashcard app with the nook docked in its status bar, in a 704 px wide window (scaled down in a narrower pane, so the desktop menus show). Click inside it first: it is its own page. Mouse users can do everything with clicks: the nook's menu has the quick items in its top row, and a study session has a **Show answer** button.

<deck-demo id="x3ui-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

### Guide and first-run hint

**The first time the nook appears in an app**, a one-line hint shows beside it with **Show me** and **Got it**. On touch it reads "This is the nook: tap it for everything here, or swipe it sideways for your quick items" and, while the nook floats, a one-tap **Left-handed?** (or **Right-handed?**) switch (the side only moves a floating button, so the hint does not offer it when the nook is in the bar); with a mouse and keyboard it reads "This is the nook: click it for everything here, or hold Alt for your quick items." The hint goes away when a button is pressed, the nook is touched, or any nook surface opens. It is remembered as shown once it has been seen (dismissed, or on screen for two seconds: a page scrolled out of view or a hidden tab has not shown it), so a page that goes away at once shows it again, and it does not come back unless the person resets the nook for that app.

**The guide** (nook options, Alt+G, or **Show me**) is short and hands-on, with separate versions for touch and keyboard. It opens at its heading. The keyboard version says that with a mouse clicking is enough: the steps that need a key are optional, and clicking an item in the menu's top row ticks a step of its own. The guide's title is a heading, and its text keeps clear of the practice nook's corner. The steps scroll inside the dialog while the practice nook stays in that corner. A practice nook with three items (Star, Bell, Speed) runs inside it, and each step ticks off as the person does it. Shortcuts shown in the keyboard guide come from the live keymap, so they match the platform and any remaps.

### Nook options

Guide; Keyboard shortcuts (when nook has the [keymap](./?c=%2Fkeymap.md) driver and there is a keyboard-class pointer); Quick items; Side; Button (Auto, In the bar, Floating); Swipe sensitivity and Vibration (touch); Hints while holding a key (keyboard); Turn the nook off; Reset nook for this app.

**Quick items** lets the person choose which commands fill the quick slots and in what order: move up, move down, remove, add any listed command with an icon, or go back to **Automatic** (the app's `quick` order). The same editor appears in the app's settings screen.

## Adding the nook to an app

Install the nook, wrap the app in `<x3ui-nook-frame>`, register [commands](./?c=%2Fcommands.md), and hide the chrome the nook replaces with CSS.

```js
import {install} from '@3sln/ui';
import * as uiFlags from '@3sln/ui/ui-flags';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import * as km from '@3sln/ui/keymap';
import * as appSearch from '@3sln/ui/search';
import * as fields from '@3sln/ui/fields';
import * as settings from '@3sln/ui/settings';
import {cell, derive} from '@3sln/dodo/reactive';

const ui = install(document);
const playing = cell(false); // the app's own state
const flags = uiFlags.install(ui);
const kb = keys.install(ui);
const cmd = commands.install(ui, {keys: kb, flags});
const search = appSearch.install(ui, {commands: cmd});
const prefs = settings.install(ui, {fields: fields.install(ui), commands: cmd});
const n = nook.install(ui, {commands: cmd, settings: prefs, toast: toast.install(ui), keymap: km.install(ui, {keys: kb}), search});
cmd.register([
  {name: 'go.library', label: 'Library', icon: 'book', group: 'Go to', quick: 20, run: showLibrary},
  {name: 'player.toggle', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), quick: 90, run: toggle},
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

`nook.install(ui, options)` defines `<x3ui-nook-frame>` and `<x3ui-nook-dock>` and returns the nook driver. Each option is another driver. `commands` and `settings` are required: the nook shows and runs the commands (using `cmd.keys` and `cmd.flags` for shortcuts and conditions), and keeps its own options as settings. The rest are optional:

| Option | What nook does with it | Without it |
|---|---|---|
| `commands` | Everything the nook shows and runs | Required |
| `settings` | Nook's options, stored per app; install it with the same `commands` so `nook.enabled` and `nook.sensitivity` are commands | Required |
| `toast` | Messages beside the nook: why a slot is unavailable, Undo after a range committed from the strip | No message |
| `keymap` | The hold strip, sequence hints beside the nook, the shortcuts editor, the user's saved remaps | Nook's keys still work; no hints or editor |
| `search` | Find opens it | Find opens the palette, else the menu's field |
| `palette` | Find (without search) opens it | Find opens the menu's field |

Nook items are commands, so they share state and availability with toolbar buttons, palette rows and shortcuts. Put the app's actions and destinations in the nook, not its settings pages or panels.

### `<x3ui-nook-frame>`

Wraps the app (its content is slotted, so the app's elements stay where they are) and provides the nook. Use one per document; while connected it is the driver's `frame`.

| Attribute | Meaning |
|---|---|
| `app` | The id the nook loads saved shortcuts for. Default: the id given to [`install(document, {app})`](./?c=%2Finstall.md), else `app` |
| `default` | `on` turns the nook on for people who haven't chosen (the default of `nook.enabled`). Default off |
| `hand` | The default side, `right` (default) or `left`, until the person picks one (the default of `nook.hand`) |

**States** for the app's CSS: `:state(on)` or `:state(off)`, and while on, `:state(docked)` or `:state(floating)`. Hide chrome with selectors, not by re-rendering: `x3ui-nook-frame:state(floating) .toolbar .extra { display: none }`.

**Events** (bubbling, composed):

| Event | Detail | Fires when |
|---|---|---|
| `x3ui-nook-change` | `{mode, suspended, prefs}` | the mode, suspension or any preference changes |
| `x3ui-nook-open` | `{view}` | a surface opens: `menu`, `options`, `find`, `palette`, `keys`, `guide`, or `quick` when the hold row shows |

**Commands it registers.** `nook.enabled` is a toggle setting that stays reachable under app dialogs, so a Settings switch is a `<button data-command="nook.enabled">`, and the palette lists it too. `nook.menu` and `nook.options` are unavailable, with a reason, while the nook is off or suspended.

A frame only docks into `<x3ui-nook-dock>` elements inside its own subtree (shadow roots included). Frames in one document still share one command registry, and the most recently connected frame is the driver's `frame` and owns the nook keys. Put each frame in its own iframe if they must be fully separate.

### `<x3ui-nook-dock>`

Marks a spot in the app's chrome where the nook can dock, such as the last cell of a tab bar or a status bar.

- Its children are the fallback: they show whenever the nook isn't docked there, and stay connected the whole time.
- While docked, it shows the nook cell: the nook mark and its `label` (default "More"). The cell is named by that label and described as "Nook".
- A dock that is `disabled`, or hidden by the app's CSS (say at desktop widths), isn't used.
- Styling hook: `:state(docked)`.

### Placement

- Button mode is the person's choice: `auto` (docked when the app shows a visible dock, else floating), `docked` or `floating`. A dock the app hides while the nook floats (the `:state(floating)` rule below) still counts as a dock: Auto returns to the bar and **In the bar** stays on offer, also after a reload. Only a dock hidden for another reason (a media query, `disabled`) is unavailable.
- Side (left or right) places the floating button. In the bar the button sits where the dock is, so Side changes nothing there.
- The floating button sits in the bottom corner of the person's hand. It's a physical side: right stays right on a right-to-left page.
- Its centre is at least 48 px from the side edge and 56 px from the bottom, above the safe area and the app's own bottom chrome. Its hit area grows inward and upward only, away from the system back and home gestures. Don't put a floating action button on the nook's side.
- Set `--x3-app-inset-bottom` to the height of the app's own bottom chrome (a mini player, a transport bar) while the nook floats, so the nook sits above it and never covers its readouts or seek bar: `x3ui-nook-frame:state(floating) { --x3-app-inset-bottom: 68px; }`. While floating, the nook reserves `--x3-overlay-inset-bottom`, so toasts and mini players sit above it. Docked or off, it reserves nothing.
- With a mouse, the floating button fades to 45% while the pointer is more than 160 px away, and returns on approach, hover or focus.

### Quick items

A command is a quick item when it has an `icon` and sets `quick`: a number (higher comes first) or `true` (counts as 0). Ties keep registration order. A command without an icon is never a quick item.

Slots are worked out from what is registered, not from what is currently available. Use `when` for context: an item whose `when` does not hold keeps its slot, dimmed, with its reason.

For an action whose label follows state, like Play/Pause, use a plain action (`do`) with a function label. Toggles keep a fixed label.

### Dialogs and scopes

While an app's modal dialog is open (including a plain `dialog.showModal()`), the nook **suspends**: the button hides, its surfaces close, any gesture in progress is cancelled, and its keys and gestures do nothing. Escape belongs to the dialog. The nook's own dialogs (the guide, the shortcut editor) suspend it the same way.

A frame inside a shadow root watches that root for modals. A modal in some other shadow root needs `ui.layers.observe(root)` from the app.

To keep the nook available inside a modal, register a **scope** tied to it:

```js
const off = n.scope('reader', [
  {name: 'reader.size', kind: 'choice', label: 'Text size', icon: 'bold', quick: 2, options, value, run},
  {name: 'reader.close', label: 'Close', icon: 'close', quick: 1, run: () => reader.close()},
], {layer: readerDialog});
```

`n.scope(name, commands, {layer, takeover})` returns a disposer. Register when the view mounts and dispose when it goes. The frame's `scope(…)` is the same call.

- **With `layer`**: while that modal is closed, the scope's commands are unavailable everywhere (strip, menu, palette, keys). While it is the top layer, the nook floats inside it with only the scope's items plus its own. Alt+digit, the focused-button strip and holding Alt all work there.
- **With `takeover: true`** (no layer): the scope's quick items become the whole strip while the scope exists. Use it for a mode such as recording or a study session, and dispose it when the mode ends, or its slots hold the strip indefinitely.

### Example: a media player

The [media](./?c=%2Fmedia.md) driver's `commands()` registers player verbs with quick priorities, so every player app gets the same strip:

```js
player.commands(transport, {quick: {toggle: 99, back: 95, forward: 90, seek: 85, rate: 80}, when: flags.cell('player.visible')});
```

Before playback starts, the strip keeps its slots, dimmed with the reason "Nothing is loaded".

### Example: routes and search

Register destinations as `go` commands with `g` sequences, contextual actions with `when`, and a search source for Find:

```js
for (const [id, label, icon, key] of ROUTES) cmd.register({name: `go.${id}`, label, icon, group: 'Go to', keys: [`G ${key}`], href: `/${id}`, current: derive([route], r => r === id)});
cmd.register({name: 'book.download', label: 'Download for offline', icon: 'download', when: flags.cell('book.selected'), run: download});
search.provide({id: 'books', label: 'Books', search: (q, o) => library.search(q, o)});
```

### Keyboard layer and keymap

With a mouse or trackpad the frame loads its keyboard layer. Given the [keymap](./?c=%2Fkeymap.md) driver, the nook mounts its own `<x3ui-key-hints>` while on, so don't add another. If the app hasn't called `keymap.load()`, the nook loads the remaps saved for its `app` id. The shortcut editor lists `quick.N` only for slots that hold an item.

On a touch device the frame loads its touch layer. To get the touch gestures on a device without a touch screen (a demo, a kiosk), attach the layer yourself:

```js
n.frame.use((await import('@3sln/ui/nook/touch')).default);
```

### Preferences

Nook's preferences are [settings](./?c=%2Fsettings.md) in the group "Nook", so they appear in the app's settings screen and search, follow other tabs, and are stored where the settings driver stores local settings, under the app id the settings driver was given (`install(document, {app})`, or its own `app` option); two apps on one origin need different ids, and the frame's `app` attribute only names its saved shortcuts:

| Setting | Holds |
|---|---|
| `nook.enabled` | on or off; the frame's `default` until the person chooses |
| `nook.hand` | `left` or `right`; the frame's `hand` until the person chooses |
| `nook.handle` | `auto`, `docked` or `floating` |
| `nook.quick` | the person's quick items in order, or `null` for the app's order |
| `nook.sensitivity` | swipe sensitivity: `gentle`, `normal` (default) or `quick`; touch only |
| `nook.haptics` | vibration on touch (default on); touch only |
| `nook.holdHints` | hints while holding a key; with the keymap driver and a keyboard |
| `nook.hinted` | the first-run hint was shown (not listed) |

`n.frame.setPref(patch)` sets several (`{hand: 'left'}`); `n.frame.reset()` puts every nook setting back to its default. A touch layer attached on a device without a touch screen adds the two touch settings.

## Accessibility

- Nothing needs a gesture or a held key. Tap or Enter opens the menu, which lists every command with its state and reason. The strips and gestures are shortcuts to the same commands. The touch layer and hold row are `aria-hidden` and never take focus.
- The button is named "Nook", with `aria-haspopup` and `aria-expanded` (`false` from the start, `true` while the menu is open). A docked cell is named by its label and described as "Nook". The quick row is a labelled toolbar of buttons, with `aria-pressed` on toggles. Menu groups are labelled groups. Shortcuts go in `aria-keyshortcuts`.
- The quick row is one Tab stop; arrow keys, Home and End move along it as drawn. On touch slot 1 is nearest the thumb; with a keyboard slot 1 is leftmost.
- The guide announces each step as it's done.
- **During a touch gesture** a polite status message says what letting go would do: the slot under the finger (and "Unavailable: reason"), the option or value while sliding up (settled for a moment first, so sweeping is not a stream), "Let go to cancel", "Let go to open the menu", and "Let go for nook options" when the hold ring is full. Everything a gesture can do is also in the menu, whose quick row marks an unavailable command `aria-disabled` with its reason as the description, and the menu sheet has a Close button. Quick items and Nook options (both in the menu) reach the same commands and settings without a gesture.
- Forced colours keep the strip's boundary and selection (Highlight) and the range track; reduced motion drops the slot and option scale; the hold ring stays at 3:1 contrast while it grows; options and panel controls are at least 44 px.
- Every fast path has a plain one: an item that asks opens its options as buttons, a panel of labelled fields, or the menu's field, from a tap, Enter or a click. The hold-Alt row announces its options or value through a status message, and the panel and option strips take focus (arrows move between options, Tab between fields, Enter picks or runs, Escape closes).

## Customising

- Theme with the shared tokens (`--x3-surface-float`, `--x3-elevation-float`, `--x3-line`, accent, radius and motion tokens). Parts: `::part(handle)` for the button, `::part(cell)` for a dock cell.
- For your own mark, define a `nook` icon with `ui.icons.define('nook', …)` before installing the nook.
- Chrome text is in the `x3ui.nook` i18n scope (English and Spanish included). Add a catalogue for that scope to translate or reword it.
- `frame.use(factory)` attaches a layer: `factory(nook)` returns `{handle(el) -> cleanup, dispose()}`, and `handle` is called for the floating button and every dock cell. A layer that handles a click itself calls `preventDefault()` so the frame doesn't also open the menu. Gestures and held keys should use `frame.interaction()`.

## Reference

### The nook driver

| Member | Description |
|---|---|
| `frame` | the connected `<x3ui-nook-frame>` that owns the nook keys, or null |
| `scope(name, commands, {layer, takeover})` | a nook scope (see Dialogs and scopes); returns a disposer |
| `drivers` | the drivers it was installed with: `{commands, settings, toast, keymap, palette, search}` |
| `settingDefs` | nook's setting definitions by preference name |
| `css.frame` | the frame's stylesheet (the frame adopts it itself) |
| `dispose()` | stops every frame; frames connected later stay inert until the nook is installed again |

### `<x3ui-nook-frame>` members

| Member | Description |
|---|---|
| `mode` | `off`, `docked` or `floating` |
| `suspended` | true under an app modal |
| `state` | a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) of `{mode, suspended, handle, prefs}` (`handle`: whether there is one); commands that depend on the nook follow it |
| `scoped` | the scope whose modal is on top, or null |
| `prefs` | the resolved preferences |
| `handle` | the element the person reaches the nook by, or null |
| `root` | the shadow root the nook's overlay lives in |
| `quick()` | the current quick slots |
| `runQuick(i, {source, signal})` | pick quick slot `i`; returns `{ok, why}`, or `{expand: state}` for an item that asks (the caller presents it) |
| `trace` | set to `true` to get an `x3ui-nook-trace` event per touch step (`detail`: position, phase, slot, lift, distance, angle, time, target, value, how it ended); the [nook lab](./?c=%2Fnook-lab.md) draws them |
| `open(view, {at})` | open `menu`, `options`, `quick-items`, `find`, `palette`, `keys` or `guide`. `find` opens the search driver, else the palette driver, else the menu's field |
| `close()`, `toggle(view)` | close, or toggle a view |
| `setPref(patch)` | set nook settings by name: `{enabled, hand, handle, quick, sensitivity, haptics, holdHints, hinted}` |
| `reset()` | every nook setting back to its default |
| `settings` | the settings driver |
| `scope(…)` | same as the driver's `scope` |
| `drivers` | the driver's `drivers` |
| `say(message, options)` | show a toast through the toast driver (nothing without one) |
| `t(text)` | translate nook chrome text |
| `interaction()` | returns `{signal, end}`; the signal aborts when the nook changes mode, turns off, suspends or disconnects |
| `use(factory)` | attach a layer (see Customising) |

### Module exports

From `@3sln/ui/nook`: `install`, `DEFAULTS` (each preference's default), and the DOM-free model `quickSlots`, `menuGroups`, `capFor`, `isQuick`. `@3sln/ui/nook/touch` exports the touch layer factory.

### Anchors

The nook answers the `hints` anchor (the [keymap](./?c=%2Fkeymap.md) hold overlay sits beside it) and `status` ([toasts](./?c=%2Ftoast.md) appear beside the thumb that just acted) on narrow screens, and on any screen while the nook's own message (why a quick item is unavailable, Undo after a range) shows. It provides nothing while off or suspended.

### Disconnecting

Removing the frame removes its commands, anchors, inset and listeners, the driver's `frame` becomes null, and docks show their children again.

### Limitations

- On a very short screen a drag's options slide down beside the finger when there is no room above it.
- The floating button doesn't publish a side inset, so a mini player beside it must leave room itself.

---
title: Nook
summary: "@3sln/ui/nook: a small floating handle at the edge of the screen, the same in every 3sln app, that holds everything the app can do or go to."
tags: [composition, nook, commands]
slug: nook
---

# Nook

The nook is a small floating handle at the edge of the screen, like a floating action button tucked into an edge, and the person can move it to wherever is least intrusive. It shows as a quarter circle in a corner or half a circle on the middle of an edge. Everything the app can **do** or **go to** is behind it, and it works the same in every 3sln app, so people learn it once.

The nook is **on** in every app. Whether people can turn it off is the app's decision: by default they cannot (it is essential), and an app that adds `optional` lets each person switch it off in that app. Allow that only if the app has another way to reach everything the nook offers (its commands, settings and search). It overlays the app's bars instead of lifting above them: a bar pads itself a little where the nook sits.

<deck-demo id="x3ui-nook" src="/demos/nook.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

## Using the nook

The nook has three depths, the same in every app:

| Depth | Touch | Mouse | Keyboard | Holds |
|---|---|---|---|---|
| Quick | swipe horizontally | click the nook, then the menu's Quick items | Alt+← or Alt+→ (the numbered row), or hold Alt (⌥), then a digit, or Alt+digit | the few things done most here, as icons in fixed places |
| Groups, then their items | swipe vertically; rest on a group, then slide inward | click the nook, then a group's tiles | Alt+↑ or Alt+↓ (the numbered groups), then the arrow toward the app, or Alt+digit | the command groups, then the items of one |
| Everything | tap, or swipe diagonally | click the nook | Alt+M | a grid of tiles by command group; unavailable ones dimmed with the reason |
| Find | the search icon, or just type | the search icon, or just type | Mod+K | the app's [search](./?c=%2Fsearch.md) inside the menu (a filter over the commands when nook has no search driver) |

**Nook options** is the nook's own menu: **Move nook** and the nook's preferences for this app. Open it by holding and letting go on touch, or with right-click, Shift+F10 or Alt+, on desktop. Apps cannot add to it. Swipe sensitivity is a group of radio items, one checked; Vibration and Hints while holding a key are checkbox items. Escape or ← in a submenu closes just that list, with focus back on its row; a second Escape closes the menu and returns focus to the app. On a phone the sheet's grip is the Close button, and on a tablet the popover closes with its scrim, Escape or Back; the options popover and sheet have no ✕. A menu opened with a finger or the mouse shows no focus ring until a key is pressed.

**The menu** is a grid. The header holds a search icon, the nook's options and (on desktop) a close icon. Below it come the **quick items**, then one section per command group (with the group's icon, if it has one). Every command is a tile of at least 44 px: its icon, and for a toggle its on/off state (pressed), for a choice or range its current value. Tiles show only the icon by default: on desktop a tooltip names the item and its shortcut on hover and focus; on touch a long-press names it (see below). Turn on **Show labels** (`nook.labels`) to name every tile, and a command without an icon always shows its label. Unavailable tiles are dimmed in place; picking one shows its reason under the header. Sections are a large space apart (`--x3-space-6`), a heading sits a small one above its tiles and tiles are evenly spaced (`--x3-space-2`); a phone's menu fits five tiles to a row.

Arrow keys move through the grid as it is drawn (Left and Right along a row, Up and Down to the nearest tile in the next row, in either text direction), Home and End go to the ends of the row (with Ctrl, of the grid), and the grid is one Tab stop. Typing a character jumps to the search with it. Enter or Space runs a tile, Escape closes. Closing the menu puts focus back on the app element that had it before, never on the nook. On touch the quick items run from slot 1 nearest the thumb; with a pointer slot 1 is leftmost. On touch every strip appears where the finger is when the swipe commits, never from the handle's spot: the spot only says which way is inward. The strip sits 92 px from the finger, on the side away from the edge (the other side of the finger when there is no room), stays where it appeared, and is clamped to the screen and its safe areas. A group's items open the same way, and a choice's options or a range's gauge open with the current option or the thumb level with the finger. A chip that shows its name has no extra callout. The items of a strip are rounded concentrically with their container.

**Search** is the app's own [search](./?c=%2Fsearch.md), embedded: commands, settings and the app's sources. While the field holds a query the grid gives way to detailed results: each row has its icon, its name and details (group or source, description or match context, shortcut). A setting shows its live control in the row (a switch, a choice, a slider), so a value changes right in the results. A plain command closes the menu and runs; a choice or range asks in the same field. Mod+K, or the search icon, focuses the field while the menu is open. Escape clears the query, then leaves the search for the grid, then closes the menu; Android Back steps the same way.

**A long-press on a tile** (touch), or right-click, Shift+F10 or the menu key, opens a small menu naming the tile with its description and: **Add to quick items** or **Remove from quick items**, and **Change shortcut** when the nook has the [keymap](./?c=%2Fkeymap.md) driver. It never runs the tile.

**Quick items keep their places.** Slot 3 is always the same item, even when that item can't run right now. It stays in place, dimmed, and says why when picked. Touch screens show 4 to 6 slots depending on width (4 at 320 px, 5 at 390 px, 6 at 430 px and on tablets, which never show more than 6); with a keyboard there are up to 9. A strip only shows the slots that fit between the nook and the far edge of the screen at 44 px each; the rest are in the menu.

**What picking a quick item does:** a plain action runs, a toggle flips, and a two-option choice flips. A choice with three or more options, a range (like a seek position) or a command with [parameters](./?c=%2Fcommands.md) asks instead of guessing, in the most direct way for the input: the options in place of the strip, options that follow the finger, the hold-Alt row, a small panel, or the menu's field. The [fields](./?c=%2Ffields.md) resolver picks which, and the [nook lab](./?c=%2Fnook-lab.md) shows every case. Actions close the nook; switches keep it open.

### Where it sits, and moving it

The handle is a full circle, 64 px across by default (`--x3-nook-size`), centred on a corner of the screen or on the line of an edge, so the screen clips it: a quarter shows in a corner and half on an edge. Its mark is a symmetric ring, centred in the part that shows. The centre sits on the safe-area edge, so near a notch or a rounded corner more of the circle shows. The hit area is the part that shows, at least 48 px each way.

There are six spots in each orientation: the four corners, and the middles of the two **long** edges. In portrait those are the left and right edges; in landscape, the top and bottom. The orientation comes from the viewport's shape (taller than wide is portrait), not from the device. A resize that only changes the height while a text field has focus, as an on-screen keyboard does, does not change it.

The nook remembers one spot **per orientation**, for each app. A corner carries over to the other orientation until the person places the nook there. An edge middle maps to its nearest corner (the bottom corner on that side) until then. The default is the bottom corner on the person's side (the frame's `hand`, right unless set).

**Moving it.** With a mouse or pen, press the handle and drag (past 6 px; a plain click still opens the menu): the same outlines and preview appear, letting go places it and Escape cancels. On touch, hold the handle until the ring fills, then drag: every spot on offer is outlined and the nearest one lit, a preview shows where it will land while the real handle stays put, and letting go places it. A cancel, a rotation or turning the nook off mid-drag leaves it where it was. With a keyboard or mouse, choose **Move nook** in nook options (or run `nook.move`): arrow keys pick the spot that way, Tab cycles, Enter places it, Escape cancels, and a click on an outline places it. A hold that is let go without moving still opens nook options.

**Blocking spots.** An app whose own controls would sit under the handle blocks those spots, separately for each orientation: the frame's `blockedPositions` property, `{portrait: [...], landscape: [...]}`, or the attributes `blocked-portrait` and `blocked-landscape` (spot names separated by spaces). A blocked spot is never offered: no outline while moving, no arrow or Tab stop, not accepted by `setPosition`, and not listed in the position choices of the settings screen. The default skips it (the nearest allowed spot on the person's side). A remembered spot that is blocked, or no longer exists, is replaced by the nearest allowed spot on the same edge, and that spot is stored for the orientation. Setting the property again re-evaluates at once. If every spot of an orientation is blocked, the nook stays where the rules put it and Move nook is not offered.

```js
// a player whose transport bar fills the bottom of a landscape screen
frame.blockedPositions = {landscape: ['bottom-center', 'bottom-left', 'bottom-right']};
```
```html
<x3ui-nook-frame app="player" blocked-landscape="bottom-center bottom-left bottom-right">
```

Everything opens **inward from the handle's edge**: the menu, options, tap presentations, hints and messages.

### On touch

Every gesture starts on the nook and belongs to it until the finger lifts. Nothing underneath reacts, not even a seek bar the swipe crosses.

**Swipe zone.** Add `swipe-zone` to the frame and a swipe can also start anywhere within about 72 px of the handle, not only on it. The handle then takes only the part it shows: a tap beside it reaches the app's own control (a tab bar button, say), and a tap on the visible handle still opens the menu. A press in the zone is watched, never taken: the nook claims it only once the finger has moved in the direction of a swipe (across, down the edge or diagonally, as below, always toward the middle of the screen). Any other movement, such as scrolling the app or swiping outward, is left to the page. After the claim the strip, groups or menu appear under your finger as usual. Swipes that start in the safe-area insets on the left or right, on the handle's own menus, or while the nook is off or under a dialog are never claimed. Hold and hold-then-drag work on the visible handle only.

A swipe toward the middle of the screen that starts in the zone is the nook's, so content scrolled under the zone scrolls only from outside it, or by swiping the other way.

Try it in the phone below, an audiobook app with the nook in the corner over its tab bar. The phone is shown whole at a real size, 390 by 844, scaled down uniformly only when the pane is smaller. Its width presets (320, 390, 430) show the 4, 5 and 6 slot cases, **Rotate** turns it on its side, and **Open full size** shows it at 1:1 over the window (Escape closes). A mouse drag works the same way.

<deck-demo id="x3ui-nook-touch" src="/demos/nook-touch.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

| Gesture | Does |
|---|---|
| Tap | Opens the menu. Screen readers: double-tap opens the same menu |
| Swipe **horizontally** | The **quick items**: a strip of icons **beside your finger**, away from the edge, slot 1 nearest your thumb. The slot under your finger lights up with its name. Let go to run it |
| Swipe **vertically** | The **groups**: a strip of chips, one per command group, with its name (and icon, if it has one), slot 1 nearest your thumb. **Rest on a group, then slide inward** and its items open as a strip of their own beside it, slot 1 nearest your finger; let go on one to run it. Let go on a group itself opens the menu. Slide back out of the items to return to the groups |
| Swipe **diagonally**, or tap | Ready once your finger is 80 px away (the pill reads "Let go to open the menu"); the menu opens when you let go. A quick flick opens it too |
| Hold until the ring fills, then let go without moving | Opens nook options |
| Hold until the ring fills, then drag | Moves the nook (see above) |
| Slide back to where you started | Cancels (the ring turns red: "Let go to cancel"). Sliding past the end of the strip by more than half a slot also cancels, and so does going on to the screen edge when the strip ends close to it |
| Let go on a choice, range or command with parameters | A few options replace the strip, as buttons to tap, with Back on your thumb's side (they wrap to a second row when the screen is narrow; more than two rows open the menu instead); a range gets − and + around a slider. Several parameters open a small panel above the nook with Run on your thumb's side. Many options or typed values open the menu, asking in its field |
| Rest on a choice or range (in the quick strip, or in an expanded group), then slide inward | Its options appear **perpendicular to the strip, inward of your finger** (above a strip along the bottom, below one along the top) and away from your thumb. Keep sliding inward to move through them and let go to pick. A range shows its value inward of your finger: further in is more, back toward the strip is less |

The same rule holds wherever the nook sits; the spot only decides which way is inward:

| The nook is at | Horizontal swipe: quick items | Vertical swipe: groups | Diagonal swipe |
|---|---|---|---|
| A corner | inward along the top or bottom edge | inward along the side edge | inward, between: the menu |
| The middle of a side edge (portrait) | inward (across the screen) | up or down the edge, either way | inward, between: the menu |
| The middle of the top or bottom edge (landscape) | along the edge, either way | inward (across the screen) | inward, between: the menu |

An expanded group's items run inward from your finger (away from the edge for a side strip). A swipe heading off the screen does nothing. The strip's items are in the order the app gave them, slot 1 nearest the nook, whichever strip it is; the groups are the menu's own, in its order, without the nook's own group.

Details you can feel:

- **Which strip, or the menu,** is decided after the finger moves 16 px, by angle: within 30° of horizontal is the quick items, within 30° of vertical is the groups, and the 30° to 60° between is the menu. The **Swipe sensitivity** option changes that distance to 26 px (gentle) or 10 px (quick).
- **The slot depends only on distance** from the nook (56 px slots, shrinking to 44 px to fit), so a fast blind flick picks the same slot as a slow drag.
- **The strip sits 92 px from your finger**, away from the edge and running along it, so your thumb never covers it. It moves with your finger as it moves away, so the gap stays; the strip, its captions, the magnified option or value and the cancel cue always stay inside the screen and its safe areas, and a value that can't fit above your finger moves beside it.
- **A short drag is not a tap.** A drag that moves past 10 px but never becomes a swipe (back into the edge, against the strip's direction, or back to where you started) does nothing; only a tap opens the menu.
- **A swipe that starts with a small drift away from the edge** and then clearly goes along it (inside a strip's cone) before it is 80 px away becomes the strip.
- **Past the end of the strip** the "Let go to cancel" cue follows your finger and the strip dims. The strip's own end is what counts: more than half a slot beyond it cancels, however close the strip ends to the screen edge.
- **Sliding in from a slot.** Rest 150 ms on the slot first (a group, or a choice or range item); sweeping past doesn't arm it (a small caret lights when it's armed), and slide inward 60 px. Nothing is ever under your fingertip: the options sit inward of it and to the side, 36 px apart at the least (near the end of the screen they slide down beside your finger rather than overlap), and the one you are on shows magnified inward of your finger. What you pick depends only on how far you have slid since they appeared (36 px per option), so a short or long first slide picks the same way. Back to where they appeared, or far off to the side, says "Let go to cancel". Slide back down to return to the strip. A changed range comes with Undo when nook has the [toast](./?c=%2Ftoast.md) driver. Items without a drag form (several parameters, typed values) say "Let go to choose" and open their tap form.
- **Nothing to show?** A horizontal swipe with no quick items, or a vertical one with no groups, opens the menu on release instead.
- **Vibration.** On Android, slot and option changes, a full hold ring and a slide in give a short tick, unless **Vibration** is off in nook options. iOS browsers can't vibrate.
- **Interrupted gestures run nothing.** If the nook turns off, moves, the screen rotates or resizes, or a dialog opens mid-swipe, letting go does nothing.
- **No tooltip** appears on the nook during or after a touch gesture; holding it is how you get its options.
- The nook steps aside while the on-screen keyboard is up.

### On desktop

- **Hold Alt (⌥)** for about half a second. The quick items appear beside the nook in one row, numbered **1 to N from left to right** like the digit row, each with its label. Press a digit while holding to run that item (a quick item you gave another key shows that key in place of its digit). Let go and the row disappears. The app's other Alt shortcuts are listed quietly below.
- **Alt+digit** runs a quick item without waiting for the hold.
- **Alt+← / Alt+→** (horizontal, like the touch swipe along the edge) opens the **quick items** as a numbered row; **Alt+↑ / Alt+↓** (vertical) opens the **groups** as a numbered list, each with its icon. Both are menus read by screen readers: each row has its name, its position, whether it is on or unavailable (and why), and a group says how many items it holds. Focus moves into the list and goes back to where it was when it closes.
  - **Move** with the arrows along the list (← → in the row, ↑ ↓ in the list), Home and End; **Enter** or **Alt+digit** picks. A dimmed item says why instead of running; an item that asks (a choice, a range) asks as it does after Alt+digit.
  - **Open a group:** the arrow toward the app (← when the nook is at the right, → at the left) or Alt+digit, Enter. Its items are numbered 1 to 9 again. Alt+↑ / ↓ moves a list's selection too, and Alt on the other axis switches between the row and the groups.
  - **Type** to filter the list showing (the text appears in its header); Backspace edits the filter.
  - **Backspace** goes back one level (items, groups, closed). The arrows never go back. **Escape** closes. Any other chord (Alt+M, Mod+K) or Tab closes it and does its own thing.
  - The row's first tile is always at the left, like the digits.
- A quick tap of Alt does nothing, and Alt doesn't show the row when used for something else: Alt+Shift (switching keyboard layout), Option-click, Alt-drag, VoiceOver's Control+Option, AltGr, typing with Option in a field, or Alt+Tab.
- On a narrow window the row shows the slots that fit; Alt+digit still runs the rest.
- **Sequences** such as `g d`: after a short pause, the keys that can follow appear beside the nook. The sequence waits for the next key, Escape, a click or a blur, with no timeout. By convention `g x` goes somewhere and `c x` creates something.
- **The nook button is not a Tab stop** (`tabindex="-1"`, and pressing it never takes focus from the app): the keyboard reaches the nook by its shortcuts. It stays a named button for screen readers and the pointer. Closing any nook surface puts focus back on the app's element that had it, never on the nook; with nothing focused before, nothing is. The tooltip stays away while the strip or a value row shows, for a mouse hover too.
- **A quick item that asks, picked by key** (Alt+digit, or Enter in one of the arrow lists), answers in the same row. A choice turns the row into its options, numbered 1 to n, the current one marked: press a digit to pick; let go of Alt or press Escape to pick nothing. A range turns it into its value (with an Alt badge in the header only when the row was opened with Alt held): ← → step it (Shift for ×10, Home and End for the ends); let go of Alt (or press Enter) to set it, Escape to leave it as it was. Screen readers hear the options or value. A choice with more than nine options, a typed value or several parameters opens a panel at the nook (Tab between fields, Enter runs, Escape closes) or the menu's field.
- **Hints while holding a key** (in nook options) turns the hold row and sequence hints off. Alt+digit keeps working.

Every nook surface has a shortcut, and the person can remap any of them in the shortcut editor (`?`):

| Surface | Command | Default |
|---|---|---|
| Quick items row | `nook.across` | Alt+← or Alt+→ |
| Groups list | `nook.down` | Alt+↑ or Alt+↓ |
| Quick item N | `quick.1` … `quick.9` | Alt+1 … Alt+9 (⌥1 … ⌥9). The editor lists the slots that hold an item |
| Everything (the menu) | `nook.menu` | Alt+M (⌥M) |
| Nook options | `nook.options` | Alt+, (⌥,) |
| Find | `nook.find` | Mod+K. Works inside a text field |
| Keyboard shortcuts (the editor) | `nook.keys` | ? |

Mod+K goes to a mounted `<x3ui-search>` or an installed palette first (the palette also keeps Mod+Shift+P); without either, it opens the menu with its search focused. While the menu is open Mod+K focuses its own search.

These keys follow the [keys](./?c=%2Fkeys.md) rules: digits match by key position (so AZERTY and ⌥ work), letters match by what the key types, and none fire while typing in a field (Mod+K is the exception) or while the nook is off or a dialog is open.

On Linux and ChromeOS the browser may take Alt+1 … 9 to switch tabs. The shortcut editor there won't assign Alt+digit to app commands, but always lets the person record Alt+N back onto `quick.1` … `quick.9`.

The nook's hover tooltip names it and shows the shortcut, beside it toward the page. A message about why a quick item is unavailable appears beside the nook; picking a dimmed tile in the open menu shows the reason under the header instead.

The demo below is a flashcard app with the nook over its status bar, in a 704 px wide window (scaled down in a narrower pane, so the desktop menus show). Click inside it first: it is its own page. Mouse users can do everything with clicks: the nook's menu is a grid with the quick items first, and a study session has a **Show answer** button.

<deck-demo id="x3ui-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

### First-run hint

**The first time the nook appears in an app**, a one-line hint shows beside it with **Got it**. On touch it reads "This is the nook: tap it for everything here, or swipe along the edge for your quick items. Hold, then drag, to move it" and a one-tap **Left-handed?** (or **Right-handed?**) switch that moves the nook to the mirrored spot (not offered on a top or bottom middle, which is its own mirror); with a mouse and keyboard it reads "This is the nook: click it for everything here, or hold Alt for your quick items." The hint goes away when a button is pressed, the nook is touched, or any nook surface opens. It is remembered as shown once it has been seen (dismissed, or on screen for two seconds: a page scrolled out of view or a hidden tab has not shown it), so a page that goes away at once shows it again, and it does not come back unless the person resets the nook for that app.


### Nook options

Keyboard shortcuts (when nook has the [keymap](./?c=%2Fkeymap.md) driver and there is a keyboard-class pointer); Quick items; Show labels; Show the tour (when the app handed over the tour); Move nook (not offered when the app blocked every spot); Swipe sensitivity and Vibration (touch); Hints while holding a key (keyboard); Turn the nook off (only when the frame is `optional`); Reset nook for this app. The two spots (portrait and landscape) are also settings, in the app's settings screen.

**Quick items** lets the person choose which commands fill the quick slots in the current context and in what order: move up, move down, remove, add any listed command with an icon, or go back to **Automatic** (the app's `quick` order). The same editor appears in the app's settings screen; a long-press on a tile in the menu pins or unpins it too.

### The nook tour

An app can opt into a guided tour of the nook: a dimmed overlay, built on [guided tours](./?c=%2Ftour.md), that points at the nook and its menu, one short step at a time, above everything (the nook's own popups, menus and modals). It is optional and costs nothing when it is not used: it is its own import, `@3sln/ui/nook/tutorial`, which the nook never loads, so an app that does not import it ships none of it.

What a person sees depends on the input they have, not the device's name (the primary pointer is coarse: touch; otherwise desktop):

- **On touch:** tap the nook for the menu; the menu itself; swipe across for the quick items; swipe up or down for the groups; swipe at an angle for the menu; hold, then drag to move the nook. Each swipe step shows a looping fingertip along the path, and doing the gesture moves the tour on (the real nook responds as usual; Next is always there).
- **On a desktop:** click the nook or press the menu shortcut; moving around the menu with the arrow keys and typing; the quick-items and groups lists on the arrow shortcuts; holding the Alt key for numbered quick items; search; moving the nook. The shortcuts shown come from the live [keymap](./?c=%2Fkeymap.md), so a remap and the platform's key names show. Pressing a shortcut a step teaches moves the tour on; other keys are held back while the tour runs.

Skip tour or Escape ends it. It is remembered per app once finished or skipped, and **Reset nook for this app** brings it back. It never starts under a modal, with the tab hidden or mid-press, and waits until the nook has been on screen and idle for a moment.

```js
import {tutorial} from '@3sln/ui/nook/tutorial';

// hand it to the nook; the frame's `tutorial` attribute chooses how it starts
const n = nook.install(ui, {commands: cmd, settings: prefs, tutorial: tutorial({
  steps: [ // after the built-in steps: an audiobook app points at its sleep timer
    {id: 'sleep', title: 'Sleep timer lives here', body: 'Set it once and the book stops by itself.', target: {command: 'player.sleep'}},
  ],
})});
```
```html
<x3ui-nook-frame app="tomo" tutorial="offer">…</x3ui-nook-frame>
```

| `tutorial` attribute | The tour |
|---|---|
| `auto` | Starts by itself, once, when the app is first on screen and settled |
| `offer` | A banner beside the nook, "Want a quick tour of the nook?", with **Show me** and **Not now** (both count as seen); it replaces the plain first-run hint |
| absent or `off` | Never starts by itself |

With the option given the tour can always be replayed: **Show the tour** in the nook options, or `frame.tour()` (resolves `'done'`, `'skipped'`, `'stopped'`, `'missing'`, or `'unavailable'` without the option; `frame.tour('sleep')` starts at a step).

**Steps.** `steps` is a list appended after the built-in ones, or a function `(defaults, {frame, medium}) => steps` that returns the whole list to reorder, drop or insert (`tutorial.steps(frame)` returns the current list; `tutorial.add(step, {after: 'tap'})` adds one and returns a function that takes it out). A step is a [tour step](./?c=%2Ftour.md) (`title`, `body`, `placement`, `annotations`, `when`, `before`, `after`, `advance`...) whose `target` can also name the nook:

| `target` | Points at |
|---|---|
| `{command: 'player.sleep'}` | the command's tile in the menu; the tour opens the menu |
| `{group: 'Playback'}` | a group's heading and tiles |
| `{quick: 2}` | the second quick item |
| `{menu: true}`, `{search: true}`, `{options: true}` | the menu, its search button, its options button |
| `{handle: true}` | the nook's handle |
| an element, a selector, a function | anything else, as in a tour |

A step that points into the menu is a spotlight to look at, not to press (`inert`; pass `inert: false` to let the tile work). `medium: 'touch'` or `'desktop'` limits a step to one medium. Built-in text is translated; write your own with the app's i18n. The built-in step ids are `tap`, `menu`, `across`, `down`, `diagonal`, `move` (touch) and `tap`, `menu`, `across`, `down`, `digits`, `find`, `move` (desktop). `tutorial({medium: ui => 'touch'})` replaces the choice of medium.

## Adding the nook to an app

Install the nook, wrap the app in `<x3ui-nook-frame>`, register [commands](./?c=%2Fcommands.md), and give the app's bars a little padding where the nook sits.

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
    <button id="more">More</button></nav>
</x3ui-nook-frame>
```
```css
/* the nook overlays the bar; the bar leaves room where it sits */
.tabbar { padding-left: var(--x3-nook-inset-bottom-left, 0px); padding-right: var(--x3-nook-inset-bottom-right, 0px); }
.appbar { padding-left: var(--x3-nook-inset-top-left, 0px); padding-right: var(--x3-nook-inset-top-right, 0px); }
```
```js
// a "More" control that opens the nook's menu (the menu, not the nook: it works with the nook off)
more.addEventListener('click', () => n.openMenu({anchor: more}));
```

`nook.install(ui, options)` defines `<x3ui-nook-frame>` and returns the nook driver. Each option is another driver. `commands` and `settings` are required: the nook shows and runs the commands (using `cmd.keys` and `cmd.flags` for shortcuts and conditions), and keeps its own options as settings. The rest are optional:

| Option | What nook does with it | Without it |
|---|---|---|
| `commands` | Everything the nook shows and runs | Required |
| `settings` | Nook's options, stored per app; install it with the same `commands` so `nook.enabled` and `nook.sensitivity` are commands | Required |
| `toast` | Messages beside the nook: why a slot is unavailable, Undo after a range committed from the strip | No message |
| `keymap` | The hold strip, sequence hints beside the nook, the shortcuts editor, the user's saved remaps | Nook's keys still work; no hints or editor |
| `search` | The menu's search is this search (commands, settings and the app's sources); Find opens it | The menu searches its commands only |
| `palette` | Find (without search) opens it | Find opens the menu with its search focused |
| `tutorial` | The nook tour (see The nook tour), from `@3sln/ui/nook/tutorial` | No tour, and none of its code |

Nook items are commands, so they share state and availability with toolbar buttons, palette rows and shortcuts. Put the app's actions and destinations in the nook, not its settings pages or panels.

### `<x3ui-nook-frame>`

Wraps the app (its content is slotted, so the app's elements stay where they are) and provides the nook. Use one per document; while connected it is the driver's `frame`.

| Attribute | Meaning |
|---|---|
| `app` | The id the nook loads saved shortcuts for. Default: the id given to [`install(document, {app})`](./?c=%2Finstall.md), else `app` |
| `optional` | Lets people turn the nook off in this app (the "Turn the nook off" item in nook options, the `nook.enabled` setting in the settings screen and search). Without it the nook is always on, there is no off switch anywhere, and a remembered "off" is cleared. Also a property |
| `default` | `off` (with `optional`) makes the nook start off for people who haven't chosen. Otherwise the nook starts on |
| `hand` | The side of the default spot, the bottom corner: `right` (default) or `left`, until the person places the nook |
| `swipe-zone` | Lets a swipe start near the handle instead of on it (see On touch). The value is the radius in px, 72 by default. Without the attribute only the handle itself takes swipes |
| `tutorial` | How the nook tour (see The nook tour) starts: `auto`, `offer`, or absent for never by itself. Needs the `tutorial` option |

**States** for the app's CSS: `:state(on)` or `:state(off)`. **Custom properties** the frame sets on itself, so the app's content inherits them: one per spot, `--x3-nook-inset-bottom-right`, `--x3-nook-inset-bottom-left`, `--x3-nook-inset-top-left`, `--x3-nook-inset-top-right`, `--x3-nook-inset-left-center`, `--x3-nook-inset-right-center`, `--x3-nook-inset-top-center` and `--x3-nook-inset-bottom-center`. A property is the handle's footprint (half its size plus 8 px) while the nook is at that spot and on, and `0px` otherwise, so a bar pads itself with `padding-right: var(--x3-nook-inset-bottom-right, 0px)` and nothing in it is covered, wherever the person puts the nook.

**Events** (bubbling, composed):

| Event | Detail | Fires when |
|---|---|---|
| `x3ui-nook-change` | `{mode, suspended, prefs, position, orientation}` | the mode, suspension, spot or any preference changes |
| `x3ui-nook-open` | `{view}` | a surface opens: `menu`, `options`, `find`, `palette`, `keys`, or `quick` when the hold row shows |

**Commands it registers.** `nook.enabled` is a toggle setting that stays reachable under app dialogs, so a Settings switch is a `<button data-command="nook.enabled">`, and the palette lists it too. `nook.menu`, `nook.options` and `nook.move` are unavailable, with a reason, while the nook is off or suspended.

Frames in one document share one command registry, and the most recently connected frame is the driver's `frame` and owns the nook keys. Put each frame in its own iframe if they must be fully separate.

### Placement

- The handle sits at the true edge of the screen, inside the safe-area insets only. It overlays the app's bars: leave room with the `--x3-nook-inset-<spot>` properties above. `--x3-app-inset-*` is not used for the handle; it keeps the nook's strips, menus and hints clear of the app's bars.
- A corner is a physical side: right stays right on a right-to-left page.
- Its mark is a ring; define a `nook` icon to change it. Tokens: `--x3-nook-size` (the circle's diameter, 64 px), `--x3-nook-bg` and `--x3-nook-fg`. `::part(handle)` is the button. While the nook is being moved its outlines and preview are a little bigger.
- While the handle is on a bottom spot, the nook reserves 40 px of `--x3-overlay-inset-bottom`, so toasts and mini players sit above it. Elsewhere, or off, it reserves nothing.
- With a mouse, the handle fades to 45% while the pointer is more than 160 px away, and returns on approach, hover or focus.
- `frame.position` is the spot now, `frame.spots` the ones on offer, `frame.orientation` the shape, and `frame.setPosition(spot)` moves it for the current orientation.

### `openMenu({anchor})`

Opens the nook's menu against an element of the app, such as a "More" tab: `frame.openMenu({anchor, placement})` or `n.openMenu({anchor, placement})` on the driver. It is the same menu the handle opens (quick items, search, every command), not the nook: it works while the nook is off, and refuses only under an app modal. `placement` is a [place](./?c=%2Fplace-layers.md) placement; by default it opens toward the larger side of the screen. Focus returns to `anchor` when it closes, and `anchor` carries `aria-expanded` meanwhile.

### Quick items

A command is a quick item when it has an `icon` and sets `quick`: `true` (rank 0), a number (the rank), or `{rank, when}`. A higher rank comes first; ties keep registration order. A command without an icon is never a quick item.

`when` is a cell over the app's context flags, like a command's own `when`. The item is a candidate only while it holds, so each context has its own quick items. Inside one context the slots are the top-ranked candidates and never reshuffle; an item that can't run right now (its own `when`, a disabled state) stays in its slot, dimmed, with its reason.

```js
// an audiobook app: playing, the transport extras; in the library, search and sort
const playing = flags.cell('player.playing'), library = flags.cell('view.library');
commands.register([
  {name: 'player.speed', icon: 'gauge', group: 'Playback', quick: {rank: 90, when: playing}, /* … */},
  {name: 'player.sleep', icon: 'moon', group: 'Playback', quick: {rank: 80, when: playing}, /* … */},
  {name: 'player.bookmark', icon: 'bookmark', group: 'Playback', quick: {rank: 70, when: playing}, /* … */},
  {name: 'library.search', icon: 'search', group: 'Library', quick: {rank: 90, when: library}, /* … */},
  {name: 'library.sort', icon: 'sort', group: 'Library', quick: {rank: 80, when: library}, /* … */},
  {name: 'app.theme', icon: 'palette', group: 'App', quick: 10, run: toggleTheme}, // in every context
]);
commands.group('Playback', {icon: 'play'}); // shown on the groups strip, grid headers and in search results
```

While a book plays the slots are speed, sleep timer, bookmark, theme; in the library they are search, sort, theme. The person's choice beats the app's ranks: pin or unpin an item from its long-press menu, or reorder in **Quick items**. It is stored per app (`nook.quick`) and per context (the names of the context-bound items that hold), so what someone arranges while listening doesn't change the library. `frame.quick()` reads the slots; `frame.pinQuick(name, on)` pins one in the current context.

Use a plain action (`do`) with a function label for an action whose label follows state, like Play/Pause. Toggles keep a fixed label.

### Dialogs and scopes

While an app's modal dialog or sheet is open (including a plain `dialog.showModal()`), the nook **sits under it**: the handle stays in its spot under the scrim, inert (it takes no pointer or keyboard input), its surfaces close, any gesture in progress is cancelled, and its keys do nothing. Escape belongs to the dialog. Popovers and toasts do not affect it. When the modal closes the handle is exactly where it was.

A frame inside a shadow root watches that root for modals. A modal in some other shadow root needs `ui.layers.observe(root)` from the app.

A **scope** is a set of commands that lives as long as a mode does:

```js
const off = n.scope('study', [
  {name: 'study.again', label: 'Again', icon: 'replay', quick: 1, run},
], {takeover: true});
```

`n.scope(name, commands, {takeover})` returns a disposer. Register when the mode starts and dispose when it ends. The frame's `scope(…)` is the same call.

- **With `takeover: true`**: the scope's quick items become the whole strip while the scope exists. Use it for a mode such as recording or a study session, and dispose it when the mode ends, or its slots hold the strip indefinitely.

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
| `nook.enabled` | on or off (only offered when the frame is `optional`); on until the person chooses |
| `nook.portrait` | the spot while the screen is taller than wide: `bottom-right`, `bottom-left`, `top-left`, `top-right`, `left-center` or `right-center`; `auto` (default) carries the other orientation's corner over |
| `nook.landscape` | the spot while the screen is wider than tall: the four corners, `top-center` or `bottom-center`; `auto` by default |
| `nook.quick` | the person's quick items: a list (every context), or `{[context]: list}` (a context is the names of the context-bound quick items that hold, comma-joined; `''` when none), or `null` for the app's order |
| `nook.labels` | name every tile in the menu, not only on hover (default off) |
| `nook.sensitivity` | swipe sensitivity: `gentle`, `normal` (default) or `quick`; touch only |
| `nook.haptics` | vibration on touch (default on); touch only |
| `nook.holdHints` | hints while holding a key; with the keymap driver and a keyboard |
| `nook.hinted` | the first-run hint was shown (not listed) |

`n.frame.setPref(patch)` sets several (`{portrait: 'top-left'}`); `n.frame.reset()` puts every nook setting back to its default. A touch layer attached on a device without a touch screen adds the two touch settings.

## Accessibility

- Nothing needs a gesture or a held key. Tap or Enter opens the menu, which lists every command with its state and reason. The strips and gestures are shortcuts to the same commands. The touch layer and hold row are `aria-hidden` and never take focus.
- The button is named "Nook", with `aria-haspopup` and `aria-expanded` (`false` from the start, `true` while the menu is open). Every tile is a button named by its command, with `aria-pressed` on toggles and its reason as the description when unavailable; the quick items and each command group are labelled groups. Shortcuts go in `aria-keyshortcuts`. Moving it by keyboard says the spot it is on, and the move is a status message, not a focus trap.
- The grid is one Tab stop; arrow keys move through it as drawn, Home and End go to the ends of the row (Ctrl: of the grid), typing jumps to the search. On touch slot 1 is nearest the thumb; with a keyboard slot 1 is leftmost.
- **During a touch gesture** a polite status message says what letting go would do: the slot under the finger (and "Unavailable: reason"), the option or value while sliding up (settled for a moment first, so sweeping is not a stream), "Let go to cancel", "Let go to open the menu", and "Let go for nook options" when the hold ring is full. Everything a gesture can do is also in the menu, whose tiles mark an unavailable command `aria-disabled` with its reason as the description. On a phone the sheet's grip is the Close button; a tablet's popover has a close icon. Quick items and Nook options (both in the menu) reach the same commands and settings without a gesture.
- Forced colours keep the strip's boundary and selection (Highlight) and the range track; reduced motion drops the slot and option scale; the hold ring stays at 3:1 contrast while it grows; options and panel controls are at least 44 px.
- Every fast path has a plain one: an item that asks opens its options as buttons, a panel of labelled fields, or the menu's search field, from a tap, Enter or a click. The hold-Alt row announces its options or value through a status message, and the panel and option strips take focus (arrows move between options, Tab between fields, Enter picks or runs, Escape closes).

## Customising

- Theme with the shared tokens (`--x3-surface-float`, `--x3-elevation-float`, `--x3-line`, accent, radius and motion tokens), and `--x3-nook-size`, `--x3-nook-bg`, `--x3-nook-fg`. Parts: `::part(handle)` for the button.
- For your own mark, define a `nook` icon with `ui.icons.define('nook', …)` before installing the nook.
- Chrome text is in the `x3ui.nook` i18n scope (English and Spanish included). Add a catalogue for that scope to translate or reword it.
- `frame.use(factory)` attaches a layer: `factory(nook)` returns `{handle(el) -> cleanup, dispose()}`, and `handle` is called for the handle. A layer that handles a click itself calls `preventDefault()` so the frame doesn't also open the menu. Gestures and held keys should use `frame.interaction()`.

## Reference

### The nook driver

| Member | Description |
|---|---|
| `frame` | the connected `<x3ui-nook-frame>` that owns the nook keys, or null |
| `scope(name, commands, {takeover})` | a nook scope (see Dialogs and scopes); returns a disposer |
| `openMenu({anchor, placement})` | open the menu at an app element (see above) |
| `drivers` | the drivers it was installed with: `{commands, settings, toast, keymap, palette, search}` |
| `settingDefs` | nook's setting definitions by preference name |
| `css.frame` | the frame's stylesheet (the frame adopts it itself) |
| `dispose()` | stops every frame; frames connected later stay inert until the nook is installed again |

### `<x3ui-nook-frame>` members

| Member | Description |
|---|---|
| `mode` | `on` or `off` |
| `position` | the spot now: `bottom-right`, `bottom-left`, `top-left`, `top-right`, `left-center`, `right-center`, `top-center` or `bottom-center` |
| `orientation` | `portrait` or `landscape` |
| `spots` | the spots on offer in this orientation (the app's blocked ones left out) |
| `blockedPositions` | the spots the app blocks, `{portrait: [...], landscape: [...]}`; settable. See Blocking spots |
| `movable` | whether any spot is on offer in this orientation |
| `placement` | the [place](./?c=%2Fplace-layers.md) placement that opens inward from the handle |
| `quick()` | the quick slots now, in order: states of the commands, for the current context |
| `quickContext()` | the current quick context: the names of the context-bound quick items that hold, comma-joined |
| `pinQuick(name, on = true)` | pin or unpin a command in the current context (the person's choice beats the app's ranks); resolves once stored |
| `setPosition(spot)` | move to a spot, stored for this orientation |
| `openMenu({anchor, placement})` | open the menu at an app element |
| `suspended` | true under an app modal |
| `state` | a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) of `{mode, suspended, handle, prefs, position}` (`handle`: whether there is one); commands that depend on the nook follow it |
| `prefs` | the resolved preferences |
| `handle` | the element the person reaches the nook by, or null |
| `root` | the shadow root the nook's overlay lives in |
| `quick()` | the current quick slots |
| `runQuick(i, {source, signal})` | pick quick slot `i`; returns `{ok, why}`, or `{expand: state}` for an item that asks (the caller presents it) |
| `trace` | set to `true` to get an `x3ui-nook-trace` event per touch step (`detail`: position, phase, slot, lift, distance, angle, time, target, value, how it ended); the [nook lab](./?c=%2Fnook-lab.md) draws them |
| `tutorial` | `auto`, `offer` or `off`: how the nook tour starts |
| `tour(at)` | show the nook tour (see The nook tour); resolves how it ended |
| `open(view, {at})` | open `menu`, `options`, `quick-items`, `find`, `palette`, `keys` or `move`. `find` opens the search driver, else the palette driver, else the menu's field |
| `close()`, `toggle(view)` | close every surface (the menu, options, the keyboard lists), or toggle a view |
| `setPref(patch)` | set nook settings by name: `{enabled, portrait, landscape, quick, sensitivity, haptics, holdHints, hinted, toured}` |
| `reset()` | every nook setting back to its default |
| `settings` | the settings driver |
| `scope(…)` | same as the driver's `scope` |
| `drivers` | the driver's `drivers` |
| `say(message, options)` | show a toast through the toast driver (nothing without one) |
| `t(text)` | translate nook chrome text |
| `interaction()` | returns `{signal, end}`; the signal aborts when the nook changes mode, turns off, suspends or disconnects |
| `use(factory)` | attach a layer (see Customising) |

### Module exports

From `@3sln/ui/nook`: `install`, `DEFAULTS` (each preference's default), the DOM-free model `quickSlots`, `menuGroups`, `capFor`, `isQuick`, and the DOM-free position rules `SPOTS`, `orientationOf`, `resolveSpot`. `@3sln/ui/nook/touch` exports the touch layer factory. `@3sln/ui/nook/tutorial` exports `tutorial(options)`, `medium(ui)` and `TUTORIAL_CSS`.

### Anchors

The nook answers the `hints` anchor (the [keymap](./?c=%2Fkeymap.md) hold overlay sits beside it) and `status` ([toasts](./?c=%2Ftoast.md) appear beside the thumb that just acted) on narrow screens, and on any screen while the nook's own message (why a quick item is unavailable, Undo after a range) shows. It provides nothing while off or suspended.

### Disconnecting

Removing the frame removes its commands, anchors, inset, spot properties and listeners, and the driver's `frame` becomes null.

### Limitations

- On a very short screen a drag's options slide down beside the finger when there is no room above it.
- The groups strip shows as many chips as fit between the nook and the far edge; the rest are in the menu.

---
title: Nook
summary: "@3sln/x3/nook: a launcher button, like a floating action button, tucked into a screen edge and the same in every 3sln app; everything the app can do or go to is behind it."
tags: [composition]
slug: nook
---

# Nook

The nook is an app-wide launcher: a small floating button tucked into a corner or an edge of the screen, like a floating action button, that opens everything the app can **do** or **go to** (its [commands](./?c=%2Fcommands.md)), with swipeable quick actions and a search. It works the same in every 3sln app, so people learn it once, and they can move it to wherever is least intrusive.

It is on in every app. By default people cannot turn it off (it is essential); an app that sets `optional` lets each person switch it off, which is only right when the app has another way to reach everything the nook offers. Its handle is a thin sliver at the edge of the screen that overlays the app: nothing in the app needs to make room for it, and a tap on one of the app's own controls under or near it stays the app's.

<deck-demo id="x3-nook" src="/demos/nook.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

## Adding the nook to an app

Install the nook, wrap the app in `<x3-nook-frame>`, register [commands](./?c=%2Fcommands.md), and keep a menu button of the app's own, such as a "More" tab, that opens the same menu: it is how screen-reader users reach the nook, and it works while the nook is off.

```js
import {install} from '@3sln/x3';
import * as toast from '@3sln/x3/toast';
import * as keymap from '@3sln/x3/keymap';
import * as appSearch from '@3sln/x3/app-search';
import * as nook from '@3sln/x3/nook';
import {cell, derive} from '@3sln/dodo/reactive';

const ui = install(document);
const playing = cell(false);                          // the app's own state
const {commands: cmd, prefs, flags} = ui;
const n = nook.install(ui, {toast: toast.install(ui), keymap: keymap.install(ui), search: appSearch.install(ui)});
cmd.register([
  {name: 'go.library', label: 'Library', icon: 'book', group: 'Go to', quick: 20, run: showLibrary},
  {name: 'player.toggle', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), quick: 90, run: toggle},
]);
```

```html
<x3-nook-frame app="tomo">
  …the app…
  <nav class="tabbar"><a href="/">Home</a> <a href="/library">Library</a> <button id="more">More</button></nav>
</x3-nook-frame>
```

```js
more.addEventListener('click', () => n.openMenu({anchor: more}));   // a "More" control that opens the menu
```

`nook.install(ui, options)` defines `<x3-nook-frame>` and returns the nook driver. Each option but `hint` and `handle` is another driver. It shows and runs `ui.commands`, and keeps its options and the app's preferences that have `quick` in `ui.prefs`.

| Option | What the nook does with it | Without it |
|---|---|---|
| `toast` | messages beside the nook: why a slot is unavailable, Undo after a range committed from a touch gesture | no message |
| `keymap` | hold strip, sequence hints beside the nook, the shortcuts editor, the user's saved remaps | the keys still work; no hints or editor |
| `search` | the menu's search is this [app search](./?c=%2Fapp-search.md) (commands, preferences and the app's sources); Find opens it | the menu filters its commands only |
| `palette` | Find (without `search`) opens this [command palette](./?c=%2Fcommand-palette.md) | Find opens the menu with its search focused |
| `tutorial` | the nook tour (see below) | no tour, and none of its code |
| `hint` | the first-run banner: `'auto'`, `'off'`, or `{text}` with the app's own words (see First run) | `'auto'`: the banner shows until the nook is first opened |
| `handle` | the handle people see until they choose: `'minimal'`, a thin sliver, or `'standard'`, a round button (see Where it sits) | `'minimal'` |

Nook items are the app's commands, and the [preferences](./?c=%2Fpreferences.md) that ask for the nook with `quick`. A command shares its label and availability with toolbar buttons, palette rows and shortcuts; a preference keeps its value and its own fast path (a toggle flips, a choice or range is set). Put the app's actions and destinations in the nook, and only the few preferences people change often; the rest belong in the preferences screen. Mod+K goes to a mounted app search or an installed palette first; see [App search](./?c=%2Fapp-search.md) for who owns the chord.

`n.openMenu({anchor, placement})` (or `frame.openMenu(...)`) opens the same menu against an element of the app, such as a "More" tab: it works while the nook is off and refuses only under an app modal. `placement` is a [place](./?c=%2Fplace-layers.md) placement (default: toward the larger side of the screen). Focus returns to `anchor` when it closes, and `anchor` carries `aria-expanded` meanwhile.

## Quick items

A command or a preference is a quick item when it has an `icon` and sets `quick`: `true` (rank 0), a number (the rank), or `{rank, when}`. A higher rank comes first; ties keep registration order. `when` is a cell over the app's [context flags](./?c=%2Fapp-context-flags.md); the item is a candidate only while it holds, so each context has its own quick items. Inside one context the slots are the top-ranked candidates and never reshuffle; an item that can't run right now stays in its slot, dimmed, with its reason.

```js
// an audiobook app: playing, the transport extras; in the library, search and sort
const playing = flags.cell('player.playing'), library = flags.cell('view.library');
cmd.register([
  {name: 'player.speed', icon: 'gauge', group: 'Playback', quick: {rank: 90, when: playing}, /* … */},
  {name: 'player.sleep', icon: 'moon', group: 'Playback', quick: {rank: 80, when: playing}, /* … */},
  {name: 'library.search', icon: 'search', group: 'Library', quick: {rank: 90, when: library}, /* … */},
  {name: 'library.sort', icon: 'sort', group: 'Library', quick: {rank: 80, when: library}, /* … */},
]);
prefs.define({id: 'look.dark', label: 'Dark theme', type: 'toggle', default: false, icon: 'dark', group: 'App', quick: 10}); // in every context
cmd.group('Playback', {icon: 'play'});   // shown in the touch groups, grid headers and in search results
```

While a book plays the slots are speed, sleep timer, theme; in the library they are search, sort, theme. The person's choice beats the app's ranks: they pin or unpin an item from its long-press menu, or arrange them in **Quick items** (drag a row by its handle, press Alt+↑ or Alt+↓ on a row, or use Move up and Move down in its long-press menu; ✕ removes a row, Add appends one, and **Reset to the app’s choice** appears once the order is their own). It is stored per app (`nook.quick`) and per context, so what someone arranges while listening doesn't change the library. `frame.quick()` reads the slots; `frame.pinQuick(name, on)` pins one in the current context.

For an action whose label follows the app's state, like Play/Pause, give the command a label cell. The [player commands](./?c=%2Fplayer-controls.md) register player verbs with quick priorities:

```js
controls.attach(transport, {quick: {toggle: 99, back: 95, forward: 90, seek: 85, rate: 80}, when: flags.cell('player.visible')}); // controls: the player-controls driver
```

**What picking a quick item does.** A command without params runs. A toggle preference flips and a two-option choice preference switches. Any other preference, and a command with [params](./?c=%2Fcommands.md), asks instead of guessing, in the most direct way for the input: the options in place of the row, options that follow the finger, or a held-key row, for one choice, toggle or range whose options fit; anything else opens the menu, asking there the way the params suit ([how the params are asked](./?c=%2Fcommands.md): in its field, as steps, or as a form). The [adaptive fields](./?c=%2Fadaptive-fields.md) resolver chooses which. A preference starts at its value; a command whose params are one choice or range field starts at the field's `default` (a seek starts at the current position) and runs with the value picked on release.

## `<x3-nook-frame>`

Wraps the app (its content is slotted, so the app's elements stay where they are) and provides the nook. Use one per document; while connected it is the driver's `frame`. Frames in one document share one command registry, and the most recently connected owns the nook keys: put each frame in its own iframe if they must be separate.

| Attribute | Meaning |
|---|---|
| `app` | The id the nook loads saved shortcuts for. Default: the id given to [`install(document, {app})`](./?c=%2Finstall.md), else `app` |
| `optional` | Lets people turn the nook off in this app (the "Turn the nook off" item, the `nook.enabled` preference, the `nook.toggle` command). Without it the nook is always on and a remembered "off" is cleared. Also a property |
| `default` | `off` (with `optional`) makes the nook start off for people who haven't chosen |
| `hand` | The side of the default spot, the bottom corner: `right` (default) or `left`, until the person places the nook |
| `blocked-portrait`, `blocked-landscape` | spots the app's own controls would cover (below) |
| `swipe-zone` | The zone around the handle a swipe in may start from, on by default on touch at the corner and side spots: a number sets its radius in px (by default 45% of the screen's short side, at most 200), `off` leaves only the handle. In the zone the handle takes only the part it shows, so a tap beside it reaches the app's own control, and a swipe over anything that scrolls or pans sideways is the page's (see On touch) |
| `hint` | `auto` or `off`: whether this frame shows the first-run banner (overrides the `hint` option) |
| `tutorial` | How the nook tour starts: `auto`, `offer`, or absent for never by itself. Needs the `tutorial` option |

**States** for the app's CSS: `:state(on)` or `:state(off)`. **Custom properties** the frame sets on itself, one per spot (`--x3-nook-inset-bottom-right`, `-bottom-left`, `-top-left`, `-top-right`, `-left-center`, `-right-center`, `-top-center`, `-bottom-center`): how far the handle reaches into the screen there while the nook is at that spot and on (the sliver's 7 px depth; the standard handle's radius plus 8 px of air), and `0px` otherwise. The nook overlays the app, so nothing needs them. They are for the rare control flush against the very edge where the sliver sits: `padding-right: max(<your padding>, var(--x3-nook-inset-bottom-right, 0px))`.

| Event (bubbling, composed) | Detail | Fires when |
|---|---|---|
| `x3-nook-change` | `{mode, suspended, prefs, position, orientation}` | the mode, suspension, spot or any preference changes |
| `x3-nook-open` | `{view}` | a surface opens: `menu`, `options`, `find`, `palette`, `keys`, `quick` when the hold row or a swipe's quick row shows, `groups` and `items` when a swipe opens those levels, `across` and `down` for the keyboard lists, or `tour` when the tour starts |

**Commands it registers.** While the frame is `optional`, `nook.toggle` ("Turn the nook off" / "Turn the nook on") flips the `nook.enabled` preference; it stays available under app dialogs, so it can have a shortcut and a button can bind to it. Without `optional` there is no such command. `nook.menu`, `nook.options`, `nook.move`, `nook.across`, `nook.down`, `nook.find`, `nook.keys` and `quick.1` … `quick.9` are the nook's shortcuts (see Using the nook); they are unavailable, with a reason, while the nook is off or suspended.

### Where it sits

The handle is one of two shapes, the `nook.handle` preference (the app's `handle` option is its default):

| Handle | What shows | What takes a press |
|---|---|---|
| `minimal` (default) | a thin sliver, 7 px deep and `--x3-nook-size` long (64 px by default), centred on the spot's point: along the side edge at the corners and side middles (half of it shows at a corner), along the top or bottom edge at those middles | the sliver itself, and its tap zone (below) |
| `standard` | a full circle `--x3-nook-size` across, centred on a corner of the screen or on the line of an edge, so the screen clips it to a quarter or half, with the nook mark in the part that shows | the part that shows, at least 48 px each way |

**The tap zone.** Around the sliver, an area at least 44 px each way (the sliver's visible part, grown inward from the edge, inside the screen and its safe area) takes a tap or a click as a tap on the handle: it opens the menu. Nothing covers it, and the app's own controls win: a press on anything interactive in that area goes to the app and the nook stays shut. Interactive is a link, a button, a form field or its label, a `summary`, editable text, an embedded frame, an element with an interactive ARIA role (button, link, menu item, tab, option, switch, checkbox, radio, slider and the like), one in the Tab order (`tabindex` other than -1) or with an `onclick`, and anything with `cursor: pointer` (how an element with a script click handler shows it is one). A gesture another control has claimed is that control's too. A tap on plain content opens the nook and its click goes nowhere. A tap is a press and release that moves less than 10 px, is shorter than a long-press and has no scroll in between; a drag or scroll that starts in the zone is the page's (or a swipe in, on touch). Hovering shows the quick items only over the sliver itself.

A corner is a physical side: right stays right on a right-to-left page.

There are six spots in each orientation: the four corners, and the middles of the two long edges (left and right in portrait; top and bottom in landscape). The orientation is the viewport's shape (taller than wide is portrait); a height change while a text field has focus, as an on-screen keyboard causes, does not change it. The nook remembers one spot per orientation, for each app; the default is the bottom corner on the person's side (`hand`).

**Blocking spots.** An app whose own controls would sit under the handle blocks those spots, per orientation, with the `blockedPositions` property (`{portrait: [...], landscape: [...]}`) or the attributes above (spot names separated by spaces). A blocked spot is never offered, accepted by `setPosition` or listed in the preferences screen; a remembered spot that is blocked is replaced by the nearest allowed one on the same edge.

```html
<x3-nook-frame app="player" blocked-landscape="bottom-center bottom-left bottom-right">
```

While the standard handle is on a bottom spot, the nook reserves 40 px of `--x3-overlay-inset-bottom`, so toasts and mini players sit above it ([Place and layers](./?c=%2Fplace-layers.md)); the sliver reserves nothing. It answers the `hints` anchor (the keymap's hold overlay sits beside it) and `status` ([toasts](./?c=%2Ftoast.md) appear beside the thumb that just acted). `--x3-app-inset-*` keeps the nook's strips, menus and first-run banner clear of the app's bars (set `--x3-app-inset-bottom` to the height of a player and tab bar, and the banner sits above them).

### Dialogs and scopes

While an app's modal dialog or sheet is open, the nook **sits under it**: the handle stays in its spot under the scrim, inert, its surfaces close, any gesture in progress is cancelled and its keys do nothing. Popovers and toasts do not affect it. A frame inside a shadow root watches that root for modals; a modal in some other shadow root needs `ui.layers.observe(root)` from the app.

A **scope** is a set of commands that lives as long as a mode does:

```js
const off = n.scope('study', [
  {name: 'study.again', label: 'Again', icon: 'replay', quick: 1, run},
], {takeover: true});   // the scope's quick items are the only ones while it exists
```

Register when the mode starts and dispose when it ends. The frame's `scope(…)` is the same call.

## Preferences

The nook's options are [preferences](./?c=%2Fpreferences.md) in the group "Nook", so they appear in the app's preferences screen and search and follow other tabs. They are stored under the app id (`install(document, {app})`); two apps on one origin need different ids.

| Preference | Holds |
|---|---|
| `nook.enabled` | on or off (only offered when the frame is `optional`) |
| `nook.portrait` | the spot while the screen is taller than wide: `bottom-right`, `bottom-left`, `top-left`, `top-right`, `left-center` or `right-center`; `auto` (default) carries the other orientation's corner over |
| `nook.landscape` | the spot while wider than tall: the four corners, `top-center` or `bottom-center`; `auto` by default |
| `nook.handle` | the handle: `minimal` (a thin sliver) or `standard` (a round button); the app's `handle` option by default |
| `nook.quick` | the person's quick items: a list (every context), `{[context]: list}`, or `null` for the app's order |
| `nook.view` | the menu's layout: `list` (default; every item with its name) or `grid` (icons) |
| `nook.sensitivity` | swipe sensitivity: `gentle`, `normal` (default) or `quick`; touch only |
| `nook.haptics` | vibration on touch (default on); touch only |
| `nook.holdHints` | hints while holding a key; with the keymap driver and a keyboard |

`frame.setPref(patch)` sets several (`{portrait: 'top-left'}`); `frame.reset()` puts every nook preference back to its default.

## The nook tour

An app can opt into a guided tour of the nook, built on [guided tours](./?c=%2Ftour.md): a dimmed overlay that points at the nook and its menu one short step at a time, above everything. It is its own import, `@3sln/x3/nook/tutorial`, which the nook never loads, so an app that does not import it ships none of it. Each step is one short line and moves on when the person does what it says. Touch: tap the nook (moves on when the menu opens), what the menu holds (**Got it**), swipe in (when the quick row opens), then turn (when the groups open), and hold (when the nook options open, or the nook moves). Desktop: click or press the shortcut (the menu opens), moving around the menu (**Got it**), the quick-items and groups lists (each when it has been opened and closed again), held Alt (the numbered row shows), search (**Got it**) and moving (the nook moves). The shortcuts shown come from the live keymap. The ✕ in the corner or Escape ends it; it is remembered per app, and **Reset nook for this app** brings it back.

```js
import {tutorial} from '@3sln/x3/nook/tutorial';

const n = nook.install(ui, {tutorial: tutorial({
  steps: [   // after the built-in steps: an audiobook app points at its sleep timer
    {id: 'sleep', text: 'The sleep timer stops the book by itself.', target: {command: 'player.sleep'}},
  ],
})});
```

```html
<x3-nook-frame app="tomo" tutorial="offer">…</x3-nook-frame>
```

| `tutorial` attribute | The tour |
|---|---|
| `auto` | Starts by itself, once, when the app is first on screen and settled |
| `offer` | A banner beside the nook, "Want a quick tour of the nook?", with **Show me** and **Not now**; it replaces the first-run banner |
| absent or `off` | Never starts by itself |

With the option given, the tour can always be replayed: **Show the tour** in the nook options, or `frame.tour()` (resolves `'done'`, `'skipped'`, `'stopped'`, `'missing'`, or `'unavailable'` without the option; `frame.tour('sleep')` starts at a step).

`steps` is a list appended after the built-in ones, or a function `(defaults, {frame, medium}) => steps` that returns the whole list to reorder, drop or insert. `tutorial.steps(frame)` returns the current list; `tutorial.add(step, {after: 'tap'})` adds one and returns a function that takes it out. A step is a [tour step](./?c=%2Ftour.md) whose `target` can also name the nook:

| `target` | Points at |
|---|---|
| `{command: 'player.sleep'}` | the command's tile in the menu; the tour opens the menu |
| `{group: 'Playback'}` | a group's heading and tiles |
| `{quick: 2}` | the second quick item |
| `{menu: true}`, `{search: true}`, `{options: true}` | the menu, its search button, its options button |
| `{handle: true}` | the nook's handle |
| an element, a selector, a function | anything else, as in a tour |

A step that points into the menu is a spotlight to look at, not to press (`inert`; pass `inert: false` to let the tile work). `medium: 'touch'` or `'desktop'` limits a step to one medium; `tutorial({medium: ui => 'touch'})` replaces the choice of medium. The built-in step ids are `tap`, `menu`, `across`, `turn`, `hold` (touch) and `tap`, `menu`, `across`, `down`, `digits`, `find`, `move` (desktop). On desktop the quick-items and groups lists stay usable (arrows, typing, Enter, Backspace) while their step shows, and the steps name the arrow that opens a group at the nook's current spot; the move step spotlights the nook options once they open. The callout keeps clear of the spotlight, a swipe's path, any open list and whatever the nook draws during a step (the hold-Alt panel, a strip, the Move nook outlines and caption, a toast), and on a phone sits in the half of the screen away from the nook. Where the menu leaves too little room, the callout takes the largest room left with its line scrolling, and as a last resort covers only the menu's groups, never its grip, header or quick items. Built-in text is translated (`x3.tutorial` scope); write your own with the app's i18n.

## Using the nook

What people do with the nook, the same in every app. It has three depths:

| Depth | Touch | Mouse | Keyboard |
|---|---|---|---|
| Quick items: the few things done most here, in fixed places | swipe in | click the nook, then Quick items | Alt+← / Alt+→ (a numbered row), or hold Alt then a digit, or Alt+digit |
| Groups, then their items | swipe in, turn; then in again from a group | click the nook, then a group's tiles | Alt+↑ / Alt+↓, then the arrow toward the app, or Alt+digit |
| Everything: a list or grid of items by command group; unavailable ones dimmed with the reason | tap, or swipe diagonally from the nook | click the nook | Alt+M |
| Find: the app's search inside the menu | the search icon, or just type | the search icon, or just type | Mod+K |

Every nook surface has a shortcut the person can remap in the shortcut editor (`?`):

| Surface | Command | Default |
|---|---|---|
| Quick items row | `nook.across` | Alt+← or Alt+→ |
| Groups list | `nook.down` | Alt+↑ or Alt+↓ |
| Quick item N | `quick.1` … `quick.9` | Alt+1 … Alt+9 (⌥1 … ⌥9) |
| Everything (the menu) | `nook.menu` | Alt+M (⌥M) |
| Nook options | `nook.options` | Alt+, (⌥,) |
| Find | `nook.find` | Mod+K; works inside a text field |
| Keyboard shortcuts (the editor) | `nook.keys` | ? |

On Linux and ChromeOS the browser may take Alt+1 … 9 to switch tabs: the shortcut editor there won't assign Alt+digit to app commands, but always lets the person record Alt+N back onto `quick.N`.

**The menu** has a header that is the search field itself (borderless, "Search…"), with the nook's options button beside it; then the quick items; then one section per command group, under a text heading. A quick item is a shortcut: it also stays in its group, so the full list through the groups is always complete and in the same place, while the quick items change with the context. The menu has no close button: Escape, a press outside, Android Back or a sheet's grip close it, as for every popover. It shows its items in one of two layouts, the `nook.view` preference:

| Layout | Each item |
|---|---|
| **List** (the default) | a row: its icon, its whole name (it wraps, never cut short), its description, and at the end its value (a choice or range preference), a switch (a toggle preference) or its shortcut, where there is room |
| **Grid** | a tile: its icon, with a toggle preference's pressed state or a choice or range preference's value; a tooltip names it on desktop, a long-press on touch; a command without an icon shows its name |

**Menu layout** in the nook options (or the preferences screen) switches between them; the menu keeps its size, focus stays on the same item and the item at the top of the view stays in place. Both layouts have the same sections, order, search, long-press card and keys. An unavailable item is dimmed and stays on one line: its reason is its description for screen readers and its tooltip on desktop, and picking it shows the reason under the header. Arrow keys move through the grid as drawn; in the list Up and Down move and Home and End go to its ends. The items are one Tab stop and Tab cycles the search field, the header's buttons and the items (focus never leaves into the page behind the menu), typing jumps to the search, and closing puts focus back on the app element that had it. The quick items read in the same order as the rows below it, in either text direction. The nook's own items (Move nook, Nook options, and `nook.toggle` where the app lets people turn the nook off) are not listed in the groups: the header's options button and holding the nook reach them, and search finds them. A grid tile focused by the menu opening or by the search clearing shows no tooltip until a key moves focus. **Mod+K**, when no search or palette is installed, opens the menu with its search field focused; Alt+M opens the menu with no search. While a search narrows the results, a bottom sheet keeps its height.

**Search** inside the menu is the app's own [app search](./?c=%2Fapp-search.md): commands, preferences (with live controls) and the app's sources. Typing in the field, or anywhere in the list or grid, searches.

**A long-press on an item** (or right-click, Shift+F10) opens a small card: the item's name, its description, then **Add to quick items** or **Remove from quick items**, and **Change shortcut** when the nook has the keymap driver and the device has a keyboard. It never runs the item.

**Going back.** Search results, a question asked in the field (a choice, a parameter), a tile's card, and the nook's options opened from the menu's header are one level down: each has a **Back** arrow at the start of its header (it points the other way in right-to-left text). Back, Backspace (unless you are editing text in a field) and Android Back go up one level; Escape closes the menu from any level. The list or grid itself has no Back.

**Nook options** (hold the handle and let go on touch; right-click, Shift+F10 or Alt+, on desktop) is the nook's own menu: Keyboard shortcuts (with the keymap driver, on a device with a keyboard), Quick items, Menu layout (list or grid), Show the tour, Move nook, Handle (minimal or standard), Swipe sensitivity and Vibration (touch), Hints while holding a key (keyboard), Turn the nook off (only when `optional`), and Reset nook for this app. Apps cannot add to it.

**Moving it.** With a mouse or pen, press the handle and drag; on touch, hold the handle until the ring fills, then drag. Every spot on offer is outlined and the nearest lit; letting go places it and Escape cancels. From **Move nook** with a touch screen as the main input, tap an outlined spot to place the nook (nothing else opens). By keyboard, choose **Move nook** (or run `nook.move`): arrow keys pick the spot, Enter places it.

**First run.** Until the nook is opened for the first time, a small banner beside it, with a tail pointing at the handle, says what it is: "This is nook. Tap or swipe in to open." on touch, "This is nook. Click or press Alt+M to open." with a keyboard (the keys are the menu's as bound now, so a remapped key shows), or the app's own `{text}`. An ✕ at its end (named "Dismiss", a 44 px target) puts it away. Once the nook has been opened by any route (a tap, a swipe, a key, the app's own menu button) or the banner dismissed, it never shows again in that app; **Reset nook for this app** brings it back. It is a note, not an announcement, keeps clear of the app's bars (`--x3-app-inset-*`), and steps aside while a strip, the move outlines or the tour shows; the tour's `offer` banner takes its place. In forced colours the banner and its tail keep a border. Turn it off with `hint: 'off'`.

### On touch

A gesture starts on the nook, or near it (the swipe zone), and belongs to it until the finger lifts: nothing underneath reacts. Try it in the phone below, an audiobook app with the nook over its tab bar; its width presets show the 4, 5 and 6 slot cases, **Rotate** turns it, and **Open full size** shows it at 1:1 (scaled down to fit a window smaller than the phone), with Close in a row of its own above it.

<deck-demo id="x3-nook-touch" src="/demos/nook-touch.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

| Gesture | Does |
|---|---|
| Tap the sliver, or near it on nothing of the app's | Opens the menu (screen readers: double-tap) |
| Swipe **in** (toward the middle) | The **quick items** fade in as a row at your finger's height, running inward from it. The item under your finger lights up and the caption says what letting go does; let go to run it |
| Then **turn** (up from a bottom spot, down from a top one) | The **groups** appear as a column from where your finger turned, and the row fades out. Slide along it to pick a group; let go on one to open the menu at it |
| Then **in** again | That group's **items** appear as a row at your finger, and the column fades out; let go on one to run it. When they don't all fit, the last slot is **More…**, which opens the menu at that group |
| Turn on a choice or range (a preference, or a command whose one param is one) | Its options (or a gauge) open at your finger; keep sliding to move through them and let go to pick. Items with this have a small caret |
| Move back the way you came, past where the current part began | Cancels the whole gesture: everything fades out and nothing runs. Letting go with nothing picked cancels too ("Let go to cancel") |
| Swipe **diagonally**, starting on the nook itself | The menu opens when you let go (a quick flick does too) |
| Hold until the ring fills, then let go | Opens nook options |
| Hold until the ring fills, then drag | Moves the nook |
| Let go on a preference that asks, or a command with params | A few options replace the row as buttons; a range gets − and + around a slider; anything else (many options, typed values, several parameters) opens the menu, asking there |

The same model holds wherever the nook sits; the spot decides which way is inward and which way the turn goes. At a side middle the turn goes toward the larger room. At the top and bottom middles inward is up or down, so the parts swap: in vertically, turn sideways for the groups, then vertically again for the items; there, gestures start on the handle only.

**Near the nook, scrolling wins.** A swipe in can start anywhere in the zone, except over something that moves sideways itself: content that scrolls sideways, a page that does, a pinch-zoomed screen, or an element whose `touch-action` handles horizontal panning itself (a carousel, swipe-to-delete rows, a map). There the page gets the swipe, untouched. A gesture another control already owns stays its own. A swipe that starts on the handle is always the nook's. With `frame.trace` on, the trace says why the zone stood aside (`zone: 'yield'` with `why`: `scroll`, `touch-action`, `page` or `zoom`). Touch screens show 4 to 6 quick slots depending on width (4 at 320 px, 5 at 390 px, 6 at 430 px and on tablets); with a keyboard there are up to 9. Interrupted gestures (the nook turns off, the screen rotates, a dialog opens) run nothing. **Swipe sensitivity** changes how far a swipe travels before its direction is decided. To get the touch gestures on a device without a touch screen (a demo, a kiosk), install in touch mode: `install(document, {input: 'touch'})` ([Mobile vs desktop](./?c=%2Fmobile-desktop.md)).

### On desktop

- **Hold Alt (⌥)** for about half a second: the quick items appear beside the nook in one row, numbered 1 to N from left to right, with the nook's other live Alt shortcuts listed once each below it. Press a digit while holding to run that item. **Alt+digit** runs one without waiting.
- **Alt+← / → and Alt+↑ / ↓** open the quick items and the groups as numbered lists that screen readers can read. Move with the arrows, Enter or Alt+digit picks, the arrow toward the app opens a group, typing filters, Backspace goes back one level, Escape closes.
- **Sequences** such as `g d`: after a short pause, the keys that can follow appear beside the nook.
- **The nook button is not a Tab stop** (pressing it never takes focus from the app): the keyboard reaches it by its shortcuts. It stays a named button for screen readers and the pointer. A click on the sliver, or near it on nothing of the app's, opens the menu.
- A quick item that asks, picked by key, answers in the same row: a choice becomes its options numbered 1 to n (press a digit to pick); a range becomes its value (← → step it, Shift for ×10; let go of Alt or press Enter to set it, Escape to leave it).

The demo below is a flashcard app with the nook over its status bar, in a 704 px wide window; it defines a few preferences (Card size, Show card count, Cards per session), which the menu's search finds and changes in place. Click inside it first: it is its own page.

<deck-demo id="x3-nook-desktop" src="/demos/nook-desktop.js"></deck-demo>

## Accessibility

- Nothing needs a gesture or a held key. A single tap or click opens the menu, which lists every item with its value or reason; the gestures are shortcuts to the same items. The touch layer and hold row are `aria-hidden` and never take focus.
- Screen readers reach the nook through the app's own menu button (`openMenu`), so every app keeps one, such as a "More" tab. The handle stays a named button out of the Tab order; the keys (Alt+M and the rest) are the keyboard's way in.
- People who need a bigger target choose the standard handle (`nook.handle`) in the nook options or the preferences screen. In forced colours the sliver keeps a visible outline.
- The button is named "Nook", with `aria-haspopup` and `aria-expanded`. Every item in the list or grid is a button named by its item, with `aria-pressed` on a toggle preference and its reason as the description when unavailable; shortcuts go in `aria-keyshortcuts`.
- During a touch gesture a polite status message says what letting go would do ("Let go to run Speed", "Let go to open Playback", "Let go to cancel"), and so does the caption beside the finger, and a moving nook is named by its spot ("Let go to move to Top left"). Forced colours keep the rows' boundaries and selection; reduced motion switches between parts with no fade and drops the option scale; options and strip controls are at least 44 px.

## Customising

- Theme with the shared tokens, plus `--x3-nook-size` (the circle's size, the sliver's length), `--x3-nook-bg` (the circle's or the sliver's fill), `--x3-nook-fg`. `::part(handle)` is the button. For your own mark, define a `nook` icon with `ui.icons.define('nook', …)` before installing the nook.
- Chrome text is in the `x3.nook` i18n scope (English and Spanish ship). Add a catalogue for that scope to translate or reword it.

## Reference

### The nook driver

| Member | Description |
|---|---|
| `frame` | the connected `<x3-nook-frame>` that owns the nook keys, or null |
| `scope(name, commands, {takeover})` | a nook scope; returns a disposer |
| `openMenu({anchor, placement})` | open the menu at an app element |
| `drivers` | the drivers it was installed with: `{toast, keymap, palette, search, tutorial}` |
| `preferenceDefs` | the nook's preference definitions by preference name |
| `css.frame` | the frame's stylesheet (the frame adopts it itself) |
| `dispose()` | stops every frame; frames connected later stay inert until the nook is installed again |

### `<x3-nook-frame>` members

| Member | Description |
|---|---|
| `mode` | `on` or `off` |
| `position`, `orientation`, `spots`, `movable` | the spot now (`bottom-right`, `bottom-left`, `top-left`, `top-right`, `left-center`, `right-center`, `top-center` or `bottom-center`), `portrait` or `landscape`, the spots on offer in this orientation, and whether any is |
| `blockedPositions` | the spots the app blocks, `{portrait: [...], landscape: [...]}`; settable |
| `setPosition(spot)` | move to a spot, stored for this orientation |
| `placement` | the [place](./?c=%2Fplace-layers.md) placement that opens inward from the handle |
| `quick()`, `quickContext()`, `pinQuick(name, on = true)` | the quick slots now, the current context key, and pin or unpin an item in it |
| `items()`, `item(name)` | every item: the commands' states and the `quick` preferences as items (with `pref`, `type`, `value`, `options`); one by name |
| `apply(item, value, {source})` | operate an item: a preference is set to `value`; a command runs with it as its payload (a bare value fills a one-field command's param) |
| `listen(type, fn)` | listen for `change` or `registry` on both registries items come from; returns an off function |
| `openMenu({anchor, placement})` | open the menu at an app element |
| `open(view, {at})`, `close()`, `toggle(view)` | open `menu`, `options`, `quick-items`, `find`, `palette`, `keys` or `move`; close every surface; toggle a view. `find` opens the search driver, else the palette driver, else the menu's field |
| `suspended` | true under an app modal |
| `state` | a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) of `{mode, suspended, handle, prefs, position}`; commands that depend on the nook follow it |
| `prefs`, `setPref(patch)`, `reset()` | the resolved preferences; set some by name; every nook preference back to its default |
| `tutorial`, `tour(at)` | how the tour starts (`auto`, `offer` or `off`); show the tour |
| `scope(…)`, `drivers`, `fields` | the driver's `scope` and `drivers`, and the adaptive fields driver |
| `say(message, options)`, `t(text)` | show a toast through the toast driver (nothing without one); translate nook chrome text |

Removing the frame removes its commands, anchors, inset, spot properties and listeners, and the driver's `frame` becomes null.

### Module exports

From `@3sln/x3/nook`: `install`, `DEFAULTS` (each preference's default), the DOM-free model `quickSlots`, `menuGroups`, `capFor`, `isQuick`, and the position rules `SPOTS`, `orientationOf`, `resolveSpot`. `@3sln/x3/nook/touch` exports the touch layer factory. `@3sln/x3/nook/tutorial` exports `tutorial(options)`, `medium(ui)` and `TUTORIAL_CSS`.

## See also

[Commands](./?c=%2Fcommands.md), [Preferences](./?c=%2Fpreferences.md), [App search](./?c=%2Fapp-search.md), [Keymap](./?c=%2Fkeymap.md), [Guided tours](./?c=%2Ftour.md), [Mobile vs desktop](./?c=%2Fmobile-desktop.md).

---
title: Command palette
summary: "@3sln/ui/palette: the commands view on the quick pick. Grouped sections with labels, icons and key hints, unavailable commands hidden, context chips, toggles that stay open, choices and ranges that ask in the same field, recents, Mod+K."
tags: [composition, palette, commands, overlay]
slug: palette
---

# Command palette

`@3sln/ui/palette` is the [command registry](./?c=%2Fcommands.md) seen through the [quick pick](./?c=%2Fpick.md): type, see commands grouped as the app grouped them, press Enter. It is a composition (about 2 KB on top of pick): importing it adds `ui.palette`, the `<x3ui-command-palette>` element and the `palette.open` command, and core never imports it.

<deck-demo id="x3ui-palette" src="/demos/palette.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/palette';

const ui = install(document, {app: 'docs'});
ui.palette.open();           // or press Mod+K / Mod+Shift+P
```

```html
<!-- or declaratively; keys="" is optional, show-unavailable too -->
<x3ui-command-palette keys="Mod+K, Mod+Shift+P"></x3ui-command-palette>
```

## What it shows

- **Sections are command groups.** Within a group, higher `priority` first, then registration order. Groups that hold something that is live *because of the current context* come first.
- **Each row** is the command's label, `description`, `icon`, and its first key as a hint (formatted for the platform, so `⇧⌘P` on a Mac). The hint always matches what the key does now, remaps included.
- **Context chips.** A command with a `when` shows its context as chips ("Select next row · Table is focused"), so a user can see why it is offered here. Negated terms are not shown.
- **Unavailable commands are hidden.** A disabled command, one whose `when` is false and one inside a dialog it does not belong to are not listed. `show-unavailable` (or `showUnavailable: true`) lists them dimmed with the reason instead, for a help or teaching view. `listed: false` commands are never shown.
- **State.** A toggle shows its switch, a choice its current option, a range its formatted value. Ticks (a player's position, say) repaint those cells in place: the highlight and the rows do not move.
- **Typing filters** on label, group, description and aliases, accent- and case-blind, every word must hit somewhere, and label hits rank first with the matched text highlighted. A leading `>` is ignored, so the same text works in a [search](./?c=%2Fpick.md) that offers commands among other sources.

## What Enter does

| Command | Result |
|---|---|
| plain (`do`) | the palette closes, **then** the command runs, so focus and the app's context are back where the user was |
| `toggle` | flips, the row updates, the palette **stays open**, nothing is recorded |
| `choice` | asks in the same field: filter the options, pick one |
| `range` | asks in the same field: `±step`, `±bigStep`, or type a number |
| unavailable (shown dimmed) | nothing; the palette stays open |

Every run goes through `ui.commands.invoke(name, value, {source: 'palette'})`, the same path as a button or a key. Commands that closed the palette are remembered and offered first, as "Recent", next time (the [pick's recents](./?c=%2Fpick.md), stored as `palette`).

Opening the palette moves focus into it, but the surface freezes the [context](./?c=%2Fcontext.md), so a command that needs `table.focused` is still there when the palette was opened from the table. The list re-queries when commands are registered or removed, or when *which* commands are available changes (a manual context flag flipping while it is open), and repaints in place on everything else.

## Opening it

| | |
|---|---|
| `ui.palette.open(text?)`, `.close()`, `.pick` | the shared palette (created on first open) |
| `palette.open` | a command (`listed: false`, `allowInEditable`) with default keys **`Mod+K`** and **`Mod+Shift+P`**; remap with `ui.keys.remap('palette.open', [...])` (see [keys](./?c=%2Fkeys.md)) |
| `<x3ui-command-palette>` | hidden element: `keys`, `show-unavailable`, `presentation`, `placeholder`; `.open()`, `.close()`, `.palette` |
| `createPalette(ui, {keys, showUnavailable, presentation, placeholder, recents})` | another palette (`keys: false` registers no command) |
| `commandsSource(ui, {showUnavailable, label, order})` | the pick source, for a search that includes commands |

**Mod+K ownership.** `palette.open` binds Mod+K at priority -10. A mounted [`<x3ui-search>`](./?c=%2Fsearch.md) (priority 0) wins Mod+K while it is on the page, and the palette keeps Mod+Shift+P; with no search mounted the palette gets Mod+K. When the inline search is hidden by CSS, its key falls back to opening the palette. The nook's `nook.find` (priority -20) yields to both. A key two commands share is shown as a duplicate in the keymap editor: that is expected here, the priority decides.

Registrations stack, so a second element or palette that goes away restores the earlier `palette.open` (and its keys) rather than deleting it.

Both defaults are bound with `allowInEditable`, so they work inside a text field, and neither is on the reserved list (but Mod+Shift+P is the private-window key in Firefox, so remap it if your users live there). An app that uses `Mod+K` for something else (a rich-text editor's link command, say) should pass `keys` or remap.

## Text

Library text lives in the `x3ui.palette` [i18n](./?c=%2Fi18n.md) scope ("Command palette", "Run a command…", "No commands", "Commands"; Spanish ships). Command labels, groups and descriptions are the app's, already translated.

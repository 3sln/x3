---
title: Command palette
summary: "Press Mod+K, type, and run any command the app has registered."
tags: [composition, palette, commands, overlay]
slug: palette
---

# Command palette

The command palette lists the app's [commands](./?c=%2Fcommands.md) in a [quick pick](./?c=%2Fpick.md): press Mod+K, type, press Enter. Commands appear grouped as the app grouped them, with their icons and shortcuts.

`install(ui, options)` returns the palette, registers the `palette.open` command and defines the `<x3ui-command-palette>` element.

<deck-demo id="x3ui-palette" src="/demos/palette.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import * as commandPalette from '@3sln/ui/palette';

const ui = install(document, {app: 'docs'});
const palette = commandPalette.install(ui);
palette.open();              // or press Mod+K / Mod+Shift+P
```

```html
<!-- or declaratively; keys and show-unavailable are optional -->
<x3ui-command-palette keys="Mod+K, Mod+Shift+P"></x3ui-command-palette>
```

## API

| | |
|---|---|
| `install(ui, {keys, showUnavailable, presentation, placeholder, recents})` | The palette for `ui`: `open(text?)`, `close()`, `pick` (created on first open), `css` (empty: the pick styles itself), `dispose()` |
| `palette.open` | Command (`listed: false`, `allowInEditable`) bound to **Mod+K** and **Mod+Shift+P**. Remap with `ui.keys.remap('palette.open', [...])` (see [keys](./?c=%2Fkeys.md)) |
| `<x3ui-command-palette>` | Hidden element. Attributes `keys`, `show-unavailable`, `presentation`, `placeholder`; methods `.open()`, `.close()`; property `.palette` |
| `createPalette(ui, {keys, showUnavailable, presentation, placeholder, recents})` | Another palette. `keys: false` registers no command |
| `commandsSource(ui, {showUnavailable, label, order})` | A pick source of commands, for a search that includes them |

## What it shows

- **Sections are command groups.** Within a group: higher `priority` first, then registration order. Groups with a command made available by the current context come first.
- **Each row** shows the command's label, `description`, `icon`, and its first shortcut formatted for the platform (`⇧⌘P` on a Mac). The shortcut shown always reflects remaps.
- **Context chips.** A command with a `when` shows the contexts that make it available ("Select next row · Table is focused"). Negated terms are not shown.
- **Unavailable commands are hidden**: disabled ones, ones whose `when` is false, and ones belonging outside the open dialog. Set `show-unavailable` (or `showUnavailable: true`) to list them dimmed with the reason, for a help view. `listed: false` commands never appear.
- **State.** A toggle shows its switch, a choice its current option, a range its formatted value. When state changes (a player's position, say) those cells update in place; rows and the highlight do not move.
- **Filtering** matches label, group, description and aliases, ignoring case and accents. Every word must match somewhere; label matches rank first and are highlighted. A leading `>` is ignored, so the same text works in a [search](./?c=%2Fsearch.md) that includes commands.

## What Enter does

| Command | Result |
|---|---|
| plain (`do`) | The palette closes, **then** the command runs, so focus and context are back where the user was |
| `toggle` | Flips; the row updates and the palette **stays open**; not added to recents |
| `choice` | Asks in the same field: filter the options, pick one |
| `range` | Asks in the same field: `±step`, `±bigStep`, or type a number |
| unavailable (shown dimmed) | Nothing; the palette stays open |

Every run goes through `ui.commands.invoke(name, value, {source: 'palette'})`, like a button or a key. Commands that closed the palette appear first next time, under "Recent" ([pick recents](./?c=%2Fpick.md) stored as `palette`).

The palette keeps the [context](./?c=%2Fcontext.md) it was opened from: a command that needs `table.focused` is still listed when the palette was opened from a table. The list updates when commands are added or removed or when their availability changes.

## Shortcuts

- **Mod+K and other owners.** `palette.open` binds Mod+K at priority -10. A mounted [`<x3ui-search>`](./?c=%2Fsearch.md) (priority 0) takes Mod+K while it is on the page, and the palette keeps Mod+Shift+P. If the search is hidden with CSS, Mod+K opens the palette. The nook's `nook.find` (priority -20) yields to both. The keymap editor shows Mod+K as shared; that is expected, priority decides.
- **Both defaults work inside text fields** (`allowInEditable`). If your app uses Mod+K for something else, such as a rich-text link command, pass `keys` or remap. Mod+Shift+P opens a private window in Firefox; remap it if that matters to your users.
- **Registrations stack.** When a second palette or element is removed, the earlier `palette.open` and its keys come back.

## Text

Library text is in the `x3ui.palette` [i18n](./?c=%2Fi18n.md) scope ("Command palette", "Run a command…", "No commands", "Commands"; English and Spanish ship). Command labels, groups and descriptions come from your app.

---
title: Command palette
summary: "Press Mod+K, type, and run any command the app has registered."
tags: [composition]
slug: command-palette
---

# Command palette

`@3sln/x3/command-palette` lists the app's [commands](./?c=%2Fcommands.md) in a [quick pick](./?c=%2Fpick.md): press Mod+K, type, press Enter. Commands appear grouped as the app grouped them, with their icons and shortcuts.

`install(ui)` returns the palette over `ui.commands` ([commands](./?c=%2Fcommands.md)), registers the `palette.open` command and defines the `<x3-command-palette>` element. It lists commands only; [preferences](./?c=%2Fpreferences.md) are found and changed in [app search](./?c=%2Fapp-search.md).

<deck-demo id="x3-command-palette" src="/demos/command-palette.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as commandPalette from '@3sln/x3/command-palette';

const ui = install(document, {app: 'docs'});
const palette = commandPalette.install(ui);
palette.open();              // or press Mod+K / Mod+Shift+P
```

```html
<!-- or declaratively; keys and show-unavailable are optional -->
<x3-command-palette keys="Mod+K, Mod+Shift+P"></x3-command-palette>
```

## API

| | |
|---|---|
| `install(ui, {keymap, shortcuts, showUnavailable, presentation, placeholder, recents})` | The palette for `ui` over `ui.commands`. `keymap` (the [keymap](./?c=%2Fkeymap.md) driver) adds the **Add shortcut** row action. `shortcuts` are the keys of `palette.open` (`false`: no command). Returns `open(text?)`, `ask(name, {source})` (open at a command's params, then run it), `close()`, `pick` (created on first open), `css` (empty: the pick styles itself), `dispose()` |
| `palette.open` | Command (`listed: false`, `allowInEditable`) bound to **Mod+K** and **Mod+Shift+P**. Remap with `ui.bindings.remap('palette.open', [...])` (see [key bindings](./?c=%2Fkey-bindings.md)) |
| `<x3-command-palette>` | Hidden element, over `ui.commands`. Attributes `keys` (its shortcuts), `show-unavailable`, `presentation`, `placeholder`; methods `.open()`, `.close()`; property `.palette` |
| `createPalette(ui, {keymap, shortcuts, showUnavailable, presentation, placeholder, recents})` | Another palette. `shortcuts: false` registers no command |
| `commandsSource(ui, {showUnavailable, label, order})` | A pick source of commands, for a search that includes them |

## What it shows

- Sections are command groups, also while typing: the rows that match stay under their group, ranked within it, and groups are ordered by their best match. Within a group: higher `priority` first, then registration order. Groups with a command made available by the current context come first.
- Each row shows the command's label, `description`, `icon`, and its first shortcut formatted for the platform (`⇧⌘P` on a Mac). The shortcut shown always reflects remaps.
- A command with a `when` shows the contexts that make it available ("Select next row · Table is focused"). Negated flags are not shown.
- Unavailable commands are hidden: disabled ones, ones whose `when` does not hold, ones whose cells are still loading or failing, and ones belonging outside the open dialog. Set `show-unavailable` (or `showUnavailable: true`) to list them dimmed with the reason, for a help view. `listed: false` commands never appear.
- When a label, icon or availability cell fires, rows update in place; rows and the highlight do not move.
- Filtering matches label, group, description and aliases, ignoring case and accents, with the same matcher as [app search](./?c=%2Fapp-search.md): word starts, abbreviations ("txt sz" finds Text size) and one transposition ("srot" finds Sort notes). Every word must match somewhere; label matches rank first and are highlighted (from a two-character query). A leading `>` is ignored, so the same text works in an [app search](./?c=%2Fapp-search.md) that includes commands.

## What Enter does

| Command | Result |
|---|---|
| without `params` | The palette closes, **then** the command runs, so focus and context are back where the user was |
| with `params` | Asks for them the way their shape suits ([how the params are asked](./?c=%2Fcommands.md)): one param in the same field, a few choices as steps, anything else as a form in place of the list; each starts from the value it last ran with, then it runs with them all |
| unavailable (shown dimmed) | Nothing; the palette stays open |

**Add shortcut.** With a `keymap`, the highlighted (or hovered) row that has no shortcut shows a keyboard button beside it (a sibling of the option, labelled "Add shortcut", not inside it), and **Alt+Enter** (⌥↩ on Mac) does the same from the field, for any row: the palette closes and the [shortcut editor](./?c=%2Fkeymap.md) opens in a dialog at that command, its Add button focused, so Enter and a chord bind it. The field's description tells screen-reader users about Alt+Enter; it is dropped inside a step and on touch-only devices, where the button is not shown either.

A step shows a Back button with the command's name, and the field's placeholder names what it asks. Back and Backspace on an empty field each go back one step (to the previous parameter, then to the command list with the text you had typed and the command that opened the step highlighted). Escape closes the palette, from a step too. Options in a step are enabled; only commands that are unavailable are dimmed.

Every run goes through `ui.commands.invoke(name, payload, {source: 'palette'})`, like a button or a key. Commands that closed the palette appear first next time, under "Recent" ([pick recents](./?c=%2Fpick.md) stored as `palette`).

The palette freezes the [app context flags](./?c=%2Fapp-context-flags.md) (`ui.flags`) while open, so it keeps the context it was opened from: a command that needs `table.focused` is still listed when the palette was opened from a table. The list updates when commands are added or removed or when their availability changes.

## Shortcuts

- The palette answers a command with params that a key or a bound button triggered without a payload: it opens at that command's first param (`commands.configure({ask})`), and runs it once they are given.

- `palette.open` binds Mod+K at a low priority, so it gets Mod+K only when no [app search](./?c=%2Fapp-search.md) is mounted. It always keeps Mod+Shift+P. See "Mod+K" in App search for who owns the chord.
- Pressing the opening chord again inside the open palette closes it.
- Both defaults work inside text fields (`allowInEditable`). If your app uses Mod+K for something else, such as a rich-text link command, pass `keys` or remap. Mod+Shift+P opens a private window in Firefox; remap it if that matters to your users.
- Registrations stack: when a second palette or element is removed, the earlier `palette.open` and its keys come back.

## Text

Library text is in the `x3.command-palette` [i18n](./?c=%2Fi18n.md) scope ("Command palette", "Run a command…", "No commands", "Commands", "Add shortcut"; English and Spanish ship). Command labels, groups and descriptions come from your app.

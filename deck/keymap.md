---
title: Keymap
summary: "A shortcut editor, hold-a-modifier hints and sequence hints, with each user's changes saved per app."
tags: [composition]
slug: keymap
---

# Keymap

`@3sln/ui/keymap` lets users see, change and keep their keyboard shortcuts. Holding a modifier or starting a sequence shows what can follow. The editor lists every command and lets users change, remove and add shortcuts, with a value for a command's parameter and a condition for when each works. Shortcuts run commands; [preferences](./?c=%2Fpreferences.md) are not listed (register a command that sets one to give it a shortcut). Changes are saved for the app.

<deck-demo id="x3ui-keymap" src="/demos/keymap.js"></deck-demo>

## Setup

`install(ui, {commands})` takes the [commands](./?c=%2Fcommands.md) driver (and uses its key-bindings and flags drivers) and returns the keymap driver. It defines `<x3ui-key-hints>` and `<x3ui-keymap-editor>`, which use the driver of their own document.

```js
import * as keymap from '@3sln/ui/keymap';

const km = keymap.install(ui, {commands: cmd});   // cmd: the commands driver (see Install)
km.load();                                         // apply this user's changes for the app id
document.body.append(document.createElement('x3ui-key-hints'));          // hold Alt, press g...
preferencesPanel.append(document.createElement('x3ui-keymap-editor'));      // a list the user can change
```

| Option | |
|---|---|
| `commands` | the commands driver (`km.commands`; its `bindings` and `flags` are `km.bindings` and `km.flags`) |
| `bindings`, `flags` | without `commands`: the [key-bindings](./?c=%2Fkey-bindings.md) driver (and its flags). The editor then lists the driver's records only: a command with no shortcut cannot be given one |
| `storage` | replaces `localStorage`; `null` keeps changes for this session only |
| `tabDigits` | whether the browser takes Alt+digit (default: Linux and ChromeOS) |
| `dodo` | the [dodo](https://github.com/3sln/dodo) instance the editor renders with (default: one shared instance, loaded when the first editor renders) |
| `toast` | the [toast](./?c=%2Ftoast.md) driver: Reset all offers Undo there (without one, Undo shows inline) |

The user's changes are a **layer** over the app's [binding records](./?c=%2Fkey-bindings.md): new keys, a new condition or a new value for an app record (removing one is new keys `[]`), and records the user created.

| Call | What it does |
|---|---|
| `load(app?)` | Reads the saved layer, applies it and returns `{applied, dropped}`. `app` defaults to the id given to `install(document, {app})` ([Install](./?c=%2Finstall.md)). Call once at start-up |
| `add({command, keys, args?, when?})` | A new shortcut for any command. Returns its id. Without `when` it works wherever the command does |
| `change(id, {keys?, when?, args?})` | New keys, condition or payload for a record, an app's or the user's. `when: undefined` goes back to the app's condition; `args: undefined` to the app's payload |
| `remove(id)` | A user's record goes; an app record loses its keys until reset |
| `remap(id, keys)` | `change(id, {keys})`; `null` resets |
| `reset(id?)` | One record back to the app's (a user's record is removed), or everything |
| `restore(layer)` | Replaces the whole layer with one `user()` returned (what Undo does) |
| `user()` | A copy of the saved layer |
| `edit(command?)` | Opens the editor in a dialog, at `command` (its Add button focused). Resolves when it closes |
| `validate(id, keys, {when}?)` | the key-bindings driver's `validate` plus the editor's refusals (below) |
| `reserve(chord, reason)` | Makes the editor refuse a chord, showing your reason. Returns an undo function |
| `configure({holdHints, holdMod, holdDelay, seqDelay, holdOverLayers})` | Hint options (below). Returns the current values |
| `start()` | Starts hold and sequence hints without an element. Counted; returns a stop function |
| `pause()` | Suspends hints while something else owns the keyboard. Returns a release function |
| `keyboard` | `true` once a hardware key has been used this session |
| `css.hints` | The hints element's stylesheet (it adopts it itself) |
| `dispose()` | Stops listening and removes the user's records from the key-bindings driver |

A condition (`when`) the user picks is data: a flag id, `{not}`, `{all: […]}` or `{any: […]}` over the flags driver's flags (`toData()` in [App context flags](./?c=%2Fapp-context-flags.md)). `change` and `add` take that data or a cell built from flags with `all`/`any`/`not`; an app cell cannot be saved.

Events on the driver: `change` (the layer changed, in this tab or another), `keyboard` (a hardware key was used), `hold` (`{fam, candidates}` or `null`) and `sequence` (`{prefix, candidates}`, `{deadEnd, prefix}` or `null`). Listen to these to build your own hint display. `holdOverLayers(topModal) → boolean` lets hold hints show over a modal that has its own shortcuts (the nook uses this).

### Saved changes

The layer is stored under `x3ui:v1:app:<app>:keys`:

```json
{"v": 1,
 "change": {"note.bold": {"keys": ["Alt+B"]}, "player.toggle": {"when": {"all": ["player.focused"]}}, "player.rate#1": {"args": {"rate": 1.5}}},
 "add": [{"id": "user:lq3x1", "command": "player.rate", "keys": ["Shift+2"], "args": {"rate": 2}}]}
```

- Until you call `load()`, changes are kept in memory only.
- Reading never throws: blocked storage or bad data means "no changes". If saving fails, the change still holds for the session.
- A change for a record that isn't registered yet is kept and applies when it appears.
- A saved combo that no longer parses, or is now reserved, is skipped and listed in `load()`'s `dropped`; so is a saved condition when there is no flags driver.
- Changes from another tab apply live.

## Hints

Hold **Alt** (Option) to see the Alt shortcuts that would run right now, each with the contexts that make it live; hold **Mod** (Ctrl; Cmd on Mac) for Mod shortcuts. After the first key of a sequence such as `g h`, the overlay lists what can follow. The overlay takes no focus and changes nothing.

| Option | Default |
|---|---|
| `holdHints` | `true` |
| `holdDelay.Alt` | 450 ms |
| `holdDelay.Mod` | 900 ms |
| `holdMod` | `true`, but `false` on Mac |
| `seqDelay` | 300 ms |

The hold overlay appears only when the modifier is pressed alone and held, with no other key, pointer press, open modal or IME composition, and for Alt not inside a text field. Keydowns are never blocked. To wait indefinitely for the next key of a sequence, set `bindings.configure({sequenceTimeout: Infinity})` ([sequences](./?c=%2Fkey-bindings.md)).

### `<x3ui-key-hints>`

Add one per page. It takes no pointer events and no focus, and sits at the bottom inline-end corner of the visible viewport (unless a provider such as the nook places it), moving to the top corner when it would cover the focused element. It shows up to 12 rows, then "N more", and announces what can follow in a polite live region. It fires a composed `x3ui-hints` event each time it paints.

## `<x3ui-keymap-editor>`

Lists every listed command (`listed !== false`), and any other command or binding record that has a shortcut, grouped, with its shortcuts and **condition chips**. Chips of a live binding are highlighted and update as flags change. A filter box matches label, group and chip text.

- `editor.filter = row => boolean` hides rows (`row` is `{id, command, label, group, keys}`; the nook hides its empty quick slots).
- `editor.reveal(command)` scrolls to a command and focuses its Add button; a `command` attribute does that on connect.
- The editor renders when first connected; `editor.ready` resolves once it has. Rows update in place as shortcuts change anywhere, without losing focus, scroll position or a recording in progress.

Each row shows its shortcuts as buttons and an **Add shortcut** button. Pressing a shortcut opens its panel: **Change keys**, **Remove**, its value, and **Advanced** (the condition). Changes save at once. **Reset** restores a row; **Reset all** asks first, then offers Undo.

### Recording

A chord with Ctrl, Alt or Cmd is taken at once; a plain key waits about a second for a second key, so `g h` is two presses and `?` is one. What is recorded fires on the same keypress on any layout (AZERTY, QWERTZ, Dvorak, Mac Option). Escape cancels; Backspace removes the shortcut being changed. While recording, no command runs and no hint shows.

A new shortcut for a command whose parameters are one choice, toggle, range or number field first offers that field's value ("Sort by: Date"): an option, On or Off, or a number. **Ask each time** (the default) leaves it out, so pressing the shortcut asks for it. A command with several parameters always asks. Under **Advanced**, a shortcut can work everywhere, or only when chosen flags are yes, no or either, matching all or any. A condition that is an app cell shows "Set by the app" and cannot be changed.

### Refused shortcuts

The reason shows in the row and is announced; recording continues so the user can try another chord:

| Shortcut | Reason |
|---|---|
| Reserved by the browser or OS (`Mod+W`, `Mod+Tab`, `F5`, `Tab`, Escape…; on Mac also ⇧⌘[ ], ⌥⌘I, ⌘`) | The page never receives it. The list covers the common chords, not all of them: add your own with `reserve()` |
| `Alt+1`…`Alt+9` on Linux and ChromeOS | The browser uses them to switch tabs. Allowed for the nook's `quick.1`…`quick.9`. Override detection with `tabDigits` |
| `Alt+E U I N` and `` Alt+` `` on Mac | They start an accent |
| Anything added with `reserve()` | Your reason |
| A key that starts a sequence, or a sequence it would hide (`g` against `g h`) | One would hide the other; the other command is named |

### Clashes

If another shortcut already uses the key in the same context, the row offers **Use here** (the other shortcut loses the key), **Swap** (when changing a shortcut and exactly one clashes: the other takes this one's old key) and **Cancel**. The same key in a different context is not a clash: a note names the other commands, and the most specific context wins.

### Keyboard and touch

Tab reaches each shortcut, then the row's Add button. Escape closes a panel (and so does Android Back, where the browser has `CloseWatcher`); focus returns to the control that started each action. On a device with no fine pointer, recording is off until the session has seen a hardware key (a chord with Ctrl, Alt or Cmd, Tab, Escape, an arrow, or any key outside a field); changing a value or condition, Remove and Reset still work.

`keymap.edit()` opens the editor in a dialog named "Keyboard shortcuts", with a search field and **Done** pinned above the scrolling list (on a phone, above the on-screen keyboard).

## Text

Text is in the `x3ui.keymap` [i18n](./?c=%2Fi18n.md) scope (English and Spanish ship), including key names (Ctrl, Alt, Shift, Space, "then"). Shortcut text uses the document's language, so tooltips, menus and hints say "Mayús" in Spanish; the elements use their own locale.

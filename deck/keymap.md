---
title: Keymap
summary: "Let users see, change, add and keep keyboard shortcuts: hold-a-modifier hints, sequence hints, and a shortcut editor that saves their changes per app."
tags: [composition, keys]
slug: keymap
---

# Keymap

`@3sln/ui/keymap` lets users see, change and keep their keyboard shortcuts. Holding a modifier or starting a sequence shows what can follow. The editor lists every command and lets users change, remove and add shortcuts, with a value for a choice or a range and a condition for when each works. Changes are saved for the app.

<deck-demo id="x3ui-keymap" src="/demos/keymap.js"></deck-demo>

## Setup

`install(ui, {commands})` takes the [commands](./?c=%2Fcommands.md) driver (and uses its keys and flags drivers) and returns the keymap driver. It defines `<x3ui-key-hints>` and `<x3ui-keymap-editor>`, which use the driver of their own document. The hint handlers listen only once a hints element is added (or `start()` is called); the driver itself only watches for a first hardware key (`keyboard`).

```js
import {install} from '@3sln/ui';
import * as uiFlags from '@3sln/ui/ui-flags';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
import * as km from '@3sln/ui/keymap';

const ui = install(document, {app: 'studio'});
const cmd = commands.install(ui, {keys: keys.install(ui), flags: uiFlags.install(ui)});
const keymap = km.install(ui, {commands: cmd});
keymap.load();                  // apply this user's changes for the app "studio"
document.body.append(document.createElement('x3ui-key-hints'));   // hold Alt, press g...
settings.append(document.createElement('x3ui-keymap-editor'));    // a list the user can change
```

## The keymap driver

`install(ui, {commands, storage, tabDigits, dodo, toast})`: `commands` is the commands driver (`keymap.commands`; its `keys` and `flags` are `keymap.keys` and `keymap.flags`). Without commands, pass `{keys, flags?}`: the editor then lists the keys driver's records only. `storage` replaces `localStorage` (`null` keeps changes for this session only); `tabDigits` says whether the browser takes Alt+digit (default: Linux and ChromeOS); `dodo` is the [dodo](https://github.com/3sln/dodo) instance the editor renders with (default: one instance shared by every @3sln/ui screen, loaded when the first editor or settings screen renders). `toast` is the [toast](./?c=%2Ftoast.md) driver: Reset all offers Undo there (without one, the editor shows Undo inline).

The user's changes are a **layer** over the app's [binding records](./?c=%2Fkeys.md): new keys, a new condition or a new value for an app record (removing one is new keys `[]`), and records the user created.

| Call | What it does |
|---|---|
| `load(app?)` | Reads the saved layer, applies it and returns `{applied, dropped}`. `app` defaults to the id given to `install(document, {app})` (see [install](./?c=%2Finstall.md)). Call once at start-up, before or after commands are registered |
| `add({command, keys, args?, when?})` | A new shortcut for a command (any command, including one with no shortcut of its own). Returns its id. Without `when` it works wherever the command does |
| `change(id, {keys?, when?, args?})` | New keys, condition or value for a record, an app's or the user's. `when: undefined` goes back to the app's condition; `args: undefined` to the app's value |
| `remove(id)` | A user's record goes; an app record loses its keys until reset |
| `remap(id, keys)` | `change(id, {keys})`; `null` resets |
| `reset(id?)` | One record back to the app's (a user's record is removed), or everything |
| `keyboard` | `true` once a hardware key has been used this session (below); emits `keyboard` once |
| `restore(layer)` | Replaces the whole layer with one `user()` returned (what Undo does) |
| `user()` | A copy of the saved layer (below) |
| `edit(command?)` | Opens the editor in a dialog, at `command` (its Add button focused). Resolves when it closes |
| `validate(id, keys, {when}?)` | the keys driver's `validate` plus the editor's refusals (below) |
| `reserve(chord, reason)` | Makes the editor refuse a chord, showing your reason. Returns an undo function |
| `configure({holdHints, holdMod, holdDelay, seqDelay, holdOverLayers})` | Settings (below). Returns the current values |
| `start()` | Starts hold and sequence hints without an element. Counted; returns a stop function |
| `pause()` | Suspends hints while something else owns the keyboard. Returns a release function |
| `css.hints` | The hints element's stylesheet (it adopts it itself) |
| `dispose()` | Stops listening and removes the user's records from the keys driver |

A condition (`when`) the user picks is data: a flag id, `{not}`, `{all: […]}` or `{any: […]}` over the flags driver's flags (`toData()` in [UI flags](./?c=%2Fui-flags.md)). `change` and `add` take that data or a cell built from flags with `all`/`any`/`not`; an app cell cannot be saved.

`holdOverLayers(topModal) → boolean` lets hold hints show over a modal that has its own shortcuts (the nook uses this).

Events on the driver: `change` (the layer changed, in this tab or another), `keyboard` (a hardware key was used), `hold` (`{fam, candidates}` or `null`) and `sequence` (`{prefix, candidates}`, `{deadEnd, prefix}` or `null`). Listen to these to build your own hint display.

### Saved changes

The layer is stored under `x3ui:v1:app:<app>:keys`:

```json
{"v": 1,
 "change": {"note.bold": {"keys": ["Alt+B"]}, "player.toggle": {"when": {"all": ["player.focused"]}}, "seek.fwd": {"args": {"by": 15}}},
 "add": [{"id": "user:lq3x1", "command": "player.seek", "keys": ["l"], "args": {"by": 10}}]}
```

- Until you call `load()`, changes are kept in memory only.
- Reading never throws: blocked storage or bad data means "no changes". If saving fails (quota, private mode), the change still holds for the session.
- A change for a record that isn't registered yet is kept and applies when it appears.
- A saved combo that no longer parses, or is now reserved, is skipped and listed in `load()`'s `dropped`; so is a saved condition when the keymap has no flags driver.
- Changes from another tab apply live.

## Hold-a-modifier hints

Hold **Alt** (Option) to see the Alt shortcuts that would run right now, each with the contexts that make it live. The overlay moves to the top corner when it would cover the focused element. Hold **Mod** (Ctrl; Cmd on Mac) for Mod shortcuts. The overlay takes no focus and changes nothing: finish a chord and it runs as usual and the overlay closes.

| Setting | Default |
|---|---|
| `holdHints` | `true` |
| `holdDelay.Alt` | 450 ms |
| `holdDelay.Mod` | 900 ms |
| `holdMod` | `true`, but `false` on Mac |

The overlay only appears when the modifier is pressed alone and held: no pointer button down, no open modal, not mid-IME composition, not AltGr, and for Alt not inside a text field (where Option types characters). It does not appear when:

- any other key is pressed during the delay;
- the pointer is pressed, moves more than 8 px, or the wheel turns; the window loses focus; the page is hidden;
- the modifier is released before the delay (a tap keeps the browser's own Alt behaviour, such as the Windows menu bar);
- no shortcut would run.

Keydowns are never blocked. When a hint was shown, the keyup that ends it is blocked, so holding Alt to look does not also open the Windows menu bar.

## Sequence hints

After the first key of a sequence such as `g h`, the overlay lists what can follow after 300 ms (`seqDelay`), so typing `g h` quickly doesn't flash it. It hides when the sequence ends, however it ends (see [sequences](./?c=%2Fkeys.md) for what ends one quietly and what shows a dead end). When the overlay would cover the focused element, or the editor's shortcut for the sequence, it moves to the top corner; the hold overlay moves away from the focused element the same way. To wait indefinitely for the next key, set `kb.configure({sequenceTimeout: Infinity})`.

## `<x3ui-key-hints>`

Add one per page. It takes no pointer events and no focus. Its list is readable, and a polite live region announces what can follow once per prefix ("G: then H Home, D Docs"). Controls also carry `aria-keyshortcuts`. It shows up to 12 rows, then "N more".

It sits at the bottom inline-end corner of the visible viewport, so it stays in view when an on-screen keyboard opens, unless a provider such as the nook places it. It fires a composed `x3ui-hints` event each time it paints.

## `<x3ui-keymap-editor>`

Lists every listed command (`listed !== false`), and any other command or binding record that has a shortcut, grouped, with its shortcuts and **condition chips**. Chips of a live binding are highlighted and update as flags change, without moving focus. A filter box matches label, group and chip text. Set `editor.filter = row => boolean` to hide rows (`row` is `{id, command, label, group, keys}`; the nook hides its empty quick slots). `editor.reveal(command)` scrolls to a command and focuses its Add button; a `command` attribute does that on connect. The editor renders when it is first connected; `editor.ready` resolves once it has.

Rows update in place as shortcuts change anywhere (another tab, a remap, a command registered later, flags turning chips live): focus, scroll position, an open shortcut panel and a recording in progress stay as they are.

Each row shows its shortcuts as buttons, and only a quiet **Add shortcut** button when it has none (no "none" text: a screen reader hears "No shortcut" as the button's description; a quiet **+** otherwise, shown on hover or focus with a mouse). A row can hold several shortcuts. A shortcut that runs the command with a value shows it ("L **+10 s**"); one with its own condition shows that condition's chips.

### Changing and adding

Press **Add shortcut** (or **+**) and then the new keys to add one. Press a shortcut to open its panel: **Change keys**, **Remove**, its value, and **Advanced**. Pressing the shortcut again, or Escape, closes the panel (a draft panel has **Save** and **Cancel**).

- A chord with Ctrl, Alt or Cmd is taken at once. A plain key waits about a second for a second key, so `g h` is two presses and `?` is one: the recorder shows the key pressed and "…" while it waits.
- What you record fires on the same keypress on any layout (AZERTY, QWERTZ, Dvorak, Mac Option).
- Escape cancels; Backspace removes the shortcut being changed. A second press on the recorder button, clicking away, leaving the window or removing the editor also cancels. While recording, no command runs, no hint shows, and the final key-up is swallowed so it can't activate anything.
- Changes save immediately. **Reset** (per row) restores the row's shortcuts and removes the user's own. If a restored key is now used by another record (a swap leaves that), that record goes back too, or for a shortcut the user added loses just that key, and a note names it, so a reset never leaves an unflagged clash. **Reset all** asks first (naming how many changes go), then offers **Undo reset** (a toast with a `toast` driver; otherwise inline until the next edit).
- A new shortcut for a **choice** asks which option it picks ("Sort by: Date"); for a **range**, how much it changes the value by ("Text size: +1", default the command's `step`). Then **Save**.
- A value (a choice's option or a range's step) can be changed for an app's shortcut too: it is saved like any change, marks the row Customised and Reset brings the app's value back.
- **Advanced: when it works**, behind a disclosure, a group named "When this shortcut works": **Works everywhere the command does** (or "Same as the app: …" when the command has its own condition), **Everywhere** (only when the command has its own condition), or **Only when…**, which shows the app's labelled UI flags to set to yes, no or Either. The flags are the driver's `labelled()`: those defined with a label. The flags are a group named "Only when these are set", and a labelled **Match** choice (all or any) follows them once two are chosen. **Only when…** stores nothing until a flag is chosen, so an empty condition is never saved. When the app's own condition is an app cell rather than flags, the panel says "Set by the app" and offers no choice.

### Refused shortcuts

The reason is shown in the row, announced, and described by the recorder button; recording continues so the user can try another chord:

| Shortcut | Reason |
|---|---|
| Reserved by the browser or OS (`Mod+W`, `Mod+Tab`, `Ctrl+PageUp/PageDown`, `F5`, `Tab`, Escape…; on Mac also ⇧⌘[ ], ⌥⌘I, ⌘`) | The page never receives it. The list covers the common chords, not all of them: add your own with `reserve()` |
| `Alt+1`…`Alt+9` on Linux and ChromeOS | The browser (or ChromeOS shelf) uses them to switch tabs. Allowed for the nook's `quick.1`…`quick.9`. Override detection with `createKeymap(ui, {tabDigits})` |
| `Alt+E U I N` and `` Alt+` `` on Mac | They start an accent |
| Anything added with `reserve()` | Your reason |
| A key that starts a sequence, or a sequence it would hide (`g` against `g h`) | One would hide the other; the other command is named |

### Clashes

If another shortcut already uses the key in the same context, the row offers:

- **Use here**: the other shortcut loses the key;
- **Swap**: when changing a shortcut, the other one takes this shortcut's old key (offered only when exactly one clashes and it can take that key);
- **Cancel**.

The prompt is a group named by its message, and its actions say what they do ("Use here, takes Alt+R from Record").

The same key in a different context is not a clash. It applies, and a note names the other commands using it; the most specific context wins.

### Keyboard

Tab reaches each shortcut, then the row's Add button. Enter on a shortcut opens its panel with **Change keys** focused; Escape closes the panel, and so does Android Back where the browser has `CloseWatcher` (a recording in progress ends first; Escape in a clash prompt cancels it, in a filled filter clears it). Enter in the **Change by** field saves. Focus returns to the control that started each action: after a row Reset, Remove or Reset all it lands on the row's Add button (focusable even when recording is off), Undo or Reset all, and a clash prompt takes it on its first action.

Shortcut buttons are named with their condition and whether it holds here ("Alt+R for Record, only when editing, inactive here"), every Add button names its command, and "Customised" is spoken apart from the label. Sequences and values ("+10 s") keep their left-to-right order in right-to-left pages.

On a device with no fine pointer, recording is off (the buttons are `aria-disabled`, still focusable, described by the note under the list) until the session has seen a hardware key: a chord with Ctrl, Alt or Cmd (so the Alt+Enter that opens the editor from the palette counts), Tab, Escape, an arrow, or any key outside a field. Pressing an off button says "Connect a keyboard to record" beside it, and the message goes as soon as a key is seen; changing a value or condition, Remove and Reset still work. Every control is at least 2 rem tall, and `--x3-hit` on coarse pointers.

In the dialog `keymap.edit()` opens there is no visible title: the search field (a search icon, the placeholder "Search keyboard shortcuts") and a quiet **Done** sit in one pinned row while only the list scrolls, above the on-screen keyboard on a phone. The dialog is named "Keyboard shortcuts". Changes save as you make them, so Done is just the way out (as are Escape, a click outside and, on a phone, the grip button above the search row). The footer note appears only while it is needed: why recording is off, or how to finish a recording.

## Text

Text is in the `x3ui.keymap` [i18n](./?c=%2Fi18n.md) scope (English and Spanish ship), including key names (Ctrl, Alt, Shift, Space, "then"). Shortcut text uses the document's language, so tooltips, menus and hints say "Mayús" in Spanish; the elements use their own locale.

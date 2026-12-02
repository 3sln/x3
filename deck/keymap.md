---
title: Keymap
summary: "Let users see, change and keep keyboard shortcuts: hold-a-modifier hints, sequence hints, and a shortcut editor that saves remaps."
tags: [composition, keys]
slug: keymap
---

# Keymap

`@3sln/ui/keymap` lets users see, change and keep the shortcuts registered with the [keys driver](./?c=%2Fkeys.md). Holding a modifier or starting a sequence shows what can follow; the editor lets users record new shortcuts; remaps are saved to `localStorage`.

`install(ui, {keys})` takes the keys driver, returns the keymap driver and defines `<x3ui-key-hints>` and `<x3ui-keymap-editor>`, which use the driver of their own document. Nothing listens to the page until a hints element is added (or `start()` is called).

<deck-demo id="x3ui-keymap" src="/demos/keymap.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import * as context from '@3sln/ui/context';
import * as keys from '@3sln/ui/keys';
import * as km from '@3sln/ui/keymap';

const ui = install(document, {app: 'studio'});
const kb = keys.install(ui, {context: context.install(ui)});
const keymap = km.install(ui, {keys: kb});
keymap.load();                  // apply this user's remaps for the app "studio"
document.body.append(document.createElement('x3ui-key-hints'));   // hold Alt, press g...
settings.append(document.createElement('x3ui-keymap-editor'));    // a list the user can change
```

## The keymap driver

`install(ui, {keys, storage, tabDigits})`: `keys` is the keys driver it works on (required, and `keymap.keys`); `storage` replaces `localStorage` (`null` keeps remaps for this session only); `tabDigits` says whether the browser takes Alt+digit (default: Linux and ChromeOS).

| Call | What it does |
|---|---|
| `load(app?)` | Reads saved remaps, applies them and returns `{applied, dropped}`. `app` defaults to the id given to `install(document, {app})` (see [install](./?c=%2Finstall.md)). Call once at start-up, before or after commands are registered |
| `remap(id, keys)` | Sets a command's keys (string or array; `[]` unassigns) and saves. `null` restores the default |
| `reset(id?)` | Restores defaults for one command, or all |
| `overrides()` | A copy of the saved remaps, `{id: [combos]}` |
| `validate(id, keys)` | the keys driver's `validate` plus the editor's refusals (below) |
| `reserve(chord, reason)` | Makes the editor refuse a chord, showing your reason. Returns an undo function |
| `configure({holdHints, holdMod, holdDelay, seqDelay, holdUnderModal})` | Settings (below). Returns the current values |
| `start()` | Starts hold and sequence hints without an element. Counted; returns a stop function |
| `pause()` | Suspends hints while something else owns the keyboard. Returns a release function |
| `css.hints`, `css.editor` | The elements' stylesheets (they adopt them themselves) |
| `dispose()` | Stops listening |

`holdUnderModal(topModal) → boolean` lets hold hints show under a modal that has its own shortcuts (the nook uses this).

Events on the driver: `change` (remaps changed, in this tab or another), `hold` (`{fam, candidates}` or `null`) and `sequence` (`{prefix, candidates}`, `{deadEnd, prefix}` or `null`). Listen to these to build your own hint display.

### Saved remaps

Remaps are stored under `x3ui:v1:app:<app>:keys` as `{"v":1,"keys":{"<command id>":["Mod+K"]}}`.

- Until you call `load()`, remaps are kept in memory only.
- Reading never throws: blocked storage or bad data means "no remaps". If saving fails (quota, private mode), the remap still holds for the session.
- A remap for a command that isn't registered yet is kept and applies when the command appears.
- A saved combo that no longer parses, or is now reserved, is skipped and listed in `load()`'s `dropped`.
- Changes from another tab apply live.

## Hold-a-modifier hints

Hold **Alt** (Option) to see the Alt shortcuts that would run right now, each with the contexts that make it live. Hold **Mod** (Ctrl; Cmd on Mac) for Mod shortcuts. The overlay takes no focus and changes nothing: finish a chord and it runs as usual and the overlay closes.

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

After the first key of a sequence such as `g h`, the overlay lists what can follow after 300 ms (`seqDelay`), so typing `g h` quickly doesn't flash it. It hides when the sequence completes or is cancelled (Escape, a click, focus moving, window blur, `kb.cancel()`). A dead end is shown briefly. To wait indefinitely for the next key, set `kb.configure({sequenceTimeout: Infinity})`.

## `<x3ui-key-hints>`

Add one per page. It is visual only: `aria-hidden`, `inert` and `pointer-events: none`. Screen-reader users get shortcuts through `aria-keyshortcuts` on controls, tooltips and the editor. It shows up to 12 rows, then "N more".

It sits at the bottom inline-end corner of the visible viewport, so it stays in view when an on-screen keyboard opens, unless a provider such as the nook places it. It fires a composed `x3ui-hints` event each time it paints.

## `<x3ui-keymap-editor>`

Lists every binding from the keys driver's `list()`, grouped, with its keys and **context chips**. Chips of a currently live binding are highlighted and update as context changes, without moving focus. A filter box matches label, group and chip text. Set `editor.filter = entry => boolean` to hide bindings (for example the nook's quick slots).

### Recording

Each row has a **Record** button, shown on hover or focus with a mouse and always on touch. Press it, then the new shortcut:

- A chord with Ctrl, Alt or Cmd is taken at once. A plain key waits about a second for a second key, so `g h` is two presses and `?` is one.
- What you record fires on the same keypress on any layout (AZERTY, QWERTZ, Dvorak, Mac Option).
- Escape cancels; Backspace unassigns. Clicking away, leaving the window or removing the editor also cancels. While recording, no command runs, no hint shows, and the final key-up is swallowed so it can't activate anything.
- A new shortcut **replaces** the command's keys and saves immediately. **Reset** (per row) and **Reset all** restore defaults.

### Refused shortcuts

The reason is shown in the row and announced:

| Shortcut | Reason |
|---|---|
| Reserved by the browser or OS (`Mod+W`, `Mod+Tab`, `F5`, `Tab`, Escape…) | The page never receives it |
| `Alt+1`…`Alt+9` on Linux and ChromeOS | The browser (or ChromeOS shelf) uses them to switch tabs. Allowed for the nook's `quick.1`…`quick.9`. Override detection with `createKeymap(ui, {tabDigits})` |
| `Alt+E U I N` and `` Alt+` `` on Mac | They start an accent |
| Anything added with `reserve()` | Your reason |
| A key that starts a sequence, or a sequence it would hide (`g` against `g h`) | One would hide the other; the other command is named |

### Clashes

If another command already uses the key in the same context, the row offers:

- **Use here**: the other command loses the key;
- **Swap**: the other command takes this command's keys (offered only when exactly one command clashes and it can take those keys);
- **Cancel**.

The same key in a different context is not a clash. It applies, and a note names the other commands using it; the most specific context wins.

### Keyboard

Focus returns to the row's Record button after every outcome.

## Text

Text is in the `x3ui.keymap` [i18n](./?c=%2Fi18n.md) scope (English and Spanish ship), including key names (Ctrl, Alt, Shift, Space, "then"). Shortcut text uses the document's language, so tooltips, menus and hints say "Mayús" in Spanish; the elements use their own locale.

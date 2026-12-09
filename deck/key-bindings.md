---
title: Key bindings
summary: "Bind keyboard shortcuts and sequences, pick the right binding for the current context, and format keys for display on every platform and layout."
tags: [command-system]
slug: key-bindings
---

# Key bindings

`@3sln/ui/key-bindings` is the keyboard shortcut registry. Bind an action to a chord like `Mod+K`, a key like `?`, or a sequence like `g h`. The registry decides which binding fires, and ignores keys that belong to a text field, an IME, a focused button or an open dialog. The same bindings feed tooltips (`aria-keyshortcuts`), help sheets and key-hint overlays.

For actions that also appear in menus, toolbars or a palette, register a [command](./?c=%2Fcommands.md) with `keys: [...]` and pass this driver to the commands driver as `bindings`: it binds them here for you. Call `bind()` directly for keys that have no command.

<deck-demo id="x3ui-key-bindings" src="/demos/key-bindings.js"></deck-demo>

## Setup

```js
import * as keyBindings from '@3sln/ui/key-bindings';
const kb = keyBindings.install(ui);
```

| Option | Gives |
|---|---|
| `platform` | a boolean (is Mac) or a platform string; default `navigator.platform` |
| `layout` | any `{get(code)}`, standing in for `navigator.keyboard.getLayoutMap()` |

`keyBindings.install(ui)` returns the same driver for that `ui` on every call (a development build warns when the options differ). Open [layers](./?c=%2Fplace-layers.md) of that `ui` pause its bindings. The commands driver, the keymap and the nook take this driver as their `bindings` option ([Install](./?c=%2Finstall.md)).

Core needs no key-bindings driver to show shortcuts: tooltips format `aria-keyshortcuts`, and [menu](./?c=%2Fmenu.md) items format their `keys`, for the platform and locale.

```js
const off = kb.bind({
  id: 'player.toggle', label: 'Play / pause', group: 'Playback',
  keys: ['Space', 'k'],           // chords 'Mod+K', 'Alt+Shift+S'; sequences 'g h'
  target: playButton,             // sets aria-keyshortcuts on it
  when: flags.cell('player.visible'), // a Cell<boolean>, usually from the app context flags driver
  priority: 0,                    // tie-break after specificity, then the newest binding
  run: e => toggle(),
});
```

`Mod` is Cmd on Mac and Ctrl elsewhere. Other options: `enabled()` (return false to skip), and `allowInEditable`, `overLayers`, `repeat`, `overrideControls`, which lift the guards listed under "When a key does not fire". Binding an id again replaces it; the returned function removes only its own binding.

## Binding records

Each `bind()` adds one **record**: `{id?, keys, run | command, args?, when?, whenLabel?}`. A command can have many records, each with its own keys, `when` and `args`:

```js
kb.bind({command: 'player.rate', keys: 'Shift+2', args: {rate: 2}});   // runs with this param value
kb.bind({command: 'player.rate', keys: 'Shift+R'});                    // asks for the rate when pressed
kb.bind({command: 'player.toggle', keys: 'k', when: null});   // anywhere, even where the command's own `when` does not hold
```

A record with `command` runs that command through the [commands driver](./?c=%2Fcommands.md), and takes its label, group and availability from the command. Without its own `when` it follows the command's; `when: null` means "always". `args` is the payload for the command's params, by field id (`{rate: 2}`); records list with the values as their fields show them ("Speed: 2×"). A record without `args` for a command with params leaves them to be asked: the [command palette](./?c=%2Fcommand-palette.md), when installed, opens at them; otherwise the params' defaults are used.

A command's own `keys` list becomes its **default records**: its plain keys are one record whose id is the command's name, and each `{keys, args?, when?}` entry is a record of its own (`player.seek#1`, …). The [keymap](./?c=%2Fkeymap.md) saves the user's changes to these records and the records users create.

## Which key a press is

Matching, recording (`identify`) and display (`format`) share one rule, so a recorded shortcut fires on the same press and displays the same way. The first that applies:

1. Digits by position: the unshifted `& é "` row on AZERTY is 1, 2, 3, so `Alt+1` works there.
2. Printable ASCII by the character the key types, with or without Alt. Ctrl+A on AZERTY is `A`, and the Z key on QWERTZ is `Z`, wherever the physical key is.
3. Named keys by name (`Space`, `Enter`, `F5`, `MediaPlayPause`).
4. Otherwise the layout's base character for that key position, else the US character. This covers Mac Option characters (`≤`, `µ`, `ß`, dead keys) and Cyrillic: Option+M is `Alt+M`, and Cyrillic `л` on the K key is `K`.

Symbols ignore Shift: `?` is `?` on every layout. Letters, digits and named keys keep it, so `Shift+Space` does not fire a `Space` binding. AltGr never counts as Ctrl or Alt.

| Call | Returns |
|---|---|
| `identify(keydownEvent)` | the string to record, e.g. `'Mod+Shift+K'`; it always matches the same event |
| `keyOf(event)` | the key the rule picks |
| `normalize(combo)` | a canonical string; equal strings mean the same keys |
| `format(combo, {t}?)` | display text, below |

## Which binding wins

`when` is a `Cell<boolean>`: an [app context flag](./?c=%2Fapp-context-flags.md) cell, `all`/`any`/`not` of them, or any app cell (give it a `whenLabel` for help sheets). Bindings whose `when` does not hold (false, no value yet, or an error) are skipped. Among the live bindings on a key, the most specific `when` wins (focus 4, manual flag 2, visibility 1, app cell 1; see [App context flags](./?c=%2Fapp-context-flags.md)), then the higher `priority`, then the newest binding. The registry fires a `live` event when a binding's `when` cell changes, so hint UIs can re-read `candidates()`.

## Sequences

Pressing `g` in `g h` waits for the next key. While it waits, `pending` events carry `{depth, prefix, candidates: [{id, label, keys, next}]}` for a hint overlay, then `null` when it ends.

- A sequence ends on a click, a focus move or a window blur. It never completes inside a text field: the key types normally and the sequence ends.
- A plain key that does not continue the sequence is swallowed and runs nothing; a `{deadEnd: true, prefix}` event lets a hint say so.
- Escape ends the sequence and is consumed before any other handler on the page sees it. Tab, arrows, Home, End, PageUp, PageDown and modified chords (which then run as usual) end it quietly and keep their usual action.
- `cancel()` ends a sequence without sending any key event.
- `configure({sequenceTimeout})` sets the wait in milliseconds (default 1500). `Infinity`, or a value too large for `setTimeout`, waits until Escape, a click, a focus move or a blur.

## Display

`format('Mod+Shift+P')` is `⇧⌘P` on Mac (Apple order ⌃⌥⇧⌘) and `Ctrl+Shift+P` elsewhere. Sequences join with "then": `G then H`.

Word forms (Ctrl, Alt, Shift, Win, Space, Esc, Tab, then, …) are translated in the [i18n](./?c=%2Fi18n.md) scope `x3ui.keymap` in the document's language, everywhere keys are shown (`Mayús+Espacio` in Spanish). Mac glyphs are never translated. For an element in another locale, pass its translator:

```js
kb.format(combo, {t: ui.i18n.for(el, 'x3ui.keymap')});
```

## Validation and other calls

| Call | What it does |
|---|---|
| `validate(id, keys, {when})` | `{ok, problems}`. Reasons: `invalid`; `reserved`, with a `note` on what the browser or OS does ("closes the tab"); `duplicate` (the same flags, or the same cell, as `when`) and `context` (reported but allowed); `prefix`, such as `g` against `g h`, refused unless the two `when`s can never both be live. `bind()` warns on all but `duplicate` and `context` |
| `loadReserved()` | resolves once the browser/OS reserved-key table (the common tab, window, developer-tools and system chords; not every one) is loaded. The development build includes it; the default build loads it on demand, so `await kb.loadReserved()` before `validate()` or `reserved` problems are never reported |
| `configure({sequenceTimeout, layers, reserved})` | options; `reserved` adds `{combo: reason}` entries |
| `candidates({mods, prefix, inField})` | the winning binding per key that could follow the held modifiers or sequence prefix, for hold-to-reveal and sequence hints |
| `keysOf(name)` | the effective keys (remaps applied) of the records that run command or record `name` as it is (records with `args` left out), ignoring `when` |
| `list({command}?)` | every record, or one command's: `[{id, command, args, arg, label, group, priority, keys, display, when, own, whenLabels, live, user, custom}]`. `own` is `'record'` or `'user'` when the record has its own condition |
| `bindings` | `list()` as a Cell: dirty when a record, a remap, a `when` or a command's state changes |
| `remap(id, keys \| {keys?, when?, args?})` | a user override of a record (keys, condition, value), in memory only (`null` clears); the keymap saves them |
| `provide(source)` | the command source `command` records use; the commands driver provides itself |
| `cancel()`, `pending` | end a waiting sequence; whether one is waiting |
| `formatAria(value)` | an `aria-keyshortcuts` value as display text (`Control+K` is `⌃K` on Mac) |
| `handle(event)` | the keydown handler, for another document or event source |
| `dispose()` | remove all listeners and bindings |
| events | `pending`, `run` (`{id}`), `change`, `live` |

## When a key does not fire

A binding is skipped when:

- the event is already `defaultPrevented`;
- an IME is composing;
- the target is a text field (unless `allowInEditable`);
- it is an auto-repeat (unless `repeat`);
- an unmodified Space or Enter lands on a button, link, tab, menu item or similar, or an unmodified arrow lands on a slider, radio, tab, option, listbox or similar (unless `overrideControls`);
- a blocking layer is open and the binding is not in it (unless `overLayers`). A modal dialog, a non-passive popover or a menu pauses app keys; a passive hint does not. A binding whose `target` is inside the top blocking layer still runs, and a command binding follows its command's [availability](./?c=%2Fcommands.md);
- its `target` sits in a dialog or popover that is not open.

The driver reads `ui.layers` (see [layers](./?c=%2Fplace-layers.md)). For your own registry, pass a layers instance (its `blocking`, `all` and `inClosed` are read) or a `() => boolean` as `createKeys({layers})` or `configure({layers})`.

Bindings run in the bubble phase, so calling `preventDefault()` in an earlier handler stops them.

## Separate registries and testing

There is one key-bindings driver per `ui`, so an iframe's document has its own. `createKeys({window, platform, layers, layout})` makes an independent registry, for tests.

To test both platforms, pass `platform` or set `navigator.platform` before creating the registry, and assert `isMac`. The platform is read when first needed.

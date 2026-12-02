---
title: Keys
summary: "ui.keys: one key-identity rule for matching, recording and display, with when-clauses, sequences, validation and platform-aware formatting."
tags: [core, keys]
slug: keys
---

# Keys

`ui.keys` is the one keyboard registry. Bind a command to `Mod+K`, `?` or the sequence `g h`, and the registry decides which binding fires, ignoring keys that belong to a text field, an IME, a button you are standing on or an open dialog. The same registry feeds tooltips (`aria-keyshortcuts`), help sheets and key-hint overlays.

<deck-demo id="x3ui-keys" src="/demos/keys.js"></deck-demo>

```js
const off = ui.keys.bind({
  id: 'player.toggle', label: 'Play / pause', group: 'Playback',
  keys: ['Space', 'k'],           // chords 'Mod+K', 'Alt+Shift+S'; sequences 'g h'
  target: playButton,             // sets aria-keyshortcuts
  when: 'player.visible',         // context tags, see Context; or a function
  priority: 0,                    // tie-break after specificity; then the newest binding
  run: e => toggle(),
});
```

`Mod` is Cmd on Mac and Ctrl elsewhere. Other options: `enabled()`, `allowInEditable`, `inLayer`, `repeat`, `overrideControls`. Rebinding an id replaces it; the returned function unbinds only its own binding.

## One identity rule

What you record must fire on the same press, and what you see must match what you recorded. So the matcher, the recorder (`identify`) and the display (`format`) share one rule, in this order:

1. **Digits by position.** AZERTY's unshifted `& é "` row is 1, 2, 3, so `Alt+1` works there.
2. **Printable ASCII by what the key types**, with or without Alt. AZERTY Ctrl+A is `A` and QWERTZ's Z key is `Z`, wherever the physical key sits.
3. **Named keys by name** (`Space`, `Enter`, `F5`, `MediaPlayPause`).
4. **Otherwise the layout's base character for that position**, else the US character for the code. This covers Mac Option characters (`≤`, `µ`, `ß`, dead keys) and Cyrillic: Option+M is `Alt+M` and Cyrillic `л` on the K position is `K`.

Symbols ignore Shift (`?` is `?` on every layout); letters, digits and named keys keep it, so `Shift+Space` does not fire a `Space` binding. AltGr never counts as Ctrl or Alt. The layout map (`navigator.keyboard.getLayoutMap()`) is only used for the non-ASCII fallback and is read when it exists; `createKeys({layout})` accepts any `{get(code)}` for tests.

| Call | Returns |
|---|---|
| `identify(keydownEvent)` | the recorder's string, `'Mod+Shift+K'`; it always matches the same event |
| `keyOf(event)` | the key the rule picks |
| `normalize(combo)` | a canonical string; equal strings mean the same keys |
| `format(combo, {t})` | display text, below |

## `when`: which binding wins

`when` is read through [`ui.context`](./?c=%2Fcontext.md). Live bindings on the same key are ranked by `context.compare` (the most specific `when`: focus 4, manual flag 2, visibility 1), then `priority`, then the newest binding. A `when` that is false removes the binding from consideration, so `Space` can mean different things in a table and over a player. The registry fires a `live` event when context changes, for hint UIs to re-read `candidates()`.

## Sequences

`g h` presses `g`, which waits for the next key. While it waits, `pending` events carry `{depth, prefix, candidates:[{id, label, keys, next}]}` for a hint overlay, and `null` when it ends.

- A sequence **ends on a click, a focus move or a window blur**, and never completes inside a text field (decided with `composedPath()`, so shadow roots count): the key types and the sequence is over.
- **Dead end.** A plain key that does not continue the sequence is swallowed and runs nothing (`{deadEnd: true, prefix}` is emitted so a hint can say so). A modified chord such as `Mod+S` cancels the sequence and is handled as normal. Navigation keys (Tab, arrows, Home, End, PageUp, PageDown) cancel and keep their native action. Escape cancels and is swallowed.
- `cancel()` ends it without synthesising any key event, so app listeners never see a fake Escape.
- `configure({sequenceTimeout})` takes milliseconds (default 1500) or `Infinity`, which waits for Escape, a click, a focus move or a blur. A timeout too large for `setTimeout` is treated as `Infinity` as well (the browser would run it at once).

## Format and display

`format('Mod+Shift+P')` is `⇧⌘P` on Mac (Apple order ⌃⌥⇧⌘, glyphs never translated) and `Ctrl+Shift+P` elsewhere; sequences join with the word "then" (`G then H`). The word forms (Ctrl, Alt, Shift, Win, Space, Esc, then, Tab…) are translated through [i18n](./?c=%2Fi18n.md) in scope `x3ui.keymap`, in the document's language (`<html lang>`), so every tooltip, menu, hint and `list()` display says `Mayús+Espacio` in Spanish with no extra code; the same goes for `formatAria` and the `keys` of `candidates()` and the `pending` event. An element in another locale passes its own `{t}`: `format(combo, {t: ui.i18n.for(el, 'x3ui.keymap')})`. Letters are never re-mapped through the layout map for display.

## Validation, candidates and the rest

| Call | What it does |
|---|---|
| `validate(id, keys, {when})` | `{ok, problems}`; reasons `invalid`, `reserved` (with a `note` saying what the browser or OS does: "closes the tab"), `duplicate` and `context` (reported, still allowed), and `prefix` (`g` against `g h`, refused unless the two `when`s can never both be live). `bind()` warns on everything but duplicates and context |
| `configure({sequenceTimeout, layers, reserved})` | settings; `reserved` adds `{combo: reason}` to the platform table |
| `loadReserved()` | resolves once the browser/OS reserved-chord table is loaded. The development build has it already; the default build loads it on demand, so `await keys.loadReserved()` before `validate()` (a key-mapping UI does) or `reserved` stays empty |
| `candidates({mods, prefix, inField})` | the live winner per key that could follow held modifiers or a sequence prefix, for hold-to-reveal and sequence hints |
| `keysOf(id)` | effective combos (remaps applied), without evaluating `when` |
| `list()` | `[{id, label, group, priority, keys, display, when, whenLabels, live}]` for help sheets |
| `remap(id, keys)` | in-memory user override (`null` clears); persist it yourself |
| `cancel()`, `pending` | end a pending sequence; whether one waits |
| `formatAria(value)` | an `aria-keyshortcuts` value shown as text (`Control+K` is `⌃K` on Mac) |
| `handle(event)` | the keydown handler, for another document or event source |
| `dispose()` | remove listeners and bindings (tests) |
| events | `pending`, `run` (`{id}`), `change`, `live` |

## Guards

A key does not fire when: it was already `defaultPrevented`; an IME is composing; the target is a field (unless `allowInEditable`); it is an auto-repeat (unless `repeat`); an unmodified Space or Enter lands on a button, link, tab, menu item and the like, or an unmodified arrow lands on a slider, radio, tab, option, listbox and similar (unless `overrideControls`); or a blocking layer is open and the binding is not `inLayer`.

Pass the layer source in rather than reaching for a global: `createKeys({layers})` or `keys.configure({layers})` takes a [`ui.layers`](./?c=%2Fplace-layers.md) instance (its `blocking`) or a plain `() => boolean`. A modal dialog, a non-passive popover or a menu pauses app keys; a passive hint does not.

## One registry, and testing platforms

`ui.keys` is the one registry per window; `createKeys({window, platform, context, layers, layout})` makes an independent one (tests, iframes). `platform` is a boolean (is Mac) or a platform string, and defaults to `navigator.platform` read the first time it is needed. To exercise both platforms, pass `platform`, or define `navigator.platform` before creating the registry; assert `keys.isMac` so a spoof that did not arrive fails the test.

Nothing touches the DOM until the first `bind()`; then one `keydown` listener (bubble phase, so `defaultPrevented` is honoured) and, for sequences, capture listeners for `pointerdown`, `click` and `focusin` plus a window `blur`.

Related: [Context](./?c=%2Fcontext.md), [Place and layers](./?c=%2Fplace-layers.md), [Accessibility and contrast](./?c=%2Faccessibility.md).

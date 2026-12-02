---
title: Keymap
summary: "@3sln/ui/keymap: persistent shortcut remaps, a passive hint overlay for held modifiers and pending sequences, and an editor that records, refuses and swaps."
tags: [composition, keys]
slug: keymap
---

# Keymap

`@3sln/ui/keymap` is the interface over [`ui.keys`](./?c=%2Fkeys.md). The registry decides what fires; this module lets users **see** shortcuts (hold a modifier, or press the start of a sequence), **change** them (the editor) and **keep** the changes (localStorage). It is opt-in: importing it adds `ui.keymap` and two elements to every `install()`, and nothing listens to the page until a hint element is on it.

<deck-demo id="x3ui-keymap" src="/demos/keymap.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/keymap';

const ui = install(document, {app: 'studio'});
ui.keymap.load();                  // apply this user's remaps for the app "studio"
document.body.append(document.createElement('x3ui-key-hints'));   // hold Alt, press g...
settings.append(document.createElement('x3ui-keymap-editor'));    // a list the user can change
```

## `ui.keymap`

| Call | What it does |
|---|---|
| `load(app?)` | Reads `x3ui:v1:app:<app>:keys`, applies the remaps and returns `{applied, dropped}`. `app` defaults to the id given to `install(document, {app})` (see [install](./?c=%2Finstall.md)). Call it once at start-up, before or after the commands exist. |
| `remap(id, keys)` | Sets a command's keys (a string or array; `[]` unassigns) and saves at once. `null` goes back to the default. |
| `reset(id?)` | Back to defaults for one command, or for all. |
| `overrides()` | A copy of the saved remaps, `{id: [combos]}`. |
| `validate(id, keys)` | `ui.keys.validate` plus the editor's own refusals (below). |
| `reserve(chord, reason)` | Refuse a chord in the editor, with the reason shown. Returns an undo function. |
| `configure({holdHints, holdMod, holdDelay, seqDelay, holdUnderModal})` | Settings, below; `holdUnderModal(topModal) → boolean` lets the hold arm under a modal that has its own shortcuts (the nook passes "the top modal has a nook scope"). Returns the current values. |
| `start()` | Start the hold controller and the sequence hints without an element (counted; returns a stop function). `<x3ui-key-hints>` calls it when it connects. |
| `pause()` | Suspend hints while something else owns the keyboard (the editor does this while recording). Returns a release function. |

Events (on `ui.keymap`): `change` (remaps changed, from this tab or another), `hold` (`{fam, candidates}` or `null`) and `sequence` (`{prefix, candidates}`, `{deadEnd, prefix}` or `null`). Apps with their own hint surface can listen instead of using `<x3ui-key-hints>`.

### Persistence

Remaps live under `x3ui:v1:app:<app>:keys` as `{"v":1,"keys":{"<command id>":["Mod+K"]}}`.

- **Reading never throws.** Blocked storage, unreadable JSON, another version or a wrong shape all mean "no remaps". Writing failures (quota, private mode) are swallowed; the remap still holds for the session.
- **Unknown commands are kept.** A remap for an id nothing has bound yet (a lazy panel, a route, a command removed in this release) stays stored and applies when the command appears.
- **Bad combos are dropped, and reported.** A stored combo that no longer parses or is now reserved is not applied; `load()` lists it in `dropped`.
- Another tab's change arrives through the `storage` event and applies live.
- Without `load()` nothing is written: remaps are in-memory only.

## Holding a modifier

Hold **Alt** (Option) and the chords for that modifier show until you let go. Hold **Mod** (Ctrl; Cmd on Mac) and the Mod chords show. The overlay is **passive**: it takes no focus, changes no state, and lists only chords that would run right now, each with the context chips that made it live. Pressing the rest of a chord runs it as normal and closes the overlay.

| Setting | Default |
|---|---|
| `holdHints` | `true` |
| `holdDelay.Alt` | 450 ms |
| `holdDelay.Mod` | 900 ms (Mod is pressed constantly while editing, so it waits twice as long) |
| `holdMod` | `true`; **`false` on Mac**, where ⌘ is often rested on |

It arms only on a **lone** modifier keydown that is not an auto-repeat, with no pointer button down, no open modal, not composing, not AltGr and, for Alt, not inside a text field (Option types characters there). Then:

| While waiting | What happens |
|---|---|
| Any other key (Shift, Ctrl, Tab, a letter, `Cmd+C`) | Cancelled. Nothing was ever shown. |
| A pointer press (Option-click), more than 8 px of pointer travel (Option-drag), a wheel, window blur (`Alt+Tab`), a hidden page | Cancelled. |
| The modifier is released before the delay (a **tap**) | Nothing of ours: the browser's own Alt behaviour (the Windows menu bar) is untouched. |
| Nothing would run | Never shown, so the release is left alone too. |

`preventDefault` is **never** called on a keydown. It is called only on the keyup that ends a hint that was actually shown, so a user who held Alt to look does not also open the Windows menu bar.

## Sequence hints

After the first key of a sequence such as `g h`, the overlay lists what can follow, 300 ms later (`seqDelay`), so a fluent `g h` never flashes it. It hides when the sequence ends (completes, `Escape`, a click, focus moving, blur, `ui.keys.cancel()`); a dead end says so for a moment. Set `ui.keys.configure({sequenceTimeout: Infinity})` to wait for the user, with the overlay making the pending state visible.

## `<x3ui-key-hints>`

One element per page. It is `aria-hidden`, `inert`, `pointer-events: none` and never in the layer stack: a visual aid. Screen-reader users get `aria-keyshortcuts` on the controls, tooltips and the editor. Max 12 rows, then "N more".

**Placement.** It is placed through the internal anchors seam with the purpose `hints`: a provider (the nook, beside its own handle) wins, otherwise it sits at the bottom inline-end corner of the visible viewport (so it stays put when an on-screen keyboard opens). It emits `x3ui-hints` (composed) each time it paints.

## `<x3ui-keymap-editor>`

Lists every binding from `ui.keys.list()`, grouped, with its keys and **context chips** (the contexts it applies in; chips of a live binding are highlighted and follow `ui.context` without re-rendering, so focus stays). A filter box matches label, group and chip text. Set `editor.filter = entry => boolean` to hide bindings (a nook's quick slots, say).

**Recording.** The keys are the row's prominent part (clear keycaps); each row has a quiet **Record** button, shown on hover or focus where there is a mouse and always on touch. Press it, then the shortcut:

- A chord with Ctrl, Alt or Cmd is taken at once. A plain key waits about a second for a second key, so `g h` is two presses and `?` is one.
- Recording uses `ui.keys.identify`, the same rule the matcher uses, so what is recorded fires on the same press (AZERTY, QWERTZ, Dvorak, Mac Option).
- `Escape` cancels; `Backspace` unassigns. Clicking away, blurring the window or removing the editor cancels too. While recording, no command runs and no hint shows, and the key-up that ended it is swallowed so it cannot click anything.
- A new shortcut **replaces** the command's keys and is saved immediately. **Reset** (per row) and **Reset all** go back to the defaults.

**Refusals**, each with the reason in the row and in a polite live region:

| Case | Why |
|---|---|
| Reserved by the browser or OS (`Mod+W`, `Mod+Tab`, `F5`, `Tab`, Escape…) | the page never sees it; the table's own reason is shown |
| `Alt+1`…`Alt+9` on Linux and ChromeOS, except for the nook's `quick.1`…`quick.9` | the browser switches tabs (ChromeOS: shelf apps) with them. The quick slots are Alt+digit by design, so the person can always record Alt+N back for them; Windows and Mac leave Alt+digit free. `createKeymap(ui, {tabDigits})` overrides the detection |
| `Alt+E U I N` and `` Alt+` `` on Mac | the start of an accent |
| Anything added with `reserve()` | your own reason |
| A key that starts a sequence, or a sequence it would shadow (`g` against `g h`) | one would hide the other; the clashing command is named |
| Not a valid shortcut | cannot be parsed |

**Clashes.** If another command already uses the key in the same context, the row offers **Use here** (the other command loses it), **Swap** (the other gets this command's keys; only when one command clashes and the other may take those keys, so a swap never saves what the next `load()` would drop) or **Cancel**. The same key in a *different* context is not a clash: it applies, and a note says which commands also use it and that the most specific context wins.

**Keyboard.** Everything is reachable with Tab: filter, each row's Record and Reset, the clash buttons. Focus returns to the row's Record button after every outcome.

## i18n and look

Text lives in the `x3ui.keymap` scope (shipped English source and Spanish); key names (Ctrl, Alt, Shift, Space, then…) use the same scope: `ui.keys.format` translates them in the document's language by default, so tooltips, menus, the hints and the nook's strip all say Mayús in Spanish; the elements pass their own locale. Both elements adopt the base sheet and use semantic tokens; forced colours get borders instead of fills.

---
title: UI flags
summary: "The UI flags driver holds app-wide named facts about the UI, such as which table has focus, each a cell that keys and commands use as their when."
tags: [ui-flags, keys, drivers]
slug: ui-flags
---

# UI flags

The UI flags driver holds named, app-wide facts about the UI, so one key can mean different things in different places. Flag names look like `table.focused` or `player.visible`. Every flag is a cell of booleans. [Keys](./?c=%2Fkeys.md) and [commands](./?c=%2Fcommands.md) take a `when` built from those cells, and when several bindings apply, the most specific one wins.

Install it once per document:

```js
import {install} from '@3sln/ui';
import * as uiFlags from '@3sln/ui/ui-flags';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
const ui = install(document);
const flags = uiFlags.install(ui);                // takes no options
const kb  = keys.install(ui);
const cmd = commands.install(ui, {keys: kb, flags});
```

`uiFlags.install(ui)` returns the same driver every time for that `ui`. `flags.dispose()` stops its focus listeners and visibility observers.

<deck-demo id="x3ui-ui-flags" src="/demos/ui-flags.js"></deck-demo>

```js
flags.define('table.editing', {label: 'Editing a cell', not: 'Not editing'}); // chip text
const off = flags.track(tableEl, 'table', {labels: {focused: 'Table is focused'}}); // table.focused
flags.track(playerEl, 'player', {focus: false, visible: true});                    // player.visible
flags.set('table.editing', true);
flags.cell('table.editing');  // the flag as a Cell<boolean>: the same cell every time
off(); // stop tracking
```

## Flags

| Kind | Flag | Set by |
|---|---|---|
| Focus | `<name>.focused` | `track(el, name)`. On while focus is anywhere inside the element, shadow roots included. |
| Visibility | `<name>.visible` | `track(el, name, {visible: true})`. On while at least `threshold` (default 0.25) of the element is on screen. |
| Manual | any other id | `set(id, bool)`, or `set(id, cell)` to follow an app cell (truthy is on), for app state such as `history.undo` or `card.revealed`. |

Several elements can share a name. The flag is on while any of them is focused or visible, and `target(name)` returns the one holding focus (useful for command payloads).

With dodo, track for the element's DOM lifetime:

```js
$attach: el => (el._off = flags.track(el, 'table')),
$detach: el => el._off(),
```

## Cells

A cell is any object with `onDirty(fn)` (returns an unsubscribe), `getValue()` and optionally `hasValue()`. Make your own with `cell`, `derive` and `constant` from [dodo's reactive module](https://github.com/3sln/dodo/blob/main/deck/reactive.md) (`@3sln/dodo/reactive`); ngin queries and hand-written objects fit too.

`flags.cell(id)` is a flag as a `Cell<boolean>`, one cell per id. It notifies once per burst of changes, and only when the value moved. A flag that follows an app cell has no value while that cell has none, and throws what it throws; a `when` treats both as "does not hold".

```js
import {cell, derive} from '@3sln/dodo/reactive';
const history = cell([]);
flags.set('history.undo', derive([history], h => h.length > 0)); // follows the app's own state
```

A development build warns, one turn after `flags.cell(id)`, about an id that nothing defines, sets or tracks: usually a typo.

## `when`

A `when` is a `Cell<boolean>`. Build one from flag cells:

```js
import {all, any, not} from '@3sln/ui/ui-flags';
when: flags.cell('table.focused')
when: all(flags.cell('table.focused'), not(flags.cell('table.editing')))
when: any(flags.cell('player.visible'), flags.cell('mini.visible'))
```

`all`, `any` and `not` return cells that also carry what they are made of, so weights, key conflicts and chips work. Any other cell (an app's own `online` cell) works too: it weighs 1 and has no chip, so give the binding a `whenLabel`. No `when` always holds.

## Most specific wins

Two bindings may share a key. Among the live ones, the `when` with the highest weight wins. Each flag weighs by what it tests; a negated flag weighs the same.

| Term | Weight |
|---|---|
| Focus flag (`x.focused`) | 4 |
| Manual flag | 2 |
| Visibility flag (`x.visible`) | 1 |
| An app cell | 1 |

`all(…)` weighs the sum of its parts, `any(…)` its lightest part, and no `when` weighs 0.

| Situation | Live bindings (weight) | Winner |
|---|---|---|
| Table focused, player visible | `table.next` (4), `audio.toggle` (1) | Next row |
| Answer hidden, player visible | `study.reveal` `not(card.revealed)` (2), `audio.toggle` (1) | Show answer |
| Answer shown, player visible | `audio.toggle` (1) | Play pronunciation |

Equal weights are broken by the consumer: the keys driver uses `priority`, then the newest binding.

## Freezing focus for command surfaces

A palette, search box or menu takes focus, which would change the flags its command runs with. Call `flags.freeze()` when the surface opens and call the function it returns when it closes. While frozen, focus flags keep their values; on release they re-read the real focus. Freezes nest. Focus inside any element with `data-x3-surface` has the same effect. Manual and visibility flags keep updating while frozen, so a command that sets a flag takes effect at once. The palette, search and the nook menu freeze the flags driver of the commands driver they were given.

## API

| Call | Returns |
|---|---|
| `define(id, {label, not})` | names a flag for display |
| `track(el, name, {focus, visible, threshold, labels})` | starts tracking; returns a stop function. Defaults: `focus: true`, `visible: false`, `threshold: 0.25`. `labels: {focused, visible}` sets chip text |
| `set(id, value = true)` | sets a manual flag to a boolean, or makes it follow a cell |
| `cell(id)` | the flag as a `Cell<boolean>` |
| `has(id)` | whether one flag is on now |
| `kind(id)` | `'focus'`, `'visible'` or `'manual'` |
| `label(id)` | chip text for `'x'` or `'!x'` (`not` if defined, else `Not: <label>`) |
| `unknown(when)` | flag ids in a `when` that nothing defines, sets or tracks, likely typos |
| `labelled()` | `[{id, label, kind}]` for every flag defined with a label: what a user may build a condition from (the keymap editor's Advanced picker) |
| `fromData(data)` | the `when` cell for `toData()`'s data, or `null` when the data is not a when-clause |
| `active()` | `[{id, label}]` for every flag that is on |
| `version` | a counter that changes with every flag change |
| `frozen`, `freeze()` | see above |
| `target(name)` | the tracked element holding focus for `name`, or `null` |
| `dispose()` | stops focus listeners, visibility observers and followed cells |

`@3sln/ui/ui-flags` also exports, for any `when`:

| Export | Returns |
|---|---|
| `all(...cells)`, `any(...cells)`, `not(cell)` | a `Cell<boolean>` that carries its structure |
| `holds(when)` | whether it holds now (no `when` holds; no value or an error does not) |
| `specificity(when)`, `compare(a, b)` | the weight; a comparator, most specific first |
| `chips(when)` | `[{id, negated, label, live}]` for keymap editors and palettes |
| `terms(when)` | `['a', '!b']` for a plain `all` of flags, else `null` |
| `toData(when, flags?)` | the `when` as JSON-safe data (`'a'`, `{not: d}`, `{all: [d…]}`, `{any: [d…]}`), or `null` when it holds an app cell (or, with `flags`, another driver's flag). Saved user conditions use it |

To rank your own bindings the way the keys driver does:

```js
const live = bindings.filter(b => holds(b.when));
live.sort((a, b) => compare(a.when, b.when) || b.priority - a.priority || b.order - a.order);
```

Re-rank when one of their `when` cells fires (`b.when.onDirty(rerank)`).

There is one flags driver per `ui`, so an iframe's document has its own. `createFlags({window})` makes an independent one, for tests.

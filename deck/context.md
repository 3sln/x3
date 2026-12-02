---
title: Context
summary: "The context driver holds named flags about what the user is doing, each readable as a cell that keys and commands use as their when."
tags: [context, keys, drivers]
slug: context
---

# Context

The context driver holds named flags about what the user is doing, so one key can mean different things in different places. Flag names look like `table.focused` or `player.visible`. Every flag is a [cell](./?c=%2Fcell.md) of booleans. [Keys](./?c=%2Fkeys.md) and [commands](./?c=%2Fcommands.md) take a `when` built from those cells, and when several bindings apply, the most specific one wins.

It is opt-in: install it once per document.

```js
import {install} from '@3sln/ui';
import * as context from '@3sln/ui/context';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
const ui = install(document);
const ctx = context.install(ui);                  // takes no options
const kb  = keys.install(ui);
const cmd = commands.install(ui, {keys: kb, context: ctx});
```

`context.install(ui)` returns the same driver every time for that `ui`. `ctx.dispose()` stops its focus listeners and visibility observers.

<deck-demo id="x3ui-context" src="/demos/context.js"></deck-demo>

```js
ctx.define('table.editing', {label: 'Editing a cell', not: 'Not editing'}); // chip text
const off = ctx.track(tableEl, 'table', {labels: {focused: 'Table is focused'}}); // table.focused
ctx.track(playerEl, 'player', {focus: false, visible: true});                    // player.visible
ctx.set('table.editing', true);
ctx.cell('table.editing');  // the flag as a Cell<boolean>: the same cell every time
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
$attach: el => (el._off = ctx.track(el, 'table')),
$detach: el => el._off(),
```

## Flag cells

`ctx.cell(id)` is the flag as a `Cell<boolean>` (`onDirty`, `getValue`, `hasValue`), one cell per id. It notifies once per burst of changes, and only when the value moved. A flag that follows an app cell has no value while that cell has none, and throws what it throws; a `when` treats both as "does not hold".

```js
import {cell, derive} from '@3sln/ui/cell';
const history = cell([]);
ctx.set('history.undo', derive([history], h => h.length > 0)); // follows the app's own state
```

A development build warns, one turn after `ctx.cell(id)`, about an id that nothing defines, sets or tracks: usually a typo.

## `when`

A `when` is a `Cell<boolean>`. Build one from flag cells:

```js
import {all, any, not} from '@3sln/ui/context';
when: ctx.cell('table.focused')
when: all(ctx.cell('table.focused'), not(ctx.cell('table.editing')))
when: any(ctx.cell('player.visible'), ctx.cell('mini.visible'))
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

A palette, search box or menu takes focus, which would change the context its command runs in. Call `ctx.freeze()` when the surface opens and call the function it returns when it closes. While frozen, focus flags keep their values; on release they re-read the real focus. Freezes nest. Focus inside any element with `data-x3-surface` has the same effect. Manual and visibility flags keep updating while frozen, so a command that sets a flag takes effect at once. The palette, search and the nook menu freeze the context of the commands driver they were given.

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
| `flags()` | `[{id, label, kind}]` for every flag defined with a label: what a user may build a condition from (the keymap editor's Advanced picker) |
| `fromData(data)` | the `when` cell for `toData()`'s data, or `null` when the data is not a when-clause |
| `active()` | `[{id, label}]` for every flag that is on |
| `version` | a counter that changes with every flag change |
| `frozen`, `freeze()` | see above |
| `target(name)` | the tracked element holding focus for `name`, or `null` |
| `dispose()` | stops focus listeners, visibility observers and followed cells |

`@3sln/ui/context` also exports, for any `when`:

| Export | Returns |
|---|---|
| `all(...cells)`, `any(...cells)`, `not(cell)` | a `Cell<boolean>` that carries its structure |
| `holds(when)` | whether it holds now (no `when` holds; no value or an error does not) |
| `specificity(when)`, `compare(a, b)` | the weight; a comparator, most specific first |
| `chips(when)` | `[{id, negated, label, live}]` for keymap editors and palettes |
| `terms(when)` | `['a', '!b']` for a plain `all` of flags, else `null` |
| `toData(when, ctx?)` | the `when` as JSON-safe data (`'a'`, `{not: d}`, `{all: [d…]}`, `{any: [d…]}`), or `null` when it holds an app cell (or, with `ctx`, another context's flag). Saved user conditions use it |

To rank your own bindings the way the keys driver does:

```js
const live = bindings.filter(b => holds(b.when));
live.sort((a, b) => compare(a.when, b.when) || b.priority - a.priority || b.order - a.order);
```

Re-rank when one of their `when` cells fires (`b.when.onDirty(rerank)`).

There is one context driver per `ui`, so an iframe's document has its own. `createContext({window})` makes an independent one, for tests.

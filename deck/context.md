---
title: Context
summary: "The context driver holds named flags about what the user is doing, which keys and commands test with when-clauses."
tags: [context, keys, drivers]
slug: context
---

# Context

The context driver holds named flags about what the user is doing, so one key can mean different things in different places. Flag names look like `table.focused` or `player.visible`. [Keys](./?c=%2Fkeys.md) and [commands](./?c=%2Fcommands.md) test them with a `when` clause, and when several bindings apply, the most specific one wins.

It is opt-in: install it once per document and hand it to the drivers that read `when`.

```js
import {install} from '@3sln/ui';
import * as context from '@3sln/ui/context';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
const ui = install(document);
const ctx = context.install(ui);                  // takes no options
const kb  = keys.install(ui, {context: ctx});
const cmd = commands.install(ui, {keys: kb, context: ctx});
```

`context.install(ui)` returns the same driver every time for that `ui`. `ctx.dispose()` stops its focus listeners and visibility observers.

<deck-demo id="x3ui-context" src="/demos/context.js"></deck-demo>

```js
ctx.define('table.editing', {label: 'Editing a cell', not: 'Not editing'}); // chip text
const off = ctx.track(tableEl, 'table', {labels: {focused: 'Table is focused'}}); // table.focused
ctx.track(playerEl, 'player', {focus: false, visible: true});                    // player.visible
ctx.set('table.editing', true);
off(); // stop tracking
```

## Flags

| Kind | Flag | Set by |
|---|---|---|
| Focus | `<name>.focused` | `track(el, name)`. On while focus is anywhere inside the element, shadow roots included. |
| Visibility | `<name>.visible` | `track(el, name, {visible: true})`. On while at least `threshold` (default 0.25) of the element is on screen. |
| Manual | any other id | `set(id, bool)`, for app state such as `history.undo` or `card.revealed`. |

Several elements can share a name. The flag is on while any of them is focused or visible, and `target(name)` returns the one holding focus (useful for command payloads).

With dodo, track for the element's DOM lifetime:

```js
$attach: el => (el._off = ctx.track(el, 'table')),
$detach: el => el._off(),
```

## `when`

A `when` is one of:

- a string of space-separated terms that must all hold: `'table.focused !table.editing'` (`!` negates);
- the same as an array: `['table.focused', '!table.editing']`;
- a function `(ctx) => boolean`, for conditions terms cannot express;
- nothing, which always holds.

## Most specific wins

Two bindings may share a key. Among the live ones, the `when` with the highest weight wins. Each term weighs by what it tests; a negated term weighs the same.

| Term tests | Weight |
|---|---|
| Focus (`x.focused`) | 4 |
| Manual flag | 2 |
| Visibility (`x.visible`) | 1 |
| A function | 1 |

A `when` weighs the sum of its terms; no `when` weighs 0.

| Situation | Live bindings (weight) | Winner |
|---|---|---|
| Table focused, player visible | `table.next` (4), `audio.toggle` (1) | Next row |
| Answer hidden, player visible | `study.reveal` `!card.revealed` (2), `audio.toggle` (1) | Show answer |
| Answer shown, player visible | `audio.toggle` (1) | Play pronunciation |

Equal weights are broken by the consumer: the keys driver uses `priority`, then the newest binding.

## Freezing focus for command surfaces

A palette, search box or menu takes focus, which would change the context its command runs in. Call `ctx.freeze()` when the surface opens and call the function it returns when it closes. While frozen, focus flags keep their values; on release they re-read the real focus. Freezes nest. Focus inside any element with `data-x3-surface` has the same effect. Manual and visibility flags keep updating while frozen, so a command that sets a flag takes effect at once. The palette, search and the nook menu freeze the context of the commands driver they were given.

## API

| Call | Returns |
|---|---|
| `define(id, {label, not})` | names a flag for display |
| `track(el, name, {focus, visible, threshold, labels})` | starts tracking; returns a stop function. Defaults: `focus: true`, `visible: false`, `threshold: 0.25`. `labels: {focused, visible}` sets chip text |
| `set(id, bool = true)` | sets a manual flag |
| `has(id)` | whether one flag is on |
| `matches(when, ctx?)` | whether a `when` holds now; a function receives `ctx` (default: this driver) |
| `specificity(when)` | the weight |
| `compare(a, b)` | comparator for two `when`s, most specific first |
| `terms(when)` | the parsed terms |
| `chips(when)` | `[{term, id, negated, label, live}]` for keymap editors and palettes; a function gives one `(custom condition)` chip |
| `label(term)` | chip text for `'x'` or `'!x'` (`not` if defined, else `Not: <label>`) |
| `unknown(when)` | ids that nothing defines, sets or tracks, likely typos |
| `active()` | `[{id, label}]` for every flag that is on |
| `subscribe(fn)` | calls `fn(ctx)` once per burst of changes; returns an unsubscribe. A `change` event also fires |
| `version` | a counter that changes with every flag change |
| `frozen`, `freeze()` | see above |
| `target(name)` | the tracked element holding focus for `name`, or `null` |
| `dispose()` | stops focus listeners and visibility observers |

To rank your own bindings the way the keys driver does:

```js
const live = bindings.filter(b => ctx.matches(b.when));
live.sort((a, b) => ctx.compare(a.when, b.when) || b.priority - a.priority || b.order - a.order);
```

Re-rank when `subscribe` fires.

There is one context driver per `ui`, so an iframe's document has its own. `createContext({window})` makes an independent one, for tests.

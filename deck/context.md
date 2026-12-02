---
title: Context
summary: "ui.context: named, labelled UI flags (focus, visibility, manual) that when-clauses on keys and commands read, with most-specific-wins weights."
tags: [core, context, keys]
slug: context
---

# Context

`ui.context` answers "what is the user doing right now?" so one key can mean different things in different places. Keys and commands name the context they apply in with a `when` clause; the most specific live binding wins. Context never touches the DOM until you track an element, and it uses no global observers.

## Flags and their sources

| Source | Flag | Driven by |
|---|---|---|
| Focus | `<name>.focused` | One capture `focusin`/`focusout` pair per document. Focus is decided from `composedPath()`, so a tracked element is focused when focus is inside it, shadow roots included. |
| Visibility | `<name>.visible` | One `IntersectionObserver` per tracked element (threshold 0.25). Nothing else on the page is observed. |
| Manual | any other id | `set(id, bool)`, for app state such as `history.undo` or `card.revealed`. |

```js
ui.context.define('table.editing', {label: 'Editing a cell', not: 'Not editing'}); // chip text
const off = ui.context.track(tableEl, 'table', {labels: {focused: 'Table is focused'}}); // table.focused
ui.context.track(playerEl, 'player', {focus: false, visible: true});                    // player.visible
ui.context.set('table.editing', true);
off(); // stop tracking
```

With dodo, tracking follows the element's DOM lifetime: `$attach: el => (el._off = ui.context.track(el, 'table'))`, `$detach: el => el._off()`. Several elements may share a name; the flag is on while any of them is focused or visible, and `target(name)` returns the one holding focus (for command payloads).

<deck-demo id="x3ui-context" src="/demos/context.js"></deck-demo>

## `when`

A `when` is one of:

- a string of space-separated terms, all of which must hold: `'table.focused !table.editing'` (`!` negates);
- the same as an array: `['table.focused', '!table.editing']`;
- a function `(ctx) => boolean`, the escape hatch for anything tags cannot say;
- nothing, which always holds.

## Most specific wins

Two bindings on one key are both allowed. While the keys fire, the live ones compete and the one with the highest specificity wins. Each term weighs by what it tests, and a negation weighs like its term.

| Term tests | Weight | Why |
|---|---|---|
| Focus (`x.focused`) | 4 | The user put the caret there: the strongest sign of intent. |
| Manual flag | 2 | The app asserting a mode. |
| Visibility (`x.visible`) | 1 | It is merely on screen. |
| A function | 1 | Opaque, so it counts as the weakest claim. |

A `when` weighs the sum of its terms; no `when` weighs 0. Plain term counts would tie `table.focused` with `player.visible`, and a tie falls to load order, which makes Space unpredictable.

| Case | Live bindings (weight) | Winner |
|---|---|---|
| Table focused, player visible | `table.next` (4), `audio.toggle` (1) | Next row |
| Answer hidden, player visible | `study.reveal` `!card.revealed` (2), `audio.toggle` (1) | Show answer |
| Answer shown, player visible | `audio.toggle` (1) | Play pronunciation |

Ties are for the consumer to break (`ui.keys` uses `priority`, then the newest binding).

## Command surfaces freeze focus

A palette, search box or menu takes focus, which would change the context its command runs in. Call `freeze()` when the surface opens and call the returned function when it closes: focus-derived flags hold their values while frozen and re-read the real focus on release. Freezes are counted, so nested surfaces are fine. Any element carrying `data-x3-surface` has the same effect for focus inside it. Manual and visibility flags keep updating, so a command that sets a flag takes effect immediately.

## API for keys and commands

| Call | Returns |
|---|---|
| `has(id)` | whether one flag is live |
| `matches(when, ctx?)` | whether a `when` holds now; a function gets `ctx` (default: `ui.context`) |
| `specificity(when)` | the weight, for ranking live bindings |
| `compare(a, b)` | comparator for two `when`s, most specific first |
| `terms(when)` | the parsed terms |
| `chips(when)` | `[{term, id, negated, label, live}]` for the keymap editor and palette; a function gives one `(custom condition)` chip |
| `label(term)` | chip text for `'x'` or `'!x'` (`not` if defined, else `Not: <label>`) |
| `unknown(when)` | ids that nothing defines, sets or tracks (a likely typo, for dev warnings) |
| `active()` | `[{id, label}]` for every live flag |
| `subscribe(fn)` | calls `fn(ui.context)` once per burst of changes (microtask); returns an unsubscribe. A `change` event fires too |
| `version` | counter that changes with every flag change, for cache checks |
| `frozen`, `freeze()` | see above |
| `target(name)` | the tracked element holding focus for `name`, or `null` |

A consumer ranks like this:

```js
const live = bindings.filter(b => ui.context.matches(b.when));
live.sort((a, b) => ui.context.compare(a.when, b.when) || b.priority - a.priority || b.order - a.order);
```

and re-reads when `subscribe` fires; it should not poll. `createContext({window})` makes an independent context (tests, iframes); `ui.context` is the one per window.

Related: [Conventions](./?c=%2Fconventions.md), [Accessibility and contrast](./?c=%2Faccessibility.md).

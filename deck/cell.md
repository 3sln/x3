---
title: Cells
summary: "A cell is a small reactive value that commands, context and other drivers read; @3sln/ui/cell makes them for apps without a reactive library."
tags: [cell, drivers]
slug: cell
---

# Cells

A cell is a value that can tell you when it changes. [Commands](./?c=%2Fcommands.md), [context](./?c=%2Fcontext.md) flags, the [keys](./?c=%2Fkeys.md) driver and the [media](./?c=%2Fmedia.md) transport read your app's state through cells, so every surface follows it without being told to repaint.

`@3sln/ui` depends only on the shape of a cell, not on a library. dodo's cells, ngin queries and any object you write yourself all work. `@3sln/ui/cell` has three small helpers for apps that have none.

<deck-demo id="x3ui-cell" src="/demos/cell.js"></deck-demo>

```js
import {cell, derive} from '@3sln/ui/cell';

const bold = cell(false);
cmd.register({name: 'fmt.bold', kind: 'toggle', label: 'Bold', value: bold, run: v => bold.setValue(v)});

const history = cell([]);
cmd.register({name: 'edit.undo', label: 'Undo', disabled: derive([history], h => !h.length && 'Nothing to undo'), run: undo});
```

## The protocol

```js
{
  onDirty(fn) -> unsubscribe, // fn is called when the value may have changed
  getValue(),                 // the current value
  hasValue?(),                // false while there is no value yet (optional; missing means ready)
}
```

- **Push to invalidate, pull to read.** `onDirty` only says that something may have changed; the reader calls `getValue()` when it is ready to repaint, so a burst of changes costs one read.
- **No value yet.** While `hasValue()` returns false, `getValue()` should not be trusted. A command shows as unavailable ("Loading…") until its cells have values. Notify `onDirty` listeners when readiness changes, even if the value does not.
- **Errors are thrown** from `getValue()` or `hasValue()`. A command with a failing cell shows as unavailable and reports the error.

A hand-written cell:

```js
const online = {
  onDirty(fn) {
    addEventListener('online', fn); addEventListener('offline', fn);
    return () => { removeEventListener('online', fn); removeEventListener('offline', fn); };
  },
  getValue: () => navigator.onLine,
  hasValue: () => true,
};
```

## Helpers

| Call | Returns |
|---|---|
| `cell(initial)` | a writable cell: `getValue()`, `setValue(v)`, `update(fn)`, `onDirty(fn)`, `hasValue()` (always true). Setting an equal value (`Object.is`) does not notify |
| `derive(deps, fn)` | a read-only cell of `fn(...values)` over cells or plain values (one dependency needs no array) |
| `constant(value)` | a cell that never changes |
| `isCell(x)` | whether `x` has `onDirty` and `getValue` |
| `ready(x)` | whether a cell (or plain value) has a value; throws what the cell throws |

`derive`:

- runs `fn` once per upstream change while something listens to it, and on every read while nothing does;
- has no value while any dependency has none: `hasValue()` is false, `getValue()` returns `undefined`, and `fn` does not run. `hasValue()` never runs `fn`;
- throws when a dependency or `fn` throws, and does not keep the error: the next read tries again;
- subscribes to its dependencies on its first listener and lets go on its last.

These follow the same rules as dodo's `cell`, `derive` and `constant`, so the two mix freely.


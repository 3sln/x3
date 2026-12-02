---
title: Quick pick
summary: "A field with grouped results underneath: type, see matches, press Enter. The base of the palette, search and the nook's menu."
tags: [composition, pick, overlay]
slug: pick
---

# Quick pick

A quick pick is a text field with grouped results underneath: the user types, sees matches and presses Enter. Use it for any "go to", "run" or "find" surface. The [command palette](./?c=%2Fpalette.md), [search](./?c=%2Fsearch.md) and the nook's menu are built on it.

`install(ui)` returns the **picker**; `picker.create(options)` makes a pick.

<deck-demo id="x3ui-pick" src="/demos/pick.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import * as quickPick from '@3sln/ui/pick';

const ui = install(document);
const picker = quickPick.install(ui);
const pick = picker.create({
  label: 'Go to…',
  sources: [{id: 'pages', label: 'Pages', run: text => pages.filter(p => p.title.includes(text))}],
  onAccept: (row, {source}) => { go(row.id); return 'close'; },
});
pick.open();            // modal dialog, or a bottom sheet on a narrow screen
```

## The picker

| Member | Meaning |
|---|---|
| `create(options)` | A new pick (a handle, below) |
| `css.pick` | The pick's stylesheet (the pick adopts it itself) |
| `dispose()` | Disposes every pick it made |

## Options

| Option | Meaning |
|---|---|
| `sources` | `source[]`, or `(text) => source[]` (see below) |
| `onAccept(row, meta)` | Runs on Enter or a click. Return `'close'` (default), `'stay'` or `{ask: step}`. `meta` is `{source, section, recent, pick}` |
| `live(row)` | Fields to merge into a painted row. Read on every paint, so state changes never re-run the sources |
| `label`, `placeholder`, `empty` | String or `tr => string`. You translate your own text |
| `presentation` | `auto` (default: a sheet below the compact breakpoint), `dialog`, `sheet` or `inline` |
| `collapsible` | With `inline`: show results only while the field has focus |
| `container` | Where the pick mounts (default `document.body`). Use it with `inline` |
| `recents` | `{key, max = 8, store?}`: remembered picks, see below |
| `limit` (50), `settle` (250), `announce` (350) | Rows per section before "Show N more"; ms before painted rows stop moving; ms before the live region speaks |
| `onClose`, `onEscape`, `onPaint` | Hooks. `onEscape` is for `inline` |

The handle has `open(text)`, `close()`, `refresh()`, `requery()`, `track(target, {state = 'change', registry = 'registry'})` (calls `refresh()` and `requery()` on those events; returns an off function), `ask(step)`, `back()`, `dispose()`, and `input`, `list`, `status`, `dialog`, `host`, `isOpen`.

## Sources

A source supplies rows: a synchronous filter, a fetch or a stream.

```js
{
  id: 'catalogue', label: 'Catalogue',   // label: string | tr => string
  order: 5,                              // sections sort by order, highest first
  limit: 50,                             // rows before "Show N more"
  minQuery: 0, debounce: 0,
  timeout: 8000, slowAfter: 1500,
  run(text, {signal}) {                  // rows | Promise<rows> | AsyncIterable<rows | part>
    return fetch(`/api?q=${text}`, {signal}).then(r => r.json());
  },
}
```

A row is `{id, title, subtitle, icon, chips, kbd, value, state: 'on' | 'off', disabled, why, matches, section}`.

- `matches` is a list of `[from, to]` ranges in `title` to highlight.
- `section` (`{id, label, order, limit}`) lets one source fill several groups, for example commands grouped by their group.
- A streaming source yields rows, or parts `{rows, replace, note, final}`. Yielding a row `id` again updates that row in place.

### When a source fails

Every source ends in exactly one result:

- **rows** (possibly none);
- **unavailable**, when `run` throws, rejects or the stream breaks. It shows as "Catalogue: unavailable (503)", never as "No results";
- **timed out**, after `timeout` ms. It shows as "Catalogue: timed out".

After `slowAfter` ms without a result, the header says "still searching…". After a timeout the source's `signal` is aborted and late results are ignored. Other sources are unaffected. A final `note` (such as "Semantic search unavailable") shows under the rows.

### Without the DOM

`runSources(sources, text, {signal, onSection})` runs sources by the same rules with no UI, for engines. `fold(text)` returns the case- and accent-insensitive form to match on.

## Behaviour

- **Rows don't move once painted.** Sections may reorder as they arrive until the user interacts (arrows, hover, click) or `settle` ms pass. After that, late sections append below, late rows of an earlier section go in a continuation group at the end, and a repeated `id` updates in place.
- **Enter runs the highlighted row.** The highlight follows the first row until the user moves it, then stays on that row. Enter pressed before any row exists runs the first row to arrive, or does nothing if every source finishes empty.
- **State changes repaint in place.** `refresh()` re-reads `live(row)` and patches only changed rows: same elements, highlight kept, nothing re-announced. Only `requery()` runs the sources again. `track(ui.commands)` wires both to the [commands](./?c=%2Fcommands.md) registry.
- **Show N more.** A section shows its first `limit` rows and then a "Show N more" row; Enter on it expands the section in place.
- **Toggles stay open.** `'stay'` from `onAccept` keeps the surface open, repaints in place and records nothing in recents.
- **Typing with an IME is safe.** The field is never replaced, queries run on committed text, and Enter or arrows during composition go to the IME.
- **A polite live region** announces "3 results", "No results", "Catalogue unavailable", "Catalogue: still searching…" and "Catalogue timed out", only when the text changes.

## Steps

A step asks a follow-up in the same field. Return `{ask: step}` from `onAccept`: the field clears, a crumb shows the step's title, and typing queries the step's sources. Backspace on an empty field or Escape goes back. Picking runs the step's `onPick`, whose return works like `onAccept`'s.

```js
import {choiceStep, rangeStep} from '@3sln/ui/pick';

onAccept: row => row.id === 'theme' && {ask: choiceStep(ui, {title: 'Theme', value: 'dark',
  options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}], onPick: v => { setTheme(v); return 'close'; }})}
```

- `choiceStep(ui, {title, options, value, onPick})` filters options as you type and marks the current value.
- `rangeStep(ui, {title, value, min, max, step, bigStep, format, onPick})` offers `±step` and `±bigStep` rows, each showing where it lands. Typing a number adds a "Set to N" row, clamped to `min` and `max`. `format` formats the value.

## Recents

With `recents: {key: 'palette'}`, picks that close the surface are remembered and shown first, under "Recent", when the field is empty.

- Only picks that close are recorded, so toggling never inserts a row above the one you are on. When a step finishes, the row that opened it is recorded.
- Rows are stored as `{source, id, title, subtitle, icon}` in `localStorage` under `x3ui:v1:app:<app>:pick:<key>`, or in your own `store: {get(), set(list)}`.
- A picked recent reaches `onAccept` with its original `id` and `meta.recent: true`. `live` also sees the original `id`, so state stays current.

## Presentation

- **Dialog and sheet.** A native modal `<dialog>` via [`ui.dialog`](./?c=%2Fdialog.md): Escape closes (after stepping back), clicking outside dismisses, focus returns on close. Below the compact breakpoint it is a bottom sheet above the keyboard, with a drag-down grip. Field text is at least 16 px so iOS does not zoom.
- **Context is kept.** While open, the pick is a [layer](./?c=%2Fplace-layers.md) surface (host has `data-x3-surface`) and holds [`ui.context.freeze()`](./?c=%2Fcontext.md), so focusing the field does not turn off contexts such as `table.focused`. Commands stay listed; only their shortcuts pause.
- **Inline.** `presentation: 'inline'` renders into `container` without a top layer, for a pick inside another surface (such as the nook's menu in an `<x3ui-popover>`). Escape clears the field, then calls `onEscape`. Add `collapsible` to show results only while the field has focus.

## Keyboard

| Key | |
|---|---|
| Up, Down | Move the highlight (wraps) |
| Page Up, Page Down | Move by 8 |
| Enter | Run the highlighted row (or expand "Show N more") |
| Escape | Back one step, else close (inline: clear, then `onEscape`) |
| Backspace on an empty field | Back one step |
| Tab | Leaves the field; never captured |

Keys typed in the field do not trigger app shortcuts. Hovering a row highlights it and stops rows moving; a tap or click runs it.

## Styling and text

The pick renders in a shadow root with semantic tokens. The highlighted row has a neutral `surface-3` fill, matched text is bolder, toggles show a switch, and a failing source is a muted note with a thin danger edge. In forced colours the selected row uses `Highlight`, matches are underlined, and switches use system colours with a border; row text also says "On" or "Off" for screen readers. The spinner stops under reduced motion.

Library text is in the `x3ui.pick` [i18n](./?c=%2Fi18n.md) scope (English and Spanish ship). Labels and row text come from you.

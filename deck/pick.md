---
title: Quick pick
summary: "@3sln/ui/pick: the field-and-listbox shell that palette, search and nook's menu share. Sources (sync, async, streaming) with one final each, rows that never move once painted, in-place repaint on state ticks, steps, recents, a live region."
tags: [composition, pick, overlay]
slug: pick
---

# Quick pick

`@3sln/ui/pick` is the shell behind every "type, see grouped results, press Enter" surface: the command palette, search and nook's menu. It is a composition (about 7 KB): importing it adds `ui.pick(options)` and its sheet through [`install()`](./?c=%2Finstall.md)'s seams, and core never imports it.

<deck-demo id="x3ui-pick" src="/demos/pick.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/pick';

const ui = install(document);
const pick = ui.pick({
  label: 'Go to…',
  sources: [{id: 'pages', label: 'Pages', run: text => pages.filter(p => p.title.includes(text))}],
  onAccept: (row, {source}) => { go(row.id); return 'close'; },
});
pick.open();            // modal dialog, or a bottom sheet on a narrow screen
```

## Options

| Option | Meaning |
|---|---|
| `sources` | `source[]`, or `(text) => source[]` (see below) |
| `onAccept(row, meta)` | Runs for Enter or a click. Returns `'close'` (default), `'stay'` or `{ask: step}`. `meta` is `{source, section, recent, pick}` |
| `live(row)` | Fields to merge into a painted row. Read on every paint, so state ticks never re-query |
| `label`, `placeholder`, `empty` | String or `tr => string` (callers translate their own text) |
| `presentation` | `auto` (default: a sheet below the compact breakpoint), `dialog`, `sheet` or `inline` |
| `collapsible` | With `inline`: show the results only while the field has focus (what `<x3ui-search>` uses) |
| `container` | Where the host mounts (default `document.body`). Use it with `inline` |
| `recents` | `{key, max = 8, store?}`: remembered picks, see below |
| `limit` (50), `settle` (250), `announce` (350) | Rows per section before "Show N more", the settle window in ms, the live-region delay in ms |
| `onClose`, `onEscape`, `onPaint` | Hooks (`onEscape` is for `inline`) |

The handle has `open(text)`, `close()`, `refresh()`, `requery()`, `track(target, {state, registry})`, `ask(step)`, `back()`, `dispose()`, plus `input`, `list`, `status`, `dialog`, `host` and `isOpen`.

## Sources

A source is how rows get in. One API covers a synchronous filter, a fetch and a streaming search:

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

A row is `{id, title, subtitle, icon, chips, kbd, value, state: 'on' | 'off', disabled, why, matches, section}`. `matches` is `[[from, to]]` ranges in `title` to highlight; `section` (`{id, label, order, limit}`) lets one source fill several groups, which is how a palette groups commands by their group. A streaming source yields rows or parts `{rows, replace, note, final}`; repeating a row `id` updates that row in place.

**The failure contract.** Every source that runs ends in exactly **one** final:

- **rows** (possibly none),
- **`{error: 'unavailable'}`** when `run` throws, rejects or the stream breaks, rendered as "Catalogue: unavailable (503)" and never as "No results",
- **`{error: 'timeout'}`** after `timeout` ms, rendered as "Catalogue: timed out".

After `slowAfter` ms without a final the section header says "still searching…" (once). A late result after the timeout is ignored, and the source's `signal` is aborted. Other sources are unaffected. A final `note` (for example "Semantic search unavailable" when one engine of a hybrid failed) shows under the rows. `runSources(sources, text, {signal, onSection})` is the same machinery without the DOM, exported for engines (and tested under Node and Bun); `fold(text)` is the case- and accent-insensitive form to match on.

## Invariants

Each is a test, in Chromium and Firefox.

- **IME.** The `<input>` is created once and never replaced. Queries run on committed text (`compositionend`), not mid-composition, and Enter or arrows pressed during composition are the IME's.
- **Rows never move.** Until the user interacts (arrows, hover, click) or `settle` ms pass after the first rows, sections may sort as they arrive. After that nothing already painted moves: late sections append below, late rows of a section that is no longer last go in a continuation group at the end, and a repeated row id updates in place.
- **The highlight.** It follows the first row until the user acts, then sticks to its row. **Enter runs the highlighted row.** Enter before any row exists is queued and runs the first row to arrive, then is dropped if every source finishes with no rows.
- **State ticks repaint in place.** `refresh()` (or `track`'s `state` event) re-reads `live(row)` and patches only rows that changed: same elements, highlight kept, nothing re-announced. **Only registry changes re-query**: `requery()` runs the sources again and keeps the highlighted row if it survives. `track(registry)` wires both, for the [commands](./?c=%2Fcommands.md) registry's `change` and `registry` events. This is what lets a palette stay usable while a player ticks every 120 ms.
- **Show N more.** A section shows its first `limit` (50) rows and then a "Show N more" row. Enter on it expands that section in place.
- **Toggles stay open.** `onAccept` returning `'stay'` keeps the surface open, repaints in place and moves nothing; nothing is recorded in recents.
- **Tab is never captured.** There are no scope chips and no tab handling, so Tab leaves the field (WCAG 2.1.2). Keys typed in the field do not reach app shortcuts.
- **A polite live region** says "3 results", "No results", "Catalogue unavailable", "Catalogue: still searching…" and "Catalogue timed out". It only changes when the text does.

## Steps: choice and range, in the same field

`onAccept` can return `{ask: step}`: the field clears, a crumb shows the title, and the same input now queries the step's sources. Backspace on an empty field or Escape goes back one step; picking runs the step's `onPick` and its result (`'close'` normally).

```js
import {choiceStep, rangeStep} from '@3sln/ui/pick';

onAccept: row => row.id === 'theme' && {ask: choiceStep(ui, {title: 'Theme', value: 'dark',
  options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}], onPick: v => { setTheme(v); return 'close'; }})}
```

`choiceStep` filters as you type and marks the current value. `rangeStep` offers `±step` and `±bigStep` rows (with where each lands); typing a number adds a "Set to N" row above them, clamped to `min` and `max`; `format` shows the value.

## Recents

`recents: {key: 'palette'}` remembers picks that **close** the surface and shows them first, as "Recent", on an empty query. They are recorded only on close, so a toggle never inserts a row above the one you are on. When a step finishes, the row that opened it is recorded. Rows are stored as `{source, id, title, subtitle, icon}` in `localStorage` under `x3ui:v1:app:<app>:pick:<key>` (or in your own `store: {get(), set(list)}`), and a picked recent reaches `onAccept` with its original `id` and `meta.recent: true`; `live` sees the original `id`, so state stays current.

## Layers, context and presentation

- **A surface.** The dialog is pushed into [`ui.layers`](./?c=%2Fplace-layers.md) with `{modal, surface}` **before** `showModal()`, and [`ui.context.freeze()`](./?c=%2Fcontext.md) is held while it is open, so focus moving into the field does not drop `table.focused` and every table command with it. The host carries `data-x3-surface`. Under a surface, commands stay available to pick and only their keys pause.
- **Top layer.** It is a native `<dialog>` driven by [`ui.dialog`](./?c=%2Fdialog.md): focus is restored on close, Escape closes (after stepping back), and light dismiss is the dialog's own. Below the compact breakpoint it opens as a bottom sheet with a grip you can drag down, above the keyboard; the field's text stays at least 16 px so iOS does not zoom.
- **Inline.** `presentation: 'inline'` renders into `container` with no top layer, for a pick that lives in another surface, such as nook's menu inside an `<x3ui-popover>`. Escape clears the field, then calls `onEscape`.

## Keyboard

| Key | |
|---|---|
| Up, Down | Move the highlight (wraps) |
| Page Up, Page Down | Move by 8 |
| Enter | Run the highlighted row (or queue, or expand "Show N more") |
| Escape | Back one step, else close (inline: clear, then `onEscape`) |
| Backspace on an empty field | Back one step |
| Tab | Not captured |

Hovering a row highlights it (and freezes the layout); a tap or click runs it.

## Styling and text

The shell paints with semantic tokens only and adopts `norm` and `base` plus its own sheet into a shadow root, so it looks the same in any host. The look is deliberately calm: the highlighted row is a neutral `surface-3` fill, matched text is heavier weight (never the browser's yellow `mark`), a switch is a filled track in the foreground colour, the field's focus line is a neutral strong line, and a failing source is a muted note with a thin danger-coloured edge, never a filled row. Accent is left to the page's one call to action. Forced colours use `Highlight` for the selected row, underline the matches, and draw the switch with system colours and a border; the state is also in the row's text ("On" or "Off", read by screen readers). The spinner stops under reduced motion. An inline pick can be `collapsible` (option; `<x3ui-search>` sets it): the results show only while the field has focus. All library text is in the `x3ui.pick` [i18n](./?c=%2Fi18n.md) scope (Spanish ships); labels and row text come from the caller.

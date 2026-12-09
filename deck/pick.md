---
title: Quick pick
summary: "A field with grouped results underneath: type, see matches, press Enter. The base of the command palette, app search and the nook's menu."
tags: [composition]
slug: pick
---

# Quick pick

A quick pick is a text field with grouped results underneath: the user types, sees matches and presses Enter. Use it for any "go to", "run" or "find" surface. The [command palette](./?c=%2Fcommand-palette.md), [app search](./?c=%2Fapp-search.md) and the nook's menu are built on it.

`install(ui)` returns the **picker**; `picker.create(options)` makes a pick.

<deck-demo id="x3-pick" src="/demos/pick.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as quickPick from '@3sln/x3/pick';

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
| `onClose`, `onEscape`, `onPaint`, `onDone` | Hooks. `onEscape` and `onDone(row, {…meta, step})` (a row or a step's answer was accepted and the field reset) are for `inline` |

The handle has `open(text)`, `close()`, `refresh()`, `requery()`, `track(target, {state = 'change', registry = 'registry'})` (calls `refresh()` and `requery()` on those events; returns an off function), `ask(step)`, `back()`, `hint(text, scope)`, `dispose()`, and `input`, `list`, `status`, `dialog`, `host`, `isOpen`.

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

A row is `{id, title, subtitle, icon, chips, kbd, value, state: 'on' | 'off', disabled, why, matches, section, group, gicon, act, ctl}`.

- `matches` is a list of `[from, to]` ranges in `title` to highlight (only while the query has two or more characters).
- `group` (with `gicon`, an icon key) names where a result comes from, ahead of its `subtitle`, shown only where a section holds more than one group (the accessible name always has it).
- `ctl` (`{key, make(signal) -> Element, css?}`) puts a live control (a switch, a slider) beside the row, made once per `key`; it replaces the row's `state` and `value` display. Like `act`, it sits beside the option, never inside it, and is reachable with Tab.
- `section` (`{id, label, order, limit}`) lets one source fill several groups, for example commands grouped by their group.
- A streaming source yields rows, or parts `{rows, replace, note, final}`. Yielding a row `id` again updates that row in place.

### When a source fails

Every source ends in exactly one result:

- rows (possibly none);
- unavailable, when `run` throws, rejects or the stream breaks. It shows as "Catalogue: unavailable (503)", never as "No results";
- timed out, after `timeout` ms. It shows as "Catalogue: timed out".

After `slowAfter` ms without a result, the header says "still searching…". After a timeout the source's `signal` is aborted and late results are ignored. Other sources are unaffected: a source that fails, is slow or times out after other sources have painted rows still shows its header and its "unavailable" or "timed out" line, appended below the rows already there. A final `note` (such as "Semantic search unavailable") shows under the rows.

### Without the DOM

`runSources(sources, text, {signal, onSection})` runs sources by the same rules with no UI, for engines. `fold(text)` returns the case- and accent-insensitive form to match on.

## Behaviour

- Rows don't move once painted. Sections may reorder as they arrive until the user interacts (arrows, hover, click) or `settle` ms pass. After that, late sections append below, late rows of an earlier section go in a continuation group at the end, and a repeated `id` updates in place.
- The highlight follows the first row until the user moves it, then stays on that row. Enter pressed before any row exists runs the first row to arrive, or does nothing if every source finishes empty.
- `refresh()` re-reads `live(row)` and patches only changed rows: same elements, highlight kept, nothing re-announced. Only `requery()` runs the sources again. `track(cmd)` wires both to a [commands](./?c=%2Fcommands.md) driver.
- A section shows its first `limit` rows and then a "Show N more" row; Enter on it adds the next `limit` rows in place. In a step, the next page also comes as the list scrolls to its end, so a long list of options never builds every row.
- `'stay'` from `onAccept` keeps the surface open, repaints in place and records nothing in recents.
- A `disabled` row does nothing on Enter, click or tap, and the surface stays open. It is never the default highlight. A Recent row copies `disabled` and `why` from its source row, so a destination that is unavailable now is unavailable in Recent too.
- The active row has a bar at its start as well as a tint, so it shows in light and dark themes. Key hints (`kbd`) are hidden when no fine pointer exists.
- With an IME, the field is never replaced, queries run on committed text, and Enter or arrows during composition go to the IME.
- A polite live region announces "3 results", "No results", "Catalogue unavailable", "Catalogue: still searching…" and "Catalogue timed out", only when the text changes.

## Steps

A step asks a follow-up in the same field. Return `{ask: step}` from `onAccept`: the field clears, a Back button shows the step's title (it never takes focus from the field, so the on-screen keyboard stays up), the field's placeholder and label become the step's title, and typing queries the step's sources. A step that asks another step stacks: Back and Backspace on an empty field each go back exactly one step, restoring the text typed there, and from the first step return to the original query. Escape closes, from a step too. Going back restores the highlight to the row that opened the step. The Back button truncates a long title (its name keeps the whole title) and the field keeps at least 8em. Picking runs the step's `onPick`, whose return works like `onAccept`'s; `{why}` instead keeps the step open and says why under the field. A step may set `empty` to say what its empty panel reads (a typed value step says the format); the live region says the same text as the panel.

| Step key | |
|---|---|
| `title`, `placeholder` | the Back button's text; the field's placeholder and label (default: the title) |
| `sources`, `onPick(row, meta)` | what the field lists, and what picking a row does |
| `digits` | 1 to 9 in the empty field pick the first nine rows (their key hints show the digit) |
| `value`, `inputMode`, `enter(text)` | the field is the answer: it starts holding `value`, selected; Enter calls `enter` with the text |
| `form(signal, answer)`, `css` | an element shown in place of the list, with the title in the bar; call `answer(result)` when it is submitted. `css` sheets are adopted for it; its controls let go on `signal` |

```js
import {choiceStep, rangeStep} from '@3sln/x3/pick';

onAccept: row => row.id === 'theme' && {ask: choiceStep(ui, {title: 'Theme', value: 'dark',
  options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}], onPick: v => { setTheme(v); return 'close'; }})}
```

- `choiceStep(ui, {title, placeholder, label, options, value, start, digits, long, search, onPick})` filters options as you type and marks the current `value`; `start` (default: the current value) is highlighted first. `digits` numbers the first nine. `long` lists the current value first until something is typed. `search(text, {signal})` returns options (or a promise of them) instead of filtering `options`, for a set too large to list. `label` names the section (default: the title).
- `rangeStep(ui, {title, placeholder, label, value, min, max, step, bigStep, format, onPick})` offers `±step` and `±bigStep` rows, each showing where it lands. A nudge runs `onPick` and stays open, with the new value in the section header and the rows, so a value can be adjusted repeatedly; the live region announces the new value ("Text size · 15px"). A nudge that would change nothing (at `min` or `max`) is disabled, with "At maximum" or "At minimum" as its reason. Signed values are isolated left-to-right in right-to-left documents ("−4px"), and the arrow in each row's subtitle follows the direction. An open step follows a change of the document's `dir` attribute. Typing a number adds a "Set to N" row, clamped to `min` and `max`, which runs `onPick` and returns its result. `format` formats the value.

## Recents

With `recents: {key: 'palette'}`, picks that close the surface are remembered and shown first, under "Recent", when the field is empty.

- Only picks that close are recorded, so toggling never inserts a row above the one you are on. When a step finishes, the row that opened it is recorded.
- Rows are stored as `{source, id, title, subtitle, icon}` in `localStorage` under `x3:v1:app:<app>:pick:<key>`, or in your own `store: {get(), set(list)}`.
- A picked recent reaches `onAccept` with its original `id` and `meta.recent: true`. `live` also sees the original `id`, so state stays current.

## Presentation

- Dialog and sheet: a native modal `<dialog>` via [`ui.dialog`](./?c=%2Fdialog.md): Escape closes (from a step too), clicking outside dismisses, focus returns on close. Below the compact breakpoint it is a bottom sheet above the keyboard, with a drag-down grip and no title (the field's icon and placeholder say what it is); on a short screen (under 32rem tall, a phone in landscape) the sheet drops the grip so the list keeps room above the keyboard. The dialog presentation fits the visual viewport too: with the on-screen keyboard up (a phone in landscape), it anchors to the top, is capped to the space above the keyboard, and its list scrolls.
- While open, the pick is a [layer](./?c=%2Fplace-layers.md) surface (host has `data-x3-surface`) and a dialog or sheet freezes `ui.flags`, so focusing the field does not turn off flags such as `table.focused`. Commands stay listed; only their shortcuts pause.
- `presentation: 'inline'` renders into `container` without a top layer, for a pick inside another surface (such as the nook's menu in an `<x3-popover>`). Escape clears the field (and leaves a step), then calls `onEscape`. Add `collapsible` to show results only while the field has focus.

**Row actions.** A row with `act: {icon, label, hint}` gets a button beside its option (`onAction(row, {source, section, pick})` runs on click). Rows sit in a presentational line (`role="presentation"`) inside their group, so the listbox owns only groups and options, and an option never contains a control: the button is the option's next sibling, named by `label`, outside the Tab order, with a touch-sized hit area; the option's description is `hint`.

**Field description.** `hint(text, scope)` sets the field's `aria-description` to a translated text (for a key the host offers). It is dropped inside a step and where there is no fine pointer, since the key does not apply there.

## Keyboard

| Key | |
|---|---|
| Up, Down | Move the highlight (wraps) |
| Page Up, Page Down | Move by 8, stopping at the first or last row (no wrap) |
| Enter | Run the highlighted row (or show the next page of "Show N more"); in a step that is typed, answer with the field's text |
| 1 to 9 on an empty field | In a step with `digits`, run that row |
| Escape | Close, from a step too (inline: leave the step and clear, then `onEscape`) |
| Backspace on an empty field | Back one step (in a form step: on a control with no text) |
| Tab | Leaves the field; never captured |

Keys typed in the field do not trigger app shortcuts. Hovering a row highlights it and stops rows moving; a tap or click runs it.

## Text

Library text is in the `x3.pick` [i18n](./?c=%2Fi18n.md) scope (English and Spanish ship). Labels and row text come from you.

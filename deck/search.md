---
title: Search
summary: "An app-wide search: sources plug results in, an engine ranks documents, and <x3ui-search> shows them grouped by source."
tags: [composition, search, pick]
slug: search
---

# Search

`@3sln/ui/search` is an app-wide search. Parts of your app register result sources, and `<x3ui-search>` (or a dialog) shows what they find, one section per source. It is built on the [quick pick](./?c=%2Fpick.md) and follows its rules.

<deck-demo id="x3ui-search" src="/demos/search.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import * as appSearch from '@3sln/ui/search';

const ui = install(document);
const search = appSearch.install(ui, {commands: cmd});   // cmd: the commands driver; also defines <x3ui-search>
search.provide({id: 'catalogue', label: 'Books', search: (text, {signal}) => api.discover(text, {signal})});
```

```html
<x3ui-search commands keys="Mod+K" placeholder="Search"></x3ui-search>
```

`install(ui, {commands, engine})` returns the search driver: `provide`, `configure`, `sources()`, `refresh`, `open`, `pick`, `engine`, `commands`, `css` (empty) and `dispose()`. `commands` is the [commands](./?c=%2Fcommands.md) driver; without it the search shows no commands and `<x3ui-search keys>` registers no shortcut. The examples below call it `search`.

## Sources

Each source gets its own section; scores are never compared across sources. `order` sorts sections, highest first. There are two kinds:

```js
// Retrieving: the source searches itself. May stream: yield rows or {rows, replace, note}.
search.provide({id: 'catalogue', label: 'Books', minQuery: 2, debounce: 60, order: 5,
  search: (text, {signal}) => fetch(`/api?q=${text}`, {signal}).then(r => r.json()),
  open: (row) => go(row.id)});

// Document-supplying: the source lists documents; the engine indexes and ranks them.
search.provide({id: 'chapters', label: 'Chapters',
  documents: () => book.chapters.map(c => ({id: c.id, title: c.title, keywords: c.tags})),
  toRow: (doc, hit) => ({id: doc.id, title: doc.title, subtitle: 'Chapter'}),
  open: (doc) => book.play(doc.id)});
```

- `provide()` returns a disposer. Providing the same `id` again **stacks**: the newest is used, and disposing it restores the one beneath.
- [Settings](./?c=%2Fsettings.md) provide a source of their own: `search.provide(prefs.source())`. Its rows change a setting in place; a linked setting has an "Open <setting> in Settings" button beside its row that opens it in your app's settings. The row (the option) is the setting and holds nothing interactive; the button is its sibling, labelled and visible to assistive technology (so a touch screen reader's swipe reaches it), and the option's description says "Has a settings page". The button is not in the Tab order: keyboard users open the link with Mod+Enter or → at the end of the text (the field's description names Mod+Enter).
- Pick source options also work: `minQuery` (default 1), `debounce`, `timeout`, `slowAfter`, `limit`.
- A document source is indexed on its first query, and again after `search.refresh(id)`. If indexing fails, the next query retries it.

### Sources that answer in place

A source can handle its rows itself instead of `open`:

| Option | Meaning |
|---|---|
| `accept(row, meta)` | picking a row returns `'close'`, `'stay'` (repaint in place) or `{ask: step}` (ask in the same field, a [pick](./?c=%2Fpick.md) step) |
| `live(row)` | fields to merge into a row (give rows `from: <source id>`) each time it repaints |
| `events` | an EventTarget whose `change` repaints the open search |
| `owns(name)` | true for a command this source shows: it is left out of the Commands section and the top hit |
| `paint(pick)` | called after each paint, to add row decorations |

## When a source fails

Sources fail independently, as in [pick](./?c=%2Fpick.md): "Books: unavailable (503)" rather than "No results", "still searching…" after `slowAfter` (1.5 s) and "Books: timed out" after `timeout` (8 s). The line stays visible when other sources have rows: a late failure appears below the rows already shown, which do not move.

## Engines

An engine ranks document sources. Set it for all sources with `search.configure({engine})`, or per source with `engine`. An engine is `{id, label, index(sourceId, docs), query(text, {source, signal, limit})}`; `query` returns hits `{id, score, matches, why}`, or a promise or async iterable of them.

```js
import {lexical, semantic, hybrid} from '@3sln/ui/search/engines';

search.configure({engine: hybrid([lexical(), semantic({embed})])});
```

| Engine | |
|---|---|
| `lexical({fields, threshold})` | The default (also exported from `@3sln/ui/search`). Local and synchronous. Ignores case and accents; matches word starts, substrings, loose subsequences ("fzy" finds "FuzzyThing") and CJK. `fields` are weights, default `{title: 1, keywords: .8, subtitle: .5}` |
| `semantic({embed, threshold, text})` | You supply `embed(text, {signal}) -> number[]`; a document may carry a precomputed `vector`. Ranks by cosine similarity |
| `hybrid([engines], {k})` | Reciprocal-rank fusion. The first engine's hits show as soon as they exist, then the fused list replaces them. An engine that throws, rejects or fails to index is dropped, and the section still finishes with the others' rows plus a note ("Semantic unavailable"). If every engine fails, the source shows "unavailable" |

## Results

Each row shows its icon, its name and its details: for a command, its group (with the group's icon, from `commands.group(name, {icon})`) and description, and its shortcut; for a document, the source's `subtitle`. A setting shows its **live control** in the row (a switch, a choice, a slider: the [fields](./?c=%2Ffields.md) `row` control), so a value changes right in the results; the row's text still toggles it or asks in the same field. The same search appears wherever it is used: the dialog, `<x3ui-search>`, the palette's Find and the [nook](./?c=%2Fnook.md)'s menu, which embeds `search.pick({presentation: 'inline', container, commands: true})`.

On a phone the sheet has no title (the field says what it is), the field is the same one the [select](./?c=%2Fselect.md) and the palette use: a search icon and a placeholder.

## Commands and the top hit

With `commands` (an attribute, or an option to `search.pick`), the commands driver's registry becomes a section, and:

- A top hit shows one available command, decided with the first paint so it never appears late.
- Typing `>` narrows to commands; `>` alone suggests some.
- The lexical engine matches word starts, abbreviations ("cfe" finds Café Society) and one transposition ("tieds" finds Tides).
- A toggle stays open and updates in place, a choice, a range or a command with parameters asks in the same field (one step per parameter, with Back), and any other command runs and closes.

## `<x3ui-search>`

By default the element is **inline**: a visible field that shows nothing else until it has focus or text, then shows results beneath it.

- Blur collapses it, and `aria-expanded` follows. Escape clears the field, then (on an empty field) leaves it: focus goes back to where Mod+K was pressed, even when that control is inside a shadow root, else out of the field.
- On a touch phone, in either orientation, the on-screen keyboard would cover inline results, so touching the field opens the same search as a sheet above the keyboard instead.
- Attributes: `commands`, `sources="a,b"` (limit to these ids), `presentation` (`inline`, `dialog` or `sheet`), `keys` (default `Mod+K`: focuses the inline field or opens the dialog), `placeholder`, `label`.
- Picking a source row fires a bubbling `x3ui-pick` event with `{source, doc, row}`, then calls the source's `open(doc, row)` and follows `row.href` if set. A command row runs its command and fires no event.
- With `dialog` or `sheet`, picks are remembered under "Recent" as `search:<id>` (`search:element` without an id).
- Methods: `open(text)`, `close()`; property `pick`.

For a header with a search icon instead of a field, use `presentation="dialog"`.

`search.open(text, options)` opens a shared dialog that includes commands and remembers recents. `search.pick(options)` returns the same thing as a handle, taking `sources`, `commands`, `onPick`, `defer(name)` (a plain command's name, to run once the host surface has closed; without it commands run at once), `onDone(row, {step})` (an inline pick accepted a row) and every [pick](./?c=%2Fpick.md) option.

## Mod+K

One owner at a time, by priority:

1. A mounted `<x3ui-search>` registers `search.open` (priority 0) and takes Mod+K: it focuses the inline field or opens the dialog. Set `keys` or remap `search.open` ([keys](./?c=%2Fkeys.md)) to change this.
2. The [palette](./?c=%2Fpalette.md), if installed, binds `palette.open` at priority -10. It gets Mod+K when no search is mounted, and when the inline search is hidden with CSS. It always keeps Mod+Shift+P.
3. The [nook](./?c=%2Fnook.md)'s `nook.find` (priority -20) gets Mod+K only when neither is installed.

## Text

Beyond pick's text, search adds "Top hit" and "Commands" (`x3ui` scope; English and Spanish ship). Source labels and row text are yours.

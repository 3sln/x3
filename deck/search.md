---
title: Search
summary: "@3sln/ui/search: a registry apps plug result sources into, engines the app chooses (lexical, semantic, hybrid), and <x3ui-search>: a visible field with sections per source, a top hit from commands, and honest failure states."
tags: [composition, search, pick]
slug: search
---

# Search

`@3sln/ui/search` is the omni-search of an app: a registry that sources plug into and an element (or a dialog) that shows what they find. It sits on [`ui.pick`](./?c=%2Fpick.md), so it inherits everything that card promises: rows that never move once painted, state ticks that repaint in place, a polite live region, IME-safe input, and one final per source. It is a composition (about 3.5 KB beside pick, plus 1.7 KB for the semantic and hybrid engines, which are a separate import).

<deck-demo id="x3ui-search" src="/demos/search.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import '@3sln/ui/search';

const ui = install(document);
ui.search.provide({id: 'catalogue', label: 'Books', search: (text, {signal}) => api.discover(text, {signal})});
```

```html
<x3ui-search commands keys="Mod+K" placeholder="Search"></x3ui-search>
```

## Sources

Two kinds, both **sections**: results are grouped per source and scores are never compared across sources (an ordering between a server's results and a local list would be a guess). `order` sorts the sections, highest first.

```js
// Retrieving: the source does its own searching. May stream: yield rows or {rows, replace, note}.
ui.search.provide({id: 'catalogue', label: 'Books', minQuery: 2, debounce: 60, order: 5,
  search: (text, {signal}) => fetch(`/api?q=${text}`, {signal}).then(r => r.json()),
  open: (row) => go(row.id)});

// Document-supplying: the source lists documents and the engine indexes and ranks them.
ui.search.provide({id: 'chapters', label: 'Chapters',
  documents: () => book.chapters.map(c => ({id: c.id, title: c.title, keywords: c.tags})),
  toRow: (doc, hit) => ({id: doc.id, title: doc.title, subtitle: 'Chapter'}),
  open: (doc) => book.play(doc.id)});
```

`provide()` returns a disposer. The same `id` **stacks**: the newest is live and disposing it pops back to the one beneath, so two panels (or hot reloads) never orphan each other. Everything `ui.pick` accepts on a source (`minQuery` (default 1), `debounce`, `timeout`, `slowAfter`, `limit`) works here. A document source is indexed on its first query (an embedding model may be heavy) and again after `ui.search.refresh(id)`; a failed index is retried by the next query.

## Failure contract

Inherited from pick and tested here: every source ends in **one** final. A source that throws, rejects or breaks its stream reads "Books: unavailable (503)", never "No results", and the live region says so. A source that hangs shows "still searching…" after `slowAfter` (1.5 s) and "Books: timed out" after `timeout` (8 s); a late answer is ignored and its signal aborted. Other sources are never held back.

## Engines

The app decides how document sources are ranked: `ui.search.configure({engine})`, or `engine` on a source. An engine is `{id, label, index(sourceId, docs), query(text, {source, signal, limit})}`, where `query` returns hits (`{id, score, matches, why}`) or a promise or an async iterable of them.

```js
import {lexical, semantic, hybrid} from '@3sln/ui/search/engines';

ui.search.configure({engine: hybrid([lexical(), semantic({embed})])});
```

| Engine | |
|---|---|
| `lexical({fields, threshold})` | The default (also exported from `@3sln/ui/search`). Local and synchronous: case- and accent-insensitive, word-start prefixes, substrings, a forgiving subsequence ("fzy" finds "FuzzyThing"), CJK. `fields` are the weights, `{title: 1, keywords: .8, subtitle: .5}` by default |
| `semantic({embed, threshold, text})` | A shell: **you** supply `embed(text, {signal}) -> number[]`, and a document may carry its own `vector` computed offline. Ranked by cosine similarity. Nothing here knows how a vector is made |
| `hybrid([engines], {k})` | Reciprocal-rank fusion. The first engine's hits paint as soon as they exist; the fused list replaces them. **Each engine is isolated:** one that throws, rejects or fails to index (a model that did not load) is dropped and the section **still finalises** with the others' rows and a note ("Semantic unavailable"). If every engine fails the source reads "unavailable" |

## Commands, the top hit and `>`

With `commands` (an attribute, or an option to `ui.search.pick`) the [commands](./?c=%2Fcommands.md) registry becomes a section, and:

- the **top hit** is one command, from **available** commands only (an unavailable command is hidden), chosen in the same turn as the first paint so it never jumps in later;
- typing `>` narrows to commands (`>` alone suggests some); there are **no scope chips**, so sections are the scopes;
- a toggle stays open and repaints in place, a choice or range asks in the same field, anything else runs and closes. Rows are `live`, so a state tick changes the row's switch or value without a new query.

## The element and the dialog

`<x3ui-search>` is **inline** by default: a visible field that stays **collapsed** (just the field, nothing in page flow) until it has focus or text is typed into it, then shows its results beneath. Blur collapses it again; Escape clears the text, and Escape on an empty field leaves the field (focus moves off it), which collapses it. Tab leaves it (there are no scope chips and no key handling on Tab, so there is no trap). Attributes: `commands`, `sources="a,b"` (limit to ids), `presentation` (`inline`, `dialog` or `sheet`), `keys` (default `Mod+K`: focuses the inline field, opens a dialog), `placeholder`, `label`. Picking a source row fires a bubbling `x3ui-pick` event with `{source, doc, row}`, then calls the source's `open(doc, row)` (and follows `row.href`); a command row runs its command and fires no event. A `dialog` or `sheet` element remembers picks as "Recent" under `search:<id>` (`search:element` without an id), separate from `ui.search.open`'s list. Methods: `open(text)`, `close()`, `pick`.

`ui.search.open(text, options)` opens a shared dialog (with commands, remembering picks as "Recent"); `ui.search.pick(options)` is the same thing as a handle (`sources`, `commands`, `onPick`, plus every `ui.pick` option) for anything else.

## Mod+K: who owns it

One key, one owner, decided by priority, not by load order:

1. A mounted `<x3ui-search>` (or any element with the default `keys`) registers `search.open` (priority 0). It **wins** Mod+K whenever one is on the page: it focuses the inline field, or opens the dialog for `presentation="dialog"`. Give it another `keys` or remap `search.open` ([keys](./?c=%2Fkeys.md)) to change that.
2. The [palette](./?c=%2Fpalette.md), when loaded, binds `palette.open` at priority -10: it answers Mod+K when no search is mounted, and it keeps Mod+Shift+P. It is also the fallback when the inline search is **hidden** (a phone layout that drops it with CSS): the key opens the palette rather than doing nothing.
3. The [nook](./?c=%2Fnook.md)'s `nook.find` yields to both (priority -20). It only takes Mod+K when neither is loaded, and then opens the menu's own field.

A header that wants a search icon rather than a field should use `presentation="dialog"`.

## Text

The only library text beyond pick's is "Top hit" and "Commands" (`x3ui` scope; Spanish ships). Source labels and row text are yours.

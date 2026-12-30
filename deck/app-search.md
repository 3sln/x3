---
title: App search
summary: "An app-wide search field that parts of your app fill with results, one section each."
tags: [composition]
slug: app-search
---

# App search

App search is one search field for the whole app. Parts of the app provide result sources, and `<x3-app-search>` shows what each finds in its own section. It is a [quick pick](./?c=%2Fpick.md) underneath.

<deck-demo id="x3-app-search" src="/demos/app-search.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as appSearch from '@3sln/x3/app-search';

const ui = install(document);
const search = appSearch.install(ui);   // also defines <x3-app-search>
search.provide({id: 'books', label: 'Your library',
  documents: () => books,                 // {id, title, subtitle, keywords}
  open: doc => play(doc.id)});
```

```html
<x3-app-search commands placeholder="Search"></x3-app-search>
```

## Sources

A source either hands over documents for the search engine to rank, as above, or searches itself:

```js
search.provide({id: 'store', label: 'Store', minQuery: 2,
  search: (text, {signal}) => fetch(`/api?q=${text}`, {signal}).then(r => r.json()),
  open: (doc, row) => go(row.id)});
```

- `provide()` returns a disposer. Providing an `id` again replaces the source until the newer one is disposed.
- `order` sorts sections, highest first; scores are never compared across sources.
- [Preferences](./?c=%2Fpreferences.md) are a source from the start, with their live controls in the rows.
- A source that fails says "Store: unavailable", never "No results", and the other sections are unaffected.

## The element

- `commands`: list `ui.commands` too, with a top hit; typing `>` narrows to commands. A command with parameters asks for them in the same field ([commands](./?c=%2Fcommands.md)).
- `presentation`: `inline` (default: a field with results beneath it), `dialog` or `sheet`. Use `dialog` for a header with a search icon instead of a field.
- `keys`: the shortcut that focuses or opens it, default `Mod+K`.
- `sources="a,b"`: only these sources.
- `placeholder` and `label`: the field's text and its accessible name.

You can set or change them at any time. What was typed stays.

Picking a source row fires a bubbling `x3-pick` event with `{source, doc, row}`, then calls the source's `open`.

## Without the element

An app with no search field on the page opens the same search as a dialog: `search.open(text)`, or give it a shortcut of its own:

```js
const search = appSearch.install(ui, {keys: 'Mod+K'});
```

## Engines

The default engine, `lexical()`, ignores case and accents and matches word starts, abbreviations and small typos. For meaning-based search, bring an embedding function:

```js
import {lexical, semantic, hybrid} from '@3sln/x3/app-search/engines';

search.configure({engine: hybrid([lexical(), semantic({embed})])});
```

## Gotchas

- `Mod+K` has one owner: a mounted `<x3-app-search>`, or the search's own `keys`, takes it before the [command palette](./?c=%2Fcommand-palette.md), which takes it before the [nook](./?c=%2Fnook.md). The palette keeps `Mod+Shift+P`.
- On a touch phone the inline field opens its results as a sheet above the keyboard.

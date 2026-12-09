---
title: Quick pick
summary: "A text field with grouped results underneath: type, see matches, press Enter."
tags: [composition]
slug: pick
---

# Quick pick

A quick pick is a text field with grouped results underneath: type, see matches, press Enter. Use it for any "go to", "run" or "find" surface. The [command palette](./?c=%2Fcommand-palette.md), [app search](./?c=%2Fapp-search.md) and the [nook](./?c=%2Fnook.md)'s menu are built on it.

<deck-demo id="x3-pick" src="/demos/pick.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as quickPick from '@3sln/x3/pick';

const ui = install(document);
const picker = quickPick.install(ui);
const pick = picker.create({
  label: 'Go to…',
  sources: [{id: 'pages', label: 'Pages', run: text => pages.filter(p => p.title.includes(text))}],
  onAccept: row => { go(row.id); return 'close'; },
});
pick.open();   // a modal dialog, or a bottom sheet on a narrow screen
```

## Options

- `sources`: the sections to fill (see below), or `text => sources`.
- `onAccept(row, {source, recent})`: runs on Enter or a click. Return `'close'` (the default), `'stay'` to keep it open, or `{ask: step}` to ask a follow-up.
- `label`, `placeholder`, `empty`: strings or `tr => string`. You translate your own text.
- `presentation`: `auto` (a sheet on narrow screens), `dialog`, `sheet`, or `inline` with a `container` to render inside another surface.
- `recents: {key}`: remember picks that close the surface and list them first, under "Recent", when the field is empty.
- `live(row)`: fields merged into a painted row on every paint; call `pick.refresh()` when that state changes, and `pick.requery()` to run the sources again.

## Sources and rows

A source is `{id, label, order, run(text, {signal})}`. `run` returns rows, a promise of rows, or an async iterable that streams them. Sections sort by `order`, highest first.

A row is `{id, title, subtitle, icon, kbd, disabled, why}` and a few more fields (see `createPick` in `packages/x3/src/compositions/pick/shell.js`). Give a `disabled` row a `why`: it shows in place of the subtitle and the row does nothing when picked.

```js
{id: 'drives', label: 'Shared drives', order: 3,
  run: (text, {signal}) => fetch(`/drives?q=${text}`, {signal}).then(r => r.json())}
```

Each source fails on its own. A source that throws or times out shows "Shared drives: unavailable" or "timed out", never "No results", and the other sections keep their rows.

## Asking a follow-up

Return `{ask: step}` from `onAccept` to ask the next question in the same field, with a Back button. `choiceStep` and `rangeStep` cover the common cases:

```js
import {choiceStep} from '@3sln/x3/pick';

onAccept: row => row.id === 'theme' && {ask: choiceStep(ui, {
  title: 'Theme', value: 'dark',
  options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}],
  onPick: v => { setTheme(v); return 'close'; },
})}
```

`rangeStep(ui, {title, value, min, max, step, onPick})` nudges a number up and down and stays open while you adjust it.

## Gotchas

- Rows never move once painted: a slow source's results land below, so the row the user is aiming at stays put.
- `'stay'` records nothing in recents, so a toggle never pushes a row above the one the user is on.
- Keys typed in the field never trigger app shortcuts.

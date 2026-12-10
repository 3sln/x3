---
title: Guided tours
summary: "A guided tour walks people through your UI one step at a time, with a spotlight, a short callout and arrows."
tags: [composition]
slug: tour
---

# Guided tours

A tour is a list of steps. Each step spotlights part of the page, says one short line about it and moves on when the person does what it says. Use it for onboarding, a "what's new" walk-through or any lesson that points at real UI.

<deck-demo id="x3-tour" src="/demos/tour.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import {tour} from '@3sln/x3/tour';

const ui = install(document);
const t = tour(ui, {
  id: 'welcome',
  persist: true,
  steps: [
    {id: 'hello', text: 'A quick look around.'},                                    // only explains: Got it
    {id: 'new', text: 'Press New note to start one.', target: '#new'},              // moves on when pressed
    {id: 'find', text: 'Press Ctrl+K to search.', advance: {command: 'app.find'}},  // moves on when the command runs
  ],
});

if (!t.seen) t.start();
```

The tour renders above popovers, menus and modals. `start()` always runs, whether or not the tour was seen, so you decide when to offer it; `t.seen` is true once it was finished or skipped, and `t.reset()` forgets that.

## Options

- **`id`** names the tour; **`persist: true`** remembers that it was seen (in `localStorage`, under the app id). Pass `{read(), write(seen)}` to keep it in your own store.
- **`steps`**, in order.
- **`onEnd(reason)`** is called once, with `'done'`, `'skipped'` (the ✕ or Escape), `'stopped'` (`stop()`) or `'missing'`.
- **`escape`**: `'skip'` (default) ends the tour, `'back'` goes back a step, `false` ignores Escape.

## Steps

- **`text`**: the step's one line (a string, a function or a node; never parsed as HTML). **`title`** is optional, shown in bold before it.
- **`target`**: what the step is about, as an element, a selector, a function returning one, or a point `{x, y}`. It is spotlit and the callout sits beside it. A selector reads the document; for something in a shadow root, pass a function.
- **`holes`**: several targets to spotlight instead of one. **`inert: true`** makes the spotlight look-only, for something that should not be pressed.
- **`placement`**: where the callout goes, as for [callouts](./?c=%2Fplace-layers.md): a side such as `bottom` or `inline-end`, or a list of sides to try in order. The callout points at the target with an arrow, flips or turns to another side to keep it short, and stays on screen inside the safe area. With no room beside the target it becomes a card or a one-line bar with no arrow.
- **`advance`**: what moves the tour on. A step whose target is something to use (a button, a link, a field) moves on when it is pressed; any other step shows **Got it**. Otherwise:
  - `{command: 'name'}` when that [command](./?c=%2Fcommands.md) runs, from anywhere;
  - `{when: cell}` when a cell turns true;
  - `{event, on}` when that event happens on an element;
  - `(signal) => promise` when the promise resolves.
- **`before`** and **`after`**: run on entering and leaving the step, awaited. Use them to open and close a menu or popover the step points into; the tour keeps it open while the step shows.
- **`annotations`**: drawn over the page and tracking their targets:

```js
annotations: [
  {from: '#new', to: '#preview'},                                              // an arrow
  {text: 'Opens here', target: '#preview', placement: 'bottom', arrow: true},  // a label with an arrow
  {type: 'ring', target: '#filter'},                                           // a ring
  {gesture: {from: '#card', to: '#trash'}},                                    // a moving finger
]
```

## Opening a popover in a step

```js
{id: 'menu', text: 'Tick Pinned only.', target: () => pop.querySelector('form'),
  before: () => pop.show(filterButton), after: () => pop.hide(), advance: {when: pinned}}
```

## Keyboard and screen readers

Each step is a dialog that takes focus, and focus returns when the tour ends. Enter is Got it, Backspace goes back a step and Escape follows `escape`. Keys pressed outside the spotlight are blocked unless the step's `keys` lets them through. Callout text and buttons are translated; `title` and `text` are yours to translate.

## Theming

The tour renders in a shadow root on `[data-x3-tour]`. Style it with `::part()` (`callout`, `text`, `next`, `end`, `arrow`, `label`, `ring`, `backdrop`) and the custom properties `--x3-tour-dim`, `--x3-tour-accent` and `--x3-tour-width`:

```css
[data-x3-tour]::part(callout) { max-inline-size: 30rem; }
```

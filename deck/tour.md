---
title: Guided tours
summary: "@3sln/ui/tour walks people through your UI with a spotlight, a callout and arrows between elements."
tags: [composition]
slug: tour
---

# Guided tours

A tour is a list of steps. Each step spotlights part of the page, says one short line about it in a small callout and moves on when the person does what it says. Use it for onboarding, a "what's new" walk-through or any lesson that points at real UI.

<deck-demo id="x3ui-tour" src="/demos/tour.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import {tour} from '@3sln/ui/tour';

const ui = install(document);
const t = tour(ui, {
  id: 'welcome',
  persist: true,
  steps: [
    {id: 'hello', text: 'A quick look around.'},                     // only explains: Got it
    {id: 'new', text: 'Press New note to start one.', target: '#new'},  // a button: moves on when it is pressed
    {id: 'find', text: 'Press Ctrl+K to search.', advance: {command: 'app.find'}}, // moves on when the command runs
  ],
});

if (!t.seen) t.start();
```

`tour(ui, options)` returns the tour; it does not install anything. The module is never loaded unless you import it, and it renders into the [top overlay](./?c=%2Fplace-layers.md), so it stays above popovers, menus and modals.

## Tour options

| Option | Meaning |
|---|---|
| `id` | Names the tour. Required with `persist` |
| `steps` | The steps, in order |
| `persist` | `true` remembers "seen" in `localStorage` (key `x3ui:v1:app:<app>:tour:<id>`, `app` from `install`). Or `{read(): boolean, write(seen: boolean)}` for your own store |
| `onEnd(reason, tour)` | Called once when it ends |
| `escape` | `'skip'` (default) ends the tour on Escape, `'back'` steps back (and skips on the first step), `false` ignores it |
| `wait` | Milliseconds a step waits for its targets to appear. Default 3000 |
| `missing` | When a step's target never appears: `'skip'` the step (default) or `'end'` the tour |
| `backdrop` | `'auto'` (default), or force `'path'` (one clipped element) or `'panes'` (four rectangles) |

## The tour object

| Member | Meaning |
|---|---|
| `start(at?)` | Shows the tour from the first step, or from `at` (a step id or index). Returns a promise of how it ended |
| `stop()` | Ends it now. Not remembered as seen |
| `next()`, `back()`, `goTo(id)` | Move between steps |
| `seen` | `true` once the tour was finished or skipped (remembered when `persist` is set) |
| `reset()` | Forgets that it was seen |
| `active`, `step` | Whether it is showing, and the id of the current step |

A tour ends with one of `'done'` (the last step), `'skipped'` (the ✕ or Escape), `'stopped'` (`stop()`) or `'missing'` (`missing: 'end'` and a target that never came). Only `'done'` and `'skipped'` set `seen`. `start()` always runs, whether or not it was seen: you decide when to offer it.

## Steps

```js
{id: 'filter', text: 'Press Filter to narrow the list.', target: '#filter', placement: 'bottom-end'}
```

| Field | Meaning |
|---|---|
| `id` | Used by `goTo`, `start(at)` and `tour.step` |
| `text` | The step's one line: a string, a function returning one, or a DOM node. Text is never parsed as HTML |
| `title` | Optional. Shown in bold at the start of the line and used as the callout's name |
| `target` | What the step is about: an element, a selector, a function returning either, a point `{x, y}` or `{rect}` (a rect, or a function returning one). The callout sits beside it and it is spotlit |
| `holes` | Targets to spotlight instead of `target`. `holes: []`, or `hole: false`, spotlights nothing |
| `padding` | Space around a hole, in px. Default 6 |
| `inert` | `true` makes the holes a spotlight only: the target shows through, presses on it do nothing and it leaves the Tab cycle. Use it to point at something that should not be pressed (a destructive control, an app's tile) |
| `placement` | Where the callout goes: `side[-align]` like [popovers](./?c=%2Fplace-layers.md). Default `bottom`. It flips and shifts to stay on screen. With no target it is centred |
| `avoid` | Targets (elements, functions, `{rect}`, or functions returning several) the callout stays clear of, besides the step's own target and holes: a gesture's path, an open list. The callout moves to the nearest free spot when its placement would cover one; with none free it takes the largest room left, its line scrolling |
| `reserve` | What a big target needs left uncovered to be read (its header, say), as `avoid` does. Used only when the room beside the whole target is too small for a card: a step with **Got it** then becomes a one-line bar (the line, cut to fit, then Got it) in the free strip along the top or bottom edge, so it never covers the target; pressing the line shows all of it. Any other step keeps clear of what `reserve` names, its line scrolling in the room left |
| `cap` | `cap(px)`: called with the tallest the target may be when no strip is big enough for the bar, so the step can shrink it (the nook caps its menu's height while its step runs and lifts the cap when the step ends) |
| `far` | A target to keep away from: the callout takes the half of the screen farthest from it (on a phone, the half away from the thumb) |
| `passEscape` | `(event) => boolean`: `true` lets Escape through to the page instead of leaving the tour (the step shows something Escape closes first) |
| `annotations` | Arrows, rings, labels and a gesture drawn over the page (below) |
| `advance` | What moves the tour on, see below |
| `when` | `() => boolean`; a step that answers `false` is skipped, forwards or backwards |
| `before`, `after` | Run on entering and leaving the step, awaited. Use them to open and close menus. They receive `{tour, step, signal}` |
| `keys` | Keys allowed through to the page outside the holes: `true`, a list of `event.key` values, or `(event) => boolean`. Default none |
| `scroll` | `false` keeps the page from scrolling the target into view |

Targets are looked up fresh on every frame. A step waits (backdrop up, no callout) until its `target` and `holes` all exist, up to `wait`. A selector reads the document; for something inside a shadow root pass an element or a function.

### Advancing

A step moves on when the person does what it says. With no `advance`, a step whose `target` is something to use (a button, link, field or an element with a `role`, and not `inert`) moves on when it is pressed; any other step only explains, and shows **Got it** (**Done** on the last step).

| `advance` | Moves on when |
|---|---|
| `{event: 'click'}` (the default for a usable target), `{event, on?}` | that event happens on `on` (default the step's `target`) or inside it. The app's own handlers run first |
| `{command: 'name'}` | that [command](./?c=%2Fcommands.md) runs, from anywhere: a key, the palette, the nook, a button |
| `{when: cell}` | the [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) is true (an [app context flag](./?c=%2Fapp-context-flags.md), say) |
| `(signal) => Promise` | the promise resolves; `signal` aborts when the step ends |
| `'next'` | the person presses Got it or Enter. Use it for a step that only explains |

## The spotlight

The page is dimmed by one full-screen element with a rounded hole over each target. Presses inside a hole reach the real element; everything else is blocked. A step with no hole blocks the whole page. Holes follow their targets as they move, resize or scroll, and the callout stays inside the visible viewport (pinch zoom, the on-screen keyboard).

Where `clip-path: path()` is not available the backdrop is four panes around one rectangular hole.

The backdrop and the callout carry `data-x3-keep-open` ([Place and layers](./?c=%2Fplace-layers.md)), so pressing them never closes the popovers and menus a step spotlights: open one in `before` and it stays open for the whole step. (A native `popover="auto"` that your own app made still closes on a press outside it.)

## Annotations

```js
annotations: [
  {from: '#new', to: '#preview'},                         // an arrow
  {text: 'Opens here', target: '#preview', placement: 'bottom', arrow: true}, // a label with an arrow to its target
  {type: 'ring', target: '#filter'},                      // a highlight ring
  {text: 'Tap here first', target: '#menu', placement: 'bottom'}, // a label
  {gesture: {from: '#card', to: '#trash'}},               // a finger
]
```

Each annotation uses the same kinds of target as a step and tracks it live; one whose target is missing stays hidden.

| Annotation | Fields |
|---|---|
| Arrow | `from`, `to`, `bend?` (sideways pull as a share of the length, default 0.25, negative bends the other way), `gap?` (px off each element, default 6), `draw?` (`false` skips the draw-on animation) |
| Ring | `type: 'ring'`, `target`, `padding?`, `radius?` |
| Label | `text`, `target`, `placement?` (`top`, `bottom`, `start`, `end`, `left`, `right`; default `top`), `padding?`. With `arrow: true` it stands `distance?` px off (default 48) and an arrow runs from its edge to the target (`bend?`, default 0.15; `gap?`, default 4; `draw?`) |
| Gesture | `gesture: {from, to?}`: a finger moving from one target to the other on a loop; with no `to` it taps in place. Static at the end point under reduced motion |

An arrow runs between the edges of its two targets along a curve that leaves both clear. An end inside a spotlight hole stops just outside the hole's outline, with the head pointing along the curve. A label's arrow starts on the label's edge nearest the target; when there is no room for an arrow at least 24 px long, the label shows without one. The callout keeps clear of labels and arrows. In a right-to-left page the curve bends the other way, so it looks mirrored. `from` and `to` can be points, so an arrow can point at a spot with no element.

## What people see

The callout is one short line, with **Got it** under it on a step that only explains; a step to do is just the text. When it sits just beside its target, above, below or to either side, it points at it with a tail. In a very small room the line scrolls; a step with Got it beside a target too big to leave room is a one-line bar along the screen's edge.

An **✕** (named "End tour") on the dimmed overlay ends the tour. It sits in the top corner at the end of the line (top right, top left in a right-to-left page), inside the safe area and the app's bars (`--x3-app-inset-*`). When a step's target or a hole is there, it moves to the other top corner, then to the bottom corners. The callout never covers it.

## Keyboard, focus and screen readers

- Each step is a `dialog`, named by its title (or "Guided tour") and described by its text and the target's name ("Pointing at: Save"). Focus moves to it on every step and returns to where it was when the tour ends. A polite status says the position and the line ("2 of 5. …").
- On the callout, Enter is Got it, and Backspace or Alt+← goes back a step (there is no Back button). Escape follows the `escape` option.
- Tab cycles through the callout's buttons, the ✕ and the focusable parts of the holes (an element with `tabindex="-1"` is not a stop). Keys pressed with focus elsewhere are swallowed unless the step's `keys` allows them. Typing into a spotlit field works.
- Callout text and buttons use the interface language ([i18n](./?c=%2Fi18n.md)); `title` and `text` are yours to translate. In forced colours the dim, rings and arrows use system colours. Reduced motion removes the callout's entrance, the arrow draw-on and the finger's travel.

## Theming

The tour renders in a shadow root on `[data-x3-tour]`, so page CSS does not leak in. Style it from the page with `::part()`:

| Part | Element |
|---|---|
| `backdrop` | The dim (or each of the four panes) |
| `hole` | The outline around a hole |
| `callout`, `title`, `text`, `actions` | The callout and its pieces |
| `next` | Got it |
| `end` | The ✕ that ends the tour |
| `arrow`, `label`, `ring`, `finger`, `trail` | Annotations |

```css
[data-x3-tour]::part(callout) { max-inline-size: 30rem; }
[data-x3-tour]::part(arrow) { stroke-width: 3; }
```

Custom properties on any ancestor: `--x3ui-tour-dim` (backdrop colour), `--x3ui-tour-accent` (holes, rings, arrows, finger) and `--x3ui-tour-width` (callout maximum width). Everything else comes from the theme's tokens.

## See also

[Place and layers](./?c=%2Fplace-layers.md) for the overlay the tour renders into and for placement strings; [Accessibility](./?c=%2Faccessibility.md).

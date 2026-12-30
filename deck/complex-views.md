---
title: Complex views
summary: "Patterns for dense editing views (editors, tables, timelines, workbenches): chrome that yields to content, state hints with detail on demand, semantic zoom and selection-driven actions."
tags: [reference]
slug: complex-views
---

# Complex views

Patterns, not a component, for views where the content is a structure people edit: a manuscript, a table, an audio timeline, a workbench of panes. They are built from the library's own pieces: popover and sheet, menu, toolbar, commands and toast.

<deck-demo id="x3-complex-views" src="/demos/complex-views.js"></deck-demo>

## Give the content the space

- The content gets most of the screen. On a phone, one top bar that can hide on scroll; on desktop, a title, a [toolbar](./?c=%2Ftoolbar.md) and an optional inspector.
- A full-screen app pads its bars with the safe area: `--x3-inset-top` on the top bar, `--x3-inset-bottom` under the bottom bar's content, `--x3-inset-left` and `-right` at the sides.
- No per-row controls on show. On desktop a row's button appears on hover and focus; on touch the row itself, or a long-press, opens its menu.
- Phones get fewer, bigger controls; a desktop workbench can opt into `--x3-density: -1`.

## Chrome that yields to content

Headers and gutters earn their space while people orient themselves. Shrink them over the first part of the scroll, and restore them at the start, on hover, or when keyboard focus moves in. A scroll-driven animation does it in CSS, shrinking over exactly the distance the content moves so the content stays glued to the header:

```css
.timeline { overflow-x: auto; --head: 10rem; --head-min: 6rem; }
.row { display: grid; grid-template-columns: var(--head) var(--lane); inline-size: max-content; }
.row-head {
  position: sticky; inset-inline-start: 0; inline-size: var(--head); background: var(--x3-bg);
  container: head / inline-size;
}
@supports (animation-timeline: scroll()) {
  .row-head {
    animation: head-collapse linear both;
    animation-timeline: scroll(nearest inline);
    animation-range: 0 calc(var(--head) - var(--head-min));
  }
}
@keyframes head-collapse { to { inline-size: var(--head-min); } }
.row-head:has(:focus-visible) { animation: none; box-shadow: var(--x3-elevation-float); }
@container head (width < 4.5rem) { .row-name { display: none; } }
```

Only the sticky cell shrinks, so nothing shifts while scrolling. Without scroll-driven animations, set the same width from a `--scroll-x` property written by one passive scroll listener.

## Hint in place, detail on demand

- Show state on the thing itself: an icon (`error`, `warning`, `edit`) with a soft status tint, and the words in its accessible name ("Smoke, 0:50 to 0:59, error"). Fine items show nothing.
- A container shows the worst state of what it holds, and the mark survives collapse.
- A click selects; Enter, double-click or a tap opens the detail: an anchored [`<x3-popover>`](./?c=%2Fpopover.md) on desktop, a sheet on a phone. It says what is wrong and offers the fix as its primary action ("Retry"). Set `aria-expanded` on the opener, and return focus to it on close.

## Marks in running text

Prose needs quieter marks than rows and clips do:

- **One drawing for one meaning, under the exact words.** A problem is a line under the words it is about, wavy when it is a guess. No icon, tint or number at rest; a soft fill only while its card is open.
- **If a colour means "wrong", nothing else there has it.** Keep the selection, the caret, the current search result and pressed buttons away from `--x3-danger`. `--x3-selection`, `--x3-found` and `--x3-found-current` keep clear of it and of the accent, whatever the theme's accent is.
- **A new problem waits until the caret leaves the paragraph.** Never mark the sentence someone is writing.
- **A note or mark that asks for nothing is invisible at rest.** It shows under the pointer or the caret, and all of them show with one key. The first press on it only sets the caret.
- **Several problems on one spot are one stop,** with "2 of 5" and arrows in the card.
- **A card beside the text never takes the focus by itself.** Letters keep going into the text, Tab goes into the card, Escape closes it: that is [`<x3-popover beside>`](./?c=%2Fpopover.md). A card opened to type in (a reply) puts the caret in its field at once.
- **A row in a list of problems leads to exactly that problem.** Give each its own address, not only its place and kind.

## Semantic zoom

When a timeline zooms, change what each item shows, not only its size. Let each item decide from its own width:

```css
.clip { container-type: inline-size; }
@container (width < 7rem) { .clip-count { display: none; } }
@container (width < 4rem) { .clip-name { display: none; } }
```

Keep every target at least `--x3-hit` wide; where neighbours cannot each get one, merge them into one counted mark. Keep the point under the pointer, pinch or focused item fixed while zooming.

## Selection-driven actions

Selecting something reveals what can be done to it. On a phone, a selection bar of a few actions plus More docks below the content; on desktop, toolbar buttons enable with the selection, and right-click or Shift+F10 opens the full menu. Register each action once as a [command](./?c=%2Fcommands.md) with a `when` on the selection, and every surface reads it. Never take long-press over text: that belongs to the system's selection handles.

## Panes

Collapse a workbench (list, canvas, inspector) by importance: the list becomes a drawer first, then the inspector becomes a sheet. Resizing never loses the selection, the caret or the scroll position.

## Touch and keyboard

- Claim item drags with [`ui.gesture.drag`](./?c=%2Fgesture.md), only on a selected item or after a long-press; a drag on empty canvas scrolls.
- Apply edits at once and offer Undo in a [toast](./?c=%2Ftoast.md); one finished gesture is one undo step. Every drag has another way: a key, a stepper, or an exact value in the detail.
- A table or timeline is one tab stop with `role="grid"`; arrows move within it, Tab leaves it, and only the active cell has `tabindex="0"`. [`<x3-table>`](./?c=%2Ftable.md) does this for records, and its roving grid helper does it for your own grids. Escape clears a selection, and is left to the page when nothing is selected.
- For long content, render only what is near the viewport, but never drop the focused, selected or dragged item, and keep `aria-rowcount` so screen readers know what is off screen.

See also: [Mobile and desktop](./?c=%2Fmobile-desktop.md), [Where actions go](./?c=%2Fwhere-actions-go.md).

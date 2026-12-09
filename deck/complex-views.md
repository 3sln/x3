---
title: Complex views
summary: "Design guidance for dense editing views (editors, tables, timelines, workbenches): chrome that yields to content, state hints with detail on demand, semantic zoom and selection-driven actions."
tags: [design]
slug: complex-views
---

# Complex views

Guidance with recipes, not a component. A complex view is one where the content is a structure the person edits: a manuscript editor, a table, an audio timeline, a workbench of panes. These views fail in the same ways: chrome eats the space, every row carries every control, and the phone gets a squeezed desktop. The patterns below fix that, built from the library's own pieces: popover and sheet, menu, toolbar, commands, key bindings.

<deck-demo id="x3ui-complex-views" src="/demos/complex-views.js"></deck-demo>

## Space budget

Give the content most of the screen, and spend what is left by form factor. Density ([Tokens](./?c=%2Ftokens.md)) sets control size; width sets how much UI is shown at all.

| | Phone (compact, touch) | Desktop (expanded, fine pointer) |
|---|---|---|
| Content | At least 80% of the viewport height while scrolling | At least 60% of the width; prose stays at `--x3-measure` |
| Chrome | One top bar (3 icons at most) that can hide on scroll | Title, [toolbar](./?c=%2Ftoolbar.md) (7 at most), optional inspector |
| Per-row UI | None visible; the row itself is the target | Revealed on hover or focus, in space the row already has |
| Header column / gutter | Shrinks to initials or an icon, `max(2.75rem, --x3-hit)` | Shrinks to a truncated name, about 6rem |
| Detail | Sheet, one tap away | Popover or a docked inspector |
| Controls | Fewer and bigger (density 1, 48px) | More and smaller where opted in (`--x3-density: -1` on the workbench) |

Never put a permanent "more" column on every row. On desktop, reveal the row's button on hover and focus ([Principles](./?c=%2Fprinciples.md), L3); on touch, the row or a long-press opens its menu.

## Chrome that yields to content

Headers, gutters and toolbars earn their space while the person is orienting. Once they start scrolling, the first part of the scroll shrinks that chrome; scrolling back to the start restores it, and hovering it (fine pointers) or moving keyboard focus into it shows it in full for a moment. Touch never expands it.

| Chrome | Collapsed to | Brought back by |
|---|---|---|
| Track or row header column | Truncated name, then initials or an icon; the worst state mark stays | Scroll to the start; hover, or focus by keyboard |
| Column headers of a table | One line, smaller type, no sort or filter buttons | Scroll to the top; focus a header |
| Editor toolbar | Hidden on phone; on desktop the lowest priorities fold first | Scroll to the top; selecting text shows the selection bar |
| Line numbers, ruler labels | Every fifth label, or none | Scroll back |

Drive the collapse from the scroll position in CSS with a scroll-driven animation, shrinking over exactly the distance the content moves so the content's edge stays glued to the header's:

```css
.timeline { overflow-x: auto; --head: 10rem; --head-min: 6rem; }
@container (width < 40rem) { .timeline { --head: 7rem; --head-min: max(2.75rem, var(--x3-hit)); } }

.row { display: grid; grid-template-columns: var(--head) var(--lane); inline-size: max-content; }
.row-head {
  position: sticky; inset-inline-start: 0; z-index: 1;
  inline-size: var(--head); background: var(--x3-bg);
  container: head / inline-size;        /* the head's content adapts to its own width */
}
@supports (animation-timeline: scroll()) {
  .row-head {
    animation: head-collapse linear both;
    animation-timeline: scroll(nearest inline);
    animation-range: 0 calc(var(--head) - var(--head-min));
  }
}
@keyframes head-collapse { to { inline-size: var(--head-min); } }
@media (hover: hover) { .row-head:hover { animation: none; box-shadow: var(--x3-elevation-float); } }
.row-head:has(:focus-visible) { animation: none; box-shadow: var(--x3-elevation-float); }

@container head (width < 8.5rem) { .row-tools { display: none; } }
@container head (width < 4.5rem) { .row-name { display: none; } .row-initials { display: block; } }
```

- The column keeps its full width in the grid; only the sticky cell shrinks, so layout never shifts while scrolling.
- Where scroll-driven animations are missing, set the same width from the scroll offset (`inline-size: max(var(--head-min), calc(var(--head) - var(--scroll-x, 0px)))`) with one passive scroll listener that writes `--scroll-x` once per frame (use `Math.abs(scrollLeft)` so RTL works).
- For vertical scrolling use `scroll(nearest block)` and animate block size or a translate. Scroll timelines follow `dir`, so the same CSS works in RTL, and it still runs under reduced motion because it is tied to the person's own scrolling.

## Hint in place, detail on demand

The main view hints at state; the detail lives one tap or click away. Show what is wrong on the thing itself, not in a separate panel the person has to visit.

| State | Mark (icon key) | Tone |
|---|---|---|
| Error | `error` | `--x3-danger-soft` + `-text` |
| Warning | `warning` | `--x3-warning-soft` + `-text` |
| Modified | `edit` | `--x3-fg-muted`, no tint |
| Working | a spinner or `--x3-progress` ring | `--x3-fg-muted` |
| Fine | nothing | none |

- Every hinted state has an icon shape as well as a tint, and its words in the element's accessible name ("Smoke, 0:50 to 0:59, error"). Never colour alone ([Accessibility](./?c=%2Faccessibility.md)).
- A container shows the worst state of what it holds (a track header, a collapsed group); the mark survives collapse. More than one issue shows a count, hidden when the item is too narrow.
- Opening the detail is explicit: Enter, an Inspect action, double-click, or a tap on touch; a click only selects. The detail is an anchored [`<x3ui-popover>`](./?c=%2Fpopover.md) with a fine pointer on a wide window, a modal sheet on a phone. It says what is wrong in words and offers the fix as its primary action ("Retry", "Relink").
- Set `aria-expanded` on the opener while the detail is open. Opening moves focus into the detail; Escape (or the grip, or Back on a phone) returns it to the opener.
- Controls hidden by collapse stay reachable in the header's detail and by key, and their state stays visible as a mark and in the header's accessible name.
- Offer one place that lists every open issue too (a nook item or a review view). It complements in-place hints.

## Semantic zoom

When a timeline or canvas zooms, change what each item shows, not only its size. Let each item decide from its own width with a container query, so zoom, density and window width all work without script.

| Item width | Shows |
|---|---|
| Wide (7rem and up) | State icon, name, issue count |
| Medium (4 to 7rem) | State icon, truncated name |
| Narrow (1.5 to 4rem) | State icon only, centred |
| Tiny (under 1.5rem) | Small state icon on a bar; neighbours that cannot each get a hit area merge into one mark with a count and the worst state's icon |

```css
.clip { container-type: inline-size; }
@container (width < 7rem) { .clip-count { display: none; } }
@container (width < 4rem) { .clip-name { display: none; } }
@container (width < 1.5rem) { .clip-name { display: none; } .clip-icon { inline-size: 0.75rem; } }
```

- An item below `--x3-hit` keeps a hit area of at least `--x3-hit`: draw it small and make its cell wider, never leave a sub-44px target on touch. Cells never overlap; where two neighbours cannot both get `--x3-hit`, merge them into one counted mark ("4 clips, 0:09 to 0:18, warning") that zooms to the group when activated.
- Draw item boundaries (a 1px `--x3-line-strong` border; `ButtonText` in forced colours) so every extent reaches 3:1 against its lane.
- Keep the zoom anchored: around the pointer (Mod+wheel), the pinch centre, or the focused item, else the playhead. Keep the position under the anchor fixed by adjusting the scroll offset after the size changes.
- Offer a "fit" zoom and Mod+= / Mod+- / Mod+0, on a `--x3-hit` control.

## Selection-driven actions

Selecting something reveals what can be done to it. Map each action to the [disclosure ladder](./?c=%2Fprinciples.md):

| Level | Phone | Desktop |
|---|---|---|
| L1, for the current selection | A selection bar of at most 3 actions plus More, docked below the content (never over it) while something is selected | Toolbar buttons that enable with the selection, with key hints |
| L3, everything for that object | More in the selection bar; long-press on objects that are not text | Right-click, Shift+F10, and the hover button |
| L4, properties | A sheet from the selection bar's Inspect | Docked inspector |

- Text selection on a phone belongs to the system's handles: never take long-press over text. Show the selection bar once a selection exists.
- Long-press on a non-text item starts selection mode: taps then add or remove items, and the bar shows the count and Done. Tapping empty space, Done or Escape leaves the mode and returns focus to the last item. A drag that starts on a selected item moves the selection; a drag anywhere else pans.
- On desktop a click selects (it does not open the detail), Shift extends a range, Mod toggles, Enter or double-click opens the detail, right-click or Shift+F10 opens the item's menu.
- Register each action once as a [command](./?c=%2Fcommands.md) with a `when` on the selection; the selection bar, context menu, toolbar and palette all read it.

## Panes

A workbench has a list, a canvas and an inspector. Collapse it in that order of importance:

| Width | Layout |
|---|---|
| Expanded (64rem and up) | List, canvas, inspector side by side; each pane scrolls on its own |
| Medium (40 to 64rem) | Canvas and inspector; the list becomes a drawer or a nook entry |
| Compact (below 40rem) | Canvas only; the inspector is a sheet; the list is its own screen with a back action |

- Keep one selection across layouts: resizing must not lose the selected item, the caret or the scroll position.
- Two canvases of one thing scroll in sync only when the person asks; selecting in one highlights the match in the other.

## Direct manipulation on touch

- **Handles:** draw trim and fade handles small, but give each a hit area of at least `--x3-hit`. Show handles only on the selected item, so they never overlap their neighbours' targets.
- **Who owns the gesture:** a one-finger drag on empty canvas scrolls; on a selected item it moves it; on a handle it trims; two fingers pinch-zoom. Start item drags only after a selection or a long-press, and claim them with [`ui.gesture.drag`](./?c=%2Fgesture.md) so the page does not scroll mid-drag.
- **Undo, not confirm:** apply edits at once and offer Undo in a [toast](./?c=%2Ftoast.md) that names the edit and undoes exactly that edit (the toast's `anchor` option keeps it off the content and the selection bar). One finished gesture is one undo step. Confirm only what Undo cannot bring back.
- **Every drag has another way:** a "move to playhead" action, Alt+arrows, stepper buttons, or an exact value in the detail.
- **Snap visibly:** show the edge or marker it snapped to, and let the person turn snapping off for the next drag.

## Keyboard on desktop

Make every frequent edit reachable without the pointer, through [commands](./?c=%2Fcommands.md) and [key bindings](./?c=%2Fkey-bindings.md). Scope keys to the view that has focus, so Space and arrows act on the text inside an editor and on the items inside a timeline.

- A timeline or table is one tab stop; arrows move within it (roving focus), Tab leaves it. Up and Down go to the item on the next or previous track nearest in time.
- Home and End go to the first and last cell of a row, Mod+Home and Mod+End to the first and last cell; Page keys jump about a screen. The focused item scrolls clear of the sticky header (`scroll-padding-inline-start` equal to the header's collapsed width).
- Shift+arrows extend the selection; Escape clears it and is consumed only then, and with nothing selected or open it is left to the page.
- Returning from a detail puts focus back on the item that opened it.

## Semantics

Use `role="grid"` for a table or timeline (`treegrid` for nested outlines): a `row` per track or table row, the header as `rowheader` and items or cells as `gridcell`, with `aria-rowcount`, `aria-multiselectable` on the grid and `aria-selected` on the cells. The cells of a timeline track are its items in time order, so they share no columns: leave out `aria-colcount` and `aria-colindex`. Put no buttons inside a header cell. Announce the selection count in a polite live region ("4 selected"). The accessible name of an item holds its position and state ("Smoke, 0:50 to 0:59, error, muted"), and header names stay in the tree when they collapse visually. Only the active cell has `tabindex="0"`; the rest are `-1`.

## Long content

Render only what is near the viewport for long tables, chapters and timelines, with a margin above and below. Never remove the focused, selected or dragged item while it is off screen, and keep the total (`aria-rowcount` on the grid, `aria-rowindex` on each rendered row) so a screen reader knows what is off screen; Home, End and the Page keys render the target before focusing it.

See also: [Mobile vs desktop](./?c=%2Fmobile-desktop.md), [Visual design](./?c=%2Fvisual-design.md).

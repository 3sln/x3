---
title: Complex views
summary: "How editors, tables, timelines and workbenches adapt to phone, desktop and density: chrome that yields to content, state hints with detail on demand, semantic zoom and selection-driven actions."
tags: [core, guidance]
slug: complex-views
---

# Complex views

A complex view is one where the content is a structure the person edits: a manuscript editor, a table, an audio timeline, a workbench of panes. These views fail in the same ways: chrome eats the space, every row carries every control, and the phone gets a squeezed desktop. The patterns below fix that. Each one shows what a **manuscript editor** and an **audio timeline** do at phone and desktop width.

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

- **Manuscript, phone:** the text, full width at body size, and nothing in its margins. Paragraph tools, annotations and audio links are marks inside the text or a thin strip at its edge, never a column of buttons.
- **Manuscript, desktop:** the text at its measure, a narrow margin strip (about 3rem) for audio and state marks, and an inspector beside it only when something is selected and the window is wide enough. Close the inspector before narrowing the text below about 54 characters per line.
- **Timeline, phone:** transport and clock in one bar, tracks below, track headers collapsed to initials once scrolled. Mute, solo, arm and lock live in the track's menu.
- **Timeline, desktop:** a header column with name and the two most used toggles, a ruler, and the inspector docked beside or below.

Never put a permanent "more" column on every row or paragraph. On desktop, reveal the row's button on hover and focus ([Principles](./?c=%2Fprinciples.md), L3); on touch, the row or a long-press opens its menu.

## Chrome that yields to content

Headers, gutters and toolbars earn their space while the person is orienting. Once they start scrolling, the first part of the scroll shrinks that chrome; scrolling back to the start restores it, and hovering it (fine pointers) or moving keyboard focus into it shows it in full for a moment. Touch never expands it, so a closed sheet leaves the header narrow.

| Chrome | Collapsed to | Brought back by |
|---|---|---|
| Track or row header column | Truncated name, then initials or an icon; the worst state mark stays | Scroll to the start; hover, or focus by keyboard |
| Column headers of a table | One line, smaller type, no sort or filter buttons | Scroll to the top; focus a header |
| Editor toolbar | Hidden on phone; on desktop the lowest priorities fold first | Scroll to the top; selecting text shows the selection bar |
| Line numbers, ruler labels | Every fifth label, or none | Scroll back |

Drive the collapse from the scroll position in CSS with a scroll-driven animation. Shrink over exactly the distance the content moves, so the content's edge stays glued to the header's edge:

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
- Where scroll-driven animations are missing, set the same width from the scroll offset: `@supports not (animation-timeline: scroll())` with `inline-size: max(var(--head-min), calc(var(--head) - var(--scroll-x, 0px)))`, and one passive scroll listener that writes `--scroll-x` (use `Math.abs(scrollLeft)` so RTL works) once per frame.
- For vertical scrolling (a table, a vertical timeline, the manuscript's top bar) use `scroll(nearest block)` and animate block size or a translate.
- Scroll timelines follow `dir`, so the same CSS works in RTL.
- Under reduced motion this still runs: it is tied to the person's own scrolling, not played on its own.

## Hint in place, detail on demand

The main view hints at state; the detail lives one tap or click away. Show what is wrong on the thing itself, not in a separate panel the person has to visit.

| State | Mark (icon key) | Tone | In the manuscript | On the timeline |
|---|---|---|---|---|
| Error | `error` | `--x3-danger-soft` + `-text` | Span tinted, count badge at the end | Clip tinted, icon at its start |
| Warning | `warning` | `--x3-warning-soft` + `-text` | Wavy underline in warning text, count badge | Clip tinted, icon |
| Modified | `edit` | `--x3-fg-muted`, no tint | Mark in the margin strip | Icon only |
| Working | a spinner or `--x3-progress` ring | `--x3-fg-muted` | Mark in the margin strip | Progress ring on the clip |
| Fine | nothing | none | nothing | nothing |

- Every hinted state has an icon shape as well as a tint, and its words in the element's accessible name ("Smoke, 0:50 to 0:59, error"). Never colour alone ([Accessibility](./?c=%2Faccessibility.md)).
- A container shows the worst state of what it holds: a track header, a collapsed paragraph group, a scene in the outline. The mark survives collapse (it moves to a corner of the initials).
- More than one issue: a small count, hidden when the item is too narrow.
- The hinted thing is a cell of the grid (see Semantics). Opening its detail is explicit: Enter, Inspect, double-click, or a tap on touch outside selection mode; a pointer click on it, its state icon included, only selects. The detail is an anchored [`<x3ui-popover>`](./?c=%2Fpopover.md) with a fine pointer on a wide window (1024px and up, even when the view itself is laid out compactly), a modal sheet on phone. The detail says what is wrong in words and offers the fix as its primary action ("Retry", "Relink"), with "Show in timeline" or "Show in manuscript" as secondary.
- Set `aria-expanded` on the opener while its detail is open, and mark the opener (accent outline) so the person can see which item the sheet is about. On a phone, scroll the opener above the sheet before it covers the screen (add room below the view when the page cannot scroll that far), make the sheet a modal `<dialog>` (the browser makes the whole page behind it inert) closed by its grip button (see [Closing](./?c=%2Fmobile-desktop.md)), and add "Show in timeline" as a secondary action.
- Opening the detail moves focus into it (its primary action, or the first control of a track's list); Tab stays inside and Escape (or the grip, or Back on a phone) returns to the opener. Enter never presses a control inside the detail: a held or repeated Enter right after opening is ignored.
- A container's detail lists what is wrong inside it, worst first; each row opens that item.
- Controls hidden by collapse stay reachable in the header's detail and by key, and their state (muted, solo, the worst issue) stays visible as a mark next to the initials and in the header's accessible name.
- Offer one place that lists every open issue too (a nook item or a review view). It complements in-place hints; it does not replace them.

## Semantic zoom

When a timeline or canvas zooms, change what each item shows, not only its size. Let each item decide from its own width with a container query, so zoom, density and window width all work without script.

| Item width | Timeline clip | Manuscript margin mark |
|---|---|---|
| Wide (7rem and up) | State icon, name, issue count | Clip name and track |
| Medium (4 to 7rem) | State icon, truncated name | Bar with state icon |
| Narrow (1.5 to 4rem) | State icon only, centred | Bar with a state icon or shape (a solid or wavy edge), never a tint alone |
| Tiny (under 1.5rem) | Small state icon on a bar; neighbours with no room for a hit area each merge into one mark with a count and the worst state's icon | Dot with the state icon; nearby marks merge into a count |

```css
.clip { container-type: inline-size; }
@container (width < 7rem) { .clip-count { display: none; } }
@container (width < 4rem) { .clip-name { display: none; } }
@container (width < 1.5rem) { .clip-name { display: none; } .clip-icon { inline-size: 0.75rem; } }
```

- At the farthest zoom out, show the whole piece in the viewport with only regions and state; at the closest, show waveforms, fade handles and exact times.
- Where items crowd together, merge them into one mark with a count, the worst state's icon and a name ("4 clips, 0:09 to 0:18, warning"). Activating it zooms to the group (or lists it). The mark is a cell of the grid like any clip.
- An item below `--x3-hit` keeps a hit area of at least `--x3-hit`: draw the clip small and make its cell wider, never leave a sub-44px target on touch. A cell grows only into free space and cells never overlap: where two neighbours cannot both get `--x3-hit` (or their bars would touch), merge them into one counted mark. The same rule applies to the pieces of a split. The collapsed header is a target of `--x3-hit` too.
- Draw clip boundaries (a 1px `--x3-line-strong` border; `ButtonText` in forced colours) so every extent reaches 3:1 against the lane. Show an issue count as `-text` on the clip's own tint with a 1px `currentColor` ring.
- Keep the zoom anchored: zoom around the pointer (Mod+wheel, one notch is one step), the pinch centre, or the focused clip, else the playhead (keys); the slider zooms around the selection, else the middle of the view, never around the start. Keep the time under the anchor fixed by adjusting the scroll offset after the size changes.
- Offer a "fit" zoom that shows the whole piece, and Mod+= / Mod+- / Mod+0. Give the zoom control a `--x3-hit` target.

## Selection-driven actions

Selecting something reveals what can be done to it. Map each action to the [disclosure ladder](./?c=%2Fprinciples.md):

| Level | Phone | Desktop |
|---|---|---|
| L1, for the current selection | A selection bar of at most 3 actions plus More, docked below the lanes (never over them) and brought into view when it appears, shown while something is selected | Toolbar buttons that enable with the selection, with key hints |
| L3, everything for that object | More in the selection bar; long-press on objects that are not text | Right-click, Shift+F10, and the hover button |
| L4, properties | A sheet from the selection bar's Inspect | Docked inspector |

- **Manuscript, phone:** long-press selects text with the system's handles; never take that gesture over. When a selection exists, show the selection bar: *Link to beat*, *Dialogue*, *Comment*, More. More lists the rest (draft a fact, change layer, add a cue).
- **Manuscript, desktop:** the same actions in a [context menu](./?c=%2Fmenu.md) on right-click over the selection, in a small toolbar above the selection, and as commands with keys.
- **Timeline, phone:** tap a clip to open its detail sheet. Long-press a clip to start selection mode: taps then add or remove clips, and the bar shows the count, *Play*, *Split at playhead*, *Inspect*, More and Done. Tapping empty lane, Done or Escape leaves the mode and focus returns to the last focused clip. At 320px the count shrinks to its number so Play stays. A drag that starts on a selected clip moves the selection along time (snapping to seconds, the playhead and neighbouring edges, stopping at a neighbouring clip, one undo step with a toast); a drag anywhere else pans. The clip's sheet offers *Move to playhead*.
- **Timeline, desktop:** click selects (it does not open the detail; neither does a click on the state icon), a drag of a selected clip moves it like on touch, Shift extends a range, Mod toggles; Enter or double-click opens the detail; right-click or Shift+F10 opens the clip menu; the toolbar's clip actions enable with the selection.
- Register each action once as a [command](./?c=%2Fcommands.md) with a `when` on the selection; the selection bar, context menu, toolbar and palette all read it.

## Panes

A workbench has a list, a canvas and an inspector. Collapse it in that order of importance:

| Width | Layout |
|---|---|
| Expanded (64rem and up) | List, canvas, inspector side by side; each pane scrolls on its own |
| Medium (40 to 64rem) | Canvas and inspector; the list becomes a drawer or a nook entry |
| Compact (below 40rem) | Canvas only; the inspector is a sheet; the list is its own screen with a back action |

- Keep one selection across layouts: resizing must not lose the selected clip, the caret or the scroll position.
- Two canvases of one thing (the manuscript and its timeline) scroll in sync only when the person asks (*Follow*); selecting in one highlights the match in the other.
- On desktop, a split view shows both canvases when each still gets its minimum width; otherwise offer a switch that keeps the position in both.

## Direct manipulation on touch

- **Handles:** draw trim and fade handles small (4px bar), but give each a hit area of at least `--x3-hit`. Show handles only on the selected item, so they never overlap their neighbours' targets.
- **Who owns the gesture:** a one-finger drag on empty canvas scrolls; on a selected item it moves it; on a handle it trims; two fingers pinch-zoom. Start item drags only after a selection or a long-press, and claim them with [`ui.gesture.drag`](./?c=%2Fgesture.md) so the page does not scroll mid-drag.
- **Undo, not confirm:** apply edits at once and offer Undo in a [toast](./?c=%2Ftoast.md) that names the edit and undoes exactly that edit. Show one toast at a time (the newest replaces the older, which stay undoable with Mod+Z), and drop it once Mod+Z or a later edit has changed what it would undo. Place it where it covers no lane, the selection count or the selection bar (the toast's `anchor` option: a strip below the lanes, above the bar on a phone); on touch its Undo is a `--x3-hit` target. After Delete, focus goes to the nearest remaining item of the same track (else its header) and the view does not move. One finished gesture is one undo step. Confirm only what Undo cannot bring back.
- **Every drag has another way:** *Move to playhead* in the clip's sheet, Alt+arrows, stepper buttons, or an exact value in the detail sheet. A move stops at the neighbouring clip.
- **Snap visibly:** show the edge or marker it snapped to (a dashed guide line, also where a neighbour stopped the move), and let the person turn snapping off for the next drag.

## Keyboard on desktop

Make every frequent edit reachable without the pointer, through [commands](./?c=%2Fcommands.md) and [keys](./?c=%2Fkeys.md):

| Key | Manuscript | Timeline |
|---|---|---|
| Arrows | Move the caret | Previous or next clip; with Alt, nudge the selection |
| Space | Types a space | Play or pause (only when focus is in the timeline, not in text) |
| Enter | New paragraph | Open the selected item's detail |
| Mod+Enter | Open the detail of the span at the caret | Same |
| Shift+F10, Menu | Context menu for the selection | Context menu for the clip |
| Escape | Close the detail and return to the caret | Close the detail and return to the clip |
| S | Types "s" | Split at the playhead |

- A timeline or table is one tab stop; arrows move within it (roving focus), Tab leaves it.
- Up and Down go to the clip on the next or previous track nearest in time.
- Home and End go to the first and last cell of a row, Mod+Home and Mod+End to the first and last cell; Page keys jump about a screen. The focused item scrolls clear of the sticky header (`scroll-padding-inline-start` equal to the header's collapsed width, also for Tab and after Delete): the view keeps its place unless the focused item would be hidden. Shift+arrows extend the selection; X toggles the focused item. Escape clears the selection and is consumed only then: with nothing selected or open it is left to the page.
- Scope keys to the view that has focus, so Space and arrows act on the text inside the editor and on the clips inside the timeline.
- Returning from a detail puts focus back on the item that opened it.
- Command keys work wherever focus is in the view, its toolbars included, except Space, which on a toolbar button presses the button.

## Semantics

Use `role="grid"` for a table or timeline (`treegrid` for nested outlines): a `row` per track or table row, the header as `rowheader` and clips or cells as `gridcell`, with `aria-rowcount`, `aria-multiselectable` on the grid and `aria-selected` on the cells. The cells of a timeline track are its clips in time order, so they share no columns: leave out `aria-colcount` and `aria-colindex` (they belong to tables whose columns line up, with column headers). Put no buttons inside a header cell. Announce the selection count in a polite live region ("4 selected"). The accessible name of an item holds its position and state ("Smoke, 0:50 to 0:59, error, muted"), and header names stay in the tree when they collapse visually. Only the active cell has `tabindex="0"`; the rest are `-1`. A virtualised grid sets `aria-rowcount` on the grid and `aria-rowindex` on each rendered row, and Home, End and the Page keys render the target before focusing it.

A merged mark's name gives its count, range and the worst state with its count ("3 clips, 0:09 to 0:18, 1 warning"); the hint to activate it is its description. The name of a truncated clip shows as a tooltip.

## Long content

Render only what is near the viewport for long tables, chapters and timelines, with a margin above and below. Never remove the focused, selected or dragged item while it is off screen, and keep the total and each rendered item's position (see Semantics) so a screen reader knows what is off screen; an item that is not rendered has no name to reach it by.

See also: [Mobile vs desktop](./?c=%2Fmobile-desktop.md), [Visual design](./?c=%2Fvisual-design.md).

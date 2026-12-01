---
title: Principles
summary: "Five principles and the disclosure ladder that decides where every action lives."
tags: [core, design, principles]
slug: principles
---

# Principles

3sln apps are minimal, functional and uncluttered. Only the most prominent, necessary UI sits at the top level of a canvas; everything else is one deliberate step away.

## Five principles

1. **Content is the interface.** The book cover, the card or the manuscript takes the canvas. Chrome is quiet: low-contrast icons, no borders where spacing will do, one accent per screen.
2. **One primary action per view.** It gets the solid accent and, on phones, the thumb zone. Everything else is secondary (tinted), quiet (text only) or hidden. Colour follows hierarchy, not meaning: "Delete" is red only inside its own confirmation.
3. **Progressive disclosure by a ladder, not by taste.** See below.
4. **The system decides, the app declares.** Apps say *what* (priority, label, shortcut, presentation intent). The system decides *how*: popover or sheet, tooltip or none, how many toolbar items fit. Responsive behaviour is designed once.
5. **Calm by default, dense on purpose.** Start with too much space. Density is an explicit, scoped choice (`.workbench { --x3-density: -1 }`), never the accidental result of cramming.

## The disclosure ladder

| Level | What lives here | Phone | Desktop |
|---|---|---|---|
| **L0 Canvas** | The content and the single primary action | Primary action full width in the thumb zone | Primary action near the content, with its key hint |
| **L1 Chrome** | Actions used in most sessions of this view that act on the whole view | At most 3 icon buttons in the top bar (one is the overflow), plus at most 2 contextual controls near the content | At most 7 visible toolbar actions, prioritised overflow beyond that |
| **L2 Overflow** | View-level actions used occasionally | Bottom sheet, 48px labelled rows | Popover menu with icons, key hints and typeahead |
| **L3 Context** | Actions on one object (row, card, paragraph) | Visible muted overflow button on the row, long-press as accelerator | Hover or focus revealed button, plus right-click and Shift+F10 |
| **L4 Detail zoom** | An object's full properties and settings | Sheet, or a pushed view if it needs a form | Inspector panel or popover |
| **L5 Everything** | Every command, searchable, with its shortcut | Nook full menu | Nook command palette |

**Earning a place.** An action moves up a level only if it is used in most sessions of the view (frequency) *and* hiding it would break a flow while looking at the content (context). Consequence never promotes an action: destructive actions move *down*, behind a confirmation or into L3. Where L1 has a budget, declare `data-priority` and let width decide. Never hand-write a breakpoint per button.

**Two doors.** Every hidden action has two ways in: a visible door (overflow button, row button, tab) and, on desktop, the keyboard or palette. Long-press and right-click are accelerators and are never the only door.

## Do and don't

| Don't | Do |
|---|---|
| Forty-five visible toolbar buttons | `x3ui-toolbar` with priorities: the order of loss is designed once |
| Unicode glyphs (`☰`, `⋯`) as icons | `<x3ui-icon key="more">`, one set, one stroke weight |
| Icon-only buttons with a native `title` (no tooltip on keyboard or touch, shows after about a second) | `aria-label` (and `aria-keyshortcuts`) drives the tooltip |
| A per-component z-index ladder | Overlays in the top layer; stacking order is open order |
| Hand-built modals without focus trap or `aria-modal` | One native `<dialog>` modal: inert background, Escape, focus restore |
| A `<details>` menu that opens off-screen | `x3ui-menu` flips, shifts and caps height inside the visual viewport |
| Showing actions that cannot be taken yet | Do not render them until they can be (ratings appear after the answer is revealed) |
| A disabled "coming soon" control for an unbuilt feature | Nothing, until it ships: design the smallest real version |
| Hand-rolled outside-click, Escape and arrow handling | `popover="auto"` for light dismiss and Escape, `x3ui-menu` for roving focus |
| A keydown switch per app | Register bindings with `ui.keys`, which guards editable targets, IME and repeat |

See [Mobile vs desktop](./?c=%2Fmobile-desktop.md) for how each level adapts, and [Visual design](./?c=%2Fvisual-design.md) for hierarchy, spacing, type and layout within a view.

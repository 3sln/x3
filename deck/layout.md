---
title: Layout
summary: "Hierarchy, spacing and grouping, width and depth with the --x3-* tokens, and the one look each recurring job has."
tags: [design]
slug: layout
---

# Layout

How to arrange a screen with the [tokens](./?c=%2Ftokens.md). Pick every value from a token scale: guess a middle step, compare it with its neighbours, and move only if a neighbour is clearly better. If a design needs a value no token gives, change the design.

Start with the feature (the study card, the player stage, the editor page), not the shell, and build the navigation around what it needs. Get it working with text tiers, two weights and spacing before adding any colour.

## Hierarchy

- **Weight and colour before size.** A list title at `text-md` strong `fg` over meta at `text-sm` `fg-muted` beats an oversized title. Save big type for content: the flashcard prompt, the book title on the player stage.
- **Quiet the neighbours.** To make one thing stand out, make what's around it quieter. Inactive tabs are `fg-muted`; the current one is `fg` with a filled icon.
- **De-emphasise with tokens, never opacity.** `opacity` on text breaks the contrast floors; use `fg-muted` or `fg-subtle`.
- **Actions by rank.** One `.x3-primary` per view, then `.x3-secondary`, `.x3-quiet`, and `.x3-plain` for a way out that shouldn't compete ("Not now").
- **Let values speak.** "12 due", not "Due: 12"; an author's name alone in `fg-muted`, not "Author: …". Where labels must stay (a stats panel), make them quiet and the values strong. Form inputs always have a real `<label>` (`.x3-sr-only` only when the field explains itself).

## Spacing and grouping

- **Start with too much space**, then take some away. Opt into density with `--x3-density`.
- **Smaller gaps inside a group than between groups.** Label to field `space-2`, field to field `space-5`, section to section `space-7`. A heading sits closer to what follows than to what precedes it.
- **Lines last.** Separate with space first, then a surface step, then `--x3-line`. A list row gets a divider only when its rows hold controls aligned in columns. Never border every row *and* the section *and* the card.

## Width

- **Don't fill the screen.** Cap content with `max-inline-size`: prose at `--x3-measure`, forms and settings about 40rem, dialogs 32rem. In the [app shell](./?c=%2Fshell.md), cap the whole page with `--x3-shell-page-max-inline-size` instead, so the header lines up with it.
- **One column, one edge.** Content starts at the same place on every page, so nothing jumps between them. A page that needs more width (a table, a timeline) is the exception.
- **Too wide? Add a column.** On a wide screen a settings page puts each section's title on the left and its fields on the right; don't stretch inputs.
- **Fixed where things have a natural size.** Rails, covers, avatars and icons are fixed; the main pane flexes. Use container queries inside components.
- **Big things shrink faster.** Body text stays `text-md` at every width; titles step down on a phone.

## Things that open

- **Nothing that opens moves the line being read.** A find bar, a warning or a label goes over free space or in the margin, not above the text.
- **A card never covers what it is about.** Put it beside the passage where there is room, else just under it.
- **What floats over a page covers something in the end:** the last row, the last line, the button below. Put a permanent button in a bar.

## Depth

- **Choose a level, not a shadow:** `raised` for cards and buttons, `float` for menus and popovers, `sheet`, `modal`. Never write a per-component `box-shadow` or z-index: overlays use the top layer and stack in open order ([Place and layers](./?c=%2Fplace-layers.md)).
- **Depth follows state.** A dragged item rises while held; pressing never lifts; list rows get a state layer on hover, not a shadow.
- **Try a surface step before a shadow.** Lighter is nearer, in both schemes.

## One look per job

The same job looks the same in every component:

| Job | Look |
|---|---|
| A shortcut in a list, menu or tooltip | Plain `text-xs` `fg-subtle` text, no chip. Keycaps only in the keymap editor |
| A search field inside a surface (palette, select, nook menu) | Flat: an icon and the text, a line under it only when results follow |
| A search field on a page | The boxed field |
| The top of a draggable sheet | The handle, then the title as a `text-sm` strong `fg-muted` line |
| A list row | One line, with at most one muted figure or word at its end. A second line only for what tells two rows apart |
| The selected row | A fill only, no bar beside it |
| An unavailable item | Dimmed, on one line; its reason in the tooltip and accessible description |
| A setting | One home: the surface it changes has no button for it too |

Without a keyboard, hide what needs one (recording a shortcut); dim only what the current state forbids.

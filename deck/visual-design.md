---
title: Visual design
summary: "Rules of thumb for hierarchy, labels, spacing, width, type, colour, depth, images and empty states, using the --x3-* tokens."
tags: [design]
slug: visual-design
---

# Visual design

How to lay out a screen with the [tokens](./?c=%2Ftokens.md). Pick every value from a token scale. If a design needs a value no token gives, change the design.

## How to work

1. **Design a feature, not a shell.** Start with the study card, player stage or editor page. Build the nav and container around what features need.
2. **Hierarchy before colour.** Get the screen working with `fg` tiers, two weights and spacing. Add the accent last, only for the primary action and the current state. Check with `:root { filter: grayscale(1) }`: the screen should still make sense.
3. **Ship the smallest real version.** Don't draw UI for things that don't exist yet.
4. **Pick, don't tweak.** Guess a middle step, compare it with its neighbours, and move only if a neighbour is clearly better. Never use an in-between value.

**Personality** comes from four knobs only: the accent seed, `--x3-roundness`, `--x3-font-display` / `--x3-font-reading`, and the copy (plain, short, verbs on buttons: "Add card", not "Card creation"). Don't mix square and pill shapes for the same role on one screen. Skip decoration (overlapping layers, pattern or gradient backgrounds, accent bars, custom bullets): let the content carry the screen.

## Hierarchy

- **Size last.** Use weight and colour first. A list title at `text-md` + `weight-strong` + `fg` over meta at `text-sm` + `fg-muted` beats an oversized `text-xl` title.
- **Quiet the neighbours.** To make something stand out, make what's around it quieter. Inactive tabs and rail items are `fg-muted`; the current one is `fg` with a filled icon. A sidebar sits on `--x3-bg`, not a competing surface step.
- **De-emphasise with colour tokens, never opacity or thin weights.** `opacity: .6` on text bypasses the contrast floors. Use `fg-muted` or `fg-subtle`.
- **Balance icons and labels.** An icon next to its label is `fg-muted`, the label `fg`. Toolbar icons are `fg-muted` and turn `fg` on hover.
- **Tag by structure, size by hierarchy.** A settings view's `<h1>` is `text-lg` or `text-xl`, not 32px. Section titles are `text-md` strong, or a `text-xs` uppercase eyebrow in `fg-muted` with `tracking-caps`. Save big type for content: the flashcard prompt, the book title on the player stage.
- **Actions by hierarchy.** One `.x3-primary` per view, then `.x3-secondary`, then `.x3-quiet`, then `.x3-plain` (plain text) for a way out that should not compete (Not now).

### Label only when context can't

For data on display (not form inputs), let the value speak:

| Avoid | Do |
|---|---|
| `Author: Ursula K. Le Guin` under a title | The name alone in `fg-muted` |
| `Due: 12` | "12 due" |
| `Remaining: 4h 12m` | "4h 12m left" |
| `Email: ray@…` | The address alone |

Where labels must stay (stats panel, inspector), make labels quiet (`text-xs`, `fg-muted`) and values strong. In a settings list, where people scan for the label, do the reverse. **Form inputs always have a real `<label>`**; hide it with `.x3-sr-only` only when the field is self-explanatory (a search box with a search icon and placeholder).

## One look per job

The same job looks the same in every component:

| Job | Look |
|---|---|
| A shortcut in a list, menu or tooltip | Plain `text-xs` `fg-subtle` text with tabular numbers, no chip. Keycaps (a bordered key) only in the keymap editor, where a key is something you press to edit |
| A search field inside a surface (palette, select, nook menu, keymap dialog) | Flat: an icon and the text, no box; a 1px `--x3-line` under it only when results follow |
| A search field on a page (the keymap view, the preferences screen) | The boxed field |
| The top of a draggable sheet | The handle, then the title as a `text-sm` strong `fg-muted` line |
| The selected row | A `surface-3` fill only, no bar beside it |
| An unavailable item | Dimmed, on one line; its reason in `aria-description` and the tooltip, shown on a press on touch |
| A setting | One home: where it lives in options, the surface it changes has no button for it too |

Without a keyboard, hide what needs one (recording a shortcut, Change shortcut); dim only what the current state forbids. Status text earns its place only when it changes what the person does next: no "Nothing selected", no "Automatic: the app's choice".

## Spacing and grouping

- **Start with too much space** (`--x3-pad-panel`, `space-6` and up between blocks), then remove some. Opt into density with `--x3-density`.
- **Smaller gaps inside groups than between them.** Label to field `space-2`, field to field `space-5`, section to section `space-7`.
- **Headings attach to what follows.** `space-7` above a section heading, `space-3` below.
- **Separate items more than lines.** In lists of wrapping text, the gap between items is bigger than the line gap inside one. In a row of controls, the gap between controls is bigger than the gap between an icon and its own count.
- **Lines last.** A list row gets a divider only when its rows hold controls aligned in columns; otherwise spacing separates them.
- **Separate with space first**, then a surface step, then `--x3-line`, then a shadow. If two regions already differ by surface, drop the line. Never border every row *and* the section *and* the card.

## Width and layout

- **Don't fill the screen.** Cap content with `max-inline-size` and centre it. Prose: `--x3-measure`. Forms and settings: about 40rem. Dialogs: 32rem. A login card can sit alone on `--x3-bg`.
- **Too wide? Add a column.** On the expanded tier, a settings page puts each section's title and description (`fg-muted`) on the left and its fields on the right. Don't stretch inputs to 1000px.
- **Fixed where things have a natural size.** Rails (14rem), covers, avatars and icons are fixed; the main pane flexes. Never size a sidebar in percent. Use container queries inside components ([Mobile vs desktop](./?c=%2Fmobile-desktop.md)).
- **Big things shrink faster.** Body text stays `text-md` at every width; titles step down on compact (screen title `text-2xl` to `text-xl`, flashcard prompt `text-5xl` to `text-3xl`). Set sizes per tier, not as `em` multiples. Shrink padding separately from type.

## Type

- **Only the scale, only `rem`.** Font sizes come from `--x3-text-*`. Never use `em` for font size (nesting produces off-scale sizes). Use `em` for measure, icon size and tracking.
- **Tighter leading for bigger text.** `leading-tight` for `text-2xl` and up, `-snug` for `lg`/`xl` titles, `-normal` for UI text, `-relaxed` for long reading text.
- **Paragraphs stay at the measure**, even in wide areas.
- **Mixed sizes on one row align to the baseline.** A `text-xl` title with a `text-sm` "See all" link uses `align-items: baseline`.
- **Alignment.** Start-align anything longer than two lines; centre only short stand-alone text (empty state, flashcard prompt). End-align number columns. Use `font-variant-numeric: tabular-nums` for anything that ticks or lines up (elapsed time, counts, stats).
- **Not every link needs the accent.** In link-dense lists (library grid, search results) the title is `fg` + strong and underlines on hover. Use `.x3-link` for links in text and lone links.

## Colour

- **Never pick shades.** The generator derives every ramp; use the semantic token for the role. No hand-tuned colours, no `color-mix` lightening or darkening in app CSS.
- **Text on colour uses that colour's ink.** On `accent`: `--x3-accent-ink`. On `accent-soft`: `accent-soft-ink`. On a status tint: `{status}-text`. Never `fg-muted` or translucent white on a coloured surface. Status badges are a soft tint with dark text, not a saturated fill with white.
- **One accent per screen**, shared by selection, progress, focus and the primary action. The rest of the chrome stays grey. Any second highlight is a status colour with a meaning.
- **Colour is never the only signal** ([Accessibility](./?c=%2Faccessibility.md)).

## Depth

- **Choose the elevation level, not a shadow**: `raised` for cards and buttons, `float` for menus and popovers, `sheet` for sheets, `modal` for dialogs. Dark mode adds `--x3-edge-light` on the top edge. Never write a per-component `box-shadow`.
- **Depth follows state.** A dragged item rises one level while held. Pressing never lifts. List rows don't lift on hover; they get `--x3-state-hover`.
- **Lighter is nearer.** `surface-float` is lighter than the ground in both schemes. Try a surface step before a shadow.

## Images and media

- **Fixed frames for content images.** Covers, avatars and thumbnails use a fixed `aspect-ratio` and `object-fit: cover`.
- **An edge, not a border.** Give images that might blend into the ground a faint inner edge: `outline: 1px solid color-mix(in oklch, var(--x3-fg) 10%, transparent); outline-offset: -1px`.
- **Keep text off artwork.** Put the title beside or below the cover. When text must sit on an image, put a scrim gradient behind it and set `color-scheme: dark` on that region so the tokens flip.
- **Icons at their drawn size**: 16, 20 or 24px. A large feature icon is a 24px icon in a tinted circle, not one scaled up ([Icons](./?c=%2Ficons.md)).

## Empty states

- One icon in a tinted circle, one sentence, one `.x3-primary` action: an empty deck says "No cards yet" with **Add card**.
- Hide controls with nothing to act on (filters, sort, tabs, bulk actions, search). Show them with the first item.
- "No results" is different from "empty": repeat the query and offer to clear filters, not to create.

Further reading: Adam Wathan and Steve Schoger, *Refactoring UI*.

---
title: Visual design
summary: "Hierarchy, labels, spacing, width, type, colour, depth, images and empty states: rules of thumb tied to the --x3-* tokens."
tags: [core, design, hierarchy, layout, typography]
slug: visual-design
---

# Visual design

How to lay out a screen with the [tokens](./?c=%2Ftokens.md). [Principles](./?c=%2Fprinciples.md) decides *what* is on the screen; this card decides how it looks. Every rule here picks from an existing scale: if a design needs a value no token gives, the design is usually wrong, not the scale.

## Order of work

1. **Design a feature, not a shell.** Start with the study card, the player stage or the editor page. The nav, rail and container come from what the features need.
2. **Hierarchy before colour.** Get the screen working with `fg` tiers, two weights and spacing alone. Add the accent last, and only for the primary action and the current state. Quick check: `:root { filter: grayscale(1) }`. If the screen stops making sense, it was leaning on colour.
3. **Ship the smallest real version.** Don't draw UI for things that aren't built: no greyed-out "coming soon" button, no attachments area before attachments exist.
4. **Pick, don't tweak.** Choosing a size or a space? Guess a middle step, compare it with the step on each side, and move to a neighbour only if it is clearly better. Never use an in-between value.

**Personality** comes from four knobs and nothing else: the accent seed, `--x3-roundness`, `--x3-font-display` / `--x3-font-reading`, and the tone of the copy (plain, short, verbs on buttons: "Add card", not "Card creation"). Don't mix square and pill shapes for the same role on one screen.

## Hierarchy

- **Size is the last lever.** Use weight and colour first. A list title at `text-md` + `weight-strong` + `fg` over meta at `text-sm` + `fg-muted` reads better than an oversized `text-xl` title.
- **Emphasise by de-emphasising.** If the important thing doesn't stand out, quiet everything around it instead of making it louder. Inactive tabs and rail items are `fg-muted`, and the current one is `fg` with a filled icon. A sidebar sits on `--x3-bg`, not on a surface step that competes with the content.
- **De-emphasise with colour, never with opacity or thin weights.** `opacity: .6` on text gets around the contrast solver. Use `fg-muted` or `fg-subtle` ([text tiers](./?c=%2Ftokens.md)).
- **Balance heavy glyphs.** An icon next to its label is `fg-muted` and the label `fg`, or the icon outweighs the word. Toolbar icons are `fg-muted` and turn `fg` on hover.
- **The tag follows structure, the size follows hierarchy.** A settings view's `<h1>` is `text-lg` or `text-xl`, not a browser-default 32px. App section titles are `text-md` strong, or an `text-xs` uppercase eyebrow in `fg-muted` with `tracking-caps`. Big type is for content: the flashcard prompt, the book title on the player stage.
- **Actions follow hierarchy, not meaning.** One `.x3-primary` per view, then `.x3-secondary`, then `.x3-quiet`. Red only inside its own confirmation (see [Principles](./?c=%2Fprinciples.md)).

### Let values speak; label only when context can't

A `Label: value` list gives every field the same weight. For data on display (not form inputs):

| Don't | Do |
|---|---|
| `Author: Ursula K. Le Guin` under a title | The name alone in `fg-muted`: position says what it is |
| `Due: 12` | "12 due" |
| `Remaining: 4h 12m` | "4h 12m left" |
| `Email: ray@…` | The address alone: the format says what it is |

If labels must stay (a stats panel, an inspector), make them quiet (`text-xs`, `fg-muted`) and the values strong. Where people scan for the label (a settings list), it is the other way round. **Form inputs always keep a real `<label>`**. Hide it with `.x3-sr-only` only when the field explains itself (a search box with a search icon and placeholder).

## Spacing and grouping

- **Start with too much space** (`--x3-pad-panel`, `space-6` and up between blocks), then take some away. Density is opted into with `--x3-density`, not reached by cramming.
- **Space shows grouping.** The gap inside a group is smaller than the gap between groups: label to field `space-2`, field to field `space-5`, section to section `space-7`.
- **Headings belong to what follows.** Put more space above a section heading than below it (`space-7` above, `space-3` below), never the same amount on both sides.
- **Separate items, not lines.** In lists of wrapping text (study notes, chapter descriptions), make the gap between items bigger than the line gap inside one item. In a row of controls (player transport, a reactions row), make the gap between controls bigger than the gap between an icon and its own count.
- **Separate with space first**, then a surface step, then `--x3-line`, then a shadow. If two regions already differ by surface, drop the line. Never a border on every row *and* the section *and* the card.

## Width and layout

- **Don't fill the screen.** Give content the width it needs, cap it with `max-inline-size` and centre it. Prose is capped at `--x3-measure`. Forms and settings are capped at about 40rem, dialogs at 32rem. A login or onboarding card can sit alone on `--x3-bg` on a wide screen.
- **Wide and too narrow? Add a column, don't stretch.** On the expanded tier, a settings page puts each section's title and description (`fg-muted`) in a left column and the fields in a right column. It doesn't stretch inputs to 1000px.
- **Fixed where things have a natural size, fluid elsewhere.** Rails (14rem), covers, avatars and icons have fixed sizes. The main pane flexes. Never size a sidebar as a percentage. Use container queries inside components ([Mobile vs desktop](./?c=%2Fmobile-desktop.md)).
- **Big things shrink faster.** Body text stays at `text-md` on every width, but titles step down on compact width: screen title `text-2xl` to `text-xl`, flashcard prompt `text-5xl` to `text-3xl`. Set sizes per tier, never as `em` multiples of the body size. Padding shrinks separately from type too.

## Type

- **Only the scale, only in `rem`.** Font sizes come from `--x3-text-*`. Never use `em` for font sizes, because nested `em` creates sizes that aren't on the scale. `em` is for measure, icon size and tracking.
- **Leading goes down as size goes up.** `leading-tight` for `text-2xl` and up, `-snug` for `lg`/`xl` titles, `-normal` for UI text, `-relaxed` for long reading text at `--x3-measure`.
- **Keep paragraphs at the measure even inside wide areas.** A book description beside a cover still stops at `--x3-measure`.
- **Baseline, not centre, when sizes mix on one row.** A `text-xl` section title with a `text-sm` "See all" link uses `align-items: baseline`.
- **Align to read.** Left-align (start-align) anything longer than two lines, and centre only short stand-alone text (an empty state, a flashcard prompt). Right-align (end-align) number columns, and use `font-variant-numeric: tabular-nums` for anything that ticks or lines up: player elapsed and remaining time, counts, statistics.
- **Not every link needs the accent.** In link-dense lists (library grid, search results) the title is `fg` + strong and underlines on hover. `.x3-link` colour is for links inside text and lone links.

## Colour

- **Apps never pick shades.** The generator derives ramps in OKLCH, where lightness steps look even across hues and greys are tinted with the theme's hue. So there is no hand-tuning of saturation or hue at the extremes, and no `color-mix` lighten or darken in app CSS. Use the semantic token for the role.
- **Text on colour uses that colour's ink.** On an accent fill use `--x3-accent-ink`. On `accent-soft`, `accent-soft-ink`. On a status tint, `{status}-text`. Never put `fg-muted` grey or translucent white on a coloured surface. Status badges are a soft tint with dark text, not a saturated fill with white.
- **One accent per screen.** Selection, progress and the primary action share it. A second highlight colour is a status colour with a meaning, never decoration.
- **Colour is never the only signal** ([Accessibility](./?c=%2Faccessibility.md)). An error has an `error` icon and words. An overdue count says "overdue". A selected row is also `aria-selected` with a check or a weight change. Chart series differ in lightness (steps of one ramp), not hue alone.

## Depth

- **Elevation means distance**, so choose the level before the shadow. Use `raised` for cards and buttons, `float` for menus and popovers, `sheet` for sheets, and `modal` for dialogs. Each is already a two-part (direct plus ambient) shadow lit from above, and dark mode adds `--x3-edge-light` on the top edge. Never write a per-component `box-shadow`.
- **Depth follows state.** A dragged item (a reordered chapter, a moved card) rises one level while held. Pressing never lifts. A list does not lift on hover: it gets `--x3-state-hover`.
- **Flat surfaces get depth from tone.** Lighter is nearer: `surface-float` is lighter than the ground in both schemes. Use a surface step before a shadow.

## Images and media

- **Content images get a fixed frame.** Covers, avatars and thumbnails live in a box with a fixed `aspect-ratio` and `object-fit: cover`, so a 3:2 upload can't break a grid of square covers.
- **Give images an edge, not a border.** Covers and avatars that might match the ground get a faint inner edge: `outline: 1px solid color-mix(in oklch, var(--x3-fg) 10%, transparent); outline-offset: -1px`. A solid `--x3-line-strong` frame clashes with the artwork.
- **Fix the image, not the text.** Keep text off artwork where possible: the player stage puts the title below the cover, not on it. When text must sit over an image (a discover hero), put a scrim gradient behind it and set `color-scheme: dark` on that region so the tokens flip with it.
- **Icons at their drawn size.** Use 16, 20 or 24px. A big feature icon (an empty state) is a 24px icon in a tinted circle, never one scaled 3x ([Icons](./?c=%2Ficons.md)).

## Empty states

An empty view is the first screen a new user sees, so design it on purpose.

- One icon in a tinted circle, one sentence, one `.x3-primary` action in the canvas (L0): a new Donki deck says "No cards yet" with **Add card**, and an empty Tomo library offers **Add a source**.
- Hide what has nothing to act on: filters, sort, tabs, bulk actions and the search field. They appear with the first item.
- "No results" is not "empty": repeat the query, and offer to clear filters rather than to create.

## Do and don't

| Don't | Do |
|---|---|
| A 30px regular title to make it stand out | `text-xl` strong, and quiet its neighbours to `fg-muted` |
| `opacity: .6` on secondary text | `--x3-fg-muted` |
| `fg-muted` grey text on the accent fill | `--x3-accent-ink` |
| A full-width settings form on a 1600px screen | A capped column, or two columns from the expanded tier |
| A 25% sidebar | A fixed 14rem rail and a fluid main pane |
| Font sizes in `em` | `--x3-text-*` (rem) |
| Equal space above and below a heading | More above (`space-7`), less below (`space-3`) |
| Title and "See all" centred on one row | `align-items: baseline` |
| A border around every row, the section and the card | Spacing between groups, one surface step |
| Text straight over cover art | Text beside or below it, or on a scrim with `color-scheme: dark` |
| "No items" with the whole toolbar still showing | Icon, sentence, one primary action, dead controls hidden |
| A "coming soon" disabled button | Nothing, until the feature ships |

## Further reading

Adam Wathan and Steve Schoger, *Refactoring UI*: many of these rules of thumb come from there, adapted to our tokens. We deliberately leave out its decoration techniques (overlapping layers, patterned or gradient backgrounds, accent bars, custom bullets), which go against "content is the interface".

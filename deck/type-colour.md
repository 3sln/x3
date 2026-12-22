---
title: Type and colour
summary: "Type from the scale in rem, one accent per screen, and the right ink on every coloured surface."
tags: [design]
slug: type-colour
---

# Type and colour

Type and colour come from the [tokens](./?c=%2Ftokens.md); a theme changes them through its seeds ([Theming](./?c=%2Ftheming.md)). An app's personality comes from four knobs only: the accent seed, `--x3-roundness`, the display and reading fonts, and its copy (plain and short, verbs on buttons: "Add card").

## Type

- **Only the scale, only `rem`.** Font sizes are `--x3-text-*`. Use `em` for measure, icon size and tracking, never for font size.
- **Tighter leading for bigger text:** `leading-tight` for display sizes, `-snug` for titles, `-normal` for UI text, `-relaxed` for long reading.
- **Paragraphs stay at the measure**, even in wide areas.
- **Align mixed sizes on a row to the baseline** (a title with a "See all" link).
- **Start-align** anything longer than two lines; centre only short stand-alone text. End-align number columns and use `tabular-nums` for anything that ticks or lines up.
- **Not every link needs the accent.** In link-dense lists the title is `fg` strong and underlines on hover; `.x3-link` is for links in text.

## Colour

- **Never pick shades.** Use the semantic token for the role; no hand-tuned colours and no `color-mix` lightening in app CSS.
- **One accent per screen**, shared by the primary action, selection, progress and focus. The rest of the chrome is grey; any second colour is a status with a meaning.
- **Text on colour uses that colour's ink:** `--x3-accent-ink` on `accent`, `accent-soft-ink` on `accent-soft`, `{status}-text` on a status tint. Never `fg-muted` or translucent white on a coloured surface. Status badges and callouts are a soft tint with that status's text colour ([Status](./?c=%2Fstatus.md)).
- **Colour follows rank, not meaning.** "Delete" is red only inside its own confirmation, or as a destructive item in a menu. A status is red only when something is blocked until someone acts (the attention tone: Suspended, Payment failed); a warning about a destructive action is never red.
- **Colour is never the only signal** ([Accessibility](./?c=%2Faccessibility.md)).

| Avoid | Do |
|---|---|
| `color: #777` for secondary text | `--x3-fg-muted` |
| A gradient or accent bar to add interest | The content, on a plain ground |
| Square and pill buttons in the same role on one screen | One shape per role |

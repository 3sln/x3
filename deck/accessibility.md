---
title: Accessibility and contrast
summary: "Contrast floors the theme solver guarantees, the tertiary text tier, more-contrast support, focus, keyboard, top layer."
tags: [core, accessibility, contrast]
slug: accessibility
---

# Accessibility and contrast

Contrast is **solved, not hoped for**. The theme generator ([Theming](./?c=%2Ftheming.md)) solves each colour token against every surface it sits on (bg, surface-1 to 3 and float; the selected-row surface-3 is normally the binding one), on the colour as re-parsed from its emitted string. A property test over 400 random seed pairs, and a 2000-pair worst-case search, found no floor violations. Where seeds make a floor impossible, the report says so in words instead of failing silently.

## Floors (WCAG 2)

| Token | Normal | More contrast | Use |
|---|---|---|---|
| `fg` | 7 (target 13) | 12 | body text |
| `fg-muted` | 4.5 | 7 | secondary text: meta, times, captions. All real text is at least 4.5 |
| `fg-subtle` | 3 (about 3.6 on the ground) | 4.5 | tertiary, redundant or ordinal text only |
| `line-strong` | 3 | 4.5 | field boundaries |
| `line` | 1.3 on bg | 1.6 | decorative separators only |
| `accent-ink` | 4.5 on `accent` | 7 | primary button label |
| `accent-text` | 4.5 | 7 | links, accent text |
| `accent-graphic` | 3 | 4.5 | bars, rings, toggles, `accent-color` |
| `focus` | 3 | 4.5 | focus ring |
| `accent-soft-ink` | 4.5 on `accent-soft` | 7 | selected chips and rows |
| `{status}-text` | 4.5 on surfaces and its own soft tint | 7 | errors, warnings, success, info |
| `fg-inverse` | 7 (target 12) on `surface-inverse` | 12 | tooltips, toasts |

The accent *fill* against the ground is only reported (with a warning below 1.4:1), since a primary button is identified by its label.

## The tertiary tier

All four reference apps independently grew a third text colour at 3.5 to 3.75:1. A/B comparison showed it helps when the text is redundant or ordinal: counts, durations beside titles, chapter numbers, "Saved", breadcrumb parents, placeholders. Dropping those one step lets the primary column read as the list. So `fg-subtle` is kept as a deliberate tier, with rules:

- Only for redundant or ordinal information, at 12px or larger.
- Never for instructions, errors, links, input values or anything needed to act. Field help text and back links stay at `fg-muted`.
- Below 3:1 starts to read as disabled, so the floor is 3:1 on every surface.
- It is automatically raised to 4.5 under `prefers-contrast: more` and by `--x3-contrast`.

## Colour is never the only signal

Every state that colour shows is also shown another way: errors and warnings carry their icon and words, selected rows carry `aria-selected` plus a check or weight change, overdue or failing counts say so in text, and chart series differ in lightness, not only hue. Check a screen with `filter: grayscale(1)`.

## More contrast

`prefers-contrast: more` is supported with a second solved set at higher floors (the table above). Tokens interpolate between the two sets through `--x3-contrast` (0 or 1 are the exact solves); see [Tokens](./?c=%2Ftokens.md).

## Forced colours

Handled in base and in every component: role buttons get `ButtonText` borders; pressed, current, checked and selected states use `Highlight`/`HighlightText`; float surfaces get a `CanvasText` border.

## Focus

- A visible focus ring (`--x3-focus`, 3:1 on every surface; width and offset 2px) on every interactive element.
- Dialogs use native `<dialog>.showModal()`: inert background, Escape, focus restore. Danger confirmations focus Cancel.
- Popovers and menus restore focus only if it was lost. Touch sheets focus the sheet, not the first item, to avoid a ring flash.
- Never remove an outline without replacing it.

## Keyboard

- Every action has a default shortcut on desktop; Esc closes the top layer; Tab leaves menus.
- Menus follow the APG pattern: arrows, Home, End, typeahead, Enter and Space activate.
- Toolbars are `role="toolbar"` with arrow, Home and End navigation (RTL-aware).
- Key matching is layout-robust: letters fall back to the physical key under Option or non-Latin layouts, digits and AltGr behave sensibly. Reserved browser combos (Cmd+W, Cmd+T and similar) are refused when binding.
- Activatable controls keep Space and Enter; arrow-using widgets keep their arrows, unless a binding opts in explicitly. While a modal or non-passive popover is open, only bindings marked `inLayer` run.

## Top layer and announcements

Overlays are in the top layer, so stacking is the open order. A modal makes the rest of the top layer inert, so anything that must stay usable under a modal (an Undo action, for instance) must mount inside it. Live regions use `role="status"` with `aria-live="polite"`; errors use `role="alert"`. Tooltips are hoverable and dismissible (WCAG 1.4.13); transient messages with actions last at least 10 seconds and pause on hover and focus (WCAG 2.2.1).

## Hit targets and text

Hit areas are at least 44px on coarse pointers and 24px otherwise (WCAG 2.5.8), independent of density. Inputs are at least 16px on touch.

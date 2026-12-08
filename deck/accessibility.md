---
title: Accessibility and contrast
summary: "The contrast floors every theme meets, and the requirements for colour, focus, keyboard, overlays, targets and motion."
tags: [core, accessibility, contrast]
slug: accessibility
---

# Accessibility and contrast

The theme generator ([Theming](./?c=%2Ftheming.md)) solves every colour token against every surface it can sit on (bg, surface-1 to 3, float), so any generated theme meets the floors below. If the seeds make a floor impossible, the generator's report says so.

## Contrast floors (WCAG 2 ratios)

| Token | Normal | More contrast | Use |
|---|---|---|---|
| `fg` | 7 (target 13) | 12 | Body text |
| `fg-muted` | 4.5 | 7 | Secondary text: meta, times, captions |
| `fg-subtle` | 3 (about 3.6 on the ground) | 4.5 | Tertiary text only (see below) |
| `line-strong` | 3 | 4.5 | Field boundaries |
| `line` | 1.3 on bg | 1.6 | Decorative separators only |
| `accent-ink` | 4.5 on `accent` | 7 | Primary button label |
| `accent-text` | 4.5 | 7 | Links, accent text |
| `accent-graphic` | 3 | 4.5 | Bars, rings, toggles, `accent-color` |
| `accent-progress` | 2 on `line-strong` | 2.5 | Played fill and knob of a scrubber or progress bar, beside its unplayed rail |
| `focus` | 3 | 4.5 | Focus ring |
| `accent-soft-ink` | 4.5 on `accent-soft` | 7 | Selected chips and rows |
| `{status}-text` | 4.5 on surfaces and its own soft tint | 7 | Errors, warnings, success, info |
| `fg-inverse` | 7 (target 12) on `surface-inverse` | 12 | Tooltips, toasts |

All real text is at least 4.5:1. The accent *fill* against the ground has no floor (the generator warns below 1.4:1); a primary button is identified by its label.

### Using `fg-subtle`

`fg-subtle` is a third text tier for information the reader can do without.

- **Use it** for redundant or ordinal text at 12px or larger: counts, durations beside titles, chapter numbers, "Saved", breadcrumb parents, placeholders.
- **Never use it** for instructions, errors, links, input values or anything needed to act. Field help text and back links use `fg-muted`.
- It rises to 4.5:1 under more contrast.

## More contrast and forced colours

- `prefers-contrast: more` switches to the higher floors. `--x3-contrast` interpolates between the two sets (0 and 1 are exact); see [Tokens](./?c=%2Ftokens.md).
- Forced colours (Windows High Contrast) are handled in base styles and every component: role buttons get `ButtonText` borders; pressed, current, checked and selected states use `Highlight`/`HighlightText`; floating surfaces get a `CanvasText` border. Custom components must do the same.

## Colour is never the only signal

Show every colour-coded state another way too:

- Errors and warnings: an icon and words.
- Selected rows: `aria-selected` plus a check or weight change.
- Overdue or failing counts: say so in text.
- Chart series: differ in lightness, not only hue.

Check a screen with `filter: grayscale(1)`.

## Focus

- Every interactive element shows a focus ring: `--x3-focus`, at least 3:1 on every surface, 2px wide with a 2px offset.
- Never remove an outline without replacing it.
- Modals use native `<dialog>.showModal()`: inert background that does not scroll, Escape closes, focus returns to the opener (or, if the answer removed it, the nearest visible control). Danger confirmations focus Cancel.
- Popovers and menus restore focus only if focus was lost. Touch sheets focus the sheet, not the first item.

## Keyboard

- On desktop every action has a default shortcut. Esc closes the top layer only, and the overlay consumes it: app shortcuts never see an Escape that closed something. Tab leaves menus.
- Menus follow the WAI-ARIA menu pattern: arrows, Home, End, typeahead; Enter and Space activate.
- Toolbars are `role="toolbar"` with arrow, Home and End navigation, mirrored in RTL. Media time is the exception: the scrubber, its arrow keys and the transport icons keep left-to-right order in RTL ([Media](./?c=%2Fmedia.md)).
- Shortcuts work across keyboard layouts: letters fall back to the physical key under Option or non-Latin layouts. Reserved browser shortcuts (Cmd+W, Cmd+T and similar) are refused when binding.
- Controls keep Space and Enter, and widgets that use arrows keep their arrows, unless a binding explicitly opts in.
- While a modal or non-passive popover is open, only the commands and keys inside it run, plus bindings marked `overLayers`. Commands and keys inside a closed dialog or popover do not run.

## Overlays and announcements

- Overlays live in the top layer and stack in open order.
- A modal makes the rest of the top layer inert. Anything that must stay usable under a modal (an Undo action) must mount inside it.
- Status messages use `role="status"` with `aria-live="polite"`; errors use `role="alert"`.
- Tooltips can be hovered and dismissed (WCAG 1.4.13).
- Transient messages with an action stay at least 10 seconds and pause on hover and focus (WCAG 2.2.1).

## Targets and text size

- Hit areas: at least 44px on coarse pointers, 24px otherwise (WCAG 2.5.8), whatever the density.
- Text inputs: at least 16px on touch.

## Motion

- `prefers-reduced-motion: reduce` sets `--x3-motion-scale` to 0. Every `ui.motion` animation and `x3-*` keyframe then becomes a plain fade ([Motion](./?c=%2Fmotion.md)).
- Setting `--x3-motion-scale: 0` on a subtree reduces motion there too.
- Custom animations must check `ui.motion.reduced(el)` or use the `x3-*` keyframes.

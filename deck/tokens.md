---
title: Tokens
summary: "The --x3-* CSS custom properties for colour, type, spacing, radius, elevation, motion, density and contrast."
tags: [core, tokens, design]
slug: tokens
---

# Tokens

Tokens are plain CSS custom properties named `--x3-*`. Use them in your app CSS for colour, type, spacing and motion so your screens follow the theme, the colour scheme, density and contrast settings. To change their values, see [Theming](./?c=%2Ftheming.md).

<deck-demo id="x3ui-tokens" src="/demos/tokens.js"></deck-demo>

The demo sets density, contrast and scheme on one element; the change reaches two nested shadow roots.

## Naming

`--x3-{category}-{role}[-{variant}]`, for example `--x3-surface-float`, `--x3-fg-muted`, `--x3-radius-control`, `--x3-duration-3`.

- Numbered scales: `space-1..10`, `radius-1..5`, `duration-1..5`, `shadow-1..4`.
- Size scales: t-shirt names, `text-xs..5xl`.
- Aliases name a use: `radius-control`, `elevation-float`.
- A few elements have their own knobs, named `--x3ui-<element>-*` (for example `--x3ui-popover-max-inline-size`). Prefer `::part()` and the shared tokens.

Colour ramps (11 steps per hue) are not emitted as CSS by default. Get them from the theme module, or emit them with `themeCss(..., {ramps: true})` ([Theming](./?c=%2Ftheming.md)).

## Colour

| Family | Tokens | Use |
|---|---|---|
| Surfaces | `--x3-bg`, `--x3-surface-1`, `-2`, `-3`, `--x3-surface-float`, `--x3-surface-inverse` | Page ground, then steps toward the foreground. `-3` is the selected-row surface. Float is for menus and popovers (lighter than the ground in both schemes). Inverse is for tooltips and toasts |
| Text | `--x3-fg`, `--x3-fg-muted`, `--x3-fg-subtle`, `--x3-fg-inverse`, `--x3-fg-inverse-muted` | Main, secondary, tertiary, and text on `surface-inverse` |
| Lines | `--x3-line`, `--x3-line-strong` | Separators; field borders |
| State | `--x3-state-hover`, `--x3-state-press` | Translucent overlays for hover and press |
| Accent | `--x3-accent`, `-hover`, `-ink`, `-text`, `-graphic`, `-soft`, `-soft-ink`, `--x3-focus` | Fill; label on the fill; links and accent text; bars, rings, toggles and `accent-color`; selected chips and rows (and their text); the focus ring |
| Status | `--x3-danger-text` / `-soft`, `--x3-warning-…`, `--x3-success-…`, `--x3-info-…` (same pair), `--x3-danger`, `--x3-danger-ink` | Message text on its tinted background; the destructive fill and its label |
| Effects | `--x3-shadow-color`, `--x3-scrim`, `--x3-edge-light` | Shadow tint, modal scrim, the top edge on dark surfaces |

**Text tiers.**

- `fg`: body text.
- `fg-muted`: secondary text such as meta, times and captions. Real text is at least 4.5:1.
- `fg-subtle`: tertiary text that repeats or orders information: counts, durations next to titles, chapter numbers, breadcrumb dividers, placeholders. Use it only at 12px or larger. Never use it for instructions, errors, links, input values or anything a person must read to act.

```css
.row-title { color: var(--x3-fg); }
.row-meta  { color: var(--x3-fg-muted); }   /* "Chapter 3, Alice" */
.row-count { color: var(--x3-fg-subtle); }  /* "14" */
```

Contrast floors are in [Accessibility and contrast](./?c=%2Faccessibility.md). The default theme is a terracotta accent on warm neutrals, in light and dark.

## Type

Font stacks: `--x3-font-sans`, `--x3-font-serif`, `--x3-font-mono` (Tailwind's stacks), with role aliases `--x3-font-ui` (sans), `--x3-font-reading` (serif) and `--x3-font-display` (sans). No web font ships. Override the aliases in your app:

```css
:root { --x3-font-display: "Iowan Old Style", var(--x3-font-serif); }
```

| Token | Size | Use |
|---|---|---|
| `--x3-text-xs` | 12px | meta, captions, kbd |
| `--x3-text-sm` | 14px | secondary text, compact controls |
| `--x3-text-md` | 16px | body, controls, all inputs on touch |
| `--x3-text-lg` | 18px | reading text, lede |
| `--x3-text-xl` | 20px | section titles |
| `--x3-text-2xl` | 24px | screen titles |
| `--x3-text-3xl` | 30px | page titles |
| `--x3-text-4xl` | 36px | marketing h1 |
| `--x3-text-5xl` | 48px | hero, flashcard prompt |

| Token | Values |
|---|---|
| Leading | `--x3-leading-tight` 1.2, `-snug` 1.35, `-normal` 1.5, `-relaxed` 1.7 (reader text) |
| Weight | `--x3-weight-regular` 400, `--x3-weight-strong` 600 |
| Tracking | `--x3-tracking-tight` -.02em (xl and up, strong weight), `--x3-tracking-caps` .06em (uppercase eyebrows only) |
| Measure | `--x3-measure` 34em |

- There are only two weights. To de-emphasise, use colour, not a lighter weight.
- Sizes are in rem. Never set a font size in `em`.
- Titles step down on compact widths; body text does not ([Visual design](./?c=%2Fvisual-design.md)).

## Spacing

`--x3-space-1..10` = 4, 8, 12, 16, 24, 32, 48, 64, 96, 128px (in rem).

Use less space inside a group than between groups (label to field 8, field to field 24, section to section 48). Put more space above a heading than below it.

## Radius

`--x3-radius-1..5` = 4, 8, 12, 16, 24px, each multiplied by `--x3-roundness` (default 1), plus `--x3-radius-full`.

Aliases: `--x3-radius-control` (2), `-card` (3), `-float` (3), `-dialog` (4), `-sheet` (5).

- Buttons are rounded rectangles (8px). Use pills only for chips, tags and toasts. Use `.x3-round` for round transport buttons.
- A nested inner radius is the outer radius minus the padding.
- Change the overall feel with one setting: `:root { --x3-roundness: 1.25 }`.

## Elevation and borders

`--x3-shadow-1..4`, with aliases:

| Alias | Use |
|---|---|
| `--x3-elevation-raised` | cards, buttons |
| `--x3-elevation-float` | menus, popovers, tooltips |
| `--x3-elevation-sheet` | sheets, toasts |
| `--x3-elevation-modal` | dialogs |

In dark mode, raised surfaces also get lighter and gain a 1px `--x3-edge-light` top edge. To separate things, try spacing first, then a background step, then a line, then a shadow.

Borders: `--x3-border` 1px, `--x3-border-thick` 2px. Focus ring: `--x3-focus-width` and `--x3-focus-offset`, both 2px.

## Motion

| Token | Value | Use |
|---|---|---|
| `--x3-duration-1..5` | 80, 140, 220, 320, 480ms | press; hover and exit; popover enter; sheet and dialog enter; large moves |
| `--x3-ease-standard` | `cubic-bezier(.2,0,0,1)` | state changes |
| `--x3-ease-enter` | `cubic-bezier(.05,.7,.1,1)` | decelerate in |
| `--x3-ease-exit` | `cubic-bezier(.3,0,.8,.15)` | accelerate out (use a shorter duration) |
| `--x3-ease-move` | `cubic-bezier(.65,0,.35,1)` | on-screen moves |

`--x3-motion-scale` multiplies motion distances; `0` removes movement. See [Motion](./?c=%2Fmotion.md).

## Density

`--x3-density` sets control sizes: `-1` compact, `0` comfortable (default), `1` touch. On touch screens (`pointer: coarse`) it defaults to 1. It inherits, so set it on any element, at any shadow depth:

```css
.inspector { --x3-density: -1; }
```

| Token | Compact | Comfortable | Touch |
|---|---|---|---|
| `--x3-control-h` | 2rem | 2.5rem | 3rem |
| `--x3-control-px` | .8125rem | 1rem | 1.1875rem |
| `--x3-control-gap` | .375rem | .5rem | .5rem |
| `--x3-control-text` | 14px | 16px | 16px |
| `--x3-row-h` | 2rem | 2.5rem | 3rem |
| `--x3-icon-control` | 1rem | 1.25rem | 1.5rem |
| `--x3-pad-panel` | space-4 | space-5 | space-4 |

Density changes sizes, padding, gaps and text size; it does not hide labels. `--x3-hit` (the minimum hit target) does not follow density: it is 24px with a mouse and 44px on touch.

## Contrast level

`--x3-contrast` is `0` for normal contrast and `1` for more contrast. It is 1 when the system asks for more contrast (`prefers-contrast: more`); force it with `:root { --x3-contrast: 1 }`. Values between 0 and 1 blend the two sets without contrast guarantees.

It applies per theme scope (the root, or an element that sets theme tokens), not to arbitrary subtrees.

## Light and dark

Every colour token uses `light-dark()`. Set `color-scheme: light` or `dark` on any element to switch everything inside it, including nested shadow roots:

```css
.player { color-scheme: dark; }
```

Because of `light-dark()`, `getComputedStyle(el).getPropertyValue('--x3-fg')` returns the raw `light-dark(...)` text, not a colour. For canvas or WebGL, resolve a colour through a probe element: give an element in the same scope `color: var(--x3-fg)` and read its computed `color`. Read it again when the scheme, contrast or theme changes.

## Layout, insets and layers

| Token | Set by | Meaning |
|---|---|---|
| `--x3-inset-top`, `-right`, `-bottom`, `-left` | browser | safe areas |
| `--x3-keyboard-inset`, `--x3-vv-height` | `install()` | on-screen keyboard height, visual viewport height |
| `--x3-app-inset-bottom` | your app | space taken by your own bottom chrome |
| `--x3-overlay-inset-bottom` | floating chrome (`ui.overlayInset(px)`) | space under floating bottom chrome |
| `--x3-reserve-bottom` | derived | the sum to keep clear at the bottom |

Overlays use the browser's top layer. For stacking within the page use `--x3-z-raised` 1, `--x3-z-sticky` 10, `--x3-z-chrome` 20. Use `--x3-z-fallback` 1000 only in embeds that cannot use the top layer.

## Typed properties

These are registered with `@property`, so they hold a typed value and can be animated: `--x3-density`, `--x3-contrast`, `--x3-motion-scale`, `--x3-roundness` (numbers), `--x3-icon-stroke`, `--x3-hit`, `--x3-keyboard-inset` (lengths) and `--x3-progress` (percentage, for progress rings). An invalid value falls back to the initial value. Colour tokens are not registered.

See also: [Theming](./?c=%2Ftheming.md), [Install and styling](./?c=%2Finstall.md), [Accessibility and contrast](./?c=%2Faccessibility.md).

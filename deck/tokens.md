---
title: Tokens
summary: "The semantic --x3-* token families: colour, type, spacing, radius, elevation, motion, density and contrast."
tags: [core, tokens, design]
slug: tokens
---

# Tokens

Tokens are plain CSS custom properties. Components and apps use only the **semantic** tokens; primitives and the derivation behind them are an implementation detail of [Theming](./?c=%2Ftheming.md).

## Architecture

```
seeds (2 colours) --derive--> primitive ramps (JS only) --map--> semantic tokens (--x3-*) --knob--> component tokens (--x3ui-<el>-*, few)
```

- Colour ramps (11 OKLCH steps per hue) are available to charts through the theme module and are **not emitted as CSS**. Everything emitted is something apps reach for.
- Semantic tokens are the contract.
- Component tokens are rare named knobs on an element (`--x3ui-popover-max-inline-size`). Prefer `::part()` and semantic tokens.
- Tokens stay CSS values, not a JS store, because `light-dark()`, media queries, subtree scoping and SSR only work through the cascade. Registered properties (`@property`) are used only for typed numbers and lengths, never for colours.

## Naming

`--x3-{category}-{role}[-{variant}]`, for example `--x3-surface-float`, `--x3-fg-muted`, `--x3-radius-control`, `--x3-duration-3`. `x3` stands for 3sln (identifiers cannot start with a digit). Ordinal scales use indexes (`space-1..10`, `radius-1..5`, `duration-1..5`, `shadow-1..4`); size scales use t-shirt names (`text-xs..5xl`). Semantic aliases sit on top (`radius-control`, `elevation-float`).

## Colour

| Family | Tokens | Role |
|---|---|---|
| Surfaces | `--x3-bg`, `--x3-surface-1`, `-2`, `-3`, `--x3-surface-float`, `--x3-surface-inverse` | Ground, then tonal steps toward the foreground. Floating surfaces (menus, popovers) are lighter in both schemes. `-3` is the selected-row surface |
| Text | `--x3-fg`, `--x3-fg-muted`, `--x3-fg-subtle`, `--x3-fg-inverse`, `--x3-fg-inverse-muted` | Main, secondary, tertiary, and text on `surface-inverse` (tooltips, toasts) |
| Lines | `--x3-line`, `--x3-line-strong` | Decorative separators; field boundaries |
| State | `--x3-state-hover`, `--x3-state-press` | Translucent foreground overlays |
| Accent | `--x3-accent`, `-hover`, `-ink`, `-text`, `-graphic`, `-soft`, `-soft-ink`, `--x3-focus` | Fill; its label colour; links and accent text; bars, rings, toggles and `accent-color`; selected chips and rows; the focus ring |
| Status | `--x3-danger-text`/`-soft`, `warning-`, `success-`, `info-` (same pair), `--x3-danger`, `--x3-danger-ink` | Messages on tinted backgrounds; the destructive fill |
| Effects | `--x3-shadow-color`, `--x3-scrim`, `--x3-edge-light` | Shadow tint and strength, modal scrim, dark-mode inner top edge |

**Text tiers.** Use `fg` for body text and `fg-muted` for secondary text (meta, times, captions): all real text is at least 4.5:1. `fg-subtle` is a deliberate **tertiary tier** for information that is *redundant or ordinal*: counts, durations next to titles, chapter numbers, breadcrumb dividers, placeholders. It is only for that, at 12px or larger. Never use it for instructions, errors, links, input values or anything that must be read to act. See [Accessibility and contrast](./?c=%2Faccessibility.md) for floors.

```css
.row-title { color: var(--x3-fg); }
.row-meta  { color: var(--x3-fg-muted); }   /* "Chapter 3, Alice" */
.row-count { color: var(--x3-fg-subtle); }  /* "14" */
```

Default theme: a shared terracotta accent over a warm neutral ground, light and dark, emitted once with `light-dark()`. Apps adjust it with a small sheet (see [Theming](./?c=%2Ftheming.md)).

## Type

Fonts are Tailwind's stacks verbatim: `--x3-font-sans`, `--x3-font-serif`, `--x3-font-mono`, and role aliases `--x3-font-ui` (sans), `--x3-font-reading` (serif), `--x3-font-display` (sans). No web font is shipped; an app overrides the aliases (`--x3-font-display: "Iowan Old Style", var(--x3-font-serif)`).

| Token | Size | Use |
|---|---|---|
| `--x3-text-xs` | 12px | meta, captions, kbd |
| `--x3-text-sm` | 14px | secondary, compact controls |
| `--x3-text-md` | 16px | body, controls, all inputs on touch |
| `--x3-text-lg` | 18px | reading, lede |
| `--x3-text-xl` | 20px | section titles |
| `--x3-text-2xl` | 24px | screen titles |
| `--x3-text-3xl` | 30px | page titles |
| `--x3-text-4xl` | 36px | marketing h1 |
| `--x3-text-5xl` | 48px | hero, flashcard prompt |

Leading: `--x3-leading-tight` 1.2, `-snug` 1.35, `-normal` 1.5, `-relaxed` 1.7 (reader text). Weights: only two, `--x3-weight-regular` 400 and `--x3-weight-strong` 600; de-emphasise with colour, not lighter weight. Tracking: `--x3-tracking-tight` (-.02em, for xl and up in strong) and `--x3-tracking-caps` (.06em, uppercase eyebrows only). Measure: `--x3-measure` 34em. Sizes are rem: never set a font size in `em`. Titles step down on compact width; body text does not (see [Visual design](./?c=%2Fvisual-design.md)).

## Spacing

`--x3-space-1..10` = 4, 8, 12, 16, 24, 32, 48, 64, 96, 128px (in rem), each at least 25% apart. Use less space within a group than between groups (label to field 8, field to field 24, section to section 48), and more space above a heading than below it.

## Radius

`--x3-radius-1..5` = 4, 8, 12, 16, 24px, each multiplied by the registered number `--x3-roundness` (default 1), plus `--x3-radius-full`. Aliases: `control` (2), `card` (3), `float` (3), `dialog` (4), `sheet` (5). Buttons are rounded rectangles (8px); pills are only for chips, tags and toasts; round transport buttons use `.x3-round`. A nested inner radius is the outer radius minus the padding. Apps set personality with one knob: `:root { --x3-roundness: 1.25 }`.

## Elevation

Four levels, each a direct plus ambient shadow tinted with the neutral hue: `--x3-shadow-1..4`, aliased as `--x3-elevation-raised` (cards, buttons), `-float` (menus, popovers, tooltips), `-sheet` (sheets, toasts), `-modal` (dialogs). Dark mode adds lightness and a 1px `--x3-edge-light` top edge. Prefer spacing, then a background step, then a line, then a shadow.

Borders: `--x3-border` 1px, `--x3-border-thick` 2px; focus ring `--x3-focus-width` and `--x3-focus-offset` 2px.

## Motion

| Token | Value | Use |
|---|---|---|
| `--x3-duration-1..5` | 80, 140, 220, 320, 480ms | press, hover and exit, popover enter, sheet and dialog enter, large moves |
| `--x3-ease-standard` | `cubic-bezier(.2,0,0,1)` | state changes |
| `--x3-ease-enter` | `cubic-bezier(.05,.7,.1,1)` | decelerate in |
| `--x3-ease-exit` | `cubic-bezier(.3,0,.8,.15)` | accelerate out (and shorter) |
| `--x3-ease-move` | `cubic-bezier(.65,0,.35,1)` | on-screen moves |

`--x3-motion-scale` (registered number) multiplies distances; 0 removes movement. See [Motion](./?c=%2Fmotion.md).

## Density

`--x3-density` is a registered, inherited number: `-1` compact, `0` comfortable (default), `1` touch. `@media (pointer: coarse)` defaults it to 1. Set it on any element, at any shadow depth:

```css
.inspector { --x3-density: -1; }
```

| Derived token | Compact | Comfortable | Touch |
|---|---|---|---|
| `--x3-control-h` | 2rem | 2.5rem | 3rem |
| `--x3-control-px` | .8125rem | 1rem | 1.1875rem |
| `--x3-control-gap` | .375rem | .5rem | .5rem |
| `--x3-control-text` | 14px | 16px | 16px |
| `--x3-row-h` | 2rem | 2.5rem | 3rem |
| `--x3-icon-control` | 1rem | 1.25rem | 1.5rem |
| `--x3-pad-panel` | space-4 | space-5 | space-4 |
| `--x3-hit` | follows input only: 24px fine, 44px coarse | | |

Density drives only values computable with `calc()` (heights, paddings, gaps, text size); it cannot hide labels. The derived sizes are declared per element in `base`, so a local density works. Hit targets never shrink with density.

## Contrast level

`--x3-contrast` is a registered number: `0` is the normal solved set, `1` the *more contrast* set. `@media (prefers-contrast: more)` sets it to 1 at the document level; `:root { --x3-contrast: 1 }` forces it. Every colour token is a `color-mix` of the two solved sets, so 0 and 1 are exact; in-between values interpolate without guarantees. It is a document-wide preference: it takes effect per theme scope (the root, or an element that declares tokens), not on arbitrary subtrees.

## Light and dark

The default theme sets `color-scheme: light dark` and uses `light-dark()` for every colour. Set `color-scheme: light` or `dark` on **any element** (plain CSS, no attribute) to flip everything below it, even inside nested shadow roots:

```css
.player { color-scheme: dark; }
```

Consequence: do not read colour tokens with `getComputedStyle(...).getPropertyValue` (you get the raw `light-dark()` text). For canvas or WebGL, resolve a colour through a probe: set `color: var(--x3-fg)` on an element in the same scope and read its computed `color`, and re-read when the scheme or contrast preference changes. A `ui.color()` helper with a `theme` event is decided but not built yet ([Open decisions](./?c=%2Fopen-decisions.md)).

## Layout, insets and layers

Safe areas `--x3-inset-top/right/bottom/left`; `--x3-keyboard-inset`, `--x3-vv-height` (written by `install()`); `--x3-app-inset-bottom`, `--x3-overlay-inset-bottom` (written by the app and by floating chrome); `--x3-reserve-bottom` (derived sum). Overlays use the top layer; for in-flow stacking use `--x3-z-raised` 1, `--x3-z-sticky` 10, `--x3-z-chrome` 20, and `--x3-z-fallback` 1000 only for embeds that cannot use the top layer.

## Registered properties

`CSS.registerProperty` is used only for typed math, animation or invalid-value safety: `--x3-density`, `--x3-contrast`, `--x3-motion-scale`, `--x3-roundness` (numbers), `--x3-icon-stroke`, `--x3-hit`, `--x3-keyboard-inset` (lengths), `--x3-progress` (percentage, animatable rings). Colours are never registered: a registered initial value cannot use `light-dark()`, and registering would freeze the scheme at the root.

## How the defaults are built

The default theme is **baked**: `bun run bake` runs the `@3sln/ui/theme` generator and writes the terracotta light and dark tokens (with `light-dark()` and the `--x3-contrast` mix) into `src/core/tokens.generated.js`, so the runtime never imports the solver. Static scales, the registered property list and the density-derived sizes are hand-written in `src/core/tokens.js`. `bun run lint` and a unit test fail if the baked output drifts from the generator.

Try it: density, contrast and scheme set on one element reach two nested shadow roots.

<deck-demo id="x3ui-tokens" src="/demos/tokens.js"></deck-demo>

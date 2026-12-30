---
title: Tokens
summary: "The --x3-* CSS custom properties for colour, type, spacing, shape, motion, density and contrast."
tags: [theming]
slug: tokens
---

# Tokens

Tokens are CSS custom properties named `--x3-*`. Style your screens with them and they follow the theme, light and dark, density and the contrast setting. To change their values, see [Theming](./?c=%2Ftheming.md).

<deck-demo id="x3-tokens" src="/demos/tokens.js"></deck-demo>

```css
.row       { padding: var(--x3-space-2) var(--x3-space-3); border-radius: var(--x3-radius-control); }
.row-title { color: var(--x3-fg); font-size: var(--x3-text-md); }
.row-meta  { color: var(--x3-fg-muted); font-size: var(--x3-text-sm); }
.row[aria-selected=true] { background: var(--x3-accent-soft); color: var(--x3-accent-soft-ink); }
```

Names follow `--x3-{category}-{role}[-{variant}]`. Numbered scales grow with the number (`space-1..10`, `radius-1..5`, `shadow-1..4`, `duration-1..5`); type sizes use t-shirt names (`text-xs..5xl`); aliases name a use (`radius-control`, `elevation-float`).

## Colour

| Family | Tokens | Use |
|---|---|---|
| Surfaces | `bg`, `surface-1..3`, `surface-float`, `surface-inverse` | The page ground, then steps toward the text colour (`-3` for a selected row); menus and popovers; tooltips and toasts |
| Text | `fg`, `fg-muted`, `fg-subtle`, `fg-inverse`, `fg-inverse-muted` | Body; meta and captions; counts and numbering that repeat other information; text on the inverse surface |
| Lines | `line`, `line-strong` | Separators; field borders |
| State | `state-hover`, `state-press` | Translucent overlays |
| Accent | `accent`, `accent-hover`, `accent-ink`, `accent-text`, `accent-graphic`, `accent-soft`, `accent-soft-ink`, `focus` | The fill and its label; links; bars, rings and toggles; selected rows and chips; the focus ring |
| Status | `danger-text`, `danger-soft` (likewise `warning`, `success`, `info`), `danger`, `danger-ink`, `meter-ok`, `meter-high`, `meter-over` | Message text on its tinted background ([Status](./?c=%2Fstatus.md): the tones); the destructive fill and its label; a meter's fill in its good region, near its limit and at it |
| Marks in a text | `selection`, `found`, `found-current` | Fills under `fg`: selected text (`::selection` has it), what a search found, and the one it is at. They keep clear of the accent and of `danger` |
| Charts | `chart-1`, `chart-2`, `chart-3`, `chart-grid`, `chart-axis` | A chart's series in order (the accent's graphic colour, a second hue, the muted ink), its gridlines and its baseline ([Charts](./?c=%2Fchart.md)) |
| Effects | `shadow-color`, `scrim`, `edge-light` | Shadow tint, modal scrim, the top edge of raised dark surfaces |
| Brand | `brand-gradient` | The 3sln logo's gradient, for a brand mark or hero, never a control |
| Ground | `ground-hue`, `ground-chroma` | Two numbers the neutral colours read: the hue and chroma of the background, surfaces, text and lines ([Theming](./?c=%2Ftheming.md)) |

## Type, space and shape

- Fonts: `font-sans`, `font-serif`, `font-mono`, and the roles `font-ui`, `font-reading`, `font-display`. No web font ships; override a role, for example `:root { --x3-font-display: "Iowan Old Style", var(--x3-font-serif); }`.
- Sizes: `text-xs` (meta, captions) through `text-md` (body, controls) to `text-5xl` (hero). Also `leading-*`, `weight-regular` / `weight-strong`, `tracking-tight` / `tracking-caps` and `measure` (reading width). How to use them is in [Type and colour](./?c=%2Ftype-colour.md).
- Spacing: `space-1..10`, from 4px to 128px.
- Radius: `radius-1..5` and `radius-full`, with aliases `radius-control`, `-card`, `-float`, `-dialog`, `-sheet`. All scale with `--x3-roundness` (default 1).
- Elevation: `elevation-raised` (cards), `-float` (menus, popovers), `-sheet` (sheets, toasts), `-modal` (dialogs).
- Motion: `duration-1..5` and `ease-standard`, `-enter`, `-exit`, `-move`. See [Motion](./?c=%2Fmotion.md).
- Stacking within the page: `z-raised`, `z-sticky`, `z-chrome`.

## Settings that inherit

Each of these can be set on any element and reaches everything inside, through shadow roots:

- `color-scheme: light | dark`: every colour token is a `light-dark()` value.
- `--x3-density`: `-1` compact, `0` comfortable, `1` touch (the default on touch screens). It sizes `control-h`, `control-px`, `control-gap`, `control-text`, `row-h`, `icon-control` and `pad-panel`. `--x3-hit`, the minimum hit target, follows the pointer instead.
- `--x3-contrast`: `1` for more contrast. The system's `prefers-contrast: more` sets it. It applies per theme scope.
- `--x3-roundness` and `--x3-motion-scale` (`0` removes movement).

```css
.inspector { --x3-density: -1; }
.player    { color-scheme: dark; }
```

## Insets

`--x3-inset-*` are the safe areas and `--x3-keyboard-inset` the on-screen keyboard. Set `--x3-app-inset-bottom` for your own bottom chrome (a mini-player); `--x3-reserve-bottom` is everything to keep clear at the bottom.

## Gotchas

- `getComputedStyle(el).getPropertyValue('--x3-fg')` returns the raw `light-dark(...)` text. For canvas, give an element in the same scope `color: var(--x3-fg)`, read its computed `color`, and read it again when the scheme, contrast or theme changes.
- Colour ramps are not emitted by default; use `themeCss(input, selector, {ramps: true})`.

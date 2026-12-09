---
title: Theming
summary: "A theme is a stylesheet that sets --x3-* tokens; @3sln/x3/theme generates contrast-checked ones from a background and an accent."
tags: [core]
slug: theming
---

# Theming

A theme is a stylesheet that sets `--x3-*` tokens, on `:root` or on any element. The built-in default theme (an indigo accent on cool slate greys, light and dark) sits in the `x3.tokens` cascade layer, so any sheet you add wins over it. Colour scheme, density and contrast are CSS properties: see [Tokens](./?c=%2Ftokens.md).

To make a theme, use the generator in `@3sln/x3/theme`. Give it a background and an accent; it returns tokens that meet the contrast floors and a report of anything it had to adjust.

<deck-demo id="x3ui-theme-playground" src="/demos/theme-playground.js"></deck-demo>

## Apply a theme

```js
import {themeCss, schemesFor} from '@3sln/x3/theme';

// whole app: a constructed sheet from this document (or a <style> element)
document.adoptedStyleSheets.push(ui.sheet`${themeCss({seeds: schemesFor('#c8581f')})}`);

// one part of the page: pass a selector
themeCss({seeds}, '[data-publisher="midnight-press"]');
```

To switch themes, replace that one sheet. Static CSS files work too (see Build-time themes below). On a server-rendered page, put `<style>${themeCss(...)}</style>` after `ssr.head()`; `install()` leaves it in place.

### Small adjustment sheets

`themeCss(input, selector, {diff: true})` emits only the declarations that differ from the default theme. An accent change is then about nine declarations.

```css
:root {
  --x3-accent: color-mix(in oklch, light-dark(oklch(...), oklch(...)), light-dark(...) calc(var(--x3-contrast, 0) * 100%));
  /* ...8 more accent tokens... */
  --x3-roundness: .75;
}
.workbench, .inspector { --x3-density: -1; }
```

### Bundled app sheets

`@3sln/x3/theme/apps/` has four ready-made adjustment sheets. Each module's default export is the CSS text.

| Sheet | Look |
|---|---|
| `storia` | softer shapes |
| `tomo` | its own terracotta, serif display |
| `donki` | blue accent |
| `plume` | brick accent, tighter shapes, compact workbench |

```js
import donki from '@3sln/x3/theme/apps/donki';

document.adoptedStyleSheets.push(ui.sheet`${donki}`);   // client
`<style>${donki}</style>`;                               // server-rendered head, after ssr.head()
```

## The generator: `@3sln/x3/theme`

The generator has no DOM dependency: it runs in a page, a Worker, Node or Bun.

```js
import {deriveTheme, themeCss, ramp, schemesFor, contrast, parseColor, toHex, fmt} from '@3sln/x3/theme';

deriveTheme({
  seeds: {bg, accent},          // one fixed scheme, or {light: {bg, accent}, dark: {bg, accent}}
  overrides: {                  // optional, flat or {light, dark}
    '--x3-accent-text': '#7a2e2e',
    ramps: {accent: [/* 11 colours */]},   // chart ramps; not contrast-checked
  },
  contrast: 'normal',           // or 'more'
  fixOverrides: false,          // true: replace a failing override with the nearest passing value
}) // -> {scheme, tokens, ramps, report}; paired seeds -> {scheme: 'light-dark', light, dark}

themeCss(input, selector = ':root', {ramps: false, diff: false, icons})  // CSS string, includes the more-contrast variant
schemesFor('#c8581f')   // {light, dark} seeds from one accent
ramp(seed)              // 11 oklch() strings
contrast(a, b)          // WCAG 2 ratio of two #hex or oklch() colours
```

`themeCss` options:

| Option | Effect |
|---|---|
| `ramps` | also emit the colour ramps as `--x3-ramp-<name>-<1..11>` |
| `diff` | emit only declarations that differ from the default theme |
| `icons` | a set name or list; emits `--x3-icons` for the scope ([Icons](./?c=%2Ficons.md)) |

### Seeds

Seeds are a background (`bg`) and an accent.

- **One accent, both schemes:** `schemesFor(accent)` uses the default light and dark backgrounds. In dark mode the accent is lifted to lightness 0.72 or more, with chroma capped at 0.14.
- **Both seeds:** pass `{bg, accent}` to get one fixed scheme, for a design that should look the same regardless of the reader's light or dark setting (a publisher's page, a reader's sepia or night preset).

### Overrides

Overrides replace any `--x3-*` colour token. They are checked like derived values, against every surface. A failing override is kept and flagged in the report with the nearest passing value, unless you set `fixOverrides: true`.

### The report

`report` is `{pairs, warnings, overridden, groundAdjusted, groundAlternatives, fillVsGround}`.

- Each pair is `{name, token, min, floor, on, pass, use, overridden, suggestion?}`.
- `warnings` are plain-language messages: a background that was adjusted, an accent fill hard to tell from the background, a floor that could not be met. Show them to whoever picked the colours.
- A mid-tone background cannot carry readable text at the more-contrast floors. The generator moves it to the nearer clean tone (keeping its hue; about 94% lightness for light, 20% for dark) and sets `groundAdjusted`. `groundAlternatives` holds both directions so a UI can offer the other one.

### What you can rely on

- Text, lines, graphics and the focus ring meet their floors on every surface they can sit on (`bg`, `surface-1..3`, `surface-float`), checked on the emitted string, so rounding cannot break a floor. Floors are listed in [Accessibility and contrast](./?c=%2Faccessibility.md).
- `accent` keeps your seed if its label colour (`accent-ink`, near white or near black) reaches 4.5:1; otherwise it moves the minimum distance. `accent-text`, `accent-graphic`, `accent-progress` and `focus` are solved separately, so a light accent such as yellow still gives visible scrubbers and readable links.
- Status colours use fixed hues: danger 27, warning 70, success 152, info 220. Keep an accent 40° of hue or more from them, so a selection never reads as a warning or an error.
- Greys lean toward the background's hue (or the accent's, if the background is grey).
- The more-contrast set is derived with higher floors and selected by `--x3-contrast`.

## Examples

```js
// 1. Server-rendered publisher theme (Worker)
html`<head>${ssr.head({nonce})}<style nonce=${nonce}>${themeCss({seeds: pub.seeds})}</style></head>`;
// show the publisher the warnings before they publish
deriveTheme({seeds: pub.seeds}).report.warnings;
// e.g. "Ground #808080 can't carry readable text; snapped to ..."

// 2. One style element, one rule per card
pubs.map(p => themeCss({seeds: p.seeds}, `[data-publisher="${p.id}"]`)).join('');

// 3. Light and dark from a paper background and a brick accent
themeCss({seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}});

// 4. A failing override is flagged with the nearest passing value
deriveTheme({seeds: {bg: '#fbf7ee', accent: '#2a6f97'}, overrides: {'--x3-accent-text': '#e9b949'}}).report.warnings;
// ["Override fails: accent-text is 1.28:1 on surface-3 (floor 4.5). Nearest passing: oklch(48.4% 0.099 85.2)."]
```

### Build-time themes

Generate theme CSS in a build script and fail the build on contrast. Runs under Bun and Node.

```js
// scripts/themes.mjs
import {writeFileSync} from 'node:fs';
import {themeCss, deriveTheme, schemesFor} from '@3sln/x3/theme';

const themes = {
  'tomo.css': {seeds: schemesFor('#c8581f')},
  'plume.css': {seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}},
};
for (const [file, input] of Object.entries(themes)) {
  const t = deriveTheme(input);
  const reports = t.scheme === 'light-dark' ? [t.light.report, t.dark.report] : [t.report];
  const fails = reports.flatMap(r => r.pairs.filter(p => !p.pass));
  if (fails.length) throw new Error(`${file}: ${fails.map(p => p.name).join(', ')}`);
  writeFileSync(`public/${file}`, themeCss(input));
}
```

## Default theme values

Seeds: light background `oklch(98.6% .004 265)` with accent `oklch(52% .2 275)`; dark background `oklch(18.5% .006 265)` with accent `oklch(72% .13 275)`.

| Token | Light | Dark |
|---|---|---|
| `--x3-bg` | `#f9fafd` | `#111315` |
| `--x3-surface-1` / `-2` / `-3` | `#f0f1f4` / `#e6e7ea` / `#dadbde` | `#18191c` / `#1f2023` / `#27292c` |
| `--x3-surface-float` | `#ffffff` | `#202225` |
| `--x3-surface-inverse` | `#202225` | `#e6e8ec` |
| `--x3-fg` | `#15161a` | `#eff2f8` |
| `--x3-fg-muted` | `#57595d` | `#a0a2a6` |
| `--x3-fg-subtle` | `#7a7b7f` | `#707276` |
| `--x3-line` / `--x3-line-strong` | `#dbdde1` / `#7a7b7f` | `#292a2d` / `#707276` |
| `--x3-accent` | `#4d53d9` | `#8d9df5` |
| `--x3-accent-hover` | `#4345c9` | `#9cacff` |
| `--x3-accent-ink` | `#fdfdff` | `#13151f` |
| `--x3-accent-text` | `#4a4fd3` | `#8d9df5` |
| `--x3-accent-soft` | `#dfe5ff` | `#232638` |
| `--x3-danger-text` | `#b72725` | `#f16056` |
| `--x3-warning-text` | `#875500` | `#c88000` |
| `--x3-success-text` | `#006f36` | `#38a25f` |
| `--x3-info-text` | `#006980` | `#009cbe` |
| `--x3-danger` | `#cc3430` | `#cc3430` |

The default theme also sets `--x3-brand-gradient`: the 3sln logo's gradient, `linear-gradient(#38bdf8, #3b82f6, #8b5cf6)` (sky, blue, violet). Use it for a brand mark or a hero, never on a control. `BRAND_GRADIENT` in `@3sln/x3/theme` is the same value as a string.

## After switching themes

- If the new theme changes `--x3-icons`, call `ui.icons.refresh(root?)`.
- Canvas code that reads resolved colours must read them again ([Tokens](./?c=%2Ftokens.md)).

See also: [Install and styling](./?c=%2Finstall.md).

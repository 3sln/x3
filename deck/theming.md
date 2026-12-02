---
title: Theming
summary: "Themes are plain stylesheets. The default theme, per-app sheets, and the @3sln/ui/theme generator with examples."
tags: [core, theming, tokens]
slug: theming
---

# Theming

**A theme is a stylesheet that sets `--x3-*` tokens**, on `:root` or on any scope. There is no theming SDK and `install()` takes no theme options. The default theme (light and dark) lives in the `x3.tokens` cascade layer, so any app sheet, layered or not, wins. Scheme, density and contrast are CSS properties: see [Tokens](./?c=%2Ftokens.md).

## Default theme and per-app sheets

The runtime ships one shared theme (terracotta accent, warm neutrals, comfortable density, roundness 1). Apps use it as is, plus a **small adjustment sheet**: `themeCss(input, selector, {diff: true})` emits only the declarations that differ from the default, so an accent change is about nine declarations rather than the whole palette.

```css
/* e.g. a plume-like sheet (excerpt) */
:root {
  --x3-accent: color-mix(in oklch, light-dark(oklch(...), oklch(...)), light-dark(...) calc(var(--x3-contrast, 0) * 100%));
  /* ...8 more accent-derived tokens... */
  --x3-roundness: .75;
}
.workbench, .inspector { --x3-density: -1; }
```

Typical adjustments: a different accent (the solver may then choose a dark ink where white would fail, as with a mid blue), `--x3-roundness`, display or reading fonts, and a compact `--x3-density` on dense regions.

## Applying a theme

```js
// whole app: a style element, or a constructed sheet from this document's realm
document.adoptedStyleSheets.push(ui.sheet`${themeCss({seeds: schemesFor('#c8581f')})}`);

// a scope: same output with a selector
themeCss({seeds}, '[data-publisher="midnight-press"]')

// a swap: replace that one sheet
```

Static CSS files work equally well (see below). A server-rendered page puts `<style>${themeCss(...)}</style>` after `ssr.head()`; install leaves it in place.

## The generator: `@3sln/ui/theme`

A subpath of the same package, so the generator and the runtime's baked defaults can never disagree about token names. The runtime never imports it, so apps that do not use it pay nothing. It is pure: no DOM, no browser globals, no state. It runs in a page, a Worker, Node or Bun, and in tests.

```js
import {deriveTheme, themeCss, ramp, schemesFor, contrast, parseColor, toHex, fmt} from '@3sln/ui/theme';

deriveTheme({
  seeds: {bg, accent},          // one fixed scheme, or {light: {bg, accent}, dark: {bg, accent}}
  overrides: {                  // optional, flat or {light, dark}
    '--x3-accent-text': '#7a2e2e',
    ramps: {accent: [/* 11 colours */]},   // primitive ramps for charts; not contrast-checked
  },
  contrast: 'normal',           // or 'more'
  fixOverrides: false,          // true: replace a failing override with the nearest pass
}) // -> {scheme, tokens, ramps, report}; paired seeds -> {scheme: 'light-dark', light, dark}

themeCss(input, selector = ':root', {ramps: false, diff: false, icons: []})  // string, includes the more-contrast variant
schemesFor('#c8581f')   // {light, dark} seeds from one accent
ramp(seed)              // 11 oklch() strings
contrast(a, b)          // WCAG 2 ratio of two #hex or oklch() colours
```

Try it: seeds in, a live preview and the contrast report out.

<deck-demo id="x3ui-theme-playground" src="/demos/theme-playground.js"></deck-demo>

- **Seeds** are a background and an accent. An app normally supplies one accent and gets both schemes from `schemesFor`. A publisher supplies both seeds and gets one fixed scheme.
- **Overrides** replace any `--x3-*` colour token. They are validated by the same checks as derived values, against every surface. A failing override is kept (the author's call) but flagged in the report with the nearest passing value.
- **The report**: `{pairs, warnings, overridden, groundAdjusted, groundAlternatives, fillVsGround}`. Each pair is `{name, token, min, floor, on, pass, use, overridden, suggestion?}`. Warnings say in words what the seeds made impossible: a snapped ground, an accent fill hard to tell from the ground, a floor that could not be met.
- **Mid-tone grounds** that cannot leave room for text at the more-contrast floors are *snapped* to the nearer clean tone (keeping hue; about 94% lightness for light, 20% for dark), and both alternatives are reported so a UI can offer the other direction. The same ground is used at both contrast levels, so `--x3-contrast` only ever interpolates colours.
- **Contrast** is solved against every surface a token sits on, on the colour as re-parsed from its emitted string, so rounding cannot break a floor. Floors are listed in [Accessibility and contrast](./?c=%2Faccessibility.md).
- **Presets** (reader sepia and night, a warm paper theme) are just seed pairs and get the same guarantees.

### Examples

```js
// 1. Server-rendered publisher theme (Worker)
html`<head>${ssr.head({nonce})}<style nonce=${nonce}>${themeCss({seeds: pub.seeds})}</style></head>`;
// show the publisher warnings before they publish
deriveTheme({seeds: pub.seeds}).report.warnings;
// e.g. "Ground #808080 can't carry readable text; snapped to ..."

// 2. One style element, one rule per card
pubs.map(p => themeCss({seeds: p.seeds}, `[data-publisher="${p.id}"]`)).join('');

// 3. Light and dark from a paper and a brick accent, in the browser
themeCss({seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}});

// 4. A failing override is flagged with the nearest passing value
deriveTheme({seeds: {bg: '#fbf7ee', accent: '#2a6f97'}, overrides: {'--x3-accent-text': '#e9b949'}}).report.warnings;
// ["Override fails: accent-text is 1.28:1 on surface-3 (floor 4.5). Nearest passing: oklch(48.4% 0.099 85.2)."]
```

### Static generation

Generate theme CSS at build time and fail the build on contrast. The same script runs under Bun and Node.

```js
// scripts/themes.mjs
import {writeFileSync} from 'node:fs';
import {themeCss, deriveTheme, schemesFor} from '@3sln/ui/theme';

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

There is no theme CLI; a script like this is enough.

## After switching themes

Icon sets are chosen by a custom property, and browsers fire no event when a custom property changes. After a theme switch that changes `--x3-icons`, call `ui.icons.refresh(root?)`. Canvas code that reads colours re-reads on the `theme` event (`ui.color`).

Related: [Tokens](./?c=%2Ftokens.md), [Install and styling](./?c=%2Finstall.md), [Accessibility and contrast](./?c=%2Faccessibility.md).

## Per-app adjustment sheets

Four generated sheets ship under `@3sln/ui/theme/apps/` as JS modules whose default export is the CSS text (nothing in this package ships `.css` files): `storia` (softer shapes), `tomo` (own terracotta, serif display), `donki` (blue accent) and `plume` (brick accent, tighter shapes, compact workbench). Each is a diff over the default, a couple of KB at most, regenerated by `bun run bake`. A page that imports none of them pays nothing.

```js
import donki from '@3sln/ui/theme/apps/donki';

document.adoptedStyleSheets.push(ui.sheet`${donki}`);   // client
`<style>${donki}</style>`;                               // server-rendered head, after ssr.head()
```

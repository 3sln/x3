---
title: Theming
summary: "A theme is a stylesheet of --x3-* tokens; @3sln/x3/theme generates contrast-checked ones from a background and an accent."
tags: [theming]
slug: theming
---

# Theming

A theme is a stylesheet that sets the `--x3-*` [tokens](./?c=%2Ftokens.md) on `:root` or on any element. `@3sln/x3/theme` generates one from an accent (and optionally a background), adjusting colours until text, lines and the focus ring are readable on every surface.

<deck-demo id="x3-theme-playground" src="/demos/theme-playground.js"></deck-demo>

```js
import {install, sheet} from '@3sln/x3';
import {themeCss, schemesFor} from '@3sln/x3/theme';

install(document);
const theme = sheet(themeCss({seeds: schemesFor('#c8581f')}));
document.adoptedStyleSheets = [...document.adoptedStyleSheets, theme(document)];
```

Any sheet you add wins over the default theme; to switch themes, replace that one sheet. On a server-rendered page, pass the same input as `ssr.head({theme})` or `ssr.styleText({theme})`: the theme goes in x3's stylesheet, after the defaults ([Server-rendered pages](./?c=%2Fserver-pages.md)). The generator needs no DOM: it runs in a Worker, Node or Bun too.

## Seeds and options

- `schemesFor(accent)`: light and dark seeds from one accent, on the default ground. The common case.
- `schemesFor(accent, ground)`: the same on another ground. `ground` is `{h, c}`, the hue and chroma of the neutrals (background, surfaces, text, lines), from `0` to `GROUND_CHROMA_MAX` (0.006) for chroma. `GROUNDS` has `slate` (the default, `{h: 265, c: 0.004}`), `warm` (`{h: 75, c: 0.004}`) and `neutral` (chroma 0). Lightness stays the default's, so contrast holds on any ground.
- `{light: {bg, accent}, dark: {bg, accent}}`: your own grounds for each scheme, any colour. `schemesFor` derives the dark accent from the light one; to choose a specific dark accent, pass these explicit seeds: `{light: {bg: '#fbfbfd', accent: '#c8581f'}, dark: {bg: '#16171b', accent: '#f08a4b'}}`.
- `{bg, accent}`: one fixed scheme that ignores the reader's light or dark setting (a publisher's page, a sepia preset).
- `overrides`: replace any colour token, for example `{'--x3-accent-text': '#7a2e2e'}`. Overrides are checked like derived values; a failing one is kept and reported, or replaced with the nearest passing value when `fixOverrides: true`.

`themeCss(input, selector = ':root', options)` takes:

- `selector`: theme one part of the page, such as `'[data-publisher="midnight-press"]'`.
- `diff: true`: emit only what differs from the default theme (an accent change is a handful of lines; a `ground` change is `--x3-ground-hue` and `--x3-ground-chroma`).
- `ramps: true`: also emit the 11-step colour ramps as `--x3-ramp-<name>-<1..11>`.
- `icons`: an icon set name or list for the scope ([Icons](./?c=%2Ficons.md)).

The output also maps the status tokens it declares to system colours under `forced-colors: active` ([Status](./?c=%2Fstatus.md)), so a themed scope keeps them readable there. A meter's fills (`--x3-meter-ok`, `-high`, `-over`) are written as references to the accent's progress colour and the warning and attention text colours, so they follow a scope's own values and your overrides of those tokens. A chart's tokens work the same way: `--x3-chart-1`, `-3`, `-grid` and `-axis` name the accent's graphic colour, the muted ink, the hairline and the field boundary, and `--x3-chart-2` is a second hue (teal, or magenta when the accent is close to teal) solved for every surface ([Charts](./?c=%2Fchart.md)).

`@3sln/x3/theme/apps/storia`, `tomo`, `donki` and `plume` are ready-made diff sheets; each module's default export is the CSS text. tomo and plume are on the warm ground.

```css
/* a ground change, by hand: the neutrals read these two numbers */
:root { --x3-ground-hue: 75; --x3-ground-chroma: 0.004; }
```

## The report

`deriveTheme(input)` returns the tokens and a `report`: `pairs` (each checked pair with `pass`) and `warnings`, plain sentences to show whoever picked the colours. For paired seeds it returns `{scheme: 'light-dark', light, dark}`, each with its own report.

```js
deriveTheme({seeds: {bg: '#fbf7ee', accent: '#2a6f97'}, overrides: {'--x3-accent-text': '#e9b949'}}).report.warnings;
// ["Override fails: accent-text is 1.28:1 on surface-3 (floor 4.5). Nearest passing: oklch(48.4% 0.099 85.2)."]
```

## Recipe: build-time themes

Generate theme files in a build script and fail the build on contrast.

```js
import {writeFileSync} from 'node:fs';
import {themeCss, deriveTheme, schemesFor} from '@3sln/x3/theme';

const themes = {'tomo.css': {seeds: schemesFor('#c8581f')}};
for (const [file, input] of Object.entries(themes)) {
  const t = deriveTheme(input);
  const reports = t.scheme === 'light-dark' ? [t.light.report, t.dark.report] : [t.report];
  const fails = reports.flatMap(r => r.pairs.filter(p => !p.pass));
  if (fails.length) throw new Error(`${file}: ${fails.map(p => p.name).join(', ')}`);
  writeFileSync(`public/${file}`, themeCss(input));
}
```

## Gotchas

- The generator may move your accent fill so its label stays readable, and moves a mid-tone background to a lighter or darker one (`report.groundAdjusted`). Read the warnings.
- `--x3-ground-hue` and `--x3-ground-chroma` are read where the theme is declared (`:root`, or the theme's selector), like `--x3-contrast`; setting them on an element inside does nothing. Chroma above 0.006 is outside what the generator checks.
- Status colours have fixed hues (red, amber, green, cyan). Keep the accent well away from them, so a selection never reads as a warning or an error.
- After switching themes, call `ui.icons.refresh()` if `--x3-icons` changed, and re-read any colours your canvas code resolved.

---
title: Icons
summary: "<x3ui-icon key>, semantic keys, icon sets and the --x3-icons chain, pins, lazy shards, colour layers, licences."
tags: [core, icons]
slug: icons
---

# Icons

```html
<x3ui-icon key="play"></x3ui-icon>
<x3ui-icon key="delete" label="Delete" size="lg"></x3ui-icon>
```

| Attribute | Meaning |
|---|---|
| `key` | A **semantic** name (`delete`, not `trash-2`), so a set can be redrawn without touching apps |
| `label` | Present means `role="img"` and `aria-label`; absent means `aria-hidden` |
| `size` | `sm` 16, `md` 20, `lg` 24; otherwise `--x3-icon-size` (default `1.25em`) |

The host is an inline box aligned to the **cap height** (`vertical-align: calc((1cap - var(--x3-icon-size)) / 2)`), so it sits correctly in text of any size. The stroke is non-scaling (`--x3-icon-stroke`, 1.5px): one optical weight at every size. Big feature icons go in a tinted circle, not at 3x size. Icon-only buttons need an `aria-label` (see [Conventions](./?c=%2Fconventions.md)).

The icon owns a shadow root and clones its glyph nodes from a per-document cache (each glyph is parsed once), so it works at any shadow depth with no fetch and no cross-root `<use>`.

<deck-demo id="x3ui-icons" src="/demos/icons.js"></deck-demo>

## Colour and layers

Icons are styled with custom properties, which makes multi-colour icons easy.

| Property | Default | Paints |
|---|---|---|
| `--x3-icon-color` | `currentColor` | the base layer (strokes) |
| `--x3-icon-fill` | `none` | the **solid** layer: the icon's designed filled state |
| `--x3-icon-color-2` | `--x3-icon-color` | the **accent** layer (second colour) |
| `--x3-icon-fill-2` | `--x3-icon-fill` | fills on accent shapes |

Sets annotate glyph parts with the shared vocabulary `base`, `accent`, `solid`; anything unannotated renders in the base colour. Examples: a notification dot is accent plus solid; heart, star, bookmark and play are solid. `aria-pressed="true"` on a button with a role class (`x3-primary`, `x3-secondary`, `x3-quiet`, `x3-danger`) sets `--x3-icon-fill: currentColor`, giving a free outline-to-solid toggle; elsewhere set `--x3-icon-fill` yourself. Fill is opt-in per icon.

## Semantic keys

About 94 keys cover navigation (close, back, chevrons, more, menu, search, home), actions (add, remove, check, edit, delete, copy, share, download, settings, filter, undo), media (play, pause, skip, volume, mic, speed), content (book, bookmark, file, image, bold, quote, code), status (info, warning, error, success, lock, star, heart, bell), and people and system (user, users, light, dark, keyboard, command, calendar). If a design needs a glyph no key covers, **propose a new semantic key** rather than pinning: it then themes with every set. Register app-specific glyphs with `ui.icons.define(name, nodes | markup, layers?)` (an override that always wins).

An unknown key renders a distinct missing-glyph and warns once.

## Sets and the chain

A **set** maps semantic keys to its own glyphs (Material's `bell` is its `notifications`). Library components ask for semantic keys, so a partial set works.

```js
ui.icons.registerSet('brand', {
  metrics: {viewBox: '0 0 24 24', paint: 'stroke', strokeScale: 1.1, scale: 1, shift: 0, layers: ['base', 'accent', 'solid']},
  shards: {all: {keys: ['play', 'bookmark'], load: () => import('./brand-icons.js')}},
  catalogue: {'brand-mark': () => import('./brand/mark.js')},   // vendor names, for pins
});
import '@3sln/ui/icons/material';   // optional set: Material Symbols Rounded, registers as 'material'
```

Selection is CSS and inherits, so it is scopeable like any token:

```css
:root { --x3-icons: brand, material; }
.discover-card { --x3-icons: brand; }
```

Resolution, per key: `ui.icons.define` override, then each set in the chain in order, then **Lucide** (the built-in default, always last), then the error glyph. A set that has the key but has not loaded wins over a later ready one, so the icon stays pending rather than flashing a fallback. An unregistered set name in the chain is skipped with one warning.

Browsers fire no event when a custom property changes, so after a change to `--x3-icons` call `ui.icons.refresh(root?)` (shadow roots included). Registering a set or shard, or calling `define`, refreshes every live icon for you. The chain is read when an icon connects, and resolution is batched per frame: all queued icons have their `--x3-icons` read first and are then drawn, so 500 icons resolve in one flush (about 4 ms in Chromium and 16 to 21 ms in Firefox on a laptop) and never on the connecting call itself.

Set metrics are `viewBox`, `paint` (`stroke` or `fill`), `strokeScale`, `scale` and `shift` (optical adjustments), and `layers`.

## Pins

`<x3ui-icon key="material:notifications">` and `<x3ui-icon key="lucide:audio-lines">` select one exact vendor glyph from a set's catalogue (one module per icon behind a lazy index; the default catalogues hold the glyphs behind the semantic keys, by vendor name: `lucide:audio-lines` for the `waveform` key, `lucide:trash-2` for `delete`; Material adds a short list of extras). Import `@3sln/ui/icons/lucide/all` to open pins to every Lucide icon, at the cost of one tiny chunk per icon in your bundler output (2,490); the full Material catalogue (about 3,900 glyphs) is not shipped. A pin **bypasses the chain, overrides and theming** but still lazy-loads. An unknown vendor name or unregistered set shows the error state with `reason: 'unknown'` or `'unknown-set'`. Use pins sparingly, because they ignore themes.

## Loading: core plus shards

The runtime ships a small core (16 glyphs: close, back, more, more-vertical, the four chevrons, check, add, search, menu, help, error, warning, info; plus the missing glyph) and a manifest mapping the other 78 keys to group shards (nav, actions, media, content, status, system; 10 to 17 icons each, 0.6 to 0.9 kB gzipped). Shards load through static `import()` specifiers, so bundlers split them, with one fetch per shard.

- `ui.icons.status(name)` is synchronous: `ready`, `pending`, `error` or `unknown`.
- `ui.icons.preload(['play', 'pause'] | 'media')` resolves `{loaded, failed}` and never rejects.
- While loading, the icon keeps its box (no layout shift) and stays empty. It gets `:state(pending)` only after 100ms, so fast loads never flicker.
- Failure sets `:state(error)`, fires composed `x3ui-icon-error` with `{key, reason}` (`unknown` or `load`) and retries on the next connect or preload.
- `ui.icons.registerShard(id, {keys, load}, set)` extends a set.
- `el.retry()` forces another attempt.

### On the server

`ssr.iconSvg(key, {label, size, sets})` (`size` is a CSS length such as `'1rem'`, not `sm|md|lg`) returns an inline `<svg class="x3-icon">` and takes the chain explicitly (servers cannot read computed styles). Core glyphs render at once; for others `await ssr.loadIcons(keys, {sets})` first (a server imports shards freely). `ssr.iconPreloads(keys, {sets, base})` returns `<link rel="modulepreload">` tags for the shards (and pin modules) a page will hydrate; `base` is where the package's `src/icons/` is served.

## Build pipeline

The glyph data is generated from the pinned vendor packages (`lucide-static`, `@material-symbols/svg-400`, both exact devDependencies) by `bun run bake`, which also bakes the tokens: `packages/ui/scripts/icons-data.mjs` holds the semantic map for each set, the groups and the layer annotations, and `scripts/bake-icons.mjs` writes `src/icons/<set>/` (the set definition, one module per group, the catalogue) and `LICENSES/`. Everything generated is committed, and `bun run lint` runs `bake-icons.mjs --check` (also a test), which fails when a file differs from a fresh run or is no longer generated. To add a semantic key, add its mapping in both sets and a group entry, then bake.

## Sizes

Core adds about 4.8 kB gzipped for icons (registry, element, sheet, the 16 core glyphs and the manifest). Everything else is a separate chunk: a Lucide shard is 0.6 to 0.9 kB gzipped, the Lucide pin index 0.9 kB (loaded on the first `lucide:` pin only; the opt-in all-icons index is 18.6 kB), the Material entry 3 kB (manifest and pin index) and a Material shard 2 to 3.5 kB.

## Licences

Lucide (ISC) is the default; Material Symbols Rounded (Apache-2.0) is an optional set. Every bundled set ships its licence text and a notice of changes in `LICENSES/` (`lucide-ISC.txt`, `material-symbols-Apache-2.0.txt`, `NOTICE.txt`; included in the package `files`). The notice lists the changes: renamed to semantic keys, the optical scale transform, layer annotations; path data unmodified.

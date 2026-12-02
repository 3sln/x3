---
title: Icons
summary: "<x3ui-icon key> draws an icon by meaning; the --x3-icons property picks which icon sets draw it."
tags: [core, icons]
slug: icons
---

# Icons

`<x3ui-icon>` draws an icon by its meaning (`delete`, `play`), not by a vendor's glyph name. Which drawing you get depends on the icon sets chosen with the `--x3-icons` property, so you can restyle every icon without touching your markup. Lucide is the built-in default.

<deck-demo id="x3ui-icons" src="/demos/icons.js"></deck-demo>

```html
<x3ui-icon key="play"></x3ui-icon>
<x3ui-icon key="delete" label="Delete" size="lg"></x3ui-icon>
```

| Attribute | Meaning |
|---|---|
| `key` | A semantic key (`delete`, not `trash-2`), or a pin such as `lucide:audio-lines` (below) |
| `label` | When present, the icon is announced with this label (`role="img"`). When absent, it is hidden from screen readers |
| `size` | `sm` 16px, `md` 20px, `lg` 24px; otherwise `--x3-icon-size` (default `1.25em`) |

- The icon sits on the text's cap height, so it lines up in text of any size.
- Strokes keep one weight at every size (`--x3-icon-stroke`, 1.5px).
- For a big feature icon, put a normal-size icon in a tinted circle instead of scaling it up.
- Icon-only buttons need an `aria-label` on the button ([Conventions](./?c=%2Fconventions.md)).
- Icons work at any shadow depth.

## Colour and layers

| Property | Default | Paints |
|---|---|---|
| `--x3-icon-color` | `currentColor` | the base layer (strokes) |
| `--x3-icon-fill` | `none` | the solid layer: the icon's filled state |
| `--x3-icon-color-2` | `--x3-icon-color` | the accent layer (a second colour) |
| `--x3-icon-fill-2` | `--x3-icon-fill` | fills on accent shapes |

Glyph parts are marked `base`, `accent` or `solid`; unmarked parts use the base colour. A notification dot is accent and solid; heart, star, bookmark and play have a solid layer.

Fill is off until you turn it on. `aria-pressed="true"` on a button with a role class (`x3-primary`, `x3-secondary`, `x3-quiet`, `x3-danger`) sets `--x3-icon-fill: currentColor`, so a toggle goes from outline to solid by itself. Elsewhere, set `--x3-icon-fill` yourself.

## Semantic keys

About 94 keys cover:

- navigation: close, back, chevrons, more, menu, search, home
- actions: add, remove, check, edit, delete, copy, share, download, settings, filter, undo
- media: play, pause, skip, volume, mic, speed
- content: book, bookmark, file, image, bold, quote, code
- status: info, warning, error, success, lock, star, heart, bell
- people and system: user, users, light, dark, keyboard, command, calendar

If no key fits, propose a new semantic key rather than pinning, so it follows every set. For an app-specific glyph, use `ui.icons.define(name, nodes | markup, layers?)`; a defined icon always wins.

An unknown key shows a distinct missing-glyph icon and logs one warning.

## Icon sets and `--x3-icons`

A set maps semantic keys to its own drawings (Material's `bell` is its `notifications`). A set does not need to cover every key.

```js
ui.icons.registerSet('brand', {
  metrics: {viewBox: '0 0 24 24', paint: 'stroke', strokeScale: 1.1, scale: 1, shift: 0, layers: ['base', 'accent', 'solid']},
  shards: {all: {keys: ['play', 'bookmark'], load: () => import('./brand-icons.js')}},
  catalogue: {'brand-mark': () => import('./brand/mark.js')},   // vendor names, for pins
});
import '@3sln/ui/icons/material';   // optional set: Material Symbols Rounded, registers as 'material'
```

Set metrics: `viewBox`, `paint` (`stroke` or `fill`), `strokeScale`, `scale` and `shift` (optical adjustments), and `layers`.

Choose sets in CSS. `--x3-icons` inherits, so you can scope it:

```css
:root { --x3-icons: brand, material; }
.discover-card { --x3-icons: brand; }
```

For each key, the icon uses the first match in this order:

1. an icon from `ui.icons.define`
2. each set in `--x3-icons`, in order
3. Lucide
4. the missing-glyph icon

If a set has the key but has not loaded yet, the icon waits for it rather than showing a later set's drawing. An unregistered set name is skipped with one warning.

The chain is read when an icon connects. Browsers fire no event when a custom property changes, so after changing `--x3-icons` call `ui.icons.refresh(root?)` (it reaches shadow roots). Registering a set or shard, or calling `define`, refreshes live icons for you.

## Pins

A pin names one exact vendor glyph: `<x3ui-icon key="material:notifications">`, `<x3ui-icon key="lucide:audio-lines">`.

- A pin ignores `--x3-icons`, `define` overrides and themes. Use pins sparingly.
- By default you can pin the glyphs behind the semantic keys, by vendor name (`lucide:audio-lines` for `waveform`, `lucide:trash-2` for `delete`), plus a short list of Material extras.
- `import '@3sln/ui/icons/lucide/all'` makes every Lucide icon pinnable (about 2,490; each is its own small chunk in your bundle). The full Material catalogue is not included.
- An unknown vendor name or set shows the error state with `reason: 'unknown'` or `'unknown-set'`.

## Loading

The 16 most common icons load with the library: close, back, more, more-vertical, the four chevrons, check, add, search, menu, help, error, warning, info. The other keys load on demand in small groups (nav, actions, media, content, status, system), one fetch per group. Bundlers split these automatically.

- While loading, the icon keeps its size and stays empty. After 100ms it gets `:state(pending)`, so fast loads never flicker.
- On failure it gets `:state(error)`, fires `x3ui-icon-error` (composed) with `{key, reason}` (`unknown` or `load`), and tries again on the next connect or preload.

| API | Does |
|---|---|
| `ui.icons.status(name)` | Returns `ready`, `pending`, `error` or `unknown`, synchronously |
| `ui.icons.preload(['play', 'pause'] \| 'media')` | Loads keys or a group; resolves `{loaded, failed}`, never rejects |
| `ui.icons.registerShard(id, {keys, load}, set)` | Adds a lazily loaded group of glyphs to a set |
| `ui.icons.refresh(root?)` | Re-reads `--x3-icons` and redraws |
| `ui.icons.define(name, nodes \| markup, layers?)` | Registers an app glyph that always wins |
| `el.retry()` | Retries a failed icon |

## On the server

- `ssr.iconSvg(key, {label, size, sets})` returns an inline `<svg class="x3-icon">`. `size` is a CSS length such as `'1rem'`. Pass the set chain in `sets`, since a server cannot read CSS.
- The 16 core icons render immediately. For others, `await ssr.loadIcons(keys, {sets})` first.
- `ssr.iconPreloads(keys, {sets, base})` returns `<link rel="modulepreload">` tags for the groups and pins a page will need. `base` is the URL where the package's `src/icons/` is served.

## Licences

Lucide (ISC) is the default set; Material Symbols Rounded (Apache-2.0) is optional. The package includes their licence texts and a notice of changes in `LICENSES/` (`lucide-ISC.txt`, `material-symbols-Apache-2.0.txt`, `NOTICE.txt`). Changes: glyphs renamed to semantic keys, an optical scale adjustment and layer markings; path data is unmodified.

See also: [Conventions](./?c=%2Fconventions.md), [Theming](./?c=%2Ftheming.md), [Install and styling](./?c=%2Finstall.md).

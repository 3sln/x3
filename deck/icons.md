---
title: Icons
summary: "<x3-icon key> draws an icon by meaning; the --x3-icons property picks which icon sets draw it."
tags: [core]
slug: icons
---

# Icons

`<x3-icon>` draws an icon by its meaning (`delete`, `play`), not by a vendor's glyph name. The `--x3-icons` CSS property picks which icon set draws it; Lucide is the default.

<deck-demo id="x3-icons" src="/demos/icons.js"></deck-demo>

```html
<button class="x3-quiet" aria-label="Delete"><x3-icon key="delete"></x3-icon></button>
<x3-icon key="warning" label="Warning" size="lg"></x3-icon>
```

## Attributes and properties

- `key`: a semantic key, or a pin such as `lucide:audio-lines` (below).
- `label`: announces the icon with this text. Without it the icon is hidden from screen readers, so an icon-only button needs its own `aria-label`.
- `size`: `sm`, `md` or `lg`; otherwise `--x3-icon-size` (default `1.25em`).
- `--x3-icon-color` paints the strokes; `--x3-icon-fill` turns on the solid layer (a filled heart or star); `--x3-icon-color-2` and `--x3-icon-fill-2` colour the accent layer (a notification dot).

A pressed toggle fills by itself: `aria-pressed="true"` on a button with a role class (`x3-primary`, `x3-secondary`, `x3-quiet`, `x3-danger`) sets `--x3-icon-fill: currentColor`.

## Keys

About 100 semantic keys cover navigation, actions, media, content, status and system; `ui.icons.names` lists them. An unknown key draws a distinct missing-glyph icon, and with `install(document, {dev: true})` logs a warning. For an app-specific glyph, `ui.icons.define(name, markup)`; a defined icon always wins.

## Icon sets

```js
import '@3sln/x3/icons/material';   // registers the set 'material' (Material Symbols Rounded)
```

```css
:root { --x3-icons: material; }
.discover-card { --x3-icons: brand, material; }   /* first set that has the key wins, then Lucide */
```

Register your own set with `ui.icons.registerSet(name, {metrics, shards})`; a set only needs the keys it draws differently. `themeCss(..., {icons})` can set the chain as part of a theme ([Theming](./?c=%2Ftheming.md)).

A pin names one exact vendor glyph and ignores the chain: `<x3-icon key="material:notifications">`. `import '@3sln/x3/icons/lucide/all'` makes every Lucide icon pinnable.

## Loading

The most common icons ship with the library; the rest load on first use in small groups. An icon takes its final size before its glyph arrives, and before the element itself is defined (a server-rendered page, a script still loading), so text beside it never moves. A failed one gets `:state(error)` and fires `x3-icon-error`.

To have a view's icons drawn on its first frame, preload the keys it shows before you switch to it:

```js
await ui.icons.preload(['back', 'key', 'delete']); // resolves once their groups have loaded
showSettings();
```

On the server, `ssr.iconSvg(key, {label, size, sets})` returns an inline `<svg>`; `await ssr.loadIcons(keys, {sets})` first for icons outside the core set. Pass the set chain in `sets`, since a server cannot read CSS. `ssr.iconData(keys, {sets})` puts those glyphs in the page as JSON, so script on the page draws them without loading their groups again ([Server-rendered pages](./?c=%2Fserver-pages.md)).

## Gotchas

Browsers fire no event when a custom property changes. After changing `--x3-icons` at runtime, call `ui.icons.refresh(root?)`.

Lucide is ISC and Material Symbols Apache-2.0; the licence texts are in the package's `LICENSES/`.

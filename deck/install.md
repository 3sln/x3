---
title: Install and styling
summary: "install(document) returns a styling package; sheets, cascade layers, shadow-root rules and SSR."
tags: [core, install, css]
slug: install
---

# Install and styling

`@3sln/ui` ships no CSS files. It ships a factory: `install(document)` registers the top-level things through JS and returns a **package** of constructed stylesheets and services.

```js
import {install} from '@3sln/ui';

const ui = install(document, {
  fonts: [],        // [{family, src, descriptors}] -> FontFace, added to document.fonts
  elements: true,   // false: register no custom elements (sheets only)
  tooltips: true,   // the derived tooltip controller
  norm: true,       // false: do not adopt the normalise sheet (script-tag embeds)
  nonce: undefined, // CSP nonce for the <style data-x3ui-order> it inserts
  app: 'app',       // the app id every saved state is keyed by (below)
});
```

**One app id.** `app` is read once, as `ui.app` (default `'app'`), and everything @3sln/ui saves for the app is keyed by it: the nook frame's preferences (its `app` attribute overrides, for a page that hosts two apps), `ui.keymap.load()` (its argument overrides) and quick pick recents. Give each app its own id; apps that share an origin and an id share their saved state.

Saved state follows one `localStorage` key scheme, versioned in the key and in the record (a record from another version reads as "nothing stored": no migration):

| Key | Holds |
|---|---|
| `x3ui:v1:shared:<what>` | what belongs to the person in every 3sln app on this origin (`nook`: hand, swipe sensitivity, vibration, hold hints; `scheme`: light or dark, read by `ssr.prepaint()`) |
| `x3ui:v1:app:<app>:<what>` | one app's state: `nook` (on or off, the button, the first-run hint), `keys` (shortcut remaps), `pick:<key>` (recents) |

There are no theme options: a theme is the app's own sheet ([Theming](./?c=%2Ftheming.md)).

<deck-demo id="x3ui-install" src="/demos/install.js"></deck-demo>

## The package

| Member | What it is |
|---|---|
| `ui.css` | Constructed sheets: `{norm, base, anim}` plus one per registered component (`icon`, `popover`, `menu`, `tooltip`; compositions add their own). The token sheet is adopted internally and not exposed. Dialog styles live in `base` |
| `` ui.sheet`...` `` | Tagged template building an app sheet in **this document's realm** |
| `ui.app` | The app id saved state is keyed by (`install(document, {app})`, default `'app'`) |
| `ui.motion` | Named keyframes, timing and playback ([Motion](./?c=%2Fmotion.md)) |
| `ui.context`, `ui.gesture`, `ui.i18n` | Context flags and when-clauses ([Context](./?c=%2Fcontext.md)), pointer ownership ([Gesture](./?c=%2Fgesture.md)), the translation chain ([i18n](./?c=%2Fi18n.md)) |
| `ui.overlayInset(px)` | Reserve space under floating bottom chrome (`--x3-overlay-inset-bottom`) |
| `ui.dispose()` | Stops this document's trackers and removes the adopted sheets (tests, teardown) |
| `ui.icons` | Icon registry ([Icons](./?c=%2Ficons.md)) |
| `ui.layers` | Open-overlay stack: `depth, top, all, modal, topModal, blocking, contains(node), isSurface(node), push(el, {modal, passive, container, surface}), remove(el), observe(shadowRoot)`, plus a `change` event ([Place and layers](./?c=%2Fplace-layers.md)) |
| `ui.keys`, `ui.commands` | Key binding registry ([Keys](./?c=%2Fkeys.md)); command registry ([Commands](./?c=%2Fcommands.md)) |
| `ui.place(el, anchorOrPoint, opts)` | Viewport-aware placement; returns `{side, x, y, maxInline, maxBlock, flipped}`, or `null` when the anchor is gone or hidden |
| `ui.dialog(dialogEl, {presentation})` | Enhances a native `<dialog>`; `show()` resolves with its return value |
| `ui.confirm(...)`, `ui.contextMenu(...)` | Helpers (`contextMenu` returns a disposer and supports delegation with `for: '.row'`) |
| `ui.tooltips` | The tooltip controller (`hide()`); absent with `tooltips: false` or `elements: false` ([Tooltips](./?c=%2Ftooltip.md)) |
| `ui.env()`, `ui.breakpoints` | `{touch, hover, compact, expanded, reducedMotion}`; `{compact: 640, expanded: 1024}` |

`norm` is the Tailwind-preflight-like reset (with Tailwind's default font stacks). `base` styles native elements and the `.x3-*` role classes (`.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger`, `.x3-round`, `.x3-link`, `.x3-prose`, `.x3-anchored`, `.x3-tone-danger`, `.x3-sr-only`) and declares the density-derived sizes on every element and shadow host. `anim` holds the compiled motion keyframes.

`` ui.sheet`...` `` keeps the template's raw text, so CSS escapes such as `content: "\201C"` survive, and interpolations are inserted as plain strings.

### Registration seams

Modules that ship later plug into `install()` instead of being imported by it, so core stays light and import order never matters. Registrations made after a document is installed reach it too.

| Call | Effect |
|---|---|
| `registerSheet(name, css)` | `ui.css[name]`, unlayered, opening with the layer order |
| `registerElements((ui, win) => ...)` | Runs per install with that window (define elements from `win.HTMLElement`); skipped when `elements: false` |
| `registerService(name, (ui, options) => api)` | `ui[name] = api`; an `api.dispose()` runs with `ui.dispose()` |

## What install does

1. Finds or creates the window-level registry (`window[Symbol.for('@3sln/ui')]`). If this document already has a package, from this copy or another, it is returned (the first call's options win).
2. Registers the typed properties (`@property`), tolerating duplicates. The token sheet also declares their initial values, so a server-rendered page that JS has not reached yet still has its radii and densities.
3. Pins the layer order: prepends `<style data-x3ui-order>@layer x3.norm, x3.tokens, x3.base;</style>` to `<head>` unless present.
4. Builds and adopts `norm`, the token sheet, `base` and `anim` into the document; exposes the rest as `ui.css`.
5. Adds fonts (document level only: `@font-face` inside shadow roots is ignored by browsers).
6. Starts the icon service (`ui.icons`, a registered service, [Icons](./?c=%2Ficons.md)). There is no sprite: each `<x3ui-icon>` clones its glyph from a per-document parsed cache, so nothing is added to the page.
7. Starts the viewport provider: `--x3-keyboard-inset`, `--x3-vv-height`.
8. Starts layers, context, motion and (as a registered service) keys. There is no invoker tracker: a popover reads its invoker from the `beforetoggle` event's `source`, so invokers inside shadow roots anchor correctly.
9. Defines the custom elements from **this window's** `HTMLElement`, skipping names already defined.
10. Starts the tooltip controller, a registered service (delegated listeners that pierce shadow roots), unless `tooltips: false` or `elements: false`.

Services such as keys, tooltips and the viewport writer are side effects of `install()`: that is what makes one shared instance useful. Each attaches lazily where it can (keys touch no listener until the first `bind()`).

## One instance per window

`install(doc)` is idempotent per `Document` and keeps **one instance per window**. If an app and a library such as nook each load a copy of `@3sln/ui`, the second delegates to the first: same API, same package, one sheet set, one key registry, one key handler run per keypress. Libraries must still not bundle their own copy; depend on `@3sln/ui` and call `install(document)`.

**Multiple documents (iframes).** A constructed sheet can only be adopted by the document that built it, and element classes must extend the target realm's `HTMLElement`. So call `install(iframe.contentDocument)`; each document gets its own package.

## Cascade layers

All x3 sheets are layered: `x3.norm, x3.tokens, x3.base`. Every sheet opens with the full order statement, and the order is also pinned first in `<head>`. **App CSS always wins**, layered or not, because unlayered CSS beats any layer and app layers declared after x3's come later. No `!important` is needed to override x3.

## Shadow roots: choose sheets explicitly

There is no adopt helper. A shadow root lists the sheets it needs:

```js
root.adoptedStyleSheets = [ui.css.norm, ui.css.base, viewSheet];
```

1. **x3 sheets first, app sheets after.** Layer order is per tree scope (the `<head>` pin does not reach into a shadow root), but each x3 sheet carries the full order statement, so any subset orders correctly and your sheet still wins.
2. **Tokens are never adopted into shadow roots.** Custom properties inherit through shadow boundaries; `color-scheme`, `--x3-density` and `--x3-contrast` do too.
3. **Add `ui.css.anim` only if the root's CSS names an x3 animation** (`animation: x3-enter ...`), since engines differ on cross-scope `@keyframes` lookup. WAAPI use (`el.animate(ui.motion.enter, ...)`) needs no sheet.

With dodo, `ui.sheet` is the counterpart of dodo's `css`: `reconcileShadow(this, view, [ui.css.base, ui.css.menu, styles])`.

## Hosts position, inner parts paint

For a host element, document rules beat `:host` rules regardless of specificity or layer. A normalise rule like `* { padding: 0 }` would silently zero a component host's padding. So **component hosts carry only positioning; surfaces (background, padding, shadow) live on an inner part** (`part="surface"`). This is an authoring rule for this repo and for nook.

## SSR and no-JS

```js
import {ssr} from '@3sln/ui/ssr';        // pure strings, no DOM
import {themeCss} from '@3sln/ui/theme';

`<head>${ssr.head({nonce, schemeKey: true})}
   <style nonce="${nonce}">${themeCss({seeds})}</style></head>
 <button class="x3-primary">${ssr.iconSvg('play')} Listen</button>`
```

- `ssr.head({nonce, schemeKey})` emits the order `<style data-x3ui-order>` first, then `<style data-x3ui>` with `ssr.styleText()` (norm, default tokens, base, anim: the same source strings the constructed sheets are built from), then an optional pre-paint script that applies a stored `color-scheme` before first paint. Each tag carries the nonce. `ssr.orderStyle()` and `ssr.prepaint(key)` are the parts.
- The scheme is the app's to store: write `'light'` or `'dark'` to `localStorage` (remove the key to follow the system). `schemeKey: true` (and `ssr.prepaint()` with no key) read `x3ui:v1:shared:scheme` (exported as `SCHEME_KEY`), the person's choice across 3sln apps on the origin; an app that keeps its own choice passes `x3ui:v1:app:<app>:scheme`.
- Whatever the server sent stays. `install()` leaves `<style data-x3ui>` and the theme style in place and adopts only `anim`, so hydration cannot change the cascade or cause a flash.
- Icon helpers (`ssr.iconSvg`, `ssr.iconPreloads`) arrive with [Icons](./?c=%2Ficons.md).
- **Without JS**, native `<dialog>` and `[popover]` open through `popovertarget`/`commandfor` invokers with light dismiss and Escape. They are centred by default; a popover with class `x3-anchored` is anchored to its invoker with CSS anchor positioning where supported (Chromium, Safari 26) and stays centred elsewhere.
- Embeds that are an iframe can leave `norm` on; script-tag embeds that share a host page use `install(document, {norm: false})`.

Related: [Conventions](./?c=%2Fconventions.md), [Tokens](./?c=%2Ftokens.md).

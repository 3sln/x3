---
title: Install and styling
summary: "Call install(document) to set up @3sln/ui; it returns the stylesheets and services your app uses, and works with shadow roots, iframes and server rendering."
tags: [core, guide]
slug: install
---

# Install and styling

`@3sln/ui` ships no CSS files. Call `install(document)` once at startup. It styles the document, defines core's custom elements, starts core's services, and returns the **`ui` object** with the stylesheets and services your app uses.

```js
import {install} from '@3sln/ui';

const ui = install(document, {app: 'notes'});   // the usual call; every option below is optional
```

The options with their defaults:

```js
install(document, {
  fonts: [],        // [{family, src, descriptors}] -> FontFace, added to document.fonts
  elements: true,   // false: register no custom elements (sheets only)
  tooltips: true,   // the tooltip controller
  norm: true,       // false: do not adopt the normalise sheet (script-tag embeds)
  nonce: undefined, // CSP nonce for the <style data-x3ui-order> it inserts
  app: 'app',       // the id all saved state is keyed by (give each app its own)
  input: undefined, // 'touch': the document behaves as touch whatever pointer it has (a phone demo, a kiosk)
});
```

There are no theme options: a theme is your own stylesheet ([Theming](./?c=%2Ftheming.md)).

<deck-demo id="x3ui-install" src="/demos/install.js"></deck-demo>

## App id and saved state

`app` becomes `ui.app`. Everything @3sln/ui saves for your app is keyed by it: [preferences](./?c=%2Fpreferences.md) in the built-in local store (nook's options among them), the [keymap](./?c=%2Fkeymap.md) driver's `load()` (its argument overrides it), the feedback draft and quick pick recents. Give each app its own id. Apps on the same origin with the same id share saved state.

Saved state lives in `localStorage` under `x3ui:v1:app:<app>:<what>`. Every key belongs to one app:

| `<what>` | Holds |
|---|---|
| `preferences:<id>` | one preference in the built-in local store, as JSON (nook's options are `preferences:nook.*`) |
| `keys` | shortcut remaps (the keymap's saved layer) |
| `pick:<key>` | quick pick recents |
| `scheme` | `light` or `dark`, written by your app and read by `ssr.prepaint(app)` |

The [feedback](./?c=%2Ffeedback.md) draft lives in IndexedDB under `x3ui:v1:app:<app>:feedback`. A record saved under a different version reads as nothing stored.

## The `ui` object

| Member | What it is |
|---|---|
| `ui.css` | Constructed sheets: `norm`, `base`, `anim`, plus one per core component (`icon`, `popover`, `tooltip`). `ui.css.shadow` is `[norm, base]`, what every shadow root adopts first. A composition's sheets are on its driver's `css`. Dialog and menu item styles are in `base`. Tokens are adopted for you and not exposed |
| `` ui.sheet`...` `` | Tagged template that builds a stylesheet for this document |
| `ui.app` | The app id |
| `ui.motion` | Named keyframes, timing and playback ([Motion](./?c=%2Fmotion.md)) |
| `ui.gesture`, `ui.i18n` | Pointer ownership ([Gesture](./?c=%2Fgesture.md)), translations ([i18n](./?c=%2Fi18n.md)) |
| `ui.overlayInset(px)` | Reserve space under floating bottom chrome (`--x3-overlay-inset-bottom`) |
| `ui.dispose()` | Stop this document's services and remove the adopted sheets (tests, teardown) |
| `ui.icons` | Icon registry ([Icons](./?c=%2Ficons.md)) |
| `ui.layers` | Open-overlay stack: `depth, top, all, modal, topModal, blocking, contains(node), isSurface(node), push(el, {modal, passive, container, surface}), remove(el), observe(shadowRoot)`, plus a `change` event ([Place and layers](./?c=%2Fplace-layers.md)) |
| `ui.place(el, anchorOrPoint, opts)` | Viewport-aware placement; returns `{side, x, y, maxInline, maxBlock, flipped}`, or `null` when the anchor is gone or hidden |
| `ui.dialog(dialogEl, {presentation})` | Enhances a native `<dialog>`; `show()` resolves with its return value |
| `ui.confirm(...)`, `ui.acknowledge(id, ...)`, `ui.contextMenu(...)` | Helpers ([Dialog and confirm](./?c=%2Fdialog.md)). `contextMenu` returns a disposer and supports delegation with `for: '.row'` |
| `ui.tooltips` | The tooltip controller (`hide()`); absent with `tooltips: false` or `elements: false` ([Tooltips](./?c=%2Ftooltip.md)) |
| `ui.env()`, `ui.breakpoints` | `{touch, hover, compact, expanded, reducedMotion}`; `{compact: 640, expanded: 1024}` |
| `ui.mq(query)` | `matchMedia` for the input queries (`pointer`, `any-pointer`, `hover`): with `input: 'touch'` they answer for a finger. Components ask this, not `matchMedia` |

The sheets:

- `norm`: a reset similar to Tailwind's preflight, with Tailwind's font stacks.
- `base`: styles native elements and the `.x3-*` classes (`.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger`, `.x3-plain`, `.x3-round`, `.x3-link`, `.x3-prose`, `.x3-anchored`, `.x3-tone-danger`, `.x3-sr-only`, `.x3-pressing`, `.x3-lock`), and the density sizes on every element and shadow host.
- `anim`: the motion keyframes.

`` ui.sheet`...` `` keeps the raw template text, so CSS escapes such as `content: "\201C"` survive. Interpolated values are inserted as plain strings.

## What install sets up

- Inserts `<style data-x3ui-order>@layer x3.norm, x3.tokens, x3.base;</style>` at the start of `<head>` (unless present).
- Adopts `norm`, the default tokens, `base` and `anim` into the document.
- Adds the `x3-lock` class to `<html>` while a modal dialog or a bottom sheet is open, so the page behind it does not scroll.
- Adds your fonts to `document.fonts`. Fonts work at document level only; browsers ignore `@font-face` inside shadow roots.
- Writes `--x3-keyboard-inset` and `--x3-vv-height` as the viewport changes.
- Starts icons, layers, motion and (unless turned off) tooltips. Tooltips show `aria-keyshortcuts` formatted for the platform without any key-bindings driver.
- Defines the custom elements from this window's `HTMLElement`, skipping names already defined.

### One instance per window

`install(document)` is idempotent: calling it again for the same document returns the same `ui` object, and the first call's options apply. If an app and a library each load a copy of `@3sln/ui`, the second copy uses the first: one set of sheets and one `ui` object per document. Libraries should depend on `@3sln/ui` and call `install(document)`, not bundle their own copy.

### Iframes

A constructed sheet only works in the document that built it, and elements must extend that window's `HTMLElement`. Call `install(iframe.contentDocument)`; each document gets its own `ui` object.

### The registries and compositions

`install()` also sets up the registries: `ui.flags` ([app context flags](./?c=%2Fapp-context-flags.md)), `ui.bindings` ([key bindings](./?c=%2Fkey-bindings.md)), `ui.commands` ([commands](./?c=%2Fcommands.md)) and `ui.prefs` ([preferences](./?c=%2Fpreferences.md)).

```js
import {install, memoryStore} from '@3sln/ui';

const ui = install(document, {
  bindings: {platform, layout},                                   // optional: the keyboard
  prefs: {stores: local => ({local, session: memoryStore()}), scope: 'local'},   // optional: more preference stores
});
ui.commands.register({name: 'doc.save', label: 'Save', keys: ['Mod+S'], run: save});
```

`ui.prefs.configure({stores, scope, link})` changes the stores later.

Each composition (`@3sln/ui/toast`, `@3sln/ui/nook`, …) has its own `install(ui, options)` and uses `ui.commands`, `ui.bindings`, `ui.flags` and `ui.prefs` itself (`commandPalette.install(ui)`). Every install returns a driver with its API, its sheets in `css` and `dispose()`. The [Overview](./?c=%2Foverview.md) lists each module and its options. A driver's install defines its own elements even with `elements: false`.

## Cascade layers

All x3 sheets are in the layers `x3.norm, x3.tokens, x3.base`. Your CSS always wins, layered or not: unlayered CSS beats any layer, and your layers come after x3's.

## Shadow roots

List the sheets each shadow root needs:

```js
root.adoptedStyleSheets = [...ui.css.shadow, viewSheet]; // the reset and base, then yours
```

- Put x3 sheets first and your sheets after. Each x3 sheet carries the layer order, so any subset orders correctly.
- Do not adopt tokens. Custom properties inherit into shadow roots, and so do `color-scheme`, `--x3-density` and `--x3-contrast`.
- Add `ui.css.anim` only if the root's CSS names an x3 animation (`animation: x3-enter ...`). `el.animate(ui.motion.enter, ...)` needs no sheet.

With [dodo's scoped styling](https://github.com/3sln/dodo/blob/main/deck/style.md), pass `ui.css.*` sheets beside your own:

```js
import {p} from '@3sln/dodo';
import {css, scoped, reconcileShadow} from '@3sln/dodo/style';

const styles = css`p { margin: 0; }`;
scoped({styleSheets: [ui.css.norm, ui.css.base, styles]}, p('Inside a shadow root'));  // in a dodo tree
reconcileShadow(hostEl, [p('Hello')], [ui.css.base, styles]);                          // into an element you own
```

### Hosts position, inner parts paint

Document rules beat `:host` rules, whatever the specificity or layer, so a reset like `* { padding: 0 }` would zero a component host's padding. Give component hosts positioning only. Put background, padding and shadow on an inner part (`part="surface"`).

## Server rendering and no-JS

```js
import {ssr} from '@3sln/ui/ssr';        // strings only, no DOM
import {themeCss} from '@3sln/ui/theme';

`<head>${ssr.head({nonce, app: 'tomo'})}
   <style nonce="${nonce}">${themeCss({seeds})}</style></head>
 <button class="x3-primary">${ssr.iconSvg('play')} Listen</button>`
```

- `ssr.head({nonce, app})` emits the layer order style, then `<style data-x3ui>` with `ssr.styleText()` (norm, default tokens, base, anim). With `app`, it adds a script that applies the app's stored `color-scheme` before first paint. Each tag carries the nonce. `ssr.orderStyle()` and `ssr.prepaint(app)` give you the parts. Pass the same `app` id as `install()`.
- Your app stores the scheme: write `'light'` or `'dark'` to `localStorage` under `schemeKey(app)` (`x3ui:v1:app:<app>:scheme`, exported from `@3sln/ui/ssr`), or remove the key to follow the system.
- `install()` keeps the server's `<style data-x3ui>` and theme style and adopts only `anim`, so the page does not flash on hydration.
- Icons on the server: `ssr.iconSvg`, `ssr.iconPreloads` ([Icons](./?c=%2Ficons.md)).
- **Without JS**, native `<dialog>` and `[popover]` open with `popovertarget` / `commandfor` invokers, with light dismiss and Escape. They are centred; a popover with class `x3-anchored` is anchored to its invoker where CSS anchor positioning is supported (Chromium, Safari 26) and centred elsewhere.
- Embeds in an iframe can keep `norm`. Script-tag embeds that share a host page should use `install(document, {norm: false})`.

See also: [Conventions](./?c=%2Fconventions.md), [Tokens](./?c=%2Ftokens.md), [Theming](./?c=%2Ftheming.md).

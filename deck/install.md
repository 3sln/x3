---
title: Install
summary: "Call install(document) once: it styles the page, defines the elements, sets up the registries and returns the ui object."
tags: [guide]
slug: install
---

# Install

x3 ships no CSS files. Call `install(document)` once at startup: it styles the document, defines the custom elements, starts the services and the registries, and returns the **`ui` object** everything else uses.

<deck-demo id="x3-install" src="/demos/install.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import {install as palette} from '@3sln/x3/command-palette';

const ui = install(document, {app: 'notes'});

ui.commands.register({name: 'note.save', label: 'Save', keys: ['Mod+S'], run: () => save()});
palette(ui);   // Mod+K now lists Save, with its shortcut
```

Calling `install(document)` again returns the same `ui`. Each composition is the same shape: import it, call its `install(ui, options)`, and it returns a driver with its API and `dispose()`.

## Options people set

- `app`: the id everything x3 saves is keyed by (preferences, shortcut remaps, recents, the feedback draft), in `localStorage` under `x3:v1:app:<app>:…`. Give each app its own.
- `fonts`: `[{family, src, descriptors}]`, added to `document.fonts`. Fonts work only at document level, not inside shadow roots.
- `prefs: {stores, scope}`: more places to keep preferences than the built-in local store ([Preferences](./?c=%2Fpreferences.md)).
- `input: 'touch'`: the page behaves as touch whatever pointer it has, for a phone demo or a kiosk ([Mobile vs desktop](./?c=%2Fmobile-desktop.md)).
- `norm: false`: skip the reset, for a script-tag embed that shares its host page. `nonce` for a strict CSP.
- `dev: true`: console warnings for mistakes that don't break anything: a flag nothing defines, sets or tracks, an unknown icon key or icon set, a shortcut that can't be parsed or that the browser takes first, a second nook frame, a composition installed again with other options. Turn it on in development and tests; `ui.dev` reads it. Wrong arguments to `register`, `bind`, `define` and the other registry calls throw whether or not it is on.

There are no theme options: a theme is your own stylesheet ([Theming](./?c=%2Ftheming.md)).

## The `ui` object

`ui.css` holds the constructed stylesheets (`ui.css.shadow` is what a shadow root adopts first), and `` ui.sheet`…` `` builds one of your own. Beside them are the core services: `ui.commands`, `ui.bindings`, `ui.flags` ([Commands](./?c=%2Fcommands.md)), `ui.prefs`, `ui.dialog`, `ui.confirm`, `ui.acknowledge` ([Dialog](./?c=%2Fdialog.md)), `ui.place` and `ui.layers` ([Place and layers](./?c=%2Fplace-layers.md)), `ui.motion`, `ui.gesture`, `ui.i18n`, `ui.icons`, and `ui.env()` for the device's input and width.

`base` styles native elements and the button roles `.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-plain` and `.x3-danger`, plus `.x3-link`, `.x3-prose` and `.x3-sr-only`. x3's sheets are in the cascade layers `x3.norm, x3.tokens, x3.base`, so your CSS wins, with two exceptions: `[hidden]` always hides (with or without `norm`), and a link with a role class keeps its role's colour over an app's `a {color}` rule. Recolour a role through `--x3-role-fg`.

## Shadow roots

Shadow roots don't inherit document styles. Adopt x3's sheets first, then yours:

```js
root.adoptedStyleSheets = [...ui.css.shadow, ui.sheet`.card { padding: var(--x3-space-4); }`];
```

Tokens inherit, so don't adopt them. Add `ui.css.anim` only if the root's CSS names an `x3-*` animation.

A host element should only position itself; put background, padding and shadow on an inner part. Document rules beat `:host` rules, so a page reset would otherwise reach the host.

## Building a library on x3

A library's elements find the app's `ui` from themselves, and share one sheet per component:

```js
import {uiOf} from '@3sln/x3';

class MyCard extends HTMLElement {
  connectedCallback() {
    const ui = uiOf(this);   // the ui installed for this element's document, or null before install
    if (!ui) return;
    this.shadowRoot.adoptedStyleSheets = [...ui.css.shadow, ui.componentSheet(CARD_CSS)];
  }
}
```

- `uiOf(node)`: the `ui` for an element's document (from inside a shadow root too) or for a document.
- `ui.componentSheet(css)`: one shared sheet per text, opening with x3's layer order, so it ranks correctly in whatever order a root adopts sheets. Don't change it; use `` ui.sheet`…` `` for a sheet you edit.
- Library strings: `ui.i18n.addLoader(scope, catalogues)` ([i18n](./?c=%2Fi18n.md)).

## Server rendering

```js
import {ssr} from '@3sln/x3/ssr';

const head = ssr.head({nonce, app: 'tomo'});   // styles, and the stored colour scheme before first paint
await ssr.loadIcons(['play']);                 // icons outside the core set load first
const play = ssr.iconSvg('play');
```

`install(document)` keeps the server's styles, so the page doesn't flash on hydration. Without JavaScript, native `<dialog>` and `[popover]` still open from `popovertarget` and `commandfor` invokers. For the form helpers, the app's theme in the same stylesheet and the page kit, see [Server-rendered pages](./?c=%2Fserver-pages.md).

## Gotchas

- **Iframes** need their own `install(iframe.contentDocument)`: a stylesheet and an element class work only in the window that made them.
- **One copy per window.** If an app and a library each bundle `@3sln/x3`, the second uses the first's `ui`. Libraries depend on `@3sln/x3` and call `install(document)`.
- `ui.dispose()` doesn't dispose compositions: call each driver's `dispose()` when tearing down.
- **Tests in web-test-runner.** Resolve `@3sln/x3` with `nodeResolve: true` rather than an import map, and install with `dev: true`. Firefox ignores an import map that comes after a module script, so if your setup needs one, put it in `testRunnerHtml` before the test framework's script.

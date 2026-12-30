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
- `sheets`: the sheets the page itself gets, default `SHEETS` (all of core's, below). Leave out `norm` for a script-tag embed that shares its host page: `sheets: SHEETS.filter(s => s !== norm)`. `nonce` for a strict CSP.
- `dev: true`: console warnings for mistakes that don't break anything: a flag nothing defines, sets or tracks, an unknown icon key or icon set, a shortcut that can't be parsed or that the browser takes first, a second nook frame, a composition installed again with other options. Turn it on in development and tests; `ui.dev` reads it. Wrong arguments to `register`, `bind`, `define` and the other registry calls throw whether or not it is on.

There are no theme options: a theme is your own stylesheet ([Theming](./?c=%2Ftheming.md)).

## The `ui` object

The core services: `ui.commands`, `ui.bindings`, `ui.flags` ([Commands](./?c=%2Fcommands.md)), `ui.prefs`, `ui.dialog`, `ui.confirm`, `ui.acknowledge` ([Dialog](./?c=%2Fdialog.md)), `ui.place` and `ui.layers` ([Place and layers](./?c=%2Fplace-layers.md)), `ui.motion`, `ui.gesture`, `ui.i18n`, `ui.icons`, and `ui.env()` for the device's input and width. Stylesheets are not on `ui`: they are sheets you import.

## Sheets

A sheet is a function of where it goes. `sheet` makes one; calling it with a Document, a ShadowRoot or an Element gives the copy for that node's document (made the first time, the same object after that). A constructed stylesheet only works in the document it was built for, so an iframe or a second document gets its own copy. Anything else, or no argument, throws.

```js
import {sheet} from '@3sln/x3';

const card = sheet`.card { padding: var(--x3-space-4); }`;   // or sheet(text)
root.adoptedStyleSheets = [card(root)];
card.css;                  // the full text, for a server or a <style>
card.replace(newText);     // rewrites every copy in use
```

Every sheet opens with x3's layer order (`@layer x3.norm, x3.tokens, x3.base;`), so it ranks correctly in whatever order a root adopts sheets.

`install(document)` adopts the page's sheets: the default tokens, `SHEETS` (or your `sheets`) and `anim`, before any sheet of yours, so your CSS wins. They are in the cascade layers `x3.norm, x3.tokens, x3.base`, with two exceptions: `[hidden]` always hides, and a link with a role class keeps its role's colour over an app's `a {color}` rule. Recolour a role through `--x3-role-fg`.

Core's sheets, in the order they cascade (`SHEETS`):

| Sheet | What it styles |
|---|---|
| `norm` | The reset (layer `x3.norm`): box sizing, margins, inherited fonts on controls, lists without bullets. |
| `density` | The density-derived sizes (`--x3-control-h`, `--x3-row-h` and the rest) on every element. Only a root that sets `--x3-density` inside itself needs it: the sizes inherit. |
| `page` | The page's own defaults: the accent and scrollbar colours, rules, the scroll lock while a sheet is open. |
| `states` | The selection colour, and in forced colours the system-colour mark of pressed, current, checked and selected items. |
| `focus` | The keyboard focus ring. |
| `kbd` | `<kbd>` shortcut hints, in menu items and role buttons too; hidden without a fine pointer. |
| `prose` | `.x3-prose` and `.x3-link`. |
| `buttons` | The role classes `.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger`, `.x3-ghost`, `.x3-plain`, with `.x3-round`, icon-only buttons, pressed, disabled and busy, `.x3-tone-danger`. |
| `switches` | `role=switch` on a button or a checkbox. |
| `fileDrop` | `.x3-file-drop`. |
| `fields` | Native form controls: text inputs, select, textarea, checkbox and radio rows, fieldset and legend, invalid states, `.x3-field` with `.x3-hint` and `.x3-error`, `.x3-choices`, `.x3-stepper`, `.x3-secret`. |
| `details` | A `<summary>` with a chevron that turns when open. |
| `surfaces` | The native `<dialog>` and its sheet presentation, a native `[popover]` (a menu before its script loads), the server's `.x3-toast`. |
| `grip` | The sheet grip `.x3-grip` and a sheet's title. |
| `icons` | Server icons (`svg.x3-icon`) and the box of an `<x3-icon>` before it is defined. |
| `hidden` | `[hidden]` (always hides) and `.x3-sr-only`. |
| `menu` | `<x3-menu>`'s item rows, `grid` menus, a list's long-press (`.x3-context`, `.x3-pressing`). |

`anim` (from `@3sln/x3` too) holds the `x3-*` keyframes ([Motion](./?c=%2Fmotion.md)). Compositions export their own: `status` from `@3sln/x3/status`, `adaptiveFields` from `@3sln/x3/adaptive-fields`, `row` from `@3sln/x3/row-menu`.

## A strict content policy

With `style-src 'self'` the browser refuses the `<style>` in which `install()` writes the order of its layers. State it as the first rule of your own stylesheet (a constructed one counts if it is adopted before `install()`), and `install()` leaves it out:

```css
@layer x3.norm, x3.tokens, x3.base;
```

Or allow it with the `nonce` option.

## Shadow roots

Shadow roots don't inherit document styles. Adopt the sheets for what the root renders, in the order above, then yours:

```js
import {norm, focus, buttons, menu, hidden, sheet} from '@3sln/x3';

const card = sheet`.card { padding: var(--x3-space-4); }`;
root.adoptedStyleSheets = [norm(root), focus(root), buttons(root), hidden(root), menu(root), card(root)];
```

A root with focusable controls adopts `focus`; one that hides things with `hidden` adopts `hidden` (otherwise a role class's `display` shows them). Tokens are custom properties and inherit, so no root adopts them. Add `anim(root)` only if the root's CSS names an `x3-*` animation.

A host element should only position itself; put background, padding and shadow on an inner part. Document rules beat `:host` rules, so a page reset would otherwise reach the host.

## Building a library on x3

A library's elements find the app's `ui` from themselves, and make their sheets once, at module level:

```js
import {uiOf, sheet, norm, buttons} from '@3sln/x3';

const CARD = sheet`.card { padding: var(--x3-space-4); }`;

class MyCard extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot;
    root.adoptedStyleSheets = [norm(root), buttons(root), CARD(root)];
    const ui = uiOf(this);   // the ui installed for this element's document, or null before install
  }
}
```

- `uiOf(node)`: the `ui` for an element's document (from inside a shadow root too) or for a document.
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

---
title: Overview
summary: "What @3sln/ui is, how to run these docs, and where to start."
tags: [core, composition, overview]
slug: overview
---

# Overview

`@3sln/ui` is the shared design system for 3sln apps. It gives you:

- **Design rules**: these cards. Principles, mobile and desktop guidance, visual design, tokens and conventions.
- **`install(document)`**: registers properties, layers, fonts, the icon service and the custom elements, and returns a *package* of constructed stylesheets you can adopt anywhere, shadow roots included. There are no CSS files. See [Install and styling](./?c=%2Finstall.md).
- **Custom elements and utilities**, built on native HTML: icon, tooltip, popover, menu and context menu, dialog and confirm, layers and placement, motion, gesture ownership, and the keys, commands, context and i18n registries.
- **A theme generator**, `@3sln/ui/theme`: derives a contrast-checked token set from two seed colours. It has no DOM dependency. See [Theming](./?c=%2Ftheming.md).
- **Compositions**: larger components built on core, such as the quick pick, command palette, search, keymap editor, nook, toolbar, toasts and media player.

## Run the docs

```sh
bun install
bun run dev      # the deck with live demos (vite prints the URL, usually http://localhost:5173)
bun run build    # the static site, in deck/out
```

Every card also reads as plain Markdown on GitHub; the demos need the deck. Each demo has a **Source** tab, and many have **Properties** (knobs such as placement, density or seeds). Try demos at desktop and phone width (the browser's device toolbar with touch), in light and dark.

## Start here

Read [Principles](./?c=%2Fprinciples.md) for how a 3sln screen should feel, then [Install and styling](./?c=%2Finstall.md) to set up an app.

## Core and compositions

- **Core** (`@3sln/ui`) is the baseline every app gets: install, tokens, icons, popover, menu, dialog, tooltips, motion, gestures and the registries. Core cards are tagged `core`.
- **Compositions** are opt-in subpaths, `@3sln/ui/<name>`: `pick`, `palette`, `search`, `keymap`, `nook`, `toast`, `toolbar`, `media`. Cards are tagged `composition`. Core never imports a composition.

`install(document)` sets up core only. Each composition has its own `install(ui, options)`, which returns a **driver**: the composition's API, its stylesheets in `css`, and `dispose()`. Importing a composition does nothing on its own, and nothing is added to `ui`. An app that never imports `@3sln/ui/nook` ships none of nook's code.

```js
import {install} from '@3sln/ui';
import * as toast from '@3sln/ui/toast';
import * as nook from '@3sln/ui/nook';

const ui = install(document);
const toaster = toast.install(ui);
const n = nook.install(ui, {toast: toaster});   // compositions it builds on are options

toaster.show('Saved');
view.shadowRoot.adoptedStyleSheets = [ui.css.base, n.css.frame];   // sheets for your own shadow roots
```

- There is one driver per composition per `ui`: calling `install(ui)` again returns the same driver (a development build warns if the options differ). Elements such as `<x3ui-nook-frame>` use the driver installed for their own document.
- Pass a driver wherever your app needs it, for example through your dependency container.
- `ui.dispose()` does not dispose drivers. Call each driver's `dispose()` when you tear the app down.

Everything is one package, so core and compositions always share a version.

## Not included

No `x3ui-button` or `x3ui-input` wrappers (use native elements and a role class), layout system, utility classes, tables, router, form or validation library, date picker, rich-text editor, carousel, charts, icon font, CSS-in-JS runtime, theme-editor UI, floating action button or nav-rail element. For a nav rail, use the same `<nav>` as the tab bar plus a media query.

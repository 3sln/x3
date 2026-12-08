---
title: Overview
summary: "What @3sln/ui is, how to run these docs, and where to start."
tags: [core, composition, overview]
slug: overview
---

# Overview

`@3sln/ui` is the shared design system for 3sln apps. It gives you:

- Design rules: principles, mobile and desktop guidance, visual design, tokens and conventions.
- `install(document)`: registers properties, layers, fonts, the icon service and the custom elements, and returns a *package* of constructed stylesheets you can adopt anywhere, shadow roots included. See [Install and styling](./?c=%2Finstall.md).
- Custom elements and utilities, built on native HTML: icon, tooltip, popover, menu and context menu, dialog and confirm, layers and placement, motion, gesture ownership and i18n.
- Opt-in drivers for keyboard-driven apps: [UI flags](./?c=%2Fui-flags.md), [keys](./?c=%2Fkeys.md) and [commands](./?c=%2Fcommands.md).
- A theme generator, `@3sln/ui/theme`: derives a contrast-checked token set from two seed colours. It has no DOM dependency. See [Theming](./?c=%2Ftheming.md).
- Compositions: larger components built on core, such as the quick pick, command palette, search, keymap editor, nook, toolbar, toasts and media player.

## Run the docs

```sh
bun install
bun run dev      # the deck with live demos (vite prints the URL, usually http://localhost:5173)
bun run build    # the static site, in deck/out
```

The demos need the deck. Each demo has a **Source** tab, and many have **Properties** (knobs such as placement, density or seeds). Try demos at desktop and phone width (the browser's device toolbar with touch), in light and dark.

## Start here

Read [Principles](./?c=%2Fprinciples.md) for how a 3sln screen should feel, then [Install and styling](./?c=%2Finstall.md) to set up an app.

## Core, drivers and compositions

- **Core** (`@3sln/ui`) is the baseline every app gets: install, tokens, icons, popover, menu, dialog, tooltips, layers, placement, motion, gestures and i18n. Core cards are tagged `core`.
- **Drivers** for the command spine are opt-in subpaths: `@3sln/ui/ui-flags`, `@3sln/ui/keys`, `@3sln/ui/commands`. Cards are tagged `drivers`.
- **Compositions** are opt-in subpaths, `@3sln/ui/<name>`: `pick`, `palette`, `search`, `keymap`, `nook`, `toast`, `toolbar`, `media`, `fields`, `select`, `settings`, `feedback`, `capture`, `tour`. Cards are tagged `composition`.

Core never imports a driver or a composition. `install(document)` sets up core only. Every driver and composition has its own `install(ui, options)`, which returns a **driver**: its API, its stylesheets in `css`, and `dispose()`. Importing one has no side effects and adds nothing to `ui`; an app that never imports `@3sln/ui/nook` ships none of its code. Whatever a driver builds on is an option: take the driver you need, never look it up on `ui`.

```js
import {install} from '@3sln/ui';
import * as uiFlags from '@3sln/ui/ui-flags';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
import * as toast from '@3sln/ui/toast';
import * as fields from '@3sln/ui/fields';
import * as settings from '@3sln/ui/settings';
import * as nook from '@3sln/ui/nook';

const ui = install(document);
const flags = uiFlags.install(ui);
const kb  = keys.install(ui);
const cmd = commands.install(ui, {keys: kb, flags});
const toaster = toast.install(ui);
const prefs = settings.install(ui, {fields: fields.install(ui), commands: cmd});
const n = nook.install(ui, {commands: cmd, settings: prefs, toast: toaster});

toaster.show('Saved');
view.shadowRoot.adoptedStyleSheets = [ui.css.base, n.css.frame];   // sheets for your own shadow roots
```

- What each takes:

  | Driver | Options |
  |---|---|
  | `keys` | `{flags}` |
  | `commands` | `{keys, flags}` |
  | `palette`, `search`, `toolbar`, `media` | `{commands}` |
  | `keymap` | `{keys}` |
  | `fields`, `select` | none |
  | `settings` | `{fields, commands, stores, link, keymap}` |
  | `feedback` | `{commands, toast}` |
  | `nook` | `{commands, settings, toast, keymap, palette, search}` |

- There is one driver per subpath per `ui`: calling `install(ui)` again returns the same driver (a development build warns if the options differ). Elements such as `<x3ui-command>` and `<x3ui-nook-frame>` use the driver installed for their own document.
- `ui.dispose()` does not dispose drivers. Call each driver's `dispose()` when you tear the app down.

Everything is one package, so core and compositions always share a version.

---
title: Overview
summary: "What @3sln/ui is, its modules, and where to start."
tags: [guide]
slug: overview
---

# Overview

`@3sln/ui` is the shared design system for 3sln apps: design rules, a styling runtime, custom elements built on native HTML, and larger opt-in components. One npm package, so everything you import shares a version.

- **Design rules:** [Principles](./?c=%2Fprinciples.md), [Mobile vs desktop](./?c=%2Fmobile-desktop.md), [Visual design](./?c=%2Fvisual-design.md), [Accessibility](./?c=%2Faccessibility.md), [Tokens](./?c=%2Ftokens.md) and [Conventions](./?c=%2Fconventions.md).
- **`install(document)`:** registers the properties, layers, fonts, the icon service and core's custom elements, and returns the `ui` object: constructed stylesheets you can adopt anywhere, shadow roots included, plus core's services. See [Install and styling](./?c=%2Finstall.md).
- **A theme generator**, `@3sln/ui/theme`: derives a contrast-checked token set from two seed colours, with no DOM dependency ([Theming](./?c=%2Ftheming.md)).
- **Opt-in modules,** one subpath each: the command system and the larger components, below.

## Start here

Read [Principles](./?c=%2Fprinciples.md) for how a 3sln screen should feel, then [Install and styling](./?c=%2Finstall.md) to set up an app.

## Core, the command system and compositions

- **Core** (`@3sln/ui`) is the baseline every app gets: install, tokens, icons, popover, menu, dialog, tooltips, layers, placement, motion, gestures and i18n. Cards are tagged `core`.
- The **command system** is three opt-in drivers that keyboard-driven apps build on: [app context flags](./?c=%2Fapp-context-flags.md), [key bindings](./?c=%2Fkey-bindings.md) and [commands](./?c=%2Fcommands.md). Cards are tagged `command-system`.
- **Compositions** are the larger components, each its own subpath: the quick pick, command palette, app search, keymap editor, nook, toolbar, toasts, select, preferences and more. Cards are tagged `composition`.

Core never imports the command system or a composition. `install(document)` sets up core only; each module has its own `install(ui, options)` that returns a **driver**: its API, its stylesheets in `css`, and `dispose()`. Importing a module has no side effects and adds nothing to `ui`, and an app that never imports `@3sln/ui/nook` ships none of its code. Whatever a driver builds on is an option: pass the driver you need, never look it up on `ui`.

## Modules

Each entry is an import path under `@3sln/ui`. "Options" are the drivers `install(ui, options)` takes; "none" means no driver options.

| Entry | What it is | Options |
|---|---|---|
| `@3sln/ui` | Core: `install`, the `ui` object, elements and services | `install(document, {app, fonts, input, …})` |
| `/ssr` | Server-rendering strings: head styles, icon SVG, prepaint ([Install](./?c=%2Finstall.md)) | none |
| `/theme`, `/theme/apps/*` | Token generator and the bundled app sheets ([Theming](./?c=%2Ftheming.md)) | none |
| `/icons/material`, `/icons/lucide/all` | Icon sets ([Icons](./?c=%2Ficons.md)) | none |
| `/overlay` | The shared top overlay: `overlay(ui).lease()` ([Place and layers](./?c=%2Fplace-layers.md)) | none |
| `/app-context-flags` | Named facts about the app's context, as cells ([card](./?c=%2Fapp-context-flags.md)) | none |
| `/key-bindings` | The keyboard shortcut registry ([card](./?c=%2Fkey-bindings.md)) | `{platform, layout}` |
| `/commands` | What the person can ask the app to do, once, with its params ([card](./?c=%2Fcommands.md)) | `{bindings, flags, fields}` |
| `/adaptive-fields` | One editable value, shown by where it appears ([card](./?c=%2Fadaptive-fields.md)) | none |
| `/adaptive-fields/fast` | The nook's strip, drag and hint controls; loaded by the nook | none |
| `/preferences` | Values the person chooses, in stores by scope; a preferences screen and search rows ([card](./?c=%2Fpreferences.md)) | `{fields, stores, scope, commands, link, keymap, toast, dodo}` |
| `/pick` | The quick pick ([card](./?c=%2Fpick.md)) | none |
| `/command-palette` | Mod+K list of commands ([card](./?c=%2Fcommand-palette.md)) | `{commands, keymap}` |
| `/app-search` | App-wide search with pluggable sources ([card](./?c=%2Fapp-search.md)) | `{commands, engine}` |
| `/app-search/engines` | Ranking engines: `lexical`, `semantic`, `hybrid` | none |
| `/keymap` | Shortcut editor and hints, saved per app ([card](./?c=%2Fkeymap.md)) | `{commands, storage, toast, dodo}` |
| `/nook` | The launcher button ([card](./?c=%2Fnook.md)) | `{commands, preferences, toast, keymap, search, palette, tutorial}` |
| `/nook/touch` | The nook's touch layer; loaded by the nook | none |
| `/nook/tutorial` | The nook's guided tour ([Nook](./?c=%2Fnook.md)) | passed to `nook` as `tutorial` |
| `/tour` | Guided tours: `tour(ui, options)` ([card](./?c=%2Ftour.md)) | none |
| `/toast` | Short status messages with Undo ([card](./?c=%2Ftoast.md)) | `{anchor}` |
| `/select` | `<x3ui-select>`, a searchable choice control ([card](./?c=%2Fselect.md)) | none |
| `/toolbar` | `<x3ui-toolbar>`, a row of actions that folds into More ([card](./?c=%2Ftoolbar.md)) | `{commands}` |
| `/player-controls` | A seek scrubber and speed radios over a transport, the OS media session ([card](./?c=%2Fplayer-controls.md)) | none |
| `/player-controls/commands` | Player verbs as commands: `playerCommands(ui, transport, {commands})` ([Player controls](./?c=%2Fplayer-controls.md)) | none |
| `/feedback` | A feedback form with attachments and screenshots ([card](./?c=%2Ffeedback.md)) | `{submit, commands, toast, …}` |
| `/feedback/share` | Android share-target support for a service worker ([Feedback](./?c=%2Ffeedback.md)) | none |
| `/capture` | Tab screenshot capture ([Feedback](./?c=%2Ffeedback.md)) | none |

`@3sln/ui/internal/anchors` is an internal seam the compositions share; it is not API.

There is one driver per module per `ui`: calling `install(ui)` again returns the same driver (a development build warns if the options differ), and elements such as `<x3ui-command>` and `<x3ui-nook-frame>` use the driver installed for their own document. `ui.dispose()` does not dispose drivers; call each driver's `dispose()` when you tear the app down.

## Wiring it together

Install the command system first, passing each driver the ones it uses, then the compositions on top. The full example, with imports, is in [Install and styling](./?c=%2Finstall.md).

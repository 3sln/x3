---
title: Overview
summary: "What x3 is, how core and the compositions fit together, and where to start."
tags: [guide]
slug: overview
---

# Overview

x3 is the UI framework and design system for 3sln apps: design rules, a styling runtime, custom elements built on native HTML, and larger opt-in components. It is one package, `@3sln/x3`, so everything you import shares a version.

Start with [Principles](./?c=%2Fprinciples.md) for how a 3sln screen should feel, then [Install](./?c=%2Finstall.md) to set up an app.

## Core and compositions

- **Core** (`@3sln/x3`) is what every app gets from `install(document)`: the styles and tokens, icons, popover, menu, dialog, tooltips, layers, motion, gestures, i18n, and four registries: `ui.commands`, `ui.bindings` and `ui.flags` ([Commands](./?c=%2Fcommands.md)) and `ui.prefs` ([Preferences](./?c=%2Fpreferences.md)).
- **Compositions** are the larger components, each its own import: `@3sln/x3/<name>`, then `install(ui, options)`. Importing one has no side effects, and an app that never imports `@3sln/x3/nook` ships none of its code. Each reads the registries from `ui`.

| Import | What it is |
|---|---|
| `@3sln/x3/ssr` | Server-rendered styles, form controls and icons ([Server-rendered pages](./?c=%2Fserver-pages.md)) |
| `@3sln/x3/page` | Menus, toasts and sheets on a server-rendered page ([Server-rendered pages](./?c=%2Fserver-pages.md)) |
| `@3sln/x3/theme` | The theme generator ([Theming](./?c=%2Ftheming.md)) |
| `@3sln/x3/icons/material`, `/icons/lucide/all` | Icon sets ([Icons](./?c=%2Ficons.md)) |
| `@3sln/x3/pick` | The quick pick ([Pick](./?c=%2Fpick.md)) |
| `@3sln/x3/command-palette` | Every command, searchable ([Command palette](./?c=%2Fcommand-palette.md)) |
| `@3sln/x3/app-search` | App-wide search ([App search](./?c=%2Fapp-search.md)) |
| `@3sln/x3/keymap` | The shortcut editor ([Keymap](./?c=%2Fkeymap.md)) |
| `@3sln/x3/shell` | The app shell most apps start with: a bottom bar, rail or sidebar, the page header and its actions, in-page tabs ([App shell](./?c=%2Fshell.md)) |
| `@3sln/x3/views` | Changing what shows inside a surface: views, a navigator, a dialog your app renders ([Views](./?c=%2Fviews.md)) |
| `@3sln/x3/zoom` | A box to zoom into a picture or a page ([Zoom](./?c=%2Fzoom.md)) |
| `@3sln/x3/device-link` | Links a person's devices directly, for a sync without an account ([Device link](./?c=%2Fdevice-link.md)) |
| `@3sln/x3/qr` | A QR code ([QR code](./?c=%2Fqr.md)) |
| `@3sln/x3/nook` | An alternative, minimal interface people can turn on ([Nook](./?c=%2Fnook.md)) |
| `@3sln/x3/tour` | Guided tours ([Tour](./?c=%2Ftour.md)) |
| `@3sln/x3/toast` | Status messages with Undo ([Toast](./?c=%2Ftoast.md)) |
| `@3sln/x3/select` | A searchable choice control ([Select](./?c=%2Fselect.md)) |
| `@3sln/x3/toolbar` | A row of actions that folds into More ([Toolbar](./?c=%2Ftoolbar.md)) |
| `@3sln/x3/table`, `/roving-grid` | A data table with selection, row menus and pages, and its grid keys ([Table](./?c=%2Ftable.md)) |
| `@3sln/x3/row-menu` | A menu for each row of a list: ⋯, right-click, long-press, Shift+F10 ([List rows](./?c=%2Frow-menu.md)) |
| `@3sln/x3/status` | The status sheet: badges, callouts, progress bars, spinners, meters and content states ([Status](./?c=%2Fstatus.md)) |
| `@3sln/x3/chart` | Small line, area and bar charts and sparklines ([Charts](./?c=%2Fchart.md)) |
| `@3sln/x3/owned-input` | A text field bound to a store that answers late ([Owned input](./?c=%2Fowned-input.md)) |
| `@3sln/x3/adaptive-fields` | One value, edited by where it appears ([Adaptive fields](./?c=%2Fadaptive-fields.md)) |
| `@3sln/x3/feedback` | The feedback composer ([Feedback](./?c=%2Ffeedback.md)) |

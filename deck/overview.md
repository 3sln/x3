---
title: Overview
summary: "What @3sln/ui is, how to run these docs, and a guided tour: foundations, core primitives, the command spine, compositions and the nook."
tags: [core, composition, overview]
slug: overview
---

# Overview

`@3sln/ui` is the shared design system for 3sln apps. It has five parts:

1. **Design-system docs** (these cards, the only home of the design rules): principles, mobile and desktop guidance, tokens, conventions. They are the source of truth for every decided rule.
2. **An install factory**: `install(document)` registers properties, layers, fonts, the icon service and the custom elements, and returns a *package* of constructed stylesheets to adopt anywhere, shadow roots included. No CSS files are shipped. See [Install and styling](./?c=%2Finstall.md).
3. **Custom elements and utilities**: every component is a custom element, built on native HTML first. The core baseline is deliberately light: icon, tooltip and popover (with placement), menu and context menu, dialog and confirm, layers, motion and gesture ownership, plus the registries everything plugs into (keys, commands, context, i18n).
4. **A theme generator**, `@3sln/ui/theme`: pure and DOM-free, it derives a contrast-checked token set from two seed colours. See [Theming](./?c=%2Ftheming.md).
5. **Compositions**: larger components built on core, such as the quick pick, palette and search, keymap editor, nook navigation frame, toolbar, toasts and the media and audiobook player.

## Run it

```sh
bun install
bun run dev      # the deck with live demos, at the URL vite prints (http://localhost:5173)
bun run build    # the static site, in deck/out
```

Every card below also reads as plain Markdown on GitHub; the demos need the deck. Each demo has a **Source** tab beside it, and many have **Properties** (knobs such as placement, density or seeds). Try each demo at a desktop width and at phone width (the browser's device toolbar with touch), in light and dark.

## A tour

About half an hour, in this order:

1. **Foundations.** [Principles](./?c=%2Fprinciples.md) (calm, one accent per screen, the disclosure ladder), [Visual design](./?c=%2Fvisual-design.md), [Tokens](./?c=%2Ftokens.md) (flip density, contrast and scheme two shadow roots deep) and [Theming](./?c=%2Ftheming.md) (change the two seeds and watch the contrast report).
2. **Core primitives.** [Install and styling](./?c=%2Finstall.md) (role buttons, the one-app-id storage scheme, SSR), [Icons](./?c=%2Ficons.md), [Popover](./?c=%2Fpopover.md), [Menu](./?c=%2Fmenu.md) (right-click or long-press a row), [Dialog](./?c=%2Fdialog.md) (a bottom sheet below 40rem), [Tooltips](./?c=%2Ftooltip.md), [Motion](./?c=%2Fmotion.md), [Gesture ownership](./?c=%2Fgesture.md).
3. **The command spine.** [Context](./?c=%2Fcontext.md), [Keys](./?c=%2Fkeys.md) and [Commands](./?c=%2Fcommands.md): one `register()` gives a command its label, icon, state, availability with a reason, and keys. Everything after this point is a surface over that one registry.
4. **Compositions.** [Quick pick](./?c=%2Fpick.md) (the shell), then the surfaces on it: [Command palette](./?c=%2Fpalette.md) (Mod+K; toggles stay open), [Search](./?c=%2Fsearch.md) (type `coffee`, `>` for commands). Then [Keymap](./?c=%2Fkeymap.md) (hold Alt, remap a shortcut), [Toolbar](./?c=%2Ftoolbar.md) (drag the width), [Toasts](./?c=%2Ftoast.md) (Undo) and [Media](./?c=%2Fmedia.md) (one transport, every surface in sync).
5. **The nook.** [Nook](./?c=%2Fnook.md) has three demos: the frame (turn it on, dock it in the tab bar or let it float, open the reader to see a modal scope), the desktop page (click inside it, then hold Alt, Alt+M, `?`) and the phone (tap or swipe the More cell sideways for the quick strip; on a desktop use the browser's touch emulation). The guide (nook options, or "The guide") teaches it hands-on.

## Core and compositions

The docs are organised around one split.

- **Core** is the design system and its baseline primitives: principles, tokens, theming, install, conventions, icons, motion, accessibility, and the small set of primitives everything else needs (tooltip and popover, menu, dialog). It is kept light and changes rarely. Core cards are tagged `core`.
- **Compositions** are big components that build on core without being part of it: nook, command palette, search, keymap editor, toasts, the media and audiobook player. They arrive as their own cards, tagged `composition`, and depend on core, never the reverse. Toasts are treated as a composition, not a core primitive.

The boundary is decided: toasts and the toolbar are compositions, and core never imports a composition.

It is one package with subpaths, not a package per composition: `@3sln/ui` is core, and each composition is `@3sln/ui/<name>` (`pick`, `palette`, `search`, `keymap`, `nook`, `toast`, `toolbar`, `media`, `audiobook`). Lightness comes from the import graph rather than the package count, and one version means core and a composition can never skew. Two gates keep it that way: `bun run lint` fails if anything under `src/core` imports a composition, and `bun run size` holds every entry to its own gzipped budget (core 35 KB; each composition counted without core). Only DOM-free domain code that a server also imports gets a package of its own (`@3sln/audiobook`, still to come).

## Status

Core, the theme generator and every composition except the audiobook player are built in `packages/ui`, each with its card and a live demo, tested in Chromium and Firefox and held to a size budget. These cards describe what ships. The package is private and unpublished until this deck has been reviewed. WebKit and real phones are not yet verified. What is still open or decided-but-unbuilt is in [Open decisions](./?c=%2Fopen-decisions.md).

## All cards

| Card | Read it for |
|---|---|
| [Principles](./?c=%2Fprinciples.md) | What the UI should feel like, and the disclosure ladder |
| [Mobile vs desktop](./?c=%2Fmobile-desktop.md) | Which signal decides which behaviour |
| [Visual design](./?c=%2Fvisual-design.md) | Hierarchy, labels, spacing, width, type, colour, depth, empty states |
| [Tokens](./?c=%2Ftokens.md) | The `--x3-*` vocabulary |
| [Theming](./?c=%2Ftheming.md) | Themes, per-app sheets, the generator |
| [Install and styling](./?c=%2Finstall.md) | `install()`, sheets, layers, shadow roots, SSR |
| [Conventions](./?c=%2Fconventions.md) | Prefixes, classes vs attributes, events, gestures |
| [Icons](./?c=%2Ficons.md) | `<x3ui-icon>`, sets, shards, pins |
| [Motion](./?c=%2Fmotion.md) | `ui.motion` and `@keyframes x3-*` |
| [Gesture ownership](./?c=%2Fgesture.md) | `ui.gesture.drag`, claims, click suppression, the opt-in underlay |
| [Context](./?c=%2Fcontext.md) | `ui.context`: focus, visibility and manual flags for `when` clauses |
| [Keys](./?c=%2Fkeys.md) | `ui.keys`: layout-proof key identity, `when`, sequences, validation, display |
| [Commands](./?c=%2Fcommands.md) | `ui.commands`, `<x3ui-command>`, `bind()`: one registry for state, availability and shortcuts |
| [Keymap](./?c=%2Fkeymap.md) | `@3sln/ui/keymap`: saved remaps, hold-a-modifier and sequence hints, the shortcut editor |
| [Place and layers](./?c=%2Fplace-layers.md) | `ui.place`, the computed `ui.layers` stack, viewport insets |
| [Popover](./?c=%2Fpopover.md) | `<x3ui-popover>`: anchored top-layer surface, bottom sheet, closes when its anchor leaves its clip |
| [Menu and context menu](./?c=%2Fmenu.md) | `<x3ui-menu>`, submenus, `ui.contextMenu` (right-click, long-press, keyboard) |
| [Dialog and confirm](./?c=%2Fdialog.md) | `ui.dialog`, `<x3ui-dialog>`, sheet presentation, `ui.confirm` |
| [Quick pick](./?c=%2Fpick.md) | `@3sln/ui/pick`: the shell under palette and search: sources with one final each, rows that never move, steps, recents |
| [Command palette](./?c=%2Fpalette.md) | `@3sln/ui/palette`: commands grouped by section on the quick pick, context chips, unavailable hidden, toggles stay open, Mod+K |
| [Search](./?c=%2Fsearch.md) | `@3sln/ui/search`: a registry of result sources, pluggable engines (lexical, semantic, hybrid), `<x3ui-search>` |
| [Tooltips](./?c=%2Ftooltip.md) | Tooltips derived from `aria-label` and `aria-keyshortcuts` |
| [Media](./?c=%2Fmedia.md) | `@3sln/ui/media`: Transport, `mediaCommands`, `mediaSession`, `<x3ui-media-scrubber>` |
| [Toolbar](./?c=%2Ftoolbar.md) | `@3sln/ui/toolbar`: `<x3ui-toolbar>` folds low-priority buttons into a menu, one tab stop, entries share their command |
| [Toasts](./?c=%2Ftoast.md) | `@3sln/ui/toast`: `ui.toast` with Undo, a polite live region that works inside modals, placed through anchors |
| [Nook](./?c=%2Fnook.md) | `@3sln/ui/nook`: `<x3ui-nook-frame>` and `<x3ui-nook-dock>`, opt-in per person and app, stable quick slots, touch gestures and hold-Alt quick items, a hands-on guide, suspends under modals |
| [Internationalisation](./?c=%2Fi18n.md) | `ui.i18n`: the translation chain, scopes, locale |
| [Accessibility and contrast](./?c=%2Faccessibility.md) | Contrast floors, focus, keyboard |
| [Contributing](./?c=%2Fcontributing.md) | Adding a component |
| [Open decisions](./?c=%2Fopen-decisions.md) | What is still undecided |

## Not in scope

No `x3ui-button` or `x3ui-input` wrappers (use native elements and a role class), no layout system or utility classes, tables, router, form or validation library, date picker, rich-text editor, carousel, charts, icon font, CSS-in-JS runtime, theme-editor UI, floating action button or nav-rail element (a nav rail is a recipe: the same `<nav>` plus a media query).

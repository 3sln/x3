---
title: Overview
summary: "What @3sln/ui is, what it will contain, and how to read these docs."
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

## Core and compositions

The docs are organised around one split.

- **Core** is the design system and its baseline primitives: principles, tokens, theming, install, conventions, icons, motion, accessibility, and the small set of primitives everything else needs (tooltip and popover, menu, dialog). It is kept light and changes rarely. Core cards are tagged `core`.
- **Compositions** are big components that build on core without being part of it: nook, command palette, search, keymap editor, toasts, the media and audiobook player. They arrive as their own cards, tagged `composition`, and depend on core, never the reverse. Toasts are treated as a composition, not a core primitive.

The boundary is decided: toasts and the toolbar are compositions, and core never imports a composition.

It is one package with subpaths, not a package per composition: `@3sln/ui` is core, and each composition is `@3sln/ui/<name>` (`pick`, `palette`, `search`, `keymap`, `nook`, `toast`, `toolbar`, `media`, `audiobook`). Lightness comes from the import graph rather than the package count, and one version means core and a composition can never skew. Two gates keep it that way: `bun run lint` fails if anything under `src/core` imports a composition, and `bun run size` holds every entry to its own gzipped budget (core 35 KB; each composition counted without core). Only DOM-free domain code that a server also imports gets a package of its own (`@3sln/audiobook`, still to come).

## Status

The core runtime is built (`packages/ui`) and these cards describe it as shipped; the package is private and unpublished. The compositions are built too, each with its own card and demo (see [Contributing](./?c=%2Fcontributing.md)), except the audiobook player, which is still to come. Anything still undecided or not yet built is listed in [Open decisions](./?c=%2Fopen-decisions.md).

## How to read these docs

Every card is plain Markdown and reads fine on GitHub; run the deck (`bun run dev` at the repo root) for search, theming and, later, live demos.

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

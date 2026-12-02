---
title: Open decisions
summary: "What is still undecided in the design system."
tags: [core, status]
slug: open-decisions
---

# Open decisions

Everything not listed here is decided and on its card. Each open question has a recommendation, not a ruling.

## Open questions

| Question | Recommendation |
|---|---|
| Where do the next core features go? Core is at about 98% of its 35 KB budget, and `ui.color`, `ui.prompt` and `ui.choose` (below) are decided for core | Keep core's budget fixed and ship them as small opt-in entries (`@3sln/ui/color`, `@3sln/ui/prompt`) that register through the same seams compositions use; raise the core budget only for something every app needs on first paint |
| Report APCA alongside WCAG 2 ratios? | An advisory APCA column later; the solver stays on WCAG 2 |
| `light-dark()` fallback for public pages on old Safari? | An optional `@supports not (color: light-dark(red, red))` light block in the SSR sheet (about 1 KB) |
| Icon shard granularity for an app's own packs | Groups of 10 to 25 icons, as the library's shards; nook's icons as one shard, preloaded when its handle first renders |
| Should a command registered for a modal (`register(defs, {layer})`, a nook scope) be unavailable while that modal is closed? Today the nook hides such items until their modal opens, but the palette and keys still offer them | Yes: make "my layer is open" part of availability in core when core has room; until then scope only commands that are harmless outside their modal |

## Decided, not yet built

- **Core:** `ui.color(token, el?)` (a token resolved to a concrete colour for canvas and WebGL) with a `theme` event on scheme, contrast and `<html>` style changes (until then resolve through a probe element, see [Tokens](./?c=%2Ftokens.md)); `ui.prompt` and `ui.choose`; logical placement sides (`inline-start`); drag-to-dismiss from the content area, not only the grip; an exit animation for top-layer elements; `navigator.virtualKeyboard` as the keyboard inset source; a `host` option so the context menu and `ui.confirm` take `dir` and `lang` from a shadow host (today they read the document: set them on `<html>`).
- **Compositions:** the audiobook player (`@3sln/audiobook` and `<x3ui-audiobook>` on the media parts), with its own card when it lands. Nook: the single-key-shortcut switch (WCAG 2.1.4; the keymap editor can unbind single keys meanwhile), quick-item pins and reordering, an inline inset for the floating handle, option columns for landscape phones ([Nook](./?c=%2Fnook.md), "Not yet").

## Not yet verified

WebKit (Safari): `cap` units, popover `::backdrop`, `vector-effect`, `light-dark()`, `position-area`, `:state()`. Real phones: the nook's touch thresholds, haptics and the on-screen-keyboard rule. Every check so far ran in Chromium and Firefox.

See [Overview](./?c=%2Foverview.md) for the status of the project.

---
title: Open decisions
summary: "What is still undecided in the design system."
tags: [core, status]
slug: open-decisions
---

# Open decisions

Everything not listed here is decided. Each undecided item has a recommendation, not a ruling; the "not yet built" rows are decided but unbuilt.

| Question | Recommendation |
|---|---|
| Should nook be suspended while an app modal is open? | Suspend: hide its handle and strip, close its surfaces, listen only for Esc. The nook design owns the final behaviour |
| Report APCA alongside WCAG 2 ratios? | An advisory APCA column later; the solver stays on WCAG 2 |
| `light-dark()` fallback for public pages on old Safari? | An optional `@supports not (color: light-dark(red, red))` light block in the SSR sheet (about 1KB) |
| Icon shard granularity for app packs | Groups of 10 to 25 icons; nook's icons as one shard, preloaded when its handle first renders |
| WebKit verification | Not yet verified: check Safari first for `cap` units, popover `::backdrop`, `vector-effect`, `light-dark()` and `position-area` |
| Not yet built (core) | `ui.color(token, el?)` (a token resolved to a concrete colour for canvas and WebGL) with a `theme` event on scheme, contrast and `<html>` style changes: until then resolve through a probe element (see Tokens). `ui.prompt` and `ui.choose`. Logical placement sides (`inline-start`). Drag-to-dismiss beyond the grip (a fling from the content area). Exit animation for top-layer elements. `navigator.virtualKeyboard` as the keyboard inset source |
| Not yet built (compositions) | Toast, toolbar, palette, search, keymap editor, nook and the media player, each with its own card when it lands |
| Direction set only on a shadow host | The context menu and `ui.confirm` mount in the topmost modal or `document.body`, so they take `dir` and `lang` from the document. Set them on `<html>`, as apps do; a `host` option is the fix if an app needs per-host direction |

See [Overview](./?c=%2Foverview.md) for the status of the project.

---
title: Open decisions
summary: "What is still undecided in the design system."
tags: [core, status]
slug: open-decisions
---

# Open decisions

Everything not listed here is decided. Each item has a recommendation, not a ruling.

| Question | Recommendation |
|---|---|
| Should nook be suspended while an app modal is open? | Suspend: hide its handle and strip, close its surfaces, listen only for Esc. The nook design owns the final behaviour |
| Report APCA alongside WCAG 2 ratios? | An advisory APCA column later; the solver stays on WCAG 2 |
| `light-dark()` fallback for public pages on old Safari? | An optional `@supports not (color: light-dark(red, red))` light block in the SSR sheet (about 1KB) |
| Icon shard granularity for app packs | Groups of 10 to 25 icons; nook's icons as one shard, preloaded when its handle first renders |
| Exact boundary between core and compositions | Core is the light baseline (icon, popover and placement, menu, dialog, tooltips, keys, motion); toasts, palette, search, keymap editor, nook and the media player are compositions. Being finalised |
| WebKit verification | Not yet verified: check Safari first for `cap` units, popover `::backdrop`, `vector-effect`, `light-dark()` and `position-area` |
| Not yet built | Submenus and checkbox menu items, `ui.prompt` and `ui.choose`, toolbar roving tabindex, logical placement sides, drag-to-dismiss beyond the grip, exit animation for top-layer elements, `navigator.virtualKeyboard` as the keyboard inset source |

See [Overview](./?c=%2Foverview.md) for the status of the project.

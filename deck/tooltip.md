---
title: Tooltips
summary: "Tooltips generated from aria-label and aria-keyshortcuts: on mouse and pen hover or keyboard focus, never on touch."
tags: [core, tooltip, overlay]
slug: tooltip
---

# Tooltips

You do not write tooltips; the markup you already wrote for accessibility produces them.

<deck-demo id="x3ui-tooltip" src="/demos/tooltip.js"></deck-demo>

```html
<button class="x3-quiet" aria-label="Search" aria-keyshortcuts="Control+K Meta+K"><x3ui-icon key="search"></x3ui-icon></button>
<span tabindex="0" data-tip="Any text" data-tip-placement="bottom">…</span>
```

A target is an element with `data-tip`, or an icon-only `button`, `a` or `role="button"` with an `aria-label`. The tooltip shows the label and, from `aria-keyshortcuts`, the shortcut as the platform writes it (`⌘K` on a Mac, `Ctrl+K` elsewhere, through `ui.keys.formatAria`).

## Rules

- **Mouse and pen:** after 550 ms of hover, immediately while "warm" (within 400 ms of the last one). **Keyboard:** on `:focus-visible` after 250 ms. **Touch: never**, decided per event (`pointerType`), so an iPad with a trackpad gets them and a finger does not.
- **Dismissal** by Escape, scroll, a press, or leaving the target. The tooltip is hoverable (WCAG 1.4.13): moving onto it keeps it open.
- It is a `popover="hint"` (`manual` where the engine lacks it), so it never closes an open menu or popover, and it is **not** a layer: `ui.layers` ignores it and it blocks nothing.
- While a modal dialog is open the tooltip mounts inside it, since anything outside a modal is inert.
- Controls with visible text get none (the text is the name); put the label on the control, not on a wrapper.
- Tooltips work from inside shadow roots (the listeners are on the document and read the composed path).
- `install(document, {tooltips: false})` turns them off; `ui.tooltips.hide()` dismisses the current one.
- Forced colours: a `CanvasText` border on `Canvas`.

The text is whatever the author put in `aria-label`, so translating the label translates the tooltip; the tooltip itself has no chrome text.

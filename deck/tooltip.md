---
title: Tooltips
summary: "Tooltips appear automatically from aria-label and aria-keyshortcuts on hover or keyboard focus, never on touch."
tags: [core, tooltip, overlay]
slug: tooltip
---

# Tooltips

You do not write tooltips: they come from the accessible labels you already write. An icon-only button with an `aria-label` gets one automatically.

<deck-demo id="x3ui-tooltip" src="/demos/tooltip.js"></deck-demo>

```html
<button class="x3-quiet" aria-label="Search" aria-keyshortcuts="Control+K Meta+K"><x3ui-icon key="search"></x3ui-icon></button>
<span tabindex="0" data-tip="Any text" data-tip-placement="bottom">…</span>
```

## What gets a tooltip

- An icon-only `button`, `a` or `role="button"` with an `aria-label`.
- Any element with `data-tip` (set the side with `data-tip-placement`).

The tooltip shows the label plus the shortcut from `aria-keyshortcuts`, written for the platform (`⌘K` on a Mac, `Ctrl+K` elsewhere). Controls with visible text get none, because the text already names them. Put the label on the control itself, not on a wrapper. Translating the label translates the tooltip.

## When it shows

- **Mouse and pen:** after 550 ms of hover, or at once within 400 ms of the last tooltip closing.
- **Keyboard:** on `:focus-visible`, after 250 ms.
- **Touch:** never. This is checked per event, so an iPad with a trackpad shows tooltips and a finger does not.

It closes on Escape, scroll, a press, or leaving the target. You can move the pointer onto the tooltip without it closing (WCAG 1.4.13).

## Behaviour

- It never closes an open menu or popover, and it is not a layer: `ui.layers` ignores it and it blocks no keys.
- While a modal dialog is open the tooltip appears inside it.
- It works for targets inside shadow roots.
- Forced colours: a `CanvasText` border on `Canvas`.

## API

- `install(document, {tooltips: false})` turns tooltips off.
- `ui.tooltips.hide()` dismisses the current one.

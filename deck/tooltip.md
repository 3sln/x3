---
title: Tooltips
summary: "Tooltips appear automatically from aria-label and aria-keyshortcuts on hover, keyboard focus or a touch long-press."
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

The tooltip shows the label plus the shortcut from `aria-keyshortcuts`, written for the platform. Declare both chords (`Control+K Meta+K`) and it shows only this platform's: `⌘K` on a Mac, `Ctrl+K` elsewhere. Controls with visible text get none, because the text already names them. Put the label on the control itself, not on a wrapper.

## When it shows

- Mouse and pen: after 550 ms of hover; at once while another tooltip is showing or within 400 ms of one closing, so sliding along a toolbar shows each label straight away.
- Keyboard: on `:focus-visible`, after 250 ms.
- Touch: a tap shows nothing. Press and hold (480 ms) to see the name; it stays about 1.5 s after you lift your finger, and a touch on anything dismisses it. It always opens above the control (below only when there is no room above), whatever `data-tip-placement` says, so your finger never covers it (the label only: a shortcut is shown for hover and keyboard focus, never for touch); that press does not activate the control. Inside a `ui.contextMenu` target the long-press opens the context menu instead. This is checked per event, so an iPad with a trackpad gets hover tooltips.

It closes on Escape, scroll, a press, or leaving the target. Escape closes only the tooltip: focus stays on the control and the app never sees that key; the next Escape goes to the surrounding dialog, menu or page. The shortcut reads left to right in RTL pages. You can move the pointer onto the tooltip, however slowly, without it closing (WCAG 1.4.13). A tooltip never takes a press: it lets pointer events through, so a click on whatever is under it reaches that control (and dismisses the tooltip).

## Behaviour

- It never closes an open menu or popover, and it is not a layer: `ui.layers` ignores it and it blocks no keys.
- While a modal dialog is open the tooltip appears inside it.
- It works for targets inside shadow roots.

## API

- `install(document, {tooltips: false})` turns tooltips off.
- `ui.tooltips.hide()` dismisses the current one.

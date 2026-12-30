---
title: Tooltips
summary: "Tooltips come from aria-label and aria-keyshortcuts, on hover or keyboard focus."
tags: [core]
slug: tooltip
---

# Tooltips

You don't write tooltips: an icon-only button with an `aria-label` gets one, showing the label and its shortcut. They appear on mouse hover and keyboard focus, never on touch.

<deck-demo id="x3-tooltip" src="/demos/tooltip.js"></deck-demo>

```html
<button class="x3-quiet" aria-label="Search" aria-keyshortcuts="Control+K Meta+K">
  <x3-icon key="search"></x3-icon>
</button>
<span tabindex="0" data-tip="About 1 minute to read">19 words</span>
```

- An icon-only `button`, link or `role="button"` with an `aria-label` gets one. A control with visible text gets none.
- Any other element gets one from `data-tip`; `data-tip-placement` picks the side.
- `data-tip-arrow` gives it an arrow that points at the control: use it for small icons in a dense row, where a plain tooltip could seem to belong to the neighbour.
- Declare both chords (`Control+K Meta+K`): the tooltip shows only this platform's, `⌘K` on a Mac and `Ctrl+K` elsewhere.
- Escape dismisses a visible tooltip and keeps focus where it is. The next Escape closes the popover or dialog around it. A tooltip that came with the keyboard focus goes together with that popover or dialog, in one press.

`install(document, {tooltips: false})` turns them off; `ui.tooltips.hide()` hides the current one.

## Gotchas

- Give none to a row that already says the same in words.
- Put the label on the control itself, not on a wrapper.
- A toggle's label names the action, not its state: keep `aria-label="Bold"` and set `aria-pressed`.
- Touch users never see tooltips, so nothing they need may live only in one.

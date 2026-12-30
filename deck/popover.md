---
title: Popover
summary: "<x3-popover> is a panel anchored to a button or a point that becomes a bottom sheet on small screens."
tags: [core]
slug: popover
---

# Popover

`<x3-popover>` shows a panel next to a button or a point, such as a filter panel; on a narrow screen it becomes a bottom sheet. It closes on a press outside, Escape or Android Back, and stays on screen as the page scrolls. A press outside a popover still reaches the page, but a press outside a [menu](./?c=%2Fmenu.md) only closes the menu. The [menu](./?c=%2Fmenu.md) is built on it.

<deck-demo id="x3-popover" src="/demos/popover.js"></deck-demo>

```html
<button popovertarget="filters">Filters</button>
<x3-popover id="filters" label="Filters">
  <label><input type="checkbox" name="unread"> Unread</label>
</x3-popover>
```

From code: `popover.show(anchor)` (an element or a point `{x, y}`), `hide()` and `toggle(anchor)`. `show(anchor, {focus: true})` moves the focus into it, for a card that a key opens; as a sheet it always takes the focus. It fires `x3-open` and `x3-close`.

## Attributes

- `label`: its accessible name, and the title of its sheet when the content has no heading of its own.
- `placement`: `side[-align]`, default `bottom-start` ([Place and layers](./?c=%2Fplace-layers.md)). It flips to fit.
- `presentation`: `auto` (a sheet on narrow screens), `popover` or `sheet`.
- `beside`: a card beside a text that someone is writing in, such as a note on a word. See below.
- `popover="manual"`: stays open until you hide it, and does not block app keys.

Style it through the `surface` part and the `:state(sheet)` custom state.

## A card beside a text

With `beside`, the popover never takes the focus from the field that has it:

```html
<x3-popover id="note" beside label="Spelling">
  <p>Did you mean “their”?</p>
  <button>Use it</button> <button>Skip</button>
</x3-popover>
```

- Typing goes on in the text while the card is open.
- Tab goes into the card: to its `autofocus` element, else its first control. Tab past its last control, or Shift+Tab before its first, returns to the text.
- A letter typed while a button of the card has the focus goes into the text. Space and Enter press the button.
- Closing it gives the focus back to what had it before Tab led into the card.
- It stays a popover on a narrow screen, unless you set `presentation="sheet"`.

Open it with `popover.show(place)` while the text (an input, a textarea or an editable element) has the focus.

## Gotchas

- A press on your own floating chrome (a toolbar, a drawer) closes open popovers. Mark that chrome `data-x3-keep-open` to let it work while a menu is open. On a popover itself, the same attribute keeps it open on outside presses, for a sheet holding unsaved input.
- A popover has no visible close button, and its sheet's grip is for fingers only. A screen reader finds an unseen **Close** at the end of a sheet. Put a **Done** in a panel that people fill in. A one-step panel like a filter applies its changes at once, with no Apply button.
- Native `popover="auto"` elements of your own still light-dismiss on presses inside x3's surfaces; use `<x3-popover>` instead.

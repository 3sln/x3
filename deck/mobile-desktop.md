---
title: Mobile vs desktop
summary: "Width decides layout, input decides affordances, the visual viewport decides insets: how each concern differs on a phone and a desktop."
tags: [design]
slug: mobile-desktop
---

# Mobile vs desktop

Three signals decide behaviour. Never use the user agent.

- **Width decides layout**: rail or tab bar, panel or sheet. Tiers are compact below 40rem, medium below 64rem, expanded above (`ui.breakpoints` in JS). Prefer container queries inside components.
- **Input decides affordances**: hit size, density, key hints, tooltips, long-press. Ask `ui.env()` and `ui.mq()`, not `matchMedia`; an iPad with a keyboard keeps its key hints.
- **The visual viewport decides insets.** Safe areas are `--x3-inset-*` (pages need `viewport-fit=cover`); `--x3-keyboard-inset` follows the on-screen keyboard.
- **A full-screen app pads its bars with the safe area.** The top bar's block-start padding adds `--x3-inset-top`, the bottom tab bar's block-end padding adds `--x3-inset-bottom` (its background still runs to the edge), and inline padding adds `--x3-inset-left` and `--x3-inset-right`.

## Phone and desktop

| Concern | Phone | Desktop |
|---|---|---|
| Navigation | Bottom tab bar, up to 5 destinations | Left rail, fixed width. Same `<nav>`, switched by a query |
| Top bar | Back or close, title, up to 3 icon buttons | Title, toolbar, overflow |
| Primary action | Thumb zone, full width | Near the content, with a key hint |
| Overflow | Bottom sheet | Popover menu |
| Object actions | A visible muted button on the row, plus long-press | A button on hover or focus, plus right-click and Shift+F10 |
| Text | Long-press selects text: don't take it over | A right-click menu on a paragraph is fine |
| Dialogs | Bottom sheet with a grip | Centred, no ✕ |
| Tooltips | None, so labels must be visible or obvious | On hover and keyboard focus, with the shortcut |
| Hit targets | At least 44px (`--x3-hit`) | At least 24px |
| Text size | Inputs at least 16px (iOS zooms into smaller ones) | 14px allowed in compact density |
| Hover | Never required | Extra only, inside `@media (hover: hover)` |
| Keyboard | Keep the focused field and its action above the on-screen keyboard | Every action has a shortcut; Escape closes the top layer |
| Gestures | Drag a sheet down to close. Never override the system back gesture | None required |

## Closing

One convention per medium, the same words everywhere: **Cancel** discards, **Done** keeps, **Back** goes up a level. There is no ✕ except on an item (an attachment, a quick item) and on a persistent toast.

- **Phone.** A drag down or a tap on a sheet's grip closes it, and so does a tap on the scrim. The grip is for fingers only, so a dialog's sheet also has a button that closes it; menus, popovers, selects and the palette have an unseen one for screen readers. Android Back and Escape step back one level inside a surface before closing it.
- **Desktop.** Escape and a click outside close every surface. Forms keep **Cancel**; a dialog that saves as it changes keeps one quiet **Done**.
- **Unsaved input.** A surface holding typed text doesn't close on a press on the scrim.
- **Confirm** is a centred alert on both, never a sheet.

## Hover and touch mode

Hover means a mouse or pen: x3 decides by each event's `pointerType`, and wraps hover styles in `@media (hover: hover)` so a tap leaves no sticky hover. Do the same in yours.

A phone demo or a kiosk with a mouse installs in touch mode, `install(document, {input: 'touch'})`: the mouse acts as a finger, nothing hovers, selects open as sheets and the nook loads its touch layer. Guard your own hover styles with `@container not style(--x3-input: touch)` inside the hover query. Apps leave it off.

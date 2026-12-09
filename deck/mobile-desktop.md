---
title: Mobile vs desktop
summary: "Which signal decides layout, affordances and insets, and how each concern differs on phone and desktop."
tags: [core, design, responsive, mobile]
slug: mobile-desktop
---

# Mobile vs desktop

Three separate signals decide behaviour. Never use the user agent.

| Signal | Decides | How |
|---|---|---|
| **Width** | Layout: rail or tab bar, side panel or sheet, popover or sheet | Tiers: compact below 40rem, medium below 64rem, expanded from 64rem. Prefer container queries inside components. In JS the tiers are `ui.breakpoints`; in media queries, use these literals |
| **Input** | Hit size, default density, key hints, tooltips, long-press | `pointer: coarse` sets hit size and default density. `any-pointer: fine` keeps key hints (an iPad with a keyboard). Each event's `pointerType` decides tooltips and long-press |
| **Visual viewport** | Insets | `install()` keeps `--x3-keyboard-inset` and `--x3-vv-height` up to date. Safe areas are `--x3-inset-top/right/bottom/left` (wrapping `env()`); pages need `viewport-fit=cover` |

**Bottom insets.** Two properties reserve bottom space without overwriting each other: `--x3-app-inset-bottom` for the app's own dock (a mini-player) and `--x3-overlay-inset-bottom` for floating chrome (nook's strip). `--x3-reserve-bottom` is their sum plus the safe area; toasts and sheets use it. `--x3-keyboard-inset` only updates at a zoom scale of about 1, so pinch zoom doesn't move it.

## Phone and desktop

| Concern | Phone (compact, coarse) | Desktop (expanded, fine) |
|---|---|---|
| Primary navigation | Bottom tab bar, at most 5 destinations, current one filled | Left rail, 14rem fixed, current one tinted. Same `<nav>`, switched by a media or container query |
| Top bar | At most 3 icon buttons: back or close, title, overflow | Title, toolbar (at most 7), overflow |
| Primary action | Thumb zone, full width, at least 48px | Near the content, with a key hint |
| View overflow (L2) | Bottom sheet with a label header, 48px rows, drag to dismiss | Popover menu with key hints and typeahead |
| Object actions (L3) | Visible muted overflow button plus long-press (480ms, cancelled by 8px of movement) | Button on hover or focus only (still in the tab order), plus right-click and Shift+F10 / Menu key |
| Text | Long-press selects text: never take it over, and don't attach a context menu to prose under touch | A right-click paragraph menu is fine |
| Details (L4) | Sheet up to 85dvh, or a pushed view for a form | Inspector panel or popover. Move the content node, don't duplicate it |
| Dialogs | Bottom sheet with a grip button, Cancel first (see Closing) | Centred, at most 32rem wide, no ✕ |
| Tooltips | Press and hold an icon button to see its name (the hold does not activate it); none from a tap, so labels must be visible or obvious | Hover 550ms (instant while one shows or for 400ms after one closes), keyboard focus 250ms; shows this platform's shortcut; you can hover the tooltip |
| Hit targets | At least 44px (`--x3-hit`) | At least 24px; visual size 32 to 40px |
| Density | Touch (48px controls) | Comfortable (40px), or compact (32px) where opted in |
| Text size | Body and inputs at least 16px (iOS zooms into smaller fields) | 14px allowed in compact |
| Hover | Never required | Extra only: reveals L3 buttons and state layers. Wrap every hover style in `@media (hover: hover)` (a tap leaves no sticky hover) |
| Keyboard | On-screen keyboard: keep the focused field and its action visible; dock toolbars to `--x3-keyboard-inset` | Every action has a default shortcut; Esc closes the top layer |
| Safe areas | Bars and sheets pad with `--x3-inset-*` | n/a |
| Gestures | Drag a sheet's top (edge, grip and title) down to dismiss (30% of its height, or faster than 0.6px/ms), or tap the grip. Never override the system edge-back gesture | None required |
| Scrolling | Whole-page scroll, sticky bars, `overscroll-behavior: contain` in sheets; the page does not scroll behind an open sheet or modal | Each pane scrolls in multi-pane layouts |

## Closing

One convention per medium; the same words everywhere: **Cancel** discards, **Done** keeps, **Back** goes up one level, **Close** is the name of the sheet grip. There is no ✕ except on an item (an attachment, a quick item) and on a persistent toast ("Dismiss").

- **Phone and touch.** Every modal sheet's grip is a real button: focusable, named "Close", at least 44px tall, tappable to close and still draggable. A tap on the scrim and a drag down close too. Android Back (and Escape) steps back one level inside a surface (a palette step, a keymap panel, a settings group, the capture previews) before it closes it; during a capture session it ends the session and never leaves the page. Back is the platform's own close request (`CloseWatcher`, feature-detected); where it is missing, Escape and the visible controls remain.
- **Desktop and tablet.** No ✕ and no grip. Escape and a click outside close every surface. Popovers, menus and the palette have no close control; forms keep **Cancel**; a dialog whose content saves as it changes keeps one quiet **Done**.
- **Unsaved input.** A dialog or sheet holding typed text or a draft does not close on a press on the scrim; Escape, Back, the grip and Cancel close it.
- **Confirm** is a centred alert in both mediums, never a sheet.

**Hit area.** `--x3-hit` follows input type, not density: a compact desktop control still has a 24px hit area, a touch control 44px. The hit area is a pseudo-element sized `max(control, --x3-hit)`.

See also: [Principles](./?c=%2Fprinciples.md), [Tokens](./?c=%2Ftokens.md) (density), [Conventions](./?c=%2Fconventions.md) (gestures).

## Hover

Hover only means hover. Touch screens still send `pointerover` and compatibility `mouse*` events and keep `:hover` on the tapped element, so ui decides by each event's `pointerType` (`mouse` and `pen` hover, `touch` never does), never uses `mouse*` events for hover, and wraps hover styles in `@media (hover: hover)`; yours should too.

A phone demo or a kiosk on a machine with a mouse installs in touch mode, `install(document, {input: 'touch'})`: the mouse is a finger (events read `pointerType: 'touch'`, a press-hold is a long-press, a hover is nothing), `ui.env()` and `ui.mq()` answer touch, so the nook loads its touch layer and selects open as sheets, and no hover style applies (`:root` carries `data-x3-input="touch"` and `--x3-input: touch`; guard your own with `@media (hover: hover) { @container not style(--x3-input: touch) {…} }`, and the same style query `@container style(--x3-input: touch)` for your own coarse-pointer rules). In touch mode the coarse-pointer rules apply too (keyboard hints hidden, dialog checkbox rows and toast and toolbar buttons at touch size) and a select opens as a sheet whatever opened it. In a browser that cannot parse style queries hover styling stays on. Apps leave it off.

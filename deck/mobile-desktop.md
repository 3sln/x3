---
title: Mobile vs desktop
summary: "Which signal decides layout, affordances and insets, plus a decision table for every concern."
tags: [core, design, responsive, mobile]
slug: mobile-desktop
---

# Mobile vs desktop

Minimalism matters most on mobile. Three independent signals decide behaviour, and none of them is the user agent.

| Signal | Decides | Notes |
|---|---|---|
| **Width** | Layout and presentation: rail vs tab bar, side panel vs sheet, popover vs sheet | Tiers: compact below 40rem, medium below 64rem, expanded from 64rem. Prefer container queries inside components. Custom properties cannot be used in media queries, so the tiers are JS constants (`ui.breakpoints`) plus documented literals |
| **Input** | Affordances: hit size, default density, key hints, tooltips, long-press | `pointer: coarse` sets hit size and default density. `any-pointer: fine` keeps key hints (iPad with keyboard). Each pointer event's `pointerType` decides tooltips and long-press. There is no forcing attribute: tests emulate pointers and media |
| **Visual viewport** | Insets | `install()` keeps `--x3-keyboard-inset` and `--x3-vv-height` live. Safe areas are `--x3-inset-top/right/bottom/left` (wrapping `env()`). Pages need `viewport-fit=cover` |

Bottom chrome is reserved through two writers that never clobber each other: `--x3-app-inset-bottom` (the app's own dock, such as a mini-player) and `--x3-overlay-inset-bottom` (floating chrome such as nook's strip). `--x3-reserve-bottom` is their sum plus the safe area; toasts and sheets use it. `--x3-keyboard-inset` ignores pinch zoom (it only updates at scale about 1).

## Decision table

| Concern | Phone (compact, coarse) | Desktop (expanded, fine) |
|---|---|---|
| Primary navigation | Bottom tab bar, at most 5 destinations, current one filled | Left rail 14rem (fixed, not a percentage), current one tinted. Same `<nav>`, media or container query |
| Top bar | At most 3 icon buttons: back or close, title, overflow | Title, toolbar (at most 7), overflow |
| Primary action | Thumb zone, full width, at least 48px | Near the content, with a key hint |
| View overflow (L2) | Bottom sheet with label header, 48px rows, drag to dismiss | Popover menu with key hints and typeahead |
| Object actions (L3) | Visible muted overflow button plus long-press (480ms, cancels after 8px of movement) | Hover or focus button plus right-click plus Shift+F10 / Menu key |
| Text surfaces | Native long-press means selection: never hijack it | A right-click paragraph menu is allowed. Do not attach a context menu to prose under touch |
| Details (L4) | Sheet up to 85dvh, then a pushed view if it needs a form | Inspector panel or popover. Move the content node, never duplicate it |
| Dialogs | Bottom sheet, Cancel first | Centred, at most 32rem wide |
| Tooltips | None from touch. Labels must be visible or self-evident | Hover 550ms (instant for 400ms after one), focus-visible 250ms, shows the shortcut, hoverable |
| Hit targets | At least 44px (`--x3-hit`) | At least 24px (WCAG 2.5.8); visual size 32 to 40px |
| Density | Touch (48px controls) | Comfortable (40px), or compact (32px) where opted in |
| Text size | Body and inputs at least 16px (iOS zooms into smaller fields) | 14px allowed in compact |
| Hover | Never required for anything | A bonus: reveals L3 buttons and state layers. Gate every hover style with `@media (hover: hover)` |
| Keyboard | On-screen keyboard: keep the focused field and its action visible. Dock toolbars to `--x3-keyboard-inset` | Keyboard first: every action has a default shortcut, Esc closes the top layer |
| Safe areas | Bars and sheets pad with `--x3-inset-*` | n/a |
| Gestures | Sheets: drag the grip down (30% of height, or faster than 0.6px/ms). Never override system edge-back | None required |
| Scrolling | Whole-page scroll, sticky bars, `overscroll-behavior: contain` in sheets | Pane scroll in multi-pane layouts |

`--x3-hit` follows the input type only, never density: a compact desktop control still has a 24px hit area, and a touch control 44px. The hit area is a pseudo-element sized `max(control, --x3-hit)`.

Related: [Principles](./?c=%2Fprinciples.md), [Tokens](./?c=%2Ftokens.md) (density), [Conventions](./?c=%2Fconventions.md) (gestures).

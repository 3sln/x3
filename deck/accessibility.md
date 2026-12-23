---
title: Accessibility and contrast
summary: "The contrast every theme guarantees, which text tier to use, and the rules for colour, focus, keyboard, overlays, targets and motion."
tags: [design]
slug: accessibility
---

# Accessibility and contrast

The theme generator ([Theming](./?c=%2Ftheming.md)) solves every colour token against every surface it sits on, so any generated theme meets these floors (WCAG 2 ratios), and higher ones under `prefers-contrast: more`. Forced colours are handled in base styles and every component; a custom component must do the same.

| Token | Floor | Use |
|---|---|---|
| `fg` | 7 | Body text, also on each status tone's soft ground (a callout) |
| `fg-muted` | 4.5 | Secondary text: meta, times, captions, help text |
| `fg-subtle` | 3 | Text the reader can do without: counts, durations, "Saved", placeholders. Never instructions, errors, links or values |
| `line-strong` | 3 | Field boundaries |
| `line` | – | Decorative separators only |
| `accent-text`, `{status}-text` | 4.5 | Links, accent and status text; status text on its own soft ground too (a badge) |
| `accent-graphic`, `focus`, `meter-*`, `chart-*` | 3 | Bars, rings, toggles; the focus ring; a meter's fills on their track; a chart's series and baseline |

## Rules

- **Colour is never the only signal.** Errors get an icon and words; a selected row also gets `aria-selected` and a check or weight change; chart series differ in lightness.
- **Focus is always visible.** Never remove an outline without replacing it.
- **Move focus with `focusTo(el, options)`** (from `@3sln/x3`) when your code moves it, for example after the focused element is removed. It rings only when the last input was a key; `{quiet: true}` never rings, for a container or heading focused so it is read out. Other options pass to `el.focus()`.
- **Modals are native** `<dialog>.showModal()`: inert background, Escape, focus back to the opener. A danger confirmation focuses Cancel.
- **Every action has a keyboard path.** Use [commands](./?c=%2Fcommands.md) and their bindings, not a keydown switch per app: they handle editable targets, IME, repeat and layouts. Use `x3-menu` and `popover="auto"`, not hand-written outside-click, Escape and arrow handling.
- **Name icon-only buttons with `aria-label`** (and `aria-keyshortcuts`): they drive the [tooltip](./?c=%2Ftooltip.md). Never a native `title`.
- **Announce status politely.** Status uses `role="status"`; errors `role="alert"`. A message with an action stays at least 10 seconds and pauses on hover and focus.
- **Under a modal, everything else is inert.** Anything that must stay usable (an Undo) mounts inside it.
- **Targets** are at least 44px on touch and 24px otherwise, whatever the density.
- **Motion respects the setting.** `prefers-reduced-motion` turns every `ui.motion` animation into a fade; a custom animation checks `ui.motion.reduced(el)` ([Motion](./?c=%2Fmotion.md)).

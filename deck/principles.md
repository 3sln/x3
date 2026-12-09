---
title: Principles
summary: "Five principles for 3sln interfaces, and the disclosure ladder that says where each action goes."
tags: [design]
slug: principles
---

# Principles

3sln apps are minimal and uncluttered. Put only the most important UI at the top level of a screen; everything else is one step away.

## Five principles

1. **Content is the interface.** The book cover, card or manuscript gets the space. Keep chrome quiet: low-contrast icons, spacing instead of borders, one accent per screen.
2. **One primary action per view.** Give it the solid accent and, on phones, the thumb zone. Everything else is secondary (tinted), quiet (text only) or hidden. Colour follows hierarchy, not meaning: "Delete" is red only inside its own confirmation.
3. **Disclose by the ladder.** Place each action with the ladder below, not by taste.
4. **The app declares, the system decides.** Declare *what*: priority, label, shortcut, presentation intent. The system decides *how*: popover or sheet, tooltip or none, how many toolbar items fit.
5. **Calm by default, dense on purpose.** Start with too much space. Make density an explicit, scoped choice (`.workbench { --x3-density: -1 }`), not the result of cramming.

## The disclosure ladder

| Level | What goes here | Phone | Desktop |
|---|---|---|---|
| **L0 Canvas** | The content and the one primary action | Primary action full width in the thumb zone | Primary action near the content, with its key hint |
| **L1 Chrome** | Actions on the whole view, used in most sessions | At most 3 icon buttons in the top bar (one is overflow), plus at most 2 contextual controls near the content | At most 7 visible toolbar actions, prioritised overflow beyond that |
| **L2 Overflow** | View actions used now and then | Bottom sheet, 48px labelled rows | Popover menu with icons, key hints and typeahead |
| **L3 Context** | Actions on one object (row, card, paragraph) | Visible muted overflow button on the row; long-press as a shortcut | Button revealed on hover or focus, plus right-click and Shift+F10 |
| **L4 Detail** | An object's full properties and settings | Sheet, or a pushed view for a form | Inspector panel or popover |
| **L5 Everything** | Every command, searchable, with its shortcut | Nook full menu | Nook command palette |

**Moving up a level.** Move an action up only if it is used in most sessions of the view *and* hiding it would break a flow while looking at the content. Never promote an action because it is important: destructive actions move *down*, behind a confirmation or into L3. Where L1 has a limit, set `data-priority` and let the width decide. Don't write a breakpoint per button.

**Once, then never again.** Anything a person must see or accept once (a privacy notice, terms, a first-use explanation) is a one-time acknowledgement through [`ui.acknowledge`](./?c=%2Fdialog.md), asked when it first matters, never a permanent line of UI. A hint that only points the way, such as the nook's first-run hint, is not an acceptance: it stays a dismissable hint.

**Two doors.** Every hidden action has a visible way in (overflow button, row button, tab) and, on desktop, a keyboard shortcut or palette entry. Long-press and right-click are shortcuts, never the only way in.

## Do and avoid

| Avoid | Do |
|---|---|
| Forty-five visible toolbar buttons | `x3ui-toolbar` with priorities |
| Unicode glyphs (`☰`, `⋯`) as icons | `<x3ui-icon key="more">` |
| Icon-only buttons with a native `title` (no tooltip on keyboard or touch, slow to show) | `aria-label` (and `aria-keyshortcuts`), which drive the tooltip |
| A per-component z-index ladder | Overlays in the top layer, stacked in open order |
| Hand-built modals without focus trap or `aria-modal` | A native `<dialog>` modal: inert background, Escape, focus restore |
| A `<details>` menu that opens off-screen | `x3ui-menu`, which flips, shifts and caps height to the visual viewport |
| Actions that cannot be taken yet | Render them when they can be (ratings appear after the answer is revealed) |
| A disabled "coming soon" control | Nothing, until the feature exists |
| A permanent line of small print ("By sending you agree…") | `ui.acknowledge` the first time it matters |
| Hand-written outside-click, Escape and arrow handling | `popover="auto"` for light dismiss and Escape, `x3ui-menu` for arrow keys |
| A keydown switch per app | [Key bindings](./?c=%2Fkey-bindings.md) driver bindings, which handle editable targets, IME and key repeat |

See also: [Mobile vs desktop](./?c=%2Fmobile-desktop.md) for how each level adapts, [Visual design](./?c=%2Fvisual-design.md) for layout within a view.

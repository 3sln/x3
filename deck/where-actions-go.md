---
title: Where actions go
summary: "The disclosure ladder: which level of the screen each action lives on, when it moves up, and the two ways into every hidden action."
tags: [design]
slug: where-actions-go
---

# Where actions go

Place each action by the ladder below, not by taste. The lower the level, the more visible it is.

| Level | What goes here | Phone | Desktop |
|---|---|---|---|
| **L0 Canvas** | The content and the one primary action | Primary action full width in the thumb zone | Primary action near the content, with its key hint |
| **L1 Chrome** | Actions on the whole view, used in most sessions | Up to 3 icon buttons in the top bar (one is overflow) | Up to 7 toolbar actions, the rest in overflow |
| **L2 Overflow** | View actions used now and then | Bottom sheet | Popover menu with key hints |
| **L3 Context** | Actions on one object (a row, a card) | A muted overflow button on the row; long-press as a shortcut | A button on hover or focus, right-click, Shift+F10 |
| **L4 Detail** | An object's full properties | Sheet, or a pushed view for a form | Inspector panel or popover |
| **L5 Everything** | Every command, searchable | [App search](./?c=%2Fapp-search.md) | [Command palette](./?c=%2Fcommand-palette.md) |

**Moving up a level.** Move an action up only when it is used in most sessions of the view *and* hiding it would break a flow while looking at the content. Importance alone is not a reason: destructive actions move *down*, into L3 or behind Undo. Where L1 has a limit, give items a priority ([Toolbar](./?c=%2Ftoolbar.md)) and let the width decide; don't write a breakpoint per button.

**Two doors.** Every hidden action has a visible way in (an overflow button, a row button, a tab) and, on desktop, a shortcut or a palette entry. Long-press and right-click are shortcuts, never the only way in.

**The nook is not a level.** Place every action as if there were no [nook](./?c=%2Fnook.md). It is an alternative some people turn on, and it then folds the navigation and L2's page actions into one launcher. An action that only the nook offers is out of reach for everyone else.

**Only what can be done now.** Render an action when it can be taken: ratings appear after the answer is revealed. A feature that doesn't exist yet has no control, not a disabled one.

**One way on a screen.** What a bar shows, its own ⋯ doesn't repeat, and "+" beside a list needs no "New…" in the list's menu. The same action twice is the first thing to remove.

**Findable, then hidden.** Before taking a button away, make its action a [command](./?c=%2Fcommands.md) so the palette finds it. A feature that was hidden and is now on has one row that says so where it works.

**Once, then never again.** Something a person accepts once (a privacy notice, terms) is `ui.acknowledge` the first time it matters ([Dialog](./?c=%2Fdialog.md)), never a permanent line of small print. The same goes for explanations and lists of keys: mark the fields that are required, not the ones that aren't. A hint that only points the way, like the nook's first-run banner, is dismissable and then gone.

| Avoid | Do |
|---|---|
| Forty visible toolbar buttons | `<x3-toolbar>` with priorities |
| A disabled "coming soon" control | Nothing, until the feature exists |
| "By sending you agree…" under every form | `ui.acknowledge` on the first send |
| A confirmation before every delete | Delete at once, with Undo in a [toast](./?c=%2Ftoast.md) |

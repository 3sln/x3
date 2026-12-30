---
title: Principles
summary: "Seven rules every 3sln screen follows: a minimal interface that loses no function."
tags: [design]
slug: principles
---

# Principles

3sln apps are minimal: as little interface as possible, with nothing a person needs taken away. Each rule below is one you can check on a screen; the details are in the other design cards. When agents design the screen, [UX design for agents](./?c=%2Fux-design-for-agents.md) says how to check that the rules held.

1. **The content is the hero.** The book, the card, the manuscript gets the space. Chrome is quiet: muted icons, no decoration, one accent. Check a screen with `filter: grayscale(1)`: it should still read.
2. **Every element earns its place.** If removing something loses nothing a person needs, remove it. No status line that doesn't change what they do next, no disabled "coming soon", no permanent UI for something done once: ask once with `ui.acknowledge` ([Dialog](./?c=%2Fdialog.md)).
3. **One primary action per view.** It gets the solid accent and, on a phone, the thumb zone. Everything else steps down: secondary, quiet, plain. One weight of emphasis per level: two things shouting at the same level means neither is.
4. **Quiet until needed.** What isn't used in most sessions waits one step away and appears on intent: an overflow menu, a hover, a long-press. Every hidden action still has a visible way in ([Where actions go](./?c=%2Fwhere-actions-go.md)). The default interface is the complete, discoverable one; people who want even less can turn on the [nook](./?c=%2Fnook.md), where an app offers it.
5. **Spacing before lines.** Group with space first, then a surface step; draw a line only when nothing else will do. Calm by default, dense on purpose: density is a scoped choice (`--x3-density`), never the result of cramming ([Layout](./?c=%2Flayout.md)).
6. **Keyboard and thumb are first-class.** Every action has a shortcut on desktop and a reachable target on a phone; neither is an afterthought of the other ([Mobile vs desktop](./?c=%2Fmobile-desktop.md)).
7. **Undo over confirm. The app declares, the system decides.** Act at once and offer Undo; confirm only what can't be undone. The app says *what* (priority, label, shortcut); x3 decides *how* (popover or sheet, how many toolbar items fit, which tooltip).

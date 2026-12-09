---
title: Media and empty states
summary: "How covers, images and icons sit in a screen, and what a screen shows before it has content."
tags: [design]
slug: media-empty-states
---

# Media and empty states

## Images and media

- **Fixed frames.** Covers, avatars and thumbnails use a fixed `aspect-ratio` and `object-fit: cover`.
- **An edge, not a border.** An image that might blend into the ground gets a faint inner edge: `outline: 1px solid color-mix(in oklch, var(--x3-fg) 10%, transparent); outline-offset: -1px`.
- **Keep text off artwork.** Put the title beside or below the cover. When text must sit on an image, put a scrim behind it and set `color-scheme: dark` on that region so the tokens flip.
- **Icons at their drawn size:** 16, 20 or 24px, always `<x3-icon>`, never a Unicode glyph (`☰`, `⋯`). A large feature icon is a 24px icon in a tinted circle, not one scaled up ([Icons](./?c=%2Ficons.md)).

## Empty states

- **One icon, one sentence, one action.** An empty deck says "No cards yet" with **Add card** as its `.x3-primary`.
- **Hide what has nothing to act on.** Filters, sort, tabs, bulk actions and search appear with the first item.
- **"No results" is not "empty".** Repeat the query and offer to clear filters, not to create.

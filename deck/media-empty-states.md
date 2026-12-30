---
title: Media and content states
summary: "How covers, images and icons sit in a screen, and what a region shows while it is empty, failing or waiting on a connection."
tags: [design]
slug: media-empty-states
---

# Media and content states

## Images and media

- **Fixed frames.** Covers, avatars and thumbnails use a fixed `aspect-ratio` and `object-fit: cover`.
- **An edge, not a border.** An image that might blend into the ground gets a faint inner edge: `outline: 1px solid color-mix(in oklch, var(--x3-fg) 10%, transparent); outline-offset: -1px`.
- **Keep text off artwork.** Put the title beside or below the cover. When text must sit on an image, put a scrim behind it and set `color-scheme: dark` on that region so the tokens flip.
- **Icons at their drawn size:** 16, 20 or 24px, always `<x3-icon>`, never a Unicode glyph (`☰`, `⋯`). A large feature icon is a 24px icon in a tinted circle, not one scaled up ([Icons](./?c=%2Ficons.md)).

## Empty states

- **One icon, one sentence, one action.** An empty deck says "No cards yet" with **Add card** as its `.x3-primary`.
- **Hide what has nothing to act on.** Filters, sort, tabs, bulk actions and search appear with the first item.
- **"No results" is not "empty".** Repeat the query and offer to clear filters, not to create.

## Errors

- **Say what failed and offer the fix.** "Couldn't load your messages" with **Retry**, not an error code. A warning says which thing, where, and what gives it away, and leads there: "Chapter 3 names the thief: 'Mara's gloves'", not "The secret is told".
- **Keep what is already shown.** A failed refresh leaves the content up and says so in a [toast](./?c=%2Ftoast.md) or a [callout](./?c=%2Fstatus.md); replace the content only when there is nothing to show.

## The content state

`.x3-state` is what a region shows instead of its content: a centred column of an icon (or a spinner), a `<strong>` title, a sentence and a `<div>` of actions. Use it for empty, error and connection states alike. It is styled by the status sheet, with the spinner ([Status](./?c=%2Fstatus.md#the-status-sheet)).

```html
<div class="x3-state">
  <x3-icon key="warning"></x3-icon>
  <strong>Open in another tab</strong>
  <p>Your inbox is open in another tab. Use it here instead?</p>
  <div><button class="x3-primary" data-command="inbox.useHere">Use here</button></div>
</div>
```

To announce a state that replaces content, keep a polite line (`<p class="x3-sr-only" role="status">`) in the page from the start and write the title into it. Don't make the whole content region live: every change to the list would be read out.

## Connection states

Content that waits on a live connection has three states besides live.

<deck-demo id="x3-connection" src="/demos/connection.js"></deck-demo>

| State | Show | Action |
|---|---|---|
| Connecting | A spinner and "Connecting…" in place of the content, only after about half a second, so a quick connection never flashes it | None |
| Offline | The content you have, and a toast that stays until you are back: "You're offline. We'll retry when you're back." | **Retry** on the toast |
| Open in another tab | The content state: "Open in another tab" and why | **Use here**, which takes the session over |

Register the actions as [commands](./?c=%2Fcommands.md) (`inbox.retry`, `inbox.useHere`) and point the buttons at them with `data-command`, so the command palette and the nook can run them too. On a toast, pass the same command as the action: `toaster.show(message, {timeout: 0, action: {label: 'Use here', run: () => ui.commands.invoke('inbox.useHere')}})`. On a server-rendered page, `ssr.state({busy: true, title: 'Connecting…'})` writes the connecting state.

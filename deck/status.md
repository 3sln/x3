---
title: Status
summary: "Badges, callouts, progress bars, spinners and meters: plain HTML with x3's classes, styled with no script."
tags: [core]
slug: status
---

# Status

Status pieces show the state of something: a badge on an account ("Past due"), a callout above a page ("Storage almost full"), a progress bar for an upload, a meter for a quota. Each is native HTML plus an x3 class, styled by x3's stylesheet, so it looks the same on a server-rendered page with no script, in an app, and inside a shadow root that adopts `ui.css.shadow`.

<deck-demo id="x3-status" src="/demos/status.js"></deck-demo>

```html
<span class="x3-badge x3-tone-success">Active</span>

<div class="x3-callout x3-tone-warning">
  <x3-icon key="warning"></x3-icon>
  <div><div><strong>Storage almost full</strong><p>Uploads stop at 10 GB.</p></div>
    <a class="x3-secondary" href="/storage">Manage storage</a></div>
</div>

<div class="x3-meter"><label for="seats">Seats</label><span id="seats-v">7 of 10</span>
  <meter id="seats" max="10" low="8" high="9" optimum="0" value="7" aria-describedby="seats-v"></meter></div>
```

## Tones

Add one tone class to a badge, a callout or a progress bar. Without one, the piece is neutral grey.

| Class | Use it for |
|---|---|
| (none) | Plain facts: Trial, Draft, 3 seats |
| `.x3-tone-info` | Something worth knowing: Beta, New, Pro |
| `.x3-tone-success` | Done or healthy: Active, Verified, Paid |
| `.x3-tone-warning` | Needs a look soon: Past due, Almost full, Expires in 3 days |
| `.x3-tone-attention` | Blocked until someone acts: Suspended, Payment failed, Over the limit |

Attention is the one red tone. Use it for a state that stops something, never to warn about a destructive action: "Delete" stays red only inside its own confirmation and as a destructive menu item ([Type and colour](./?c=%2Ftype-colour.md)). Colour is never the only signal: the words say the state, and a callout's icon says its tone in forced colours.

## Badges

A short label in a `<span class="x3-badge">`: one or two words, an optional icon before them. It is compact by default; set a `font-size` on it and its padding and height follow. In a table or list, put it in the status column or at the row's end.

## Callouts

A box in the flow of the page, never over content. Its children, in order: an icon, a `<div>` body, and an optional dismiss button.

- The body's first child is the words: a `<strong>` title and a `<p>`, or a `<p>` alone. The body's other children are actions (`.x3-secondary`, or one `.x3-primary`). They sit beside the words when there is room and under them when there is not.
- Pick the icon that says the tone: `info`, `check`, `warning` or `error`.
- A dismiss is a `.x3-quiet` button with `aria-label="Dismiss"` and the `close` icon, as the callout's last child. Remember the dismiss yourself (in a preference, or on the server) and leave the callout out next time. When the dismiss removes the callout, move focus to the next thing on the page.

A callout that is in the page when it loads needs no live role. To announce one that appears later, keep an element with `role="status"` in the page from the start and put the callout inside it. Use `role="alert"` only when the person must act at once, such as a form that failed to send.

## Progress and spinners

`<progress>` is styled as a thin bar in the accent. With `value` and `max` it shows how far along a task is; without `value` it sweeps, for work of unknown length. Put it in an `.x3-meter` row with its label and a value line ("3 of 8 files"), tied with `aria-describedby`, so screen readers read the name, the value and the words. A tone class recolours the fill.

`.x3-spinner` is a small ring, 1em across. Put a `<span class="x3-spinner" aria-hidden="true">` beside words that say what is happening ("Saving…"), or name it when it stands alone: `<progress class="x3-spinner" aria-label="Saving">`. In a button, set `aria-busy="true"` on the button too ([Conventions](./?c=%2Fconventions.md)).

With reduced motion, nothing sweeps or turns: an indeterminate bar is striped and it and the spinner pulse slowly.

## Meters

`<meter>` shows an amount against a limit. Its fill is the accent below `low`, the warning colour between `low` and `high`, and the attention colour past `high`, when `optimum` is below `low`. For a quota, set `optimum="0"`, `low` where it is worth a look and `high` near the limit.

```html
<div class="x3-meter"><label for="st">Storage</label><span id="st-v">9.1 GB of 10 GB</span>
  <meter id="st" max="10" low="8" high="9.5" optimum="0" value="9.1" aria-describedby="st-v"></meter></div>
```

`.x3-meter` lays out a label and a value line on one row and the bar under it, and can hold a hint after the bar. The value line keeps its own text direction, so "9.1 GB" reads correctly in right-to-left text.

### Usage by part

For several parts of one total (storage by kind, spend by service), use `.x3-segments` with one `<span>` per part, each with its share as `--x3-share`, and a `.x3-legend` list as its text. The bar is hidden from screen readers; the legend says the same thing in words, and the legend's swatches match the parts in order. The first three parts take the accent, a grey and the body colour; set `--x3-part` on a part (and its legend item) for another colour.

```html
<div class="x3-meter" role="group" aria-labelledby="use"><span id="use">Storage</span><span>9.2 GB of 10 GB</span>
  <div class="x3-segments" aria-hidden="true">
    <span style="--x3-share:58%"></span><span style="--x3-share:24%"></span><span style="--x3-share:10%"></span></div>
  <ul class="x3-legend"><li>Mail 5.8 GB</li><li>Files 2.4 GB</li><li>Photos 1 GB</li></ul></div>
```

The shares are inline styles, so a page whose content security policy blocks style attributes needs `style-src-attr` to allow them.

## Server-rendered pages

`@3sln/x3/ssr` writes each piece: `ssr.badge`, `ssr.callout`, `ssr.progress`, `ssr.spinner`, `ssr.meter` (with `parts` for the segmented bar) and `ssr.state` ([Server-rendered pages](./?c=%2Fserver-pages.md)).

## Forced colours

Badges and callouts get an outline, bars and meters draw in the system text colour on the system background, and the spinner keeps its arc. The words and icons carry the tone.

See also: [Media and content states](./?c=%2Fmedia-empty-states.md) for what a region shows while it is empty, failing or connecting.

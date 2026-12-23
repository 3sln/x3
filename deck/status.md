---
title: Status
summary: "Badges, callouts, progress bars, spinners and meters: plain HTML with x3's classes, styled by the opt-in status sheet with no script."
tags: [composition]
slug: status
---

# Status

Status pieces show the state of something: a badge on an account ("Past due"), a callout above a page ("Storage almost full"), a progress bar for an upload, a meter for a quota. Each is native HTML plus an x3 class, styled by the status sheet, so it looks the same on a server-rendered page with no script, in an app, and inside a shadow root that adopts the `status` sheet.

<deck-demo id="x3-status" src="/demos/status.js"></deck-demo>

## The status sheet

The pieces' styles are not in core: add the status sheet where you use them.

- **In an app**, install it once: it adopts the sheet into the document. A shadow root that shows the pieces adopts the `status` sheet itself.

  ```js
  import {install, norm, buttons} from '@3sln/x3';
  import {install as installStatus, status} from '@3sln/x3/status';

  const ui = install(document);
  installStatus(ui); // {dispose()}
  root.adoptedStyleSheets = [norm(root), buttons(root), status(root)]; // a shadow root with a callout and its action
  ```

- **On a server-rendered page**, ask for it in the head: `ssr.head({status: true})` (or `ssr.styleText({status: true})` for a static stylesheet). It goes in the same `<style data-x3>`, so it works with no script. A shadow root on that page adopts `status(root)`, as in an app.

Without the sheet, the classes do nothing. The colours are theme tokens, which every page has with or without the sheet (see [Tokens for your own status UI](#tokens-for-your-own-status-ui)).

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

`<meter>` shows an amount against a limit, in one of three colours that the browser picks from `low`, `high` and `optimum`:

| The value is | The fill is |
|---|---|
| In the optimum region | The accent |
| One region away from it | Amber, the warning tone: near the limit |
| Two regions away | Red, the attention tone: at or past the limit |

For a quota, where less is better:

- `optimum="0"`, so the low end is the good end.
- `low` where the amount is worth a look, such as 80% of the limit. At or below it, the fill is the accent; above it, amber.
- `high` just under the limit (`max`), such as `9999` for a limit of 10,000 or `9.99` for 10 GB. Above it, which means at the limit, the fill is red.

Don't set `high` well below the limit: red is for a quota that is used up and blocks something, and a quota that is nearly used up is amber. Say which it is in the value line too ("Limit reached"), since colour is never the only signal.

```html
<div class="x3-meter"><label for="sends">Monthly sends</label><span id="sends-v">9,600 of 10,000</span>
  <meter id="sends" max="10000" low="8000" high="9999" optimum="0" value="9600" aria-describedby="sends-v"></meter></div>
```

Here 9,600 is amber, 10,000 would be red, and 8,000 or less is the accent.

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

`@3sln/x3/ssr` writes each piece: `ssr.badge`, `ssr.callout`, `ssr.progress`, `ssr.spinner`, `ssr.meter` (with `parts` for the segmented bar) and `ssr.state` ([Server-rendered pages](./?c=%2Fserver-pages.md)). They need the status sheet: `ssr.head({status: true})`.

## Tokens for your own status UI

Each tone is a pair of theme tokens: a soft ground and a text colour for that ground and for every surface. The theme generator writes them for light and dark, for more contrast, and for forced colours, so status UI of your own that uses them is themed without the status sheet.

| Tone | Ground | Text and icons |
|---|---|---|
| Neutral | `--x3-surface-2` | `--x3-fg-muted` |
| Info | `--x3-info-soft` | `--x3-info-text` |
| Success | `--x3-success-soft` | `--x3-success-text` |
| Warning | `--x3-warning-soft` | `--x3-warning-text` |
| Attention | `--x3-danger-soft` | `--x3-danger-text` |

A meter's fills are `--x3-meter-ok` (the progress accent), `--x3-meter-high` (the warning text colour) and `--x3-meter-over` (the attention text colour). Body text (`--x3-fg`) is readable on every soft ground.

## Forced colours

Badges and callouts get an outline, bars and meters draw in the system text colour on the system background, and the spinner keeps its arc. The tone tokens become system colours. A meter near its limit and one at it look the same, so the value line says which; the words and icons carry the tone.

See also: [Media and content states](./?c=%2Fmedia-empty-states.md) for what a region shows while it is empty, failing or connecting.

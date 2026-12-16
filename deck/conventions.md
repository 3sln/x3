---
title: Conventions
summary: "The naming, markup, styling and event rules every x3 element follows, and your app code should too."
tags: [reference]
slug: conventions
---

# Conventions

The rules every x3 element follows. Follow them in your app code and it reads the same as the library.

## Names

Custom elements, their events and classes use `x3-` (`<x3-icon>`, `x3-select`, `.x3-primary`); tokens use `--x3-`, and an element's own knobs `--x3-<element>-` (`--x3-popover-max-inline-size`).

## Native HTML, one role class

Use `<button>`, `<a>`, `<input>`, `<dialog>` and `[popover]` directly, and add one role class. Custom elements wrap native ones, so `<form method="dialog">`, `autofocus` and `returnValue` work as usual, and any framework, or none, can drive them through attributes, properties and events.

```html
<button class="x3-primary">Save</button>
<button class="x3-quiet" aria-label="Close"><x3-icon key="close"></x3-icon></button>
<a class="x3-link" href="/help">Help</a>
```

- Buttons: `.x3-primary` (one per view), `.x3-secondary`, `.x3-quiet`, `.x3-danger`, and `.x3-plain` for an action nobody needs to notice first (Not now). A role class looks the same on an `<a>` as on a `<button>`. In forced colours `.x3-primary` stays filled, so the main action still stands out. Add `.x3-round` for transport buttons.
- Text: `.x3-link` for a standalone link, `.x3-prose` for long-form text, `.x3-sr-only` for text only screen readers read.
- An icon-only button is a role class, an `aria-label` and one icon.

## State and settings

- Show state with ARIA and native attributes: `aria-pressed`, `aria-current`, `disabled`.
- While a button's action runs, set `aria-busy="true"` on it: a role-class button dims and shows a progress cursor, stays focusable, and has a dashed border in forced colours. Nothing animates; add your own indicator if the wait is long.
- Settings for a region are inherited custom properties, not attributes: `color-scheme`, `--x3-density`, `--x3-contrast`, `--x3-icons`. They reach into shadow roots.
- An element's own current state is a custom state, styled with `:state()`: `x3-popover:state(sheet)`, `x3-icon:state(error)`.
- Data attributes carry behaviour: `data-tip` (tooltip), `data-close` (a dialog's return value), `data-priority` (toolbar overflow).

## Events

Elements fire composed `CustomEvent`s named `x3-*` (`x3-open`, `x3-close`, `x3-select`), so they cross shadow roots. Elements fire events; they do not take callback properties.

Custom drags follow [Gesture ownership](./?c=%2Fgesture.md).

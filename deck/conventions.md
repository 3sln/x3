---
title: Conventions
summary: "Prefixes, classes vs attributes, custom properties and states, events, native HTML first, and the gesture ownership rule."
tags: [core, conventions]
slug: conventions
---

# Conventions

## Prefixes

| Thing | Prefix | Example |
|---|---|---|
| Custom elements and their events | `x3ui-` | `<x3ui-icon>`, `x3ui-select` |
| Design tokens (owned by the whole family, including nook and apps) | `--x3-` | `--x3-accent` |
| Element-specific knobs | `--x3ui-<element>-` | `--x3ui-popover-max-inline-size` |
| Role and hook classes | `x3-` | `.x3-primary` |

Tokens use a different prefix from elements because tokens are the family's language (used by plain CSS in apps that never import an element), while elements belong to the package.

## Native HTML first

- No wrappers around native elements. There is no `x3ui-button` or `x3ui-input`: wrappers break forms, labels and focus. Use `<button>`, `<a>`, `<input>`, `<dialog>`, `[popover]` and add a role class.
- Elements are slot-based enhancements of native behaviour (a popover element uses the popover API, a dialog element wraps a real `<dialog>` in the **light DOM**, so `<form method="dialog">`, `autofocus` and `returnValue` just work).
- Overlays live in the top layer.
- Elements are plain custom elements with almost no internal rendering: they are slot-based wrappers around native behaviour, where a rendering library gains little. A library such as dodo fits the data-driven lists built on top (listboxes, command lists, palettes). Every element's contract is attributes, properties and events, so any dodo version, or none, can drive it.
- Base styles cover native fields at their intrinsic width (capped at `max-inline-size: 100%`, never stretched), `kbd`, and the focus ring. `accent-color: var(--x3-accent-graphic)` drives native checkboxes, radios and ranges.

## Classes for styling, attributes for behaviour

**Styling hooks are classes. Attributes carry behaviour, data or state.** One role class per role, applied to the native element:

```html
<button class="x3-primary">Save</button>
<button class="x3-quiet" aria-label="Close"><x3ui-icon key="close"></x3ui-icon></button>
<a class="x3-link" href="/help">Help</a>
```

| Class | Use |
|---|---|
| `.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger` | Button roles on `<button>` or `<a>` |
| `.x3-round` | Round shape (transport buttons) |
| `.x3-link` | A standalone text link (links are styled only inside `.x3-prose` or with this class) |
| `.x3-tone-danger` | Danger text in menus and rows |
| `.x3-prose` | The prose recipe |
| `.x3-anchored` | A native popover anchored to its invoker with CSS |
| `.x3-sr-only` | Visually hidden, still announced |

An icon-only button is a role class plus `aria-label` plus a lone icon; without the label it looks wrong, so accessibility is by construction. State stays on ARIA (`aria-pressed`, `aria-current`, `aria-disabled`, `disabled`). Attributes that remain are behaviour or data read by JS: `data-close` (close value), `data-tip` and `data-tip-placement` (tooltip text), `data-priority` (toolbar priority), `data-x3-layer="none"` (exclude an overlay from `ui.layers`), and `data-presentation` on a native `<dialog>` (a native element cannot carry custom states). Internal bookkeeping uses WeakSets, not DOM flags.

Do not write `data-variant`, `data-shape`, `data-tone`, `data-x3-scheme`, `data-x3-density` or `data-x3-contrast`: styling is classes, and scheme, density and contrast are the CSS properties `color-scheme`, `--x3-density` and `--x3-contrast`.

## Custom properties and states

- **Scoped settings are custom properties** that inherit, so they cross shadow roots: `--x3-density`, `--x3-contrast`, `--x3-icons`, and any element knob `--x3ui-<el>-*`.
- **Resolved state of a custom element is a custom state** (`ElementInternals`), not an attribute: `x3ui-popover` exposes `:state(sheet)` and `:state(top)` plus a `presentation` getter; `x3ui-icon` exposes `:state(pending)` and `:state(error)`.
- Prefer `::part()` and semantic tokens over new knobs.

## Events

Events are DOM `CustomEvent`s, **prefixed and composed** so they cross shadow roots: `x3ui-open`, `x3ui-close`, `x3ui-select` (`{value, item}`), `x3ui-icon-error`. Components emit events rather than take callback props, which keeps them version-neutral: any framework, dodo included, drives an element through attributes, properties and events.

## Gesture ownership

**A control reacts only to gestures that start on it.** A pointer that goes down elsewhere and is released over a control does not activate it. A **claimed gesture is exclusive**: once a component takes a gesture (a sheet drag, a long-press, a swipe), nothing else reacts to it, and the follow-up `click` is suppressed. Concretely:

- A scrim closes a dialog only if the pointer went *down* on the scrim too, so a text-selection drag that ends outside does not dismiss it.
- After a long-press opens a context menu, the click that follows is swallowed.
- System gestures (edge-back) are never overridden, and native long-press text selection is never hijacked.

## Authoring rules

- Hosts position, inner parts paint ([Install and styling](./?c=%2Finstall.md)).
- Component hosts do not set their own background or padding.
- Every hover style is gated by `@media (hover: hover)`; nothing requires hover.
- Forced colours are handled in base and in every component (`ButtonText` borders on role buttons, `Highlight`/`HighlightText` for pressed, current, checked and selected, `CanvasText` borders on float surfaces).

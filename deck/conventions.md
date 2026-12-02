---
title: Conventions
summary: "Naming prefixes, role classes, native HTML first, custom properties and states, events, and gesture rules."
tags: [core, conventions]
slug: conventions
---

# Conventions

The rules every @3sln/ui element follows, and that your app code should follow too.

## Prefixes

| Thing | Prefix | Example |
|---|---|---|
| Custom elements and their events | `x3ui-` | `<x3ui-icon>`, `x3ui-select` |
| Design tokens (shared by the library, nook and apps) | `--x3-` | `--x3-accent` |
| Element-specific knobs | `--x3ui-<element>-` | `--x3ui-popover-max-inline-size` |
| Role and hook classes | `x3-` | `.x3-primary` |

## Use native HTML

- Use `<button>`, `<a>`, `<input>`, `<dialog>` and `[popover]` directly and add a role class. There is no `x3ui-button` or `x3ui-input`.
- Custom elements add behaviour around native ones through slots. A dialog element wraps a real `<dialog>` in the light DOM, so `<form method="dialog">`, `autofocus` and `returnValue` work as usual.
- Overlays open in the browser's top layer.
- Every element is driven by attributes, properties and events, so any framework (dodo, another, or none) can use it.
- `base` styles native fields at their natural width (never wider than their container), `kbd` and the focus ring. Native checkboxes, radios and ranges use `accent-color: var(--x3-accent-graphic)`.

## Classes for styling, attributes for behaviour

Style with one role class on the native element:

```html
<button class="x3-primary">Save</button>
<button class="x3-quiet" aria-label="Close"><x3ui-icon key="close"></x3ui-icon></button>
<a class="x3-link" href="/help">Help</a>
```

| Class | Use |
|---|---|
| `.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger` | Button roles on `<button>` or `<a>` |
| `.x3-round` | Round shape (transport buttons) |
| `.x3-link` | A standalone text link. Links are styled only with this class or inside `.x3-prose` |
| `.x3-tone-danger` | Danger text in menus and rows |
| `.x3-prose` | Styled long-form text |
| `.x3-anchored` | A native popover anchored to its invoker |
| `.x3-sr-only` | Visually hidden, still read by screen readers |

- An icon-only button is a role class, an `aria-label` and one icon.
- Show state with ARIA and native attributes: `aria-pressed`, `aria-current`, `aria-disabled`, `disabled`.
- Data attributes carry behaviour or data:

| Attribute | Meaning |
|---|---|
| `data-close` | the value a dialog closes with |
| `data-tip`, `data-tip-placement` | tooltip text and placement |
| `data-priority` | toolbar overflow priority |
| `data-x3-layer="none"` | leave an overlay out of `ui.layers` |
| `data-presentation` | presentation of a native `<dialog>` |

Avoid `data-variant`, `data-shape`, `data-tone`, `data-x3-scheme`, `data-x3-density` and `data-x3-contrast`. Use a class for styling, and the CSS properties `color-scheme`, `--x3-density` and `--x3-contrast` for scheme, density and contrast.

## Custom properties and states

- **Settings for a region are custom properties.** They inherit into shadow roots: `--x3-density`, `--x3-contrast`, `--x3-icons`, and element knobs `--x3ui-<el>-*`.
- **An element's current state is a custom state**, not an attribute. Style it with `:state()`: `x3ui-popover` has `:state(sheet)` and `:state(top)` (plus a `presentation` getter); `x3ui-icon` has `:state(pending)` and `:state(error)`.
- Prefer `::part()` and the shared tokens over adding new knobs.

## Events

Elements fire `CustomEvent`s with the `x3ui-` prefix. They are composed, so they cross shadow roots: `x3ui-open`, `x3ui-close`, `x3ui-select` (`{value, item}`), `x3ui-icon-error`. Elements fire events; they do not take callback properties.

## Gesture ownership

**A control reacts only to gestures that start on it.** A pointer pressed elsewhere and released over a control does not activate it. **A claimed gesture is exclusive:** once a component takes a gesture (a sheet drag, a long-press, a swipe), nothing else reacts to it, and the click that follows is suppressed.

- A scrim closes a dialog only if the pointer also went down on the scrim, so a text selection that ends outside does not close it.
- After a long-press opens a context menu, the following click is ignored.
- System gestures (edge-back) and native long-press text selection are left alone.

## When you write components

- Hosts position, inner parts paint: no background or padding on a component host ([Install and styling](./?c=%2Finstall.md)).
- Put every hover style inside `@media (hover: hover)`. Nothing should need hover to work.
- Support forced colours: `ButtonText` borders on role buttons, `Highlight` / `HighlightText` for pressed, current, checked and selected, `CanvasText` borders on floating surfaces. `base` and every built-in component already do this.

See also: [Install and styling](./?c=%2Finstall.md), [Tokens](./?c=%2Ftokens.md).

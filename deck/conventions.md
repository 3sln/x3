---
title: Conventions
summary: "Naming prefixes, role classes, native HTML first, custom properties and states, events, and gesture rules."
tags: [design]
slug: conventions
---

# Conventions

The rules every x3 element follows, and that your app code should follow too.

## Prefixes

| Thing | Prefix | Example |
|---|---|---|
| Custom elements and their events | `x3-` | `<x3-icon>`, `x3-select` |
| Design tokens (shared by the library, nook and apps) | `--x3-` | `--x3-accent` |
| Element-specific knobs | `--x3-<element>-` | `--x3-popover-max-inline-size` |
| Role and hook classes | `x3-` | `.x3-primary` |

Elements and classes share the prefix but never a selector: `x3-icon` is the element, `.x3-icon` the class on a server-rendered icon `<svg>`. An element knob never takes the name of a token.

## Use native HTML

- Use `<button>`, `<a>`, `<input>`, `<dialog>` and `[popover]` directly and add a role class.
- Custom elements add behaviour around native ones through slots. A dialog element wraps a real `<dialog>` in the light DOM, so `<form method="dialog">`, `autofocus` and `returnValue` work as usual.
- Overlays open in the browser's top layer.
- Every element is driven by attributes, properties and events, so any framework (dodo, another, or none) can use it.
- `base` styles native fields at their natural width (never wider than their container), `kbd` and the focus ring. Native checkboxes, radios and ranges use `accent-color: var(--x3-accent-graphic)`.

## Classes for styling, attributes for behaviour

Style with one role class on the native element:

```html
<button class="x3-primary">Save</button>
<button class="x3-quiet" aria-label="Close"><x3-icon key="close"></x3-icon></button>
<a class="x3-link" href="/help">Help</a>
```

| Class | Use |
|---|---|
| `.x3-primary`, `.x3-secondary`, `.x3-quiet`, `.x3-danger`, `.x3-plain` | Button roles on `<button>` or `<a>`. `.x3-plain` is the lightest: muted text with no ground or box that underlines on hover, for an action nobody needs to notice first (Not now). Its hit area stays 44 px |
| `.x3-round` | Round shape (transport buttons) |
| `.x3-link` | A standalone text link. Links are styled only with this class or inside `.x3-prose` |
| `.x3-tone-danger` | Danger text, inside a destructive action's own confirmation step |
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

- **Settings for a region are custom properties.** They inherit into shadow roots: `--x3-density`, `--x3-contrast`, `--x3-icons`, and element knobs `--x3-<el>-*`.
- **An element's current state is a custom state**, not an attribute. Style it with `:state()`: `x3-popover` has `:state(sheet)` and `:state(top)` (plus a `presentation` getter); `x3-icon` has `:state(pending)` and `:state(error)`.
- Prefer `::part()` and the shared tokens over adding new knobs.

## Events

Elements fire `CustomEvent`s with the `x3-` prefix. They are composed, so they cross shadow roots: `x3-open`, `x3-close`, `x3-select` (`{value, item}`), `x3-icon-error`. Elements fire events; they do not take callback properties.

## Gesture ownership

A control reacts only to gestures that start on it, and a claimed gesture is exclusive. The rules and `ui.gesture.drag` are in [Gesture ownership](./?c=%2Fgesture.md).

See also: [Install and styling](./?c=%2Finstall.md), [Tokens](./?c=%2Ftokens.md).

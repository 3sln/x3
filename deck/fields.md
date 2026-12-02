---
title: Fields
summary: "One field schema and one set of controls for settings, command parameters and quick adjustments; apps add their own types and controls."
tags: [composition, fields, settings, drivers]
slug: fields
---

# Fields

A field describes one value someone can change: its type, label, limits and options. `@3sln/ui/fields` turns a field into a control that reads a [cell](./?c=%2Fcell.md) and writes through a function you give it. [Settings](./?c=%2Fsettings.md) use it for their screen and search rows; command parameters and the nook's quick adjustments use the same schema and controls.

<deck-demo id="x3ui-fields" src="/demos/fields.js"></deck-demo>

```js
import * as fields from '@3sln/ui/fields';
import {cell} from '@3sln/ui/cell';

const fl = fields.install(ui);
const speed = cell(1);
const el = fl.control(
  {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
  {cell: speed, set: v => speed.setValue(v), surface: 'row', signal},
);
form.append(el);
```

Adopt `fl.css.fields` in the document or shadow root that shows the controls.

## The schema

```js
{id, label, type, default?, description?, options?, min?, max?, step?, maxLength?, format?, control?}
```

| Key | Meaning |
|---|---|
| `id` | identity (a setting's id, a parameter's name) |
| `label`, `description` | text, or a cell of text |
| `type` | `toggle`, `choice`, `range`, `number`, `text`, `color`, or a type you added |
| `options` | for a choice: `[{value, label}]`, or a cell of them |
| `min`, `max`, `step` | for a range (required) or a number |
| `maxLength` | for text |
| `format(value)` | how the value reads, such as `v => v + '×'` |
| `control` | this field's own control (see Controls) |

| Type | Value | Built-in control |
|---|---|---|
| `toggle` | `true` / `false` | a switch (`role="switch"`) |
| `choice` | an option's `value` | a select; in a quick pick, the options as rows |
| `range` | a number from `min` to `max` | a slider with a readout; in a quick pick, steps and "Set to" |
| `number` | a number (within `min`/`max` if given) | a number field; in a quick pick, type a value |
| `text` | a string | a text field; in a quick pick, type a value |
| `color` | `#rrggbb` | a colour well; in a quick pick, type a hex value |

In development, `fl.check(field)` (and every settings definition) throws a `TypeError` that names the field: an unknown type, a choice without options, a range without `min`/`max`, a function where a cell belongs, a default that is not valid.

## Presentations

The same field shows differently depending on where it is:

| Presentation | Where |
|---|---|
| `inline` | a row in a list: label on one side, control on the other |
| `panel` | a field in a form or panel |
| `step` | a quick-pick step: the palette or search asks in its own field |
| `strip` | replaces the nook's quick strip after a tap |
| `drag` | the nook's drag-up fast path, laid out away from the finger |
| `hint` | the row shown while Alt is held |

`fl.presentation(field, {surface, input})` picks one: `surface` is `row`, `panel`, `palette`, `search` or `nook`, and `input` is `touch-drag`, `touch-tap`, `keyboard` or `pointer`. A row gets `inline`, a form `panel`, the palette and search `step`; in the nook a touch drag gets `drag`, a tap `strip` and the keyboard `hint`.

When a type has no control for the chosen presentation, the next one it has is used:

| Asked for | Then tries |
|---|---|
| `drag` | `strip`, `panel`, `step` |
| `strip` | `panel`, `step` |
| `hint` | `step`, `panel` |
| `panel` | `inline` |
| `inline` | `panel` |
| `step` | nothing: the surface offers another way (a toggle flips, a link opens) |

Add a rule for your own heuristics. Rules run newest first; returning `undefined` passes to the next:

```js
fl.resolve(({type, surface, count}) => (type === 'choice' && surface === 'row' && count <= 3 ? 'panel' : undefined));
```

## Controls

A control is a function:

```js
(field, {cell, set, surface, presentation, signal}) -> Element
```

- Read the value from `cell` (and repaint when it fires); write with `set(value)`.
- Let go of everything when `signal` aborts.
- Name the control by the field's label, keep it keyboard reachable, and show focus ([Accessibility](./?c=%2Faccessibility.md)).
- A `step` control returns a quick-pick step `{title, sources, onPick}` instead of an element ([Quick pick](./?c=%2Fpick.md)).
- Instead of a function, give a custom element's tag name: the element is created and gets `field`, `cell`, `set`, `surface`, `presentation` and `signal` as properties.

`fl.control(field, context)` makes the control: the field's own `control` first (a function or tag for every presentation but `step`, or `{[presentation]: control}`), then an app-wide override, then the type's.

## Your own types

```js
const off = fl.type('duration', {
  validate: v => (Number.isInteger(v) && v > 0 ? null : 'not a whole number of seconds'),
  format: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`,
  parse: text => { const [m, s = 0] = text.split(':').map(Number); return m * 60 + s; },
  controls: {inline: durationControl, panel: durationControl},
});
```

`validate` returns `null` or a short reason. `parse` turns typed text into a value (a step that types a value uses it). Replace a built-in control everywhere with `fl.override('toggle', 'inline', myToggle)`. Each returns a disposer.

## The driver

| Member | |
|---|---|
| `type(name, def)` | add a type; returns a disposer |
| `override(type, presentation, control)` | replace a control app-wide; returns a disposer |
| `resolve(rule)` | add a presentation rule; returns a disposer |
| `presentation(field, {surface, input, count})` | the presentation to use, or null |
| `control(field, context)` | the control (or step), or null |
| `check(field)` | the development check; returns the field |
| `validate(field, value)`, `format(field, value)`, `parse(field, text)` | the type's rules |
| `has(name)`, `types()` | registered types |
| `css.fields` | the controls' sheet |

The module also exports `argsField(commandState)`: a command's shortcut `args` as a field (a choice's options; a range's relative step as a number), the same shape the [keymap](./?c=%2Fkeymap.md) editor edits.

## See also

[Settings](./?c=%2Fsettings.md), [Commands](./?c=%2Fcommands.md), [Cells](./?c=%2Fcell.md).

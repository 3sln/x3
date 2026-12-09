---
title: Adaptive fields
summary: "Describe one editable value as a field, and get a control for it that adapts to where it appears: a preferences row, a form panel, a command parameter, a nook quick adjustment."
tags: [composition]
slug: adaptive-fields
---

# Adaptive fields

A field describes one value someone can change: its type, label, limits and options. `@3sln/ui/adaptive-fields` turns a field into a control that reads a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) and writes through a function you give it, and picks the control's shape from where it is shown. [Preferences](./?c=%2Fpreferences.md) use it for their rows, [command parameters](./?c=%2Fcommands.md) ask through it, and the [nook](./?c=%2Fnook.md) uses it for quick adjustments.

<deck-demo id="x3ui-adaptive-fields" src="/demos/adaptive-fields.js"></deck-demo>

```js
import * as adaptiveFields from '@3sln/ui/adaptive-fields';
import {cell} from '@3sln/dodo/reactive';

const fl = adaptiveFields.install(ui);
const signal = new AbortController().signal;   // aborts when the control goes away

const speed = cell(1);
const el = fl.control(
  {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
  {cell: speed, set: v => speed.setValue(v), surface: 'row', signal},
);
form.append(el);
```

Adopt `fl.css.fields` in the document or shadow root that shows the controls. Inline controls take their width from `--x3-field-inline-size` when a surface sets it, so a preferences row's controls line up.

## The schema

```js
{id, label, type, default?, optional?, description?, options?, search?, min?, max?, step?, maxLength?, format?, control?}
```

| Key | Meaning |
|---|---|
| `id` | identity (a preference's id, a parameter's name) |
| `label`, `description` | text, or a cell of text |
| `default` | the value until one is chosen, or a cell of it (a seek's default is the current position) |
| `optional` | `true`: a command asks for it only under **More options**, and it is never `required` in JSON Schema |
| `type` | `toggle`, `choice`, `range`, `number`, `text`, `color`, or a type you added |
| `options` | for a choice: `[{value, label, icon?, detail?, disabled?, why?, group?}]`, or a cell of them ([Select](./?c=%2Fselect.md)) |
| `search(text, {signal})` | for a choice too large to list (or remote): returns the matching options, or a promise of them. Any value it returns is valid; `options` are then the known ones, for labels |
| `min`, `max`, `step` | for a range (required) or a number; `min` and `max` may be cells (a seek's `max` is the duration) |
| `maxLength` | for text |
| `format(value)` | how the value reads: `v => v + '×'` |
| `control` | this field's own control (see Controls) |

| Type | Value | Control |
|---|---|---|
| `toggle` | `true` / `false` | a switch |
| `choice` | an option's `value` | a [select](./?c=%2Fselect.md) |
| `range` | a number from `min` to `max` | a slider with a readout |
| `number` | a number (within `min`/`max` if given) | a number field |
| `text` | a string | a text field |
| `color` | `#rrggbb` | a colour well |

In development, `fl.check(field)` (and every preferences definition) throws a `TypeError` naming the field for an unknown type, a choice without options, a range without `min`/`max`, a function where a cell belongs, or an invalid constant default.

Typed controls mark a value they cannot take with `aria-invalid` and say why beside the field. Escape drops a draft back to the stored value.

## Controls

`fl.control(field, context)` returns the control for a field, or `null` when the type has none for where it is shown:

```js
fl.control(field, {cell, set, surface, input, signal})
```

| Context | |
|---|---|
| `cell` | holds the value; the control repaints when it fires |
| `set(value)` | writes a new value |
| `surface` | where it is shown: `row`, `panel`, `palette`, `search` or `nook` (default `panel`) |
| `input` | `touch-drag`, `touch-tap`, `keyboard` or `pointer`, for surfaces that differ by input |
| `signal` | an `AbortSignal`; the control lets go of everything when it aborts |
| `title` | for a `step`: what the step is called (a command's label); default the field's label |

A field can carry its own control, or you can write one for a type. A control is a function `(field, {cell, set, surface, presentation, signal}) -> Element`: read from `cell`, write with `set`, name the control by the field's label, keep it keyboard reachable, and release everything on `signal`. Instead of a function, give a custom element's tag name: the element is created with those values as properties.

```js
fl.control({id: 'accent', label: 'Accent', type: 'color', control: (field, {cell, set, signal}) => accentPicker(cell, set, signal)}, ctx);
fl.override('toggle', 'inline', myToggle);   // replace a built-in control app-wide; returns a disposer
```

## Your own types

```js
const off = fl.type('duration', {
  validate: v => (Number.isInteger(v) && v > 0 ? null : 'not a whole number of seconds'),
  format: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`,
  parse: text => { const [m, s = 0] = text.split(':').map(Number); return m * 60 + s; },
  controls: {inline: durationControl, panel: durationControl},
});
```

`validate` returns `null` or a short reason. `parse` turns typed text into a value (a quick-pick step that asks for a value uses it). `controls` maps a presentation to a control. `jsonSchema(field)` (optional) returns the type's JSON Schema, for `toJSONSchema` below. `fl.type` returns a disposer.

A custom text control marks bad input with `fl.invalid(input, reason)` (using `fl.reason(field, text)` for the words) and stays above the on-screen keyboard with `fl.reveal(input, signal)`.

## Where a field shows

The same field takes a different shape depending on where it is:

| Surface | Shape |
|---|---|
| `row` | one line in a list: label on one side, control on the other (`inline`) |
| `panel` | a field in a form or panel |
| `palette`, `search` | a step in the [quick pick](./?c=%2Fpick.md): the field asks in its own input. A choice lists its options (numbered up to 7; past that the field says "Search {label}…"), a toggle lists On and Off, a range its steps; a number, text or colour is typed into the field itself. The step's `title` comes from the context (a command's label), else the field's label |
| `nook` | a button strip, a gesture or a held-key hint, depending on the input and how many options there are; a field the nook cannot show quickly opens as a step |

`fl.presentation(field, {surface, input, count, fields})` returns the shape that will be used: one of `inline`, `panel`, `step`, `strip`, `drag`, `hint`, or `null` when the type has no control for it. When a type has no control for the shape asked for, the nearest it has is used (`drag` falls back to `strip`, then `panel`, then `step`; `hint` to `step`, then `panel`; `panel` and `inline` to each other). Change the choice for your own cases with a rule: it gets `{field, type, surface, input, count, fields}`, newest rule first, and returns a presentation or `undefined` to pass on.

```js
fl.resolve(({type, surface, count}) => (type === 'choice' && surface === 'row' && count <= 3 ? 'panel' : undefined));
```

A control of your own for a type draws `inline` and `panel`; it gets a `step` from `fl.provide('step', {duration: durationStep})` if you want the palette to ask for it in its field. Without one, a command whose only param it is asks for it in a form, and among steps it keeps its value. A `step` control returns a [pick step](./?c=%2Fpick.md) instead of an element.

## The driver

| Member | |
|---|---|
| `control(field, context)` | the control (or step), or `null` |
| `type(name, def)` | add a type; returns a disposer |
| `override(type, presentation, control)` | replace a control app-wide; returns a disposer |
| `resolve(rule)` | add a presentation rule; returns a disposer |
| `provide(presentation, {[type]: control})` | give types that have no control for a presentation one (overrides still win) |
| `presentation(field, {surface, input, count, fields})` | the presentation to use, or `null` |
| `check(field)` | the development check; returns the field |
| `validate(field, value)`, `format(field, value)`, `parse(field, text)` | the type's rules |
| `reason(field, text)` | why `text` is not a value for the field, else `null` |
| `invalid(el, reason, at?)` | mark `el` invalid (`null` clears): `aria-invalid`, and the reason as an alert after `at` (default `el`) |
| `reveal(el, signal)` | keep `el`, or what is focused inside it, above the on-screen keyboard while it has focus |
| `has(name)`, `types()` | registered types |
| `typeOf(name)` | a registered type's definition (`{validate, format, parse, jsonSchema, controls}`), or `undefined` |
| `css.fields` | the controls' sheet |

The module also exports `paramsOf(item)` (what a surface item asks for: a command's `params`, or the one field a nook preference item is), `resolved(field)` (the field with `min` and `max` read now) and `read(v)` (a cell's value, or a plain value).

## JSON Schema

A list of fields, such as a [command's](./?c=%2Fcommands.md) `params`, maps to a JSON Schema object, so tools outside this UI (an agent's tool API, a server check) can use the same schema. `toJSONSchema(params, fl?)` is its own subpath, `@3sln/ui/adaptive-fields/json-schema`:

```js
import {toJSONSchema} from '@3sln/ui/adaptive-fields/json-schema';
toJSONSchema([{id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30}]);
// {type: 'object', properties: {minutes: {type: 'number', minimum: 5, maximum: 90, multipleOf: 5, title: 'Minutes', default: 30}}, additionalProperties: false}
```

| Type | JSON Schema |
|---|---|
| `toggle` | `{type: 'boolean'}` |
| `choice` | `oneOf: [{const: value, title: label}]`, and `type` when every value has the same one |
| `range` | `{type: 'number', minimum, maximum, multipleOf: step}` |
| `number` | `{type: 'number', minimum?, maximum?}` |
| `text` | `{type: 'string', maxLength?}` |
| `color` | `{type: 'string', pattern: '^#[0-9a-f]{6}$'}` |

Every property gets `title` (the label) and `description`; cells are read now. A constant `default` is included; a field without a `default` is `required` unless it is `optional`; a cell default is left out. A choice with `search` has no `oneOf`. A type you added maps with its `jsonSchema(field)`, found through the fields driver you pass as the second argument (`toJSONSchema(params, fl)`); without one, `toJSONSchema` throws a `TypeError` naming the field.

## See also

[Preferences](./?c=%2Fpreferences.md), [Commands](./?c=%2Fcommands.md), [Select](./?c=%2Fselect.md), [Nook](./?c=%2Fnook.md).

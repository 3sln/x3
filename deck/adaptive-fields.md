---
title: Adaptive fields
summary: "Describe one editable value as a field, and get a control for it that fits where it appears: a preferences row, a form, a command parameter or the nook."
tags: [composition]
slug: adaptive-fields
---

# Adaptive fields

A field is a small description of one value someone can change: its type, label, limits and options. `@3sln/x3/adaptive-fields` turns a field into a control that reads a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md), writes through a function you give it, and takes the shape that suits where it is shown. [Preferences](./?c=%2Fpreferences.md), [command parameters](./?c=%2Fcommands.md) and the [nook](./?c=%2Fnook.md) all use it.

<deck-demo id="x3-adaptive-fields" src="/demos/adaptive-fields.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import {install as installFields, adaptiveFields} from '@3sln/x3/adaptive-fields';
import {cell} from '@3sln/dodo/reactive';

const ui = install(document);
const fl = installFields(ui);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, adaptiveFields(document)];

const speed = cell(1), controller = new AbortController();
form.append(fl.control(
  {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
  {cell: speed, set: v => speed.setValue(v), surface: 'row', signal: controller.signal},
));
```

Abort the signal when the control goes away.

## The field

The keys people set: `id`, `label`, `type`, `default`, `description`, `options` (for a choice), `min`, `max` and `step` (for a range or number), `maxLength` (for text), `format(value)` for how the value reads, and `optional` (a command asks for it only under More options). Labels, options, `min` and `max` may be cells.

| Type | Value | Control |
|---|---|---|
| `toggle` | `true` / `false` | a switch |
| `choice` | an option's `value` | a [select](./?c=%2Fselect.md) |
| `range` | a number from `min` to `max` | a slider with a readout |
| `number` | a number | a number field |
| `text` | a string | a text field |
| `color` | `#rrggbb` | a colour well |

A choice too large to list takes `search(text, {signal})`, which returns the matching options.

Text and number fields save when the person leaves the field or presses Enter, and they are [owned inputs](./?c=%2Fowned-input.md): a cell that changes while someone types, or answers late, never overwrites the draft.

The `surface` in the control's context says where it is shown: `row` (label one side, control the other), `panel` (a form), `palette` or `search` (a step in the [quick pick](./?c=%2Fpick.md)), or `nook`.

## Recipe: a type of your own

```js
const off = fl.type('duration', {
  validate: v => (Number.isInteger(v) && v > 0 ? null : 'not a whole number of seconds'),
  format: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`,
  parse: text => { const [m, s = 0] = text.split(':').map(Number); return m * 60 + s; },
  controls: {inline: durationControl, panel: durationControl},
});
```

A control is `(field, {cell, set, signal}) => Element`: read from `cell`, write with `set`, name it by the field's label and let go of everything on `signal`. A custom text control can mark bad input with `fl.invalid(input, fl.reason(field, input.value))`, and bind its field with [`ownInput`](./?c=%2Fowned-input.md). Once the type exists, every preference, panel and command parameter can use it.

To change controls app-wide, `fl.override('toggle', 'inline', myToggle)` replaces a built-in one, and `fl.resolve(rule)` picks a different shape for your own cases. Both return disposers.

## Recipe: the same fields as JSON Schema

A list of fields, such as a command's `params`, maps to a JSON Schema object, for an agent's tool API or a server check:

```js
import {toJSONSchema} from '@3sln/x3/adaptive-fields/json-schema';

toJSONSchema([{id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30}]);
// {type: 'object', properties: {minutes: {type: 'number', minimum: 5, maximum: 90, multipleOf: 5, title: 'Minutes', default: 30}}, additionalProperties: false}
```

For a type you added, give it a `jsonSchema(field)` and pass the driver: `toJSONSchema(params, fl)`.

## Gotchas

- Adopt the `adaptiveFields` sheet in each document or shadow root that shows the controls; a shadow root adopts core's `fields`, `switches` and `focus` with it ([Sheets](./?c=%2Finstall.md)).
- `fl.control` returns `null` when the type has no control for that surface.
- An unknown type, a choice without options or a range without `min` and `max` throws a `TypeError` naming the field.

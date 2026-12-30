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

The keys people set: `id`, `label`, `type`, `default`, `description`, `hint` (what a typed step says under its field, such as "Name your deck"), `options` (for a choice), `min`, `max` and `step` (for a range or number: with a `step`, only `min` plus whole steps is valid), `minLength`, `maxLength`, `pattern` and `kind` (for text, below), `format(value)` for how the value reads, `optional` (a command asks for it only under More options) and `readOnly` (the control shows the value and cannot change it). Labels, options, `min` and `max` may be cells.

Text lengths count characters as people see them (an emoji is one). `pattern` is a regular expression the text must contain a match of; anchor it with `^…$` to match the whole text. `kind` checks a common shape and picks the input for it: `email`, `uri` (a URL field), `date` (`2026-12-31`, a date picker) or `date-time` (typed, `2026-12-31T09:30:00Z` or with an offset).

| Type | Value | Control |
|---|---|---|
| `toggle` | `true` / `false` | a switch |
| `choice` | an option's `value` | a [select](./?c=%2Fselect.md) |
| `range` | a number from `min` to `max` | a slider with a readout |
| `number` | a number | a number field |
| `text` | a string | a text field |
| `color` | `#rrggbb` | a colour well |

A choice too large to list takes `search(text, {signal})`, which returns the matching options.

Text and number fields save when the person leaves the field or presses Enter, and they are [owned inputs](./?c=%2Fowned-input.md): a cell that changes while someone types, or answers late, never overwrites the draft. Escape puts the saved value back; in a dialog's form it cancels the dialog too.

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

## Fields from JSON Schema

`@3sln/x3/adaptive-fields/json-schema` turns a JSON Schema object into fields, so a preferences section, a contract form or a command's params come from the schema your server already checks against.

<deck-demo id="x3-schema-fields" src="/demos/schema-fields.js"></deck-demo>

```js
import {fromJSONSchema, toValue, fromValue} from '@3sln/x3/adaptive-fields/json-schema';

const params = fromJSONSchema(schema);   // one field per property
const start = fromValue(params, saved);  // {[field id]: value}: seed one cell per field
// …a row per field with fl.control(f, {cell, set, surface: 'row', signal})…
const {value, errors} = toValue(params, Object.fromEntries(params.map(f => [f.id, cells[f.id].getValue()])));
for (const [id, why] of Object.entries(errors)) fl.invalid(inputs[id], fl.message(why));
```

| Schema | Field |
|---|---|
| `type: 'boolean'` | `toggle` |
| `enum`, or `oneOf` of `{const, title}` | `choice`, labelled by the titles |
| `type: 'number'` or `'integer'`, with `minimum`, `maximum` and `multipleOf` | `range` when both bounds are set and they are at most 100 steps apart, else `number`. `multipleOf` is the `step`; an integer steps by 1 and takes `exclusiveMinimum` and `exclusiveMaximum` too |
| `type: 'string'`, with `minLength`, `maxLength` and `pattern` | `text` with the same keys |
| `format`: `email`, `uri`, `date`, `date-time` | `text` with that `kind` |
| `format: 'color'`, or `pattern: '^#[0-9a-f]{6}$'` | `color` |
| `title`, `description`, `default`, `readOnly` | `label` (else the property name), `description`, `default`, `readOnly` |
| `required` | a property it leaves out, with no default, is `optional` |
| a nested object | its properties, each with `path` (the property names from the root), `groups` (each enclosing object's `{label, description, optional}`) and `group` (the nearest one's label). An object's `default` and `readOnly` reach its fields |
| `$ref: '#/…'` | followed within the document, with `title`, `description`, `default` and `readOnly` beside it applied |

A field's `id` is its JSON Pointer without the first slash, such as `client/email`.

These are ignored, since they change nothing a form shows or checks: `$schema`, `$id`, `$comment`, `$defs` and `definitions` (read through `$ref`), `examples`, `deprecated`, `writeOnly`, `additionalProperties` (a form gives only the properties it declares), and any `x-` key. Anything else throws a `TypeError` naming the JSON Pointer of what it cannot use, such as `"/properties/tags/type" is "array", which is not supported`. That includes arrays, `null`, a list of types, `anyOf`, `allOf`, `not`, `if`, `const` alone, a `format` not listed above, a keyword on a type it does not apply to, a `$ref` outside the document (nothing is ever fetched) and a circular `$ref`.

For a schema only your app understands, give your type `fromJSONSchema(schema, {pointer})`, returning the field's keys when it claims the schema and nothing otherwise, and pass the driver: `fromJSONSchema(schema, {types: fl})`. It is the mirror of `jsonSchema(field)`.

### Values

`toValue(params, values)` takes values by field id, either the cells' values or a form post (`FormData`, `URLSearchParams`), and returns `{value, errors}`: one value with each field at its path, and, by field id, why a value is missing or wrong. `fl.message(why, at)` gives that reason as a sentence in the language of `at` (default the page's). Use `value` only when `errors` is empty.

- A missing value takes the field's default; empty text counts as missing; in a form post, an unchecked toggle is `false`.
- A `readOnly` field is left out of `value`.
- An optional object is left out when none of its fields has a value; otherwise its required fields are asked for.

`fromValue(params, value)` goes the other way, for the values a form starts from.

### On a server

The same fields render as a form that works with no script ([Server-rendered pages](./?c=%2Fserver-pages.md)), named by field id, and the post reads back through `toValue`:

```js
import {ssr} from '@3sln/x3/ssr';

const params = fromJSONSchema(schema);
const page = `<form method="post">${ssr.controls(params, {values: fromValue(params, saved)})}<button class="x3-primary">Save</button></form>`;
// when the form is posted
const {value, errors} = toValue(params, await request.formData());   // errors: show the form again with {errors}
```

### Back to JSON Schema

A list of fields, such as a command's `params`, maps to a JSON Schema object, for an agent's tool API or a server check:

```js
import {toJSONSchema} from '@3sln/x3/adaptive-fields/json-schema';

toJSONSchema([{id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30}]);
// {type: 'object', properties: {minutes: {type: 'integer', minimum: 5, maximum: 90, multipleOf: 5, title: 'Minutes', default: 30}}, additionalProperties: false}
```

Fields with a `path` sit in nested objects again. A field with a default is not listed as required: a missing value takes the default. For a type you added, give it a `jsonSchema(field)` and pass the driver: `toJSONSchema(params, fl)`.

## Gotchas

- Adopt the `adaptiveFields` sheet in each document or shadow root that shows the controls; a shadow root adopts core's `fields`, `switches` and `focus` with it ([Sheets](./?c=%2Finstall.md)).
- `fl.control` returns `null` when the type has no control for that surface.
- An unknown type, a choice without options or a range without `min` and `max` throws a `TypeError` naming the field.

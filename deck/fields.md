---
title: Fields
summary: "One field schema and one set of controls for settings, command parameters and quick adjustments; apps add their own types and controls."
tags: [composition, fields, settings, drivers]
slug: fields
---

# Fields

A field describes one value someone can change: its type, label, limits and options. `@3sln/ui/fields` turns a field into a control that reads a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md) and writes through a function you give it. [Settings](./?c=%2Fsettings.md) use it for their screen and search rows; command parameters and the nook's quick adjustments use the same schema and controls.

<deck-demo id="x3ui-fields" src="/demos/fields.js"></deck-demo>

```js
import * as fields from '@3sln/ui/fields';
import {cell} from '@3sln/dodo/reactive';

const fl = fields.install(ui);
const speed = cell(1);
const el = fl.control(
  {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
  {cell: speed, set: v => speed.setValue(v), surface: 'row', signal},
);
form.append(el);
```

Adopt `fl.css.fields` in the document or shadow root that shows the controls. The choice control is `<x3ui-select>`: the fields driver loads `@3sln/ui/select` the first time one is made (the element upgrades in place when it arrives), so an app that never shows a choice never loads it.

Every inline control (text, number, choice, range, colour) takes its inline size from `--x3-field-inline-size` when a surface sets it, so controls in a panel or a settings row line up; without it they keep their natural widths.

## The schema

```js
{id, label, type, default?, description?, options?, min?, max?, step?, maxLength?, format?, control?}
```

| Key | Meaning |
|---|---|
| `id` | identity (a setting's id, a parameter's name) |
| `label`, `description` | text, or a cell of text |
| `type` | `toggle`, `choice`, `range`, `number`, `text`, `color`, or a type you added |
| `options` | for a choice: `[{value, label, icon?, detail?, disabled?, why?, group?}]`, or a cell of them (see [Select](./?c=%2Fselect.md)) |
| `min`, `max`, `step` | for a range (required) or a number |
| `maxLength` | for text |
| `format(value)` | how the value reads, such as `v => v + '×'` |
| `control` | this field's own control (see Controls) |

| Type | Value | Built-in control |
|---|---|---|
| `toggle` | `true` / `false` | a switch (`role="switch"`) |
| `choice` | an option's `value` | a [select](./?c=%2Fselect.md) (filterable when the list is long, with icons and details if the options carry them); in a quick pick, the options as rows |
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
| `drag` | the nook's slide-inward fast path, laid out away from the finger |
| `hint` | the row shown while Alt is held |

`fl.presentation(field, {surface, input, count, fields})` picks one: `surface` is `row`, `panel`, `palette`, `search` or `nook`; `input` is `touch-drag`, `touch-tap`, `keyboard` or `pointer`; `count` is the number of options (read from the field when left out) and `fields` how many fields are asked together (default 1).

| Surface | Field | `touch-drag` | `touch-tap`, `pointer` | `keyboard` |
|---|---|---|---|---|
| `nook` | toggle, choice with few options, range | `drag` | `strip` | `hint` |
| `nook` | choice with more options than fit | `step` | `step` | `step` |
| `nook` | number, text, colour, your own types | `step` | `step` | `step` |
| `nook` | several fields | `panel` | `panel` | `panel` |
| `palette`, `search` | any (several: one step each) | `step` | `step` | `step` |
| `row` | any | `inline` | `inline` | `inline` |
| anything else | any | `drag` | `panel` | `panel` |

"Fit" is `FAST.dragMax` (6) for a drag, `FAST.stripMax` (5) for a tap or click, and `FAST.hintMax` (9) for the keyboard; a toggle counts as two options.

When a type has no control for the chosen presentation, the next one it has is used. `fl.presentation` returns the presentation that won, not the one asked for. The `strip`, `drag` and `hint` controls exist only once the nook has loaded them, so on a page without a nook a range, toggle or choice asked for `strip` or `drag` gets `panel`, and one asked for `hint` gets `step`. The live table in the demo writes such a cell as `panel ← strip`: the surface asked for `strip`, the type has no control for it, so `panel` is used.

A type with no control for the chosen presentation or for anything it falls back to (a type of your own that draws only `inline` and `panel` has no `step`) gets `null` from `fl.presentation` there: the palette and search then skip the field, and the demo's table writes `—`.

| Asked for | Then tries |
|---|---|
| `drag` | `strip`, `panel`, `step` |
| `strip` | `panel`, `step` |
| `hint` | `step`, `panel` |
| `panel` | `inline` |
| `inline` | `panel` |
| `step` | nothing: the surface offers another way (a toggle flips, a link opens) |

Add a rule for your own heuristics. A rule gets `{field, type, surface, input, count, fields}`; rules run newest first, and returning `undefined` passes to the next:

```js
fl.resolve(({type, surface, count}) => (type === 'choice' && surface === 'row' && count <= 3 ? 'panel' : undefined));
fl.resolve(({field, surface}) => (surface === 'nook' && field.id === 'player.seek' ? 'step' : undefined)); // always ask Seek in a list
```

### Fast-path controls

The nook's touch and keyboard layers give toggle, choice and range their `strip`, `drag` and `hint` controls when they load (`provide`, below); number, text and colour have none and use a step. They read like this:

| Presentation | Toggle and choice | Range |
|---|---|---|
| `strip` | the options as buttons, the current one pressed; ← → move between them | − and + buttons around a slider; the mouse wheel steps it |
| `drag` | the options stacked inward of the finger (above it for a strip along the bottom, below it for one along the top) and toward the side away from the thumb, with a magnified callout of the targeted one | a gauge beside the finger and the value in a bubble inward of it |
| `hint` | the options numbered 1 to n | the value, a bar, and ← → |

A `drag` control works while the finger is still down, so it gets more context and answers the nook's moves:

```js
(field, {cell, set, signal, origin: {x, y}, inward: {x, y}, side, tick}) -> Element  // inward: the unit vector the options open along (default up); side: +1 or -1, to the right or left of inward (away from the thumb)
el.move(x, y)       // the finger moved
el.end(commit)      // the finger lifted (commit: true) or the gesture was cancelled; call set(value) to commit
```

Select by how far the finger has travelled from `origin`, not by what is under it (the finger hides it). `dragSpots(n, {x, y, side, w})`, `dragPick(dx, dy, n)` and `rangeAt(dx, dy, {v0, min, max, step})` are the built-in geometry, worked out for "inward is up" and rotated to `inward` by the built-in controls, exported from `@3sln/ui/fields/fast` (with `provideFast(fl, ui)`, which the nook calls). A `hint` control answers `el.key(event)` with `'done'`, `'cancel'`, `true` (handled) or `false` (not its key), `el.end(commit)`, and `el.say`, the text a screen reader hears.

`FAST` (exported) holds the numbers: the option limits above, and the drag and range distances described on the [nook lab](./?c=%2Fnook-lab.md) card. It is read on every gesture, so changing it applies at once.

## Controls

A control is a function:

```js
(field, {cell, set, surface, presentation, signal}) -> Element
```

- Read the value from `cell` (and repaint when it fires); write with `set(value)`.
- Let go of everything when `signal` aborts.
- Name the control by the field's label, keep it keyboard reachable, and show focus ([Accessibility](./?c=%2Faccessibility.md)).
- A `step` control returns a quick-pick step `{title, sources, onPick}` instead of an element ([Quick pick](./?c=%2Fpick.md)).
- Typed controls (number, text) mark a value they cannot take with `aria-invalid` and say why beside the field (the type's `validate` reason, announced as an alert). Escape drops a draft back to the stored value and is consumed; with no draft it passes on. A custom text control does the same with `fl.invalid(input, reason)`, using `fl.reason(field, text)` for the words. A number's reason names its range: “Enter a number from 1 to 20”.
- A focused control scrolls into view above the on-screen keyboard, wherever the driver renders it (`fl.reveal(el, signal)` does the same for an input of your own).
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
| `presentation(field, {surface, input, count, fields})` | the presentation to use, or null |
| `reason(field, text)` | why `text` is not a value for the field (the type's `validate` reason), else null |
| `invalid(el, reason, at?)` | mark `el` invalid with `reason` (null clears it): `aria-invalid`, and the reason as an alert after `at` (default `el`), named by `aria-errormessage` |
| `reveal(el, signal)` | keep `el`, or what is focused inside it, above the on-screen keyboard while it has focus |
| `provide(presentation, {[type]: control})` | give types that have no control for a presentation one (app overrides still win) |
| `control(field, context)` | the control (or step), or null |
| `check(field)` | the development check; returns the field |
| `validate(field, value)`, `format(field, value)`, `parse(field, text)` | the type's rules |
| `has(name)`, `types()` | registered types |
| `css.fields` | the controls' sheet |

The module also exports `paramsOf(commandState)`: a command's [parameters](./?c=%2Fcommands.md) as fields (its `params`, or the one field a toggle, choice or range command is), and `argsField(commandState)`: a command's shortcut `args` as a field (a choice's options; a range's relative step as a number), the same shape the [keymap](./?c=%2Fkeymap.md) editor edits.

## See also

[Settings](./?c=%2Fsettings.md), [Commands](./?c=%2Fcommands.md), [Cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md).

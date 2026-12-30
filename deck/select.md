---
title: Select
summary: "<x3-select> replaces the native select: searchable when the list is long, with icons, details and custom rows."
tags: [composition]
slug: select
---

# Select

`<x3-select>` replaces the native `<select>`. Its list opens in a [popover](./?c=%2Fpopover.md), or a bottom sheet on a phone, and gains a filter field once the list is long. Options can carry an icon, a detail line or a reason they are unavailable. It takes part in forms like a native select: `name`, `value`, `required`, `disabled` and `form.reset()` all work.

<deck-demo id="x3-select" src="/demos/select.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as select from '@3sln/x3/select';

select.install(install(document));   // defines <x3-select>
```

```html
<label>Size
  <x3-select name="size" value="m">
    <option value="s">Small</option>
    <option value="m">Medium</option>
    <option value="xl" disabled data-why="Out of stock">Extra large</option>
  </x3-select>
</label>
```

## Options from code

Set `options` to an array of `{value, label, icon, detail, group, disabled, why}`:

```js
el.options = [
  {value: 'go', label: 'Go', icon: 'code', detail: '2009', group: 'Compiled'},
  {value: 'hs', label: 'Haskell', disabled: true, why: 'Not supported yet'},
];
el.addEventListener('change', () => save(el.value));
```

`options` can also be a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md), or `(query, {signal}) => Promise<options>` for a list loaded from a server as the user types. `value` keeps its type; the form submits its text.

## Attributes

- `placeholder`: start empty and show this text. Without it, the first enabled option is chosen, as in a native select.
- `search`: `auto` (a filter for long lists), `always` or `never`.
- `presentation`: `auto`, `popover` or `sheet`.

## Drawing rows yourself

```js
el.renderOption = option => { const row = document.createElement('span'); row.append(swatch(option.hex), option.label); return row; };
el.renderValue = option => labelWithSwatch(option);   // the closed control's content
```

The row keeps its role, check mark and keyboard behaviour. Give every option a `label`: type-ahead and the filter match on it.

## Styling

Size it with `inline-size` or `--x3-field-inline-size` (shared with the [adaptive fields](./?c=%2Fadaptive-fields.md), so a panel can give all its fields one width). Without either, it is as wide as its longest label, so it never resizes when the value changes. It is never wider than its container. Style its insides through parts such as `trigger`, `row` and `check`:

```css
x3-select::part(trigger) { border-radius: var(--x3-radius-full); }
```

## Gotchas

- Setting `value` from code fires no `input` or `change`; `choose(value)` does, as if the user picked it.
- A disabled option with a `why` is still reachable with the arrow keys, so the reason can be read.

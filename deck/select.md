---
title: Select
summary: "<x3ui-select> from @3sln/ui/select replaces the native <select>: searchable when the list is long, options with icons and details, custom rows, form-associated."
tags: [composition]
slug: select
---

# Select

`<x3ui-select>` is a choice control: a combobox that opens a listbox in a [popover](./?c=%2Fpopover.md) (a bottom sheet on small screens). It shows a filter field once the list is long, lets options carry an icon and a detail line, and lets you draw rows yourself. It takes part in forms like a native `<select>`: `name`, `value`, `required`, `disabled`, `form.reset()`, `:invalid`. The [adaptive fields](./?c=%2Fadaptive-fields.md) `choice` control is built on it.

<deck-demo id="x3ui-select" src="/demos/select.js"></deck-demo>

```js
import {install} from '@3sln/ui';
import * as select from '@3sln/ui/select';

const ui = install(document);
select.install(ui);   // defines <x3ui-select>; returns {css: {select}, dispose()}
```

```html
<label for="size">Size</label>
<x3ui-select id="size" name="size" value="m" required placeholder="Choose a size">
  <option value="s">Small</option>
  <option value="m">Medium</option>
  <optgroup label="Large">
    <option value="l">Large</option>
    <option value="xl" disabled data-why="Out of stock">Extra large</option>
  </optgroup>
</x3ui-select>
```

```js
const el = document.querySelector('x3ui-select');
el.options = [
  {value: 'js', label: 'JavaScript', icon: 'code', detail: '1995'},
  {value: 'go', label: 'Go', icon: 'code', detail: '2009', group: 'Compiled'},
  {value: 'rust', label: 'Rust', icon: 'code', detail: '2010', group: 'Compiled'},
  {value: 'hs', label: 'Haskell', disabled: true, why: 'Not supported yet'},
];
el.value = 'rust';
el.addEventListener('change', () => save(el.value));
```

## Options

An option is `{value, label, icon?, detail?, disabled?, why?, group?}`. `value` keeps its type (a number stays a number; the form submits its text). Give `options` as:

| Form | Use |
|---|---|
| an array | static data |
| a cell | the list follows it ([cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md)) |
| `(query, {signal}) => options \| Promise<options>` | async: asked when the popup opens and, debounced, as the user types; `signal` aborts a superseded request |
| child `<option>` and `<optgroup>` | plain HTML; `data-icon`, `data-detail` and `data-why` carry the extras; `selected` sets the initial value |

| Field | Meaning |
|---|---|
| `icon` | a ui icon name, or a node (cloned) |
| `detail` | a second line in the row, muted after the label in the trigger |
| `group` | options with the same consecutive `group` sit under one labelled heading; an ungrouped option after a group is set apart by a separator (Haskell above) |
| `disabled`, `why` | a disabled row cannot be chosen; its label is dimmed, and with a `why` the reason replaces its detail at full text contrast and is read once, as the row's description; arrow keys still reach it so the reason can be read |

When some options have an `icon`, the rows without one keep the icon column empty so labels line up.

With no value set and no `placeholder`, the first enabled option is current, as in a native select. With a `placeholder` the control starts empty. Async lists start empty.

## Search

Above 8 options the popup opens with a filter field at the top (a search icon and the placeholder "Search options"); below that there is none and typing jumps to an option instead. Matching ignores case and accents and looks at the label and the detail; matches are marked. No match shows "No matches", and clearing the filter brings back the whole list with the current option active.

| Attribute | |
|---|---|
| `search` | `auto` (default), `always` or `never`. An async list is always searchable |
| `search-threshold` | the option count above which `auto` shows the filter (default 8) |

The popup opens with the current option scrolled into view, and again when the filter is cleared. In a sheet the grip, title and filter stay put; only the options scroll, and while the filter has text the sheet keeps the height it had, so the field does not move as the list narrows. A row's detail and disabled reason wrap onto more lines (a long unbroken string breaks too) so it can be read in full.

**Closing.** Choosing an option, Escape, a click outside and Android Back close it; on a sheet the grip button does too, and there is no other close control ([Closing](./?c=%2Fmobile-desktop.md)).

Large lists stay fast: rows render once per query and the browser skips painting those off screen (1,000 options open in about 70 ms, including the key round trip).

## Custom rendering

```js
el.renderOption = (option, {selected, active, query}) => {
  const row = document.createElement('span');
  row.append(swatch(option.hex), option.label);
  return row;
};
el.renderValue = option => { /* the trigger's content */ };
```

`option` is the object you gave. The returned node becomes the row's content; the row itself stays `role="option"` with `aria-selected`, named from its text, and keeps its check mark and the keyboard behaviour. Give a `label` for every option: it is what type-ahead and the filter match.

## Keyboard

| Key | Closed | Open |
|---|---|---|
| `↓` `↑` `Alt+↓` `Enter` `Space` | open, current option active | `↓` `↑` move (no wrap); `Alt+↑` chooses |
| `Home` `End` | open at the first or last option | first or last option (in the filter they move the caret) |
| `PageUp` `PageDown` | open | move by a page |
| `Enter` | open | choose the active option and close |
| `Space` | open | choose, unless typing |
| letters | open and jump to a match (with a filter: start the filter) | type-ahead; with a filter they go into it |
| `Escape` | | close, no change, focus back on the trigger |
| `Tab` | | close, no change, and move on: one `Tab` from the filter or the list reaches the next control (`Shift+Tab` the previous) |

Without a filter, focus stays on the trigger and `aria-activedescendant` points into the list. With a filter, the filter field owns focus. A touch opens the list as a sheet (unless `presentation` says otherwise); a mouse press opens a popover even in a narrow frame, and the keyboard follows the window and does not focus the filter, which would raise the keyboard over the list; tap the filter to type. A sheet with no filter focuses the listbox. A mouse press focuses the trigger without scrolling the page, so a trigger partly under the edge still opens. Click or tap opens; choose a row by clicking it; click outside dismisses; scrolling the sheet chooses nothing. Directions mirror in right-to-left text.

## Forms and events

| Member | |
|---|---|
| `name`, `value`, `disabled`, `required`, `placeholder` | attributes and properties; `value` returns the option's own value, `''` when empty |
| `selectedOption` | the chosen option as you gave it, or `null` |
| `choose(value)` | choose as a user would (fires `input` and `change`) |
| `show()`, `hide()`, `open` | the popup |
| `validity`, `validationMessage`, `checkValidity()`, `reportValidity()`, `setCustomValidity()` | `required` with no value is `valueMissing` |
| `presentation` attribute | `auto`, `popover` or `sheet` (see [Popover](./?c=%2Fpopover.md)) |

After a failed submit (the `invalid` event) the trigger carries `aria-invalid="true"`, the error border and the validation message as its description, until the value is valid or the form resets (the `:state(user-invalid)` custom state mirrors it); apps can still set `aria-invalid` themselves. `input` then `change` bubble from the element when the user chooses a different option; preference `value` from code fires nothing. `form.reset()` goes back to the `value` attribute, the `selected` child, or empty. It is named by `<label for>`, a wrapping `<label>` (its own text, not the options inside it), `aria-labelledby` or `aria-label`, and carries `aria-describedby`, `aria-invalid` and `aria-errormessage` to its trigger; the host's description and the described-by texts reach the trigger's description once each, however many ways they were given.

## Styling

The trigger is the field look of the [base sheet](./?c=%2Finstall.md) (surface, line, radius, control height, focus ring), with the chevron padded like the text start. Size it with `inline-size`, or with `--x3-field-inline-size` (also used by every [adaptive fields](./?c=%2Fadaptive-fields.md) control, so a panel can ask for one width); without either, it is wide enough for the longest label, so it never resizes as the value changes. It never grows past its cell: in a narrow grid or flex cell a long value truncates with an ellipsis inside the trigger, and the icon and chevron stay visible. The detail gives way first: it shrinks, then hides, before the label truncates.

| Part | |
|---|---|
| `trigger`, `value`, `label`, `detail`, `icon`, `chevron` | the closed control |
| `popup`, `popup-surface` | the popover, and its surface |
| `filter-box`, `filter`, `list`, `message` | the filter field, the listbox, "No matches" and loading text |
| `row`, `check`, `group-label`, `match` | rows, the selected check, group headings, marked matches |

```css
x3ui-select::part(trigger) { border-radius: var(--x3-radius-full); }
x3ui-select::part(check) { color: var(--x3-accent); }
```

Colours come from tokens, so themes and the generator's output apply. In forced colours the active row is `Highlight`/`HighlightText` (its detail follows), the selected row is outlined with its check, the trigger uses system colours, and an invalid trigger shows an error icon and its message under the field; rows are at least 44px tall on coarse pointers, and nothing animates under reduced motion beyond the popover's own fade.

In a [toolbar](./?c=%2Ftoolbar.md) an `x3ui-select` is pinned like a native one and folds into More as a submenu of radio rows when it cannot keep its selected text readable.

## See also

[Adaptive fields](./?c=%2Fadaptive-fields.md), [Popover](./?c=%2Fpopover.md), [Toolbar](./?c=%2Ftoolbar.md), [Accessibility](./?c=%2Faccessibility.md).

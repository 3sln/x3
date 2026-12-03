---
title: Toolbar
summary: "<x3ui-toolbar> from @3sln/ui/toolbar is a row of actions that folds its lowest-priority buttons into a More menu when space runs out."
tags: [composition, toolbar, commands]
slug: toolbar
---

# Toolbar

A toolbar is a row of actions that never wraps or overflows. When space runs out, the lowest-priority buttons fold into a **More** menu. `install(ui, {commands})` from `@3sln/ui/toolbar` defines `<x3ui-toolbar>` and returns its driver (`commands`, the [commands](./?c=%2Fcommands.md) driver its `data-command` buttons bind to; `css.toolbar`, the bar's stylesheet, which it adopts itself; `dispose()`).

<deck-demo id="x3ui-toolbar" src="/demos/toolbar.js"></deck-demo>

```html
<x3ui-toolbar aria-label="Format">
  <button class="x3-quiet" data-command="doc.undo" data-priority="6"><x3ui-icon key="undo"></x3ui-icon></button>
  <button class="x3-quiet" data-command="doc.redo" data-priority="5"><x3ui-icon key="redo"></x3ui-icon></button>
  <hr>
  <button class="x3-quiet" data-command="doc.bold" data-priority="4"><x3ui-icon key="bold"></x3ui-icon></button>
  <select aria-label="Size">...</select>
</x3ui-toolbar>
```

```js
import {install} from '@3sln/ui';
import * as toolbar from '@3sln/ui/toolbar';

const ui = install(document);
toolbar.install(ui, {commands: cmd});   // cmd: the commands driver
const bold = cell(false); // import {cell} from '@3sln/dodo/reactive'
cmd.register({name: 'doc.bold', label: 'Bold', kind: 'toggle', value: bold, run: v => bold.setValue(v)});
```

The toolbar has `role="toolbar"`; name it with `aria-label`. Its width must come from its container, not its content. It is a block-level flex box, so inside a flex parent give it `flex: 1; min-width: 0`.

## What folds

- Only buttons fold. A `<select>`, range or other control always stays visible. Keep these few and narrow: if they fill the bar, every button folds.
- `data-priority` is a number, default 0; higher stays visible longer. Buttons are kept from the highest priority down, and the first one that does not fit stops the fill, so a small low-priority button never appears while a higher one is folded. Among equal priorities the later button folds first.
- Visible items stay in DOM order, and the menu lists folded items in DOM order.
- An `<hr>` (or `role="separator"`) shows only between two visible items. In the menu it becomes a separator between the entries it divided.
- The toolbar never unhides an item you hid. Items hidden by CSS (a media query, a `:state()` rule) neither show nor appear in the menu.

Adding or removing children lays the bar out again. Call `refresh()` after changes it cannot see, such as a label or font that changes widths, or a new `data-priority`.

`toolbar.folded` lists the folded buttons. The `x3ui-overflow` event (bubbling, composed, `detail.folded`) fires when that set changes.

## The More menu

Folded buttons appear as entries in an [`<x3ui-menu>`](./?c=%2Fmenu.md):

- The label comes from the button's `aria-label` or text, and the icon is kept.
- A toggle button (`aria-pressed`) becomes a `menuitemcheckbox`.
- A **choice button** (`<button value="left" data-command="doc.align">`, one per option of a `choice` command, pressed while the command's value equals its `value`) becomes a `menuitemradio`, checked on the current option.
- Choosing an entry calls `.click()` on the original button.

With [commands](./?c=%2Fcommands.md), wire the command and nothing else:

- The toolbar binds every button with `data-command="name"` (`cmd.bind`, on the commands driver the toolbar was installed with): its label (when the button has none), `aria-pressed`, and a disabled reason.
- The button and its menu entry update together when the command changes, from a key press, another surface or code. A disabled command shows disabled, with its reason, in both. Either one runs the command once.
- Buttons you bind yourself (`cmd.bind(button, name)` or `bindAll`) work the same. Buttons without a command are mirrored too; their state is read when the menu opens.

## Keyboard and focus

The toolbar is **one tab stop**. Tab enters on the control that last had focus (the first, initially); the next Tab leaves.

| Key | Action |
|---|---|
| Forward / back arrow | Next / previous control, including More, wrapping at the ends (Right is forward in LTR, Left in RTL) |
| Home / End | First / last control |
| ArrowDown on More | Open the menu |

Fields (a `select`, a text or range input) keep their own arrow keys, so they stay in the normal tab order; the arrow keys still reach them from a neighbouring button. If the focused button folds away, focus moves to the More button.

## Touch, direction and shadow roots

- With a coarse pointer every control, including More, is at least `--x3-hit` in size, and the bar is that tall.
- The bar follows `dir`: in RTL, More stays at the inline end (the left), the arrow keys mirror, and the menu opens from the end edge.
- It works inside shadow roots.

## How many to show

Aim for at most 3 visible actions on a phone and 7 on a desktop (the [disclosure ladder](./?c=%2Fprinciples.md)). In development the toolbar warns once when a bar that folds nothing shows more. Give some actions a lower `data-priority`, or make the bar narrower.

## Parts, text and tokens

Parts: `more` (the overflow button) and `menu`. "More actions" is translated from the shipped catalogue (`x3ui` scope). Tokens: `--x3-space-1` (gap), `--x3-hit`, `--x3-line`.

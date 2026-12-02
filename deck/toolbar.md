---
title: Toolbar
summary: "<x3ui-toolbar> from @3sln/ui/toolbar: priority overflow into a menu, one tab stop with arrow keys, and buttons that share their command with their overflow entry."
tags: [composition, toolbar, commands]
slug: toolbar
---

# Toolbar

A toolbar is a row of actions that never wraps and never overflows the page. When space runs out the lowest priority buttons fold into a **more** menu, in an order you declared once. It is a composition: nothing loads until you import `@3sln/ui/toolbar`, which registers `<x3ui-toolbar>` for every package `install()` makes.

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
import '@3sln/ui/toolbar';

const ui = install(document);
ui.commands.register({name: 'doc.bold', label: 'Bold', kind: 'toggle', value: () => bold, run: v => { bold = v; }});
```

The toolbar is `role="toolbar"`; name it with `aria-label`. Give it a width from its container (it is a block-level flex box, so in a flex parent add `flex: 1; min-width: 0`): its size must not depend on its own content.

## What folds

- **Buttons fold, everything else is pinned.** A `<button>` child may fold. A `select`, a range or any other control stays put. Pinned controls are never traded for buttons, so keep them few and narrow; if they alone fill the bar, every button folds.
- **`data-priority`** is a number, default 0; higher stays longer. The fill is **strict**: items are admitted from the highest priority down, and the first one that does not fit ends it, so a small low-priority item can never sneak in beside a wide one that lost. The order of loss is the same every time.
- **Order never changes.** The visible items keep their DOM order. Among equal priorities the later one in the DOM folds first. The menu lists folded items in DOM order.
- **Separators.** An `<hr>` (or `role="separator"`) shows only between two visible items and collapses when a neighbour folds. In the menu it becomes a separator between the entries it used to divide.
- **Your own `hidden`** on an item is left alone; the toolbar only unhides what it hid.

Call `refresh()` after anything the toolbar cannot see: a label or font that changed widths, or a new `data-priority`. Adding or removing children lays out again by itself. Children hidden by CSS (a `:state()` recipe, a media query), not only by the `hidden` attribute, neither fold nor appear in the menu. The `x3ui-overflow` event (`detail.folded`; it bubbles and is composed, like every composition event) fires when the set of folded buttons changes, and `toolbar.folded` lists them.

## The menu and commands

Folded buttons are mirrored into an [`<x3ui-menu>`](./?c=%2Fmenu.md): the entry is labelled from the button's `aria-label` (or its text), keeps its icon, a toggle (`aria-pressed`) becomes a `menuitemcheckbox` with `aria-checked`, and choosing an entry calls `.click()` on the original. **Choice buttons** (`<button value="left" data-command="doc.align">`, one per option of a `choice` command: the bound button is pressed while the command's value equals its `value`) become `menuitemradio` entries, checked on the current option. So there is only ever one thing to wire.

With [commands](./?c=%2Fcommands.md) that one thing is the command:

- A button with `data-command="name"` is bound by the toolbar (`ui.commands.bind`), including its label from the command when the button has none, its `aria-pressed`, and a reason when disabled.
- The entry follows the button: when the command's state changes (a key press, another surface, an API call) the button and the entry repaint together, and a disabled command shows disabled, with its reason, in both. Clicking either runs the same command once.
- A button you bound yourself (`ui.commands.bind(button, name)` or `bindAll`) works the same. Buttons that are not commands are mirrored too; their state is re-read when the menu opens.

## Keyboard and focus

The toolbar is **one tab stop** (a roving tabindex): Tab enters on the last control that had focus (the first, to begin with) and the next Tab leaves. Within it the arrow keys move between controls and the more button, wrapping at the ends; Home and End jump to the first and last. The forward arrow is the right arrow in LTR and the left arrow in RTL. On the more button, ArrowDown opens the menu, and inside the menu the menu's own keys apply. If the focused control folds away, focus moves to the more button rather than being lost.

Fields (a `select`, a text or range input) keep their own arrow keys, so they stay in the normal tab order instead of the roving stop; the arrows reach them from a neighbouring button.

## Touch, direction, shadow roots

- On a coarse pointer every control, including the more button, gets at least the `--x3-hit` size, and the bar the same height.
- The row follows `dir`: the more button stays at the inline end (the left in RTL), the arrow keys mirror, and the menu opens from the end edge.
- It works inside a shadow root like any other element; the demo is exercised in light DOM and shadow roots, LTR and RTL.

## How many to show

The [disclosure ladder](./?c=%2Fprinciples.md) is guidance, not a limit: at most 3 visible actions on a phone and at most 7 on a desktop. The toolbar does not enforce it, since width decides what folds. In development it warns once when a bar that is not folding anything shows more than the guide for the current size; give some actions a lower `data-priority` or let the bar be narrower. Which actions earn a place at all is a [principles](./?c=%2Fprinciples.md) question; see also [Mobile and desktop](./?c=%2Fmobile-desktop.md).

## Parts and text

Parts: `more` (the overflow button) and `menu`. The strings "More actions" are translated from the shipped catalogue (`x3ui` scope) and follow the page's locale. Tokens: `--x3-space-1` (gap), `--x3-hit`, `--x3-line`.

---
title: Toolbar
summary: "<x3ui-toolbar> from @3sln/ui/toolbar is a row of actions that folds its lowest-priority buttons into a More menu when space runs out."
tags: [composition]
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
import {cell} from '@3sln/dodo/reactive';

const ui = install(document);
toolbar.install(ui, {commands: cmd});   // cmd: the commands driver (see Install)
const bold = cell(false);                // the app's own state
cmd.register({name: 'doc.bold', label: 'Bold', icon: 'bold', run: () => bold.setValue(!bold.getValue())});
const boldBtn = document.querySelector('[data-command="doc.bold"]');
bold.onDirty(() => boldBtn.setAttribute('aria-pressed', String(bold.getValue())));   // pressed state is the app's
```

The toolbar has `role="toolbar"`; name it with `aria-label`. Its width comes from its container, never from its items: the bar is size-contained on the inline axis (`contain: inline-size`), so a grid track, an auto or percentage width, or a window resize all give it the width it folds against. It is a block-level flex box that fills its container.

**Layout.** Inside a flex row give the toolbar `flex: 1`: a flex item with no width measures zero, so only More shows (the bar never goes below the width of More) and a development build warns once.

Item widths are measured once and again on `refresh()`, on child changes and when a CSS-hidden item becomes visible. A resize only folds again against those widths, so the fold depends on the width alone: it does not flicker at a boundary and `x3ui-overflow` stays quiet at rest.

## What folds

- Buttons fold by priority. A `<select>`, [`<x3ui-select>`](./?c=%2Fselect.md), range or other field stays visible while it fits. Keep fields few and narrow: if they fill the bar, every button folds, and the fields then shrink so More stays inside the bar. A field never shrinks below its floor: a select's floor is its selected text plus padding and chevron (the value stays readable), any other field's is about 4em.
- A `<select>` or `<x3ui-select>` that cannot keep its floor moves into More as a submenu named by its `aria-label`: radio rows, the current option checked, and choosing one changes the real select (`input` then `change` fire). The entry shows the current value. Any other field that cannot keep its floor hides (a development build warns once), so give its action another route.
- The bar keeps its height when only More is left.
- `data-priority` is a number, default 0; higher stays visible longer. Buttons are kept from the highest priority down, and the first one that does not fit stops the fill, so a small low-priority button never appears while a higher one is folded. Among equal priorities the later button folds first.
- Visible items stay in DOM order, and the menu lists folded items in DOM order.
- An `<hr>` (or `role="separator"`) shows only between two visible items; the toolbar marks it `aria-orientation="vertical"`. In the menu it becomes a separator between the entries it divided.
- The toolbar never unhides an item you hid. Items hidden by CSS (a media query, a `:state()` rule) neither show nor appear in the menu.

Adding or removing children lays the bar out again. Call `refresh()` after changes it cannot see, such as a label or font that changes widths, or a new `data-priority`.

`toolbar.folded` lists the folded buttons and selects. The `x3ui-overflow` event (bubbling, composed, `detail.folded`) fires when that set changes.

## The More menu

Folded buttons appear as entries in an [`<x3ui-menu>`](./?c=%2Fmenu.md):

- The label comes from the button's `aria-label` or text, and the icon is kept. Plain and checkable entries share one text column.
- A button's shortcut (its `aria-keyshortcuts`, which the commands driver sets from the command's keys) shows as the entry's platform-formatted hint and `aria-keyshortcuts`, as in any [menu](./?c=%2Fmenu.md).
- On a phone the menu is a bottom sheet titled with the toolbar's `aria-label`.
- A toggle button (`aria-pressed`) becomes a `menuitemcheckbox`.
- A pressed button with a `value` (`<button value="left" data-command="doc.align" aria-pressed="true">`, one per option of a command whose param is a choice; the app sets `aria-pressed` on the current one) becomes a `menuitemradio`, checked on the pressed one.
- Choosing an entry calls `.click()` on the original button and closes the menu, even when that makes the command unavailable (Undo with nothing left to undo).

With [commands](./?c=%2Fcommands.md), wire the command and nothing else:

- The toolbar binds every button with `data-command="name"` (`cmd.bind`, on the commands driver the toolbar was installed with): its label (when the button has none), its shortcut and a disabled reason. A `<button value>` passes its value as the command's one param. Pressed state (`aria-pressed`) is the app's own, set from its own cell.
- The button and its menu entry update together when the command changes, from a key press, another surface or code. Either one runs the command once.
- A [preference](./?c=%2Fpreferences.md) in the bar is a field: its control from the adaptive fields driver (`fl.control(prefs.field(id), {cell: prefs.cell(id), set: v => prefs.set(id, v), surface: 'row'})`) edits the preference and folds like any other field.
- A quiet button that is unavailable dims its icon and label, never its focus ring. A command that is unavailable shows its reason (`aria-description`) wherever the control is: the tooltip reads "Undo — Nothing to undo" (hover, keyboard focus and touch long-press), and the entry in More shows the reason under its label. The entry stays reachable with the arrow keys and cannot be activated.
- Buttons you bind yourself (`cmd.bind(button, name)` or `bindAll`) work the same. Buttons without a command are mirrored too; their state is read when the menu opens.

## Keyboard and focus

The toolbar is **one tab stop**. Tab enters on the control that last had focus (the first, initially), More included: fields before it are skipped on the way in and stay in the tab order once focus is inside; the next Tab leaves.

| Key | Action |
|---|---|
| Forward / back arrow | Next / previous control, including More, wrapping at the ends (Right is forward in LTR, Left in RTL) |
| Home / End | First / last control |
| ArrowDown on More | Open the menu |

In the menu, Up, Down, Home, End and typing a name also reach unavailable entries.

Fields (a `select`, a text or range input) keep their own arrow keys, so they stay in the normal tab order; the arrow keys still reach them from a neighbouring button. A closed `select` keeps only Up and Down: Left, Right, Home and End move on from it. If the focused button folds away, focus moves to the More button. If More goes away while it, or its menu, has focus (the bar widened), focus moves to the button that was focused in the menu, else the last button, and the menu closes. Focus never falls to the page.

## Touch, direction and shadow roots

- With a coarse pointer every control, including More, is at least `--x3-hit` in size, and the bar is that tall.
- The bar follows `dir`: in RTL, More stays at the inline end (the left), the arrow keys mirror, and the menu opens from the end edge.
- In forced colours, icons take the text colour of the control, so a pressed button and a checked entry keep their contrast.
- It works inside shadow roots.

## How many to show

Aim for at most 3 visible actions on a phone and 7 on a desktop (the [disclosure ladder](./?c=%2Fprinciples.md)). In development the toolbar warns once when a bar that folds nothing shows more. Give some actions a lower `data-priority`, or make the bar narrower.

## Parts, text and tokens

Parts: `more` (the overflow button) and `menu`. "More actions" is translated from the shipped catalogue (`x3ui` scope). Tokens: `--x3-space-1` (gap), `--x3-hit`, `--x3-line`.

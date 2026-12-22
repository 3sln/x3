---
title: Toolbar
summary: "A row of actions that folds its least important buttons into a More menu when space runs out."
tags: [composition]
slug: toolbar
---

# Toolbar

`<x3-toolbar>` is a row of actions that never wraps or overflows: when space runs out, the lowest-priority buttons fold into a **More** menu. Its `data-command` buttons are bound to [commands](./?c=%2Fcommands.md), so a button and its entry in More share one label, shortcut and disabled reason.

<deck-demo id="x3-toolbar" src="/demos/toolbar.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as toolbar from '@3sln/x3/toolbar';
import {cell} from '@3sln/dodo/reactive';

const ui = install(document);
toolbar.install(ui);

const bold = cell(false);   // the app's own state
ui.commands.register({name: 'doc.bold', label: 'Bold', icon: 'bold', keys: ['Mod+B'], run: () => bold.setValue(!bold.getValue())});
const boldButton = document.querySelector('[data-command="doc.bold"]');
bold.onDirty(() => boldButton.setAttribute('aria-pressed', String(bold.getValue())));
```

```html
<x3-toolbar aria-label="Format">
  <button class="x3-quiet" data-command="doc.undo" data-priority="6"><x3-icon key="undo"></x3-icon></button>
  <button class="x3-quiet" data-command="doc.redo" data-priority="5"><x3-icon key="redo"></x3-icon></button>
  <hr>
  <button class="x3-quiet" data-command="doc.bold" data-priority="4"><x3-icon key="bold"></x3-icon></button>
  <x3-select aria-label="Text size"><option>Body</option><option>Large</option></x3-select>
</x3-toolbar>
```

## What you set

- `aria-label` on the bar: its name, and the title of the More sheet on a phone.
- `data-priority` on a button: a number, default 0; higher stays visible longer.
- `<hr>` between groups: a gap between visible groups, a separator in the menu.
- `aria-pressed` on a toggle button, from your own state: the menu entry becomes a checkbox. A set of pressed buttons with a `value` each becomes radio entries.

Fields (a select, [`<x3-select>`](./?c=%2Fselect.md), a range) stay on the bar while they fit; a select that no longer fits moves into More as a submenu. Keep fields few and narrow.

The bar is one tab stop; the arrow keys move along it, in the writing direction. The element's `folded` lists the folded items, and `x3-overflow` fires when that changes. Call its `refresh()` after a change it cannot see, such as a new label or font.

## Recipe: a preference on the bar

A [preference](./?c=%2Fpreferences.md) is a field, so its control from the [adaptive fields](./?c=%2Fadaptive-fields.md) driver sits on the bar and folds like any other field:

```js
import * as adaptiveFields from '@3sln/x3/adaptive-fields';

const fl = adaptiveFields.install(ui), id = 'reader.size', bar = document.querySelector('x3-toolbar');
bar.append(fl.control(ui.prefs.field(id), {cell: ui.prefs.cell(id), set: v => ui.prefs.set(id, v), surface: 'row'}));
```

## Gotchas

- The bar takes its width from its container, never from its items. In a flex row give it `flex: 1`, or it measures zero and shows only More.
- Aim for at most 3 visible actions on a phone and 7 on a desktop (see [Where actions go](./?c=%2Fwhere-actions-go.md)); with `install(document, {dev: true})` the bar warns when it shows more.
- Pressed state is yours: the toolbar reads `aria-pressed`, it never sets it.

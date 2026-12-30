---
title: Views and navigator
summary: "Animate a change of content inside a dialog or a page: <x3-views> shows one of several views, and the navigator goes deeper and back."
tags: [composition]
slug: views
---

# Views and navigator

`@3sln/x3/views` animates what changes inside a surface that stays open. Use `<x3-views>` when you know the views and only choose which one shows. Use the navigator to go deeper and come back with an answer, as from an entry to its category and back.

<deck-demo id="x3-views" src="/demos/views.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as views from '@3sln/x3/views';

const ui = install(document);
const v = views.install(ui);   // also defines <x3-views>
```

## `<x3-views>`

Give each view a name with `slot`, and name the one to show with `selected`:

```html
<x3-views selected="day">
  <section slot="day">…</section>
  <section slot="week">…</section>
</x3-views>
```

- `selected`: the view shown. Without it, the first. A name with no view yet waits until the view is there.
- `motion`: `slide` (default), `fade` or `none`. A slide is short and only on a narrow screen; on a wide one the views cross-fade. It counts for the next change: set it before `selected`, or together with it, to move differently once.
- `swipe`: the views sit side by side and follow the finger. See below.

**The order of the views is the direction.** A later view comes in from the end side, and an earlier one from the start side.

Your elements are never moved, hidden or styled, so any renderer can own them. Keep the views that people go back to in the page: each keeps its scroll position and what had the focus. A view you take out at the moment you select another goes at once, without its half of the cross-fade. To remove it after the change, wait for `x3-settled` (`detail: {selected, from}`).

**Height.** Each view is as high as the element. For a page that fills the space under the header, make the element that high (as a stretched grid or flex item, or with a `block-size`) and give the page `min-block-size: 100%`. The boxes around the views are `::part(view)`.

**One inside another.** Give each destination an `<x3-views>` of its own for its pages, inside one for the destinations. You can change both at once, in any order. Their `x3-settled` and `x3-select` events bubble, so compare `event.target` with the element you listen on.

### Swiping between siblings

```html
<x3-views swipe selected="2">
  <img slot="1" …> <img slot="2" …> <img slot="3" …>
</x3-views>
```

A swipe turns one view at a time. When it comes to rest, `selected` changes and `x3-select` fires (`detail: {selected}`); a change you make yourself does not fire it. Render only the views next to the current one, and leave the others as empty elements with a size. Always offer buttons too: not everyone can swipe.

Use it for the pages of one thing. Don't swipe between an app's main destinations: a sideways swipe already belongs to the browser's Back, wide tables and rows of filters.

## The navigator

```js
const nav = v.navigator(container);

nav.push(el => renderEntry(el, {
  pickCategory: async () => {
    const category = await nav.push(renderCategories, {title: 'Category'});
    if (category) entry.category.setValue(category);
  },
}));

function renderCategories(el, nav) {
  dodo.reconcile(el, [list(category => nav.pop(category))]);
  return () => dodo.reconcile(el, []);   // runs once the view has gone
}
```

| | |
|---|---|
| `push(view, {title, key, canPop})` | Goes deeper. `view` is a function given an empty element, which may return its cleanup, or an element. Resolves with what `pop` was given, or `undefined`. |
| `pop(value)` | Goes back one view. `false` on the first. |
| `maybePop(value)` | The same, if the view's `canPop()` lets it go (it may ask and return a promise). Resolves `false` on the first view, so the surface can close. |
| `popTo(key)` | Goes back to a view under this one, or to the first with no key. |
| `replace(view, options)` | Puts a view in the current one's place, without moving. |
| `setTitle(title)` | Changes the current view's title. |
| `current`, `depth` | The current view's key, and how many views deep it is. |
| `dispose()` | Removes every view. |

`v.navigator(container, {heading, onChange})`: `heading` is an element outside the views that names the current one and takes its focus. `onChange({key, title, depth, direction})` runs on every change.

The navigator does not touch the browser's history. To give views a URL, push an entry in `onChange` when `direction` is `forward`, and call `maybePop()` on `popstate`. On a desktop, the browser's Back also works behind an open dialog: ask [`ui.layers.back()`](./?c=%2Fplace-layers.md) first.

## A dialog your app renders

```js
const entry = await v.dialog({
  title: 'New entry',
  render(el, {close, nav}) {
    dodo.reconcile(el, [entryForm({onSave: close, onCategory: () => nav.push(renderCategories, {title: 'Category'})})]);
    return () => dodo.reconcile(el, []);
  },
});   // what close(value) was given, or '' when it was dismissed
```

It is a sheet on a phone and has everything [`ui.dialog()`](./?c=%2Fdialog.md) has. Going deeper changes the title and shows Back beside it, and the dialog glides to the new height in the same movement. Escape, Back and a phone's Back go back one view, and close it on the first.

Options: `title` (a string or `tr => string`), `render`, `tools` (an element, or a list, at the end of the title's line; `push` takes it too), `dirty` (default: something was typed), `returnFocus`, `presentation`, `className` and `parent` (default the body).

## What users see

- The new view takes presses and keys at once. The old one fades out and can't be reached. A second change starts from what is on screen.
- Going deeper moves the focus to the new view's heading, or to its `[autofocus]`. Going back returns it to the control that opened the view. Focus outside the views stays where it is.
- Right-to-left text mirrors the directions. With reduced motion the views change at once.

See also: [Dialog](./?c=%2Fdialog.md), [App shell](./?c=%2Fshell.md), [Zoom](./?c=%2Fzoom.md).

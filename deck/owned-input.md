---
title: Owned input
summary: "ownInput keeps a text field that is rendered from a store intact while someone types, even when the store answers late."
tags: [core]
slug: owned-input
---

# Owned input

`ownInput` binds a text field to a value that lives in a store. Edits go out as they happen, and the store's value comes back in, but a late answer or a render in the middle of typing never overwrites what the person typed. It is the same problem as a controlled input in React or Reagent, solved the same way, and it works with any framework or none.

<deck-demo id="x3-owned-input" src="/demos/owned-input.js"></deck-demo>

```js
import {ownInput} from '@3sln/x3/owned-input';

const ctl = ownInput(titleInput, {
  onEdit: text => app.dispatch(renameBoard(text)), // every keystroke
  onCommit: text => app.dispatch(saveBoard()),      // blur, Enter, or ctl.flush()
});

// render: hand it the store's value every time, as often as you like
board.title.onDirty(() => ctl.set(board.title.getValue()));
ctl.set(board.title.getValue());

titleInput.addEventListener('keydown', e => { if (e.key === 'Escape') ctl.revert(); }); // drop the draft
ctl.value;     // a cell of the field's current text
ctl.dispose(); // remove every listener
```

`ctl.set(value)` writes the value into the field only when it really changed somewhere else: another device, an undo, a server's correction. An echo of the person's own edit, or the same value rendered again, leaves the field alone. When it does write while the field has focus, the caret and selection stay put relative to the text around them.

## Options

- `onEdit(text)`: called synchronously on each input, so the store can follow keystroke by keystroke.
- `onCommit(text)`: called on blur, on Enter in a one-line field (not a textarea), on a number's spin buttons and on `ctl.flush()`, when the text changed since the last commit or the last value written from outside. Use it alone for a field that saves only when the person is done.

Both are optional.

## Fields it works with

`<input>` of type `text`, `search`, `email`, `url`, `tel`, `password` and `number`, and `<textarea>`. Email and number fields have no caret position to keep, so a write from outside moves the caret to the end. A `contenteditable` element is not supported.

## Letters typed before the field is there

People who know what comes next start typing while a page or a dialog is still loading. `earlyKeys` keeps those letters, and no shortcut of the page runs on them:

```js
import {earlyKeys} from '@3sln/x3/early-keys';

const early = earlyKeys(document);   // as the page opens
const field = await renderEditor();
early.into(field);                   // focuses it and adds what was typed meanwhile
```

It works with input methods too: `into` waits for a word that is still being composed, and returns a promise.

Call `early.drop()` if the page turns out to have no field. After five seconds (`{timeout}` in ms) the letters are dropped by themselves. `{dropped: text => …}` is told what was lost, so you can offer it, for example in a search. A screen reader calls the hidden field that holds the letters by the page's title, or by `{label}`. Use it only where a field is sure to take the focus.

## Gotchas

- Text typed with an input method (Chinese, Japanese, Korean and others) goes out when the composition ends, not while it is being composed. A value set during a composition is applied once it ends.
- The store must answer edits in the order they were sent, as a store behind one connection does.
- Values are compared as text: `set(5)` and `set('5')` are the same.

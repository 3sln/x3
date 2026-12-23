---
title: Keymap
summary: "A shortcut editor and key hints that let users see, change and keep their keyboard shortcuts."
tags: [command-system]
slug: keymap
---

# Keymap

`@3sln/x3/keymap` lets users see and change the keyboard shortcuts of your [commands](./?c=%2Fcommands.md), and keeps their changes for the app. It gives you a shortcut editor, and hints that appear when the user holds Alt or starts a sequence such as `g h`.

<deck-demo id="x3-keymap" src="/demos/keymap.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as keymap from '@3sln/x3/keymap';

const ui = install(document, {app: 'notes'});
const km = keymap.install(ui);
km.load();                                                     // apply this user's saved changes

document.body.append(document.createElement('x3-key-hints'));  // hold Alt, or press g…
settings.append(document.createElement('x3-keymap-editor'));   // or km.edit() opens it in a dialog
```

With the keymap installed, [`<x3-preferences>`](./?c=%2Fpreferences.md) has a **Keyboard shortcuts** section that shows the editor in place, so an app with a preferences screen needs no shortcuts page of its own.

The editor lists every listed command with its shortcuts. Users change, remove and add shortcuts, give a shortcut a value for the command's parameter, and choose when it works (under **Advanced**). Changes save at once, under the app id given to `install(document, {app})`, and apply live in other tabs. A shortcut that the browser or OS keeps for itself, or that would hide another one, is refused with the reason.

## Options you set

- `toast`: the [toast](./?c=%2Ftoast.md) driver, so **Reset all** offers Undo there.
- `storage`: replaces `localStorage`; `null` keeps changes for this session only.

And on the driver:

- `km.edit(command?)` opens the editor in a dialog, at that command's **Add shortcut** button, with a **Done** button beside its search field. The [command palette](./?c=%2Fcommand-palette.md) does this when given `{keymap: km}`. An editor you place in a page has no Done: its changes are already saved.
- `km.reserve('Mod+J', 'Opens the journal')` makes the editor refuse a chord your app keeps for itself.
- `km.configure({holdHints: false})` turns off the hold-a-modifier hints.
- `editor.filter = row => …` hides rows of `<x3-keymap-editor>`.
- `<x3-keymap-editor region="none">` leaves out the editor's own region, named "Keyboard shortcuts", for a host that already names it (a dialog, a page section under its own heading). Set it before the editor connects. The preferences screen's section does this.

`km.add`, `change`, `remove` and `reset` make the same changes from code; they are saved like the user's own.

## Gotchas

- Call `load()` once at start-up. Before it, changes are kept in memory only.
- A condition the user picks is saved as data over `ui.flags`, so a command whose `when` is an app cell shows "Set by the app" and that condition cannot be changed. Build `when` from flags with `all`, `any` and `not` to let users edit it.
- On a touch-only device the editor hides recording until the session has seen a hardware key; values, conditions, Remove and Reset still work.

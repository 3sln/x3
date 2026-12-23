---
title: Preferences
summary: "The values a person chooses in one app: define each once, read it as a cell, and get a preferences screen, search results and nook items from the same definitions."
tags: [core]
slug: preferences
---

# Preferences

A preference is a value the person chooses, such as text size or theme. Define it once with an [adaptive field](./?c=%2Fadaptive-fields.md) and a default, read it anywhere as a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md), and the same definition gives you a row in the preferences screen (`<x3-preferences>`), a result in [app search](./?c=%2Fapp-search.md) and, if you ask, a [nook](./?c=%2Fnook.md) item.

<deck-demo id="x3-preferences" src="/demos/preferences.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

```js
import {install} from '@3sln/x3';

const ui = install(document, {app: 'reader'});
ui.prefs.define([
  {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', keywords: ['font'],
    options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
  {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false},
]);

const size = ui.prefs.cell('reader.size');
size.onDirty(() => { document.body.dataset.size = size.getValue(); });
```

```html
<x3-preferences></x3-preferences>
```

Values live in this device's `localStorage` unless you configure other stores. Preferences belong to one app: another app on the same origin never sees them.

## What you set on a preference

Every adaptive field key applies (`label`, `type`, `options`, `min`, `max`, `description`…). Besides those:

- `group`: its section in the screen and in search (default "General").
- `keywords`: extra words search matches.
- `scope`: the store it lives in (see below).
- `quick`: puts it in the nook (`true`, a rank, or `{rank, when}`, as for a command).
- `when`: a `Cell<boolean>`; while false it is hidden everywhere.
- `link`: where it lives in your app's own preferences page (an href, or `{command, args}`); search then offers "Open in Preferences".
- `listed: false`: internal state, kept out of the screen, search and the nook.

`define` takes one definition or a list and returns a disposer. Read with `cell(id)`, change with `set(id, value)` (a promise of `{ok, error?}`; it never rejects), and go back to the default with `reset(id)`. `status(id)` is a cell of `{state: 'ready' | 'pending' | 'error', reason?}`.

## Scopes and stores

A scope is a token you choose that names a store. A preference's `scope` decides where its value lives and so how long it lasts:

```js
import {memoryStore} from '@3sln/x3';

ui.prefs.configure({
  stores: local => ({device: local, account: accountStore, session: memoryStore()}),
  scope: 'device',   // for a preference that names no scope
});
ui.prefs.define({id: 'look.theme', scope: 'account', /* … */});   // follows the person to their other devices
```

A store is a cell per id plus a setter:

```js
const accountStore = {
  cell: id => account.query(['pref', id]),           // undefined = nothing stored; not ready yet = still loading
  set: (id, value) => api.put(`/prefs/${id}`, value),  // return a promise to show "Saving…"; reject to undo
  where: 'All your devices',                           // shown beside the preference in the screen
};
```

When the value changes elsewhere (another tab, another device), fire the cell. A rejected write puts the stored value back and the row says why.

## The screen

`<x3-preferences>` lays itself out by its own width: a list of groups that open one at a time when narrow, the groups beside the open group when wide. When wide, the list of groups and the open group scroll separately. Give the element a block size (in a dialog, or as a flex item of a `main` sized to the viewport) and each scrolls inside it, with the filter and "Reset all" staying put; in a page that scrolls, the open group scrolls with the page and the list of groups stays in view under the top. It has a filter (unless app search is installed), a Reset button on each changed row, and "Reset all" at the foot, which resets at once and offers Undo. Set `group` to open a group by its label, or `null` to go back to the list. Set `reset-all="none"` to leave the button out and place your own, which calls `el.resetAll()`. The element fires a bubbling `x3-preferences-group` event, with `detail.group` set to the group showing (`null` for the list), whenever that changes, so an app header can follow it. Saves and errors are announced in one live region for the whole screen.

### Keyboard shortcuts

With the [keymap](./?c=%2Fkeymap.md) installed, the screen ends its list of groups with a **Keyboard shortcuts** section. It opens like any group (beside the list when wide, as a page with Back when narrow) and shows the shortcut editor in place, with its own search field. The section is offered when the device has a fine pointer, or once the person has pressed a key. The screen's filter finds preferences only; search shortcuts in the section. Inside the section, the screen's "Reset all" is left out, since the editor has its own. `group` and `x3-preferences-group` name the section by its label, "Keyboard shortcuts" (in the screen's language), unless one of your groups already has that label.

## Recipe: a shortcut for a preference

Shortcuts and the palette run [commands](./?c=%2Fcommands.md), and a preference is not one. Register a command that sets it:

```js
ui.commands.register({name: 'look.toggleTheme', label: 'Toggle theme', keys: ['Alt+T'],
  run: () => ui.prefs.set('look.theme', ui.prefs.cell('look.theme').getValue() === 'dark' ? 'light' : 'dark')});
```

## Gotchas

- Keep device-specific values (density, a button's position) on a device store even when you have an account store.
- `define` throws for a scope with no store, or for no scope when there are several stores and no default.

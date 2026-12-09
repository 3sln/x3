---
title: Preferences
summary: "The values a person chooses in one app: define them once, read each as a cell, and get a preferences screen, search results and nook items from the same definitions."
tags: [composition]
slug: preferences
---

# Preferences

A preference is a value the person chooses: text size, theme, whether the nook is on, working offline for now. Define it once with an [adaptive field](./?c=%2Fadaptive-fields.md) schema and a default, and read it anywhere as a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md). Its `scope` says where it lives and so how long it lasts: a token naming one of the stores you install (this device, the person's account, this session). The same definitions give you a preferences screen (`<x3ui-preferences>`), [app search](./?c=%2Fapp-search.md) rows that change values in place, and [nook](./?c=%2Fnook.md) items.

A preference is not a [command](./?c=%2Fcommands.md): a command is something the person asks the app to do, and holds no value. For a "Toggle theme" shortcut, register a command that sets the preference.

Preferences belong to one app. Another app on the same origin never sees them.

<deck-demo id="x3ui-preferences" src="/demos/preferences.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

```js
import * as adaptiveFields from '@3sln/ui/adaptive-fields';
import * as preferences from '@3sln/ui/preferences';

const fl = adaptiveFields.install(ui);
const prefs = preferences.install(ui, {fields: fl});
prefs.define([
  {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', keywords: ['font'],
    options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
  {id: 'look.theme', label: 'Theme', group: 'Appearance', type: 'choice', default: 'system',
    options: [{value: 'system', label: 'System'}, {value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}]},
]);
prefs.cell('reader.size').onDirty(() => document.body.dataset.size = prefs.cell('reader.size').getValue());
// or hand the cell to dodo, ngin, a UI flag
```

```html
<x3ui-preferences></x3ui-preferences>
```

## Install

`preferences.install(ui, options)` returns the preferences driver (called `prefs` here) and defines `<x3ui-preferences>`.

| Option | Gives | Default |
|---|---|---|
| `fields` | the [adaptive fields](./?c=%2Fadaptive-fields.md) driver: types, validation, controls | required |
| `stores` | `{[scope]: store}`: where values live, by scope token (see Scopes and stores); or `local => ({…})`, given the built-in `localStorage` store | `{local}`: this device's `localStorage` |
| `scope` | the scope a preference without one uses | the only store, when there is exactly one |
| `commands` | the [commands](./?c=%2Fcommands.md) driver a `{command, args}` link runs through; search shows its keys for Mod+Enter | links are hrefs only |
| `link(def)` | where a preference lives in your app's own preferences UI, e.g. `d => '/preferences#' + d.id` | no links |
| `keymap` | the screen lists "Keyboard shortcuts", opening the [keymap](./?c=%2Fkeymap.md) editor | no entry |
| `app` | the id the local store keys by | `ui.app` |
| `toast` | the [toast](./?c=%2Ftoast.md) driver: "Reset all" offers Undo there | an inline Undo until the next edit |
| `dodo` | the [dodo](https://github.com/3sln/dodo) instance `<x3ui-preferences>` renders with | one instance shared by every @3sln/ui screen, loaded when the first screen renders |

## Define

```js
const off = prefs.define({id, label, type, default, group, description, keywords, icon, options, min, max, step, format,
                          scope, link, when, listed, quick, control});
```

Every [adaptive field](./?c=%2Fadaptive-fields.md) key applies. Besides those:

| Key | Meaning | Default |
|---|---|---|
| `group` | the section in the screen and search | `General` |
| `keywords` | extra words search matches | none |
| `scope` | the token of the store it lives in | the driver's `scope` |
| `link` | an href, `{command, args}`, or `null` for none; overrides the driver's `link` | the driver's `link(def)` |
| `when` | a `Cell<boolean>`: while false the preference is hidden from the screen, search and the nook | always |
| `listed` | `false` keeps it out of the screen, search and the nook (internal state) | `true` |
| `quick` | puts it in the [nook](./?c=%2Fnook.md): `true`, a rank, or `{rank, when}`, as for a command. It is in its group in the nook's grid and a quick-item candidate (with an `icon`) | not in the nook |

`define` takes a list too, and returns one disposer. Defining an id again stacks: the newest definition is live, and disposing it brings the previous one back. In development, `define` throws a `TypeError` for a scope with no store, and for no scope when there is no default.

## Read and change

| Call | Returns |
|---|---|
| `cell(id)` | a cell of the value: what the store holds, or the default while it holds nothing, is still loading, fails or holds something no longer valid. It has a value once the preference is defined |
| `status(id)` | a cell of `{state: 'ready' \| 'pending' \| 'error', reason?}` |
| `set(id, value)` | a promise of `{ok, error?}`; it never rejects. `undefined` goes back to the default |
| `reset(id?)` | back to the default: one preference, or all |
| `changed(id)` | whether the value differs from the default |
| `field(id)` | the live definition |
| `list({all})` | listed preferences whose `when` holds, in definition order (`all`: every one) |
| `link(id)`, `open(id)` | the preference's link, and following it |
| `source(options)` | a search source (see Search) |

`set` shows the new value at once. With an async store the status is `pending` until the write settles; a failed write puts the stored value back, sets the status to `error` with the reason, and fires an `error` event (`detail: {id, error}`). A value that does not fit the field throws a `TypeError` in development.

Events: `change` (any value, status or `when` moved; once per microtask), `registry` (definitions changed), `error`.

## Scopes and stores

A scope is a token you choose; the library reads nothing into it. `stores` maps each token to a store, and a preference's `scope` names one:

```js
import {memoryStore} from '@3sln/ui/preferences';

const prefs = preferences.install(ui, {
  fields: fl,
  stores: local => ({device: local, account: accountStore, session: memoryStore()}),
  scope: 'device',                                   // a preference without a scope
});
prefs.define([
  {id: 'look.theme', scope: 'account', type: 'choice', /* … */},   // follows the person to their other devices
  {id: 'reader.size', type: 'choice', /* … */},                    // this device
  {id: 'sync.offline', scope: 'session', type: 'toggle', label: 'Work offline', default: false}, // until the page closes
]);
```

Keep device-specific preferences (density, swipe sensitivity, a button's position) on a device store even when you have an account store.

A store is two functions over cells:

```js
{
  cell(id) -> Cell,              // the stored value; undefined = nothing stored
  set(id, value) -> void | Promise,
  where?,                        // optional text (or a cell): where it keeps values, shown in the screen
}
```

- **Not loaded yet:** the cell's `hasValue()` is false. The preference shows its default and its status is `pending`.
- **Changed elsewhere** (another tab, another device, a server push): fire the cell. Nothing else is needed.
- **Failed to load:** throw from `getValue()` or `hasValue()`. The status is `error` with the message.
- **Write pending or failed:** return a promise from `set`, and reject it on failure.
- Offline queues and retries are the store's own business.

The built-in local store keeps one `localStorage` key per preference, `x3ui:v1:app:<app>:preferences:<id>`, as JSON, and follows other tabs. `localStore({storage, events, prefix})` builds one over any Web Storage. `memoryStore({where})` keeps values in memory for as long as the store lives (a page session). An account store sketch:

```js
const accountStore = {
  cell: id => account.query(['pref', id]),            // an ngin query or any cell
  set: (id, value) => api.put(`/prefs/${id}`, value),
  where: ui.i18n.cell(document.body, t => t('All your devices'), 'app'),
};
```

`prefs.stores` is the map, `prefs.scope` the default token and `prefs.storeOf(id)` the store a preference lives in.

## `<x3ui-preferences>`

The preferences screen, built from the listed preferences. Give it a width: it lays out by its own width.

- **Narrow** (under 40rem): the groups as a list; a group opens as its own view with a Back button. **Wide:** the groups beside the open group.
- A filter field finds preferences across groups by label, group, description and keywords.
- Each row shows the label, description, the control and its save state: "Saving…" while a write is pending, "Saved" once an async write settles, "Not saved: reason" on failure. A row whose store is not the default scope's, and has a `where`, shows that text.
- A preference that differs from its default shows a Reset button; "Reset all" at the foot asks first, then offers Undo (a toast when the app passes a `toast` driver, else an inline line). When a store refuses a reset, the foot says how many preferences did not reset and why, and Undo restores only what did reset.
- With `keymap`, the list ends with "Keyboard shortcuts", shown with a fine pointer or once the session has used a hardware key.
- Added, removed, reordered and changed preferences update the rows in place: the control in use keeps focus and the list keeps its scroll position.

Attribute and property `group` opens a group by its label. `el.ready` resolves once the screen has rendered. A `#…` link from search or the command palette changes the hash of the document the screen lives in (`prefs.open(id)`).

## Search

```js
search.provide(prefs.source({label, order}));   // id 'preferences'
```

Search finds preferences by label, group, description and keywords, and shows each with its value (a toggle with its switch). Each row keeps its live control (a switch, a select, a slider) beside it. Picking a toggle flips it and leaves the search open; any other preference asks for the new value in the same field: the field names the current value, and the empty list says the format.

A linked preference also gets an "Open <label> in Preferences" button beside its row. It opens the preference where your app keeps it (`link`), and so do Mod+Enter and → at the end of the typed text; the button is not in the Tab order, and the row itself never navigates.

## A command that sets a preference

Shortcuts and the command palette run [commands](./?c=%2Fcommands.md). To give a preference a shortcut, register a command that sets it:

```js
cmd.register({name: 'look.toggleTheme', label: 'Toggle theme', icon: 'dark', keys: ['Alt+T'],
  run: () => prefs.set('look.theme', prefs.cell('look.theme').getValue() === 'dark' ? 'light' : 'dark')});
```

A value the app does not want to expose can stay plain app state: not everything has to be a preference.

## See also

[Adaptive fields](./?c=%2Fadaptive-fields.md), [Cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), [Nook](./?c=%2Fnook.md) (its options are preferences).

---
title: Settings
summary: "Persistent preferences for one app: define them once, read each as a cell, and get a settings screen, search results and commands from the same definitions."
tags: [composition]
slug: settings
---

# Settings

A setting is a preference the person keeps: text size, theme, whether the nook is on. Define it once with an [adaptive field](./?c=%2Fadaptive-fields.md) schema and a default. Read it anywhere as a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md); the value is stored on this device or synced to the person's other devices, as you choose per setting. The same definitions give you a settings screen (`<x3ui-settings>`), [app search](./?c=%2Fapp-search.md) results that change values in place, and, with the commands driver, [commands](./?c=%2Fcommands.md) for the command palette, shortcuts and the nook.

Settings belong to one app. Another app on the same origin never sees them.

<deck-demo id="x3ui-settings" src="/demos/settings.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

```js
import * as adaptiveFields from '@3sln/ui/adaptive-fields';
import * as settings from '@3sln/ui/settings';

const fl = adaptiveFields.install(ui);
const prefs = settings.install(ui, {fields: fl, commands: cmd});   // cmd: the commands driver (optional)
prefs.define([
  {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', keywords: ['font'],
    options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
  {id: 'look.theme', label: 'Theme', group: 'Appearance', type: 'choice', default: 'system',
    options: [{value: 'system', label: 'System'}, {value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}]},
]);
prefs.cell('reader.size').onDirty(() => document.body.dataset.size = prefs.cell('reader.size').getValue());
// or hand the cell to dodo, ngin, a command, a UI flag
```

```html
<x3ui-settings></x3ui-settings>
```

## Install

`settings.install(ui, options)` returns the settings driver (called `prefs` here) and defines `<x3ui-settings>`.

| Option | Gives | Default |
|---|---|---|
| `fields` | the [adaptive fields](./?c=%2Fadaptive-fields.md) driver: types, validation, controls | required |
| `commands` | toggle, choice and range settings become commands | no commands |
| `stores` | `{local?, synced?}`: where values live (see Stores) | `local` is this device's `localStorage` |
| `link(def)` | where a setting lives in your app's own settings UI, e.g. `d => '/settings#' + d.id` | no links |
| `keymap` | the screen lists "Keyboard shortcuts", opening the [keymap](./?c=%2Fkeymap.md) editor | no entry |
| `app` | the id the local store keys by | `ui.app` |
| `toast` | the [toast](./?c=%2Ftoast.md) driver: "Reset all" offers Undo there | an inline Undo until the next edit |
| `dodo` | the [dodo](https://github.com/3sln/dodo) instance `<x3ui-settings>` renders with | one instance shared by every @3sln/ui screen, loaded when the first screen renders |

## Define

```js
const off = prefs.define({id, label, type, default, group, description, keywords, icon, options, min, max, step, format,
                          persist, link, when, listed, command, control});
```

Every [adaptive field](./?c=%2Fadaptive-fields.md) key applies. Besides those:

| Key | Meaning | Default |
|---|---|---|
| `group` | the section in the screen and search | `General` |
| `keywords` | extra words search matches | none |
| `persist` | `'local'` (this device) or `'synced'` (the `synced` store; this device when there is none, and development builds warn) | `'local'` |
| `link` | an href, `{command, args}`, or `null` for none; overrides the driver's `link` | the driver's `link(def)` |
| `when` | a `Cell<boolean>`: while false the setting is hidden from the screen and search, and its command is unavailable | always |
| `listed` | `false` keeps it out of the screen, search and commands (internal state) | `true` |
| `command` | `false` for no command, or extra command options (`icon`, `keys`, `quick`, `overLayers`, …) | a command |

Keep device-specific settings (density, swipe sensitivity, a button's position) `local` even when you have a synced store. `define` takes a list too, and returns one disposer. Defining an id again stacks: the newest definition is live, and disposing it brings the previous one back.

## Read and change

| Call | Returns |
|---|---|
| `cell(id)` | a cell of the value: what the store holds, or the default while it holds nothing, is still loading, fails or holds something no longer valid. It has a value once the setting is defined |
| `status(id)` | a cell of `{state: 'ready' \| 'pending' \| 'error', reason?}` |
| `set(id, value)` | a promise of `{ok, error?}`; it never rejects. `undefined` goes back to the default |
| `reset(id?)` | back to the default: one setting, or all |
| `changed(id)` | whether the value differs from the default |
| `field(id)` | the live definition |
| `list({all})` | listed settings whose `when` holds, in definition order (`all`: every one) |
| `link(id)`, `open(id)` | the setting's link, and following it |
| `source(options)` | a search source (see Search) |

`set` shows the new value at once. With an async store the status is `pending` until the write settles; a failed write puts the stored value back, sets the status to `error` with the reason, and fires an `error` event (`detail: {id, error}`). A value that does not fit the field throws a `TypeError` in development.

Events: `change` (any value, status or `when` moved; once per microtask), `registry` (definitions changed), `error`.

## Stores

A store is two functions over cells:

```js
{
  cell(id) -> Cell,              // the stored value; undefined = nothing stored
  set(id, value) -> void | Promise,
}
```

- **Not loaded yet:** the cell's `hasValue()` is false. The setting shows its default and its status is `pending`.
- **Changed elsewhere** (another tab, another device, a server push): fire the cell. Nothing else is needed.
- **Failed to load:** throw from `getValue()` or `hasValue()`. The status is `error` with the message.
- **Write pending or failed:** return a promise from `set`, and reject it on failure.
- Offline queues and retries are the store's own business.

The built-in local store keeps one `localStorage` key per setting, `x3ui:v1:app:<app>:settings:<id>`, as JSON, and follows other tabs. `localStore({storage, events, prefix})` builds one over any Web Storage. A synced store sketch:

```js
const synced = {
  cell: id => account.query(['pref', id]),            // an ngin query or any cell
  set: (id, value) => api.put(`/prefs/${id}`, value),
};
```

## `<x3ui-settings>`

The settings screen, built from the listed settings. Give it a width: it lays out by its own width.

- **Narrow** (under 40rem): the groups as a list; a group opens as its own view with a Back button. **Wide:** the groups beside the open group.
- A filter field finds settings across groups by label, group, description and keywords.
- Each row shows the label, description, the control and its save state: "Saving…" while a write is pending, "Saved" once an async write settles, "Not saved: reason" on failure. With a synced store, a `persist: 'synced'` row says "All your devices".
- A setting that differs from its default shows a Reset button; "Reset all" at the foot asks first, then offers Undo (a toast when the app passes a `toast` driver, else an inline line). When a store refuses a reset, the foot says how many settings did not reset and why, and Undo restores only what did reset.
- With `keymap`, the list ends with "Keyboard shortcuts", shown with a fine pointer or once the session has used a hardware key.
- Added, removed, reordered and changed settings update the rows in place: the control in use keeps focus and the list keeps its scroll position.

Attribute and property `group` opens a group by its label. `el.ready` resolves once the screen has rendered. A `#…` link from search or the command palette changes the hash of the document the screen lives in (`prefs.open(id)`).

## Search

```js
search.provide(prefs.source({label, order}));   // id 'settings'
```

Search finds settings by label, group, description and keywords, and shows each with its value (a toggle with its switch). Picking a toggle flips it and leaves the search open; any other setting asks for the new value in the same field: the field names the current value, and the empty list says the format. A setting that is also a command shows only here, not again under Commands.

A linked setting also gets an "Open <label> in Settings" button beside its row. It opens the setting where your app keeps it (`link`), and so do Mod+Enter and → at the end of the typed text; the button is not in the Tab order, and the row itself never navigates.

## Commands

With `commands`, each listed toggle, choice and range setting is also a command named by its id, in its group, with `keywords` as aliases. Its value is the setting's cell and running it sets the setting, so the palette, key bindings and the nook's quick items all change the setting. Use `command: {keys: ['Alt+T'], icon: 'text', quick: 5}` to add shortcuts and a quick slot, or `command: false` to leave it out.

## See also

[Adaptive fields](./?c=%2Fadaptive-fields.md), [Cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), [Nook](./?c=%2Fnook.md) (its options are settings).

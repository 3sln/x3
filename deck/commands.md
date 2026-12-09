---
title: Commands
summary: "Register what your app can do once, so buttons, menus, the command palette and keyboard shortcuts share the same label, availability and parameters."
tags: [core]
slug: commands
---

# Commands

A command is something the user asks your app to do: play, add a bookmark, seek to a time. It has a name, a label, an icon, a group, an availability and a handler, and optionally `params`: the values it needs before it runs. It holds no value. A preference is a value the user chooses and keeps (text size, theme): that is the [preferences](./?c=%2Fpreferences.md) registry, not a command. An app that wants "Toggle theme" registers a command that sets the preference.

Register a command once and every way of triggering it (a button, a menu, the palette, the [nook](./?c=%2Fnook.md), a [keyboard shortcut](./?c=%2Fkey-bindings.md)) shows the same label and availability. Labels, icons and availability can be [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), so every surface repaints when they change. A `when` cell, usually built from [app context flags](./?c=%2Fapp-context-flags.md), says where it applies. Every surface runs it through `cmd.invoke`.

## Install

`install(document)` sets up the registry as `ui.commands`, with `ui.bindings` for its shortcuts and `ui.flags` for its `when`:

```js
import {install} from '@3sln/ui';

const ui = install(document);
const cmd = ui.commands, flags = ui.flags;
```

`install(document)` also defines `<x3ui-command>` and `<x3ui-command-keybinding>`. The [command palette](./?c=%2Fcommand-palette.md), [app search](./?c=%2Fapp-search.md), the [nook](./?c=%2Fnook.md) and the toolbar use `ui.commands` themselves. A command's `params` are checked in development, and the palette, search and nook load the [adaptive fields](./?c=%2Fadaptive-fields.md) to ask for them. `cmd.dispose()` removes every registration and its key bindings.

<deck-demo id="x3ui-commands" src="/demos/commands.js"></deck-demo>

## Register

```js
import {cell, derive} from '@3sln/dodo/reactive';
import {all, not} from '@3sln/ui';
const playing = cell(false), book = cell(null);
const off = cmd.register({
  name: 'player.toggle',                 // identity, and the key-binding id
  label: derive([playing], p => (p ? 'Pause' : 'Play')), // a cell or a constant: presentation, not state
  icon: derive([playing], p => (p ? 'pause' : 'play')), description, group, aliases: ['resume'],
  keys: ['Space', 'k'],                  // default shortcuts; users can change, remove and add to them
  when: all(flags.cell('player.visible'), not(flags.cell('player.seeking'))), // a Cell<boolean>
  disabled: derive([book], b => !b),     // truthy text is the reason
  unavailable: 'Start a book first',     // reason shown while unavailable
  run: (payload, meta) => playing.setValue(!playing.getValue()), // meta.source = who asked
});
off();                                   // or off.update({label: 'New'}) to change it in place
```

`register([def, def, …])` registers several and returns one function that removes them all (it has no `update()`).

A command has no `kind`, `value`, `checked`, `options`, `min`, `max` or `step`: in development `register` throws a `TypeError` naming the field. A value the user keeps is a [preference](./?c=%2Fpreferences.md); a value the command needs to run is a param.

### Cells

`label`, `description`, `icon`, `group`, `disabled`, `unavailable`, `current`, `href` and `whenLabel` each take a constant or a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md): any object with `onDirty`, `getValue` and optionally `hasValue` (make one with `cell`, `derive` or `constant` from `@3sln/dodo/reactive`; ngin queries fit too). A function is refused. The registry listens to a command's cells while it is registered, repaints every bound button, toolbar entry, palette row and nook strip when one fires (once per microtask), and stops listening when the command is removed or updated. It listens to each param's `label`, `default`, `min`, `max` and `options` cells too, so a slider whose default is the current position repaints as it moves.

Content state, such as whether Bold is on or the player is playing, is your app's own. A label or icon may follow it (Play/Pause); a pressed button sets its own `aria-pressed` from your cell.

- **No value yet.** While a cell's `hasValue()` is false, the command is unavailable with the reason "Loading…" (`get(name).loading` is true) and does not run.
- **Errors.** A cell that throws makes the command unavailable with the reason "Something went wrong", and the error is reported once through the `error` event (`detail: {name, error}`).

For a label in the user's language, use `ui.i18n.cell(el, t => t('Bold'), scope)`: a cell that is read again after every i18n refresh.

### When

`when` is a `Cell<boolean>`. Build it from app context flags with `all`, `any` and `not` from `@3sln/ui`, so the palette and keymap editor can show its chips and the key-bindings driver can rank it; or pass any app cell, and name it with `whenLabel` (shown as its chip and in the reason).

### Shortcuts

`keys` is the command's list of default [binding records](./?c=%2Fkey-bindings.md): its plain keys share the command's `when`. An entry `{keys, args?, when?}` is a record of its own, so one command can have several shortcuts that do different things:

```js
cmd.register({
  name: 'player.rate', label: 'Speed', icon: 'speed',
  params: [{id: 'rate', label: 'Speed', type: 'choice', options: RATES, default: rate}],
  keys: [{keys: 'Shift+1', args: {rate: 1}}, {keys: 'Shift+2', args: {rate: 2}}],  // "Speed: 1×", "Speed: 2×"
  run: ({rate: r}) => rate.setValue(r),
});
```

`args` is the payload the shortcut runs with: values for some or all of the command's params, by field id. A shortcut without `args` for a command with params asks for them: with the [command palette](./?c=%2Fcommand-palette.md) installed it opens asking for them (as below); without it the command runs with the params' defaults. A record's own `when` replaces the command's for that shortcut (`when: null`: anywhere). Users change these and add their own in the [keymap editor](./?c=%2Fkeymap.md).

### Parameters

A command that needs values before it runs lists them as `params`: a schema of [adaptive fields](./?c=%2Fadaptive-fields.md) (`toggle`, `choice`, `range`, `number`, `text`, `color` or a type of your own), the same schema preferences use. The values are the payload: `run` gets one value per field, by id, and a value nobody gave is the field's `default`. A `default` may be a cell (a seek's default is the current position); it is where a slider or a list starts, not state the command holds.

```js
cmd.register({
  name: 'player.sleep', label: 'Sleep timer', icon: 'timer', quick: 50,
  params: [
    {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30},
    {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
  ],
  keys: [{keys: 'z', args: {minutes: 15}}],   // a shortcut gives some or all of them
  run: ({minutes, fade}) => sleep(minutes, {fade}),
});
cmd.invoke('player.sleep', {minutes: 45});    // run({minutes: 45, fade: true})
```

### How the params are asked

The palette, search, the [nook](./?c=%2Fnook.md) menu and a shortcut without `args` ask in the same way, shaped by the params. Every field starts from the value the command last ran with on this page, else its default.

| Params | What people see |
|---|---|
| none | it runs |
| one choice, up to 7 options | the options as rows in the surface's own field; the current value is marked and highlighted; 1 to 9 pick a row |
| one choice, more options (or a `search`) | the field says "Search Chapter…" and filters them; the current value is listed first; rows load a page at a time as the list scrolls |
| one toggle | On and Off; the one that changes the value is highlighted |
| one range | the slider's steps (`±step`, `±bigStep`); a typed number jumps to it, Enter runs |
| one number, text or colour | the field is the input, holding the last value, selected; Enter runs; a value it cannot take says why under the field |
| two or three choices and toggles | one step each, with Back |
| anything else | one form in the surface: the fields in order, focus on the first with no default, Enter in a one-line field runs, and the button is the command's label |

The title is the command's label; the field's label is the field's placeholder. Escape closes, and Backspace in an empty field (or the Back button) goes back a step. A field marked `optional` is never a step: it keeps its value, and in a form it sits under **More options**. A command sets `ask: 'steps'` or `ask: 'form'` to choose for itself:

```js
cmd.register({
  name: 'notes.export', label: 'Export notes', ask: 'form',
  params: [
    {id: 'file', label: 'File name', type: 'text'},
    {id: 'zip', label: 'Compress', type: 'toggle', default: false, optional: true},
  ],
  run: ({file, zip}) => exportNotes(file, {zip}),
});
```

On touch, the nook keeps its fast paths for one choice, toggle or range (the strip and the drag); anything else opens its menu asking as above. `get(name).params` lists the params and `get(name).ask` the override.

### Params outside the UI

The params schema is plain data, so other tools can use it. `toJSONSchema(params, fl?)` from `@3sln/ui/adaptive-fields/json-schema` returns a JSON Schema object (pass the fields driver `fl` when you added types of your own), for example the input schema of an agent's tool:

```js
import {toJSONSchema} from '@3sln/ui/adaptive-fields/json-schema';
const s = cmd.get('player.sleep');
const tool = {name: s.name, description: s.description, inputSchema: toJSONSchema(s.params, fl)};
// execute: payload => cmd.invoke(s.name, payload, {source: 'agent'})
```

See [Adaptive fields](./?c=%2Fadaptive-fields.md) for how each type maps.

### Other options

- A command with an `href` and no `run` navigates there; `current` (a boolean cell) says whether it is the page the user is on (read via `get()`).
- `group` defaults to `General`. `quick` orders the nook strip: `true`, a rank, or `{rank, when}` (a cell: the item is a quick item only while it holds; see the [nook](./?c=%2Fnook.md)); `priority` orders within the group and breaks key ties; `listed: false` keeps it out of lists.
- `allowInEditable`, `repeat` and `overrideControls` pass to the [key binding](./?c=%2Fkey-bindings.md); `overLayers` keeps it available over a modal it is not in.

A command belongs to the dialog or popover it sits in. A `<x3ui-command>` inside a dialog is available while that dialog is open and the top modal, and suspended while it is closed ("its dialog is closed"), so the palette, app search and key bindings skip it. For a command registered from code, `register(def, {layer})` names its dialog the same way.

## Availability

A command is available when all of these hold:

1. No modal it does not belong to is on top (unless it has `overLayers`, its `layer` is that modal, or its element sits in it).
2. If it has a `layer`, or its element sits in a dialog or popover, that layer is open.
3. Every cell has a value and none throws.
4. It is not `disabled`.
5. Its `when` holds.

Otherwise it reports the first failed reason: "not while a dialog is open", "its dialog is closed", "Loading…", "Something went wrong", the `disabled` text, or `unavailable` (default: "needs: " and the missing `when` labels). A truthy `unavailable` wins over `disabled` text.

A palette, app search or menu pushed into [layers](./?c=%2Fplace-layers.md) as a surface does not block commands: they stay available to pick from it. Only their keys pause, except `allowInEditable` ones such as `palette.open`.

## Invoke and read

`cmd.invoke(name, payload, {source})` runs a command and resolves `{ok, payload, result}` or `{ok: false, why}`.

- For a command with `params`, the payload is one value per field id; a missing one is the field's default (a cell is read now).
- From a key (`source: 'key'`) or a bound control (`source: 'control'`) with no payload, a command with params is asked first when an `ask` handler is set (`{ok: true, asked: true}`). The [command palette](./?c=%2Fcommand-palette.md) sets one; `cmd.configure({ask: (name, meta) => …})` sets your own and returns a function that removes it.
- An unavailable command does not run; a `refused` event carries the reason.

| Call | Returns |
|---|---|
| `get(name)` | the state read now: `label`, `icon`, `enabled`, `unavailable`, `loading`, `params`, `keys`, `display`, `whenLabels`, `groupIcon`, and for a quick item `quickRank` and `quickOn` (whether its `when` holds) … |
| `list()` | every registered command, except suspended ones (`list({all: true})` includes them) |
| `has(name)` | whether it is registered |
| `depth(name)` | how many registrations are stacked |
| `group(name, {icon})` | describe a command group: its `icon` shows on the nook's groups strip and grid headers and in search results. Returns a disposer |
| `groupInfo(name)` | what `group()` said, or `undefined` |

## Registering the same name again

Registering an existing name stacks the new registration on top, and the newest is live. Removing any registration leaves the others; when the top one goes, the one beneath is live again with its own label, handler and default keys. So route mounts, lazy panels, two palettes and hot reloads are safe. Registering the same definition object twice only adds a reference; it leaves when its last disposer runs.

## `<x3ui-command>`

Declare a command in HTML:

```html
<x3ui-command name="fmt.bold" label="Bold" icon="bold" keys="Mod+B" group="Format"></x3ui-command>
<x3ui-command name="edit.undo" label="Undo" keys="Mod+Z" when="editor.focused history.undo"></x3ui-command>
```

The command is registered with `ui.commands` of the element's document while the element is in the DOM. The element renders nothing, so `hidden` on it means what your app wants.

Attributes: `name` (or `id`), `label`, `description`, `icon`, `group`, `aliases`, `when`, `quick`, `unlisted` (registered, not listed), `disabled` (its text is the reason), and `keys`, comma separated (`Comma` is the comma key).

`when` is the one text form: [flag](./?c=%2Fapp-context-flags.md) ids separated by spaces, all of which must hold, with `!` to negate (`when="editor.focused !editor.readonly"`). It reads `ui.flags`. For anything richer, set a cell from JS: `el.when = any(flags.cell('a'), flags.cell('b'))`.

Use a JS registration for params and dynamic labels. Changing an attribute updates the command in place without moving it in the stack.

Triggering the command fires `x3ui-invoke` on the element (bubbling, composed) with `detail: {name, payload, source, invoker, flags}` (`flags`: the ids of the flags that are on). The event is the handler. `el.invoke(payload)` triggers it from code.

```js
document.addEventListener('x3ui-invoke', e => {
  if (e.detail.name === 'fmt.bold') editor.toggleBold();
});
```

Native `commandfor` invokers are not supported.

## `<x3ui-command-keybinding>`

Shows a command's shortcut in text: in prose, menus, empty states and onboarding.

```html
<p>Press <x3ui-command-keybinding command="appSearch.open"></x3ui-command-keybinding> to search.</p>
```

<deck-demo id="x3ui-command-keybinding" src="/demos/keybinding.js"></deck-demo>

It reads `⌘K` on Mac and `Ctrl+K` elsewhere, a sequence reads `G then H`, and key names follow the element's language. It follows the user's changes (a changed, added or removed shortcut) as they happen. Each chord is a `<kbd part="key">`, so style it with `x3ui-command-keybinding::part(key)`. Screen readers read its text.

| Attribute | Default | Meaning |
|---|---|---|
| `command` | | the command's name |
| `show` | `first` | `first`: the first shortcut; `all`: every shortcut; `live`: those whose `when` holds right now |
| `separator` | " or " | between shortcuts with `show="all"` or `live` |

Only shortcuts that run the command as it is are shown (records with `args` are left out). With none, it renders nothing and matches `:state(unbound)`, so you can hide the sentence around it:

```css
.tip:has(x3ui-command-keybinding:state(unbound)) { display: none; }
```

## Buttons: `bind` and `bindAll`

```js
cmd.bind(button, 'fmt.bold');          // any element, shadow roots included; returns unbind
cmd.bindAll(document);                 // binds every [data-command]; call again for new markup
```

A bound control runs the command on click (a range input on `change`). For a command whose params are one field, a `<button value>` or a range input's value is that field's value: an option's own value for a choice, a number for a range. A range input starts at the field's `default` while nobody is moving it. A `role=button` element also responds to Enter and Space. The control shows the command's availability:

- `aria-disabled` and the reason in `aria-description` while unavailable (it stays focusable), plus the `.x3-unavailable` class;
- `aria-keyshortcuts`;
- an `aria-label` when the control has no text of its own;
- the command's `<x3ui-icon>` when the control is empty. A control with any content of its own is left alone.

Binding a control again replaces its earlier binding. Pressed state is yours: set `aria-pressed` on the button from your own cell.

## Events

| Event | Meaning |
|---|---|
| `change` | state changed (a cell fired, or bindings, layers or i18n changed): repaint in place and keep the highlight |
| `registry` | commands were added, removed or replaced: re-query lists |
| `invoke`, `refused` | what happened when a command was triggered |
| `error` | `run` threw, or one of the command's cells did |

`change` and `registry` are batched per microtask.

## Separate registries

There is one `ui.commands` per `ui`, so an iframe's document has its own.

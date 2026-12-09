---
title: Commands
summary: "Register what your app can do once, so buttons, menus, the command palette and keyboard shortcuts share the same label, state and availability."
tags: [command-system]
slug: commands
---

# Commands

A command is something your app can do: a name, a label, a kind, optional state and a handler. Register it once and every way of triggering it (a button, a menu, the palette, a [keyboard shortcut](./?c=%2Fkey-bindings.md)) shows the same label, state and availability. Its state (label, value, availability, …) comes from [cells](https://github.com/3sln/dodo/blob/main/deck/reactive.md), so every surface repaints when the state changes. A `when` cell, usually built from [app context flags](./?c=%2Fapp-context-flags.md), says where it applies. Every surface runs it through `cmd.invoke`.

## Install

The commands driver is opt-in. Install it once per document, after the drivers it uses:

```js
import {install} from '@3sln/ui';
import * as appContextFlags from '@3sln/ui/app-context-flags';
import * as keyBindings from '@3sln/ui/key-bindings';
import * as adaptiveFields from '@3sln/ui/adaptive-fields';
import * as commands from '@3sln/ui/commands';

const ui = install(document);
const flags = appContextFlags.install(ui);
const kb = keyBindings.install(ui);
const fl = adaptiveFields.install(ui);
const cmd = commands.install(ui, {bindings: kb, flags, fields: fl});
```

| Option | Gives | Without it |
|---|---|---|
| `bindings` | the key-bindings driver: default keys, remappable shortcuts, `aria-keyshortcuts` on bound controls | commands have no shortcuts |
| `flags` | surfaces freeze it while open; `<x3ui-command when>` reads its flags | the `when` attribute is ignored |
| `fields` | `params` are checked in development, and the command palette, app search and nook ask for them | a command with `params` runs with their defaults |

`commands.install(ui)` returns the same driver for that `ui` on every call and defines `<x3ui-command>` and `<x3ui-command-keybinding>`. `cmd.bindings`, `cmd.flags` and `cmd.fields` are the drivers it was given (or `null`); the [command palette](./?c=%2Fcommand-palette.md), [app search](./?c=%2Fapp-search.md) and the [nook](./?c=%2Fnook.md) take `cmd` and reach bindings and flags through it. `cmd.dispose()` removes every registration and its key bindings.

<deck-demo id="x3ui-commands" src="/demos/commands.js"></deck-demo>

## Register

```js
import {cell, derive} from '@3sln/dodo/reactive';
import {all, not} from '@3sln/ui/app-context-flags';
const playing = cell(false), book = cell(null);
const off = cmd.register({
  name: 'player.toggle',                 // identity, and the key-binding id
  kind: 'toggle',                        // 'do' (default) | 'toggle' | 'choice' | 'range'
  label: ui.i18n.cell(document.documentElement, t => t('Play'), 'app'), // a cell or a constant
  icon: derive([playing], p => (p ? 'pause' : 'play')), description, group, aliases: ['resume'],
  keys: ['Space', 'k'],                  // default shortcuts; users can change, remove and add to them
  when: all(flags.cell('player.visible'), not(flags.cell('player.seeking'))), // a Cell<boolean>
  disabled: derive([book], b => !b),     // truthy text is the reason
  unavailable: 'Start a book first',     // reason shown while unavailable
  value: playing,                        // toggle, choice, range: current state
  run: (value, meta) => playing.setValue(value), // value = the new state; meta.source = who asked
});
off();                                   // or off.update({label: 'New'}) to change it in place
```

`register([def, def, …])` registers several and returns one function that removes them all (it has no `update()`).

[Settings](./?c=%2Fsettings.md) installed with the commands driver register their toggles, choices and ranges as commands named by the setting's id, so preferences get palette rows, shortcuts and quick slots without a registration of your own.

### Cells

`label`, `description`, `icon`, `group`, `value`, `disabled`, `unavailable`, `current`, `options`, `min`, `max`, `href` and `whenLabel` each take a constant or a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md): any object with `onDirty`, `getValue` and optionally `hasValue` (make one with `cell`, `derive` or `constant` from `@3sln/dodo/reactive`; ngin queries fit too). A function is refused. The registry listens to a command's cells while it is registered, repaints every bound button, toolbar entry, palette row and nook strip when one fires (once per microtask), and stops listening when the command is removed or updated.

Running a toggle, choice or range calls `run(value)` with the new value; update your own cell there, and every surface follows.

- **No value yet.** While a cell's `hasValue()` is false, the command is unavailable with the reason "Loading…" (`get(name).loading` is true) and does not run.
- **Errors.** A cell that throws makes the command unavailable with the reason "Something went wrong", and the error is reported once through the `error` event (`detail: {name, error}`).

For a label in the user's language, use `ui.i18n.cell(el, t => t('Bold'), scope)`: a cell that is read again after every i18n refresh.

### When

`when` is a `Cell<boolean>`. Build it from app context flags with `all`, `any` and `not` from `@3sln/ui/app-context-flags`, so the palette and keymap editor can show its chips and the key-bindings driver can rank it; or pass any app cell, and name it with `whenLabel` (shown as its chip and in the reason).

### Shortcuts

`keys` is the command's list of default [binding records](./?c=%2Fkey-bindings.md): its plain keys share the command's `when`. An entry `{keys, args?, when?}` is a record of its own, so one command can have several shortcuts that do different things:

```js
cmd.register({
  name: 'player.seek', label: 'Seek', kind: 'range', min: 0, max: duration, value: position,
  keys: [{keys: 'l', args: {by: 10}}, {keys: 'j', args: {by: -10}}],  // "Seek: +10", "Seek: −10"
  run: v => position.setValue(v),
});
```

`args` is what the shortcut runs with: a choice's option value, a range value, or `{by: n}` to step a range from its current value (clamped). A record's own `when` replaces the command's for that shortcut (`when: null`: anywhere). Users change these and add their own in the [keymap editor](./?c=%2Fkeymap.md).

### Parameters

A `do` command that needs values before it runs lists them as `params`: [adaptive fields](./?c=%2Fadaptive-fields.md), the same schema settings use. `run` gets one value per field, by id; a value nobody gave is the field's `default`.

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

A toggle, choice or range command is the one-parameter case: the same surfaces treat it as a field with the command's own `options`, `min`, `max` and `step`. The palette and search ask each parameter in turn in their field (starting from the values it last ran with), and the [nook](./?c=%2Fnook.md) asks with its fast paths. `get(name).params` lists them.

### Other options

- Choices take `options: [{value, label}]`; ranges take `min`, `max`, `step`.
- A `do` with an `href` and no `run` navigates there; `current` (a boolean cell) says whether it is the page the user is on (read via `get()`).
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

`cmd.invoke(name, payload, {source})` runs a command and resolves `{ok, value, result}` or `{ok: false, why}`.

- A toggle with no payload flips.
- A range payload is clamped to `min`/`max`; `{by: n}` steps from the current value.
- A choice payload is matched to its option by string.
- An unavailable command does not run; a `refused` event carries the reason.

| Call | Returns |
|---|---|
| `get(name)` | the state read now: `label`, `enabled`, `unavailable`, `loading`, `checked`, `value`, `keys`, `display`, `whenLabels`, `groupIcon`, and for a quick item `quickRank` and `quickOn` (whether its `when` holds) … |
| `list()` | every registered command, except suspended ones (`list({all: true})` includes them) |
| `has(name)` | whether it is registered |
| `depth(name)` | how many registrations are stacked |
| `group(name, {icon})` | describe a command group: its `icon` shows on the nook's groups strip and grid headers and in search results. Returns a disposer |
| `groupInfo(name)` | what `group()` said, or `undefined` |
| `asSource()` | the registry as search documents, for a palette |

## Registering the same name again

Registering an existing name stacks the new registration on top, and the newest is live. Removing any registration leaves the others; when the top one goes, the one beneath is live again with its own label, handler and default keys. So route mounts, lazy panels, two palettes and hot reloads are safe. Registering the same definition object twice only adds a reference; it leaves when its last disposer runs.

## `<x3ui-command>`

Declare a command in HTML:

```html
<x3ui-command name="fmt.bold" label="Bold" icon="bold" kind="toggle" keys="Mod+B" group="Format"></x3ui-command>
<x3ui-command name="edit.undo" label="Undo" keys="Mod+Z" when="editor.focused history.undo"></x3ui-command>
<x3ui-command name="view.theme" label="Theme" kind="choice" value="light">
  <option value="light">Light</option><option value="dark">Dark</option>
</x3ui-command>
```

The command is registered with the commands driver of the element's document while the element is in the DOM; without one installed it registers nothing. The element renders nothing, so `hidden` on it means what your app wants.

Attributes: `name` (or `id`), `label`, `description`, `icon`, `group`, `aliases`, `when`, `quick`, `kind` (`do`, `toggle`, `choice`), `checked` or `value` for state, `unlisted` (registered, not listed), `disabled` (its text is the reason), and `keys`, comma separated (`Comma` is the comma key).

`when` is the one text form: [flag](./?c=%2Fapp-context-flags.md) ids separated by spaces, all of which must hold, with `!` to negate (`when="editor.focused !editor.readonly"`). It reads the commands driver's `flags`. For anything richer, set a cell from JS: `el.when = any(flags.cell('a'), flags.cell('b'))`.

Use a JS registration for ranges and dynamic labels. A choice reads its `<option>` children when needed; call `el.refresh()` after changing them. Changing `checked`, `value`, `label` or `keys` updates the command in place without moving it in the stack.

Triggering the command fires `x3ui-invoke` on the element (bubbling, composed, cancelable) with `detail: {name, payload, value, previous, source, invoker, flags}` (`flags`: the ids of the flags that are on). Afterwards a toggle flips `checked` and a choice sets `value`, unless a listener calls `preventDefault()`; then your app sets the state itself. `el.invoke(payload)` triggers it from code.

```js
document.addEventListener('x3ui-invoke', e => {
  if (e.detail.name === 'fmt.bold') editor.setBold(e.detail.value);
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

A bound control runs the command on click. A `<button value>` passes its value, a range input passes its number, and a `role=switch` element also responds to Enter and Space. The control shows the command's state:

- `aria-disabled` and the reason in `aria-description` while unavailable (it stays focusable), plus the `.x3-unavailable` class;
- `aria-pressed` for toggles and choice buttons;
- `aria-keyshortcuts`;
- an `aria-label` when the control has no text of its own;
- the command's `<x3ui-icon>` when the control is empty. A control with any content of its own is left alone.

Binding a control again replaces its earlier binding.

## Events

| Event | Meaning |
|---|---|
| `change` | state changed (a cell fired, or bindings, layers or i18n changed): repaint in place and keep the highlight |
| `registry` | commands were added, removed or replaced: re-query lists |
| `invoke`, `refused` | what happened when a command was triggered |
| `error` | `run` threw, or one of the command's cells did |

`change` and `registry` are batched per microtask.

## Separate registries

There is one commands driver per `ui`, so an iframe's document has its own. For tests, `createCommands({bindings, flags, layers, i18n})` builds an independent registry and `defineCommand({commands, window})` defines the element against it.

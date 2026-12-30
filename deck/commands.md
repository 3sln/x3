---
title: Commands
summary: "Register what your app can do once, and buttons, menus, the palette and keyboard shortcuts all run it with the same label, availability and parameters."
tags: [command-system]
slug: commands
---

# Commands

A command is something the user asks your app to do: play, add a bookmark, seek to a time. Register it once with `ui.commands`, and every way of running it (a button, a menu, the [command palette](./?c=%2Fcommand-palette.md), the [nook](./?c=%2Fnook.md), a keyboard shortcut) shows the same label and availability and runs the same handler. Where it applies comes from app context flags (`ui.flags`), and its shortcuts live in `ui.bindings`.

<deck-demo id="x3-commands" src="/demos/commands.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import {cell, derive} from '@3sln/dodo/reactive';

const ui = install(document);
const playing = cell(false);

ui.commands.register({
  name: 'player.toggle',
  label: derive([playing], p => (p ? 'Pause' : 'Play')),
  icon: derive([playing], p => (p ? 'pause' : 'play')),
  group: 'Playback',
  keys: ['Space', 'k'],
  run: () => playing.setValue(!playing.getValue()),
});

// <button data-command="player.toggle">Play</button> anywhere in the page runs it
```

`register` returns a function that removes the command; `off.update({label: 'New'})` changes it in place. Pass an array to register several at once. Registering a name again replaces the earlier registration (its keys and cells go with it), and calling the replaced one's remove function does nothing, so a view that registers its commands on every visit never makes duplicates.

A command holds no value. A value the user chooses and keeps (text size, theme) is a [preference](./?c=%2Fpreferences.md); a "Toggle theme" command sets the preference. Content state, such as whether the player is playing, is your app's: a label or icon may follow it, and a toggle button sets its own `aria-pressed`.

## Options you set

- `name`: the identity, and the id of its default shortcuts.
- `label`, `icon`, `description`, `group` (default `General`), `aliases`: what lists and buttons show. Each takes a constant or a [cell](https://github.com/3sln/dodo/blob/main/deck/reactive.md), so every surface repaints when it changes.
- `run(payload, meta)`: the handler. `meta.source` says who asked (`'key'`, `'control'`, `'palette'`, …). A command with an `href` and no `run` navigates.
- `keys`: default shortcuts (below).
- `when`: where it applies (below).
- `disabled`: truthy text is the reason it cannot run. `unavailable` is the reason shown while it cannot (default: the conditions it needs).
- `params`: values it needs before it runs (below).
- `listed: false` keeps it out of lists (a command only for a shortcut). `priority` orders it within its group. `quick` puts it on the [nook](./?c=%2Fnook.md)'s strip.
- `allowInEditable` lets its keys work in text fields; `repeat` lets them auto-repeat.

## Where it applies: `when` and app context flags

`ui.flags` holds named facts about the app's current context, each a `Cell<boolean>`: `table.focused`, `player.visible`, `history.undo`. A command's `when` is built from them, so it is listed, enabled and bound only where it makes sense.

```js
import {all, not} from '@3sln/x3';
const {flags} = ui;

flags.track(tableEl, 'table');                                   // table.focused: focus is inside
flags.track(playerEl, 'player', {focus: false, visible: true});  // player.visible: on screen
flags.define('table.editing', {label: 'Editing a cell'});
flags.set('table.editing', true);                                // a manual flag
flags.define('history.undo', {label: 'Can undo', default: false}); // its value until the app sets it
flags.set('history.undo', derive([history], h => h.length > 0)); // or one that follows an app cell

ui.commands.register({
  name: 'table.delete', label: 'Delete row', keys: ['Delete'],
  when: all(flags.cell('table.focused'), not(flags.cell('table.editing'))),
  run: () => deleteRow(flags.target('table')),
});
```

`track` returns a function that stops tracking; with dodo, call it in `$detach`. `flags.target(name)` is the tracked element that holds focus. `flags.cell(id)` is the same cell every time. A manual flag reads its `default` (`false` unless you declare one) until the app sets it, so a `when` can use it before the app has booted.

Build a `when` with `all`, `any` and `not` from `@3sln/x3`, so the palette and the [keymap](./?c=%2Fkeymap.md) editor can show its conditions as chips ("Table is focused"). Any other app cell works too; name it with `whenLabel`.

**One key, several meanings.** When two shortcuts share a key, the most specific live `when` wins: a focus flag beats a manual flag, which beats a visibility flag or an app cell. Conditions combined with `all` add up. Ties go to the higher `priority`, then the newest. So Space can show an answer, play audio, or move down a list, depending on where the user is:

<deck-demo id="x3-app-context-flags" src="/demos/app-context-flags.js"></deck-demo>

## Shortcuts: binding records

Every shortcut is a **binding record** in `ui.bindings`: `{keys, command, args?, when?}`. A command's `keys` are its default records. Plain strings are one record that runs the command with no payload and shares its `when`. An object `{keys, args?, when?}` is a record of its own, so one command can have several shortcuts that do different things:

```js
ui.commands.register({
  name: 'player.rate', label: 'Speed',
  params: [{id: 'rate', label: 'Speed', type: 'choice', options: RATES, default: 1}],
  keys: [{keys: 'Shift+1', args: {rate: 1}}, {keys: 'Shift+2', args: {rate: 2}}],
  run: ({rate}) => player.setRate(rate),
});
```

- Keys are chords (`Mod+K`, `Alt+Shift+S`), single keys (`?`) or sequences (`g h`). `Mod` is Cmd on Mac and Ctrl elsewhere.
- `args` is the payload: values for some or all of the params, by id. A record without `args` for a command with params asks for them (below).
- A record's own `when` replaces the command's; `when: null` means anywhere.
- Users change these records and add their own in the [keymap](./?c=%2Fkeymap.md) editor; `ui.bindings.remap(id, keys)` does it from code.

Keys are skipped while the user types in a text field (unless `allowInEditable`), during IME composition, under a modal or a sheet the command is not in (`overLayers: true` keeps a command's keys working there), when the key is a plain letter, digit or symbol and the focus is in an open popover, and when Space, Enter or an arrow lands on a control that uses it. A shortcut matches the same press on any keyboard layout, and `ui.bindings.format('Mod+Shift+P')` shows it as `⇧⌘P` on Mac and `Ctrl+Shift+P` elsewhere.

When a key moves focus into a text field on the page (`/` to search), Escape there clears what was typed, and the next Escape (or the first, in an empty field) returns focus to where the key was pressed, so the page's letter keys work again. A field that handles Escape itself (`preventDefault()`) keeps it.

**Escape in a view.** Open overlays (dialogs, popovers, menus, sheets, tooltips, the nook) take Escape first: each closes and consumes it. With none open, a view may use Escape for itself, such as clearing its selection before the app steps back. Either bind it (`keys: ['Escape']`: the binding runs only while no overlay is open, whatever its `overLayers`) or handle `keydown` on the view's element and call `preventDefault()`; x3's own page-level Escape handling (the field return above) then leaves the key alone.

```js
ui.commands.register({name: 'list.deselect', label: 'Clear selection', keys: ['Escape'],
  when: flags.cell('list.selected'), run: clearSelection});
```

For a key that runs no command, bind it directly:

```js
const off = ui.bindings.bind({id: 'mail.next', label: 'Next message', keys: 'j', when: flags.cell('mail.focused'), run: next});
```

## Parameters and payload

A command that needs values lists them as `params`, a schema of [adaptive fields](./?c=%2Fadaptive-fields.md) (`toggle`, `choice`, `range`, `number`, `text`, `color`). `run` gets one value per field, by id; a value nobody gave is the field's `default`, which may be a cell (a seek starts from the current position).

```js
ui.commands.register({
  name: 'player.sleep', label: 'Sleep timer', icon: 'timer',
  params: [
    {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30},
    {id: 'fade', label: 'Fade out', type: 'toggle', default: true, optional: true},
  ],
  keys: [{keys: 'z', args: {minutes: 15}}],
  run: ({minutes, fade}) => sleep(minutes, {fade}),
});

await ui.commands.invoke('player.sleep', {minutes: 45}); // run({minutes: 45, fade: true})
```

The palette, [app search](./?c=%2Fapp-search.md) and the nook ask for missing params in a shape that suits them: one field in the surface's own input, two or three choices as steps, anything else as a form. Each starts from the value it last ran with. An `optional` field is never asked as a step. Set `ask: 'steps'` or `ask: 'form'` to choose.

A shortcut or a bound button without a payload asks the same way when the command palette is installed, and runs with the defaults when it is not.

The schema is plain data, so an agent can call your commands: `toJSONSchema(params)` from `@3sln/x3/adaptive-fields/json-schema` gives a tool's input schema, and its handler is `ui.commands.invoke(name, payload, {source: 'agent'})`.

## Running and reading

`ui.commands.invoke(name, payload?, {source})` is what every surface calls. It resolves `{ok: true, payload, result}`, or `{ok: false, why}` when the command is unavailable. `ui.commands.get(name)` reads its state now (`label`, `enabled`, `unavailable`, `keys`, `params`, …).

A command is unavailable while its `when` does not hold, while it is `disabled`, while one of its cells has no value yet ("Loading…") or throws, and while a modal it does not belong to is open. Surfaces show the reason.

### Buttons

Any control with `data-command="name"` runs that command: x3 binds it the first time it is pointed at, focused, clicked or pressed, in the document and in open shadow roots, so markup you mount later needs no extra call. `ui.commands.bind(el, name)` binds one control yourself, and `bindAll(root)` binds every `[data-command]` under it at once, so each shows its state before anyone touches it (an empty one gets its icon). A bound control runs the command on click, and shows its state: `aria-disabled` and the reason while unavailable (it stays focusable), `aria-keyshortcuts`, and the command's label and icon when it has no content of its own. For a command with one param, a `<button value>` or a range input supplies it.

### `<x3-command>`

Declare a command in HTML. It is registered while the element is in the DOM, and fires `x3-invoke` (bubbling, composed) when run:

```html
<x3-command name="edit.undo" label="Undo" keys="Mod+Z" when="editor.focused history.undo"></x3-command>
<script type="module">
  document.addEventListener('x3-invoke', e => { if (e.detail.name === 'edit.undo') editor.undo(); });
</script>
```

Its `when` attribute lists flag ids that must all hold, with `!` to negate. `keys` is comma separated (`Comma` is the comma key). Use JS for params and changing labels.

### `<x3-command-keybinding>`

Writes a command's current shortcut into text, for the platform and following the user's changes:

```html
<p class="tip">Press <x3-command-keybinding command="notes.new"></x3-command-keybinding> for a new note.</p>
```

`show="all"` lists every shortcut. With none, it renders nothing and matches `:state(unbound)`, so you can hide the sentence: `.tip:has(x3-command-keybinding:state(unbound)) { display: none }`. Style each key with `::part(key)`.

## Recipes

**A live value that starts from what the page already knows.** A cell with no value yet makes its commands "Loading…" until it has one. When the page already holds the first value (rendered by the server, or in the boot payload), start the cell with it and let the live source update it from then on:

```js
const inbox = cell(boot.inbox);                       // the first value, at once
socket.addEventListener('inbox', e => inbox.setValue(e.detail));
ui.commands.register({name: 'inbox.next', label: 'Next message', keys: ['j'],
  disabled: derive([inbox], i => (i.unread ? false : 'Nothing unread')), run: next});
```

**A command that lives in a dialog.** A `<x3-command>` inside a dialog or popover is available only while that layer is open and on top, so the palette and shortcuts skip it otherwise. From code, pass `register(def, {layer: dialogEl})`.

**Undo that is available only when there is something to undo.** Make a flag follow your history cell and use it as `when`, as in the demo above:

```js
flags.set('note.canUndo', derive([history], h => h.length > 0));
ui.commands.register({name: 'note.undo', label: 'Undo', keys: ['Mod+Z'], allowInEditable: true,
  when: flags.cell('note.canUndo'), unavailable: 'Nothing to undo', run: undo});
```

## Gotchas

- `label`, `icon`, `disabled` and the other display fields take a cell or a constant, never a function: `register` throws. So do `value`, `checked`, `options`, `min` and `max` on a command: give it `params`, or make the value a preference.
- A palette, search box or menu takes focus, which would turn off the focus flags of the place it was opened from. They call `flags.freeze()` while open, so the commands keep the context the user was in. Do the same in your own command surface, or mark it `data-x3-surface`.
- Each document has its own `ui`, so an iframe has its own commands, flags and bindings.

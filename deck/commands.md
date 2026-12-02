---
title: Commands
summary: "ui.commands registers what your app can do, once, so buttons, menus, the palette and keyboard shortcuts share the same label, state and availability."
tags: [core, commands, keys]
slug: commands
---

# Commands

A command is something your app can do: a name, a label, a kind, optional state and a handler. Register it once and every way of triggering it (a button, a menu, the palette, a [keyboard shortcut](./?c=%2Fkeys.md)) shows the same label, state and availability. A [context](./?c=%2Fcontext.md) `when` says where it applies. Every surface runs it through `ui.commands.invoke`.

<deck-demo id="x3ui-commands" src="/demos/commands.js"></deck-demo>

## Register

```js
const off = ui.commands.register({
  name: 'player.toggle',                 // identity, and the ui.keys binding id
  kind: 'toggle',                        // 'do' (default) | 'toggle' | 'choice' | 'range'
  label: ({t}) => t('Play'),             // a value, or a function re-read on every paint
  icon: () => (playing ? 'pause' : 'play'), description, group, aliases: ['resume'],
  keys: ['Space', 'k'],                  // default keys; users can remap them in ui.keys
  when: 'player.visible',                // context terms, or (ctx) => boolean
  disabled: () => !book,                 // boolean or function; truthy text is the reason
  unavailable: 'Start a book first',     // reason shown while unavailable
  value: () => playing,                  // toggle, choice, range: current state
  run: (value, meta) => player.toggle(), // value = the new state; meta.source = who asked
});
off();                                   // or off.update({label: 'New'}) to change it in place
```

`label`, `icon`, `group`, `description`, `disabled`, `unavailable`, `value`, `options`, `min` and `max` may be functions. Each receives `{t, context}`: `t` translates in the `x3ui.commands` scope for the document's locale, and `context` is the live [context](./?c=%2Fcontext.md).

`register([def, def, …])` registers several and returns one function that removes them all (it has no `update()`).

### Tell the registry when your state changes

Commands read your own state (`value: () => playing`, `disabled: () => !book`), which the registry cannot see change. After changing it, call **`ui.commands.changed()`**. Every bound button, toolbar entry, palette row and nook strip then repaints; without the call they show stale state. Changes to `ui.context`, `ui.keys` and i18n trigger this for you.

### Other options

- Choices take `options: [{value, label}]`; ranges take `min`, `max`, `step`.
- A `do` with an `href` and no `run` navigates there; `current: ctx => boolean` says whether it is the page the user is on (read via `get()`).
- `group` defaults to `General`. `quick` orders the nook strip; `priority` orders within the group and breaks key ties; `listed: false` keeps it out of lists.
- `allowInEditable`, `repeat` and `overrideControls` pass to the [key binding](./?c=%2Fkeys.md); `inLayer` keeps it available under a modal.

`register(def, {layer})` ties a command to a dialog: it stays available while that dialog is the top modal.

## Availability

A command is available when all of these hold:

1. No modal it does not belong to is on top (unless it has `inLayer`, or its `layer` is that modal).
2. It is not `disabled`.
3. Its `when` matches.

Otherwise it reports the first failed reason: "not while a dialog is open", the `disabled` text, or `unavailable` (default: "needs: " and the missing context labels). A truthy `unavailable` wins over `disabled` text.

**Command surfaces.** A palette, search or menu pushed into [layers](./?c=%2Fplace-layers.md) as a surface does not block commands: they stay available to pick from it. Only their keys pause, except `allowInEditable` ones such as `palette.open`.

## Invoke and read

`ui.commands.invoke(name, payload, {source})` runs a command and resolves `{ok, value, result}` or `{ok: false, why}`.

- A toggle with no payload flips.
- A range payload is clamped to `min`/`max`.
- A choice payload is matched to its option by string.
- An unavailable command does not run; a `refused` event carries the reason.

| Call | Returns |
|---|---|
| `get(name)` | resolved, translated state: `label`, `enabled`, `unavailable`, `checked`, `value`, `keys`, `display`, `whenLabels`, … |
| `list()` | every registered command |
| `has(name)` | whether it is registered |
| `depth(name)` | how many registrations are stacked |
| `asSource()` | the registry as search documents, for a palette |

## Registering the same name again

Registering an existing name stacks the new registration on top, and the newest is live. Removing any registration leaves the others; when the top one goes, the one beneath is live again with its own label, handler and default keys. So route mounts, lazy panels, two palettes and hot reloads are safe. Registering the same definition object twice only adds a reference; it leaves when its last disposer runs.

## `<x3ui-command>`

Declare a command in HTML:

```html
<x3ui-command name="fmt.bold" label="Bold" icon="bold" kind="toggle" keys="Mod+B" group="Format"></x3ui-command>
<x3ui-command name="edit.undo" label="Undo" keys="Mod+Z" when="history.undo" disabled="Nothing to undo"></x3ui-command>
<x3ui-command name="view.theme" label="Theme" kind="choice" value="light">
  <option value="light">Light</option><option value="dark">Dark</option>
</x3ui-command>
```

The command is registered while the element is in the DOM. The element renders nothing, so `hidden` on it means what your app wants.

Attributes: `name` (or `id`), `label`, `description`, `icon`, `group`, `aliases`, `when`, `quick`, `kind` (`do`, `toggle`, `choice`), `checked` or `value` for state, `unlisted` (registered, not listed), `disabled` (its text is the reason), and `keys`, comma separated (`Comma` is the comma key).

Use a JS registration for ranges and dynamic labels. A choice reads its `<option>` children when needed; call `el.refresh()` after changing them. Changing `checked`, `value`, `label` or `keys` updates the command in place without moving it in the stack.

Triggering the command fires `x3ui-invoke` on the element (bubbling, composed, cancelable) with `detail: {name, payload, value, previous, source, invoker, context}`. Afterwards a toggle flips `checked` and a choice sets `value`, unless a listener calls `preventDefault()`; then your app sets the state itself. `el.invoke(payload)` triggers it from code.

```js
document.addEventListener('x3ui-invoke', e => {
  if (e.detail.name === 'fmt.bold') editor.setBold(e.detail.value);
});
```

Elements report through `x3ui-invoke`; JS registrations use `run`. Native `commandfor` invokers are not supported.

## Buttons: `bind` and `bindAll`

```js
ui.commands.bind(button, 'fmt.bold');          // any element, shadow roots included; returns unbind
ui.commands.bindAll(document);                 // binds every [data-command]; call again for new markup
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
| `change` | state changed (labels, checked, availability, keys): repaint in place and keep the highlight |
| `registry` | commands were added, removed or replaced: re-query lists |
| `invoke`, `refused`, `error` | what happened when a command was triggered |

`change` and `registry` are batched per microtask. Calling `changed()` alone never fires `registry`.

## Without install

`install()` creates `ui.keys` and `ui.commands` and defines `<x3ui-command>`. To set them up yourself, `createCommands({keys, context, layers, i18n})` builds a registry and `defineCommand({commands, window})` defines the element against it.

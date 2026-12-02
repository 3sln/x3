---
title: Commands
summary: "ui.commands: one registry of what an app can do, with state, availability, default keys and stacked registrations, plus the <x3ui-command> element and bind()/bindAll() for buttons."
tags: [core, commands, keys]
slug: commands
---

# Commands

A command is *what* the app can do: a name, a label, a kind, some state and a handler. [Keys](./?c=%2Fkeys.md) are how you trigger it from the keyboard, [context](./?c=%2Fcontext.md) (`when`) says where it applies, and surfaces (a toolbar button, a menu, a palette) are views of it. Every surface calls `ui.commands.invoke`, so state, availability and shortcuts cannot drift apart.

<deck-demo id="x3ui-commands" src="/demos/commands.js"></deck-demo>

## Register

```js
const off = ui.commands.register({
  name: 'player.toggle',                 // identity, and the ui.keys binding id
  kind: 'toggle',                        // 'do' (default) | 'toggle' | 'choice' | 'range'
  label: ({t}) => t('Play'),             // a value, or a function re-read on every paint
  icon: () => (playing ? 'pause' : 'play'), description, group, aliases: ['resume'],
  keys: ['Space', 'k'],                  // DEFAULT bindings; users remap them in ui.keys
  when: 'player.visible',                // context tags, or (ctx) => boolean
  disabled: () => !book,                 // boolean or function; truthy text is the reason
  unavailable: 'Start a book first',     // reason shown while unavailable (default: the missing context labels)
  value: () => playing,                  // toggle, choice, range: current state
  run: (value, meta) => player.toggle(), // value = the new state; meta.source = who asked
});
off();                                   // or off.update({label: 'New'}) to patch in place
```

`label`, `icon`, `group`, `description`, `disabled`, `unavailable`, `value`, `options`, `min` and `max` may be functions; each receives `{t, context}`: `t` translates in the `x3ui.commands` scope for the document's locale, and `context` is the live context. `register([def, def, …])` takes an array and returns one disposer for all of them (`update()` is per definition, so it is absent on the array form). A truthy `unavailable` is shown as the reason even when `disabled` carries its own text.

Commands read your own state (`value: () => playing`, `disabled: () => !book`), and the registry cannot see it change. After you change such state, call **`ui.commands.changed()`**: it fires one coalesced `change`, and every bound button, toolbar entry, palette row and nook strip repaints. Without it they go stale. (`ui.context`, `ui.keys` and i18n changes already trigger it.)

Other flags: `quick` (nook strip order), `priority` (order within its group in lists, and the key tie-break), `listed: false`, `allowInEditable`, `repeat`, `overrideControls`, `inLayer` (stays available under a modal), and `register(def, {layer})` to scope a command to a dialog. Choices take `options: [{value, label}]`; ranges take `min`, `max`, `step`. There is no separate navigation kind: a `do` with an `href` and no `run` goes there, and `current: ctx => boolean` says whether it is the place the user already is (read back through `get()`). A command without a `group` is in `General`.

## Availability

A command is available when three things hold: no modal layer it does not belong to is on top (unless `inLayer`, or its `layer` is that modal), it is not `disabled`, and its `when` matches. A refused command carries the first reason that failed: "not while a dialog is open", the `disabled` text, or `unavailable` (by default "needs: " and the missing context labels). A **command surface** (a palette, search or menu pushed into [layers](./?c=%2Fplace-layers.md) as a surface) is the exception to the layer rule: under it commands stay available to pick, and only their keys pause, except `allowInEditable` ones such as `palette.open`.

`ui.commands.invoke(name, payload, {source})` is the one entry point and resolves `{ok, value, result}` or `{ok: false, why}`. A toggle given no payload flips; a range is clamped; a choice matches its option by string. An unavailable command is refused (a `refused` event with the reason) instead of run. `get(name)` returns the resolved, localised state (`label`, `enabled`, `unavailable`, `checked`, `value`, `keys`, `display`, `whenLabels`, …); `list()`, `has(name)` and `depth(name)` complete the read side.

## Registrations stack

Registering a name again stacks it: the newest is live, and disposing *any* registration leaves the others alone. When the newest goes, the one under it is live again, with its own label, handler and default keys. This is what makes route mounts, lazy panels, two palettes and hot reloads safe. Registering the very same definition object twice only adds a reference (it leaves the stack with its last disposer).

## `<x3ui-command>`

```html
<x3ui-command name="fmt.bold" label="Bold" icon="bold" kind="toggle" keys="Mod+B" group="Format"></x3ui-command>
<x3ui-command name="edit.undo" label="Undo" keys="Mod+Z" when="history.undo" disabled="Nothing to undo"></x3ui-command>
<x3ui-command name="view.theme" label="Theme" kind="choice" value="light">
  <option value="light">Light</option><option value="dark">Dark</option>
</x3ui-command>
```

Being in the DOM registers it (its own connected and disconnected callbacks; nothing observes the document), and it renders nothing, so the app's `hidden` attribute keeps its meaning. Attributes: `name` (or `id`), `label`, `description`, `icon`, `kind` (`do`, `toggle`, `choice`), `keys` (comma separated; `Comma` is the comma key), `when`, `group`, `quick`, `checked` or `value`, `unlisted` (registered, not listed), `aliases`, and `disabled` (its text is the reason). Ranges and dynamic labels are JS registrations. A choice reads its `<option>` children when asked; call `el.refresh()` after changing them.

Changing `checked` or `value` is a state change, and so is editing a label or `keys`: none of them re-registers or reorders the stack.

Triggering fires `x3ui-invoke` on the element: composed, bubbling and cancelable, with `detail: {name, payload, value, previous, source, invoker, context}`. Afterwards a toggle flips `checked` and a choice sets `value`, unless a listener calls `preventDefault()` (controlled mode, where the app sets the state itself). `el.invoke(payload)` triggers it by hand.

```js
document.addEventListener('x3ui-invoke', e => {
  if (e.detail.name === 'fmt.bold') editor.setBold(e.detail.value);
});
```

Two handler styles, no third: elements fire `x3ui-invoke`, JS registrations use `run`. There is no `commandfor` support, since native invokers cannot show state on the button and would need a document-wide observer.

## Buttons: `bind` and `bindAll`

```js
ui.commands.bind(button, 'fmt.bold');          // anywhere, shadow roots included; returns unbind
ui.commands.bindAll(document);                 // one pass over [data-command]; call again for new markup
```

A bound control runs the command on click (a `<button value>` passes its value; a range passes its number; a `role=switch` div also answers Enter and Space) and reflects state: `aria-disabled` plus the reason in `aria-description` (it stays focusable), the `.x3-unavailable` class, `aria-pressed` for toggles and choice buttons, `aria-keyshortcuts`, an `aria-label` when the control has no text of its own, and the command's `<x3ui-icon>` when the control is empty (a control with any content of its own is never touched). Binding a control again replaces the earlier binding.

## Events

`change` means state changed (labels, checked, availability, keys): repaint in place and keep the highlight. `registry` means names were added, removed or replaced: re-query lists. Both are coalesced per microtask, and a background tick that only calls `changed()` never fires `registry`. `invoke`, `refused` and `error` report what happened.

## Wiring

`install()` creates `ui.keys` and `ui.commands` and defines `<x3ui-command>` in the window. Without it, `createCommands({keys, context, layers, i18n})` builds a registry and `defineCommand({commands, window})` defines the element against it. `commands.asSource()` is the registry as search documents for a palette.

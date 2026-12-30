---
title: Command palette
summary: "Press Mod+K, type, and run any command the app has registered."
tags: [command-system]
slug: command-palette
---

# Command palette

`@3sln/x3/command-palette` lists the app's [commands](./?c=%2Fcommands.md) in a [quick pick](./?c=%2Fpick.md): press Mod+K, type a few letters, press Enter. Commands appear in their groups, with their icons, shortcuts and the conditions that make them available.

<deck-demo id="x3-command-palette" src="/demos/command-palette.js"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as commandPalette from '@3sln/x3/command-palette';

const ui = install(document, {app: 'notes'});
const palette = commandPalette.install(ui);   // registers palette.open on Mod+K and Mod+Shift+P
palette.open();
```

Or declare it: `<x3-command-palette></x3-command-palette>`.

A command without params closes the palette and then runs, so focus is back where the user was. A command with params asks for them in place, in the palette's own field, as steps or as a form ([parameters](./?c=%2Fcommands.md)), then runs. Once installed, the palette also asks for the params of a command run by a shortcut or a button without a payload.

The filter matches labels, groups, descriptions and aliases, ignoring case and accents, and accepts abbreviations ("txt sz" finds Text size). Commands the user ran recently come first.

## Options you set

- `keymap`: the [keymap](./?c=%2Fkeymap.md) driver. Rows without a shortcut get an **Add shortcut** button, and Alt+Enter opens the shortcut editor at the highlighted command.
- `shortcuts`: the keys that open it (default `['Mod+K', 'Mod+Shift+P']`; `false` registers no command).
- `showUnavailable: true`: list unavailable commands dimmed, with the reason, for a help view. By default they are hidden.
- `placeholder`: the field's text.

## Check that it finds everything

Before you take a button off the screen, its command has to be in the palette. `uncovered` lists the visible controls that the palette does not find by their name, for a test that walks your pages:

```js
import {uncovered} from '@3sln/x3/command-palette/check';

for (const page of pages) {
  await open(page);
  assert.deepEqual(uncovered(ui).map(c => c.name), []);   // [{el, name}]
}
```

A control counts as found when it runs a listed command, links where one goes, or when the palette lists a command for its name, also one that can't run now. A form's submit buttons and tabs are left out. Put `data-x3-no-command` on what is content and not the app's own, such as a list of someone's documents, or pass `{ignore: (el, name) => boolean}`. `{root}` checks part of a page. The rows of closed `<x3-menu>`s are checked too.

If your app has a search of its own over the commands, let it answer: `uncovered(ui, {find: words => names})` returns the names it lists for those words.

## Gotchas

- When an [app search](./?c=%2Fapp-search.md) is mounted, it takes Mod+K; the palette keeps Mod+Shift+P.
- Its shortcuts work in text fields. If your editor uses Mod+K for links, pass other `shortcuts`. Mod+Shift+P opens a private window in Firefox.
- While open, the palette keeps the context it was opened from: a command that needs `table.focused` is still listed when it was opened from the table.

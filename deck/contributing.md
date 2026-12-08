---
title: Contributing
summary: "How to add a component: where code goes, the card and demo it needs, the checks to run, and how to write cards."
tags: [core, contributing]
slug: contributing
---

# Contributing

This is a bun workspace.

```
packages/ui/src/core/**             @3sln/ui
packages/ui/src/compositions/<x>/** @3sln/ui/<x>
packages/ui/src/theme/**            @3sln/ui/theme (no DOM)
packages/ui/src/internal/**         not public
deck/                               these cards; demos in deck/demos/
```

Run the docs with `bun install` then `bun run dev` at the repo root. `bun run build` writes the static site to `deck/out`.

## Adding a component

1. **Choose core or composition.** Prefer native HTML and a role class where they suffice. Decide whether it is a core primitive or a composition (`src/compositions/<name>/`, exported as `@3sln/ui/<name>`). Keep core light: core never imports a composition.
2. **Write the element** following [Conventions](./?c=%2Fconventions.md): an `x3ui-` name, native light-DOM parts where possible, hosts position and inner parts paint, composed prefixed events, state as custom states, knobs as `--x3ui-<el>-*`. Extend the window's own `HTMLElement` (`win.HTMLElement`) so it works in iframes. A composition exports `install(ui, options)` returning its driver (`{...api, css, dispose()}`); it defines its elements there, once per window, and its elements find the driver of their own document.
3. **Add its sheet** to the driver's `css`, built in that `ui`'s document and starting with the layer order like core's sheets. Use only semantic tokens. Elements adopt their own sheets into their shadow roots.
4. **Make it accessible**: name, keyboard, focus ring, forced colours, reduced motion, hit targets ([Accessibility and contrast](./?c=%2Faccessibility.md)). Test it inside a shadow root as well as the document.
5. **Write a card and a demo.** Both are required (see below).
6. **Run the checks** (below).

Core, the drivers and leaf controls don't use dodo. A composition that renders a list which changes while someone works in it (the settings screen, the keymap editor) renders with dodo through `src/internal/dodo.js`: `dodoFor(options.dodo)` gives the app's instance, else one shared instance loaded on first render. Take `dodo` as an install option. Apps built on dodo use these elements and sheets unchanged.

## Card and demo

The card is `deck/<name>.md`. The demo is a module in `deck/demos/`, embedded in the card:

```markdown
<deck-demo id="x3ui-popover-basic" src="/demos/popover-basic.js"></deck-demo>
```

```js
// deck/demos/popover-basic.js
import {adopt} from './adopt.js';

export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container); // the panel is a shadow root: adopt norm, base and anim into it
    const sub = placement$.subscribe(p => {
      container.innerHTML = `<button class="x3-secondary" popovertarget="p">Open</button><x3ui-popover id="p" placement="${p}">Hello</x3ui-popover>`;
    });
    signal.addEventListener('abort', () => { sub.unsubscribe(); container.replaceChildren(); });
  });
};
```

- The `id` is unique across the deck. Close the tag; don't self-close it.
- Expose useful knobs with `driver.property`: placement, presentation, density, seeds.
- Each panel is a shadow root, so adopt the x3 sheets the demo uses with `deck/demos/adopt.js` (a demo helper, not library API). Paint with tokens only, never literal colours.
- Keep the first view calm: the component and one line of instructions. No debug borders or logs.
- A component that owns the window (like the nook) runs its demo in an iframe, so it doesn't share keys and corners with other demos.
- A demo that shows a phone uses `deck/demos/device.js` (`deviceFrame(container, signal, {title})`), which renders the page in an iframe at a real device size (390 by 844 by default), whole and scaled uniformly to its pane, with width presets, **Rotate** and **Open full size**. Give the card's `<deck-demo>` its height with a style attribute, for example `style="height: min(58rem, 92dvh); max-height: none"`: the demo's default height is capped well below a phone's. Don't size the frame in the demo.
- Add every new demo to the list in `test/dom/shadow-rtl.test.js`, which mounts each demo in an open shadow root and under `dir=rtl`.

## Writing cards

Cards document what a thing is and how to use it.

- Open with one or two plain sentences: what it is and when to use it. Then the demo, then the smallest working example.
- Then the API (options, methods, events, CSS hooks, tokens, keys), what users see, keyboard, touch and accessibility notes, phone vs desktop, and a short "See also".
- Present tense, short sentences, everyday words. Define a term the first time you use it. Prefer a table or example to a paragraph.
- Design guidance cards use "do this / avoid this" with small examples.
- Keep every fact a user needs. Leave out history, decisions, rationale essays, status, budgets, test details, internal implementation and marketing words. That belongs in `DEVLOG.md`.
- State a current limitation once, plainly, as current behaviour.
- Anything undocumented doesn't exist, so cut what helps nobody: no "not included" or "non-goals" lists, no restating the summary or the card's own rules, no generic accessibility or i18n boilerplate (those rules live once in their own cards), no hedges ("note that", "simply", "out of the box").
- No indexes: no card lists, tables of contents or "in this card" lists. Deck has its own listing and search. Link to another card inline where the reader needs it.
- Front matter: `title`, a one-sentence `summary`, `tags` (`core` or `composition`, plus topics) and `slug`.
- Link cards as `[text](./?c=%2Fname.md)`. Cards must read well as plain Markdown on GitHub.

## Dev-only checks

Core keeps programmer-error checks (argument validation, console warnings) behind `import {DEV} from '#dev'`. It resolves to `src/internal/dev.js` under the `development` condition and to a constant `false` otherwise, so bundlers remove the checks. Anything an app needs at run time (errors from a failed load, `keys.validate`) must not sit behind `DEV`.

## Checks

| Command | What it does |
|---|---|
| `bun run test` | Node, Bun and DOM tests (web-test-runner, Chromium and Firefox), using the `development` build |
| `X3_BUILD=default bun run test:dom` and `bun run test:node:default` (in `packages/ui`) | The suite against the default build; tests of dev-only checks fail there by design |
| `bun run lint` | Core does not import a composition; baked tokens and icons are up to date |
| `bun run size` | Every entry stays within its gzipped size budget |
| `bun run bake` | Regenerates baked tokens and icons |

Format with prettier using the repo's `.prettierrc`.

## Naming and stable API

Prefixes and naming are in [Conventions](./?c=%2Fconventions.md). Also:

- Icon keys are semantic, never glyph names.
- No product names in shared tokens (`--x3-overlay-inset-bottom`, not a nook token).
- The UI flags, keys and commands drivers, `ui.layers`, `ui.place`, `ui.motion`, `ui.icons` and the `--x3-*` tokens are stable API. Announce any rename or removal.

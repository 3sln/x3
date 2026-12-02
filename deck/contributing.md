---
title: Contributing
summary: "How to add a component: where code lives, the required card and demo, and a naming checklist."
tags: [core, contributing]
slug: contributing
---

# Contributing

## Layout

```
packages/        runtime workspaces (packages/ui is @3sln/ui)
deck/            these docs: one Markdown card per topic, demos in deck/demos/
```

The concept-phase prototypes are retired: every rule they held that is still true is in these cards, and the prototypes stay in version control.

This is a bun workspace. Run the docs with `bun install` then `bun run dev` at the repo root; `bun run build` writes the static site to `deck/out`.

## Adding a component

1. **Check it belongs.** Prefer native HTML and a role class. Wrappers, layout systems and the other items in [Overview](./?c=%2Foverview.md) are out of scope. Decide whether it is a **core** primitive or a composition built on core (see the split in Overview); keep core light.
2. **Code** goes in the runtime package under `packages/`, as a custom element that follows [Conventions](./?c=%2Fconventions.md): `x3ui-` name, light-DOM native parts where possible, hosts position and inner parts paint, composed prefixed events, state as custom states, knobs as `--x3ui-<el>-*`. Use a plain `HTMLElement` (defined through `registerElements`, from the installing window).
   **dodo is not a dependency today.** No shipped element uses it: core elements are small leaves, form-adjacent controls or hand-tuned imperative code (pick's keyed rows, toolbar folding), where dodo's reconciliation buys nothing and would add size and a second shared copy to every entry. Apps built on dodo use these elements and sheets unchanged. Reach for dodo when a component renders a large, data-driven tree that changes as a whole (the coming audiobook player is the first candidate); record that as a decision, since it adds a dependency.
3. **Sheets**: add a component sheet to `ui.css` that starts with the full `@layer x3.norm, x3.tokens, x3.base;` statement, and uses only semantic tokens.
4. **Accessibility**: label, keyboard, forced colours, reduced motion, hit targets ([Accessibility and contrast](./?c=%2Faccessibility.md)). Test it inside a shadow root as well as the document.
5. **A card and a demo are required for every component.** The card is `deck/<name>.md` with front matter and the essential content (attributes, properties, events, states, tokens, mobile and desktop behaviour) written in prose, tables and code so it reads on GitHub. The demo is supplementary:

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

The `id` must be unique across the deck, and the tag must be closed (not self-closing). Expose the interesting knobs as `driver.property`: placement, presentation, density, seeds. Deck mounts each panel in a shadow root, so a demo adopts the x3 sheets it uses (`deck/demos/adopt.js`, a demo helper, not library API) and paints with tokens only, never literal colours. Keep the first view calm: the component, one line of instructions, no debug borders or log lines. A demo whose component owns the window (the nook) runs in an iframe so it does not share keys and corners with the card's other demos.

## Development and default builds

Core keeps programmer-error checks (argument validation, console warnings) behind `import {DEV} from '#dev'`, a package subpath import that resolves to `src/internal/dev.js` under the `development` condition and to `dev-off.js` (a constant `false`) otherwise, so a bundler folds the checks away. Tests run the `development` build (`web-test-runner` and `node`/`bun --conditions=development`). To run the suite against the default build: `X3_BUILD=default bun run test:dom` and `bun run test:node:default`; the tests that assert the dev-only checks fail there by design. Anything an app needs at run time (errors from a failed load, `keys.validate`) must not sit behind `DEV`.

Every demo is also mounted inside an open shadow root and under `dir=rtl` by `test/dom/shadow-rtl.test.js`; a new demo goes into its list.

## Card style

Front matter with `title`, `summary` and `tags` (use `core` for baseline cards, `composition` for composites). Concise, paraphrased, with rules first and a sentence of rationale; do and don't examples and snippets. No prototype internals or review history. Link other cards as `[text](./?c=%2Fname.md)`. Deck resolves that to its in-app card link. On GitHub it opens the `deck/` directory listing (the query is ignored), which is the best one form can do for both; plain `name.md` links would open the raw file inside deck.

## Naming checklist

- Element and event: `x3ui-<name>`; events composed.
- Tokens: `--x3-<category>-<role>[-<variant>]`; element knobs `--x3ui-<el>-<knob>`.
- Role classes `.x3-<role>`; no `data-*` for styling.
- Semantic icon keys, never glyph names.
- No product names in family-level tokens (`--x3-overlay-inset-bottom`, not a nook token).
- Keep `ui.keys`, `ui.layers`, `ui.place`, `ui.motion`, `ui.icons` and the `--x3-*` tokens stable; changes to them are announced as renamed or removed.

Formatting: prettier with the repo's `.prettierrc`.

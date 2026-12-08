# Contributing

This is a bun workspace.

```
packages/ui/src/core/**             @3sln/ui
packages/ui/src/compositions/<x>/** @3sln/ui/<x>
packages/ui/src/theme/**            @3sln/ui/theme (no DOM)
packages/ui/src/internal/**         not public
deck/                               these cards; demos in deck/demos/
```

Run the docs as the [README](README.md) describes.

## Adding a component

1. **Choose core or composition.** Prefer native HTML and a role class where they suffice. Decide whether it is a core primitive or a composition (`src/compositions/<name>/`, exported as `@3sln/ui/<name>`). Keep core light: core never imports a composition.
2. **Write the element** following [Conventions](deck/conventions.md): an `x3ui-` name, native light-DOM parts where possible, hosts position and inner parts paint, composed prefixed events, state as custom states, knobs as `--x3ui-<el>-*`. Extend the window's own `HTMLElement` (`win.HTMLElement`) so it works in iframes. A composition exports `install(ui, options)` returning its driver (`{...api, css, dispose()}`); it defines its elements there, once per window, and its elements find the driver of their own document.
3. **Add its sheet** to the driver's `css`, built in that `ui`'s document and starting with the layer order like core's sheets. Use only semantic tokens. Elements adopt their own sheets into their shadow roots.
4. **Make it accessible**: name, keyboard, focus ring, forced colours, reduced motion, hit targets ([Accessibility and contrast](deck/accessibility.md)). Test it inside a shadow root as well as the document.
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
- Cards are public documentation: library usage, API reference and UI design principles only. Contributor guides, device-test checklists, labs, experiments and project management go in this file, `AGENTS.md` or `DEVLOG.md`, never in `deck/`.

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

Prefixes and naming are in [Conventions](deck/conventions.md). Also:

- Icon keys are semantic, never glyph names.
- No product names in shared tokens (`--x3-overlay-inset-bottom`, not a nook token).
- The UI flags, keys and commands drivers, `ui.layers`, `ui.place`, `ui.motion`, `ui.icons` and the `--x3-*` tokens are stable API. Announce any rename or removal.

## Nook lab

The nook lab is a bench for the nook's fast paths: one quick item of each shape, every threshold as a knob, and a trace of what the gesture recogniser decided. It is a maintainer tool, so it is not in the published deck. Its card is `deck/dev/nook-lab.md` and its demo `deck/demos/nook-lab.js`. The deck config excludes `dev/**` and the lab demo from `bun run build`; the dev server still serves it.

```sh
bun run dev            # then open http://localhost:5173/?c=%2Fnook-lab.md
bun run dev -- --host  # reachable from a phone on your network
```

The card lists the quick items and knobs and explains the trace.

## Try it on a phone

Touch behaviour can only be judged on a real phone. Run the deck on your network and open it there:

```sh
bun run dev -- --host
# Network: http://192.168.1.20:5173/
```

Use the address it prints on the phone (same Wi-Fi). Test on real **Android Chrome** and real **iOS Safari**; a desktop browser's touch emulation is not the same thing.

### Nook swipe zone

Open the [nook lab](#nook-lab) and the [nook touch demo](http://localhost:5173/?c=%2Fnook.md) on the phone, on the page itself and not in an emulator. The lab draws the zone (a dotted ring around the handle), where each press started, what the nook decided (`claim`, `void`, `scroll`, `tap`) and whether the page's scroll was held. Use the lab's **Swipe zone** checkbox and radius slider to compare with the handle-only behaviour.

For each browser, check all of these:

1. **Tap beside the handle.** Tap a control that sits inside the ring but not on the handle (a tab bar button). The control runs; the nook does not open.
2. **Tap the handle.** The visible quarter circle opens the menu. A tap on the ring just outside it does not.
3. **Swipe across from the ring.** Start in the ring but off the handle and swipe sideways toward the middle. The quick items appear under your finger, and letting go on one runs it.
4. **Swipe along the edge, and diagonally.** Up the edge from the ring gives the groups; diagonally toward the middle gives the menu on release.
5. **The page behind does not scroll or bounce** during a claimed swipe (the lab's readout says `page scroll HELD`). Watch for the whole page rubber-banding on iOS and for pull-to-refresh on Android when swiping down from near the top edge.
6. **Scrolling still works.** Start in the ring over the lab's list and swipe outward or the other way: the list scrolls, the nook does nothing (`void`), and the scroll starts without a visible hitch or a skipped first few pixels.
7. **Slow starts.** Begin a swipe very slowly, then speed up in each direction (across, up, down, outward). A swipe the nook does not claim must still scroll.
8. **Edge gestures.** Swipe in from the screen edge at the handle's corner. The system's own back gesture (Android gesture navigation, the iOS left-edge swipe) must still work, and the nook must not fight it.
9. **Landscape.** Rotate, check the ring follows the handle, and that nothing under the ring is blocked on a notched phone.
10. **Hold on the handle.** Hold until the ring fills and let go (options); hold and drag (move the nook). Both are unchanged.
11. **Outside the ring.** Swipes that start farther than the radius do nothing to the nook.
12. **With a dialog open or the nook off,** swipes from the ring scroll the page as usual.

Report what you saw per browser, and anything that felt late or lost.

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

Core, the drivers and leaf controls don't use dodo. A composition that renders a list which changes while someone works in it (the preferences screen, the keymap editor) renders with dodo through `src/internal/dodo.js`: `dodoFor(options.dodo)` gives the app's instance, else one shared instance loaded on first render. Take `dodo` as an install option. Apps built on dodo use these elements and sheets unchanged.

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

## Library strings

Every word the library shows (text, `aria-label`, `title`, placeholders, live-region and status text, reasons) goes through `i18n.for(el, 'x3ui…')` or `i18n.text`/`i18n.cell`, never a bare literal. A reason or label that is built in a DOM-free module carries its message id (see `adaptive-fields/schema.js`) and is translated where it is shown.

- Add each new string to `src/i18n/source.js` in its scope, then run `bun run i18n` to regenerate `template.json`.
- A change that adds or rewords a library string adds it to **every** catalogue in `src/i18n/` in the same change, with each language's plural forms. `node test/node/i18n-check.mjs <tag>` (in `packages/ui`) lists what a catalogue lacks; the node suite fails until every catalogue is complete.
- Each catalogue keeps a glossary at the top: reuse its terms, address form and key names.
- A new language is a catalogue file plus a line in `src/i18n/index.js` (with any region or script aliases); its size entry follows from the index.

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
- The app context flags, key bindings and commands drivers, `ui.layers`, `ui.place`, `ui.motion`, `ui.icons` and the `--x3-*` tokens are stable API. Announce any rename or removal.

## Nook lab

The nook lab is a bench for the nook's fast paths: a phone with one quick item of each shape, every threshold as a knob beside it (each shows its value; they edit `FAST` live), and a trace of what the gesture recogniser decided. The phone is shown whole at a real size (390 by 844 to start); the width presets (320, 390, 430) and **Rotate** change it, and **Open full size** shows it at 1:1 (Escape closes).

It is a maintainer tool, not a deck card: it is a plain page, `deck/dev/nook-lab.html`, which mounts `deck/demos/nook-lab.js` through a small stand-in for the deck-demo driver (`deck/dev/nook-lab.js`). The deck config leaves `dev/**` and the demo out of both the card list and `bun run build`.

```sh
bun run dev            # then open http://localhost:5173/dev/nook-lab.html
bun run dev -- --host  # reachable from a phone on your network: open http://<printed address>/dev/nook-lab.html
```

Knob changes last until you reload; **Reset knobs** restores the defaults.

### The quick items

| Item | Shape | Release on it | Rest, then slide in | Hold Alt + digit |
|---|---|---|---|---|
| Speed | preference, choice, 5 options | options replace the strip | options inward of the finger | options numbered 1–5 |
| Volume | preference, range, 0–100 by 5 | − and + around a slider | value bubble; up is more | value; ← → (Shift ×10), let go of Alt to set |
| Sleep timer | command, three parameters | panel, Run at your thumb | "Let go to choose", then the panel | panel at the nook |
| Chapter | command, one choice parameter, 12 options | the menu asks | "Let go to choose", then the menu | the menu asks |
| Repeat | preference, toggle | flips | flips on release | flips |
| Bookmark with a note | command, one text parameter | the menu asks | "Let go to choose", then the menu | the menu asks |

Phones show four to six quick items by width; on a narrow phone the last ones (Repeat, Bookmark) are in the menu instead.

### The knobs

Each knob is a key of `FAST` from `@3sln/ui/adaptive-fields`, except the swipe cone, which is in `TH` from `@3sln/ui/nook/touch`. The values are read on every gesture, so an app tunes them by setting the object.

| Knob | `FAST` key | Default | What it changes |
|---|---|---|---|
| Rest before slide in | `dwell` | 150 ms | how long the finger rests on a slot before sliding up counts, so sweeping past never opens it |
| Slide in to start | `lift` | 60 px | how far inward of the strip's line the finger goes before the options appear |
| Strip cone | `TH.band` | 30° | how close to horizontal (quick items) or to vertical (groups) a swipe is for that strip; the angles between are the menu. The lab draws the cones from the press as dashed lines |
| Dead zone | `dead` | 14 px | travel from where the options appeared that still picks nothing; letting go there cancels |
| Travel per option | `travel` | 36 px | upward travel from one option to the next |
| Drag off sideways | `off` | 140 px | sideways travel that cancels |
| Options inward of finger | `gap` | 72 px | how far inward of the fingertip the nearest option sits |
| Offset from thumb | `offset` | 56 px | how far to the side, away from the thumb (the nook's side), the options sit |
| Arc layout, Arc radius | `layout`, `radius` | column, 128 px | stack the options in a column, or fan them on an arc |
| Callout inward of finger | `callout` | 76 px | where the magnified option or value sits |
| Range span | `span` | 240 px | travel across the whole range when it has few steps |
| Least px per step | `stepPx` | 5 px | the least travel per step for a range with many steps |
| Acceleration | `accel` | 1.15 | above 1, far travel moves a range faster |
| Tap: most options in the strip | `stripMax` | 5 | more options open the menu instead |
| Drag: most options | `dragMax` | 6 | more options open the menu on release |
| Alt: most options | `hintMax` | 9 | more options open the menu |

`FAST.big` (10) is what Shift multiplies a range step by in the hold-Alt row.

### Reading the trace

With **Gesture trace** on, the lab draws the finger's path in pink and, once options appear, where they appeared (a blue circle the size of the dead zone) and one blue line per option of travel. The readout under the phone prints each step: the phase (`pressed`, `strip`, `menu`), the mode (`drag` once options appear), the slot under the finger (1 is nearest your thumb, as in the nook's own strip), which presentation it expanded to and how the gesture ended (`run`, `open`, `commit`, `cancel`, `menu`); then the measured values against the threshold that decides them: distance moved against the direction-lock distance, the angle from horizontal against the cone, elapsed time against the hold time, the lift above the strip's line against the slide-up distance, and whether the slot has rested long enough to be armed; then the option or value targeted. The trace detail carries the same numbers (`dist`, `angle`, `ms`, `lift`); its `slot` counts from 0.

Any app can watch the same steps: set `frame.trace = true` and listen for `x3ui-nook-trace` on the frame.

## Palette lab

The palette lab compares the default palette with the other accents taken from the 3sln logo. It renders one specimen under each palette (Indigo, the default; Blue; Violet), in light and dark, side by side: primary, secondary and quiet buttons, a focused button and field, a selected row, a switch on and off, a progress bar, a toast of each kind, a field with an error, the nook handle, a select and a link in body text. Under each specimen are its contrast results at both levels and the hue distance from the accent to the nearest status colour. The logo's gradient (`--x3-brand-gradient`) is drawn at the top.

It is a plain page, `deck/dev/palette-lab.html` (`deck/dev/palette-lab.js`); the palettes are in `deck/demos/palettes.js`, which the theme playground's presets also use. Like the nook lab it is left out of the card list and the build.

```sh
bun run dev            # then open http://localhost:5173/dev/palette-lab.html
```

**More contrast** sets `--x3-contrast: 1` on the page. For forced colours, emulate them in the browser's developer tools (Chromium: Rendering, Emulate CSS media feature forced-colors).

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

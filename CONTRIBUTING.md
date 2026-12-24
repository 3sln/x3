# Contributing

The package is the repo root; `deck/` is a private bun workspace beside it.

```
src/core/**             @3sln/x3
src/compositions/<x>/** @3sln/x3/<x>
src/theme/**            @3sln/x3/theme (no DOM)
src/internal/**         not public
deck/                   these cards; demos in deck/demos/
```

Run the docs as the [README](README.md) describes.

## Adding a component

1. **Choose core or composition.** Prefer native HTML and a role class where they suffice. Decide whether it is a core primitive or a composition (`src/compositions/<name>/`, exported as `@3sln/x3/<name>`). Keep core light: core never imports a composition.
2. **Write the element** following [Conventions](deck/conventions.md): an `x3-` name, native light-DOM parts where possible, hosts position and inner parts paint, composed prefixed events, state as custom states, knobs as `--x3-<el>-*`. Extend the window's own `HTMLElement` (`win.HTMLElement`) so it works in iframes. A composition exports `install(ui, options)` returning its driver (`{...api, css, dispose()}`); it defines its elements there, once per window, and its elements find the driver of their own document.
3. **Add its sheet** to the driver's `css`, built in that `ui`'s document and starting with the layer order like core's sheets. Use only semantic tokens. Elements adopt their own sheets into their shadow roots.
4. **Make it accessible**: name, keyboard, focus ring, forced colours, reduced motion, hit targets ([Accessibility and contrast](deck/accessibility.md)). Test it inside a shadow root as well as the document.
5. **Write a card and a demo.** Both are required (see below).
6. **Run the checks** (below).

Core, the drivers and leaf controls don't use dodo. A screen that renders a list which changes while someone works in it (the preferences screen, which core loads lazily, and the keymap editor) renders with dodo through `src/internal/dodo.js`: `dodoFor(options.dodo)` gives the app's instance, else one shared instance loaded on first render. Take `dodo` as an install option (for the preferences screen, `install(document, {dodo})`). Apps built on dodo use these elements and sheets unchanged.

## Card and demo

The card is `deck/<name>.md`. The demo is a module in `deck/demos/`, embedded in the card:

```markdown
<deck-demo id="x3-popover-basic" src="/demos/popover-basic.js"></deck-demo>
```

```js
// deck/demos/popover-basic.js
import {adopt} from './adopt.js';

export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container); // the panel is a shadow root: adopt norm, base and anim into it
    const sub = placement$.subscribe(p => {
      container.innerHTML = `<button class="x3-secondary" popovertarget="p">Open</button><x3-popover id="p" placement="${p}">Hello</x3-popover>`;
    });
    signal.addEventListener('abort', () => { sub.unsubscribe(); container.replaceChildren(); });
  });
};
```

- The `id` is unique across the deck. Close the tag; don't self-close it.
- Expose useful knobs with `driver.property`: placement, presentation, density, seeds.
- Each panel is a shadow root, so adopt the x3 sheets the demo uses with `deck/demos/adopt.js` (a demo helper, not library API). Paint with tokens only, never literal colours.
- A demo is a small app screen, not a test bench: one primary action, quiet chrome, no panels of option toggles, no extra frames. At most one quiet line of instructions (`hint()` from `deck/demos/explain.js`), or none when the UI explains itself; a caption (`narrate()`) only for what the screen cannot show.
- A component that owns the window (like the nook) runs its demo in an iframe, so it doesn't share keys and corners with other demos.
- A demo that shows a phone uses `deck/demos/device.js` (`deviceFrame(container, signal, {title})`), which renders the page in an iframe at a real device size (390 by 844 by default), whole and scaled uniformly to its pane, with width presets, **Rotate** and **Open full size**. Give the card's `<deck-demo>` its height with a style attribute, for example `style="height: min(58rem, 92dvh); max-height: none"`: the demo's default height is capped well below a phone's. Don't size the frame in the demo.
- Add every new demo to the list in `test/dom/shadow-rtl.test.js`, which mounts each demo in an open shadow root and under `dir=rtl`.

## Writing cards

Cards document what a thing is and how to use it.

- Open with one or two plain sentences: what it is, in familiar terms. Then the demo, then the smallest working example, with its imports.
- Then the options people actually set (a short list, not every member), one or two realistic recipes where they help, and gotchas only if they would really surprise a builder.
- Leave out member-by-member API tables, thresholds and timings, internals and mechanics, edge-case narration and anything a builder can find by reading the code.
- Present tense, short sentences, everyday words. Define a term the first time you use it. Prefer a table or example to a paragraph.
- Design guidance cards use "do this / avoid this" with small examples.
- Keep every fact a user needs. Leave out history, decisions, rationale essays, status, budgets, test details, internal implementation and marketing words. That belongs in `DEVLOG.md`.
- State a current limitation once, plainly, as current behaviour.
- Anything undocumented doesn't exist, so cut what helps nobody: no "not included" or "non-goals" lists, no restating the summary or the card's own rules, no generic accessibility or i18n boilerplate (those rules live once in their own cards), no hedges ("note that", "simply", "out of the box").
- No indexes: no card lists, tables of contents or "in this card" lists. Deck has its own listing and search. Link to another card inline where the reader needs it.
- Front matter: `title`, a one-sentence `summary`, one tag and `slug` (the file name). The tags: `guide` (overview, install), `core` and `composition` (by where the code lives), `command-system`, `design`, `theming`, `reference`. `test/node/deck-cards.test.mjs` checks the front matter, every card link and every demo path.
- Link cards as `[text](./?c=%2Fname.md)`. Cards must read well as plain Markdown on GitHub.
- Cards are public documentation: library usage, API reference and UI design principles only. Contributor guides, device-test checklists, labs, experiments and project management go in this file, `AGENTS.md` or `DEVLOG.md`, never in `deck/`.

## Checks and warnings

Argument checks for programming errors (a bad `register`, `bind`, `define`, `type`, `provide` or `ownInput` call) always run and throw a `TypeError`; keep their messages short, since they ship in every build. Warnings about mistakes that break nothing sit behind `ui.dev` (`install(document, {dev: true})`; DOM-free modules take a `dev` option from their caller). There is no build condition and no `#dev` import. Anything an app needs at run time (errors from a failed load, `keys.validate`, the reserved tables the keymap editor loads) must not sit behind `ui.dev`.

## Things a person accepts once

Anything a person must see or accept once (a privacy notice, terms, a first-use explanation) is a one-time acknowledgement through `ui.acknowledge(id, {text, version})`, asked when it first matters (feedback's `notice` asks on the first Send), never a permanent line of UI. A composition that needs one takes the text as an option and passes it through; the decision reaches the app as the `x3-acknowledge` event and `record`. A hint that only points the way is not an acceptance: the nook's first-run hint stays a dismissable hint.

## Library strings

Every word the library shows (text, `aria-label`, `title`, placeholders, live-region and status text, reasons) goes through `i18n.for(el, 'x3…')` or `i18n.text`/`i18n.cell`, never a bare literal. A reason or label that is built in a DOM-free module carries its message id (see `adaptive-fields/schema.js`) and is translated where it is shown.

- Add each new string to `src/i18n/source.js` in its scope, then run `bun run i18n` to regenerate `template.json`.
- A change that adds or rewords a library string adds it to **every** catalogue in `src/i18n/` in the same change, with each language's plural forms. `node test/node/i18n-check.mjs <tag>` lists what a catalogue lacks; the node suite fails until every catalogue is complete.
- Each catalogue keeps a glossary at the top: reuse its terms, address form and key names.
- A new language is a catalogue file plus a line in `src/i18n/index.js` (with any region or script aliases); its size entry follows from the index.

## Checks

| Command | What it does |
|---|---|
| `bun run test` | Node, Bun and DOM tests (web-test-runner, Chromium and Firefox) |
| `bun run lint` | Core does not import a composition; baked tokens and icons are up to date |
| `bun run size` | Every entry stays within its gzipped size budget |
| `bun run bake` | Regenerates baked tokens and icons |

Format with prettier using the repo's `.prettierrc`.

## Releasing

Change `version` in `package.json`, then push to `main`. The **Publish to npm** workflow tests that commit, publishes it, and creates the `v<version>` tag and GitHub release. A version with a suffix (`0.2.0-beta.1`) goes to npm's `next` tag instead of `latest`. If a run fails, run it again: a version npm already has is skipped.

### First publish

npm only lets a package that exists trust a workflow, so the first version is published by hand. From an up-to-date `main`:

```sh
npm login
npm publish --dry-run   # check the file list
npm publish
```

Then, on npmjs.com, open the package's **Settings → Trusted publishing**, choose **GitHub Actions** and enter:

- Organization or user: `3sln`
- Repository: `x3`
- Workflow filename: `publish.yml`
- Environment name: empty
- Allowed actions: tick `npm publish` (it is off by default)

Release a new version through the workflow **within two days**: npm drops a trusted publisher that has not been used by then. When that has worked, set **Settings → Publishing access** to "Require two-factor authentication and disallow tokens".

## Naming and stable API

Prefixes and naming are in [Conventions](deck/conventions.md). Also:

- Icon keys are semantic, never glyph names.
- No product names in shared tokens (`--x3-overlay-inset-bottom`, not a nook token).
- `ui.flags`, `ui.bindings`, `ui.commands`, `ui.prefs`, `ui.acknowledge`, `ui.layers`, `ui.place`, `ui.motion`, `ui.icons` and the `--x3-*` tokens are stable API. Announce any rename or removal.

## Nook lab

The nook lab is a bench for the nook's fast paths: a phone with one quick item of each shape and, inside the swipe zone, a sideways-scrolling row and a `touch-action: pan-y` carousel, every threshold as a knob beside it (each shows its value; they edit `TH` and `FAST` live), and a trace of what the gesture recogniser decided. The phone is shown whole at a real size (390 by 844 to start); the width presets (320, 390, 430) and **Rotate** change it, and **Open full size** shows it at 1:1 (Escape closes).

It is a maintainer tool, not a deck card: it is a plain page, `deck/dev/nook-lab.html`, which mounts `deck/demos/nook-lab.js` through a small stand-in for the deck-demo driver (`deck/dev/nook-lab.js`). The deck config leaves `dev/**` and the demo out of both the card list and `bun run build`.

```sh
bun run dev            # then open http://localhost:5173/dev/nook-lab.html
bun run dev -- --host  # reachable from a phone on your network: open http://<printed address>/dev/nook-lab.html
```

Knob changes last until you reload; **Reset knobs** restores the defaults.

### The quick items

| Item | Shape | Release on it | Up on it | Hold Alt + digit |
|---|---|---|---|---|
| Speed | preference, choice, 5 options | options replace the strip | options inward of the finger | options numbered 1–5 |
| Volume | preference, range, 0–100 by 5 | − and + around a slider | value bubble; up is more | value; ← → (Shift ×10), let go of Alt to set |
| Sleep timer | command, three parameters | the menu asks (a form) | nothing (it has no control) | the menu asks (a form) |
| Chapter | command, one choice parameter, 12 options | the menu asks | nothing (too many options for a control) | the menu asks |
| Repeat | preference, toggle | flips | nothing | flips |
| Bookmark with a note | command, one text parameter | the menu asks | nothing | the menu asks |

The row begins with **Groups**: release opens the menu, up on it the groups. Phones show three to five quick items after it by width; on a narrow phone the last ones (Repeat, Bookmark) are in the menu instead. A group whose items run out of room ends in **More…**.

### The knobs

The gesture's own knobs are keys of `TH` from `@3sln/x3/nook/touch`; the controls' are keys of `FAST` from `@3sln/x3/adaptive-fields`. The values are read on every gesture, so an app tunes them by setting the object.

| Knob | Key | Default | What it changes |
|---|---|---|---|
| Rows, clear of the finger | `TH.clear` | 96 px | from the finger to the middle of a row (a quarter more where the row is below the finger, under the hand) |
| Cone toward the nook | `TH.lo`, `TH.hi` | 20° to 65° | how far from horizontal the first stroke may be; the lab draws it from the press as dashed lines. No knob |
| Up to the next level | `TH.turn` | 40 px | travel across a level, from where the finger came onto the slot, that opens the next level or a control; it must also be more across than along |
| Back out to cancel | `TH.back` | 16 px | travel outward past where the current level began that cancels the whole gesture |
| Slot size | `TH.slotW` | 56 px | one slot along a level; how many fit decides when the last is More… |
| Swipe zone radius | `swipe-zone` | 45% of the short side, at most 200 px | how far from the handle a swipe may start; the checkbox sets `off` |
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

With **Gesture trace** on, the lab draws the finger's path in pink, the cone toward the nook from the press as dashed blue lines, and a green circle where the last level opened (and, once a control opens, a blue circle the size of its dead zone with one blue line per option of travel). The readout under the phone prints each step: the phase (`pressed`, `toward`, `level`, `void` when it is not the nook's, `dead` once moving back cancelled it), the level (`quick`, `groups`, `items`, `control`), the slot under the finger (1 is nearest where the level began) and how the gesture ended (`run`, `open`, `commit`, `cancel`, `menu`); then the measured values against the threshold that decides them: distance moved against the direction-lock distance, the angle against the cone, elapsed time against the hold time, and the travel across the level against the turn distance; then the option or value targeted, and what the zone decided. The trace detail carries the same numbers (`dist`, `angle`, `ms`, `lift`) and `open` when a level opens; its `slot` counts from 0.

Any app can watch the same steps: set `frame.trace = true` and listen for `x3-nook-trace` on the frame.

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

### Nook handle, tap zone, swipe gesture and zone

Open the [nook lab](#nook-lab) and the [nook touch demo](http://localhost:5173/?c=%2Fnook.md) on the phone, on the page itself and not in an emulator. The handle is the small dot at the edge (the default); the large round handle is under **Handle** in the nook options. The lab draws the swipe zone (a dotted ring around the handle), where each press started, what the zone decided (`claim`, `yield` with its reason, `void`, `scroll`, `tap`) and whether the page's scroll was held. Use the lab's **Swipe zone** checkbox and radius slider to compare with the handle-only behaviour, and move the nook (hold, then drag) to try each spot.

For each browser, check all of these:

1. **Tap a control beside the dot.** In the touch demo, tap the last tab (More), which runs under the dot at the bottom right. The tab runs; the nook does not open. Do the same on the seek bar and a book row near the dot at the other spots.
2. **Tap the dot, and near it.** A tap on the dot opens the menu. So does a tap within about a thumb's width of it (the 44 px tap zone) on plain content, and nothing under it reacts. A tap farther away does nothing. Find the dot without looking for it: say whether it is too small to hit, or too easy to hit by accident while using the tab bar. At each corner, check the screen's rounded corner does not cut it (the dot sits where the safe area's edges meet; a cut dot means the browser reports no safe area there).
3. **The first-run banner.** With a fresh app (Reset nook for this app), the banner "This is nook. Tap or swipe in to open." points at the dot. It goes for good after the nook is first opened (a tap, a swipe, the More tab) or after its ✕, and does not cover the tab bar.
4. **Scrolls and drags near the dot.** A scroll or a slow drag that starts in the tap zone scrolls, and never opens the nook; a long press there does nothing.
5. **Large handle.** Switch to the large handle in the nook options: the round button is back, and a tap beside it on plain content no longer opens the nook.
6. **Swipe zone and handle taps (large handle).** Tap a control that sits inside the ring but not on the handle (a tab bar button). The control runs; the nook does not open. The visible quarter circle opens the menu.
7. **Hidden handle.** Choose Hidden in the nook options: nothing shows, a tap where the dot was is the app's, the banner does not show, and a swipe in from that edge still opens the quick items.
8. **Swipe in from the ring.** Start in the ring but off the handle and swipe toward the middle. The quick row fades in at your finger's height, running inward from it; letting go on an item runs it.
9. **Turn, then in again.** Swipe in, then turn up (down at a top spot): the groups column appears where you turned and the row fades. Slide to a group, then inward: its items appear as a row at your finger and the column fades. Letting go runs the item under your finger. On a 320 px wide phone, a long group ends in **More…**, which opens the menu at that group.
10. **A control from an item.** Swipe in to Speed (or a group's choice or range) and turn: its options open at your finger; slide through them and let go to pick.
11. **One way only.** At each level, move back the way you came past where it began: everything fades and nothing runs, even if you slide forward again. Letting go before the first slot runs nothing. The caption always says what letting go does.
12. **The page behind does not scroll or bounce** during a claimed swipe (the readout says `page scroll HELD`). Watch for the whole page rubber-banding on iOS and for pull-to-refresh on Android when swiping down from near the top edge.
13. **Scrolling wins.** Start a swipe in inside the ring over the lab's sideways row: the row scrolls and no nook surface appears (`yield (scroll)`). Over the carousel: nothing of the nook (`yield (touch-action)`). Start over the vertical list and swipe up or down: the list scrolls (`void`), with no visible hitch or skipped first pixels. Pinch-zoom the page and swipe in: the page pans (`yield (zoom)`).
14. **Slow starts.** Begin a swipe very slowly, then speed up in each direction (in, up, down, outward). A swipe the nook does not claim must still scroll.
15. **The handle always works.** Start on the handle itself over the sideways row: the quick row opens. A diagonal swipe from the handle opens the menu on release; from the ring it does nothing.
16. **Edge gestures.** Swipe in from the screen edge at the handle's corner. The system's own back gesture (Android gesture navigation, the iOS left-edge swipe) must still work, and the nook must not fight it.
17. **Landscape and the middles.** Rotate, check the ring follows the handle and nothing under it is blocked on a notched phone. Move the nook to the bottom or top middle: there is no ring, a swipe starts only on the handle, goes in vertically, and turns sideways for the groups.
18. **Hold on the handle.** Hold until the ring fills and let go (options); hold and drag (move the nook). Both are unchanged.
19. **Outside the ring.** Swipes that start farther than the radius do nothing to the nook.
20. **With a dialog open or the nook off,** swipes from the ring scroll the page as usual.
21. **Reduced motion** (system setting): levels switch with no fade.

Record the radius that felt right per phone (the readout prints it) with the report.

Report what you saw per browser, and anything that felt late or lost.

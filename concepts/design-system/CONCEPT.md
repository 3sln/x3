# @3sln/ui — design system concept

> Superseded by the deck cards for decided material; kept for history during the concept phase.

Status: **concept for review, revision 2** (2026-12-01): revised after the independent review in `.claude/coord/review/ds-review.md`; §13 answers it item by item. Nothing here is built for real. Every claim that can be tested in a browser is tested in the prototypes next to this file. Every decision has a number (**D1…**) so critics can attack it by reference. Where a decision could reasonably go the other way, it says what would change my mind.

| File | What it proves |
|---|---|
| `tokens.html` | Living specimen: the derived palette, type, space, radius, elevation, motion and density. It has scheme, density, roundness, motion and *more contrast* toggles, plus a seed picker that re-derives the whole page and a contrast report giving each guarantee's minimum over every surface (the storia publisher case). |
| `install.html` | `install(document) → package`, checked live (26 checks: plus properties at shadow depth, lazy icon shards, and icon sets/chains/pins). Covers @property, layered sheets (every sheet opening with the full layer order, and the order pinned first in `<head>`), idempotence, one instance per window (a second script copy delegates), the icon sprite, a shadow root picking `ui.css.norm/base/anim`, a second document (iframe), a native `<form method=dialog>` with `ui.layers`, and an SSR-only page with JS disabled. Also has the icon gallery, multi-colour icons and inline alignment. |
| `screens.html` | Four screens (player, study card, editor toolbar, library rows). Each is **one markup rendered twice**, in a 370px touch phone and a 1180px desktop window, each with its own `install()`. Menus, sheets, context menus, tooltips, keys, the toolbar overflow and confirm → toast all work. |
| `x3ui.proto.js` | The runtime prototype (`@3sln/ui`): one classic script, opens from `file://`. It has **no colour solver**: the default tokens are baked in at build time. The icon data is Lucide (ISC). |
| `x3ui-theme.proto.js` / `.mjs` | The theme generator (`@3sln/ui/theme`, §4.6): a pure, DOM-free module, as a classic script for pages and ESM for Node/Bun. Proven under both (`scratch/ds/gen-theme.mjs` writes theme CSS files + a contrast report). |

Contents: 1 Decisions at a glance · 2 Principles · 3 Mobile vs desktop · 4 Tokens · 5 Install factory · 6 Icons · 7 Components · 8 Nook seams · 9 Migration · 10 Docs · 11 Open questions · 12 Known gaps · 13 Review response

---

## 1. Decisions at a glance

| # | Decision | Would change my mind |
|---|---|---|
| D1 | **Prefixes.** Elements and events use `x3ui-` (package-owned). Design tokens use `--x3-` (family-owned: apps, nook and storia-player read them too). Component knobs use `--x3ui-<element>-*`. | Evidence that two prefixes confuse more than the longer `--x3ui-` token prefix costs over ~1000 uses per app. |
| D2 | **Colour is derived, not authored.** Two seeds (ground + accent) produce every semantic colour in OKLCH. Every text, line, graphic and focus token is *solved for a contrast floor against every surface it is used on* (bg, surface-1…3, surface-float), measured on the emitted, rounded string. One pure function runs in the browser, the Worker and tests. | A brand needing hand-tuned values that the solver can't approach. The escape hatch is still there: override any token. |
| D3 | **Light/dark live in one block via `light-dark()`**, never a duplicated dark block. `color-scheme` on any subtree flips it (verified). JS consumers (canvas meters, waveforms) read a resolved colour with `ui.color(name, el)`. The package's `theme` event fires on system scheme/contrast changes and `<html>` inline-style changes (`color-scheme`, `--x3-contrast`); an app that swaps its own theme sheet knows when it did. | Needing to support Safari < 17.5 for app UI. |
| D4 | **Primitive colour ramps are generated and inspectable but not emitted as CSS** by default. Apps get semantic tokens only. | Data-viz-heavy screens needing >6 hues routinely. |
| D5 | **Every x3 sheet lives in a cascade layer** (`@layer x3.norm, x3.tokens, x3.base`), **every sheet opens with that full order statement** (so any subset a shadow root picks orders correctly: layer order is per tree scope), **and the order statement is pinned as the first `<style>` in `<head>`** (`<style data-x3ui-order>`, written by `install()` and `ssr.head()`, never removed). So unlayered *and* layered app CSS (Tailwind v4, `@layer app`) always ranks above x3, under SSR and after hydration alike. | None. This is a correctness fix (two of them: adopted sheets sort after `<style>`, and layer order is fixed by first declaration). |
| D6 | **Native first.** `<button>`, `<a>`, `<input>`, `<select>`, `<dialog>` and `[popover]` are styled or used directly. Custom elements exist only where HTML lacks *behaviour* (anchoring, menus, overflow, icons). There is no `x3ui-button`, and `x3ui-dialog` only *enhances* a light-DOM `<dialog>`, so `form method=dialog`, `autofocus` and `returnValue` stay native. | A11y or form-association gaps that only a wrapper can fix. |
| D7 | **Styling hooks are classes** (one `x3-` class per role): buttons opt in with `.x3-primary` / `.x3-secondary` / `.x3-quiet` / `.x3-danger` (+ `.x3-round`) on `<button>` *or* `<a>`; standalone text links use `.x3-link`; prose (`.x3-prose`) styles its own links. A plain `<button>`/`<a>` stays reset. Attributes are kept only where they carry behaviour, data or state (audit in §7.7). Text fields are styled by default at their intrinsic width. | Needing variants that combine in ways one-class-per-role can't express. |
| D8 | **The top layer for all overlays** (popover API + `<dialog>`). A z-index scale is kept only for in-flow stacking (sticky, chrome). Nook moves to the top layer too. Caveat that shapes the design: a modal `<dialog>` makes every other top-layer element *inert*, so toasts mount inside the topmost modal, and nook suspends under an app modal (§8). | A required overlay that can't live in the top layer. |
| D9 | **JS placement engine** for x3 popovers and point anchors (flip, shift, CSS-respecting max-size, close when the anchor leaves its scroll clip, ResizeObserver, RTL, visualViewport). **CSS anchor positioning as progressive enhancement** for native `popovertarget` popovers (`.x3-anchored`), which gives storia anchored menus with no JS where supported. | Anchor positioning reaching Baseline *and* gaining visualViewport (keyboard) awareness: then the JS engine shrinks to point anchors. |
| D10 | **Presentation follows width, not device.** Menus and dialogs become bottom sheets below 40rem (`presentation="auto"`). Tooltips follow the *event* (`pointerType` mouse/pen, or keyboard focus), so an iPad with a trackpad gets them; kbd hints follow `any-pointer: fine`. Density follows the primary input. Hit targets follow input and never density. | Field data showing iPad users want sheets. |
| D11 | **Icons are Lucide** (ISC; *open taste call, Q1*), renamed to semantic keys, stroke-based. Strokes are non-scaling, so 16px and 24px icons share one line weight. Multi-colour and "solid" states come from custom properties. Each `<x3ui-icon>` clones paths into its own shadow root (no cross-root `<use>`). Apps and nook add glyphs with `defineIcon()`. | The maintainer preferring Material Symbols Rounded (3 of 4 apps use Material today). See Q1. |
| D12 | **The disclosure ladder L0–L5** is the rule for what earns a place on a canvas (§2). Every hidden action has at least two doors: a visible one, and the palette or keyboard. | — |
| D13 | **Labels are the single source of truth for tooltips.** `aria-label` + `aria-keyshortcuts` render the tooltip (`popover="hint"` where supported, hoverable per WCAG 1.4.13). No authored tooltip markup, and no tooltips from touch input. | Needing rich tooltips. Those are popovers, not tooltips. |
| D14 | **Hit target ≠ visual size.** `--x3-hit` (24px fine / 44px coarse) is enforced with a pseudo-element, so a compact 32px toolbar on a tablet stays thumb-safe. | — |
| D15 | **No web font by default.** Tailwind's system stacks are used. `install({fonts})` can add one via the `FontFace` API. | A brand decision for Inter or similar. See Q5. |
| D16 | **One instance per window.** The library registers on `window[Symbol.for('@3sln/ui')]`; a second copy (bundler duplicate, nook's local dep) delegates to the first (warning on a minor/major mismatch). Packages are keyed per `Document` in that registry, so the app and nook share one package, one sprite, one sheet set and one key registry. | — |
| D18 | **No theming SDK. A theme is a stylesheet** setting `--x3-*` on `:root` or any scope. The runtime ships the defaults (precomputed) in the `x3.tokens` layer, so any app sheet wins. Scheme, density and contrast are plain **CSS properties** (D21). There is no `setTheme`. | — |
| D19 | **The theme generator is its own module, `@3sln/ui/theme`**: pure functions (`deriveTheme`, `themeCss`, `ramp`, `schemesFor`) with zero DOM, for pages, Workers, Node/Bun build scripts and tests. The runtime never imports it. Overrides are re-validated by the same contrast checks and flagged, never trusted. | A need to theme at runtime from user input in a page that can't afford ~19KB (it's lazy-loadable anyway). |
| D20 | **Motion has one source and two outputs.** `ui.motion` holds named keyframe objects for the Web Animations API (`el.animate(ui.motion.enter, ui.motion.timing('enter'))`, `ui.motion.spec()` for dodo `withPresence`), and the same definitions compile into `@keyframes x3-<name>` in `ui.css.anim` for CSS. `defineMotion()` updates both live. Overlay open/close are CSS transitions with `@starting-style`. | — |
| D21 | **Scheme, density and contrast are CSS properties, not attributes.** Scheme is the native `color-scheme` (the tokens sheet sets `:root{color-scheme: light dark}`; `light-dark()` follows it at any depth). Density is a registered number `--x3-density` (−1 compact, 0 comfortable, 1 touch) that sizes are `calc()`'d from. Contrast is a registered number `--x3-contrast` (0 normal, 1 more) that mixes the two solved token sets. All of them inherit through shadow roots, so there are no duplicated scope rules. | Needing layout (not just sizes) to change with density: that needs container style queries. |
| D22 | **Icons load in group shards.** A small core ships with the runtime, plus a name→shard manifest, so "pending" vs "unknown" is decidable synchronously. Other groups arrive via static `import()` per shard, one fetch per window. `:state(pending)` and `:state(error)` are exposed, with no layout shift. | — |
| D23 | **Themable icon sets.** Keys are semantic. Sets register lazily in JS (`ui.icons.registerSet(name, manifest)`: semantic shards, a per-icon vendor catalogue, metrics). An inherited `--x3-icons` chain selects them per scope. Each key resolves override → chain → Lucide (default, always last) → error glyph. Vendor glyphs are reachable only as pins (`material:notifications`), which ignore theming. | A product wanting one global set with no per-scope theming: then the chain is just one name. |
| D17 | **`ui.layers` is computed, not tracked.** It is x3's own stack (with `modal` / `passive` flags) *plus* native overlays it didn't open (`dialog[open]`, `:popover-open`), read on demand so it can't go stale. App keys pause while any *blocking* layer is open (modal, or a non-passive popover/menu). | — |

---

## 2. Principles

### 2.1 Five principles

1. **Content is the interface.** The book cover, the card and the manuscript take the canvas. Chrome is quiet: low-contrast icons, no borders where spacing will do, one accent per screen.
2. **One primary action per view.** It gets the solid accent and, on phones, the thumb zone. Everything else is secondary (tinted), quiet (text-only) or hidden. Colour follows hierarchy, not semantics. "Delete" is red only inside its own confirmation.
3. **Progressive disclosure, by a ladder (below), not by taste.**
4. **The system decides, the app declares.** Apps say *what* (priority, label, shortcut, presentation intent). The system decides *how*: popover or sheet, tooltip or none, how many toolbar items fit. Responsive behaviour is designed once, not per app.
5. **Calm by default, dense on purpose.** Generous spacing (Refactoring UI: start with too much). Density is an explicit, scoped choice (`.workbench{--x3-density:-1}` for plume), never the accidental result of cramming.

### 2.2 The disclosure ladder

| Level | What lives here | Phone | Desktop |
|---|---|---|---|
| **L0 Canvas** | The content, plus the single primary action | Primary action full-width in the thumb zone | Primary action near the content, with its key hint |
| **L1 Chrome** | Actions used in *most sessions of this view* that act on the whole view | **≤ 3** icon buttons in the top bar (one is ⋯), plus ≤ 2 contextual controls near the content | **≤ 7** visible toolbar actions. Prioritised overflow (`x3ui-toolbar`) beyond that |
| **L2 Overflow ⋯** | View-level actions used occasionally | Bottom sheet, 48px rows, labelled | Popover menu with icons, kbd hints and typeahead |
| **L3 Context** | Actions on *one object* (row, card, paragraph) | Visible muted ⋯ on the row, plus long-press as an accelerator | Hover/focus-revealed ⋯, plus right-click and Shift+F10 |
| **L4 Detail zoom** | An object's full properties and settings | Sheet (or pushed view) | Inspector panel or popover |
| **L5 Everything** | Every command, searchable, with its shortcut | Nook full menu | Nook command palette |

**Earning a place (the test).** An action goes up one level only if it is used in most sessions of the view (frequency), *and* hiding it would break a flow while looking at the content (context). Consequence never promotes an action: destructive actions go *down*, behind a confirmation or into L3. Where L1 has a budget (3 on phones, 7 on desktop), declare `data-priority` and let width decide. Never hand-write a breakpoint per button.

**Two doors.** Anything below L1 must be reachable from a visible door (⋯, a row's ⋯, a tab) *and*, on desktop, from the keyboard or palette. Long-press and right-click are never the only door.

### 2.3 Do / don't, from the real apps

| Don't (observed) | Do (prototype) |
|---|---|
| Plume Produce: 45 visible buttons on a seeded desktop, 36 in Story (`UI-DESIGN.md` audit). | `x3ui-toolbar` with priorities: the phone keeps 6, the desktop all 10, and the order of loss is designed once (`screens.html` → Editor). |
| Plume: unicode glyphs as icons (`'☰'`, `'⋯'`, app.js:3963, 5200). | Every icon is `<x3ui-icon key>` from one set with one stroke weight. |
| Plume/storia: icon-only buttons with only a native `title`, so there is no tooltip on keyboard focus or touch, and it appears after ~1s. | `aria-label` (+ `aria-keyshortcuts`) drives the tooltip: on hover after 550ms, on focus-visible after 250ms, never on touch. |
| Storia `.np-nav` z60 painted over the centred sheet → padding hack (player.css:173). Five different z-index ladders. | The top layer for overlays, so the stacking order is the open order. No ladder to collide. |
| Storia `.modal` without focus trap or `aria-modal`; donki deckView re-implements a dialog by hand. | One `x3ui-dialog` on native `<dialog>.showModal()`: inert background, Escape, focus restore, sheet presentation on phones. |
| Tomo `<details class="menu">` with no viewport awareness: it opens off-screen near the bottom edge. | `x3ui-menu` flips, shifts and caps its height inside the *visual* viewport. |
| Donki study screen: good. Ratings appear only after reveal. | Kept, and generalised: actions that can't be taken yet don't exist yet (Refactoring UI: "be a pessimist"). |
| Tomo hides shelf arrows on mobile, and hides table columns by `nth-child`. | Same idea, declared: `.col-extra` hides below 64rem, and row ⋯ is hover-revealed only where hover exists. |
| Storia console genre popover: hand-rolled outside-click, Escape and arrow keys (consoleApp.js:374–510). | `popover="auto"` gives light dismiss and Escape. `x3ui-menu` adds roving focus and typeahead. |
| Every app has its own keydown switch (Space/k, j/l copied storia → tomo). | `ui.keys.bind({id, keys, label, target, run})`, with guards (editable, IME, repeat, layers) built in. The registry feeds tooltips, aria and nook. |

---

## 3. Mobile vs desktop

### 3.1 What decides "mobile"

There are three independent signals, and none of them is the user agent:

- **Width** (`compact < 40rem ≤ medium < 64rem ≤ expanded`) decides *layout and presentation*: rail vs tab bar, side panel vs sheet, menu popover vs sheet. Container queries are preferred inside components, and the same three tiers apply. (Custom properties can't be used in media queries, so the tiers are JS constants plus documented literals.)
- **Input** decides *affordances*. The primary pointer (`pointer: coarse`) sets hit size and default density; `any-pointer: fine` keeps kbd hints (iPad + keyboard); each pointer *event's* `pointerType` decides tooltips and long-press. There is no forcing attribute (`data-x3-input` was removed): tests emulate pointers and media with Playwright, and the prototype's phone mock sets the touch sizing as properties.
- **Viewport reality** (`visualViewport`, safe areas) decides *insets*. `install()` keeps `--x3-keyboard-inset` and `--x3-vv-height` live. The safe-area tokens `--x3-inset-*` wrap `env()`. Bottom chrome is reserved through two writers that never clobber each other: `--x3-app-inset-bottom` (the app's own dock, e.g. tomo's mini-player) and `--x3-overlay-inset-bottom` (floating chrome such as nook's strip). `--x3-reserve-bottom` is their sum plus the safe area; toasts and sheets use it. `--x3-keyboard-inset` ignores pinch zoom (it only updates when `visualViewport.scale ≈ 1`).

### 3.2 Decision table

| Concern | Phone (compact, coarse) | Desktop (expanded, fine) | Mechanism |
|---|---|---|---|
| Primary navigation | Bottom tab bar, ≤ 5 destinations, current one *filled* | Left rail 14rem (fixed width, not %), current one tinted | Same `<nav>`, media/container query |
| Top bar | ≤ 3 icon buttons: back/close, title, ⋯ | Title + toolbar (≤ 7) + ⋯ | `x3ui-toolbar` priorities |
| Primary action | Thumb zone, full width, ≥ 48px | Near content, with a kbd hint | — |
| View overflow (L2) | Bottom sheet, label header, 48px rows, drag-to-dismiss | Popover menu, kbd hints, typeahead | `x3ui-menu presentation="auto"` |
| Object actions (L3) | Visible muted ⋯ + long-press (480ms, cancels on 8px of movement) | Hover/focus ⋯ + right-click + Shift+F10/ContextMenu key | `ui.contextMenu(target, menu)` |
| Text surfaces | Native long-press = selection. Never hijacked | Right-click paragraph menu allowed | Don't call `contextMenu` on prose under touch |
| Details (L4) | Sheet (≤ 85dvh), then a pushed view if it needs a form | Inspector panel / popover | Move the content node, never duplicate it |
| Dialogs | Bottom sheet, buttons stacked or right-aligned, Cancel first | Centred, max 32rem | `x3ui-dialog presentation="auto"` |
| Tooltips | None from touch input. Labels must be visible or self-evident | Hover 550ms (warm 0ms for 400ms after), focus-visible 250ms, shows the shortcut; hoverable | Derived from `aria-label` / `aria-keyshortcuts`; gated per event `pointerType` |
| Hit targets | ≥ 44px (`--x3-hit`) | ≥ 24px (WCAG 2.5.8 AA); visual 32–40px | Pseudo-element hit area sized `max(control, --x3-hit)`; `--x3-hit` comes from `pointer:` media only, never density |
| Density | Touch (48px controls) | Comfortable (40px) or compact (32px, opt-in) | `--x3-density` (1 / 0 / −1) on any element; default 1 under `pointer: coarse` |
| Text size | Body and inputs ≥ 16px (iOS zooms into smaller fields) | 14px allowed in compact | `--x3-field-min-text` under coarse pointers |
| Hover | Never required for anything | A bonus: reveals L3 ⋯, state layers | `@media (hover:hover)` gates every hover style |
| Keyboard | On-screen keyboard: keep the focused field *and* its action visible. Toolbars dock to `--x3-keyboard-inset` | Keyboard-first: every action has a default shortcut in `ui.keys`. Esc closes the top layer | `visualViewport` → tokens; key registry |
| Safe areas | Bars and sheets pad with `--x3-inset-*` | n/a | `viewport-fit=cover` required |
| Gestures | Sheets: drag the grip down (30% or 0.6px/ms). System edge-back is never overridden | None required | Grip handler in `x3ui-popover` |
| Scrolling | Whole-page scroll, sticky bars, `overscroll-behavior: contain` in sheets | Pane scroll in multi-pane layouts | — |

---

## 4. Tokens

### 4.1 Architecture: three tiers, one emitted

```
seeds (2 colours)  ─derive→  primitives (ramps; JS only)  ─map→  semantic tokens (CSS, --x3-*)  ─knob→  component tokens (--x3ui-<el>-*, few)
static scales (type, space, radius, motion …) are emitted directly as primitives + semantic aliases
```

- **Colour primitives** are 11-step OKLCH ramps per hue (neutral, accent, 4 status), generated by `ramp()`. You can see them in `tokens.html`, they are available to charts, and they are **not emitted as CSS** (D4). Everything emitted is something apps will reach for. A publisher theme must only be right for the ~35 semantic colours, not 66 ramp steps.
- **Semantic tokens** are the contract. Components and apps use only these.
- **Component tokens** are rare, named knobs on an element (e.g. `--x3ui-popover-max-inline-size`). Prefer `::part()` and semantic tokens.

### 4.2 Naming (D1)

`--x3-{category}-{role}[-{variant}]`, e.g. `--x3-surface-float`, `--x3-fg-muted`, `--x3-accent-soft-ink`, `--x3-radius-control`, `--x3-duration-3`.

- `x3` is short for 3sln (identifiers can't start with a digit). It is 3 characters, collision-free in practice, and greppable.
- **Why not `--ui-*`** (the survey's suggestion): too generic. It collides with anything (including app code already named "ui"), and nook is a separate package that must read these tokens.
- **Why not `--x3ui-*` for tokens**: tokens are the *family's* language, used by nook, `<storia-player>` and plain CSS in apps that never import an element. Elements are the *package's*. Two prefixes encode that ownership boundary.
- Scales use index names where the scale is ordinal (`space-1…10`, `radius-1…5`, `duration-1…5`, `shadow-1…4`, as in Open Props) and t-shirt names where people think in sizes (`text-xs…5xl`, as in Tailwind). Semantic aliases sit on top (`radius-control`, `elevation-float`).

### 4.3 Colour derivation (D2)

Inputs: `{bg, accent}` (hex or `oklch()`). An app normally gives one accent. Both schemes are then made from the default grounds (`schemesFor(accent)`, with the dark accent lifted to L ≥ 0.72). A publisher gives both seeds and gets a single fixed scheme (storia: *"repainting a cover's backdrop white because a reader's laptop is in light mode would be overriding the design"*, `pages.js`).

The algorithm (`deriveTheme({seeds, overrides, contrast})` in the theme module, §4.6; ~150 lines, pure):

1. **Ground guard** (Q4, default *snap*). If no colour can reach 9:1 on the ground (a mid-tone), snap the ground to the nearer clean tone (L ≥ .90 or ≤ .25), keep its hue, and report both alternatives (`report.groundAlternatives`). Storia's console shows the publisher a before/after and offers the other direction. A minimal nudge would leave exactly the muddy grey Refactoring UI warns about.
2. **Direction.** The scheme is dark if white text beats black text on the ground. `dir` = toward the foreground.
3. **Neutral hue.** Greys lean to the ground's hue, or to the accent's if the ground is achromatic, at chroma 0.006–0.022.
4. **Surfaces** are tonal steps toward the fg (Δ L 0.028 / 0.058 / 0.095). **Floating surfaces are lighter in both schemes** (closer to the light source).
5. **Text, lines, graphics and focus are solved against every surface they sit on.** `solve(grounds, hue, target, dir)` binary-searches the lightness closest to the grounds that meets the floor against *all* of bg, surface-1…3 and surface-float. The check runs on the colour **as re-parsed from its emitted string** (L to 0.1%, C to 0.001), with a 0.03 margin, so rounding can never drop a shipped value below its floor. In practice surface-3 (selected rows) is the binding surface.
6. **Accent** has four jobs and four tokens:
   - `--x3-accent`: the fill. The seed is kept if its ink (near-white or near-black, whichever is higher) reaches 4.5:1; otherwise it is nudged the minimum distance.
   - `--x3-accent-text`: links and accent text, ≥ 4.5 on every surface.
   - `--x3-accent-graphic` (**new**): scrubbers, progress, rings, toggles and `accent-color`, ≥ 3:1 on every surface (WCAG 1.4.11). It fixes the case where a yellow accent on white made the scrubber vanish while the report said ✓.
   - `--x3-focus`: the focus ring, ≥ 3:1 on every surface.
   The accent *fill* vs the ground is reported (`report.fillVsGround`) with a plain-language warning below 1.4:1. A primary button is still identified by its label, so this is informational, not a failure.
7. **Status** colours use fixed hues (danger 27, warning 70, success 152, info 245), solved against every surface *and* their own soft tint.
8. **Shadows and scrims** carry the neutral hue. Shadow alpha is the strength knob (×1.8 on dark grounds). Dark-mode elevation also comes from lightness plus a 1px `--x3-edge-light` inner top edge.
9. **`prefers-contrast: more`** is a second derivation with higher floors (Material 3's contrast levels, at zero design cost because everything is solved anyway). It isn't a second block: each colour token is `color-mix(in oklch, <normal>, <more> calc(var(--x3-contrast) * 100%))`, and `@media (prefers-contrast: more)` sets the registered number `--x3-contrast: 1`. That makes it cheap (the baked defaults shrank from 5.7KB to 5.0KB) and forceable with one property (`:root{--x3-contrast:1}`; toggle in `tokens.html`). 0 and 1 are the exact solves; values in between interpolate without guarantees. **Scope:** `var()` in a custom property resolves where it is declared, so `--x3-contrast` takes effect per *theme scope* (`:root`, or any element that declares tokens via `themeCss`), not on arbitrary subtrees. It is a user preference, so document-wide is the point.

**The report is honest about extreme seeds.** `report.pairs` lists every guarantee as `{name, token, min, floor, on, pass, use}`, where `min` is the minimum over all its surfaces and `on` names the worst one. `report.warnings` says in words what the seeds made impossible: a snapped ground, an accent fill indistinguishable from the ground, or a floor that couldn't be met. The reviewer's property test (400 random seed pairs, emitted strings) and a 2000-pair worst-case search both find **zero floor violations**.

**Contrast floors** (WCAG 2.x; `normal` / `more`):

| Token | Floor normal / more | On | Use |
|---|---|---|---|
| `fg` | target 13, **floor 7** / 12 | every surface | body text |
| `fg-muted` | **4.5** / 7 | every surface | secondary text, meta, times, captions: **all real text is ≥ 4.5** |
| `fg-subtle` | **3** (≈3.6–3.7 on the ground) / 4.5 | every surface | **tertiary text** that is redundant or ordinal: counts, times, numbering, dividers, placeholders. Not for instructions, errors, links or values (§4.3.1) |
| `line-strong` | 3 / 4.5 | every surface | field boundaries (1.4.11) |
| `line` | 1.3 / 1.6 | bg | decorative separators only |
| `accent-ink` | 4.5 / 7 | `accent` | primary button label |
| `accent-text` | 4.5 / 7 | every surface | links, accent text |
| `accent-graphic` | 3 / 4.5 | every surface | bars, rings, toggles, `accent-color` |
| `focus` | 3 / 4.5 | every surface | focus ring |
| `accent-soft-ink` | 4.5 / 7 | `accent-soft` | selected chips and rows |
| `{status}-text` | 4.5 / 7 | every surface + its soft | errors, warnings, success, info |
| `fg-inverse` | 7 (target 12) / 12 | `surface-inverse` | tooltips, toasts |

**Light/dark (D3).** The default theme is emitted once as `--x3-bg: light-dark(L, D)` etc. on `:root`, with `color-scheme: light dark`. `color-scheme: light|dark` on *any* element (plain CSS, no attribute) flips everything below it, because `light-dark()` resolves at the use site against that element's used colour scheme. This is verified in Chromium and Firefox two shadow roots deep: a `color-scheme: dark` host containing a nested `color-scheme: light` element. Consequence: **colour tokens must not be registered with `@property`**, or they would resolve at `:root`. That is also why `getComputedStyle(el).getPropertyValue('--x3-fg')` returns the raw `light-dark(…)` text: canvas code uses `ui.color('--x3-fg', el)`, which resolves through a probe's computed `color`, and re-reads on the `theme` event.

**Scoped themes.** A per-card theme is the same `themeCss()` output with a card selector: `themeCss(seeds, '[data-publisher="midnight-press"]')`, scoped `more`-contrast variant included. The card sets `background:var(--x3-bg);color:var(--x3-fg)` in its own CSS. Storia's Discover shelf is one `<style>` with a rule per publisher (live in `tokens.html`).

**Why tokens stay CSS values, not a JS store** (the maintainer asked). `light-dark()`, media queries (`prefers-contrast`, `pointer`, `prefers-reduced-motion`), subtree scoping (`color-scheme`, `--x3-density`, per-card publisher themes) and storia's SSR (HTML strings, no JS) all work only because the tokens are plain custom properties resolved by the cascade. A JS store would re-implement the cascade and lose SSR. `CSS.registerProperty` is still used where typing earns its keep: animatable or computed lengths and numbers (`--x3-motion-scale`, `--x3-roundness`, `--x3-icon-stroke`, `--x3-hit`, `--x3-keyboard-inset`, `--x3-progress`). Theme colours can't be registered anyway: a registered `initialValue` must be computationally independent (no `var()`, no `light-dark()`), and registering would also freeze the scheme at `:root`.

**Named presets** (reader sepia and night, plume's warm paper) are just seed pairs, so they get the same guarantees.

### 4.3.1 Does a lower-contrast text tier earn its place? (evaluation)

The maintainer's position: no WCAG floor for its own sake; if lower-contrast text makes sense somewhere, people with good eyes shouldn't get a poorer experience.

**What the apps actually do.** All four apps independently grew a *third* text tier, measured against their own grounds:

| App | Token | Ratio | Used for |
|---|---|---|---|
| tomo | `--muted #8a8075` on `#f6f2ec` | **3.47:1** | field help, page subtitles, the back link, the offline pill, the search-field icon |
| donki | `--color-text-muted #64748b` on `#0f172a` | **3.75:1** | choice hints, placeholders, struck-through and URL text in markdown |
| plume | `--text-subtle` (`--st-muted-light`) | ~3.5:1 | scene numbers, breadcrumb dividers, placeholders |
| storia | `--dim` (fg at 52%) | ~3.6:1 | placeholders |

**Verdict: it earns its place, for a narrower job than the apps gave it.** Refactoring UI's hierarchy uses three text colours (dark, grey, light grey) and de-emphasises by colour rather than size or weight. Where the tertiary item is *redundant or ordinal* (chapter numbers, durations next to titles, progress %, "Saved", breadcrumb parents, list counts, placeholders), dropping it one step lets the primary column read as the list. The A/B below is the same frame with the tier on and off:

| With tertiary tier (3:1 floor) | Without (everything secondary at 4.5) |
|---|---|
| ![](eval/tertiary-with-player.png) | ![](eval/tertiary-without-player.png) |
| ![](eval/tertiary-with-library.png) | ![](eval/tertiary-without-library.png) |

The effect is modest but real: titles separate from their meta, and the eye stops reading every number. Some of the apps' uses were *arbitrary* and stay at secondary (4.5): tomo's field help and back link (instructions and navigation), and donki's choice hints (instructions).

**The number.** The floor is **3:1 against every surface**, which lands at ≈3.6–3.7:1 on the ground (defaults: 3.04 on surface-3, worst case). That is where the apps converged (3.47–3.75). It is also the WCAG threshold for large text and UI graphics, so it is legible for normal vision at 12–14px meta sizes, and it stays a clear step below secondary (4.5) so the hierarchy is visible. Lower than 3 starts reading as disabled. It is **raised automatically** under `prefers-contrast: more` (to 4.5) and by `--x3-contrast`, which interpolates the solved sets.

**Rules for use**: redundant or ordinal information only; never instructions, errors, links, input values or anything that must be read to act; ≥ 12px. The main and secondary tiers keep their solver floors (fg ≥ 7, muted ≥ 4.5).

### 4.4 Colour tokens: default values

Light ground `oklch(98.6% .004 75)`, accent `oklch(57% .15 42)` (terracotta, which tomo `#c8581f` and plume `#a34a37` already converged on). Dark ground `oklch(18.5% .006 75)`, accent `oklch(72% .13 48)`. Values are generated by `deriveTheme` (OKLCH L% C H). Revision 2 made fg and muted darker in light mode (they are now solved against surface-3, not just bg). It also made the light `accent-text` darker than the seed (#a73e04 vs #bd5223), because the seed is only 4.0:1 on surface-3.

| Token | Light | | Dark | |
|---|---|---|---|---|
| `--x3-bg` | 98.6% .004 75 | #fcfaf7 | 18.5% .006 75 | #141210 |
| `--x3-surface-1` | 95.8% .004 75 | #f3f1ee | 21.3% .006 75 | #1b1916 |
| `--x3-surface-2` | 92.8% .004 75 | #e9e7e4 | 24.3% .006 75 | #22201d |
| `--x3-surface-3` | 89.1% .004 75 | #dddbd8 | 28.0% .006 75 | #2b2826 |
| `--x3-surface-float` | 100% 0 | #ffffff | 25.0% .006 75 | #23211e |
| `--x3-surface-inverse` | 25.0% .006 75 | #23211e | 93.0% .006 75 | #eae7e3 |
| `--x3-fg` | 20.2% .008 75 | #191613 | 96.1% .008 75 | #f5f1ec |
| `--x3-fg-muted` | 48.9% .006 75 | #62605c | 65.2% .006 75 | #928f8c |
| `--x3-fg-subtle` (tertiary) | 58.4% .006 75 | #7e7b78 | 55.2% .006 75 | #74726e |
| `--x3-fg-inverse` / `-inverse-muted` | 90.4% / 67.9% | #e2dfdb / #9a9794 | 27.6% / 47.1% | #2a2725 / #5d5b57 |
| `--x3-line` | 89.8% .006 75 | #e0ddd9 | 28.6% .006 75 | #2c2a27 |
| `--x3-line-strong` | 58.4% .006 75 | #7e7b78 | 55.2% .006 75 | #74726e |
| `--x3-state-hover` / `-press` | fg @ 5.5% / 10% | | fg @ 8% / 14% | |
| `--x3-accent` | 57.0% .150 42 | #bd5223 | 72.0% .130 48 | #e68a58 |
| `--x3-accent-hover` | 52.5% .150 42 | #ae4410 | 76.5% .130 48 | #f59866 |
| `--x3-accent-ink` | 99.5% .003 42 | #fffdfc | 20.0% .020 48 | #1e130e |
| `--x3-accent-text` | 50.4% .150 42 | #a73e04 | 72.0% .130 48 | #e68a58 |
| `--x3-accent-graphic` / `--x3-focus` | 57.0% .150 42 | #bd5223 | 72.0% .130 48 | #e68a58 |
| `--x3-accent-soft` | 92.6% .040 42 | #ffdfd2 | 27.5% .059 48 | #3e1d0b |
| `--x3-accent-soft-ink` | 50.4% .150 42 | #a73e04 | 72.0% .130 48 | #e68a58 |
| `--x3-danger-text` / `-soft` | #b72725 / #ffe2de | | #f06056 / #3a1b18 | |
| `--x3-warning-text` / `-soft` | #875500 / #fde6cc | | #c88000 / #32210d | |
| `--x3-success-text` / `-soft` | #006f36 / #d8f2dd | | #38a25f / #162b1c | |
| `--x3-info-text` / `-soft` | #0064a0 / #d8edff | | #3e96d8 / #162736 | |
| `--x3-danger` / `-ink` | #cc3430 / #fffdfc | | same | |
| `--x3-shadow-color` | 18% .009 75 / .55 | | 18% .009 75 / 1 | |
| `--x3-scrim` | 12% .006 75 / .36 | | 12% .006 75 / .62 | |
| `--x3-edge-light` | white / .6 | | white / .07 | |

Minimums achieved by these defaults (light / dark, worst surface is surface-3 throughout): fg 13.0 / 13.0, muted 4.54 / 4.55, accent-text 4.55 / 5.64, accent-graphic 3.43 / 5.64, status texts ≥ 4.53.

### 4.5 Static tokens

**Type.** Fonts are Tailwind's stacks verbatim:

```
--x3-font-sans:  ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"
--x3-font-serif: ui-serif, Georgia, Cambria, "Times New Roman", Times, serif
--x3-font-mono:  ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace
--x3-font-ui: var(--x3-font-sans)   --x3-font-reading: var(--x3-font-serif)   --x3-font-display: var(--x3-font-sans)
```

Tomo and plume can set `--x3-font-display`/`--x3-font-reading` to `"Iowan Old Style", var(--x3-font-serif)`. On Apple platforms, `ui-serif` already resolves to New York.

| Token | rem | px | Default leading | Use |
|---|---|---|---|---|
| `--x3-text-xs` | .75 | 12 | normal | meta, captions, kbd |
| `--x3-text-sm` | .875 | 14 | normal | secondary, compact controls |
| `--x3-text-md` | 1 | 16 | normal | body, controls, all inputs on touch |
| `--x3-text-lg` | 1.125 | 18 | normal / relaxed | reading, lede |
| `--x3-text-xl` | 1.25 | 20 | snug | section titles |
| `--x3-text-2xl` | 1.5 | 24 | tight | screen titles |
| `--x3-text-3xl` | 1.875 | 30 | tight | page titles (Library) |
| `--x3-text-4xl` | 2.25 | 36 | tight | marketing h1 |
| `--x3-text-5xl` | 3 | 48 | 1.1 | hero, flashcard prompt |

Leading: `--x3-leading-tight 1.2`, `snug 1.35`, `normal 1.5`, `relaxed 1.7` (manuscript and reader). Weights: **two**, `--x3-weight-regular 400` and `--x3-weight-strong 600`. De-emphasise with colour, not with lighter weights. Tracking: `--x3-tracking-tight -.02em` (≥ xl, strong), `--x3-tracking-caps .06em` (uppercase eyebrows only). Measure: `--x3-measure 34em`.

**Space** (≥ 25% apart): `--x3-space-1…10` = 4, 8, 12, 16, 24, 32, 48, 64, 96, 128px (in rem). Within a group, use less space than between groups (label→field 8, field→field 24, section 48).

**Radius**: `--x3-radius-1…5` = 4, 8, 12, 16, 24px × `--x3-roundness` (registered `<number>`, default 1), plus `--x3-radius-full`. Semantic aliases: `control` 2, `card` 3, `float` 3, `dialog` 4, `sheet` 5. **Pills only for chips, tags and toasts.** Buttons are rounded rectangles; the exception is round transport buttons (`.x3-round`). Nested rule: inner radius = outer − padding.

**Elevation**: four levels, each a direct + ambient pair tinted with the neutral hue, scaled by `--x3-shadow-color`'s alpha:

```
--x3-shadow-1: 0 1px 1px  c(10%), 0 1px 3px  c(12%)   → --x3-elevation-raised  (cards, buttons)
--x3-shadow-2: 0 1px 2px  c(10%), 0 6px 16px c(14%)   → --x3-elevation-float   (menus, popovers, tooltips)
--x3-shadow-3: 0 2px 4px  c(8%),  0 14px 32px c(18%)  → --x3-elevation-sheet   (sheets, toasts)
--x3-shadow-4: 0 4px 8px  c(8%),  0 24px 60px c(26%)  → --x3-elevation-modal   (dialogs)
c(n) = color-mix(in oklch, var(--x3-shadow-color) n, transparent)
```

**Borders**: `--x3-border 1px`, `--x3-border-thick 2px`, `--x3-focus-width 2px`, `--x3-focus-offset 2px`. Prefer spacing, then a background step, then a line.

**Motion**:

| Token | Value | Use |
|---|---|---|
| `--x3-duration-1` | 80ms | press feedback |
| `--x3-duration-2` | 140ms | hover, fades, exits |
| `--x3-duration-3` | 220ms | popover/menu enter |
| `--x3-duration-4` | 320ms | sheet, dialog enter |
| `--x3-duration-5` | 480ms | large moves, page transitions |
| `--x3-ease-standard` | cubic-bezier(.2,0,0,1) | state changes |
| `--x3-ease-enter` | cubic-bezier(.05,.7,.1,1) | decelerate in |
| `--x3-ease-exit` | cubic-bezier(.3,0,.8,.15) | accelerate out (and shorter) |
| `--x3-ease-move` | cubic-bezier(.65,0,.35,1) | on-screen moves |

**Motion (D20): one source, two outputs.**
- **The registry**: `ui.motion` holds named keyframe objects: `fade`, `fade-out`, `rise`, `enter`, `exit`, `pop`, `sheet-up`, `sheet-down`. `ui.motion.timing(name)` reads the duration and easing *tokens* at call time.
- **WAAPI**: `el.animate(ui.motion.enter, ui.motion.timing('enter'))`, or `ui.motion.play(el, 'enter')`.
- **dodo**: `withPresence(open$, view, {spawn: ui.motion.spec('enter'), despawn: ui.motion.spec('exit')})`. `spec()` returns `{animation: {keyframes, options}}`, which is exactly what dodo's `runAnimation` hands to `Element.animate`.
- **CSS**: the same definitions are compiled into `@keyframes x3-<name>` in the constructed sheet `ui.css.anim`, adopted into the document by `install()`. So `animation: x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards` works.
- **Custom motions**: `X3UI.defineMotion(name, keyframes, timing)` (= `ui.motion.define`) adds to the per-window registry *and* rewrites every document's `anim` sheet. Every root that adopted it updates live; iframes have their own per-document sheet.
- **Reduced motion** (`prefers-reduced-motion`, or `--x3-motion-scale: 0`): in JS, `ui.motion.<name>` returns frames with movement removed (translate, scale, rotate) and opacity kept, and an all-movement effect degrades to a fade. In CSS, `ui.css.anim` contains a `@media (prefers-reduced-motion: reduce)` block that redefines every `x3-<name>` with the same reduced frames.
- **Overlays don't use keyframes**: popovers, menus, sheets, dialogs, tooltips and toasts open and close with CSS **transitions** + `@starting-style` (+ `overlay`/`display` `allow-discrete` for exits where supported). Distances are multiplied by `--x3-motion-scale`.
- **Component-owned loops** (a future spinner or shimmer) keep their `@keyframes` inside that component's own shadow sheet, so there's no cross-scope lookup.

**Layers (D8)**: overlays go to the top layer. In-flow stacking uses `--x3-z-raised 1`, `--x3-z-sticky 10`, `--x3-z-chrome 20` and `--x3-z-fallback 1000` (only for embeds that cannot use the top layer).

**Density (D21)**: one registered number, `--x3-density` (`<number>`, inherits, initial 0); −1 compact, 0 comfortable, 1 touch. `@media (pointer: coarse)` defaults it to 1. Usage: `.inspector { --x3-density: -1 }`, at any depth, shadow roots included. The derived sizes below are `calc()`s, declared per element in `base` (which every root adopts): `var()` in a custom property resolves where it is declared, so a `:root`-only declaration would ignore local densities. **Limitation:** density can only drive values computable with `calc()` (heights, paddings, gaps, text size). Layout that changes *by* density (e.g. hiding labels) would need container style queries, which have uneven support, so we don't do it.

| Token | compact | comfortable (fine default) | touch (coarse default) |
|---|---|---|---|
| `--x3-control-h` | 2rem | 2.5rem | 3rem |
| `--x3-control-px` | .75rem | 1rem | 1.125rem |
| `--x3-control-gap` | .375rem | .5rem | .5rem |
| `--x3-control-text` | 14px | 16px | 16px |
| `--x3-row-h` | 2rem | 2.5rem | 3rem |
| `--x3-icon-control` | 1rem | 1.25rem | 1.5rem |
| `--x3-pad-panel` | space-4 | space-5 | space-4 |
| `--x3-hit` | *follows input, never density*: 24px fine, 44px coarse | | |

Formulas: `--x3-control-h: calc(2.5rem + .5rem * d)`, `--x3-control-px: calc(1rem + .1875rem * d)`, `--x3-control-gap` and `--x3-control-text` shrink only below 0 (`min(d, 0)`), `--x3-icon-control: calc(1.25rem + .25rem * d)`, `--x3-pad-panel: calc(1.5rem + .5rem*min(d,0) − .5rem*max(d,0))`. Compact padding is .8125rem (it was .75rem): the price of one linear knob.

**Registered properties** (`CSS.registerProperty`, global per document, crosses shadow roots). Registration is only for typed math, animation or invalid-value safety, never for colours (see D3): `--x3-density <number>`, `--x3-contrast <number>`, `--x3-motion-scale <number>`, `--x3-roundness <number>`, `--x3-icon-stroke <length>`, `--x3-hit <length>`, `--x3-keyboard-inset <length>`, `--x3-progress <percentage>` (animatable progress rings).

**Runtime tokens** (written by `install()`): `--x3-keyboard-inset` (ignores pinch zoom), `--x3-vv-height`. Written by others: `--x3-app-inset-bottom` (the app's docks) and `--x3-overlay-inset-bottom` (floating chrome such as nook's strip), both defaulting to 0. Derived: `--x3-reserve-bottom` = safe area + both. Safe areas: `--x3-inset-top|right|bottom|left`.

### 4.6 The theme generator: `@3sln/ui/theme` (D19)

**Why a subpath, not a separate package.** `@3sln/ui/theme` is an `exports` entry of the same package (`"./theme": "./src/theme/index.js"`, `sideEffects: false`). One version means the generator and the runtime's baked defaults can never disagree about token names. A subpath import is tree-shaken away from apps that never use it, and it adds no new package to publish. The rule that makes it safe: **nothing under `@3sln/ui` (root) imports `./theme`.** The runtime's default tokens are generated by the theme module *at build time* and shipped as strings (the prototype's build does exactly this: `build.mjs` imports the ESM theme module under Node and bakes `defaultDecls()` into `x3ui.proto.js`).

**Constraints**: zero DOM, no top-level browser APIs, no globals beyond `Math`/`JSON`. It runs in a page, a Worker (storia), Node/Bun build scripts and tests (verified: the same `.mjs` runs under Bun 1.3 and Node 24).

**API**

```js
import {deriveTheme, themeCss, ramp, schemesFor} from '@3sln/ui/theme';

deriveTheme({
  seeds: {bg, accent},                 // one fixed scheme; or {light: {bg, accent}, dark: {bg, accent}}
  overrides: {                         // optional; flat, or {light: {...}, dark: {...}}
    '--x3-accent-text': '#7a2e2e',     //   any --x3-* colour token
    ramps: {accent: ['#…', /* 11 */]}, //   primitive ramps (charts); not contrast-checked
  },
  contrast: 'normal',                  // or 'more' (prefers-contrast level)
  fixOverrides: false,                 // true: a failing override is replaced by the solver's nearest pass
}) → {scheme, tokens, ramps, report}   // pair seeds → {scheme: 'light-dark', light: {…}, dark: {…}}

themeCss(input, selector = ':root', {ramps = false}) → string   // same input; includes the more-contrast variant
schemesFor('#c8581f') → {light, dark}  // both schemes from one accent
ramp(seed) → 11 oklch() strings
```

`report = {pairs, warnings, overridden, groundAdjusted, groundAlternatives, fillVsGround}`. Each pair is `{name, token, min, floor, on, pass, use, overridden, suggestion?}`. **Overrides are validated by exactly the same check table as derived values**, against every surface (also when the override *is* a surface). A failing override stays as given (it's the author's call), but it is flagged with the solver's nearest passing value. `fixOverrides: true` applies that suggestion instead.

**Examples**

```js
// 1. storia publisher (Worker, SSR): the x3 head, then the publisher's theme; both just stay
html`<head>${ssr.head({nonce})}<style nonce=${nonce}>${themeCss({seeds: pub.seeds})}</style></head>`
// console wizard: show the publisher the warnings before they publish
deriveTheme({seeds: pub.seeds}).report.warnings  // e.g. "Ground #808080 can't carry readable text; snapped to …"

// 2. per-card scope (Discover shelf): one <style>, one rule per publisher
`<style>${pubs.map(p => themeCss({seeds: p.seeds}, `[data-publisher="${p.id}"]`)).join('')}</style>`

// 3. a plume dark theme (light + dark from its paper and terracotta), in the browser
document.adoptedStyleSheets.push(ui.sheet`${themeCss({seeds: {
  light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}})}`);

// 4. an override that fails contrast: flagged, with the nearest passing value
deriveTheme({seeds: {bg: '#fbf7ee', accent: '#2a6f97'}, overrides: {'--x3-accent-text': '#e9b949'}}).report.warnings
// → ["Override fails: accent-text is 1.28:1 on surface-3 (floor 4.5). Nearest passing: oklch(48.4% 0.099 85.2)."]
```

**Static generation is first-class.** A build script writes theme CSS files from seeds and overrides, and fails the build on contrast:

```js
// scripts/themes.mjs — `bun scripts/themes.mjs` or `node scripts/themes.mjs`
import {writeFileSync} from 'node:fs';
import {themeCss, deriveTheme, schemesFor} from '@3sln/ui/theme';
const themes = {
  'tomo.css':  {seeds: schemesFor('#c8581f')},
  'plume.css': {seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}},
};
for (const [file, input] of Object.entries(themes)) {
  const t = deriveTheme(input), reports = t.scheme === 'light-dark' ? [t.light.report, t.dark.report] : [t.report];
  const fails = reports.flatMap(r => r.pairs.filter(p => !p.pass));
  if (fails.length) throw new Error(`${file}: ${fails.map(p => p.name).join(', ')}`);
  writeFileSync(`public/${file}`, themeCss(input));
}
```

The prototype's version, `.claude/coord/scratch/ds/gen-theme.mjs`, runs under both Bun and Node. It writes `gen/{storia-midnight-press,plume,tomo,storia-bad-override}.css` plus `gen/report.json`, and the bad-override case reports both failures with their suggestions.

### 4.7 The default theme and per-app adjustment sheets

The runtime ships **one shared theme** (light + dark, terracotta accent, comfortable density, roundness 1), precomputed into the `x3.tokens` layer. Our apps use it as is, plus a **small adjustment sheet** each. `themeCss(…, {diff: true})` emits only the declarations that differ from the default, so an accent change is ~9 declarations, not the whole palette. Generated examples are in `themes/` (by `scratch/ds/gen-app-themes.mjs`), and you can try them live in `tokens.html` → "App adjustment sheets":

| App | Sheet | Size |
|---|---|---|
| storia | `:root{--x3-roundness:1.25}`. Its books are themed per publisher at request time (`themeCss({seeds}, '[data-publisher=…]')`) | 0.2KB |
| tomo | its terracotta `#c8581f` (diff), `--x3-roundness:1.25`, serif display type | 1.5KB |
| donki | blue `#3b82f6` (diff). The solver gives it a *dark* ink, because white on that blue is only 3.7:1 | 1.5KB |
| plume | brick `#a34a37` (diff), `--x3-roundness:.75`, a serif reading font, and `.st-workbench,.st-inspector{--x3-density:-1}` | 1.6KB |

```css
/* themes/plume.css (excerpt) */
:root{
  --x3-accent:color-mix(in oklch,light-dark(oklch(…),oklch(…)),light-dark(…) calc(var(--x3-contrast,0) * 100%));
  /* … 8 more accent-derived tokens … */
  --x3-roundness:.75;
}
.st-workbench,.st-inspector{--x3-density:-1}
```

---

## 5. The install factory

### 5.1 API

```js
import {install} from '@3sln/ui';

const ui = install(document, {
  fonts: [],                    // [{family, src, descriptors}] → FontFace, document.fonts.add
  elements: true,               // false = register nothing (sheets only)
  tooltips: true,               // derived tooltip controller
  norm: true,                   // false = don't adopt the normalise sheet into the document (script-tag embeds)
  nonce: undefined,             // CSP nonce for the <style data-x3ui-order> it inserts
});
// No theme options. A theme is the app's own sheet (themeCss from @3sln/ui/theme, or hand-written).
// Scheme / density / contrast: plain CSS properties, e.g. .player{color-scheme:dark} .inspector{--x3-density:-1}

ui.css           // constructed sheets to adopt: {norm, base, anim, icon, popover, menu, tooltip, toast, toolbar}
                 // (the token sheet is adopted into the document internally and NOT exposed)
ui.sheet`…`      // tagged template: an app sheet constructed in THIS document's realm (dodo's css counterpart)
ui.motion        // {enter, exit, fade, rise, pop, 'sheet-up', …} keyframes · timing(name) · play(el, name) · spec(name) · define()
ui.color('--x3-accent', el?) → 'oklch(…)'   // resolved, for canvas/WebGL; 'theme' event on scheme/contrast changes
ui.icons         // {names, has(n), svg(n, {label,size}) → string, fragment(n), define(name, nodes|markup, layers?)}
ui.layers        // {depth, top, all, modal, topModal, blocking, contains(node), push(el,{modal,passive,container}), remove} + 'change'
ui.dialog(dialogEl, {presentation}) → {show(): Promise<returnValue>, close(v)}   // enhance any native <dialog>
ui.keys          // registry (§7.8)
ui.place(el, anchorOrPoint, {placement, offset, margin}) → side
ui.env()         // {touch, hover, compact, expanded, reducedMotion}
ui.toast(msg, {action:{label, run}, timeout}) → dismiss()
ui.confirm({title, body, confirm, cancel, danger}) → Promise<boolean>
ui.contextMenu(target, menu, {onOpen, for: '.row'}) → dispose()   // delegated with `for`
ui.breakpoints   // {compact: 640, expanded: 1024}

// Shadow roots pick sheets explicitly. Rule: x3 sheets FIRST, app sheets after.
root.adoptedStyleSheets = [ui.css.norm, ui.css.base, viewSheet];
```

### 5.2 What `install(document)` does, in order

0. **One instance**: finds or creates the window registry (`window[Symbol.for('@3sln/ui')]`). If this document already has a package (from this copy or another), it returns it (the first call's options win).
1. **`@property`**: registers the six typed properties. A duplicate registration throws, so it is try/caught.
2. **Layer order pin**: prepends `<style data-x3ui-order>@layer x3.norm, x3.tokens, x3.base;</style>` to `<head>` unless already there (SSR puts it there first). It is never removed.
3. **Sheets**: constructs `norm` (the Tailwind-preflight-like reset), the **token sheet** (static scales + the precomputed default theme, in `x3.tokens`), `base`, `anim` (compiled from `ui.motion`) and the component sheets. It adopts `[norm, tokens, base, anim]` into the document and exposes everything except tokens as `ui.css.*`. Every sheet starts with the full `@layer x3.norm, x3.tokens, x3.base;` statement. **If the server already sent `<style data-x3ui>`, it simply stays.** Install then adopts only `anim`, so runtime `defineMotion()` reaches the document. There is no swap and no flash.
4. **Fonts**: `FontFace` + `document.fonts.add`. `@font-face` inside shadow roots is ignored by browsers, so fonts are document-level only.
5. **Icon sprite**: reuses an existing `<svg data-x3ui-sprite>`, or appends one of `<symbol id="x3-i-NAME">`s to `<body>`. `<x3ui-icon>` clones from it, and `defineIcon()` adds to it live.
6. **Viewport provider**: `visualViewport` resize/scroll → `--x3-keyboard-inset` (only trusted at `scale ≈ 1`), `--x3-vv-height`.
7. **Layers, keys, motion, invoker tracking** (via `composedPath()`, so invokers inside shadow roots anchor correctly).
8. **Custom elements**: `defineElements(pkg)` builds the classes **from this window's `HTMLElement`** and defines them in this window's `customElements`, skipping names that are already defined.
9. **Tooltip controller**: delegated listeners that pierce shadow roots via `composedPath()`.

The runtime services (keys, tooltips, viewport writer) are side effects of `install()`. That is documented, not hidden; in the real package they attach lazily on first use where possible.

### 5.3 Rules

- **Idempotence and one instance (D16).** `install(doc)` is memoised per `Document` in the *window* registry, not per module copy. A second copy of the library delegates to the first at load. With the reviewer's two-copies repro the result is: same API, same package, 1 sprite, 1 sheet set, 1 key-handler run per keypress. Checked live in `install.html`.
- **Multiple documents (iframes).** A constructed sheet can only be adopted by the document that constructed it, and element classes must extend the target realm's `HTMLElement`. So each document gets its own package, sheets (including its own `anim`) and registry: `install(iframe.contentDocument)`. Elements find their package through `this.ownerDocument`.
- **Theming (D18).** A theme is a stylesheet. Whole app: `document.adoptedStyleSheets.push(ui.sheet\`${themeCss(seeds)}\`)`, or a `<style>`, or hand-written `:root{--x3-accent:…}`. A scope: the same with a selector. A swap: replace that one sheet (as `tokens.html` and the screens' publisher picker do). The defaults live in the `x3.tokens` layer, so any app sheet (layered or not, thanks to the pinned order) wins. Scheme, density and contrast are CSS properties: `color-scheme`, `--x3-density` and `--x3-contrast` (D21).
- **Shadow roots (donki): pick sheets explicitly.** There is no adopt helper; a root lists what it needs, e.g. `root.adoptedStyleSheets = [ui.css.norm, ui.css.base, viewSheet]`. Three rules:
  1. **x3 sheets first in the array.** Every x3 sheet opens with the full order statement `@layer x3.norm, x3.tokens, x3.base;`. Layer order is per tree scope (the `<head>` pin doesn't reach into a shadow root), so any subset orders correctly, and app sheets after them (layered or not) still win.
  2. **Tokens are not exposed and never adopted into shadow roots.** Custom properties inherit through shadow boundaries.
  3. **A root that names x3 animations in its CSS** (`animation: x3-enter …`) adopts `ui.css.anim`. Engines differ on cross-scope `@keyframes` lookup. WAAPI use (`el.animate(ui.motion.enter, …)`) needs no sheet at all.

  There are no scope rules to duplicate: scheme, density and contrast are inherited properties, which cross shadow boundaries by themselves. Only the density-derived sizes are declared per element (in `base`). x3's own elements follow the same rules (`[css.base, css.menu, …]`). Donki's ~270-line `baseSheet` becomes `[ui.css.norm, ui.css.base, viewSheet]`.
- **Cascade gotcha #2** (found in the prototype). For a host element, document rules beat `:host` rules *regardless of specificity or layer* (encapsulation context is compared first). Preflight's `*{padding:0}` silently zeroed popover padding. So **component hosts carry only positioning; surfaces live on an inner `part="surface"`**. That is a component-authoring rule for this repo and for nook.
- **dodo.** `ui.sheet` is the counterpart to dodo's `css`. Elements built on dodo call `reconcileShadow(this, view, [ui.css.base, ui.css.menu, styles])`. Presence animation: `withPresence(open$, view, {spawn: ui.motion.spec('enter'), despawn: ui.motion.spec('exit')})`. A version-neutral contract (attributes, properties, DOM events) means dodo 0.0.10 (donki) and 0.2 (plume) both just set attributes.

### 5.4 SSR and no-JS (storia)

```js
import {ssr} from '@3sln/ui/ssr';               // pure strings, no DOM, runs in the Worker
import {themeCss} from '@3sln/ui/theme';        // pure, runs in the Worker
`<head>${ssr.head({nonce, schemeKey: 'storia:scheme'})}
   <style nonce="${nonce}">${themeCss({seeds: publisher.seeds})}</style>…app styles…</head>
 <body>…<article data-publisher="${id}">…</article>
 <button class="x3-primary">${ssr.iconSvg('play')} Listen</button>
 <button popovertarget="m">More</button><div popover id="m" class="x3-anchored">…</div>`
```

- `ssr.head()` = the order `<style data-x3ui-order>` **first**, then `<style data-x3ui>` with `styleText()` (norm + default tokens + base + anim, in layers named to match, **the same source strings** the constructed sheets are built from), then the optional pre-paint script (applies a stored `color-scheme` to `<html>` before first paint). Each tag carries the CSP `nonce` if given.
- The publisher's theme is just the app's own `<style>`. **Everything the server sent stays**: `install()` leaves `<style data-x3ui>` and the theme style in place and only adopts `anim`, so hydration can't change the cascade or the theme (the reviewer's SSR repro gives 20px before and 20px after).
- `iconSvg(name)` inlines the paths (`<svg class="x3-icon">`). That is portable to the epub reader's `innerHTML` chrome, and to e-mails or embeds that can't see a sprite.
- **Without JS**: native `<dialog>` and `[popover]` open via `popovertarget`/`commandfor` invokers and get light dismiss and Escape. `norm` keeps their UA `margin:auto`, so they are **centred**, and base styles them as float surfaces. Popovers with class `x3-anchored` are **anchored to their invoker with CSS anchor positioning** where supported (Chromium; Safari 26). Elsewhere they stay centred.
- The embeddable player (oEmbed) is an iframe, so `norm` is harmless there. `install({norm:false})` exists for script-tag embeds.

---

## 6. Icons

**Element (D1, D11).** `<x3ui-icon key="play">`. This confirms the maintainer's `x3ui-` prefix. `key` is a semantic name, not a glyph name (`delete`, not `trash-2`), so the set can be re-drawn without touching apps. Attributes: `key`, `label` (presence ⇒ `role="img"` + `aria-label`; absence ⇒ `aria-hidden`), `size` (`sm` 16 / `md` 20 / `lg` 24, otherwise `--x3-icon-size`, default `1.25em`).

**Sprite strategy across shadow roots.** `<use href="#id">` only resolves inside its own tree scope. That is the exact problem donki documented, and why plume installs a sprite per root. External `<use href="sprite.svg#id">` needs a fetch and is inconsistent for blob/data URLs; `mask-image` loses multi-colour. **Decision:** the sprite is installed once per document as real `<symbol>`s (light-DOM `<use>` works, and SSR parity holds). `<x3ui-icon>` owns a shadow root and **clones the symbol's 1–9 child nodes** into its own `<svg>`. It costs a few nodes per icon, works at any shadow depth, needs no fetch, and keeps every path individually styleable. The shadow root adopts one shared constructed sheet.

**Inline box aligned to text.** The `:host` is `display:inline-block`, sized by `--x3-icon-size` (1.25em), with `vertical-align: calc((1cap - var(--x3-icon-size)) / 2)` (fallback `-.25em`). That centres the glyph on the *cap height*, not the x-height or the line box, and `contain: strict` is safe because the size is fixed. See the baseline-underlined rows in `install.html` at 14, 18 and 30px, in sans and serif.

**Line weight.** `vector-effect: non-scaling-stroke` + `--x3-icon-stroke: 1.5px` means one optical weight at every size. That matches Refactoring UI's "everything has an intended size": we don't scale the drawing, we keep the stroke. Big feature icons go in a tinted circle, not at 3× size.

**Colour API:**

| Property | Default | Paints |
|---|---|---|
| `--x3-icon-color` | `currentColor` | all strokes |
| `--x3-icon-fill` | `none` | shapes marked `f` (the icon's designed *solid* state) |
| `--x3-icon-color-2` | `--x3-icon-color` | strokes marked `l2` (second layer) |
| `--x3-icon-fill-2` | `--x3-icon-fill` | fills on `l2` shapes |

Layers are annotated **as data** per icon (`ICON_LAYERS`): e.g. `bell-dot` dot = `l2 f`, `cloud-download` arrow = `l2`, `offline` slash = `l2`, `heart`/`star`/`bookmark`/`play`/`pause` = `f`. `aria-pressed="true"` on a button sets `--x3-icon-fill: currentColor`, which gives a free outline → solid toggle (favourite, bookmark). Fill is **opt-in per icon**: an early auto-detect (fill every closed shape) turned the `inspector` glyph into a solid block when pressed, so it was removed.

**Source and licence.** Lucide v0.547 path data, **ISC** (MIT-compatible; the attribution goes in `LICENSE-ICONS`). It was extracted at build time into a name → nodes JSON (≈14KB raw for 94 icons, ≈4KB gzipped). Why Lucide over Material Symbols (used by storia, tomo and donki today):

1. Stroke-based geometry makes non-scaling weight, `l2` layers and outline→solid states trivial. Material is a single compound filled path per icon, which can be neither layered nor re-weighted.
2. It has a calmer, lighter optical weight next to 16px text.
3. There are 1,600+ glyphs, with an active upstream.

Counter-argument: Material Rounded is already in three apps and has a fill axis. **Q1.**

**Initial semantic set (94).** *Navigation*: close, back, forward, chevron-up/down/left/right, more, more-vertical, menu, search, home, discover, library, inspector, expand, collapse. *Actions*: add, remove, check, edit, delete, copy, share, download, upload, external, link, settings, filter, sort, refresh, undo, redo, drag, flag. *Media*: play, pause, skip-back, skip-forward, replay, forward-skip, volume, mute, record, stop, headphones, mic, speed, timer, chapters, waveform, cast. *Content*: book, bookmark, list, file, folder, image, text, bold, italic, heading, quote, code, annotate, highlight. *Status*: info, warning, error, success, help, lock, unlock, show, hide, star, heart, bell, bell-dot, offline, cloud, cloud-download. *People and system*: user, users, study, layers, light, dark, system, keyboard, command, calendar, clock. Adding to the shipped set means adding a mapping line (and a group) plus optional layer annotations. **At runtime**, `X3UI.defineIcon(name, nodes | '<path …/>', layers?)` (also `ui.icons.define`) registers a glyph in the module-level registry. It is shared by every installed document's sprite, by `<x3ui-icon>` (which re-renders) and by `ssr.iconSvg`, and is meant for nook's mark, donki's grade glyphs and storia's brand. Unknown keys render `help` and warn once. An icon only re-clones when its `key` changes (revision 1 rendered twice on parse).

### 6.1 Icon sets, the chain, and pins (D23)

**Keys are semantic** (`play`, `close`, `more`, `bell`). A **set** maps semantic keys to *its own* glyphs (Material's `bell` is its `notifications`). Library components ask for semantic keys, so nobody needs the full key list ahead of time, and a partial set works.

```js
ui.icons.registerSet('storia-brand', {
  metrics: {viewBox: '0 0 24 24', paint: 'stroke', strokeScale: 1.1, scale: 1, shift: 0, layers: ['base', 'accent', 'solid']},
  shards:  {all: {keys: ['play', 'bookmark', 'star'], load: () => import('./brand-icons.js')}},   // SEMANTIC index
  catalogue: {'storia-mark': () => import('./brand/storia-mark.js')},                            // VENDOR index (pins)
});
import '@3sln/ui/icons/material';   // optional set entry: registers 'material' (Material Symbols Rounded, Apache-2.0)
```

- **Registering costs nothing**: only the manifests are stored. A shard loads when a key first resolves to it (verified: Material's shard is still `idle` after registration).
- **Selection is CSS**: `--x3-icons: storia-brand, material;` is an inherited custom property, scopeable like any token (`.discover-card{--x3-icons: storia-brand}`). `themeCss(seeds, sel, {icons: [...]})` can emit it.
- **Resolution, per key**: `defineIcon` override → each set in the chain, in order → **Lucide** (the built-in default, always appended last) → the `x3-missing` error glyph. A set that *has* the key but hasn't loaded wins over a later set that has it ready: chain order is the author's preference, so the icon stays pending rather than flashing the fallback. An unregistered set name in the chain is skipped with one warning.
- **Batched per frame**: on connect, an icon queues itself. One rAF flush reads every queued icon's computed `--x3-icons` first, then renders, so there's no read/write thrash. Measured: **500 icons resolve in one flush in ~6ms (Chromium) and ~11ms (Firefox)**, printed live in `install.html`.
- **No CSS change event** exists for custom properties, so a theme switch calls `ui.icons.refresh(root?)`, which re-queues every icon under `root`, shadow roots included. Without it, icons keep their resolved glyph (checked). We don't use transition hacks.
- **Per-set metrics**:
  - `viewBox` (Lucide 24, Material `0 -960 960 960`).
  - `paint` (`stroke` or `fill`; fill sets ignore stroke vars).
  - `strokeScale` (multiplies `--x3-icon-stroke`).
  - `scale`/`shift` (optical adjustments, so glyphs sit on the cap height at constant visual weight; Material uses 0.92).
  - `layers` (which vocabulary layers the set annotates).
- **Shared layer vocabulary**: `base` (`--x3-icon-color`), `accent` (`--x3-icon-color-2` / `--x3-icon-fill-2`) and `solid` (`--x3-icon-fill`, the designed solid state). Sets annotate glyph parts with these names; anything a set doesn't annotate renders in the base colour (Material's glyphs are all base).
- **Pins: `<set>:<vendor-name>`** (`material:notifications`, `lucide:audio-waveform`) select one exact glyph from a set's **vendor catalogue**, a second index separate from the semantic shards. A pin **bypasses the chain, overrides and theming**, but still lazy-loads. An unknown vendor name or an unregistered set prefix gives the error state plus one warning (`reason: 'unknown'` / `'unknown-set'`). **Catalogue sharding: one module per icon.** Pins are one-offs, so an alphabetical shard would download ~50 unused glyphs to show one. Per-icon modules are tiny, and a generated static map (`{'notifications': () => import('./material/notifications.js'), …}`) keeps every specifier static, so bundlers split them.
- **Guidance**: prefer semantic keys. If a design needs a glyph no semantic key covers, **propose a new semantic key** (it will then theme with every set) rather than pinning, because pins ignore themes.
- **SSR**: `ssr.iconSvg(key, {sets: ['storia-brand', 'material']})` takes the chain explicitly (servers can't read computed styles). The server imports every shard of the sets it names. Pins work the same way. `ssr.iconPreloads(keys, {sets})` emits `modulepreload` links for the shards a page will hydrate.
- **Licences (plan, `LICENSES/`)**: every bundled set ships its licence text and a notice of changes. In the prototype: `LICENSES/lucide-ISC.txt`, `LICENSES/material-symbols-Apache-2.0.txt` (Apache-2.0 requires the licence text) and `LICENSES/NOTICE.txt`, which lists the modifications: renamed to semantic keys, the optical scale transform, layer annotations, path data unmodified. The real package copies these into `LICENSES/` and lists them in `package.json` `files`. The optional Material entry carries its own notice.

### 6.2 Loading: core + sharded groups (D22)

As the set grows, icons must not all load up front.

- **Granularity: per group, not per icon.** There are seven shards: `nav`, `actions`, `media`, `content`, `status`, `system`, `misc`. Each holds 10–17 icons, about 1.5–2.5KB of path data. A player page pulls `media` in one request, not 17. Per-icon modules would mean hundreds of chunks and request waterfalls in bundlers.
- **Bundler-friendly.** Each shard has a static specifier: `const SHARD_LOADERS = {media: () => import('./icons/media.js'), …}`. No computed specifiers, so Vite, esbuild and deck-build split them.
- **Core.** The runtime always ships a small core: close, back, more, more-vertical, chevrons, check, add, search, menu, help, error, warning, info, plus the `x3-missing` glyph. It also ships the **manifest** (name → shard), so `ui.icons.status(name)` is synchronous: `ready` | `pending` | `error` | `unknown`.
- **On connect**, `<x3ui-icon>` requests its shard. Requests dedupe, and there is **one fetch per window** (the registry is module-level and shared across documents and iframes; D16). On arrival every installed document's sprite gets the symbols, and waiting icons render.
- **Pre-emptive.** `ui.icons.preload(['play','pause'] | 'media') → Promise<{loaded, failed}>` never rejects. On the static/SSR path, `ssr.iconSvg` inlines (the server imports every shard statically, with no budget concern), and `ssr.iconPreloads(names)` emits `<link rel="modulepreload">` for the shards a page will hydrate.
- **Pending** keeps the same box: the host size is fixed, so there is no layout shift. The box is **empty**, not a placeholder glyph: a stand-in shape would flash and mislead. It gets `:state(pending)` **only after 100ms**, so a fast shard never flickers an app's pending style (verified: a 30ms shard never shows the state).
- **Unknown key**: the distinct `x3-missing` glyph (a dashed box with a slash), `:state(error)`, one console warning per name, and a composed `x3ui-icon-error` event `{key, reason: 'unknown'}`. **Shard failure** (network) is the same with `reason: 'load'`. It is retried on the next connect or `preload()`.
- **`defineIcon()` stays synchronous and wins**: a shard that arrives later never overwrites a defined name.
- **Extensible**: `ui.icons.registerShard(id, {names, load}, set = 'lucide')` adds shards to a set, and `registerSet` adds whole sets. Loading, dedupe and the pending/error states work the same per set.

`install.html` demonstrates and checks all of this with fake setTimeout-backed shards (file:// can't dynamic-import reliably): pending → loaded, no flicker, preload, unknown → error, failed → error → retry, and `defineIcon` wins.

---

## 7. Components and utilities

Ranked by need in the apps survey. "Plain" = a vanilla custom element; dodo is used where an element renders lists from data (§7.11).

| Rank | Element / utility | Replaces | Base |
|---|---|---|---|
| 1 | `x3ui-icon` | 4 icon systems, unicode glyphs | plain |
| 2 | `ui.layers` + `x3ui-popover` + `ui.place` | plume `toggleRecordActions`, storia genre-pop, tomo `<details>` | plain |
| 3 | `x3ui-menu` + `ui.contextMenu` | tomo menu, plume `.st-menu`, produce ContextMenu | plain |
| 4 | `x3ui-dialog` + `ui.confirm/prompt/choose` | donki overlay.js, deckView modal, plume `.st-dialog`, storia `.modal`, tomo dialog | plain |
| 5 | `ui.keys` | 4 keydown switches, plume shortcut modal | plain (data) |
| 6 | `ui.toast` + `x3ui-toasts` | 4 toast implementations | plain |
| 7 | Tooltips (derived) + `x3ui-tooltip` | native `title` everywhere | plain |
| 8 | `x3ui-toolbar` (priority overflow) | plume control rail, crowded toolbars | plain |
| 9 | Base CSS recipes: buttons, fields, kbd, links, focus, chips/segmented via native radios | `.btn`, `.icon-btn`, `.seg`, `.chip` × 4 apps | CSS |
| 10 (next) | `x3ui-listbox`/combobox (select with search), `x3ui-tabs`, `x3ui-scroller` (shelf with snap + arrows on hover), progress ring (CSS + `--x3-progress`) | tomo seg/shelf, storia genre picker, nook enum picker | dodo for listbox |

### 7.1 `x3ui-popover`
- **Attributes**: `popover` (auto, set if missing; `manual` for persistent), `placement` (`bottom-start` default, `top|bottom|left|right` × `start|center|end`), `presentation` (`auto|popover|sheet`), `label` (sheet header), `anchor` (id).
- **Properties and methods**: `.anchor` (element or `{x, y[, width, height]}`), `show(anchor?)`, `hide()`, `toggle(anchor?)`.
- **Events**: `x3ui-open`, `x3ui-close` (bubbling, composed). Native `toggle`/`beforetoggle` still fire.
- **Behaviour**: top layer via the popover API, so light dismiss and Escape are native. Placement uses `ui.place` against the *visual* viewport, then flips and shifts. Caps go through `--x3-place-max-inline/-block`, so the component's CSS max (`--x3ui-popover-max-inline-size`, default 22rem) still applies. It repositions on scroll, resize, visualViewport changes *and* its own or its anchor's resize (ResizeObserver), rAF-batched and cancelled on close. It **closes if the anchor scrolls out of its clipping ancestors**. Alignment `start`/`end` is logical (RTL-aware). Focus is restored only if it was lost. Anchor resolution order: `.anchor`, then the last `popovertarget` invoker *in the same tree*, then `[popovertarget=id]` within the popover's own root, so it works inside shadow roots.
- **Layers**: registers as blocking (`popover=auto`) or passive (`popover=manual`).
- **Phone**: `presentation=auto` → a bottom sheet with a `::backdrop` scrim, a grip (drag to dismiss), a label header, safe-area padding, and `bottom: var(--x3-keyboard-inset)`.

### 7.2 `x3ui-menu` (extends popover)
- **Children**: native `<button value>` items (an optional `<x3ui-icon>`, the label, and `<kbd>` hints that are hidden on touch), `<hr>` separators, `role="menuitemradio" aria-checked` for choices, and `.x3-tone-danger`.
- **Event**: `x3ui-select` `{value, item}`, after which the menu closes. Items' own click handlers still run, so dodo users can use either.
- **Keyboard (APG)**: the first item is focused on open; ↑/↓/Home/End move (using the *tree-scoped* `activeElement`, so it works in any shadow root, including the toolbar's own ⋯ menu); typeahead (600ms window); Enter/Space activate; Tab closes; Escape is native. Touch sheets focus the sheet, not the first item, so there is no ring flash.
- **Context menus**: `ui.contextMenu(target, menu, {onOpen, for})` wires right-click, long-press (touch/pen only, 480ms, cancel on 8px, haptic tick) and Shift+F10/ContextMenu, anchored at the point. It **returns a disposer**. `for: '.row'` delegates, so 500 rows cost one set of listeners, not 2000. After a long-press it suppresses the follow-up `click`, and it sets `-webkit-touch-callout:none` on the target (`[data-x3-context]`).
- **Not yet**: submenus. The plan is nested `x3ui-menu` with a `submenu` attribute, opening right on desktop and pushing in-sheet on phones, as nook already does. Checkbox items are planned too.

### 7.3 `x3ui-dialog` and `ui.dialog()`
- **Native in the light DOM**: `x3ui-dialog` wraps (lazily, at first `show()`) its children in a real `<dialog>`, or uses the `<dialog>` child you wrote. Base CSS styles `<dialog>` directly. So `<form method="dialog">`, `autofocus`, `returnValue` and `closedby` are all native. (Revision 1 put the `<dialog>` in a shadow root, and a slotted `form method=dialog` couldn't close it.)
- `ui.dialog(anyDialogEl, {presentation})` is the same enhancement without the element. `show() → Promise<returnValue>`; it registers a **modal** layer and removes it on `close`.
- **Dismissal**: native Escape (`cancel`); `closedby="any"` where supported, otherwise a scrim click that only counts if the pointer went *down* on the scrim too (a text-selection drag that ends outside no longer closes it). `button[data-close][value]` closes with that value outside forms.
- **Helpers**: `ui.confirm` (a native `form method=dialog`; danger confirms autofocus *Cancel*, as donki does). `ui.prompt` and `ui.choose` are planned.
- **Phone**: `data-presentation="sheet"` on the native `<dialog>` (an attribute, because a native element can't carry custom states), a bottom sheet above `--x3-keyboard-inset`.

### 7.4 Tooltips (D13)
A single `x3ui-tooltip` per document (`popover="hint"` where supported, else `manual`, so it never light-dismisses open menus) and a controller. Targets are any `[data-tip]`, or an *icon-only* `button[aria-label]` / `a[aria-label]`. The content is the label plus the formatted `aria-keyshortcuts` (`⌘K` on Mac, `Ctrl+K` elsewhere). Timing: hover 550ms, focus-visible 250ms, and a 400ms warm window that makes the next tooltip instant. It hides on pointerdown, scroll, Escape and blur. It is **hoverable** (WCAG 1.4.13): moving onto the tooltip keeps it open, with a 150ms grace. Gating is **per event** (mouse and pen `pointerType`, or focus-visible when the last pointer wasn't touch), so an iPad with a trackpad gets tooltips and fingers never do. Rich hovercards are `x3ui-popover`s, not tooltips.

### 7.5 `ui.toast()`
`ui.toast(message, {action:{label, run}, timeout}) → dismiss()`.
- **Under a modal**, the region mounts *inside the topmost modal dialog*. A modal makes the rest of the top layer inert, so this is the only place an Undo can be clicked (reviewer repro B4 now passes). The region moves back to `<body>` when the modal closes.
- The region (`x3ui-toasts`, `role=status aria-live=polite`) is a manual popover, re-shown on each push so it sits above anything opened since. It **closes when empty**, and messages are inserted a frame after it is shown, so screen readers announce the first one.
- **Timing**: 4s plain; **10s with an action**, paused on hover *and* focus (WCAG 2.2.1).
- **Position**: lifted by `--x3-reserve-bottom + --x3-keyboard-inset`.
- Planned: a `kind` (error toasts use `role=alert` and don't auto-dismiss) and coalescing.

### 7.6 `x3ui-toolbar`
Light-DOM children with `data-priority` (higher = kept longer, default 0). Items keep their DOM order, and `<hr>` separators collapse when a neighbour folds. **Scope (stated):** only `<button>` children fold. They are mirrored into the built-in ⋯ menu, labelled from `aria-label` and keeping their icon; a toggle (`aria-pressed`) becomes `menuitemcheckbox` with `aria-checked`, and activation calls `.click()` on the original. Other controls (`<select>`, range, fields) are **pinned** and never fold. Priority is **strict**: the first item that doesn't fit stops the fill, so the order of loss is predictable. `role=toolbar`, with ←/→/Home/End moving focus across visible controls and ⋯ (RTL-aware; fields keep their own arrows). A single-tab-stop roving tabindex is still to do.

### 7.7 Base CSS (not components) and the hook audit

**Naming scheme: `x3-` + one class per role.** Use `.x3-primary` rather than `.x3-button.x3-button--primary`: the role *is* the opt-in, so there's no base class to forget. It reads like intent in markup, it's short enough for dodo's `.classes()`, and the `x3-` prefix keeps it out of app namespaces. Roles: `.x3-primary` `.x3-secondary` `.x3-quiet` `.x3-danger` (buttons on `<button>` or `<a>`), `.x3-round` (shape), `.x3-link` (standalone text link), `.x3-tone-danger` (danger text in menus and rows), `.x3-prose` (the prose recipe), `.x3-anchored` (a native popover anchored with CSS), `.x3-sr-only`. Icon-only means a role class + `aria-label` + a lone icon, so an unlabelled icon button stays text-shaped and looks wrong: accessible by construction. States stay on ARIA (`aria-pressed`, `aria-current`, `aria-disabled`, `disabled`). Fields, `kbd` and focus rings are styled; `accent-color: var(--x3-accent-graphic)` drives native checkboxes, radios and ranges. **Forced colors**: role buttons get `ButtonText` borders; pressed, current, checked and selected states use `Highlight`/`HighlightText`; float surfaces get a `CanvasText` border.

**Attribute audit.** Every former styling hook is now a class. What remains is behaviour, data or state, each for a stated reason:

| Hook | Now | Why |
|---|---|---|
| `data-variant`, `data-shape`, `data-tone` | **classes** `.x3-{primary,secondary,quiet,danger,link}`, `.x3-round`, `.x3-tone-danger` | pure styling |
| `data-x3-prose`, `data-x3-anchor`, `data-x3-context` | **classes** `.x3-prose`, `.x3-anchored`, `.x3-context` (the last is added by `contextMenu()`) | pure styling |
| `data-x3-input` | **removed** | tests emulate pointers with Playwright |
| `data-x3-scheme/density/contrast` | **removed** (previous round) | `color-scheme`, `--x3-density`, `--x3-contrast` |
| `x3ui-popover` resolved presentation and side | **custom states** `:state(sheet)`, `:state(top)` + a `presentation` getter | state of a custom element, so `ElementInternals` |
| `data-presentation` on a native `<dialog>` | **kept** (attribute) | a native element can't carry custom states |
| `data-close`, `data-tip`, `data-tip-placement`, `data-priority` | **kept** | behaviour/data read by JS (close value, tooltip text, toolbar priority), not styling |
| `data-x3-layer="none"` | **kept** | behaviour: excludes an overlay from `ui.layers` |
| internal flags (dialog wiring) | **WeakSets** | bookkeeping doesn't belong in the DOM |

### 7.8 `ui.keys` (the nook seam)

```js
const off = ui.keys.bind({
  id: 'player.toggle', label: 'Play / pause', group: 'Playback',
  keys: ['Space', 'k'],            // chords: 'Mod+K', 'Alt+Shift+S'; sequences: 'g h'
  target: playButton,              // sets aria-keyshortcuts → tooltip + nook display
  when: () => !reader.open,        // contextual availability
  priority: 0,                     // ties: higher wins, then most recently bound (nook maps scope names to numbers)
  allowInEditable: false, inLayer: false, repeat: false, overrideControls: false,
  run: e => toggle(),
});
ui.keys.validate(id, keys)         // {ok, problems:[{combo, reason:'invalid'|'reserved'|'duplicate'|'prefix', with:[ids]}]}
ui.keys.configure({sequenceTimeout: 1500})   // nook may lengthen it while its overlay shows
ui.keys.list()                     // [{id,label,group,priority,keys,display}] → help sheets, nook palette
ui.keys.remap(id, ['Mod+P'])       // user overrides, in memory (nook persists them in localStorage)
ui.keys.format('Mod+Shift+P')      // '⇧⌘P' (Apple order ⌃⌥⇧⌘) | 'Ctrl+Shift+P'
ui.keys.formatAria('Control+K')    // '⌃K' on Mac (Control stays Control)
ui.keys.addEventListener('pending', e => e.detail)   // {depth, prefix, candidates} | {deadEnd, prefix} | null
ui.keys.addEventListener('run' | 'change', …)
```

**Matching (adopted from the seam ruling).**
- **Letters** match `e.key` when it is a single ASCII character and Alt is not held. Otherwise they fall back to `e.code` (`KeyM` → m), which covers Option-mangled `µ` on Mac and Cyrillic `л`.
- **Digits** match `e.code` (`Digit1`/`Numpad1`), so ⌥1 works.
- **Symbols** match `e.key` with Shift ignored, so `?` works on every layout.
- **Named keys** (Space, Enter, arrows) match exactly, Shift included, so Shift+Space no longer fires Space.
- **AltGr** (`getModifierState('AltGraph')`) never counts as Ctrl or Alt.
- **Display** uses `navigator.keyboard.getLayoutMap()` where it exists.

**Precedence.**
- Step 0: `defaultPrevented`, IME (`isComposing`/`Process`/`Dead`), editable targets (`composedPath()[0]`, so it works in shadow roots), auto-repeat.
- An **activatable control keeps Space/Enter**, and arrow-using widgets (range, radio, tab, option, menuitem, listbox) keep their arrows, unless the binding sets `overrideControls`.
- **Blocking layers**: while a modal or a non-passive popover/menu is open, only `inLayer` bindings run.
- **Ties**: `priority`, then most recent.

**Sequences.** A prefix waits `sequenceTimeout` (default 1.5s) and emits `pending` with candidates for nook's overlay. At a **dead end**:
- a *plain* key cancels the sequence and runs nothing (`pending {deadEnd}` lets nook explain);
- a *modified* chord cancels it and is processed fresh;
- navigation keys cancel it and keep their native action;
- Escape cancels it and is swallowed.

`validate()` refuses reserved combos (⌘W, ⌘T, ⌘Q, ⌘L, Tab, Escape …), prefix clashes (`g` vs `g h`) and invalid combos, and reports duplicates. `bind()` warns in dev on everything but duplicates. A remap UI should call `validate` first.

### 7.9 What we deliberately won't build
`x3ui-button`/`x3ui-input` wrappers (they break forms, labels and focus; use native + a role class) · a layout or grid system and utility classes (apps own layout; Refactoring UI: grids are a tool, not a religion) · data tables · a router · form state or validation libraries · date pickers (native `<input type=date>` until proven insufficient) · a rich-text editor · carousels (a `scroller` with snap is enough) · charts (ramps are exposed for them) · an icon font · a CSS-in-JS runtime · a theme-editor UI (a seed picker in the docs only) · a FAB · a nav-rail element (it is a recipe: the same `<nav>` and a media query) · splash or onboarding frameworks (nook's guide covers it).

### 7.10 Docs and tests
Each element gets a deck card with a `<deck-demo>` (§10). Tests use Playwright like nook. The reviewer's scripts plus mine (`screens-test.mjs`) are the seed suite: placement at all viewport edges (15/15), sheet vs popover by width, a random-seed contrast property test on emitted strings, idempotence and two copies, the iframe install, no-JS SSR, the cascade with layered app CSS, forced colors and reduced motion. Still to add: **every demo re-run mounted inside a shadow root** (the donki case).

### 7.11 dodo, honestly
The first wave is plain custom elements. They are slot-based wrappers around native behaviour, with almost no internal rendering; dodo's guide itself says leaf primitives are a poor fit. dodo fits the *data-driven* lists that come next: `x3ui-listbox` (virtualised options), chapter and command lists, and nook's palette. That is where keyed reconcile and focus preservation pay. Every element's contract is attributes, properties and events, so any dodo version can drive any element.

---

### 7.8a Components round (2026-12-01): changes to `ui.keys`, a new `ui.context`, layer flags

Made by the components architect (`concepts/components/CONCEPT.md` §11, §15). Prototype source: `scratch/ds/x3ui.proto.src.js`.

- **`ui.context` (new, core):**
  - `define(id, {label, not})`, `track(el, name, {focus, visible})` → disposer, `set(id, bool)`, `has`, `matches(when)`, `specificity(when)`, `label(term)`, `active()`, `target(name)`.
  - Focus comes from one capture `focusin`/`focusout` pair plus `composedPath()`, so it works in shadow roots. Visibility uses one `IntersectionObserver` per tracked element. There are no global observers.
  - Focus inside a layer pushed with `{surface: true}` doesn't count, so a palette sees the app's context.
- **`ui.keys`:**
  - `bind({when, enabled})`: `when` = context tags (`'a !b'`, an array, or a function). The **most specific live binding wins**: each term weighs focus 4, manual 2, visible 1 (a negation weighs like its term), then `priority`, then recency.
  - **One key-identity rule** shared by matcher, recorder and display: digits by code; printable ASCII `e.key`, even with Alt; named keys; otherwise the layout map, else the US character for the code. Exposed as `identify(e)` and `keyOf(e)`.
  - `format(combo, {t})` translates word forms only (Ctrl, Shift, Space, Esc, then; never Apple glyphs), and no longer re-maps letters.
  - `candidates({mods | prefix, inField})` returns live winners only. `cancel()` and `pending`. `keysOf(id)`.
  - `validate()` adds reason `'context'`: the same key in another context is allowed.
  - **Fixed:** `sequenceTimeout: Infinity` fired immediately.
  - A pending sequence ends on pointerdown, focusin and blur, and never continues inside an editable.
  - ⌥/dead-key chords match on Mac.
  - Context changes fire a `live` event (not `change`).
- **`ui.layers`:**
  - `push(el, {surface})` and `isSurface(node)`.
  - `change` now also fires for a plain `dialog.showModal()` (dialog `toggle` plus a focusin signature check).
- **Boundary (maintainer):**
  - **Toast and toolbar become compositions** (`@3sln/ui/toast`, `@3sln/ui/toolbar`); `install()` no longer registers them. The prototype still does, pending a physical move.
  - Core also gains `ui.commands`, `ui.i18n` and `ui.gesture` (prototyped in the components proto).
  - Core budget: ≤ 30 KB min+gz, measured at 32.2 KB in proto form (components CONCEPT §2.3).

## 8. Seams left for the nook redesign

| Nook needs | @3sln/ui provides |
|---|---|
| **One shared instance** with the app | D16: nook imports `@3sln/ui` and calls `install(document)`. It gets the app's package (same registry, sprite, sheets, `ui.keys`), so nook's palette lists the app's shortcuts. Nook must never bundle its own copy; if it does, it delegates anyway. |
| Top layer, so a host `<dialog>` can't cover nook | Nook's strip and overlay are `popover="manual"` hosts registered with `ui.layers.push(el, {passive: true})` for the always-present strip. Open panels are non-passive. The layer order is the open order |
| **Behaviour under an app modal** (ruling) | A modal makes nook's top-layer surfaces inert, and a palette over a confirm is a footgun. So **nook suspends**: when `ui.layers.modal` is true and the top modal isn't nook's own, nook hides its handle and strip, closes its open surfaces, and listens only for `Esc`. It resumes on the next `layers` `change` with no app modal. |
| Non-modal nook surfaces must not block app keys | `passive` layers don't block. Only modal or non-passive layers pause app bindings, and only while open |
| Anchored panels that stay in view while the keyboard is up | `ui.place(el, anchor, {placement})` against `visualViewport`, `--x3-keyboard-inset` (pinch-zoom-safe) |
| One keymap for app + nook, remappable, sequence candidates | `ui.keys`: `list()`, `validate()`, `remap()`, `configure({sequenceTimeout})`, `priority`, `format()`, `pending` (`candidates` / `deadEnd`). Nook owns the *UI* and persistence; ui owns matching and guards |
| Nook's own glyphs (the mark) | `X3UI.defineIcon('nook', …)`. `<x3ui-icon>` works at any shadow depth |
| Theming without `--nook-*` hand-mapping | Nook reads `--x3-*` directly (accent, surface-float, fg, line, radius-float, elevation-float, durations). Its own knobs become `--x3ui-nook-*`. Nook never themes: it inherits whatever theme sheet the app adopted. If nook ships as an element of this family, the name is `x3ui-nook` (D1), unless it is declared family-level |
| Reserving space for the strip | Nook writes **`--x3-overlay-inset-bottom`** (a generic token: no product name in the family layer). The app writes `--x3-app-inset-bottom`. Toasts and sheets use `--x3-reserve-bottom` (the sum), so two writers never clobber each other |
| Motion that respects reduced motion | `ui.motion` (WAAPI keyframes + token timing, reduced-motion aware), the same motions as `@keyframes x3-<name>` in `ui.css.anim`, and `defineMotion()` for nook's own |
| Sheets on phones | `presentation="sheet"` behaviour (grip, scrim, safe areas). The swipe-strip gestures stay nook's |
| "Is a modal open?" | `ui.layers.modal` / `topModal` / `blocking`. Replaces plume's `nookBlocked` and donki's `dialogOpen()` flags |

Component-authoring rule for nook too: **hosts position, inner parts paint** (§5.3 gotcha).

**Upcoming, not designed here:** nook and the storia player move into this repo as *composite components*, and nook is being split into reusable parts (command registry + palette, keymap registry + editor, omni search). Another designer owns that. This concept commits to keeping their seams stable: `ui.keys` (bind/list/validate/remap/configure/format, `pending`), `ui.layers` (push/remove/modal/blocking/contains), `ui.place`, `ui.motion`, `ui.icons` (sets, `defineIcon`) and the `--x3-*` tokens. Any change to these goes through a SUMMARY "renamed/removed" entry.

---

## 9. Migration sketch (no back-compat; re-baseline)

**Storia** (SSR + light DOM, publisher themes)
- `pages.js tokens()/baseStyle()` → `ssr.head()` + `<style>${themeCss({seeds: {bg, accent}})}</style>` from `@3sln/ui/theme` (same two inputs, now with contrast guarantees). The console wizard shows `deriveTheme(...).report.warnings` (snapped ground, failing overrides) before publishing. Adaptive site pages use the defaults: no theme style at all.
- `primitives.css`, `player.css` and `console.css` tokens are deleted. Components use `--x3-*`. The legacy `--card/--border/--radius` aliases are deleted.
- `src/shared/icons.js` → `ssr.iconSvg` (worker, epub chrome) + `<x3ui-icon>` (client).
- `.modal`/`.sheet` → `x3ui-dialog`. The chapters sheet → `x3ui-popover` (auto). The genre-pop → `x3ui-menu`/listbox. The toast → `ui.toast`.
- `player/main.js` keydown switch → `ui.keys.bind` × 7. The z-index ladder disappears.
- Discover cards → one `<style>` of `themeCss(seeds, '[data-publisher=…]')` rules. Reader sepia/night → theme sheets generated from seed presets (static, at build time).

**Tomo** (light DOM, warm palette, theme toggle)
- `app.css` tokens (and the duplicated dark block) → `install(document)` + a build-time `tomo.css` from `themeCss({seeds: schemesFor('#c8581f')})` + `--x3-font-display: "Iowan Old Style", var(--x3-font-serif)`. The theme toggle sets `color-scheme` on `<html>`; `public/theme.js` → `ssr.prepaint('tomo:scheme')`.
- `.btn/.icon-btn/.pill/.chip/.seg` → native + `.x3-*` role classes / `aria-pressed` recipes. `<details class=menu>` → `x3ui-menu`. `collectionDialog` → `x3ui-dialog`. The toast → `ui.toast`, with `--x3-app-inset-bottom = dock height`.
- The icons copy → `<x3ui-icon>`. The rail↔tab bar recipe matches §3 (899px → 64rem).
- `<storia-player>` reads `--x3-*`, so tomo's theme flows in without `--storia-*` mapping.

**Donki** (shadow DOM everywhere, dodo 0.0.10, dark-first)
- `index.css` tokens and `site.css` duplicates → `install(document)` + one build-time `donki.css` (`themeCss({seeds: schemesFor('#3b82f6')})`), shared by the app and the marketing site (`ssr.head()` at build time).
- `baseSheet` (~270 lines) → `root.adoptedStyleSheets = [ui.css.norm, ui.css.base, viewSheet]` in each cerp element (`ui.css.anim` too, only in views whose CSS names `x3-*` animations). `scoped({styleSheets:[ui.css.norm, ui.css.base, styles]})` for dodo 0.0.10 views; rating/reveal animations via `ui.motion`.
- `overlay.js` → `x3ui-dialog` + `ui.confirm/prompt/choose` + `ui.toast` (keeping its best ideas: danger dialogs focus Cancel, deep focus restore). The deckView modal is deleted.
- Study keys → `ui.keys` (Space/Enter, 1–4, 1–9 with `when`; digits match by `e.code`, so they work on AZERTY). The `dialogOpen()` flag → `ui.layers.modal`. mdEditor toolbar → `x3ui-toolbar`.
- `icons.js` (Rounded paths, written to avoid cross-root `<use>`) is retired by `<x3ui-icon>`, which solves the same problem.

**Plume Studio** (light only, dense, nook)
- `theme.js` palette + `--st-*`/`--ap-*` aliases + ~70 off-token hexes → `install(document)` + a build-time `plume.css` (`themeCss({seeds: {light: {bg: '#fffdf9', accent: '#a34a37'}, dark: {bg: '#1d1a17', accent: '#e08a6f'}}})`, §4.6) + `--x3-density: -1` on the workbench. Dark mode follows once the hexes are gone. That is *not free*: it means replacing the literals with semantic tokens (an audit script can enforce it), and moving canvas meters and waveforms to `ui.color()` + the `theme` event.
- Two button systems (`.st-button--*`, `.ap-btn`) → the `.x3-*` role classes. `!important` × 20 goes, thanks to layers.
- `toggleRecordActions` placement → `ui.place`. `.st-menu` → `x3ui-menu`. The `.st-overlay/.st-dialog` branches → `x3ui-dialog`, with the focus-guard sentinels and inert handling deleted. Keyboard-aware variants → `--x3-keyboard-inset`.
- `shortcuts()` + the hand-written shortcut modal → `ui.keys` + a generated help sheet. Produce/Write toolbars → `x3ui-toolbar` with priorities (the 45-button audit).
- `installIconSprite` per root + `studioIcon` → `<x3ui-icon>`. The unicode glyphs go.

Order: tokens + install + icons (all apps) → layers/popover/menu/dialog/toast → keys (with nook) → toolbar/listbox. Each step deletes code in every app.

---

## 10. Docs as deck cards

`ui/deck/` (vite + `@3sln/deck`), cards flat by topic: `introduction`, `principles` (ladder, do/don't), `mobile-desktop`, `tokens/{colour,type,space,radius,elevation,motion,density}`, `install`, `ssr`, `icons`, and one card per element and utility, each with a `<deck-demo>` whose driver exposes properties (placement, presentation, density, seeds). The three prototypes here become the seed demos. `tokens.html`'s seed picker becomes the `tokens/colour` demo.

---

## 11. Decisions and remaining questions

### 11.1 Decided by the maintainer (2026-12-01)

| # | Question | Decision |
|---|---|---|
| Q1 | Lucide vs Material Symbols Rounded | **Both, as sets** (§6.1): Lucide is the built-in default, always last in the chain; Material Rounded is an optional set entry |
| Q2 | Links everywhere, or only in prose? | **Classes**: links are styled only inside `.x3-prose`, and standalone text links use `.x3-link`. Every styling hook is a class (§7.7) |
| Q3 | Drop the 3:1 text tier? | **Evaluated, then kept as a deliberate tertiary tier** (§4.3.1): 3:1 on every surface, auto-raised by `prefers-contrast: more` and `--x3-contrast`. Main/secondary keep the solver floors |
| Q4 | Mid-tone publisher grounds | **Snap** to a clean tone, with both alternatives reported |
| Q5 | Density, shape, roundness | **Approved**: comfortable 40px default, compact for plume, 8px control radius, pills only for chips/tags/toasts, a roundness knob |
| — | Default theme | **Shared terracotta default**, plus small per-app adjustment sheets (§4.7) |
| — | Theme generator | Stays the subpath `@3sln/ui/theme` |
| — | Agreed defaults | Prefixes (`x3ui-` elements/events, `--x3-` tokens); WCAG floors used by the solver only where kept (fg, muted, accents, status); no web font; `light-dark()` baseline; ui owns key matching/data, nook owns its UI; register all elements on install; sharded icons; no theme CLI (yet); no util sheet |

### 11.2 Still open

| # | Question | Recommendation |
|---|---|---|
| Q6 | Nook under an app modal: suspended or usable? | Suspend (handle hidden, only Esc). §8; the nook designer owns the final behaviour |
| Q9 | APCA alongside WCAG 2 in the report? | An advisory APCA column later; the solver stays on WCAG 2 ratios |
| Q11 | `light-dark()` fallback for storia's public pages on old Safari? | An optional `@supports not (color: light-dark(red,red))` light block in `ssr.styleText` (~1KB) |
| Q17 | Icon shard granularity for app packs | Per group of 10–25; nook's icons as one shard, preloaded when its handle first renders |

---

## 12. Known gaps in the prototype (so critics don't have to find them)

- Menus have no submenus. `ui.prompt`/`ui.choose` aren't implemented. The toolbar moves focus with arrows but doesn't yet do single-tab-stop roving tabindex.
- Placement is RTL-aware for alignment, but has no logical *sides* (`inline-start`).
- The sheet drag-to-dismiss is grip-only (no fling from the content area). There is no exit animation for top-layer elements (that needs `overlay`/`allow-discrete`, which is Chromium-first).
- The theme `report` checks colour tokens only; ramps (for charts) are not contrast-checked.
- `--x3-keyboard-inset` uses `visualViewport` gated on scale ≈ 1. `navigator.virtualKeyboard` (with `overlaysContent`) is the better source where it exists, and is not used yet.
- The Playwright suite has not yet been re-run with every demo mounted inside a shadow root. The shadow-root menu and toolbar cases from the review do pass.
- **Engines.** The full suite runs in headless **Chromium**: the reviewer's `t1`/`t2`/`t3`/`shots` (patched copies in `scratch/ds/review-v2/`, which only swap `x.shadowRoot.querySelector('dialog')` for the new `x.dialog` getter) plus my `screens-test.mjs`. **Firefox** passes all 26 `install.html` checks and the `light-dark()` subtree flip. **WebKit is unverified**: the local Playwright WebKit build is mismatched (`Unknown setting: PushAPIEnabled`). Check Safari first for `cap` units, popover `::backdrop`, `vector-effect`, `light-dark()` and `position-area`.

---

## 13. Review response

Source: `.claude/coord/review/ds-review.md` (plus the seam rulings in §3 of that review). **Fixed** = behaviour changed and re-verified with the reviewer's own repro. **Changed** = a design decision moved. **Declined** = kept, with the reason.

### 13.1 Prototype bugs

| # | Item | Status | Evidence / note |
|---|---|---|---|
| B1 | `ui.layers.depth` always 0 | **Fixed** | Getters are defined with `defineProperties`, and layers are computed (D17). `t3`: depth 1 while the dialog is open; `shots`: an app key doesn't fire while a menu is open |
| B2 | Layered app CSS loses; SSR → hydrate flips | **Fixed** | Order pinned as the first `<style>` in `<head>`. `layered.html`: 20px / 30px after install; `ssr.html`: 20px → 20px |
| B3 | `form method=dialog` can't close `x3ui-dialog` | **Fixed / changed** | The dialog is now light-DOM native (§7.3). `returnValue` is "yes" |
| B4 | Toast action inert under a modal | **Fixed** | The region mounts inside the topmost modal. Undo runs on click |
| B5 / B5b | Shadow-root menu roving and `popovertarget` anchoring | **Fixed** | Tree-scoped `activeElement`, `composedPath()` invoker, `getRootNode()` lookup. The menu sits under its invoker; focus goes Alpha → Beta → Gamma, and copy → share → delete in the toolbar |
| B6 | `place()` overrides the CSS max | **Fixed** | Caps go through custom properties: 351px ≤ 22rem |
| B7 | Anchor scrolled out, menu pinned | **Fixed** | The menu closes when the anchor leaves its clip (`menuStillOpen: false`) |
| B8 | rAF race throws after hide | **Fixed** | The rAF is cancelled on close and `place()` guards a null or detached anchor. No errors in `t2` |
| B9 | Keyboard inset at pinch zoom | **Fixed** | Only updated at scale ≈ 1: 0px at 2× zoom |
| B10 | `a[data-variant=primary]` renders secondary | **Fixed** | `:is(button,a)` everywhere; the anchor's background is the accent |
| B11 | Two copies → 2 sprites, 8 sheets, 2 registries | **Fixed** | D16: same API, same package, 1 sprite, 4 sheets, 1 run |
| B12 | Key glyph order, `formatAria`, Shift+Space, ⌥M, ⌥1, Cyrillic, prefix shadowing, dead ends | **Fixed** | `⇧⌘P`, `⌃K`; Shift+Space doesn't fire Space; ⌥M, ⌥1 and Cyrillic ⌘K match; `g e` runs nothing. `g` vs `g h` is now refused by `validate()` and warned by `bind()`. At runtime the single still wins, as VS Code does |
| B13 | Emitted values below floors | **Fixed** | Solved on emitted strings with a margin. 400 random pairs: 0 failures; 2000-pair worst case: all floors met |
| B14 | Contrast only against bg | **Fixed / changed** | Solved against bg, surface-1…3 and float. Muted on surface-3 is 4.54 light / 4.55 dark |
| B15 | 3:1 tier used for real text | **Fixed, then revised by the maintainer** (§4.3.1: kept for redundant/ordinal text only) | Text moved to `fg-muted`, including menu group headers; `fg-subtle` is non-text only (Q3) |
| B16 | No graphic-accent check (yellow scrubber vanishes) | **Fixed** | `--x3-accent-graphic` ≥ 3:1 on every surface, plus a `fillVsGround` warning |
| B17 | No-JS overlays at (0,0) | **Fixed + claim corrected** | Preflight keeps `margin:auto` (centred), and `data-x3-anchor` uses CSS anchor positioning where supported. The reviewer's (0,0) reading for the popover in `t1` comes from opening a modal right after it, which closes `auto` popovers; shown alone, it centres |
| B18 | Phone frames overflow | **Fixed** | `minmax(0,1fr)` tracks: all four frames are 370/370 |
| B19 | Forced colors | **Fixed** | A forced-colors block in base and every component sheet (`forced-*.png` in `review-v2/`) |
| B20 | Fields 100% wide | **Fixed** | Intrinsic width with `max-inline-size:100%`: select 74px, number 201px |
| B21 | contextMenu listeners and no disposer; iOS callout; scrim drag-close; applyTheme/themeStyle mismatch; icon double render | **Fixed** | Disposer and `for` delegation, `[data-x3-context]` callout off, long-press click suppression, pointerdown-and-click scrim rule, one shared theme string, render-once by key |

### 13.2 Decisions and asks

| Item | Status | Note |
|---|---|---|
| D2 solve per surface, margin, graphic token, `prefers-contrast` | **Changed** | §4.3 |
| D3 JS accessor | **Changed** | `ui.color()` + a `theme` event (system changes, `<html>` style changes) |
| D5 pin layer order | **Changed** | `<style data-x3ui-order>`, `ssr.head()` / `ssr.orderStyle()` |
| D6 native dialogs | **Changed** | §7.3. `x3ui-dialog` keeps its name and `show()`/`close()`; its shadow `part="dialog"` is gone (use the `.dialog` getter) |
| D7 links, fields | **Changed** | Q2 default: prose and `data-variant=link`; intrinsic field width |
| D8 inert under modal | **Changed** | Toasts mount in the modal; nook suspends (§8) |
| D9 placement upgrade + CSS anchor for no-JS | **Changed** | `hide`, ResizeObserver, RTL alignment, CSS max; `data-x3-anchor`. JS stays for point anchors and the keyboard case |
| D10 per-event tooltip gating, `any-pointer` kbd hints | **Changed** | §7.4, base CSS |
| D11 `icons.define`, unknown-key warning, render once | **Changed** | `defineIcon()` |
| D13 hoverable `hint` tooltip | **Changed** | 1.4.13 |
| D14 `data-x3-input=mouse` resets `--x3-hit` | **Superseded** | `data-x3-input` removed; `--x3-hit` follows pointer media only |
| Single instance per window | **Changed** | D16 |
| `ui.layers` computed + `modal` | **Changed** | D17 |
| `ui.keys` matching per ruling, dead ends swallow plain / pass modified | **Adopted** | §7.8 |
| `validate()`, `priority`, configurable timeout | **Adopted** | §7.8 |
| Per-layer `modal` flag | **Adopted** | Plus `passive` for persistent chrome, so nook's strip never blocks app keys |
| `--x3-nook-reserve` | **Adopted as adjusted** | Generic `--x3-overlay-inset-bottom` + `--x3-reserve-bottom` |
| Nook under app modal | **Adopted** | Suspend (§8, Q6 still open as taste) |
| Nook + app share one instance | **Adopted** | D16 |
| Toasts: action timing, live-region timing, region closes when empty | **Fixed** | 10s with action, paused on hover/focus; insert a frame after show; closes when empty |
| Preflight lists / prose recipe | **Changed** | `[data-x3-prose]` recipe; the list-semantics caveat is documented in `norm` (renamed from preflight) |
| *(maintainer, after review)* Drop `ui.adopt`, `ui.sheets`, `sheetsForShadow` | **Changed** | Sheets exposed as `ui.css.{norm, base, anim, …components}`. Shadow roots select them explicitly, x3 first. Every sheet carries the full layer order. Layers renamed `x3.preflight` → `x3.norm` |
| CSP nonce, seeds hand-off on hydration | **Fixed, then simplified** | `ssr.head({nonce})`, `install({nonce})`. The seeds hand-off is gone with the theming SDK: the SSR styles simply stay |
| *(maintainer)* No theming SDK | **Changed** | `setTheme`/`applyTheme`/`setScheme`/`setDensity`/`setContrast`/`configure`, the theme install options and `ssr.themeStyle` are removed. A theme is a stylesheet (`themeCss`); scheme, density and contrast are attributes (D18) |
| *(maintainer)* Theme generator as its own module | **Changed** | `@3sln/ui/theme` (§4.6): pure, DOM-free (`deriveTheme({seeds, overrides, contrast})`, `themeCss(input, selector)`, `ramp`, `schemesFor`). Overrides re-validated and flagged. The runtime ships precomputed defaults and never imports it (D19). Static generation proven under Bun and Node |
| *(maintainer)* Motion through the JS SDK | **Changed** | `ui.motion` (WAAPI keyframes + token timing + dodo `spec()`), compiled into `ui.css.anim` as `@keyframes x3-<name>`; `defineMotion()` updates both live; reduced-motion variants on both sides; overlays use transitions (D20) |
| *(maintainer)* Classes over data attributes | **Changed** | One `x3-` class per role; the hook audit is in §7.7; `data-x3-input` removed; popover state → custom states |
| *(maintainer)* Lower-contrast text tier | **Evaluated → kept** | §4.3.1: what the apps use, A/B screenshots, the 3:1 rationale, auto-raised under more contrast |
| *(maintainer)* Default theme + app sheets | **Changed** | §4.7, `themes/*.css`, `themeCss({diff})` |
| *(maintainer)* Properties, not attributes | **Changed** | `data-x3-scheme/density/contrast` → native `color-scheme`, registered `--x3-density`, `--x3-contrast` (D21). Duplicated scope rules removed from `base`. Verified at shadow depth |
| *(maintainer)* Themable icon sets | **Changed** | D23, §6.1. `registerSet` (lazy manifests + metrics), `--x3-icons` chain with per-key fallthrough to Lucide, `refresh()`, shared layer vocabulary, explicit SSR chain, pins via a per-icon vendor catalogue, and the `LICENSES/` plan |
| *(maintainer)* Sharded icons | **Changed** | D22, §6.1. Core + manifest, group shards, `preload()`, `:state(pending/error)`, `x3ui-icon-error`, retry, `defineIcon` wins |
| *(maintainer)* Tokens hidden; `ui.sheet` | **Changed** | `ui.css` exposes `norm, base, anim, …components` (no `tokens`). The tagged template moved from `ui.css` to `ui.sheet` |
| Prebuilt default theme | **Changed (memo)** | Derivation is memoised per seed set; a build-time string is an implementation detail for the real package |
| Toolbar mirrors only buttons | **Changed (scoped)** | Non-buttons pinned; toggles mirrored as `menuitemcheckbox` |
| Grip dismiss ignores reduced motion | **Fixed** | Distance scaled by `--x3-motion-scale`, plus a fade |
| Runtime services as install side effects | **Declined (documented)** | Keys, tooltips and the viewport writer are what make one shared instance useful. Documented in §5.2; lazy attach is a production detail |
| Toast region "never closes" vs live-region pre-existence | **Changed** | It closes when empty; the next message is inserted a frame after re-show |
| Re-run the whole suite inside a shadow root | **Not yet** | Listed in §12 |

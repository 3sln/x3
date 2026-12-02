# @3sln/ui design-system concept: independent review

Reviewer: skeptical outside read, 2026-12-01. Inputs: `concepts/design-system/*`, `requirements.md`, `research/apps.md`, Refactoring UI notes, `concepts/nook/CONCEPT.md` §5/§9/§11.
Evidence: scripts and screenshots in `.claude/coord/scratch/ds-review/` (`t1.mjs` behaviour/colour, `t2.mjs` contrast worst cases plus a rAF race, `t3.mjs` layers, `shots.mjs` dark/forced-colors/stress screenshots). All runs used headless Chromium from `nook/node_modules`.

**Bottom line.** The architecture is good: derived semantic colour, `light-dark()`, native top layer, one install factory, hosts position and parts paint, a disclosure ladder, and a key registry as the nook seam. Most big calls should stand. The prototype is less finished than §12 says. Three seams that the concept presents as solved are broken in code:
- `ui.layers.depth` is always 0.
- Layered app CSS loses to the x3 layers, and SSR hydration flips the cascade.
- The "contrast is solved" guarantee holds only against `--x3-bg`. It fails on the surfaces where text actually sits, and the prototypes use a 3:1 text tier for real information.

None of these needs a redesign. All of them need fixing before any app migrates.

---

## 1. Verdict per decision

| # | Decision | Verdict | Reason |
|---|---|---|---|
| D1 | `x3ui-` elements, `--x3-` tokens, `--x3ui-<el>-*` knobs | **Keep** | The ownership split is real (nook and storia-player read tokens without importing elements). |
| D2 | Colour derived from two seeds, solved for contrast | **Keep, adjust** | The method is right; it reinvents Adobe Leonardo, which is a good thing. But it solves only against `bg` (see B14/B15), the emitted strings round below the floors (B13), and there is no non-text accent check (B16). Solve each token against the worst surface it is used on, and solve with a margin. |
| D3 | One `light-dark()` block; colour tokens unregistered | **Keep, add a JS accessor** | Correct, and the subtree flip works. But `getComputedStyle(...).getPropertyValue('--x3-fg')` returns the raw `light-dark(oklch(...),oklch(...))` string, so canvas meters and waveforms (plume, tomo, storia player) can't use tokens. Add `ui.color(name, el)`, which resolves through a probe element's computed `color`. |
| D4 | Ramps not emitted | **Keep** | It is a minimal contract. Charts get ramps from JS. |
| D5 | Every sheet in `@layer x3.*` | **Adjust (correctness)** | This only beats *unlayered* app CSS. Layer order is set by first declaration, and adopted sheets come after `<style>`, so any *layered* app CSS (Tailwind v4, or `@layer app`) now loses to `x3.preflight`. Repro B2: padding goes from 20px to 0, h2 from 30px to 16px. In SSR the `<style data-x3ui>` comes first, so app layers win. Hydration then swaps to adopted sheets and the cascade flips. The order must be pinned (§4, change 1). |
| D6 | Native first, no button/input wrappers | **Keep** | This is right versus Shoelace/Web Awesome, which had to rebuild form association. But the shadow-DOM `x3ui-dialog` itself breaks native behaviour: a slotted `<form method=dialog>` can't close it (B3). Be native-first for dialogs too (change 7). |
| D7 | Buttons opt in with `data-variant`; fields styled by default | **Keep, fix** | `a[data-variant=primary|quiet|danger]` falls through to secondary styling (B10). Storia's SSR CTAs are anchors. Fields default to `inline-size:100%` (B20), which stretches selects and number inputs inside plume toolbars. Drop the width. Links are the odd one out: they are styled opt-*out* (accent and underline on every `<a>`, including whole-card links). See Q2. |
| D8 | Top layer for all overlays | **Keep, with a caveat** | The paint order is right. But a modal `<dialog>` makes every other top-layer element **inert**. Toast actions can't be clicked while a modal is open (B4), and the same will apply to nook surfaces. The concept says the top layer is *required for coexisting with dialogs*. That is true for paint order, false for interaction. See the seam ruling. |
| D9 | JS placement now, anchor positioning later | **Adjust** | `place()` held up at every viewport edge (15/15 placements stayed inside the viewport with no anchor overlap). It lacks Floating UI's `hide` (B7: anchor scrolled out of its container, menu stays pinned at the top), a `size` that respects CSS max (B6), `autoUpdate` on content resize, RTL, and correct keyboard-inset under zoom (B9). Use CSS anchor positioning as progressive enhancement for `popovertarget` popovers *now*. It is the only way storia's no-JS popovers get anchored at all. Keep JS for point anchors (context menus) and the keyboard case. |
| D10 | Presentation follows width; affordances follow input | **Keep, refine** | Gating tooltips and kbd hints on `pointer:coarse` is wrong for iPad with trackpad or Magic Keyboard, and for Surface. Gate tooltips per event (`pointerType`, which the code already checks) and kbd hints on `any-hover`/`any-pointer:fine`. |
| D11 | Lucide, semantic keys, non-scaling 1.5px strokes, per-icon shadow root | **Keep** | Measured cost is acceptable: 500 icons take 12ms versus 7ms for inline SVG, and 2000 take 43ms versus 22ms, with about 27% more nodes. Layers and fill as data is a good idea. Missing: `ui.icons.define()` (nook, donki grades, storia brand), a dev warning for unknown keys (§6 says it warns; the code doesn't), and no re-clone on reconnect when the key is unchanged. |
| D12 | Disclosure ladder L0–L5, two doors | **Keep** | This is the best part of the concept, and it is testable. |
| D13 | Tooltips derived from `aria-label` + `aria-keyshortcuts` | **Keep, fix a11y** | The tooltip has `pointer-events:none`, so it isn't hoverable, which fails WCAG 1.4.13. Use `popover="hint"` where supported so it never interacts with `auto` stacks. |
| D14 | Hit target ≠ visual size | **Keep** | Note that `data-x3-input=mouse` doesn't reset `--x3-hit` under a coarse primary pointer. |
| D15 | No web font | **Keep** | |
| — | Hosts position, inner parts paint | **Keep** | This is a real cascade rule, correctly found. |
| — | `install()` idempotent per Document (WeakMap) | **Adjust** | It is idempotent only per *module copy*. Two copies (app plus nook, from a bundler or local-dep duplicate) give 2 sprites with duplicate IDs, 8 adopted sheets and two key registries (B11). Nook would not see the app's shortcuts. Key the package on `win[Symbol.for('@3sln/ui')]` with a version check. |
| — | `ui.layers` as the "is a modal open?" seam | **Reject as built** | B1: `Object.assign` copies getter *values*, so `depth` is permanently 0, `top` is null and `all` is `[]`. The `ui.keys` layer guard is dead: app keys fire under open menus and dialogs. The registry also can't see native `<dialog>` or `[popover]` that x3 didn't open. Derive the state from the real top layer and add a `modal` flag. |
| — | `ui.keys` | **Keep the API, rework matching** | See §3 and B12. |
| — | `x3ui-toolbar` priority overflow | **Keep, scope it** | Roving focus inside its overflow menu is broken (B5). It mirrors only buttons: selects and ranges (plume) and `aria-pressed` state are lost. Say so, or mirror toggles as `menuitemcheckbox`. |
| — | `ui.toast` | **Adjust** | Action toasts time out after 4s with no keyboard path (WCAG 2.2.1). They are inert under modals. The live region is shown and filled in the same task (the first message is an SR-miss risk). The region popover never closes. |
| — | SSR helpers (`styleText`, `iconSvg`, `themeStyle`, `prepaint`) | **Keep, fix the hand-off** | (a) Pin the layer order. (b) No-JS `<dialog>`/`[popover]` render at (0,0), because preflight zeroes the UA `margin:auto` (B17). §5.4 claims they are centred. (c) Hydration removes the SSR style and re-derives from `install()` opts, so storia must re-pass publisher seeds, or the theme snaps to the default. Read the seeds from `<style data-x3ui data-seeds>`. (d) Support a CSP nonce for the style and the prepaint script. (e) `applyTheme` sets `background`/`color` but `themeStyle` doesn't, so the SSR and client-rendered cards differ. |
| — | Preflight (Tailwind-like) | **Keep, patch** | Restore `margin:auto` on `dialog` and `[popover]`. `ul,ol{list-style:none}` strips list semantics in Safari/VoiceOver: document `role=list`, as Tailwind does. Resetting headings means apps need a **prose recipe** (`[data-x3-prose]`) for storia descriptions, donki markdown cards and plume manuscript. That is not a utility class, and nothing provides it today. |
| — | `fg-subtle` 3.1:1 "meta" text tier | **Reject as a text token** | Meta text is still text: WCAG 1.4.3 requires 4.5:1. The prototypes use it for playback times, chapter durations, progress %, "Saved", inspector headings and menu group headers (12px uppercase). Radix (step 11) and Primer (`fg.muted`) both keep their lowest *text* tier at ≥ 4.5. Keep `subtle` for placeholders, disabled states and decorative icons only. |
| — | Forced colors | **Missing** | There is no `@media (forced-colors:active)` handling. Menus and popovers lose their only boundary (a box-shadow ring), and pressed chips and the current nav item become indistinguishable (`forced-library.png`). |
| — | Density modes, reduced motion via `--x3-motion-scale` | **Keep** | Verified: with reduced motion, the popover enters with translate 0 and fades. One gap: grip-dismiss still slides (`translate:0 100%` isn't scaled). |

### Deviations from requirements.md
- **Components are custom elements:** toast, confirm, contextMenu, keys and place are JS services, and buttons, fields and chips are CSS recipes. *Justified*: requirement §3 asks for utilities, and wrappers would break forms.
- **"Factory document → styling package":** `install` also installs runtime services (key and tooltip listeners, a viewport writer). Acceptable, but these should be lazy, and their side effects belong in the docs.
- **Docs as deck cards:** planned, not prototyped. That is fine at concept stage.
- **Built on dodo:** deferred to data-driven lists. *Justified.*
- **Sprite map:** installed, but functionally only a clone source. Fine.

---

## 2. Prototype bugs (repro)

Unless noted, each repro is `node .claude/coord/scratch/ds-review/t1.mjs` (output in `t1.json`).

| # | Bug | Repro / evidence |
|---|---|---|
| B1 | `ui.layers.depth` is always 0 (`Object.assign` freezes getters), so the keys layer guard never fires. | `t3.mjs`: `change` fires and depth stays 0 after `x3ui-dialog.show()`. `shots.mjs`: with a menu open, `depth 0` and an app `k` binding fires. |
| B2 | Layered app CSS is overridden by x3 layers after install; SSR→hydrate flips the result. | `layered.html`: `@layer app{.pad{padding:20px}}` gives 20px before install and 0px after. h2 goes 30→16px. `ssr.html`: 20px under SSR, 0px after `install()`. |
| B3 | `<form method=dialog>` slotted into `x3ui-dialog` doesn't close it. | `dialog.formMethodDialogClosed: false`. |
| B4 | A toast action can't be clicked while a modal is open (inert top layer). | `toastInModal`: the hit-test lands on `X3UI-TOASTS`, but Undo never runs. |
| B5 | Menu roving focus is broken in any shadow root, including x3ui-toolbar's own ⋯ menu (`ownerDocument.activeElement` is the host). | `shadow/toolbar.focusSeqAfterDownDown`: `[Alpha, Alpha, Alpha]`, `[copy, copy, copy]`. |
| B5b | `popovertarget` inside a shadow root opens unanchored at (0,1). `lastInvoker` uses the retargeted `e.target`, and `ownerDocument.querySelector` can't see into shadow roots. | `shadow.menuAt [0,1]` vs invoker `[300,280]`. |
| B6 | `place()` writes inline `max-inline-size: vw-16px`, overriding the 22rem cap. | `longMenu.width: 982`. |
| B7 | If the anchor scrolls out of its container, the menu stays open, pinned at the viewport top. | `scrollAway`: anchor top −549, menu top 8. |
| B8 | rAF race: a pending reposition runs after hide, and `place()` throws on a null anchor. | `t2.mjs`: `TypeError … reading 'x' at place (x3ui.proto.js:544)`. |
| B9 | `--x3-keyboard-inset` reads 350px at pinch-zoom 2× with no keyboard, so sheets and toasts jump. | CDP `setPageScaleFactor 2` gives `kbInset 350px`. Gate on `vv.scale≈1` or use `navigator.virtualKeyboard`. |
| B10 | `a[data-variant=primary]` renders as secondary (rules are `button[...]` only). | `anchorPrimary.a.bg = surface-2`. |
| B11 | Two library copies give duplicate sprites and IDs, 8 sheets and split registries. | `twoCopies`. |
| B12 | Keys: `format('Mod+Shift+P')` gives `⌘⇧P` (Apple order is ⌃⌥⇧⌘, so `⇧⌘P`). `formatAria('Control+K')` gives `⌘K` on Mac. Shift+Space fires the Space binding. ⌥M and ⌥1 never match on Mac. Mod+K never matches on a Cyrillic layout. `g` silently shadows `g h`. Dead end `g e` runs `e`. | `keys` block. |
| B13 | Emitted (rounded) tokens fall below the floors: line-strong and focus at 2.988 (floor 3), accent-text, soft-ink and accent-ink at 4.48 (floor 4.5). | `t2.mjs`, 2000 seeded random pairs. Solve with ε or round away from the ground. |
| B14 | Contrast is solved only against `bg`. Default light: muted on surface-2 is 4.22, on surface-3 3.76, accent-text on surface-2 3.85. Default dark: muted on surface-float (menus) is 4.29, subtle on float 2.67. Navy publisher: muted on float 3.86. | `colour.*.onSurfaces`. |
| B15 | `fg-subtle` (3.1) carries real text in the prototypes and in `MENU_CSS` group headers. | `screens.html` rules `.times`, `.chapters`, `.row .p`, `.saved`, `.insp h3`, `.crumb span`. |
| B16 | There is no accent-as-graphic check. A pure-yellow accent on white has fill-vs-ground 1.03:1: the scrubber, progress and `accent-color` checkboxes vanish while the report shows all ✓. The same goes for an accent equal to the ground (1.04) and black on black (1.11). | `tok-light-yellow-publisher.png`, `colour.yellow_accent.fillVsGround`. |
| B17 | Without JS, a native `<dialog>`/`[popover]` renders at (0,0), not centred (preflight `margin:0`). | `ssr.native`, `ssr-native-overlays.png`. |
| B18 | Phone frames overflow horizontally: player 402px in a 370px viewport, editor 378px. The ⋯ button, the cover edge and "−22:51" are clipped. | `shots.mjs phoneOverflow`; visible in the existing `screens-player-rest.png`. |
| B19 | Forced colors: popovers and menus have no boundary, and pressed and current states disappear. | `forced-library.png`. |
| B20 | Fields `inline-size:100%`: a `<select>` and an `<input type=number>` in a 600px flex row become 271px each. | `fields`. |
| B21 | Code-read only, not run: `contextMenu` returns no disposer and attaches 4 listeners per target (500 rows means 2000 listeners). Long-press doesn't set `-webkit-touch-callout:none`, so the iOS callout and selection race the menu. The dialog scrim closes on a text-selection drag that ends outside. `applyTheme` and `themeStyle` disagree on background. `x3ui-icon` renders twice on parse. | `x3ui.proto.js` 869–890, 1078–1094. |

---

## 3. Ruling on the nook ↔ DS seam disagreements

**Key matching (nook is right, and should go further).** Most layout-robust keymaps (w3c-keyname/ProseMirror, VS Code) work the same way. The rule:
- **Letters:** match by `e.key` when it is a single ASCII character and Alt is not held.
- **Fallback to `e.code`:** use it (`KeyX→x`, `DigitN→N`) when Alt is held, or when `e.key` is non-ASCII (Option-mangled `µ`, Cyrillic `л`).
- **Digits:** always match by `e.code`.
- **Symbols:** match by `e.key` and ignore Shift. Shift is *not* ignored for named keys such as Space or Enter (fixes Shift+Space).
- **AltGr:** `getModifierState('AltGraph')`, or Ctrl+Alt on Windows unless the binding says `Ctrl+Alt`, is never a nook Alt.
- **Display:** `navigator.keyboard.getLayoutMap()` where it exists. Apple modifier order is ⌃⌥⇧⌘.

This logic belongs in `ui.keys`, not nook.

**Dead ends (nook is right, with one carve-out).**
- An unmatched *plain* key after a prefix cancels the sequence and **runs nothing**, and the registry emits `pending {deadEnd}` so nook can explain. Re-dispatch is what makes `g e` run Edit. Gmail, GitHub and VS Code chords all swallow.
- An unmatched *modified* chord (`Mod+S`) cancels the sequence and is then processed normally: nobody types `g` then `⌘S` meaning "g-something".
- Navigation keys (Tab, arrows) cancel without `preventDefault`. Escape cancels and is swallowed.

**Other nook asks:**

| Ask | Ruling |
|---|---|
| `validate(id, combo)`: reserved, duplicate, prefix | **Accept, in `ui.keys`.** Remap correctness is registry data. Also warn in dev when `bind()` creates a prefix clash (today `g` silently wins over `g h`). |
| Scope rank for ties | **Accept, as a numeric `priority`** (default 0). Nook maps its `study > card > deck > global` names to numbers. That avoids two precedence mechanisms. |
| Configurable sequence timeout | **Accept**: `ui.keys.configure({sequenceTimeout})`, default 1.5s. Nook may set 2.5s while its overlay is visible. |
| Remaps in memory, nook persists | **Accept** (already the design). |
| `modal` flag per layer | **Accept.** Also fix B1, and count native modals and popovers (capture `toggle`/`close` on the document, or query `:modal` lazily). Non-modal nook surfaces must not block app keys. |
| `popover="manual"` for strip and overlay | **Accept.** The DS should use `hint` for its own tooltip where supported. |
| `ui.icons.define(name, inner, layers?)` | **Accept.** The registry must be module-level so `ssr.iconSvg` sees the same set. |
| `--x3-nook-reserve` | **Adjust.** No product-named token in the family layer. Add a generic `--x3-overlay-inset-bottom` (written by nook or any floating chrome). Toasts and the mini-player sum it with `--x3-app-inset-bottom`. Two writers on one property would clobber each other. |
| New seam nobody raised | Under an app's **modal** dialog, nook's top-layer surfaces are inert (B4 proves it for toasts). Policy: while `:modal` exists outside nook, hide the handle and keep only `Esc`. |
| New seam nobody raised | Nook and the app must share **one** `ui` instance (B11), or nook's palette won't list app shortcuts. |

---

## 4. Top 10 changes, ranked by impact

1. **Pin the cascade layer order.** `ssr.styleText()` and `install()` both emit `<style data-x3ui-order>@layer x3.preflight,x3.tokens,x3.base;</style>` as the first child of `<head>`. It is never removed. Document `@layer x3, app;` for layered apps. Without this, any layered app CSS loses, and storia changes look on hydration (B2).
2. **Make the contrast guarantee true where text lives.**
   - Solve fg and muted against the darkest/lightest of surface-1..3 and float, plus `bg`.
   - Solve with a margin, so emitted strings are ≥ floor.
   - Demote `fg-subtle` to non-text use.
   - Add `--x3-accent-graphic` (≥ 3:1 vs bg and surfaces) for scrubbers, rings and `accent-color`, and report fill-vs-ground.
   - Add a `prefers-contrast: more` derivation (Material 3's contrast levels, at zero design cost).
   - Run a CI property test over random seeds on the *emitted strings* (B13–B16).
3. **Fix and ground `ui.layers`.** Fix the getter bug, add a `modal` flag, and observe native dialogs and popovers. This is the seam keys, nook, plume (`nookBlocked`) and donki (`dialogOpen()`) depend on (B1).
4. **One instance per window.** Use a `Symbol.for('@3sln/ui')` registry with a semver check; on mismatch, warn and reuse. One sprite, one sheet set, one key registry (B11).
5. **Shadow-root correctness pass (donki).**
   - Deep `activeElement` in menu and toolbar.
   - Use `composedPath()[0]` for invoker tracking.
   - Resolve anchors via `getRootNode()`.
   - Run the whole Playwright suite again with every demo mounted inside a shadow root (B5, B5b).
6. **`ui.keys` matching per §3.** `e.code` fallback, AltGr, the Shift rule, glyph order, swallowed dead ends, `validate`, dev warning on prefixes (B12).
7. **Make dialogs native in the light DOM.** Base CSS styles `<dialog>` directly. `x3ui-dialog` (or `ui.dialog(el)`) only enhances an author `<dialog>`: sheet presentation, layers, `closedby="any"` where supported. Then `form method=dialog`, `autofocus` and `returnValue` are native. Toasts mount inside the topmost `:modal` while one is open, and action toasts don't auto-dismiss while they are focused or hovered (B3, B4).
8. **Placement upgrade.**
   - CSS anchor positioning for `popovertarget` popovers. This also gives storia anchored menus with no JS.
   - JS `place()` gains `hide` (close or hide when the anchor leaves its clip), a ResizeObserver, logical/RTL sides and a CSS-respecting max.
   - Keyboard inset ignores pinch zoom.
   - Restore `margin:auto` for no-JS overlays (B6–B9, B17).
9. **Forced-colors and preflight hygiene.**
   - A `forced-colors` block (1px `CanvasText` borders on float surfaces; pressed and current states via `Highlight` or an outline).
   - Fields not 100% wide.
   - `a[data-variant]` variants.
   - Links styled only in prose.
   - A `[data-x3-prose]` recipe (headings, lists, links, measure, `--x3-leading-relaxed`).
   - A hoverable `hint` tooltip, gated per pointer event (B10, B19, B20, D13).
10. **Tokens readable from JS.** `ui.color('--x3-accent', el)` returns a resolved colour for canvas, and a `theme` change event fires. Without this, plume's meters and waveforms and storia's player canvas can't follow dark mode or publisher themes. That makes the "dark mode for free" claim in §9 optimistic.

Smaller items:
- Return disposers from `contextMenu` and support delegation (`{for: '[data-row]'}`).
- Use a prebuilt default-theme string, so `install()` skips derivation (7.4ms on a desktop; about 4× that on low-end Android).
- Fix the horizontal overflow in the phone frames (B18) before the maintainer reviews the screens.

---

## 5. Questions that need the maintainer's taste call

| # | Question | Recommendation |
|---|---|---|
| Q1 | Lucide (stroke, layers, outline→solid) or Material Symbols Rounded (continuity in 3 apps)? | **Lucide.** At 16–20px next to system text, the 1.5px non-scaling stroke looks calmer, and layers and fill as data only work on stroke geometry. Migration is a re-key either way. |
| Q2 | Links: accent and underlined everywhere (current), or only inside prose? | **Prose only** (`[data-x3-prose] a`, plus `a:not([class])` if you want a safety net). It matches the opt-in button philosophy, and storia and tomo are full of whole-card anchors. |
| Q3 | Drop the 3:1 "subtle" text tier, so every secondary text is ≥ 4.5 on every surface? | **Yes.** UI gets slightly less airy (timestamps a touch darker). That is the price of AA, and Radix and Primer pay it too. |
| Q4 | Mid-tone publisher grounds: nudge minimally (today: `#777` becomes a muddy `~#aaa`; see `tok-dark-mid-publisher.png`), or snap to a clean tone? | **Snap** to the nearer clean tone (L ≥ .90 or ≤ .25), show the publisher a before/after, and offer the other direction. Minimal nudges produce exactly the grey Refactoring UI warns about. |
| Q5 | While an app modal is open, is nook suspended (handle hidden, only Esc), or does it remain usable? | **Suspend.** The top layer can't make it interactive anyway without nook mounting inside the dialog, and a palette over a confirm is a footgun. |
| Q6 | Desktop default density, and button shape. | **Agree with the concept:** comfortable 40px default, compact scoped to plume's workbench. Rounded 8px buttons; pills only for chips, tags and toasts. Tomo loses its pill buttons, and that is fine. |

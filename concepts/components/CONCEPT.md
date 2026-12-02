# @3sln/ui composite components: concept

Status: **concept for maintainer review, revision 2** (2026-12-01). Rev 2 answers:
- the independent review (`.claude/coord/review/components-review.md`): bug by bug in §20;
- the maintainer's component-round decisions (`.claude/coord/requirements.md`): no native invokers, contexts and when-clauses;
- the maintainer's directions during this round: i18n on `@3sln/bab`, and a light core with compositions kept separate.

Nothing here is built for real. The architecture was approved in principle. This document is the source for the deck cards (`concepts/` retires after sign-off). Each section says whether it belongs to **core** or a **composition**, so it ports to a card cleanly.

Every decision has a number (**C1…**) and a "would change my mind" line. §17 lists the falsifiable claims; §18 says what checks them. **Decided by default** items (the maintainer may veto any) are listed in §21.

| File | What it proves |
|---|---|
| `x3ui-components.proto.js` | Runtime prototype for every part below. One classic script loaded after `../design-system/x3ui.proto.js`; both open from `file://`. It adds `ui.i18n`, `ui.gesture`, `ui.commands` (core registries, prototyped here), plus the compositions (pick, palette, search, keymap UI, nook, media) and the internal anchors seam. `ui.context` and the new `ui.keys` features are in the DS prototype itself. |
| `palette-standalone.html` | `<x3ui-command>` and JS commands; buttons bound with `ui.commands.bindAll()` (no invokers). A **shadow-root table (focus context)** and a **player (visibility context)** share Space. The palette hides unavailable commands and shows context chips. Undo is gated by a manual context. Registration stacks, `unlisted`, 500 commands ("Show N more"). **i18n: en ⇄ es** with a lazily loaded shipped catalogue, an app override, an app-filled gap and an `onMissing` log. |
| `search-standalone.html` | Source registry; lexical, toy semantic and hybrid RRF engines swapped at runtime. Streaming "server" source, the settle/freeze stability rule, top hit, `>` prefix, queued Enter, recents. **Failure modes:** server down, server hanging (slow, then timeout), model fails to load. No scope chips, so no Tab trap; a live region. |
| `keymap.html` | Hold-Alt / hold-Mod candidates (only **live** chords). Sequence hints that end on click, focus or blur, with no synthetic keys. The editor with **context chips**, one key-identity rule (AZERTY, QWERTZ, Mac ⌥), swap and persistence. **Contexts**: `card.revealed` (manual), a shadow-root deck table (focus) and a pronunciation player (visibility) all on Space. |
| `nook-frame.html` | Desktop Studio-like app: nook on/off with the conventional toolbar as fallback (no remount), toolbar and nook sharing commands, handle **auto / docked / floating**, Alt-hold strip, **takeover scope** (recording), suspension under `ui.confirm` **and a plain `dialog.showModal()`**, toast anchoring by width. |
| `tomo-mobile.html` | Tomo tab bar: off / docked / minimal. A real scrubber and list under the nook (gesture ownership), slide-up-to-scrub with its safeguards, a Settings switch bound to `nook.enabled`, and **`mediaSession()` as the page's one session owner**. |

**Verification** (`sh .claude/coord/scratch/arch/run-all.sh [firefox]`):
- **Chromium: 208/208.** palette 33, search 16, keymap 48 (spoofed Mac + PC), nook-frame 26, tomo 23, and review 62. The review suite holds the reviewer's repros, ported.
- **Firefox: 178/178.** The same suites, except the touch tests, which need Chromium's CDP.
- **DS install checks: 26/26 in Chromium and Firefox**, after the DS changes in §15.

Details are in §18.

Contents:
1. Decisions
2. Core vs compositions; packaging (A)
3. Parts and APIs (B)
4. Names (C)
5. Opt-in nook (D)
6. Anchoring (E)
7. Hold modifiers (F)
8. Handle preference (G)
9. Nook vs standalone; the player (H)
10. Gesture ownership
11. Contexts and when-clauses
12. Localization
13. Composition examples and per-app sketches
14. What moved out of nook rev 2
15. DS changes made this round
16. Open questions
17. Falsifiable claims
18. Verification and gaps
19. Prior art
20. Review response
21. Decided by default

---

## 1. Decisions at a glance

| # | Decision | Would change my mind |
|---|---|---|
| C1 | **One package, two layers: `@3sln/ui` core (main entry) + opt-in composition subpaths** (`@3sln/ui/palette`, `/search`, `/keymap`, `/nook`, `/toast`, `/toolbar`, `/media`, `/audiobook`). **Separate package only for DOM-free domain code**: `@3sln/audiobook`, which tomo's server imports. `install()` never imports a composition. | A composition with its own release cadence or a heavy dependency (an embedding model): that one becomes a package. |
| C2 | **Commands are the model; every surface is a view.** One registry holds what (name, label, kind, state, run). `keys` are how (`ui.keys`, remappable). `when` is *when* (`ui.context` tags). Surfaces are *where*. | A surface needing state the registry can't express (none so far). |
| C3 | **Core = tokens and default theme, `install()` and sheets, icons, motion, place, layers, gesture ownership, the registries others plug into (keys, commands, context, i18n), and small baseline primitives (popover, menu, dialog, tooltip).** Budget **≤ 30 KB min+gz**. The prototype measures **32.2 KB**, and §2.3 names the cuts. Everything else is a composition (§2.2). | — (maintainer direction). |
| C4 | **Commands register via `<x3ui-command>` or JS only** (maintainer). There is **no native `commandfor` support and no observer**. Controls bind explicitly: `ui.commands.bind(el, name)` or one-shot `ui.commands.bindAll(root)` over `[data-command]`. **Two handler styles**: the `x3ui-invoke` event for elements (cancelable default action), `run` for JS. Registrations **stack per name**: disposing the newest pops back to the previous. | The Invoker Commands API becoming universal *and* gaining a reverse lookup (it can't reflect state onto buttons today). |
| C5 | **Palette and search share one shell** (`@3sln/ui/pick`, VS Code's QuickPick). | — |
| C6 | **Sources retrieve or supply documents; the app picks the engine.** No cross-source merge. **Every source ends in exactly one `final`**: rows, an error, or a timeout. Engines are isolated inside `hybrid()`. | Evidence users want one blended list. |
| C7 | **Stability:** painted rows never move after interaction or 250 ms. **State changes repaint in place** (no re-query, highlight kept); only registration changes re-query, keeping the highlight. | A study showing the settle re-order is noticed (then append-only from the first paint). |
| C8 | **Contexts (maintainer):** `ui.context` in **core**. Named, labelled tags from three sources: focus (one focusin/focusout pair plus `composedPath`, so shadow roots work), visibility (one IntersectionObserver per tracked element) and manual `set()`. `when: 'table.focused !table.editing'` (all-of, `!` negates) or a function. **Most specific wins**, weighted by what a term tests (focus 4 > manual 2 > visible 1). **Command surfaces freeze context** while open. | A real conflict the weights resolve wrongly (then an explicit `rank` on the binding). |
| C9 | **Hold a modifier → that modifier's live chords until release** (Alt 450 ms; Mod 900 ms, **off by default on Mac**). Passive. Cancelled by anything else. | Cancel-after-show telemetry (the delays are prefs). |
| C10 | **Nook is opt-in clutter reduction.** Per-user, per-app preference. The frame exposes `:state(on|off|docked|floating)`, and the app hides its conventional chrome with CSS (no remount). | An app whose conventional UI can't stay mounted (then it re-renders on `x3ui-nook-change`: same contract). |
| C11 | **Anchors are an internal seam** shared by the toast, hints and nook compositions (review): purpose-named (`status`, `hints`), provider-answered, and skipped when inert under the top modal **including `rect()` providers**. | A second provider outside our compositions (then make it public). |
| C12 | **Handle preference `auto / docked / floating`.** "Hidden (keys only)" is cut for v1 (review). | Users asking for it (nook off already serves keyboard purists). |
| C13 | **Gesture ownership is core** (maintainer): Rule A (a gesture starts on its control) and Rule B (an exclusive claim). **Public API: `ui.gesture.drag()` only.** The underlay is **opt-in** (measured: no benefit in Chromium or Firefox). A claim always ends on pointerup or cancel. | A WebKit/iOS run showing leaks without it (then default it on for sheets and nook). |
| C14 | **Player:** `@3sln/audiobook` (DOM-free) + `@3sln/ui/media` (Transport, `mediaCommands()`, **`mediaSession()` as the page's single session owner**, scrubber) + `@3sln/ui/audiobook` (`<x3ui-audiobook>`). | — |
| C15 | **i18n chain in core** on the `@3sln/bab` contract: app catalogues (newest first) → the shipped `@3sln/ui` catalogue for the locale (lazy) → source text. Hierarchical scopes `x3ui.nook → x3ui → ''`. Locale = nearest `[lang]`. Explicit `refresh()`. **Library chrome only**; callers translate their own labels. | bab adding hierarchical scopes itself (then use `ChainCatalogue` directly). |

---

## 2. Core vs compositions; packaging (A)

### 2.1 The boundary, item by item

| Item | Where | Why |
|---|---|---|
| Tokens, default theme, `install()`, `ui.css.*` sheets, norm | **core** | The design system itself |
| Icons runtime + 16 core glyphs (other groups as lazy shards) | **core** | Every composition renders icons. Shards keep it small |
| Motion, `place`, layers | **core** | Every overlay needs them |
| **Gesture ownership** (`ui.gesture.drag`) | **core** | A *rule* every control must follow (maintainer). Popover sheets (core) use it |
| **Registries others plug into:** `ui.keys`, `ui.commands` (+ `<x3ui-command>`, `bind`), `ui.context`, `ui.i18n` | **core** | One instance per window (DS D16). Compositions and apps all plug into the same registry. Cheap (≈ 13.5 KB together) |
| Baseline primitives: `x3ui-popover`, `x3ui-menu` + `contextMenu`, `x3ui-dialog` + `ui.dialog/confirm`, the derived tooltip | **core** | Small, viewport-aware fixes for what HTML lacks; used by apps and compositions alike |
| **Toasts** (`x3ui-toasts`, `toast()`) | **composition** `@3sln/ui/toast` | Maintainer: a composition. It also needs anchors (internal) |
| `x3ui-toolbar` (priority overflow) | **composition** `@3sln/ui/toolbar` | Not every app has a dense toolbar; 1.8 KB |
| Quick pick shell | **composition** `@3sln/ui/pick` | Only palette, search and nook use it |
| Command palette | **composition** `@3sln/ui/palette` | |
| Omni search + engines | **composition** `@3sln/ui/search` | |
| Keymap UI: `x3ui-key-hints`, `x3ui-keymap-editor`, hold controller, persistence | **composition** `@3sln/ui/keymap` | The *registry* (`ui.keys`) is core; the UI over it isn't |
| Nook (`x3ui-nook-frame`, `x3ui-nook-dock`) | **composition** `@3sln/ui/nook` | The biggest composition |
| Media controls (`mediaCommands`, `mediaSession`, scrubber) | **composition** `@3sln/ui/media` | |
| Audiobook player (`x3ui-audiobook`) | **composition** `@3sln/ui/audiobook` + peer `@3sln/audiobook` | |
| Anchors (`status`, `hints` regions) | **internal** `@3sln/ui/internal/anchors` | Only toast, hints and nook consume it (review C11) |
| Material icon set | optional entry `@3sln/ui/icons/material` | Unchanged |
| SSR helpers | `@3sln/ui/ssr` | Server only |

### 2.2 Import graph

Arrows point at dependencies. **Nothing in core imports a composition.**

```
                                      ┌──────────── @3sln/ui (CORE) ─────────────┐
                                      │ install · tokens · sheets · icons · motion│
                                      │ layers · place · gesture                  │
                                      │ keys ◄─ commands · context · i18n         │
                                      │ popover · menu · dialog · tooltip         │
                                      └────▲──────▲──────▲──────▲──────▲─────────┘
                                           │      │      │      │      │
 @3sln/ui/internal/anchors ────────────────┘      │      │      │      │
    ▲          ▲            ▲                     │      │      │      │
    │    @3sln/ui/toast     │               @3sln/ui/pick │      │      │
    │    (toasts, undo)     │                ▲       ▲    │      │      │
    │          ▲            │   @3sln/ui/palette @3sln/ui/search  │      │
    │          │            │          ▲             ▲  (engines)│      │
    │          │     @3sln/ui/keymap   │             │           │      │
    │          │     (hints, editor)   │             │    @3sln/ui/media ── @3sln/ui/audiobook ──► @3sln/audiobook (peer, DOM-free)
    │          │            ▲          │             │           ▲
    └──── @3sln/ui/nook ────┴─ lazy ───┴──── lazy ───┘           │ (nook shows player verbs via commands, not imports)
           (frame, dock)        @3sln/ui/toolbar ──► core
```

- Nook imports toast and anchors statically. Palette, search and keymap load lazily (`import()` on first open).
- Media never imports nook: player verbs reach the nook as **commands**.
- CI enforces the graph: a lint rule (no `src/core/**` → `src/compositions/**` import) plus a `size-limit` budget per entry (§2.3).

### 2.3 Size budget, measured on the prototypes

`node .claude/coord/scratch/arch/size/measure.mjs`. Method: cut both protos at section anchors, approximate-minify, gzip per bucket, and calibrate against esbuild's true minify+gzip of the whole files (×0.88–0.92). Expect ±10%.

| Entry | min+gz (proto) | Budget |
|---|---|---|
| **Core**: DS core (tokens 2.0, sheets 3.6, icons runtime 1.3 + 16 glyphs 0.6, context 1.5, keys 4.0, layers + place 1.8, motion 1.3, elements 3.4, install/dialog/menu helpers 4.7, registry 0.2) + i18n 1.9 + gesture 1.6 + commands 4.3 | **32.2 KB** | **≤ 30 KB** |
| `/pick` | 5.6 | 7 |
| `/palette` (+ pick) | 1.1 (+5.6) | 2 |
| `/search` (+ pick) | 4.2 (+5.6) | 6 |
| `/keymap` | 5.4 | 6 |
| `/nook` (+ toast, anchors, shared sheet; palette/search/keymap lazy) | 8.2 (+1.7 +1.2 +1.4) | 10 |
| `/toast` (+ anchors) | 1.7 (+1.2) | 2 |
| `/toolbar` | 1.8 | 2 |
| `/media` | 3.3 | 4 |
| shipped `es` catalogue (lazy) | 0.9 | — |

**Core is over budget by 2.2 KB in prototype form.** Named cuts, in order:
1. Dev-only validation and warnings (`bind`/`validate` messages, icon stats) go to a `development` export condition: ≈ 1.0–1.5 KB.
2. Precomputed token strings shared between the light and dark blocks: ≈ 0.5 KB.
3. If still over on real code, `ui.confirm/prompt` move to `@3sln/ui/dialogs`; `ui.dialog()` stays.

Toast (1.7 KB) and toolbar (1.8 KB) have already left core, and anchors (1.2 KB) are internal.

### 2.4 Subpaths of one package, or separate packages?

**Recommendation: one package with subpaths** for everything that touches the DOM, plus `@3sln/audiobook` as a separate package. Lightness comes from the **import graph**, not the package count: an app that imports only `@3sln/ui` pays for core.

| | One package, subpaths | `@3sln/ui` + `@3sln/ui-nook`, `@3sln/ui-search`… |
|---|---|---|
| Lightness | Same: per-entry budgets and lazy imports | Same |
| Versioning | One version; composition and core can't skew. DS D16's one instance per window stays trivially true | A peer-range matrix; two registries if a dedupe fails |
| Deck | One deck; `design-system/**` and `components/**` card trees | One deck spanning packages anyway |
| Boundary visibility | Directory (`src/core` vs `src/compositions/*`), the exports map, lint and size-limit | Package boundary |

Layout:
```
packages/ui/src/core/**            → "@3sln/ui"
packages/ui/src/compositions/X/**  → "@3sln/ui/X"   (pick, palette, search, keymap, nook, toast, toolbar, media, audiobook)
packages/ui/src/internal/anchors   → "@3sln/ui/internal/anchors" (not documented as public)
packages/ui/src/i18n/<locale>.js   → shipped catalogues, lazily imported by the i18n chain
packages/audiobook/**              → "@3sln/audiobook"
deck/cards/{design-system,components}/**
```

---

## 3. Parts and APIs (B)

### 3.1 Commands: core

```js
const ui = install(document, {app: 'tomo'});       // app id = persistence namespace for everything below

const off = ui.commands.register({
  name: 'player.toggle',                            // identity; also the ui.keys binding id (remaps key off it)
  kind: 'do',                                       // 'do' | 'toggle' | 'choice' | 'range'   ('go' folded into do: href/current)
  label: () => tr(playing ? 'Pause' : 'Play'),      // values or functions (re-read on paint and on i18n refresh)
  icon: () => (playing ? 'pause' : 'play'), description, group, aliases: ['resume'],
  keys: ['Space', 'K', 'MediaPlayPause'],           // DEFAULT bindings (user-remappable)
  when: 'player.visible',                           // context tags (all-of, ! negates) or (ctx) => bool
  unavailable: 'Start a book first',                // optional reason; default = the missing context labels
  quick: 99,                                        // explicit nook strip slot order (number | true | false); priority = list order only
  run: (value, meta) => player.toggle(),            // value = new state for toggle/choice/range; meta.source = who
  // toggle/choice/range: value(); choice: options; range: min, max, step, bigStep, format; do: href, current()
  // flags: listed:false, allowInEditable, repeat, overrideControls, inLayer
});
ui.commands.scope('recording', defs, {layer: dialogEl, takeover: true}); // lifetime; layer = modal opt-in; takeover = owns the strip
ui.commands.invoke(name, payload, {source})   // the ONE entry point → {ok, value} | {ok:false, why}
ui.commands.bind(control, name)               // any button/range anywhere (shadow roots too): reflect + run
ui.commands.bindAll(root, 'data-command')     // explicit one-shot over [data-command]; no observer
ui.commands.get(name)                         // resolved state incl. enabled, unavailable, whenLabels, display (localised)
ui.commands.addEventListener('change' | 'registry' | 'invoke' | 'refused')
```
```html
<x3ui-command id="fmt.bold" label="Bold" icon="bold" kind="toggle" keys="Mod+B" group="Format"></x3ui-command>
<x3ui-command id="edit.undo" label="Undo" icon="undo" keys="Mod+Z" when="history.undo"></x3ui-command>
<x3ui-command id="view.theme" label="Theme" kind="choice" value="light dark"><option value="light">Light</option>…</x3ui-command>
<button data-command="fmt.bold"><x3ui-icon key="bold"></x3ui-icon></button>   <!-- ui.commands.bindAll(document) -->
```
```js
document.addEventListener('x3ui-invoke', (e) => { const {name, value, previous, source, context} = e.detail; /* … */ });
```

- **Element attributes (12, was ~22):** `name|id`, `label`, `description`, `icon`, `kind` (do, toggle, choice), `keys` (comma-separated; `Comma` for the comma key), `when`, `group`, `quick`, `checked|value`, `unlisted`, `aliases`. `<option>` children give a choice its options.
  - **Ranges and dynamic labels are JS registrations**; they need functions anyway.
  - The element renders nothing (an empty shadow root with `:host{display:none}`), so the app's `hidden` attribute keeps its meaning.
  - `checked`/`value` changes are *state* events, not re-registrations.
- **Default action vs controlled:** after `x3ui-invoke`, a toggle flips `checked` and a choice sets `value`, unless a listener calls `preventDefault()`.
- **Stacks:** registering a name again stacks it (the newest is live). Disposing pops back. The same holds for `palette.open` (two palettes), search sources (two `<x3ui-search commands>`), route mounts and HMR.
- **Reflected onto bound controls:**
  - `aria-disabled` (still focusable), and the reason in `aria-description`;
  - class `.x3-unavailable` (the styling hook; no data attributes);
  - `aria-pressed` for toggles and choice values;
  - `aria-keyshortcuts`, and `aria-label` if the control has none.
- **Availability = layer rule + `when` + disabled.** Under a *command surface* (a palette, search or nook-menu layer pushed with `{surface: true}`), commands stay available to pick and only their keys pause.
- **Two events:** `change` means state changed (repaint in place); `registry` means names changed (lists re-query, keeping the highlight).

### 3.2 Contexts: core. See §11.

### 3.3 Keys (core) and keymap UI (composition)

Core `ui.keys` gains:
- `when` (context) plus `enabled` (a function guard);
- most-specific ranking;
- **`identify(e)`**, the one key-identity rule (§7.5);
- `candidates({mods | prefix, inField})`, which returns live bindings only, the winner per key;
- `cancel()`, which ends a pending sequence with no synthetic events;
- `keysOf(id)`;
- `format(combo, {t})`, which localises word forms only;
- `sequenceTimeout: Infinity`;
- `validate(…)` reason `'context'` (same key, different context: allowed).

A pending sequence ends on pointerdown, focusin and blur, and **never continues inside an editable**.

`@3sln/ui/keymap` (composition) contains:
- `ui.keymap.load(app)` / `remap()` (persistence in `x3ui:v1:app:<app>:keys`), `reserve(combo, reason)`, `validate` (adds composite reservations and Mac dead keys), `configure({holdDelay, holdHints, holdMod, seqDelay})`;
- `<x3ui-key-hints>`: one passive, `aria-hidden` overlay for held modifiers and sequences. It lists **only live chords**, each with the context chips that made it live;
- `<x3ui-keymap-editor>`: grouped, filterable, **context chips per binding** (the live one highlighted), and a recorder using `ui.keys.identify`. Duplicates offer Use here / Swap / Cancel; reserved, prefix and dead-key combos are refused with a reason. "Same key, other context" is shown as info, not a conflict.

### 3.4 Search (composition)

The contract is as in rev 1 (sources *retrieve* or supply *documents*; the app picks the engine; lexical, semantic shell and hybrid RRF ship), plus the failure contract:

```ts
interface SearchSource { /* …rev-1 fields… */ timeout?: number /* 8000 */; slowAfter?: number /* 1500 */ }
// run(): every chosen source ends in exactly ONE final: rows | {error} (it threw) | {error:'timed out'};
//        {slow:true} after slowAfter ⇒ the header says "still searching…".
// hybrid([lexical, semantic]): each engine isolated; a failing engine is dropped from the fusion and the
//        section still finalises with note "Semantic search unavailable".
```

- A failed source renders "Catalogue: unavailable (503 …)", never "No results", and the live region says so.
- A queued Enter is dropped once everything is final with no rows.
- Sources stack by id (refcounted).
- **No scope chips**: sections are the scopes, and `>` narrows to commands. That removes the Tab trap by construction.
- A top hit comes only from *available* commands.

### 3.5 Quick pick and palette (compositions)

Shell invariants (all tested):
- the input is created once (IME);
- queries run on committed text;
- rows never move after interaction or settle;
- **state ticks repaint in place** (highlight and focus kept);
- **Tab is never captured**;
- a polite **live region** announces "N results", "No results", "X unavailable";
- groups over 50 rows get a "Show N more" row.

Palette:
- **hides unavailable commands by default** (`show-unavailable` shows them dimmed);
- contextual groups come first, and contextual rows show their context as chips;
- toggles stay open without moving rows (no recents insert on "stay");
- recents are recorded only on close.

### 3.6 Nook (composition)

As in rev 1 (frame, dock, states, default surfaces, nook's own commands), with these changes:
- **Quick items are explicit** (`quick: number|true`). Takeover comes from `scope(…, {takeover: true})`.
- **"Hidden" mode is cut.**
- Styling hooks are `:state()` only: the frame has `on|off|docked|floating`, the dock has `docked` (no `data-mode`/`data-docked`). The dock cell's accessible name is its visible text (label-in-name), with "Nook" as its description.
- **Lifecycle:**
  - disconnect unregisters every command, `quick.N` and anchor, clears `ui.nook` and removes window listeners;
  - a mode change or "off" mid-swipe aborts the gesture, so nothing runs on release;
  - `runQuick` re-checks enabled, connected and suspended;
  - suspension (under an app modal, including a plain `dialog.showModal()`) closes the strip and menu.
- The quick row and strip **diff-paint**, so keyboard focus survives player ticks.
- The menu is a `surface` layer.

### 3.7 Anchors (internal) and toasts (composition)

`anchors.provide(purpose, {element, rect, placement, when})` / `resolve(purpose, {shape})`. **The inert-under-top-modal check now applies whenever a provider names an `element`**, even if it answers with `rect()`. So a suspended nook is skipped under a plain dialog (tested). Toast is `@3sln/ui/toast`: `toast(document, msg, {undo, action})`. It is placed through anchors `status`, and mounts inside the topmost modal (the DS rule moves with it).

### 3.8 Media (composition)

`mediaCommands(ui, transport, {prefix, quick})` registers player verbs, with labels translated under `x3ui.media`. It **no longer touches MediaSession.**

`mediaSession(ui, transport, {prefix, metadata, policy: 'skip'|'chapter'}) → dispose` is the **single page owner**; a new owner disposes the previous one. It handles:
- explicit `play`/`pause` (a Bluetooth "pause" never starts playback), `stop`;
- `seekbackward`/`seekforward`, `seekto` (via `player.seek`);
- `previoustrack`/`nexttrack` per policy (storia's default: skip);
- `playbackState`, metadata and `setPositionState` on each change.

Dispose clears every handler and the state. Only `x3ui-media-scrubber` ships as an element; rate, time and transport elements are deferred (`mediaCommands` + `bind()` cover them).

---

## 4. Element, event and state names (C)

| Element | Layer | Role |
|---|---|---|
| `x3ui-command` | core | Registers a command by being in the DOM; fires `x3ui-invoke` |
| `x3ui-command-palette` | `/palette` | Palette dialog over commands |
| `x3ui-search` | `/search` | Omni search (dialog, or `presentation="inline"`) |
| `x3ui-key-hints`, `x3ui-keymap-editor` | `/keymap` | Candidate overlay; shortcut editor |
| `x3ui-nook-frame`, `x3ui-nook-dock` | `/nook` | The container that provides the nook overlay; a docking spot whose children are the fallback |
| `x3ui-toasts` | `/toast` | Toast region (moved out of core) |
| `x3ui-toolbar` | `/toolbar` | Priority overflow (moved out of core) |
| `x3ui-media-scrubber` | `/media` | Range-command slider (Rule A) |
| `x3ui-audiobook` | `/audiobook` | The ex-`<storia-player>` |

- **Events:** `x3ui-invoke`, `x3ui-pick`, `x3ui-nook-change`, `x3ui-nook-open`, `x3ui-hints`, `x3ui-scrub`.
- **States:** `x3ui-nook-frame:state(on|off|docked|floating)`, `x3ui-nook-dock:state(docked)`.
- **Classes on bound controls:** `.x3-unavailable`.
- **Behaviour attribute:** `data-command` (consumed only by an explicit `bindAll`).
- **Storage:** `x3ui:v1:shared:nook` (side, expand, holdHints, holdMod); `x3ui:v1:app:<app>:{nook,keys,recents,palette-recents}`.

---
## 5. Nook on/off and conventional UI (D)

**The problem.** For many apps nook is optional. When a user turns it off, the app must show conventional UI, and the two must not drift or cost a remount (tomo's player "taking it out of the page would stop the book": `tomo/src/client/app/ui/compositions/playerSheet.js:1-4`).

### 5.1 Options wargamed

| Option | How | Tomo tab bar | Studio toolbar | Remount | Verdict |
|---|---|---|---|---|---|
| **a. Frame slot** `<x3ui-nook-frame><nav slot="off">…` | Frame renders `slot=off` only when off | ✗ Tomo's `<nav>` is **both** the desktop rail and the phone tab bar (`navigation.js`: "same links, laid out by CSS"). Slotting it hides the rail too, and slots only take *direct children* | ✗ Toolbar extras are scattered inside one toolbar | None | Rejected as the primary mechanism |
| **b. App wraps/unwraps** (re-render on `x3ui-nook-change`) | App renders two trees | Works | Works | **Yes**: focus, scroll and toolbar overflow measurement are lost on switch. Any player inside would stop | Allowed for JS-rendered UIs, never required |
| **c. CSS states on the frame** `x3ui-nook-frame:state(floating) .tabbar{display:none}` | App CSS keyed on frame state | ✓ including "only at compact width" with a media query inside the rule | ✓ `.extra` class per button | None (verified: toolbar `aria-pressed` survives the switch) | **Chosen** (C10) |
| **d. Per-spot fallback** `<x3ui-nook-dock><a>More</a></x3ui-nook-dock>` | The dock's light-DOM children show unless the nook is docked *there* | ✓ The "More" link becomes the nook cell and back | ✓ "Commands" button in the status bar | None (children stay connected) | **Chosen** for the handle's spot: the slot idea, applied where it works |
| **e. Commands as the shared logic** | Toolbar button and nook item bound to one command | ✓ Tabs are `go.*` commands; mini-player buttons are `player.*` | ✓ Every toolbar button is bound (`bindAll`) | — | **Chosen**: it's what makes c and d free |

**Why c+d+e and not a.** The DOM shape of real apps doesn't put the conventional chrome in one subtree. Tomo's nav is reused across breakpoints, and Studio's toolbar mixes kept and folded buttons. A selector does what a slot can't (any depth, any media condition) and costs nothing at runtime. And because both views run the *same commands*, "conventional" and "nook" differ only in presentation: state, availability, shortcuts and Undo are shared by construction.

### 5.2 Tomo, the canonical case (prototyped)

| Pref | Phone UI | Desktop (≥ 64rem) |
|---|---|---|
| **Off** (tomo default) | Tab bar Home · Library · Search · Downloads · More(→ Settings and Collections) | Rail, unchanged |
| **On, docked** (auto, because tomo offers a dock) | Same tab bar; the More cell *is* the nook (tap → menu, swipe → strip). More's destinations are `go.*` items in the menu | Rail + floating nook (no dock spot in the rail) |
| **On, floating ("minimal")** | **No tab bar.** Floating nook bottom-end; mini-player beside it. Strip: Play · Library · Search · Seek · Speed (from `mediaCommands({quick})` + `go.*` `quick`) | Rail + floating nook |

The tab bar's "Search" tab remains in off and docked modes. In minimal mode the strip carries Search, because "the nook is never the only door" applies to *discoverable* entry and the user opted in. Reviewer Q-J (keep the tab bar for first-timers) is satisfied by the **default being off**. Nook is clutter reduction for people who chose it.

---

## 6. Anchoring toasts and hints (E)

Rev 2: the mechanism below is an **internal seam** between the toast, hints and nook compositions (review C11), not public API. Inert-under-modal now applies to `rect()` providers too.

### 6.1 Options wargamed

| Option | Failure mode | Verdict |
|---|---|---|
| Nook exposes named slots (`beside-horizontal`, `beside-vertical`) that other UI places into | Toasts and hints would have to know nook exists. When nook is off, hidden or suspended under a modal, every consumer needs its own fallback. The geometry names leak into consumers | Rejected |
| Manual anchors everywhere (each call passes an element) | Each app re-decides where toasts go. Toasts after a strip action land bottom-centre on phones, 150+ px from the thumb that just acted | Rejected |
| **Purpose-named anchor regions in the DS**; nook is one provider (C11) | The consumer says *what* (`status`, `hints`) and the *shape* it needs (row or column). Providers say *where*. Eligibility is computed at resolve time (connected, has a box, not inert under the top modal, `when()`) | **Chosen** |

The maintainer's `beside-horizontal` / `beside-vertical` survive as *provider-side* placements: nook maps `shape: 'row'` (the Alt strip) to beside-inline and `shape: 'column'` (lists, toasts) to above.

### 6.2 What nook provides (prototyped)

| Purpose | Nook provides it when | Otherwise |
|---|---|---|
| `hints` | Nook on: docked cell or floating handle | Viewport bottom-end (keymap demo: no nook) |
| `status` (toasts) | Nook on, handle visible, **compact width** (thumb reach for Undo after a strip action) | Viewport bottom-centre (Material snackbar position, where desktop users look) |

Verified: hints anchor to the docked cell, the floating handle and the hidden corner, and fall back to the viewport when nook is off. Toasts are bottom-centre at 1280 px and beside the nook at 400 px (test-nook-frame; test-keymap). Under an app modal, nook's provider is inert and skipped, so the DS "toasts mount inside the modal" rule still holds.

---

## 7. Desktop: holding a modifier (F)

### 7.1 The rule

**Holding a modifier shows the chords for that modifier until it's released.** Hold Alt/⌥ for the quick items (Alt+1…N, rendered by nook as a badged strip) plus the app's Alt chords. Hold Ctrl/⌘ longer to list the Mod chords (**off by default on Mac**, where ⌘ is often rested on; a pref turns it on). While the overlay shows, pressing the rest of a chord runs it (it *is* a chord: `ui.keys` handles it; the overlay just closes). Sequence prefixes use the same overlay. This generalises iPadOS (hold ⌘ for the shortcut HUD) and PowerToys Shortcut Guide (hold ⊞ for ~1 s), and keeps Emacs which-key's idea of delayed candidates after a prefix.

### 7.2 State machine (as prototyped, `createKeymap` in the proto)

```
idle ──keydown Alt|Mod, alone (no other modifier), not repeat, not composing, not AltGr,
       no pointer button down, (Alt: target not editable), no app modal ──▶ armed(fam, t0)
armed ── holdDelay[fam] elapses (Alt 450 ms, Mod 900 ms) ──▶ shown(fam)        [overlay: passive, aria-hidden, no focus]
armed ── any keydown (incl. Shift/Ctrl/Meta) | pointerdown | pointer travel > 8 px | wheel | blur | hidden ──▶ idle (nothing ever shown)
armed ── keyup of fam ──▶ idle; browser default kept (a TAP does nothing of ours)
shown ── a chord key ──▶ ui.keys runs it; overlay closes on 'run'
shown ── any other key | pointerdown | wheel | blur ──▶ idle (hide)
shown ── keyup of fam ──▶ idle (hide) + preventDefault(keyup)    [so Windows/Firefox's menu bar doesn't take this Alt]
```

### 7.3 Failure cases from the review: why they can't regress

The rev-1 bugs had two causes: hold opened a **sticky, focus-taking** strip, and it **didn't cancel** on other input. Here the overlay changes no state and takes no focus, *and* every competing input cancels it before it shows.

| Case | What happens | Test |
|---|---|---|
| Alt+Shift (Windows layout switch) | Shift keydown cancels while armed. Nothing shown, ever | test-keymap  |
| ⌥ then ⌃ (VoiceOver), either order | The second modifier cancels. Ctrl-first never arms Alt (not "alone") | test-keymap |
| Option-click / Alt-click | pointerdown cancels; the click keeps `altKey` | test-keymap |
| Alt-drag preparation (hold Alt, move to target) | > 8 px pointer travel cancels before 450 ms | test-keymap |
| Alt+Tab / ⌘+Tab | window blur cancels | test-keymap |
| AltGr (Windows Ctrl+Alt, Linux AltGraph) | `getModifierState('AltGraph')` or `key==='AltGraph'` never arms | test-keymap |
| Option-typing on Mac (⌥E = é) | Alt never arms in an editable target | test-keymap |
| ⌘C / Ctrl+C held a bit long | The key cancels within 900 ms | test-keymap |
| Quick tap of Alt (Windows menu-bar users) | Nothing of ours; keyup **not** prevented, so the browser's Alt behaviour is intact | test-keymap |
| Hold Alt, then release | Hidden; keyup prevented only now | test-keymap |
| App's own Alt chords (Studio `Alt+R`) | Listed in the overlay; run as normal chords | test-keymap, test-nook-frame |
| Screen readers (NVDA/JAWS use Insert/CapsLock; VO uses ⌃⌥) | VO cancels; others never touch Alt alone. The overlay is `aria-hidden`, so no chatter | test-keymap |
| Linux `Alt+1…8` switches browser tabs (some browsers) | The editor reserves `Alt+1…9` with that reason. `quick.N` is remappable | editor reservation (proto) |
| App modal open | Never arms | test-nook-frame |

**preventDefault policy:** never on keydown. Only on the Alt keyup that ends a *shown* hint. Users who hold Alt deliberately to see the nook then don't also get the Windows menu bar, and tap users keep it.

**Delay rationale (falsifiable):** experts' Alt+digit lands well inside 450 ms. Layout-switch users press Shift within ~200 ms. Mod is pressed constantly for editing, so it waits twice as long (PowerToys' default is ~900 ms for ⊞). Both are prefs. If 450 ms flashes the strip for a measurable share of Alt+Shift users (who pause > 450 ms between the keys), raise it to 600 ms. Even then the flash changes no state.

### 7.4 What replaced tap-Alt

Rev 2's tap-Alt sticky strip (KeyTips-style) is **dropped**. It stole every Windows Alt tap from the browser, and the maintainer wants hold. Keyboard users who can't hold modifiers still have OS Sticky Keys (the latched modifier arrives on the next key's event, so `Alt+1` works), `Alt+M` → menu (quick row, arrow keys), `Mod+K` and `?`.

---

### 7.5 One key-identity rule (review bug 14, 15; DS `ui.keys.keyOf/identify`)

The matcher, the recorder and the display use one function:
1. **Digits by position** (`Digit1` = 1): AZERTY's unshifted `&é"` row and ⌥1 work.
2. **Printable ASCII `e.key` = what the key types**, with or without Alt (Windows/Linux never mangle `e.key` under Alt). AZERTY Ctrl+A is `Mod+A`; QWERTZ Z is Z.
3. **Named keys by name** (Space, Enter, F5, MediaPlayPause).
4. **Non-ASCII or dead `e.key`** (Mac ⌥ characters `≤ ß µ`, Cyrillic): the layout's base character for that position (`getLayoutMap`), else the US character for the code. So ⌥, is `Alt+,` and ⌥S is `Alt+S`.

Symbols ignore Shift. `format()` no longer re-maps letters through the layout map, because letters bind to what they type. Tested: 8 fixtures × 2 platforms, plus "what you record fires on the same AZERTY press".

## 8. Desktop handle preference (G)

| Pref | Desktop | Touch |
|---|---|---|
| **auto** (default) | Docked if the app offers a visible `x3ui-nook-dock` (Studio's status bar), else floating, idling at 45% opacity while the pointer is > 160 px away | Docked if a dock exists (tomo tab bar), else floating |
| **docked** | In the dock spot. Offered only if the app has one | Same |
| **floating** | Corner button above `--x3-app-inset-bottom` | Same; writes `--x3-overlay-inset-bottom` |

"Hidden (keys only)" is **cut for v1** (review C12; decided by default). Turning nook off already serves keyboard purists, and every extra state multiplies the anchor and test matrix. A stored legacy `hidden` value resolves like auto (tested). Apps with bottom chrome must reserve it in `--x3-app-inset-bottom`.

---

## 9. What is nook, what stands alone, and the player (H)

### 9.1 Decision

| Part | Where | Usable without nook? | Why it isn't nook |
|---|---|---|---|
| Command registry, `<x3ui-command>`, `bind`/`bindAll`, `ui.context` | **core** | Yes (palette demo) | Menus, tooltips, compositions and apps all consume it |
| Gesture ownership | **core** | Yes | Sheets, scrubbers, the player, nook |
| Anchors | **internal** | — | Toast, hints, nook |
| Toasts | **composition** `/toast` | Yes | Maintainer: a composition |
| Quick pick | `@3sln/ui/pick` | Yes | Shared by palette, search and nook |
| Command palette | `@3sln/ui/palette` | Yes | VS Code-style apps want it without a corner button |
| Omni search + engines | `@3sln/ui/search` | Yes (search demo; Discover keeps a visible inline field) | Catalogue-first screens need a visible field (reviewer D1) |
| Keymap persistence, hints, editor, hold controller | `@3sln/ui/keymap` | Yes (keymap demo) | Every desktop app has shortcuts; hints help with or without nook |
| Media transport, `mediaCommands`, media parts | `@3sln/ui/media` | Yes | Plume's Produce transport uses them without nook |
| **Nook:** frame, dock, preference, handle + gestures, quick strip (stable slots, placeholders, takeover), "Everything" menu, nook options, guide | `@3sln/ui/nook` | — | These *are* the corner: one learnable place |
| Nook-only rules that moved out: scopes (→ commands), Alt-hold (→ keymap), Find (→ search), toasts' position (→ anchors), gesture claiming (→ gesture) | — | — | Each turned out to be a general mechanism nook was the first to need |

### 9.2 The storia player

What it is today (read from `@3sln/storia-player@0.0.2`, unpacked to `.claude/coord/scratch/arch/pkg/` and checked against the unmerged storia branch): a headless core (`Transport` with chapter-boundary priming, retry and backoff, a `MediaSession` binding with a deliberate "⏮/⏭ skip, not change chapter" policy, `Cell` state), m4b/fMP4/ZIP/LPF parsing, and a dodo-rendered element with `--storia-*` tokens, `::part`s, slots, panels and dodo-injected render hooks.

| Piece | Becomes | Generic or audiobook? |
|---|---|---|
| `core/transport.js`, `player.js`, `catalogue.js`, `cues.js`, `playable.js`, `cell.js`, `element.js` (MediaElement), `sources/*` | `@3sln/audiobook/core` | Audiobook (chapters as cues, priming across files). It **satisfies `Transport`** |
| `media/*`, `lpf/*` | `@3sln/audiobook/media`, `/lpf` | Audiobook. DOM-free; tomo's server keeps importing it |
| `core/mediasession.js` | **`mediaSession()` in `@3sln/ui/media`**: the page's single session owner over the commands. Storia's skip-not-chapter policy is its default `policy: 'skip'` | Generic mechanism, audiobook policy as a default |
| Scrubber (chapter-relative, with chapter ticks), skip buttons, rate choice, time display, sleep timer | `@3sln/ui/media`: `x3ui-media-scrubber` etc., and `player.*` commands | **Generic** (podcasts, Studio previews, donki TTS) |
| `ui/index.js` (dodo vnodes), `ui/styles.js` (`--storia-*`), `ui/icons.js` (Material paths) | `<x3ui-audiobook>` re-built on `--x3-*` tokens, `<x3ui-icon>`, commands and media parts. `--storia-*` is deleted; tomo's 15-line token mapping (`app.css:681-700`) disappears | Audiobook shell |
| Slots and panels (`slot="panel" data-panel=…`) | Kept as is (a good contract) | — |
| Render hooks (`trackActions`, `chapterRow`, `stage`) that need *the app's* dodo injected | **Replaced**: per-row actions are commands registered with `scope: 'audiobook.chapter'` and invoked with payload `{cueId}`, shown in each row's ⋯ menu; the stage is a slot. The element renders its own shadow DOM, so the injected-dodo identity problem goes away | — |
| `storia-*` events | `x3ui-audiobook-*` for player lifecycle (`loadedmetadata`, `downloadrequest`…). Transport *verbs* are commands, so `x3ui-invoke` covers them | — |

**How player controls plug into nook and commands:** `mediaCommands(ui, el.transport, {quick})` registers `player.*` once; `mediaSession(ui, el.transport)` makes the lock screen one more view of them (single owner, explicit play/pause). The element's own buttons, the app's mini-player (`ui.commands.bind`), the nook strip (Seek as a range, Speed as a choice), the keys (Space/K, J/L, arrows: never stealing from a focused control, DS §7.8), and the OS lock screen (via `mediaSession()`) are views of the same eight commands. Tomo and storia call the same function, so they can't drift (nook rev 2's "preset" idea, now a plain media function).

---

## 10. Gesture ownership (maintainer rule)

### 10.1 The rule

- **Rule A (origin).** A control reacts only to a gesture that **begins in its own hit area**: `pointerdown` on it, then `setPointerCapture`. Never to hover, never to `mousemove` on `window`, never to a drag that started elsewhere. Native `<input type=range>` already behaves this way, and custom controls must match it.
- **Rule B (exclusive claim).** Before the **claim threshold** the browser may still scroll (the owner declares `touch-action` for the axes it doesn't claim). Once a component claims, it owns that pointer until it lifts: pointer capture, a transparent top-layer **underlay** that swallows other pointers, wheel and hover, **suppression of the trailing click**, and no scroll. One claim per pointer; the first claimer wins and later claims return `null`.

### 10.2 The seam (core)

```js
const off = ui.gesture.drag(el, {threshold: 8, axis: 'x'|'y'|'both', underlay: false, below: () => [surfaces],
                                onDown, onStart /* return false: not my gesture */, onMove, onEnd, onTap, onCancel});
off.abort();               // end an in-flight gesture from outside (nook turned off mid-swipe): onCancel, nothing runs
ui.gesture.active          // live claims (tests)
```
- `drag()` sets `touch-action` for the unclaimed axis (axis `x` → `pan-y`: the page can scroll until the claim), captures on pointerdown on its own element (Rule A), and claims at the threshold (Rule B).
- A claim is exclusive (first wins), suppresses the trailing click, and **always ends on that pointer's up or cancel**. If capture is lost while the underlay is on, it ends on the underlay instead.
- `claim()` is internal (review C13).

| Consumer | threshold / axis |
|---|---|
| Nook handle | 16 px, both |
| Sheet drag-to-dismiss | 8 px, y |
| `x3ui-media-scrubber` | 4 px, x; preview while dragging, one commit (one Undo) |

### 10.3 Verified (tomo-mobile.html, CDP touch at 390×844)

- A nook swipe that sweeps across the seek bar and the list leaves the seek position, row clicks and `scrollY` unchanged (test-tomo).
- A drag that **starts outside** the bar and crosses it doesn't move it, and nor does mouse hover across it (10–11).
- A drag that **starts on** the bar scrubs, commits exactly once and offers Undo (12–13).
- A *vertical* drag starting on the bar scrolls the page and never seeks: the claim is horizontal only (14–15).
- The second-finger and mouse-release variants also pass (21–22).

### 10.4 The underlay: measured, now opt-in (decided by default)

Controls with the underlay disabled (`control-*.mjs`) cover second fingers, a mouse release over a row, hover, wheel during a held drag, and the owner removed mid-gesture. **Pointer capture plus Rule A alone stopped every leak, in Chromium and Firefox.** The reviewer reproduced this (two fingers, no underlay: no leak).

So the underlay is **opt-in** (`drag({underlay: true})`). It is recommended only for owners that re-parent mid-gesture, and it would become the default for sheets if a WebKit/iOS run shows leaks.

### 10.5 Slide-up-to-scrub on the strip (maintainer leaning: keep, option a)

Prototyped as the default (`expand: 'slide-up'`), with **all rev-2 safeguards kept**: ⊥-lift measured against the swipe's own line, 150 ms dwell on the slot before lift counts, a range commits only after ≥ 8 px of sideways scrub, and an Undo toast. Ownership fixes *cross-component* leakage. It does **not** fix nook misreading its own thumb arc, and those safeguards are what do. Verified: dwell + lift expands, sideways scrub commits with Undo, the list sees nothing, and a 15–25° rising arc without dwell never scrubs (test-tomo). Option b (`expand: 'tap'`: release on a choice/range slot opens tappable options or a slider) is the same command contract and the same pref, so either decision is a one-line default change.

---

## 11. Contexts and when-clauses (maintainer decision; core)

### 11.1 API

```js
ui.context.define('table.editing', {label: 'Editing a cell', not: 'Not editing'});  // labels are what users see (chips)
const off = ui.context.track(tableEl, 'table', {focus: true, labels: {focused: 'Table is focused'}}); // → 'table.focused'
ui.context.track(playerEl, 'player', {focus: false, visible: true});                // → 'player.visible'
ui.context.set('table.editing', true);                                              // manual flag
ui.context.has('table.focused'); ui.context.matches('table.focused !table.editing'); ui.context.active() // [{id,label}]
ui.context.target('table')                                                          // the focused tracked element (payloads)
ui.context.addEventListener('change', …)
// on commands and key bindings:
when: 'table.focused !table.editing'   |   ['table.focused', '!table.editing']   |   (ctx) => …   // escape hatch
```

### 11.2 Sources, and why they are cheap

- **Focus:** one capture `focusin`/`focusout` pair per document. Activity is decided from `e.composedPath()`, so a table inside donki's shadow roots works (tested). There is no global observer.
- **Visibility:** one `IntersectionObserver` per tracked element (threshold 0.25). Nothing else in the page is observed.
- **Manual:** `set()`, for app state such as `history.undo`, `card.revealed` and `table.editing`.
- **dodo:** `div(…).on({$attach: (el) => (el._off = ui.context.track(el, 'table')), $detach: (el) => el._off()})`. Tracking follows the element's DOM lifetime, the same idiom donki uses for listeners.

### 11.3 Resolution: most specific wins, weighted by what it tests

Two bindings on the same key are both allowed (the editor shows "same key, other context" as info). At keydown the **live** ones compete:
1. **Specificity**: each term weighs by its kind, focus 4 > manual 2 > visible 1, and a negation weighs like the term it negates. A function counts 1.
2. Then `priority`, then the newest binding.

**Why weights, not plain term counts** (an improvement on the proposal): with term counts, `table.focused` and `player.visible` tie. A tie falls to the newest binding, which depends on load order and makes Space unpredictable. Focus is the strongest signal of intent (the user put the caret there), visibility the weakest (it's merely on screen), and a manual flag is the app asserting a mode. Tested on Space, in `keymap.html` and `palette-standalone.html`:

| Case | Live bindings | Winner |
|---|---|---|
| Deck table focused, player visible | `table.next` (4), `audio.toggle` (1) | Next row |
| Answer hidden, player visible | `study.reveal` (`!card.revealed`, 2), `audio.toggle` (1) | Show answer |
| Answer shown, player visible | `audio.toggle` (1) | Play pronunciation |

This replaces scope ranking. Scopes remain for *lifetime*, *modal layers* and *strip takeover*.

### 11.4 Surfaces freeze context

Opening the palette moves focus into it. Without a rule, `table.focused` would drop and every table command would vanish from the palette opened *to run a table command*. Layers pushed with `{surface: true}` (palette, search, nook menu) are ignored by focus tracking, so the palette shows the app's context as it was (VS Code restores the editor context the same way). The surface is pushed *before* `showModal()`; the prototype first had this backwards and the test caught it.

### 11.5 In the UI

- **Palette:** hides unavailable commands (maintainer). Rows that are live because of a context carry it as a chip ("Select next row · Table is focused"), and contextual groups sort first.
- **Keymap editor:** every binding lists its context chips, and the currently live ones are highlighted.
- **Hold overlay:** lists only chords that would fire now, with their chips. Sequence candidates are filtered the same way.
- **Nook strip:** the exception. Unavailable quick items stay as dimmed placeholders, because slot stability for blind flicks and `Alt+N` outranks hiding (nook rev 2, D7).
- **Reasons:** a refused command's reason defaults to the missing context labels ("needs: Table is focused").

---

## 12. Localization (maintainer; core chain on @3sln/bab)

### 12.1 One chain per window, owned by ui

```js
ui.i18n.add(catalogue, {locale: 'es', scope?})   // app catalogue or override → disposer. Override and fill-a-gap are the same op.
ui.i18n.t('No results', 'x3ui.search', el, {count, ...params})   // → String (bab: String objects, {#}, {name})
ui.i18n.translator('app')                       // a bab-style tr bound to the app's own scope (and .scope(sub))
ui.i18n.refresh(root?)                          // explicit, like ui.icons.refresh; elements re-localise their chrome
ui.i18n.onMissing = (scope, id, locale) => …    // dev coverage hook; production renders source text
ui.i18n.localeOf(el), .dirOf(el), .number(v, el), .duration(sec, el)   // Intl-backed
```

Lookup order for each call:
1. App catalogues, newest first (a runtime-fetched community translation is just another one).
2. The **shipped** `@3sln/ui` catalogue for the locale. It is lazily imported per locale, like icon shards; English is the source text and costs nothing.
3. The source text.

Real package: `ChainCatalogue` plus `createTranslator` from `@3sln/bab`. The proto inlines a 60-line stand-in, because ESM can't load from `file://`.

### 12.2 Improvements on the proposal, and why

1. **Hierarchical scopes** (`x3ui.nook → x3ui → ''`). Bab falls back only scope → unscoped. With five library scopes, "Cancel" or "Search" would otherwise be translated five times or leak into the app's unscoped bucket. The chain walks parents itself, so bab's catalogue format is unchanged.
2. **Per-element locale, per-locale chain.** A bab catalogue is per-locale, but the nearest `[lang]` can differ inside one page (storia's reader can be in the book's language). So `add()` takes a `locale`, and every call resolves its own.
3. **The library refreshes itself when a shipped catalogue lands.** The first paint in `es` shows English until the lazy chunk arrives. Only the library knows that moment, so it fires `change`, and its elements re-localise without app code. Locale *switches* stay explicit (`refresh()`): no observers.

### 12.3 What the library translates (and what it doesn't)

- **Library chrome only:** No results, Search…, Show N more, still searching…, Undo, the nook's options, guide text, and key word forms (Ctrl/Strg, Shift/Mayús, Space/Espacio, "then"). `ui.keys.format(combo, {t})` translates word forms only; Apple glyphs never change.
- **Caller text is the caller's job:**
  - command labels, context labels, search results and media titles;
  - JS labels may be functions (`label: () => tr('Delete row')`) and re-evaluate on refresh;
  - element `label` attributes are static, so SSR pages render them in the page language.
- **Third-party components** built on ui use their own bab scope (e.g. `plume.studio`) and add catalogues to the same chain.
- **Numbers, durations, times:** `Intl` (`number`, `duration` via `Intl.DurationFormat` where present, `{#}` plurals via `Intl.PluralRules`).
- **Extraction:** `@3sln/bab-extract 'packages/ui/src/**/*.js' -o packages/ui/i18n/template.json` produces the translator template for shipped catalogues. `onMissing` gives dev coverage (the demo logs every gap).
- **Direction:** `dirOf(el)` (nearest `[dir]`, else `Intl.Locale#textInfo`). The overlays already place with logical start/end (DS D9). RTL hasn't been exercised in these prototypes (gap).

---
## 13. Composition examples and per-app sketches

### 13.1 Composition examples

**Palette only** (a docs site, a console):
```html
<x3ui-command id="theme.toggle" kind="toggle" label="Dark theme" icon="dark" keys="Mod+Shift+L"></x3ui-command>
<x3ui-command-palette keys="Mod+Shift+P, Mod+K"></x3ui-command-palette>
<script type="module">import {install} from '@3sln/ui'; import '@3sln/ui/palette'; install(document, {app: 'docs'});</script>
<!-- localised: install(document, {app}); ui.i18n.add(myCatalogue, {locale: 'es'}); <html lang="es"> -->
```
**Search only** (storia Discover's visible field + `Mod+K`):
```html
<x3ui-search presentation="inline" sources="catalogue" keys=""></x3ui-search>
<x3ui-search keys="Mod+K"></x3ui-search>
<script type="module">
  import {install} from '@3sln/ui'; import '@3sln/ui/search';
  const ui = install(document, {app: 'storia'});
  ui.search.provide({id: 'catalogue', label: 'Books', minQuery: 2, debounce: 60, search: (q, {signal}) => api.discover(q.text, {signal})});
</script>
```
**Keymap editor only** (donki settings page; hints on):
```html
<x3ui-key-hints></x3ui-key-hints>
<section><h2>Keyboard</h2><x3ui-keymap-editor></x3ui-keymap-editor></section>
<script type="module">import {install} from '@3sln/ui'; import '@3sln/ui/keymap'; install(document, {app: 'donki'});</script>
```
**All in nook** (Studio):
```html
<x3ui-search commands keys="Mod+K"></x3ui-search>
<x3ui-nook-frame app="studio" default="on">
  …app… <footer class="status">… <x3ui-nook-dock label="Nook"><button>Commands</button></x3ui-nook-dock></footer>
</x3ui-nook-frame>
<script type="module">import {install} from '@3sln/ui'; import '@3sln/ui/nook'; const ui = install(document, {app: 'studio'}); ui.commands.bindAll(document); /* palette/search/keymap load lazily */</script>
```

---

### 13.2 Per-app integration sketches

#### Storia (SSR, light DOM, publisher themes; one origin for player, console and discover)
```js
// player page (SSR'd <x3ui-audiobook src=…> + <x3ui-command> definitions for static verbs)
const ui = install(document, {app: 'storia'});
const book = document.querySelector('x3ui-audiobook');
mediaCommands(ui, book.transport, {quick: {toggle: 99, back: 95, forward: 90, seek: 85, rate: 80}});
mediaSession(ui, book.transport, {policy: 'skip'});   // the page's one OS media session
ui.search.provide({id: 'chapters', label: 'Chapters', icon: 'chapters', minQuery: 0, documents: () => book.cues.map(c => ({id: c.id, title: c.title})), open: (d) => book.play(d.id)});
// reader modal opts into nook controls (rule §3.7)
reader.addEventListener('open', () => { const off = ui.commands.scope('reader', READER_CMDS, {priority: 5, layer: reader}); reader.addEventListener('close', off, {once: true}); });
// console: wizard steps as go commands; publications as a retrieving source. Discover: inline <x3ui-search>.
```
Nook default: **on** for the player (a single canvas where the corner replaces the `np-nav` bottom bar), **off** for the console (forms-heavy; palette via `Mod+K` only). SSR: `<x3ui-command>` elements render inertly (hidden) and register on upgrade, so the no-JS page loses nothing.

#### Tomo (prototyped in `tomo-mobile.html`)
```js
const ui = install(document, {app: 'tomo'});
mediaCommands(ui, audiobookEl.transport, {quick: {toggle: 99, seek: 85, rate: 80}});
mediaSession(ui, audiobookEl.transport);
ROUTES.forEach(([id, label, icon, key, prio]) => ui.commands.register({name: `go.${id}`, kind: 'go', label, icon, group: 'Go to', priority: prio, quick: prio >= 90 ? prio : false, keys: [`G ${key}`], current: c => c.route === id, run: () => navigate(id)}));
ui.commands.bindAll(document);   // mini-player buttons [data-command]
ui.search.provide({id: 'books', label: 'Books', documents: () => library.books()}); ui.search.provide({id: 'people', label: 'Authors & narrators', search: …});
// Settings: <button class="switch" data-command="nook.enabled">
```
```css
x3ui-nook-frame:state(floating) .app-nav { @media (width < 64rem) { display: none } }
```

#### Donki (shadow DOM everywhere, dodo 0.0.10)
- Commands are registered from JS per view (`ui.commands.scope('study', defs)` with `when: 'card.revealed'` for grades), and in-shadow buttons use `ui.commands.bind()`. Deck tables track focus (`ui.context.track(table, 'deck')`) so Space means next-row there and reveal elsewhere. Editability uses `composedPath()[0]` (DS §7.8), so typing in shadow fields never fires single keys (test-palette is the light-DOM analogue; nook rev 2 covered shadow fields).
- Study grades `1–4` take over the strip while studying (`scope('study', grades, {takeover: true})`). The mobile strip *is* the grade bar, dimmed until reveal.
- Search: `decks` (lexical document source) + `cards` with **hybrid** search, where the app embeds card text with its on-device stack in a Worker (`createSemanticEngine({embed})`). "food words" finds 食べる cards. CJK lexical works as-is (test-search).
- Nook default **off** on desktop (a single-column app with little chrome to reduce) and **on** on phones.

#### Plume Studio (prototyped in spirit by `nook-frame.html`)
- Nook default **on**. Auto docks into the status bar (`<x3ui-nook-dock>`; the fallback is a "Commands" button that opens search with `>`).
- The 45-button Produce/Story toolbars (`UI-DESIGN.md` audit) become bound buttons (`bindAll`), with `.extra` hidden under `:state(on)`. Nook off restores them with no remount.
- The recording scope takes over (`{takeover: true}`: stop, mark, retake) only while recording (test-nook-frame). Studio's own scope `plume.studio` adds its i18n catalogues to the same chain.
- Search: `scenes` + `lore` with hybrid search over plume's on-device models. A query like "who is the keeper's sister?" is where semantic earns its place.
- Alt-drag on the timeline is safe by §7.3. Timeline scrubbing uses `ui.gesture.drag(axis:'x')`.
- Migration deletes `.st-nook-band`, `--st-nook-strip`, `nookBlocked()`, the hand-written shortcut modal (→ `?` editor) and `nook-search.js` (→ a source).

---

## 14. What moved out of the nook rev-2 concept

| Rev 2 had | Now |
|---|---|
| `installNook(ui)` with `nook.register/registerAll/replaceGroup/scope/context/search.provide/ask/adopt` | `ui.commands.register/scope`, `ui.context`, `ui.search.provide`, pick asks. `nook.adopt` → `bindAll` |
| `@3sln/nook` package, `<nook-root>` / `x3ui-nook` | `@3sln/ui/nook`, `<x3ui-nook-frame>` + `<x3ui-nook-dock>` |
| `dock: '.selector'` option | `<x3ui-nook-dock>` element with fallback children |
| Tap-Alt sticky strip + `Alt+digit` | **Hold** Alt (passive overlay) + `Alt+digit` (§7). Tap does nothing |
| Find = nook-only | `<x3ui-search>` (nook includes it); the nook menu's field is an inline Find |
| `@3sln/nook/presets/player` | `mediaCommands()` in `@3sln/ui/media` |
| Nook writes Undo toasts at a fixed place | `@3sln/ui/toast` `toast(…, {undo})` through anchors `status` |
| Sequence overlay inside nook | `<x3ui-key-hints>` (keymap); nook only *anchors* it |
| Keymap editor inside nook | `<x3ui-keymap-editor>`; nook shows it for `?` |
| Storage `nook:v1:*` | `x3ui:v1:shared:nook`, `x3ui:v1:app:<app>:*` |
| "Nook is always there" | Opt-in per user, per-app default (C10) |
| **Kept unchanged:** kinds, stable slots + placeholders + takeover, mobile gesture geometry (48 px edge clearance, 35°, above-the-finger strip), 2-option flip / 3+ show options, the modal-suspend rule, the single-key switch, the IME rules, group semantics, `aria-keyshortcuts` | |

---

## 15. Design-system changes made this round (I own them; the DS designer was idle)

All of these are in `scratch/ds/x3ui.proto.src.js`, built by `build.sh` into `concepts/design-system/x3ui.proto.js`. The DS CONCEPT/SUMMARY carry a short note.

| Change | Why |
|---|---|
| `ui.context` (define/track/set/matches/specificity/label/active/target) | Contexts are core (§11) |
| `ui.keys`: `when` + `enabled`, specificity ranking, `identify()`, one key-identity rule (`keyOf`), `candidates()`, `cancel()`, `pending`, `keysOf()`, `format(combo, {t})`, `validate` reason `'context'` | §3.3, §7.5, §11 |
| **Bug fix:** `sequenceTimeout: Infinity` fired immediately (`setTimeout(fn, Infinity)` = 0) | Rev-1 ask |
| Sequences end on pointerdown, focusin and blur, and never continue in an editable | Review bug 12 |
| Mac ⌥/dead-key chords match (`Dead` is ignored only without a modifier) | §7.5 |
| `ui.layers.push(el, {surface})` + `isSurface(node)` | §3.1, §11.4 |
| Layers emit `change` for **plain** `dialog.showModal()` (dialog `toggle` + a focusin signature check; no observer) | Review bug 18 |
| Context changes fire `ui.keys` `live`, not `change` | A full keymap-editor re-render on every focus move was churn |

**Checks:** DS install checks 26/26 in Chromium and Firefox; screens and tokens pages have no errors (`scratch/ds/checks.mjs`, `checks-install.mjs`).

**Not done in the DS proto, to keep the diff reviewable:** physically moving toast and toolbar out of `install()`, and moving `ui.commands/i18n/gesture` from the components proto into the DS proto. The size script assigns each to its target layer.

---

## 16. Open questions (recommendations marked ★)

| # | Question | Recommendation |
|---|---|---|
| Q1 | Slide-up-to-scrub (maintainer leaning a) | ★ Keep as default with the safeguards. "Release, then tap" is one pref away. Device test still owed |
| Q2 | Core budget 30 KB min+gz: hold it, or 35? | ★ 30, with the cuts in §2.3. Re-measure on real code with `size-limit` |
| Q3 | `ui.confirm/prompt` in core or `/dialogs`? | ★ Core unless the budget forces it out (cut 3) |
| Q4 | Context weights (focus 4 / manual 2 / visible 1) | ★ As is. Add an explicit `rank` on a binding only if a real conflict resolves wrongly |
| Q5 | Palette `show-unavailable` default | ★ Hidden (maintainer); the attribute exists for help/teaching views |
| Q6 | Hierarchical i18n scopes in bab itself? | ★ Propose it upstream (`ChainCatalogue` option). Until then the chain walks parents |
| Q7 | Underlay default | ★ Opt-in now; WebKit run of `control-*.mjs` pending |
| Q8 | `x3ui-audiobook` name / final `@3sln/storia-player` | ★ As rev 1 |

---

## 17. Falsifiable claims (attack these)

1. **One registry, no drift:** a command's state, availability, context and shortcut agree on every surface (palette, nook-frame).
2. **No remount** on nook on/off/docked/floating (nook-frame, tomo).
3. **Hold-Alt never fires by accident, shows only live chords, never takes focus** (keymap and review suites, spoofed Mac + PC).
4. **One key-identity rule:** what the editor records fires on the same press on AZERTY, QWERTZ, Dvorak, Cyrillic and Mac ⌥ (review: 8 fixtures × 2 platforms, plus a recorder round-trip).
5. **Most specific context wins** on a shared key, through shadow roots (review, palette).
6. **Rows never move after interaction or 250 ms, and state ticks never reset the highlight** (search, palette, review).
7. **Every search source finalises:** error, timeout, or a failing engine inside hybrid (review).
8. **No keyboard trap; failures and counts are announced** (review, palette).
9. **Gesture ownership:** nothing under a nook swipe or a scrubber drag sees it; nook-off mid-swipe runs nothing (tomo, review).
10. **Nook lifecycle:** removing the frame leaves no stale `ui.nook`, `quick.N` or badges; a plain `showModal()` suspends it and anchors skip it (review, nook-frame).
11. **MediaSession:** pause-while-paused never plays; seekto seeks; dispose clears everything (review).
12. **Localisation:** shipped strings load lazily; app overrides beat them; gaps are filled by the same op and reported by `onMissing` (palette).
13. **Core ≤ 30 KB min+gz** after the named cuts. Today it is 32.2 KB in proto form (size script).

---

## 18. Verification and known gaps

`sh .claude/coord/scratch/arch/run-all.sh` (Chromium) and `… firefox`:

| Suite | Chromium | Firefox |
|---|---|---|
| test-palette | 33/33 | 33/33 |
| test-search | 16/16 | 16/16 |
| test-keymap (spoofed Mac + PC in both layers) | 48/48 | 48/48 |
| test-nook-frame | 26/26 | 26/26 |
| test-tomo (CDP touch) | 23/23 | n/a (CDP) |
| test-review (reviewer's repros + contexts, identity, MediaSession) | 62/62 | 55/55 (touch block skipped) |
| DS install checks | 26/26 | 26/26 |

The harness now **spoofs `navigator.platform` for both layers** (`lib.mjs` `platform:`), fixing the rev-1 gap where `?mac=0` never reached `ui.keys` (review bug 19). The `?mac=` query switch is gone. Size: `size/measure.mjs`. Controls for the underlay finding: `control-*.mjs`.

**Bugs found by my own tests this round:**
- `Object.assign` copied accessors by value: `ui.gesture.active` was a frozen empty array, so the rev-1 "no stray claims" checks were vacuous, and the `i18n.onMissing` setter did nothing.
- The surface layer was pushed after `showModal()`, so the palette lost the app's context.
- Toggling an element's `checked` re-registered the command and moved the highlight.

**Known gaps:**
- WebKit/iOS untested (gestures, `:state()`, `IntersectionObserver` thresholds).
- RTL not exercised.
- Real Windows Alt menu bar and screen readers unverified.
- `<x3ui-audiobook>` not prototyped.
- The storia reader layer scope is still nook rev 2's prototype.
- Element command labels can't be translated at runtime (by design: SSR renders them).
- Context tracking of *many* elements under one name (e.g. 500 rows) is untested for cost. The design tracks containers, not rows.

---

## 19. Prior art, where it changed a decision

Everything in the rev 1 table still holds (VS Code commands and keybindings + QuickPick, Raycast/Linear, cmdk/kbar, Algolia Autocomplete/DocSearch, Obsidian, iPadOS ⌘-hold, PowerToys Shortcut Guide, KeyTips, which-key, Media Session, AssistiveTouch). This round adds:

| Prior art | Took | Didn't take |
|---|---|---|
| VS Code `when` clauses (`editorTextFocus && !editorReadonly`) + its "most recently registered wins" tie-break | Named context keys, all-of with negation, chips in the keybinding editor | The expression language (ours: tags + a function escape hatch) and recency as the main tie-break (ours: weighted specificity) |
| VS Code restoring editor context for palette commands | Surfaces freeze context (§11.4) | — |
| gettext/ICU, `@3sln/bab` | Source text as key, String objects, `Intl` plurals, extraction | Dotted message ids |
| cmdk / DocSearch live regions | A polite status with counts and failures | — |

---

## 20. Review response (components-review.md)

| Review item | Response |
|---|---|
| Bug 1: duplicate names orphan the survivor (+ second palette or search removed) | **Fixed.** Registrations stack per name; sources stack per id. Tests: palette (dup, second palette), review (second search) |
| Bug 2: `hidden` unusable | **Fixed.** The element hides itself through its own shadow sheet. "Not listed" is `unlisted` |
| Bug 3: browse truncates at 50 | **Fixed.** A "Show N more" row expands the group |
| Bug 4: inline search traps Tab (WCAG 2.1.2) | **Fixed by removal.** No scope chips; Tab is never captured. Test: review |
| Bug 5: state churn resets the palette | **Fixed.** `change` repaints rows in place; only `registry` re-queries, keeping the highlight. Test: palette (ticks every 120 ms) |
| Bug 6: toggle via Enter moves rows | **Fixed.** No recents insert on "stay"; element `checked` is a state event, not a re-registration |
| Bug 7: nook quick-row loses focus on ticks | **Fixed.** Diff-paint. Test: review |
| Bug 8: no live region | **Fixed.** Polite status in the shell (palette, search, nook menu) |
| Bugs 9–11: failing / hanging source, failing embed | **Fixed** by the failure contract (§3.4). Tests: review ×4 |
| Bug 12: sequence completes inside a field | **Fixed in DS:** ends on pointerdown/focusin, never continues in an editable. Test: review (Mac + PC) |
| Bug 13: fake Escape on blur | **Fixed:** real `ui.keys.cancel()`. Test: review |
| Bug 14: recorder vs matcher on AZERTY/QWERTZ | **Fixed:** one rule, `ui.keys.identify`; `format` no longer re-maps letters. Tests: 16 fixtures + round-trip |
| Bug 15: `Alt+,` dead on Mac | **Fixed by the same rule** (non-ASCII → layout base char → US by code). Test: review |
| Bug 16: removed frame leaves `ui.nook` | **Fixed:** full disconnect. Test: review |
| Bug 17: nook off mid-swipe still runs the item | **Fixed:** in-flight gestures abort on mode change; `runQuick` re-checks. Test: review |
| Bug 18: plain `showModal()` not suspending; `rect()` providers skip the inert check | **Fixed** in DS layers and anchors. Tests: review, nook-frame |
| Bug 19: platform spoof didn't reach `ui.keys` | **Fixed** in the harness (`addInitScript`); every keymap/review check runs spoofed Mac + PC |
| Bug 20: search listener leak; dock label-in-name; `role=switch` bind | **Fixed** (leak, label). `bind()` on non-button switches is unchanged (use a `<button aria-pressed>`) |
| Bug 21 / C14: MediaSession wiring | **Fixed:** `mediaSession()` owner (§3.8). Tests: review ×3 |
| C3/C11: anchors public | **Taken:** internal |
| C4: one handler style per path, ~10 attributes | **Taken:** `x3ui-invoke` for elements, `run` for JS; 12 attributes; `el.run`/`el.when` gone |
| C9: Mod-hold off on Mac | **Taken** (pref `holdMod`) |
| C12: cut "hidden" | **Taken** |
| C13: underlay opt-in; `claim()` auto-release or private | **Taken both:** opt-in, auto-release on up/cancel, `claim` private (`drag()` is the API) |
| Simplification: `quick` explicit, takeover as scope option, fold `go`, defer media elements | **Taken** |
| Classes not data attributes | **Taken:** `.x3-unavailable`, `aria-description`, `:state(docked)`, no `data-mode`/`data-x3-app` (app id via `install({app})`) |
| Memoise `asSource().documents()` | **Taken** (per change) |

---

## 21. Decided by default (maintainer may veto any)

1. `quick: number|true|false` explicit; `priority` = list order only; takeover = `scope(…, {takeover: true})`.
2. `go` folded into `do` (`href`, `current` on any kind).
3. Two handler styles: `x3ui-invoke` (elements) and `run` (JS).
4. `<x3ui-command>` trimmed to 12 attributes; ranges and dynamic labels in JS only.
5. Anchors internal; `gesture.claim` internal (`drag()` public).
6. Scope chips dropped from search (sections plus `>` only).
7. `x3ui-media-rate/time/transport` deferred; the scrubber stays.
8. Handle mode "hidden" cut.
9. Underlay opt-in.
10. Mod-hold off by default on Mac.
11. `@3sln/ui/media` owns MediaSession (`mediaSession()`); storia's skip policy is the default.
12. Toast and toolbar are compositions (maintainer named toast; toolbar by the same test).
13. Context weights focus 4 / manual 2 / visible 1; surfaces freeze context.
14. i18n scopes hierarchical; shipped catalogues lazy and self-refreshing.

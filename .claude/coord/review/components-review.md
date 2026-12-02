# Composite components (concepts/components rev 1): independent review

Reviewer: independent agent, 2026-12-01. Inputs: SUMMARY, CONCEPT, 5 demos, `x3ui-components.proto.js`, the DS and nook concepts, research and earlier reviews.
Scripts: `.claude/coord/scratch/components-review/r-*.mjs`. Run with `node r-<name>.mjs [firefox]`. A line marked `BUG` is a finding. Screenshots are in `shots/`.
Baseline: `arch/run-all.sh` passes 130/130 for me as well (`baseline.txt`).

## Bottom line

The decomposition is right, and it beats both nook rev 2 and what the apps do today. Commands as the model, surfaces as views, one quick-pick shell, sources as sections, nook as opt-in CSS-state chrome and gesture ownership in core are all decisions I would keep. The hold-Alt controller is the first version that survives every chord case from the nook review on emulated Mac and a properly spoofed Windows.

The prototype is less finished than "130/130" suggests. The suite tests the happy path the author designed, and what breaks is the edges:
- **Lifecycle.** Removing duplicate or second instances unregisters things that are still wanted.
- **Background state churn.** A playing book resets the palette highlight and steals keyboard focus from the nook.
- **Failure paths.** A source error reads as "No results", and a failed embed leaves a spinner running forever.
- **Accessibility.** The inline search traps Tab, and no surface has a live region.
- **Cross-layout key recording.**

None of these needs a design change. Six of them are ~1-line fixes, and the rest are contract additions. The real design debts are:
- API surface: three ways to handle a command, and a magic `priority` number.
- One overstated verification claim: the "PC" emulation never reached DS `ui.keys`.

## Verdict per major decision

| # | Decision | Verdict | Reason |
|---|---|---|---|
| C1 | One package with subpaths, plus DOM-free `@3sln/audiobook` | **Keep** | Tomo's server imports m4b/lpf in Node, which settles it. Subpaths with idempotent `define` are the cheapest coupling model for one author. |
| C2 | Commands are the model, surfaces are views | **Keep** | Verified that state, availability and shortcut agree across the invoker, a shadow-root `bind`, the palette and the strip. This is the main win over today's apps (studio `nookBlocked()`, tomo's hand-wired mini-player). |
| C3 | commands/anchors/gesture in DS core | **Keep commands and gesture; adjust anchors** | Anchors have exactly two purposes and one non-default provider (nook). Ship them as a small internal seam used by toast and hints, and don't promote them to public API until a second provider exists. |
| C4 | `<x3ui-command>` plus native invokers | **Adjust** | The element is right for storia SSR and docs pages, and it works inside shadow roots. But: `hidden` can't mean "not listed" (bug 2); duplicate names orphan the survivor (bug 1); ~22 attributes is too many; and three ways to handle a command (`run`, the `x3ui-invoke` listener, `el.run`) is one too many. Pick `x3ui-invoke` for elements and `run` for JS. |
| C5 | Palette and search share `ui.pick` | **Keep** | Prior art agrees (VS Code QuickPick, Raycast, Linear). The shared shell also means the shared bugs (ticks, Tab trap, live region) get fixed once. |
| C6 | Sources retrieve or supply documents; the app picks the engine; no cross-source merge | **Keep** | It matches Algolia Autocomplete and is the right call for semantic search (plume, donki). **Add an error/timeout contract**, because bugs 9–11 come from that missing piece. |
| C7 | 250 ms settle, then append-only; highlight tracked by key | **Keep the rule; fix the implementation** | The rule holds for streaming sources. It is broken by the shell's own re-query on `commands` change (bug 5) and by the recents insert after a toggle (bug 6). |
| C8 | Keymap = `ui.keys` + subpath, no second registry | **Keep** | — |
| C9 | Hold Alt 450 ms / Mod 900 ms, passive, cancelled by anything | **Keep Alt. Mod-hold: keep but default it off on Mac** | All chord cases pass, including Windows-spoofed (`r-realpc.mjs` 4/4) and AZERTY Alt+& (`Digit1`). ⌘-hold is iPadOS's gesture, but macOS users rest on ⌘ while thinking. It is harmless (passive), but the "flash" telemetry the concept wants should come first. |
| C10 | Opt-in nook; the app hides chrome via `:state()`; `x3ui-nook-dock` fallback | **Keep** | This is the best idea in the concept: no remount, and the conventional UI is the default. It costs the app one CSS rule per piece of chrome. Two edges: a release after the nook is turned off still runs a quick item (bug 13), and the `data-docked` attribute is a public styling hook (see "Classes"). |
| C11 | Anchors by purpose | **Adjust** | The idea is fine. The implementation skips the modal/inert check for `rect()` providers, and nook only provides `rect()`. So under an app modal the toast still anchors to the nook (bug 14), which contradicts §6.2 and claim 9. |
| C12 | Handle auto/docked/floating/hidden | **Keep, cut "hidden" for v1** | Hidden (keys only) is a fourth state for a minority that already has `Alt+M`, `Mod+K` and nook off. Every state multiplies the anchor and test matrix. |
| C13 | Gesture ownership: Rule A plus exclusive claim | **Keep the rule; make the underlay opt-in now** | I reproduced the author's finding: with the underlay off, two fingers on the scrubber leak nothing (`r-nook` D). Also, `claim()` documents an "automatic release on pointerup" it doesn't implement (only `drag()` releases). Either implement it or make `claim()` private and have consumers use only `drag()`. |
| — | Slide-up-to-scrub with safeguards | **Keep (maintainer's lean)** | The nook review's M1 misfire is fixed: dwell plus perpendicular lift plus commit-only-after-scrub plus Undo, and the tomo tests pass. A device test is still owed. |
| C14 | Storia player split three ways | **Keep the split; fix `mediaCommands`' session wiring** | 1. `play` and `pause` both call `toggle`, so a lock-screen or Bluetooth "pause" while the transport thinks it's paused **starts** playback. 2. No `seekto`, `setPositionState`, metadata or `previoustrack`/`nexttrack` policy. 3. The disposer leaves handlers bound, and two transports overwrite each other. MediaSession is a page singleton, so it needs an owner ("active transport"), not a side effect of `mediaCommands()`. |
| — | Names (`x3ui-nook-frame`, `x3ui-command-palette`, `x3ui-audiobook`…) | **Keep** | They are clear, and `x3ui-command-palette` vs `palette` is a good catch. |
| — | Classes, not data attributes, for styling hooks | **Not followed** | Public hooks set on app or light-DOM elements: `data-unavailable`, `data-why` (bound controls), `data-docked` (dock), `data-mode` (frame, "tests only" but readable), and `data-x3-app` as the app-id source. Use `:state()`/classes (`.x3-unavailable`) and keep the reason in `aria-description` or the tooltip, not `data-why`. Shadow-internal `data-hot`/`data-off` are fine. |

## Bugs (with repro)

Unless noted, every finding below reproduces identically in Chromium and Firefox (`r-commands.mjs firefox`, `r-search.mjs firefox`).

| # | Sev | Bug | Repro / evidence |
|---|---|---|---|
| 1 | High | **Duplicate names orphan the survivor.** Register A, then B with the same name ("newest wins", plus a warning). Removing B unregisters the name entirely while A is still in the DOM. The same pattern breaks the singleton-ish elements: removing a second `<x3ui-command-palette>` drops `palette.open` (Mod+Shift+P is dead), and removing a second `<x3ui-search commands>` deletes the `commands` source from the first. Likely in practice: route-level mounts, lazy panels, HMR. Fix: a stack per name (or a refcount per source id) that pops back to the previous registration. | `r-commands` 1 and 9; `r-search` 5 |
| 2 | Med | **`hidden` is unusable.** The element sets `this.hidden = true` on itself to stay invisible, so the spec's `hidden` attribute ("registered but not listed") can't be told apart, and every command is listed. The proto actually reads `data-no-palette`. Fix: hide via `:host{display:none}` or a UA-ish sheet and use a `palette="false"`/`unlisted` attribute. | `r-commands` 2 |
| 3 | Med | **Browse mode silently truncates groups to 50.** With 500 commands in one group, the empty query shows 50 and no "more". Query mode is fine (12 ms/query with 507 commands in Chromium, ~36 ms/key in Firefox). | `r-commands` 4 |
| 4 | High (a11y) | **Inline `<x3ui-search>` traps Tab.** `scopes` always includes "All" plus ≥1 source, so Tab and Shift+Tab cycle scopes and never leave the field (WCAG 2.1.2). This hits Discover's visible field, i.e. the most common placement. Fix: no Tab hijack in inline mode; scope via `Alt+←/→` or the chips as real tab stops. | `r-search` 4 |
| 5 | High | **Background state churn resets the palette.** Any `ui.commands` change re-runs `query()`, which clears the highlight back to row 0 and rebuilds every row. `mediaCommands` fires a change every 500 ms while a book plays, so the palette is unusable by keyboard in tomo/storia while listening, and screen readers re-announce. Fix: on `change`, repaint row state in place (labels, checked, disabled) and keep keys and the highlight. Re-query only on registration changes. | `r-commands` 6 (sel `#4` → `#0`) |
| 6 | Low | **Toggling a switch with Enter moves rows.** The palette stays open, but the "Recently used" section is inserted above. Italic appears twice and the highlighted row jumps from index 1 to 0. Fix: don't add to recents (or don't re-query) on `stay`. | `r-toggle.mjs` |
| 7 | High (a11y) | **Nook quick-row loses keyboard focus every player tick.** `#paintQuickRow` replaces the buttons on each `commands` change, so focus drops to `<body>` within 500 ms. | `r-nook` C |
| 8 | Med (a11y) | **No live region** in the palette, search or nook menu: result counts, "No results" and a source loading or failing are silent to screen readers. cmdk, DocSearch and Algolia all ship one. | `r-commands` 8, `r-search` 6 |
| 9 | Med | **A failing source reads as "No results".** `onSection(…{error})` is stored but never rendered. | `r-search` 1 |
| 10 | Med | **A hanging source spins forever.** There's no timeout or "still searching" state; the queued Enter also waits forever if it's the only source. My script's check passed by accident (the text "Slow server" matched), but the output shows `hang:0…` and 1 spinner after 3 s. | `r-search` 2 |
| 11 | High | **Hybrid plus a failing `embed()` (model not loaded) leaves the section pending forever**, even though lexical rows painted. The engine error is only `console.error`-ed and the section is never finalized. In plume/donki, on-device models fail to load routinely (first run, low memory). Fix: per-engine try/catch inside `hybrid()` that yields lexical as final, plus a `final` + `error` for sections in `run()`'s catch. | `r-search` 3 |
| 12 | High | **An infinite sequence timeout plus no cancel-on-pointer/focus lets a pending sequence complete inside a text field.** Press G on the page, click into a field and type "d": `go.decks` runs and the "d" is swallowed. The concept says "waits until Esc, click, blur", but only blur is wired. This is a regression created by fixing nook review D9 (indefinite wait). Fix: cancel the sequence on `pointerdown` and `focusin`, and in DS `onKey`'s pending branch apply the editable check. | `r-keymap` 1 (Mac and PC) |
| 13 | Med | **The sequence cancel is a synthetic Escape keydown on `document`.** Every window blur (Alt+Tab, clicking devtools, an iframe taking focus) delivers a fake Escape to app listeners. Expect discarded edits, closed menus and cancelled recordings in studio. Fix: the DS `ui.keys.cancel()` ask; until then, never synthesize. | `r-keymap` 2 |
| 14 | Med | **The keymap editor records physical letters, but DS matches non-Alt letters by `e.key`.** On AZERTY, Ctrl + the key labelled A records `Mod+Q` and is refused as "reserved by the browser". Ctrl+Z would record `Mod+W`, and on QWERTZ Y and Z swap. Alt chords are consistent (both use code). Fix: record with the same rule the matcher uses (letters by `e.key` unless Alt or non-ASCII; digits by code). Separately, DS `format()` displays letters via `getLayoutMap()` by code while matching by key, so displays are wrong on AZERTY for A/Q/Z/W/M. | `r-keymap` 3 |
| 15 | Med | **`Alt+,` (nook options) never fires on Mac.** ⌥, types "≤", and DS matches symbols by `e.key`. Fix: use `Alt+O` or match Alt+symbol by code on Mac. `Alt+M`, `Alt+S` and `Alt+digits` are fine. | `r-keymap` 5 [mac] |
| 16 | Med | **Removing the nook frame leaves `ui.nook` set**, so hold-Alt still shows badges 1–6 whose Alt+digits are unregistered. The same staleness affects `ownsLayer`. Fix: clear `ui.nook` on disconnect, and stop listening for window `resize`/`pointermove`. | `r-keymap` 8 |
| 17 | Med | **Nook turned off mid-swipe still runs the hot quick item on release** (`invoke go.search ← strip` after `nook: off`; the view changed under the user). The cleanup itself is good: the strip closed, no underlay, no claim. Fix: `runQuick` must re-check `prefs.enabled`/mode and closure validity, and `#apply` should cancel an in-flight strip gesture. The trigger can be a Settings switch on a second touch, a rotation that moves docked → floating, or app code. | `r-nook` A, demo log |
| 18 | Med | **Under an app `<dialog>.showModal()` at phone width, `anchors.resolve('status')` still returns `nook`, and the handle stays visible.** Two causes: (a) `resolve()` runs the inert check only for `element` providers, and nook registers `rect()`; (b) DS layers emit `change` for popovers and `close`, but not when a native dialog opens, so `#onLayers` never suspends. The existing test passes because it opens its confirm through `ui.layers`. Claim 9 ("modal → skipped") is false for plain dialogs. | `r-nook` B |
| 19 | Low | **The "Mac + PC" keymap verification only emulated PC in the components layer.** `?mac=0` doesn't reach DS `ui.keys` (`isMac` stays true from `navigator.platform`, so Mod = ⌘ and the display shows ⌘Z). With `navigator.platform` spoofed to Win32 in both layers, the core cases do pass (`r-realpc.mjs` 4/4), so this is a verification gap, not a behaviour bug. The deck's `?mac=` driver needs the same fix. | `r-platform.mjs`, `r-realpc.mjs` |
| 20 | Low | Code-read only: `X3Search` adds a `commands` change listener that is never removed (leak per reconnect). `x3ui-nook-dock`'s cell has `aria-label="Nook"` while its visible text is "More" (WCAG 2.5.3 label-in-name). `bind()` reads `control.value` on `<a>`/`<button>` without a value, and that's fine, but `bind()` on a `role=switch` div isn't handled. | — |
| 21 | Med | Code-read only: `mediaCommands` MediaSession wiring, as in the C14 verdict (pause → toggle can start playback; no `seekto`; handlers never cleared). | proto L1885–1892 |

Earlier-review regressions checked:
- Nook review M1 (arc misfire) and D1–D3 (Alt reactions): fixed, and they stay fixed.
- D4 (AZERTY Alt+M) and Alt+digit: fixed.
- D9 (sequence wait): fixed, but it introduced bug 12.
- #5 "recorder stores what was physically pressed": implemented without reconciling with the matcher, which is bug 14.
- IME (input never rebuilt; no query mid-composition): holds (`r-search` 7).

## Top 10 changes, ranked by impact

1. **Make the quick-pick and nook surfaces churn-proof** (bugs 5, 6, 7): diff-paint state into existing rows and buttons, and re-query only on registration changes. Without this, the media apps (tomo, storia, plume Produce) can't use the palette or the nook keyboard path while playing.
2. **Registration stacks and refcounts** for commands, sources and element-registered shortcuts (bug 1). "Newest wins and the oldest dies" will cause unreproducible user reports.
3. **Search failure contract**: a `final` + `error` for sources and engines, a per-source timeout with a "still searching" row, engine errors isolated inside `hybrid()`, and an error row instead of "No results" (bugs 9–11).
4. **Accessibility pass on the shell**: no Tab hijack in inline mode, a polite live region ("5 results", "Catalogue unavailable"), and label-in-name for the dock cell (bugs 4, 8, 20).
5. **Sequence safety**: cancel on `pointerdown` and `focusin`, editable check on continuation, and a real `ui.keys.cancel()` instead of the fake Escape (bugs 12, 13). This is a DS ask; promote it from "ask" to "blocker".
6. **One key-identity rule** shared by the matcher, the recorder and `format()` (bug 14), plus a Mac Alt+symbol audit of every default chord (bug 15). Put the rule in one DS function and test it with AZERTY/QWERTZ/Dvorak event fixtures.
7. **Fix the modal and anchors path for native dialogs** (bug 18): apply the inert check to `rect()` providers, and have DS layers observe `dialog[open]` (MutationObserver or `toggle` on dialogs). Then re-run claim 9 with a plain `showModal()`.
8. **Media session owner**: `ui.media.session(transport)` with explicit play/pause, `seekto`, `setPositionState`, metadata, and storia's prev/next policy, disposed on transport change (C14).
9. **Shrink the API a developer learns** (see "Simplification"): one handler style per registration path, and `quick` instead of priority thresholds.
10. **Lifecycle hygiene for the nook**: clear `ui.nook` on disconnect, cancel in-flight gestures on mode change, and re-check before `runQuick` (bugs 16, 17).

## Simplification opportunities (what could be cut)

- **Concept count today.** To use the whole set, an app dev learns ~19 concepts:
  - install `{app}`
  - commands with 5 kinds, `label`/`icon` as functions, `when` + `unavailable`, `keys`, `group`, `priority` and its thresholds, `quick`, `scope` + `layer`, and `context`
  - three handler styles
  - invokers
  - `bind`
  - palette, search sources (retrieve / documents / suggest / toResult / open), and engines
  - keymap `load`
  - nook frame + states + dock + CSS rules + `--x3-app-inset-bottom`
  - anchors and `gesture.drag`
  - `mediaCommands`

  Today's apps each hand-roll 3–5 of these, so this is still a net reduction for studio and tomo. For storia's console and donki desktop (nook off), the minimum is 4: install, register, palette, sources. That's good. Keep the docs layered that way.
- **Cut `priority` as a nook control.** Today it does four jobs: list order, ≥ 60 = strip candidate, ≥ 100 = takeover, and ×100 key priority via scope. Make the strip explicit with `quick: number|false`, and make takeover a scope option (`scope('recording', defs, {takeover: true})`). Keep `priority` for order only.
- **Cut `go` as a kind.** It's `do` plus `href`/`current`. `current` can live on any kind.
- **Cut the handler styles to two.** The element uses the `x3ui-invoke` event plus its default action. JS uses `run`. Drop `el.run`/`el.when` properties (or document them as the JS registration in disguise).
- **Cut handle "hidden"** (C12) and **the underlay as a default** (C13). Keep `claim()` private behind `drag()`.
- **Cut `anchors` as a public API** for v1 (C3/C11). It's an internal seam between toast, hints and nook.
- **Cut `show-why`, `settle=` and `scopes` chips from the public attributes** until someone needs them. Scope chips are what cause the Tab trap.
- **Defer `x3ui-media-rate/time/transport`.** Only the scrubber is proven, and `mediaCommands` plus `bind()` already cover buttons.

Bundle and runtime: the proto is 136 KB unminified for everything. Core's share (commands + gesture + anchors) is plausibly ≤ 8 KB min, and the subpaths are lazy from nook, so the cost is acceptable. Runtime hot spots:
- Every `commands` change rebuilds the palette and the quick row (see #1).
- `asSource().documents()` re-indexes every command on each keystroke. That's fine at 500 (≤ 12 ms) but should be memoized per change.

## Per-app fit (short)

- **Tomo**: fits well. The tab bar plus dock plus default off is exactly right. Blockers: bugs 5 and 7 (playing book), and the MediaSession pause bug.
- **Storia**: `<x3ui-command>` for SSR verbs and an inline Discover search fit. The reader-layer scope is still unprototyped. Inline search hits bug 4 immediately.
- **Donki**: shadow DOM everywhere, so it relies on `bind()` and `register()`, which works. Its study keys (1–4, Space) depend on the editable checks (OK). For AZERTY and QWERTZ learners (a language app!), bug 14 matters most here.
- **Plume/Studio**: the biggest win (deletes `nookBlocked`, the shortcut modal and `nook-search.js`). Risks are bug 13 (fake Escape cancelling a recording or edit) and bug 11 (on-device model not loaded).

## Questions for the maintainer (with recommendation)

1. **Mod-hold on macOS**: on by default or off? *Rec: Alt-hold on everywhere; ⌘-hold off by default on Mac, on for PC Ctrl. Revisit with cancel-after-show data.*
2. **Should the inline search have scope chips at all?** *Rec: no for v1. Use sections only, plus the `>` prefix for commands. That removes the Tab problem by construction.*
3. **Is `<x3ui-command>` worth its ~22 attributes, or should it carry only identity, label, kind, keys and options, with the rest in JS?** *Rec: trim it to ~10. SSR pages need declaration, not configuration.*
4. **Underlay**: keep it on per the original rule, or accept the measured result? *Rec: off by default now. On only for sheets whose owner hides mid-gesture, pending a WebKit run.*
5. **Handle "hidden" mode**: ship it? *Rec: no for v1. Nook off already serves keyboard purists.*
6. **MediaSession ownership**: should `@3sln/ui/media` own the page's session (one active transport), or leave it to `@3sln/audiobook` as today? *Rec: UI-side owner, with storia's skip-not-chapter policy as the default option.*

# Nook redesign: key decisions (rev 2; details in CONCEPT.md, review response in §15)

1. Model: one nook in every 3sln app, docked as the bottom bar's end cell or floating bottom-left/right. It holds the app's verbs (go, do, toggle, choice, range) plus search. There are three depths: Quick, Everything, Find.
2. Removed: settings, the dial, panels, command/arg forms, feedback, 8 positions, timing gesture modes, the attention pulse, `--nook-*` tokens. Rev 2 also removes hold-Alt, release-to-cycle on 3+ option choices, and export/import (deferred).
3. One JS registry (`installNook(ui)`: `register`, `scope`, `search.provide`) feeds every surface. A surface appears only if fed; no gesture ever goes dead.
4. Quick slots are stable within a scope. Items whose `when` is false stay in place, dimmed, with an `unavailable` reason. Context groups never enter below priority 100. Priority ≥ 100 is a scope takeover (donki grading, Studio recording).
5. Find is one field (`Mod+K`; `>` or `Alt+P` for actions). Top hit comes from actions only, decided once. Providers append below, duplicates merge via `dedupe`, and an early Enter waits for the first row.
6. Mobile: swipe sideways for the strip (above the finger, highlight follows). Swipe up/diagonal or tap for the menu. Hold until the ring fills then release for the nook menu; hold then move is still a swipe.
7. Rest 150 ms on a choice or range, then slide up (measured perpendicular to the swipe line), to expand. A range commits only after a sideways scrub, with Undo. Rising thumb arcs no longer seek.
8. Release on a 2-option choice flips it. With 3+ options, release shows tappable options; no hidden cycling.
9. Geometry: handle centre ≥ 48 px from the side and the hit area extends inward only (Android back inset is unreadable from the web). The docked cell keeps 48 px at 320–430 px.
10. Tomo keeps its tab bar and the nook is its fifth cell ("More"). Studio docks in its status bar on desktop.
11. App modals suspend nook. A modal can opt in with `nook.scope(name, items, {layer})`: nook then mounts in the layer's container with only that scope (the Storia reader's text size, theme, play, close).
12. Desktop quick items: a clean Alt tap (< 350 ms, no other key, modifier, pointer or wheel) opens badges 1…N left to right, and a digit picks. `Alt+digit` runs an item directly. This meets the maintainer's "Alt surfaces numbered quick items, a digit selects".
13. Alt+Shift (layout switch), ⌥⌃ (VoiceOver), Option-click/Alt-drag and Alt+Tab never open the strip.
14. Dispatcher mirrors `ui.keys`: bubble phase, honours `defaultPrevented`, editable check via `composedPath()[0]` (shadow DOM), no repeats unless opted in, and Space/Enter/arrows belong to a focused control.
15. Matching: digits by physical code. A printable ASCII `e.key` wins even with Alt held (Windows/Linux AZERTY). A non-ASCII key falls back to the code via `getLayoutMap`. The last rule is a proposed refinement of the DS ruling.
16. Sequences (`g x` go, `c x` create): overlay after a 300 ms pause, then no timeout. Dead ends swallow and explain plain keys; modified chords pass through (DS ruling). Prefix clashes are refused.
17. Keymap editor: reserved keys with reasons (including `Alt+1…9`), duplicate replace/swap, prefix and dead-key refusal. Persisted per app. A shared single-key-shortcuts switch covers WCAG 2.1.4.
18. Storage: `nook:v1:shared` (side, sensitivity, haptics, singleKeys, hints) and `nook:v1:app:<id>` (keys, pins, recents). The first-run hint "Tap or swipe · Left-handed?" sets side in one tap.
19. DS seams in use: `--x3-*` tokens, `defineIcon`, `ui.keys` (`validate`, `configure`, `priority`, `deadEnd`), `ui.layers` (passive, modal, container), single instance, `--x3-overlay-inset-bottom`.
20. Still asked of the DS: `--x3-overlay-inset-inline`, `sequenceTimeout: Infinity`, `contextMenu` open-on-release for touch, and the Alt + ASCII matching refinement.
21. Play/Pause is a `do` with a dynamic label. Toggles have static labels. Menu and Find groups are ARIA groups; shortcuts go in `aria-keyshortcuts`, not the name.
22. Open taste calls are in CONCEPT §11, reviewer and me side by side: slide-up for ranges, element name (`x3ui-nook` or `nook-root`), desktop show-button pref, "More" label.
23. Falsifiable claims in §12: arc-safe slide-up, 35°, no occlusion, stable flicks, no accidental Alt, stable Find, 48 px edge clearance.
24. Prototypes: mobile.html (Tomo, tab-bar dock or floating, reader scope, suspended confirm, debug `D`) and desktop.html (Donki, tap-Alt, Find, sequences, keymap).
25. Verified headless: 43/43 mobile and 60/60 desktop checks, and the reviewer's scripts re-run clean. One gap remains: Mac AZERTY needs `getLayoutMap`.

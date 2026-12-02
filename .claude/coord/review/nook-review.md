# Nook redesign: independent review

Reviewer: independent design reviewer, 2026-12-01. Inputs: `requirements.md`, `concepts/nook/{CONCEPT.md,mobile.html,desktop.html}`, `research/{nook,apps}.md`, `concepts/design-system/` (incl. `x3ui.proto.js` `ui.keys`).
Evidence: `.claude/coord/scratch/nook-review/{mobile-wargame,desktop-wargame,desktop-strip-shift,desktop-space-focus}.mjs` (CDP touch at 390/320/430 px; keyboard-only desktop; raw `KeyboardEvent`s for AZERTY/Mac). Screenshots are in `.claude/coord/scratch/nook-review/shots/`.

## Bottom line

The model is right: one corner, verbs not nouns, one registry, three depths, and surfaces that appear only when something feeds them. It meets nearly every requirement, and the desktop Find/menu look and work like a good Linear/Raycast palette. Two mechanisms are not ready, though, and both fail in exactly the scenarios the concept says it is built for:

1. **Lift-to-expand misfires on the concept's own thumb-arc model.** A 15–25° rising sideways swipe (the concept cites this to justify 35°) passes over Seek, enters scrub mode, and **seeks the audiobook back 4 minutes on release**.
2. **The bare-Alt quick strip reacts to every Alt use that isn't a nook command.** Alt+Shift (the Windows layout switch), Option-drag, and VoiceOver's ⌃⌥ all pop the strip and steal focus. On AZERTY, Alt+M doesn't open the menu.

Fix those two, plus strip-position stability, and the rest is polish.

What's good, briefly: verbs/nouns split (D1); the registry-derived optional surfaces (D3); the pull-model `ctx` (no reactive coupling across dodo 0.0.10–0.2); `>` in a single Find (VS Code's proven pattern); the 300 ms sequence reveal; prefix-clash refusal; the keymap editor's reserved-key reasons and swap/replace; geometry-based blind flicks (they work: a single coalesced 170 px move picks slot 3 correctly); scope takeover for donki grading; the shared player preset; deleting dial/panels/forms/feedback/8 positions/`--nook-*`; and the top layer + `--x3-*` only.

## Requirements conformance

| Requirement | Status |
|---|---|
| Drop settings → nav + operations; learn once | Met (D1, D2). |
| Palette, quick items, omni search each optional | Met (D3). Omni search "appears only if used": met. |
| Customisation in localStorage, app-independent | Met. Export/import is extra scope (see Q-C). |
| Nook's own context menu: guide (device-specific), keymap | Met (hold / right-click / `Alt+,`). |
| Mobile: no vertical-swipe-for-settings; up/diagonal → full annotated grouped menu | Met. |
| Mobile: horizontal → icon-only strip of N, highlight follows finger, icons above finger | Met, plus two unrequested additions (tap, lift). Lift is the source of the worst bug. |
| Desktop: central registry, remappable, sequence candidates near the nook | Met. The 300 ms reveal delay is a justified deviation. |
| Quick items via Alt/Opt or Ctrl/Cmd+Q with digit badges | Alt chosen, and rejecting Cmd/Ctrl+Q is correct. But hold-Alt has conflicts (bugs D1–D3). |
| "Everything has a default shortcut" | **Partly.** All nook surfaces have one. Many app items (Export deck, Sync, Theme) have none and are reachable only via menu/Find. Needs a taste call (Q-F). |
| All nook UIs keyboard-navigable | Met, except Space/arrows being stolen from focused app controls (D6). |
| Think outside the box for the four apps | Met (donki thumb grading, reader text-size scrub, wizard `g 1…n`, Studio zoom). **Gaps:** Tomo's mobile bottom tab bar and Storia's modal reader overlay are not reconciled (§Scenarios). |
| Every shipped component is a custom element; DS prefix `x3ui-` | Q13 proposes `<x3-nook>`, but the DS D1 reserves `x3ui-` for package elements and `--x3-` for tokens. Name it `<x3ui-nook>`, or justify a nook-owned prefix. |

## Verdict per major decision

| # | Decision | Verdict | Reason |
|---|---|---|---|
| D1 | Corner of verbs, not nouns | **Keep** | Clear, teachable, and keeps nook small. Caveat: content search for catalogue-first screens (Storia Discover, Tomo Search) is primary, so keep a visible search entry in the app that calls `nook.open('find')`. Don't make the corner the only way in. |
| D2 | Kinds go/do/toggle/choice/range | **Keep / adjust** | Good taxonomy. A toggle whose label flips (Play↔Pause) *and* shows a switch reads as "Pause: on". Toggles need a static label, or play/pause should be a `do` with a dynamic icon. |
| D3 | Surfaces derived from the registry | **Keep** | Correct. An app with no quick items must not leave a dead gesture: sideways should fall back to the menu. With search only, tap should open Find focused, not a sheet holding a lone field. |
| D4 | Palette + omni search = one Find, `>` for actions | **Keep / adjust** | Prior art agrees (VS Code `Ctrl+P` + `>`, Linear, Raycast, Arc). But the "top hit locks once" claim is false in code (bug D7), and registered `go` items duplicate provider results (D8). |
| D5a | Sideways strip, up/diagonal menu, 35° split | **Keep** | It's the maintainer's model and it works for 0° and 15° swipes. Tune 35° on devices as §12 says. |
| D5b | Tap opens the menu | **Keep** | Required for 2.5.1, screen readers and first-timers. AssistiveTouch uses the same pattern. |
| D5c | Hold 480 ms opens the nook menu | **Adjust** | A novice who rests the thumb for ~0.5 s before swiping gets nook *settings* (bug M3). The first-run caption says "Swipe or hold me", which sends first-timers to the meta menu. Show a hold ring, open on release only if the finger hasn't moved, and make movement after the hold cancel it and continue as a swipe. Change the caption to "Tap or swipe". |
| D5d | Lift on choice/range expands in place | **Adjust (gate it)** | It's the best mobile idea in the concept, and its trigger is wrong. A fixed 60 px lift from touch-down is crossed by any arcing swipe that travels past ~200 px (bug M1). Measure lift **relative to the swipe's own direction line**, require dwell (≥ 150 ms hot on that slot) before expanding, and never commit a range on release unless the finger moved horizontally inside scrub mode. Until it's device-tested, ship lift only for `choice`, and keep range scrub behind dwell. |
| D5e | Release on a choice cycles to the next value | **Adjust** | Cycling a 4-option Sleep timer or 5-option Speed by release is a hidden, error-prone side effect. Cycle only 2-option choices. Otherwise release should open the options column (the same thing lift shows). |
| D6 | Alt/Option as nook modifier (hold + tap + Alt+digit) | **Adjust** | Alt+digit and tap-Alt are fine (Office KeyTips are the Windows precedent for "tap Alt → badges"). **Hold-to-reveal plus sticky-on-release is the problem**: Alt is a pointer/OS modifier (Alt+Shift layout switch, Option-click/drag, ⌃⌥ VoiceOver, Alt+scroll) (bugs D1–D3). Make it tap-only: Alt down→up within ~350 ms, with no other key, modifier, pointer or wheel event in between. Keep Alt+digit as the direct path. |
| D6b | Desktop strip order: item 1 nearest the handle (right) | **Reject on desktop** | The badges read 6 5 4 3 2 1 left-to-right, against the keyboard's digit row (screenshot `d-alt-shift.png`). The thumb-distance argument doesn't apply to a keyboard. On desktop, order 1…N left-to-right whatever the side. |
| D6c | `Mod+K` Find, `?` keys, `g x`/`c x` sequences | **Keep** | GitHub/Linear/Gmail conventions, and the default set is well chosen. |
| D6d | 2.5 s sequence timeout | **Adjust** | A slow or motor-impaired typist (`g` … 2.6 s … `d`) loses the sequence (bug D9). Once the overlay is visible, wait until Esc, click, blur or another key (Vimium waits indefinitely). That also covers WCAG 2.2.1's spirit. |
| D6e | Dead end: swallow and explain | **Keep** | Predictable. Agree it with the DS `ui.keys` owner (the DS currently re-dispatches). |
| D7 | Strip never reorders | **Keep, but enforce it** | The rule is not enforced. Contextual items with priority 60–99 insert into the strip, so `Alt+3` is "New deck" or "Edit card" depending on row selection (bug D10). The Tomo preset's `when: !!c.book` collapses the strip before playback, which shifts every slot. Exclude context-scoped items below 100 in the engine, and render `when`-false strip items as disabled placeholders so positions hold (iOS Control Center behaviour). |
| D8 | Nook is the UI over `ui.keys` | **Keep** | Correct, and the DS seam is already better than the nook prototype's dispatcher (bubble phase, `defaultPrevented`, `composedPath()`, `e.repeat`). The production code must not copy the prototype dispatcher (bugs D5, D6). |
| D9 | Per-origin storage; export/import as the bridge | **Keep storage, defer export/import** | Keymaps and pins are keyed by per-app ids, so they don't transfer usefully. Only side, sensitivity and haptics do, and those take three taps to set. A JSON textarea is scope with almost no payoff (see Q-C). |
| D10 | Top layer, `--x3-*` only, no nook colours | **Keep** | Fixes the Studio token bridge and the dialog-covers-nook problem. |
| §3.1 | 44 px handle, ≥ 20 px from side, 56 px from bottom | **Adjust** | The hit area reaches 12 px from the edge, and the strip gesture is *the same shape as Android's back gesture* (inward from the side). Android's back inset grows with the user's sensitivity setting and can't be read from the web, so a mis-hit leaves the page. Move the handle centre to ≥ 48 px from the side, keep the hit area from extending outward, and use `max(…, env(safe-area-inset-left/right))` for landscape notches. |
| §3.1 | Bottom-left/right only | **Keep** | Correct. But Tomo mobile has a bottom tab bar, so define a "dock" mode (see top-10 #6). |
| Q12 | Single-key shortcuts on/off switch | **Keep** | It makes the 2.1.4 story airtight. |

## Bugs found in the prototypes

Severity: **H** = data/state loss or a blocking accessibility failure, **M** = wrong action or misleading UI, **L** = polish or prototype-only.

### Mobile (`mobile.html`, 390×844 CDP touch unless noted)

| # | Sev | Bug | Repro / evidence |
|---|---|---|---|
| M1 | **H** | Arcing sideways swipes trigger Seek scrub and **commit a seek on release**. At 20° toward Seek: `pos 751→656`. At 15–25° toward Speed (slot 5) the finger passes Seek with lift > 60, so Seek captures it: `pos 751→394`, "Jumped to 6:34", and speed is unchanged. | `mobile-wargame.mjs` §2; `shots/m-arc20-speed.png`. The concept's own §4.2 says thumbs rise 15–25°. At 222 px of travel that is 59–104 px of "lift", against a 60 px threshold. |
| M2 | M | In scrub mode the strip still highlights the *previous* slot (+30 shows hot while the panel says Seek). `updateStrip` sets `G.slot`, then returns into `enterExpand` without `paintStrip`. | `shots/m-arc20-speed.png`. |
| M3 | M | Press, pause 550 ms, then swipe sideways opens the **nook's own menu** instead of the strip. | §3; `shots/m-hesitate.png`. |
| M4 | M | The menu's quick row is **mirrored** relative to the strip: menu shows 1→6 left-to-right, the strip (right side) puts 1 at the right. The menu teaches the wrong positions. | `shots/m-menu-390.png` vs `m-arc20-speed.png`. |
| M5 | M | Strip vs menu count mismatch: the strip shows 5 slots at 390 px, but the menu shows a 6-icon quick row (clipped at the right edge, "Se…") and tags Search "strip 6". | §1 output: `strip slots=5 | quick row=6 | tags …strip 6`. |
| M6 | **H** | The menu's Find field is **rebuilt on every input event**, which breaks IME composition. Japanese input "たべ" becomes "たたべ", final value "たたべ食べ". Donki has Japanese decks. On iOS it will probably also bounce the keyboard. | §9 (`Input.imeSetComposition`). Same pattern in `rerenderFind`. Fix: render results into a sibling and never touch the input. |
| M7 | M | Range nudges in the menu are hard-coded `−5 min −1 min +1 min +5 min`. A text-size or zoom range (§7.3, §7.5) would show minutes. Range has no keyboard path on desktop at all ("future"). | §8; `rowHtml` line ~757. Use `step`/`format` from the item. |
| M8 | M | Releasing on a range without lifting toasts "Lift your finger to scrub". In everyday English "lift your finger" means *release*. The whole "lift" vocabulary collides with lift-off. | §12. Rename the gesture to "slide up" / "rise". |
| M9 | L | Zero registered items: the handle still shows, sideways opens an empty strip, and tap opens a sheet holding only a search field. The concept says the handle hides. | §10; `shots/m-zero-items-menu.png`. |
| M10 | L | Landscape phones (> 560 px wide) render the desktop review frame, shrinking the phone to about 160 px wide (1 slot). Landscape is untested. | `shots/m-landscape-speed-lift.png`. |
| M11 | L | Menu group headers are plain text (no `role=heading`/`group`), so screen-reader users can't jump between groups in a 15–76-row sheet. Item names include tag text ("Back 10 seconds … strip 2"). | §1b ARIA snapshot. |
| M12 | L | The first-run caption "Swipe or hold me" overlaps the strip and caption during the first gesture. | `shots/m-arc20-speed.png`. |

### Desktop (`desktop.html`, 1280×800, keyboard only)

| # | Sev | Bug | Repro / evidence |
|---|---|---|---|
| D1 | **H** | **Alt+Shift (the Windows input-language switch) opens the sticky strip and moves focus into it.** Bilingual users (donki's audience) hit this constantly. | `desktop-wargame.mjs` §1 → `surface=quick focus=qi hot`; `shots/d-alt-shift.png`. Cause: a modifier-only keydown returns `null` before `alt.used = true`. |
| D2 | **H** | Option/Alt held as a **pointer modifier** (Option-click to download, Alt-drag in a timeline) pops the strip after 180 ms, and it stays open after release. Fatal for Studio. | §2 → `during=quick, after=quick`. |
| D3 | **H** | **VoiceOver keys pressed Option-first (⌥ then ⌃) open the strip.** The AltGr guard only checks Ctrl-first. | §3 → `during=quick`. |
| D4 | M | **AZERTY (Win/Linux): Alt+M doesn't open the menu**, because the key labelled M is `code=Semicolon`. Alt + the key labelled "," opens it. On Mac AZERTY, ⌥ + "," (meant as `⌥,` nook options) opens the **menu**. Matching by `e.code` is applied on every OS, but only macOS mangles `e.key` under Option. | §4, §4b. Use `e.key` with Alt on Win/Linux. On Mac use `e.code` + `navigator.keyboard.getLayoutMap()` where available, for both matching and display. |
| D5 | **H** | **Typing in a shadow-DOM text field fires single-key shortcuts.** Typing "vis" into a `<textarea>` inside a shadow root gives value "vi", and `s` started a study session. Donki renders everything in shadow roots. | §5. Cause: `editable(e.target)` sees the retargeted host. The DS uses `composedPath()[0]`, so the prototype regresses it. |
| D6 | **H** | **Space on a focused app button is stolen** by a global Space binding. In study, focusing the "Spanish verbs" nav button and pressing Space reveals the answer instead of activating the button. The dispatcher runs at window **capture** phase before the widget. The player preset's Space/Arrow bindings would do the same to every focused button, slider and listbox in Tomo/Storia (2.1.1). | `desktop-space-focus.mjs` → `{view:'study', revealed:true}`. Fix: bubble phase, honour `defaultPrevented`, and never bind Space/Enter/arrows when focus is on an interactive element, unless the binding opts in. |
| D7 | M | **"Top hit locks once" is false.** For "to": @200 ms top hit is *Anatomy*, @500 ms it is *食べる*. Every query also inserts a "Top hit" section *above* already-painted rows at 150 ms, so rows jump under the user. | §7 timeline. |
| D8 | M | Duplicate rows: "Spanish verbs" appears as the top hit (registered `go` item) *and* in Decks (provider). | `shots/d-find-sp.png`. Add a `dedupeKey`/`href` merge. |
| D9 | M | A slow sequence (`g`, 2.6 s, `d`) silently does nothing. | §10. |
| D10 | M | Strip positions move with selection: no selection gives `3:app.newdeck`; with a card selected it gives `3:card.edit`, and `Alt+3` runs "Edit 食べる". This violates D7/Q9. | `desktop-strip-shift.mjs`. |
| D11 | M | The keymap editor accepts `Alt+1` for "Export deck" with no warning. `Alt+1` keeps running quick item 1, so the new binding is dead. Alt+1…9, and the Linux tab keys (`Alt+1…8` in Chrome/Firefox), should be reserved or warned. | §9. |
| D12 | L | A lone Alt tap anywhere moves focus into the strip. That's by design, but on Windows Firefox it also takes Alt away from the menu bar (F10 still works). Say so in the guide. | §12; `shots/d-alt-tap.png`. |
| D13 | L | Find/menu group headers are bare text nodes inside `role=listbox` (invalid children, no group semantics). Use `role=group` + `aria-labelledby`. Option names concatenate the shortcut text ("… g then 2"). Expose it via `aria-keyshortcuts` and keep it out of the name. | §8 ARIA snapshot. |

Not bugs, verified OK: blind/coalesced flicks; left-handed mirroring; 320 px → 4 slots; 430 px → 6 slots; `when`-gated grades with key repeat; app keys blocked while a `<dialog>` is open; menu rerender cost with 76 rows ≈ 2 ms per keystroke; tap → menu with a keyboard on a touch device, and focus stays in the sheet.

## Scenario wargame (condensed)

| Scenario | Result |
|---|---|
| **First-time mobile user, Tomo** | Sees a round button and an unexplained caption, then taps. Good: the menu works and teaches "strip N", but in mirrored order (M4). If they hesitate before swiping they land in nook settings (M3). Tomo's real mobile UI has a **bottom tab bar**: the handle at bottom 34 px / right 20 px sits on the last tab, and `--x3-nook-reserve` (horizontal only) would squeeze the bar. Not addressed. |
| **One-handed, walking, Tomo/Storia** | This is the headline use, and it's where M1 bites. Arcing thumb + jostle → accidental seek. A walking user can't verify by looking. Seeking needs dwell and confirm, and a 3 s "Undo seek" toast. Haptics are absent on iOS, so blind use there relies entirely on geometry. |
| **Power user, Studio desktop** | `Mod+K`, `?`, `g w` etc. are excellent. Alt-drag/Option-click in the timeline will pop the strip (D2). The 44 px floating handle over a dense editor's bottom-right corner is foreign: let Studio dock the handle into its status bar. |
| **Power user, donki desktop** | Space/1–4 grading, `Mod+Z` undo: great. Shadow-DOM fields fire shortcuts (D5). Alt+Shift layout switching between JP/EN pops the strip (D1). |
| **Screen-reader user** | Mobile: double-tap handle → labelled dialog → toggles are switches. Good. No group headings (M11), and the Find input rebuilds on each keystroke, so the field is re-announced (M6). Desktop: Find is a proper combobox with `aria-activedescendant`, which is good. VO users get the strip popping (D3). NVDA browse mode swallows single letters before the page does, so the menu/Find route covers it. |
| **Switching apps** (Tomo ↔ donki ↔ Studio) | Same corner, same `Mod+K`/`?`/`g x`: the learn-once promise holds. Side/handedness doesn't carry across origins, so a left-handed user re-sets it per app. Offer side choice in the first-run caption ("Left-handed? Tap here") rather than export/import. |
| **Storia reader overlay** | The concept's reader scope puts text size, theme and close on the strip. §3 also hides the handle "in a modal layer the nook didn't open". The reader is a full-screen modal (z 1000), so on mobile that scope is unreachable. Decide: either the nook stays visible inside layers whose scope registered items, or the reader opens with nook's blessing (`layer.nook = true`). |
| **40+ items** | The menu scales (76 rows, 2 ms rerender). Find caps sections. The strip is unaffected. Consider collapsible groups past ~30 rows on mobile. |
| **Zero items / search only** | See D3 verdict and M9. |

## Prior art (where it changes a decision)

- **Kurtenbach marking menus**: the expert value comes from *direction* being scale-invariant. The strip is *distance*-based, so a blind flick needs a distance memory that `when`-collapsing and takeover keep invalidating. Hence the stable-position placeholders (D7). The "thumb-arc" variant is worth the device test the concept proposes.
- **iOS/Android gesture nav**: the strip swipe looks the same as Android's back swipe, so keep geometry well clear (§3.1 verdict). iOS Safari's edge forward/back zone is undocumented, which is one more reason for a ≥ 48 px centre offset.
- **AssistiveTouch**: tap = menu and a user-movable button are both validated. Its idle fade (~40% opacity) is a good idea against occlusion on content-dense screens.
- **Material FAB**: bottom-right is where apps put their primary action (donki "add card", Tomo play). The nook claims the same spot. `--x3-nook-reserve` handles layout, but say in the guidance that apps must not place a FAB on the nook's side.
- **Office KeyTips / Vimium hints**: both validate *tap* → badges → key. Neither uses hold-modifier-to-reveal.
- **VS Code / Raycast / Linear / Superhuman / Arc**: they validate one field with a prefix. Raycast and Linear don't insert a "top hit" above painted rows. Spotlight does, and it is the commonly cited mis-Enter case.
- **GitHub `g x` + `?`**: validated. GitHub has no candidate overlay, so the nook's delayed overlay is an improvement.

## Top 10 recommended changes (ranked by impact)

1. **Gate lift-expand** (M1). Measure lift perpendicular to the swipe's initial direction (or from a running baseline of recent y), require ≥ 150 ms dwell on the slot, and commit a range only after horizontal movement inside scrub mode. Add an "Undo" toast for seek. Device-test before shipping range scrub.
2. **Make Alt tap-only** (D1–D3). Open on Alt keyup if the press was < 350 ms and no key, modifier, pointer or wheel event occurred while it was down. Drop hold-reveal and sticky-on-release. Keep Alt+digit. Guard Ctrl in *either* order.
3. **Build the production dispatcher on `ui.keys`'s semantics, not the prototype's** (D5, D6). Use bubble phase, `defaultPrevented`, `composedPath()[0]` for editable checks, `e.repeat` filtering, and "interactive element focused → Space/Enter/arrows belong to it". Write that into §5.6 as precedence step 0.
4. **Strip position stability** (D10, D7). Exclude contextual items below 100 from the strip in the engine (not by convention), and render `when`-false strip items as disabled placeholders so slot N never changes meaning within a scope.
5. **Fix layout-aware Alt matching** (D4). Use `e.key` on Win/Linux. On Mac use `e.code` with `getLayoutMap()` for match and display. The recorder stores what was physically pressed.
6. **Reconcile with app chrome**. Add a `dock` mode so apps with a bottom tab bar (Tomo) or status bar (Studio) host the handle as the bar's end cell, while gestures stay the same. Define nook behaviour inside modal layers that registered scopes (Storia reader).
7. **Handle geometry vs OS gestures**: centre ≥ 48 px from the side edge, a hit area that doesn't extend outward, and `env(safe-area-inset-*)` on the side for landscape notches.
8. **Hold → nook menu on release only**, with a visible ring. Movement after the hold continues as a swipe (M3). Change the first-run caption to "Tap or swipe" and add a one-tap side switch to it.
9. **Find stability and dedupe** (D7, D8). Decide the top hit from synchronous actions at first paint, or don't show one. Never insert above painted rows. Merge registered `go` items with provider results by `dedupeKey`/`href`.
10. **Mobile Find and menu correctness** (M4–M7, M11, D11, D13). Don't rebuild the input (IME). Mirror the quick row to match the strip side and show exactly the strip's N. Range nudges from `step`/`format`. Groups as `role=group`/headings. Reserve Alt+digits in the keymap editor. Sequence overlay waits indefinitely once shown (D9).

## Questions that need the maintainer's taste call

| Q | Question | My recommendation |
|---|---|---|
| Q-A | Keep **lift-to-expand** at all? It's the most distinctive mobile idea and the source of the worst bug. | Keep it for `choice` now, with dwell. Keep **range scrub** behind a device test and an undo toast. Drop it if a 10-person walking test shows > 2% accidental expands. |
| Q-B | **Hold-Alt** reveal on desktop, or **tap-Alt only**? | Tap only (plus Alt+digit). Hold buys ~200 ms for a few experts and costs every Alt-modifier user. |
| Q-C | **Export/import** JSON: ship it in v1? | No. Defer it. Cross-origin carry-over is 3 prefs, and keymaps don't map across apps. Revisit with an account backend. |
| Q-D | Desktop strip order: **keyboard order (1 leftmost)**, or mirror the mobile "1 nearest the handle"? | Keyboard order on desktop. Spatial consistency with the digit row beats cross-device symmetry. |
| Q-E | Should a **floating handle show on desktop** at all, or dock / hide by default? | Show it by default (discoverability, mouse users), allow app docking (Studio), and add a user pref "Show nook button: auto / docked / hidden (keys only)". |
| Q-F | "Everything has a default shortcut": every *app* item, or every *nook* surface? | Every nook surface (as built). Auto-assigning keys to all app items creates unlearnable noise. Find + `?` are the universal key path. |
| Q-G | Release on a multi-option **choice**: cycle, or show options? | Cycle only 2-option choices. Otherwise show options (no hidden state change). |
| Q-H | Should the **context-tag "strip N" / shortcut chips** appear on every menu row? | Show them only for items that are on the strip or have a key, in a subdued style. Drop the "depends on selection"/"here only" notes once the group header is accent-tinted. Minimalism on mobile. |
| Q-I | Element name: `<x3-nook>` vs DS `x3ui-` prefix? | `x3ui-nook` for consistency with DS D1, unless nook is meant to be a family-level (not package-level) element. Then document a third prefix rule. |
| Q-J | Should Tomo's **bottom tab bar survive**, with nook docked in it, or should nook replace it? | Keep the tab bar (primary nouns stay visible) and dock nook as its end cell. Replacing primary navigation with a gesture corner fails first-time users. |

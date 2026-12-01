# Nook redesign: concept (rev 2)

Status: concept for maintainer review. Rev 2 (2026-12-01) answers the independent review (`.claude/coord/review/nook-review.md`) and the design-system review's seam rulings (`.claude/coord/review/ds-review.md` §3). §15 maps every review item to what changed. This document covers @3sln/nook vNext, which sits on top of @3sln/ui.
Prototypes: [`mobile.html`](mobile.html) and [`desktop.html`](desktop.html). Both open from `file://`.
Verification: `.claude/coord/scratch/nook/test-mobile.mjs` (43 checks) and `test-desktop.mjs` (60 checks), plus the reviewer's scripts in `.claude/coord/scratch/nook-review/`. All pass. Results are in §14.

Every number here is a default I chose and can defend. Each one is written so you can show it is wrong. §12 lists the claims to attack first. Taste calls stay **open** in §11, with the reviewer's recommendation next to mine. The prototypes implement the recommended default.

---

## 0. Decisions on one page

| # | Decision | Why (short) |
|---|---|---|
| D1 | Nook is the app's **corner of verbs**. It holds everything the app can *do* or *go to*, and nothing it *is*. Settings, panels and feedback forms leave the core. Catalogue-first screens keep a visible search entry that calls `nook.open('find')`. | Small, the same everywhere, never in the way. The corner is not the only way in. |
| D2 | Item kinds are **go, do, toggle, choice, range**. Search results are a sixth, transient kind. Toggles have a static label; Play/Pause is a `do` with a dynamic label and icon. | One rendering and one gesture outcome per kind, on every surface. |
| D3 | **Every surface derives from one registry** and appears only if fed. No quick items: a sideways swipe opens the menu. Search only: a tap opens Find, focused. Nothing at all: no handle. | "Optional surfaces" needs no configuration, and no gesture ever goes dead. |
| D4 | The command palette and omni search are **one field: Find** (`Mod+K`). `>` or `Alt+P` narrows it to actions. **Top hit comes only from actions and is decided once.** Providers append below, and duplicates are merged. | One place to type, and rows never move under the cursor. |
| D5 | Mobile: **swipe sideways** → quick strip above the finger. **Swipe up or diagonally**, or **tap** → full menu. **Hold until the ring fills, then let go** → the nook's own menu. **Rest 150 ms on a choice or range, then slide up** → options or scrubber. | The maintainer's model, plus tap, plus a gated "slide up" that a rising thumb arc can't trigger. |
| D6 | Desktop: **tap Alt/Option** (a clean press and release under 350 ms) → quick strip with digit badges 1…N, then a digit picks. **`Alt+digit`** runs item N directly. `Alt+M` menu, `Alt+,` nook options, `Mod+K` Find, `?` shortcuts. `g …` sequences show candidates by the nook after a **300 ms pause** and then wait. | Holding Alt collides with Alt+Shift, Option-click and VoiceOver, so only a tap counts. `Ctrl/Cmd+Q` quits browsers. This satisfies the maintainer's "Opt/Alt surfaces quick items with numeric badges, then a digit selects one" (§5.3). |
| D7 | **Quick slots are stable.** Order comes from priority, or from the user's pins, within the active scopes. Items whose `when` is false stay in place, **dimmed**. Contextual groups never enter the strip below priority 100. A scope can **take over** the strip at priority ≥ 100 (donki grading). | Slot N means the same thing everywhere in a given scope, so blind flicks and `Alt+N` stay valid. |
| D8 | Nook is the **UI over `ui.keys`**, and the dispatcher follows its semantics: bubble phase, honours `defaultPrevented`, checks editability on `composedPath()[0]`, ignores repeats unless a binding opts in, and **leaves Space, Enter and arrow keys to a focused interactive element**. | One keyboard truth per document. App widgets keep their own keys. |
| D9 | Per-origin localStorage: `nook:v1:shared` plus `nook:v1:app:<id>`. **Export/import is deferred** (it is not in v1). | Only three prefs would cross origins usefully. Instead, side can be set from the first-run hint in one tap. |
| D10 | Nook surfaces live in the **top layer**, with `--x3-*` tokens only. **Under an app modal the nook suspends** (handle hidden, only `Esc`), **unless the modal registers a nook scope**. Then nook shows only that scope, inside the modal's layer. | Covers both DS rulings: nook is inert under `:modal`, and the Storia reader still needs its own quick controls. |
| D11 | **Dock mode:** apps with a bottom tab bar (Tomo) or a status bar (Studio) host the handle as the bar's end cell. Gestures are identical. | The floating button would sit on the last tab. A bar cell is native chrome. |

---

## 1. The mental model: what users learn once

> **"Every 3sln app has a nook: a button at the end of the bottom bar (or floating in a bottom corner). Everything the app can do lives behind it. Swipe it, or tap Alt."**

The model has three parts:

1. **Where.** One nook mark, always at the bottom, on the side you choose (remembered). It is either docked as the last cell of the app's bottom bar or floating in the corner. It never moves on its own. On desktop it is the same button, and the keyboard reaches everything without it.
2. **What.** Every *verb* the app offers here: where you can **go**, what you can **do**, what you can **switch** (toggle/choice) and **adjust** (range), plus **search** over the app's content.
3. **How deep.** Three depths, the same everywhere:

| Depth | Mobile | Desktop | Contains |
|---|---|---|---|
| Quick | swipe sideways | tap `Alt`, then a digit (or `Alt+digit`) | the 4–6 things you do most *here*, as icons, in fixed positions |
| Everything | swipe up, or tap | `Alt+M` or click | all items, grouped and explained |
| Find | the field at the top of the menu | `Mod+K` | items plus app content, ranked |

The **nook's own menu** (hold-and-release on mobile, right-click or `Alt+,` on desktop) holds the guide, side, sensitivity, quick-item order, keyboard shortcuts, the single-key-shortcut switch and reset. Its header ("Nook · The same in every 3sln app") marks the boundary between nook and app.

---

## 2. Items

### 2.1 Taxonomy

| Kind | Menu | Strip: release | Strip: rest + slide up | Find |
|---|---|---|---|---|
| `go` | row + chevron, `· here` when current | navigates | — | Enter navigates |
| `do` | row; closes the menu | runs | — | Enter runs, closes |
| `toggle` (static label) | row + switch; **stays open** | flips; dot shows "on" | — | Enter flips; Find stays open |
| `choice` | row + value; expands inline | **2 options: flips. 3+ options: shows the options as tappable buttons** (no hidden cycling) | options column, pick by height | Enter → `ask` step |
| `range` | row + value; nudges from `step`/`bigStep`/`format` | hint "rest, then slide up" | scrubber. Higher = finer. **Commits only after sideways movement, with Undo.** | `ask` with a number field (future) |
| *result* | — | — | — | Enter opens |

There are two rules users can predict. **Acts close, switches stay open.** **No icon, no strip.**
Items may declare `unavailable: 'after Show answer'`. It is the text shown when a stable slot is dimmed.

### 2.2 Priority and stable slots

- **< 0:** only in the menu and Find (nook's own items, destructive actions).
- **0–59:** menu and Find. On the strip only if pinned.
- **60–99:** automatic strip candidates, highest first. **Only from non-contextual groups in the active scopes.**
- **≥ 100:** **scope takeover.** While the scope is active, these items *are* the strip and pins are ignored. Takeover items live in a scope that is mounted only during the mode: donki `study`, a Studio `recording` scope, a Storia `reader` layer scope.
- **Placeholders:** the strip is computed from the active scopes, not from `when`. An item whose `when` is false keeps its slot, dimmed, and says why (`unavailable`) if picked. Within a scope, slot N never changes meaning (reviewer D10; prior art: iOS Control Center).

The menu sorts by priority within groups. Find ranks by match quality + frecency + context boost, with priority/2000 as a tie-breaker.

### 2.3 Groups

`nook.group(id, {label, order, context})`. Cross-app conventions:

| Group | Label | Position |
|---|---|---|
| context groups | "Selected · X", "Studying · Deck", "Card · 食べる" | first, accent-tinted header |
| app groups | "Deck · Spanish verbs", "Now playing · …" | middle |
| `go` | "Go to" | after app groups |
| `view` | "View" | theme, read-aloud… |
| `app` | "App" | sync, install, about |
| `nook` | "Nook" | only when filtering |

In the menu and Find, each group is `role=group` with `aria-labelledby` pointing at its header (a heading on mobile). Shortcut chips are `aria-hidden`, and the shortcut is exposed through `aria-keyshortcuts` so it isn't read as part of the name.

### 2.4 Contextual items and scopes

Context is a plain object that the app pushes and nook pulls lazily: `nook.context.set({route, selection, …})`. Item props may be functions of `ctx`. `when(ctx)` controls presence/enabled state. `nook.scope(name, items, opts)` returns a disposer: register on mount, dispose on unmount. The scope name is also the key scope. `opts.layer` ties a scope to an app modal (§3.8).

---

## 3. Surfaces

| Surface | Appears when | Hidden when |
|---|---|---|
| Handle | ≥ 1 item or provider | registry empty; on-screen keyboard up (touch); an app modal without a nook scope is open |
| Quick strip | ≥ 1 strip item | otherwise (sideways opens the menu instead) |
| Menu | handle exists | — |
| Find | desktop always; on mobile, the menu's field | — |
| Sequence overlay | a registered binding has ≥ 2 chords and the user pauses | — |
| Nook's own menu | always | — |

### 3.1 The handle: floating or docked

- **Floating:** a 44 px circle. The **centre is ≥ 48 px from the side edge** (`max(48px, 26px + env(safe-area-inset-*))` in landscape) and ≥ 56 px from the bottom. The 60 px hit area **extends inward only**, never toward the edge. Android's back-gesture inset grows with the user's sensitivity setting and the web can't read it. iOS's edge zone is undocumented. Geometry is the only defence.
- **Docked (D11):** the app renders a placeholder cell at the end of its bar on the nook's side. Nook places its own element over that cell, tab-shaped (mark + "More"), with the same gestures. The bar keeps a 14 px inline padding and the nook cell is 68 px, so the centre stays 48 px from the edge on every width (verified at 320, 390 and 430 px). In Tomo the tab bar survives with its primary nouns, and the nook replaces nothing. Studio can dock into its status bar on desktop.
- **Insets:** nook writes generic overlay insets, never a product-named token (DS ruling): `--x3-overlay-inset-bottom` (accepted by the DS) and `--x3-overlay-inset-inline` (requested: the floating handle's side footprint). Mini-players and toasts read them. In dock mode both are 0.
- **First run:** one caption, once: **"Tap or swipe · [Left-handed?]"**. The button flips the side immediately. That makes D9's export path unnecessary for the one pref that matters. The caption is dismissed on first touch.
- A Material-style FAB must not sit on the nook's side (guidance for app authors).

### 3.2 Quick strip

- Icon-only, with a caption for the highlighted item. Dimmed placeholders keep positions.
- **Mobile:** item 1 sits **nearest the thumb**. **Desktop:** badges read **1…N left to right**, like the digit row, whatever the side (reviewer Q-D, adopted).
- Capacity is **by room**: 4 at 320 px, 5 at 390 px, 6 at 430 px (max 6 on mobile, 9 on desktop). The menu's quick row shows **exactly the same N**, in the same order and direction as the strip.

### 3.3 Menu

- A mobile bottom sheet that follows the finger. On desktop, a 380 px card above the handle with focus in its filter.
- Annotated rows: icon, label, one-line description, state, and how else to reach the item (a subdued `strip N`, or the shortcut chip). The "here only" and "depends on selection" notes are gone, because the tinted header says it (reviewer Q-H).
- **IME-safe:** the shell (header + search field) renders once per open, and typing re-renders only the results body. Providers query on committed text (`compositionend`).

### 3.4 Find

- `Mod+K` opens a centred card. The empty query shows *Recent*, then *Suggested here*.
- With a query: **Top hit** appears only if an *action* matches strongly at a word start (score ≥ 1.1). It is computed once, synchronously, at the first paint. Then *Actions* (≤ 5), then **one section per provider in registration order**, each with a spinner until resolved. **Providers never take the top hit, and nothing is inserted above painted rows.** The highlight is kept by id.
- **Dedupe:** items and results may carry a `dedupe` key (or the same `href`). A provider result that duplicates an action is dropped.
- **Enter before any row exists** waits for the first row (it is queued) and then opens it. What is highlighted is what runs.
- Scopes: `All · Actions · <provider>`. `Tab` cycles, `>` means actions, `Backspace` on an empty field goes back. A choice chains an `ask` step in the same field.

### 3.5 Sequence overlay

It appears after a 300 ms pause, then **waits with no timeout** until the next key, `Esc`, a click or window blur (reviewer D9, Vimium). Dead ends follow §5.5.

### 3.6 The nook's own menu

Guide · Keyboard shortcuts · Quick items (pin/order) · Side · Sensitivity and Haptics (touch) · **Single-key shortcuts on/off** (WCAG 2.1.4, shared) · Reset nook for <App>.
- Mobile: hold until the ring fills (480 ms), then **let go without moving**. Moving after the hold is still a swipe (reviewer M3).
- Desktop: right-click, `Alt+,`, `Shift+F10` / `ContextMenu` on the handle, or the nook button in the menu header.
- The app can't add items to it.

### 3.7 Guide

Hands-on: each step waits until you actually do it. **Mobile** steps: swipe sideways; pick Back; rest on Speed and slide up; swipe up; hold and release. **Desktop** steps: tap Alt; press a digit; `Mod+K` and search; `g` and pause; `?`. On Windows it notes that a tap on Alt no longer focuses the browser menu bar (F10 still does). It is never auto-started.

### 3.8 Modal layers (reconciles nook-review §Scenarios with ds-review Q5)

- **Default:** while an app's modal layer is open (`ui.layers` with `modal: true`, or a native `:modal` the DS observes), nook **suspends**: the handle is hidden and only `Esc` passes. A palette over a confirm dialog is a footgun, and top-layer nook surfaces would be inert anyway.
- **Opt-in:** a modal that wants nook registers a scope tied to its layer: `nook.scope('reader', items, { layer: readerDialog })`. While that layer is topmost, nook mounts its handle and surfaces **inside the layer's element** (so they are not inert), shows **only that scope's items** plus nook's own, and uses the floating position (the app bar is under the modal).
- Prototyped in mobile.html. *Open ebook* opens a reader modal whose strip holds Text size (range), Reader theme (3-option choice), Play/Pause and Close. *Remove download…* opens a confirm with no scope, and the nook disappears until it closes.

---

## 4. Mobile gestures

### 4.1 State machine (as prototyped)

```
idle ──down on handle──▶ pressed ─(480 ms, moved < 10)→ held (ring full, haptic) ─release─▶ nook menu
                           │ release, moved < 10, not held → tap → menu
                           │ moved ≥ LOCK (16) — also after a hold
                           ▼  angle = atan2(|dy|,|dx|)
       angle < 35° and inward ─▶ STRIP ─(slot hot ≥ 150 ms, choice/range) = armed
                                    └─ armed and ⊥-lift > 60 ─▶ EXPAND(choice | range) ─⊥-lift < 30─▶ STRIP
       dy < 0                 ─▶ MENU-DRAG
       outward / down         ─▶ void
```

### 4.2 Thresholds (`TH` in mobile.html; the debug readout shows them live)

| Parameter | Value | Rationale |
|---|---|---|
| touch slop | 10 px | cancels the hold |
| direction lock | 16 px (gentle 26, quick 10) | user setting "Swipe sensitivity" |
| strip vs menu angle | 35° | thumbs arc 15–25° when "horizontal". Tune on devices (§12) |
| origin cancel radius | 26 px | slide back onto the dashed ring |
| slot width / hysteresis | 56 px / 6 px | ≥ 44 px targets, no flicker |
| strip above touch-down | 92 px (+14 px pop) | thumb pad and nail occlude ~60–70 px. Test asserts ≥ 34 px clearance (measured 69) |
| **dwell to arm** | **150 ms** on the same slot | a sweeping thumb crosses a 56 px slot in < 100 ms, so the arc can't arm Seek on the way to Speed |
| **slide-up measure** | **perpendicular to the swipe's own direction line** (fixed at lock) | a straight 15–25° arc has ⊥-lift ≈ 0. The reviewer's M1 repro now reads `lift=0` |
| slide up → expand / fine | 60 / 150 px ⊥ | fine = ×0.2 rate |
| **range commit** | needs ≥ 8 px sideways movement inside scrub; **Undo toast** for 4 s | release with no scrub means nothing changes |
| option pitch | 34 px of ⊥-lift per option | options render 80+ px above the finger |
| menu commit | 80 px travel or flick ≥ 0.45 px/ms | slow short drags cancel |
| hold | 480 ms, opens **on release** | matches `ui.contextMenu`'s timing. Opening on release lets "hold, then swipe" still be a swipe |

### 4.3 Quick strip

- Anchored at touch-down and extending inward. Selection is computed from geometry, so **blind flicks work** (verified: a single coalesced 170 px move picks slot 3). Stable slots (D7) keep the distance memory valid.
- Release runs the item (§2.1). Cancel: return to the origin ring, slide 36 px past the end, or `pointercancel`.
- Vocabulary: **"rest, then slide up"**. "Lift" collided with lift-off (reviewer M8). An armed slot lights its little caret.

### 4.4 Menu sheet

Tracks the finger at 1.6× and settles with `--x3-ease-enter`. Diagonals go to the menu: up-ish is the larger, safer target, and the strip runs things.

### 4.5 Haptics

`navigator.vibrate` ticks (5 ms per slot, 12 ms armed/expand, 14 ms commit, 12 ms hold) on Android Chrome only. iOS has no API, so blind use there relies on geometry. A shared pref can switch them off.

### 4.6 OS and browser conflicts

| Conflict | Mitigation |
|---|---|
| Android back gesture (both edges, inset grows with user sensitivity), iOS Safari edge swipe | handle centre ≥ 48 px from the side, hit area inward only. Docked cell centre at 48 px on all widths. *Verify on devices with high back sensitivity.* |
| Home indicator / home swipe | centre ≥ 56 px from the bottom, plus the safe area. In dock mode the bar includes the home-indicator padding |
| Scroll and pull-to-refresh | `touch-action: none` on the handle only |
| Long-press callout | `-webkit-touch-callout: none`, `user-select: none` |
| On-screen keyboard | handle hides while an editable has focus (touch). Uses `--x3-keyboard-inset` |
| Landscape phones | the prototype goes full-bleed under `(pointer: coarse) and (max-height: 500px)`. *Known gap:* the 5-option column can touch the top edge at 390 px height. Open sideways there (future) |

### 4.7 Accessibility fallbacks

Tap opens the menu. Screen readers: double-tap the handle (`aria-haspopup=dialog`) → labelled dialog with grouped headings, switches and `aria-pressed` segments. The menu's quick row is the strip as buttons, in strip order. Reduced motion uses `--x3-motion-scale: 0`. Large text is fine. Undo for any range commit.

### 4.8 Alternatives considered

| Alternative | Verdict |
|---|---|
| Radial corner arc (today's dial) | Rejected: it fits 4–6 items and has an ambiguous reading order. |
| Edge-anywhere swipe | Rejected: it collides with OS home/back gestures. |
| Press-then-slide (200 ms hold before sliding) | Kept as a possible sensitivity mode if field data shows mis-triggers. |
| Slide-up only for `choice` until device-tested (reviewer Q-A) | Open (§11). Range scrub ships gated by dwell + sideways movement + Undo. |
| Thumb-arc strip (icons on the thumb's arc) | Worth a device test. Geometry-based selection makes it a drop-in. |

---

## 5. Desktop keyboard

### 5.1 One registry

Anything a user might want to look up or change is a nook item, bound through `ui.keys`. Widget mechanics (list arrows, editor Enter, timeline scrub while the timeline has focus) stay in the widget. The **app and nook must share one `ui` instance** (DS ruling B11). Otherwise nook can't list the app's shortcuts.

### 5.2 Binding syntax and matching (DS ruling, refined)

- Strings: `"Mod+K"`, `"Alt+M"`, `"?"`, `"Space"`, sequences `"G D"`. `Mod` = ⌘ on Mac and Ctrl elsewhere. Apple display order is ⌃⌥⇧⌘.
- **Digits:** always by physical code (`Digit1…9`), so AZERTY's shifted digits still work.
- **Printable ASCII `e.key`:** matched by character, **even with Alt held**. On Windows/Linux, Alt doesn't mangle `e.key`, so AZERTY `Alt+M` is the key labelled M (reviewer D4).
- **Non-ASCII or dead `e.key`** (Option-mangled `µ`, Cyrillic `л`): fall back to the physical code, mapped through `navigator.keyboard.getLayoutMap()` where it exists (Chromium). Mac AZERTY ⌥ + [,] is then `⌥,`. In Safari and Firefox there is no layout map, so the QWERTY position is used. That is a known imperfection, also on the display side.
- **Symbols ignore Shift** (`?` on every layout). Named keys keep Shift (`Shift+Space`).
- **AltGr** (`getModifierState('AltGraph')`) is never a shortcut. Mac dead-key chords (`⌥E/U/I/N/\``) are refused in the editor.
- *Refinement for the DS owner:* the ruling says "fall back to `e.code` when Alt is held". I fall back only when `e.key` is non-ASCII, because the Alt-held rule breaks Windows/Linux AZERTY (the reviewer's repro). Both rules agree on Mac.

### 5.3 Quick items: tap Alt

- **Opens** on Alt keyup if Alt went down and up within **350 ms** with **nothing else in between**: no other key *including modifiers* (Alt+Shift layout switch, ⌥⌃ VoiceOver in either order), no pointer down (Option-click, Alt-drag) and no wheel. Not in text fields. Not under a modal. Window blur disarms it.
- The strip takes focus. **Plain digits** pick, as do `←/→`, `Home/End`, `Enter/Space`. `Esc` or a second Alt tap closes it.
- **`Alt+digit`** runs item N directly with no strip (expert path). Not while typing, because Option+digit types characters on Mac.
- **Maintainer's spec:** "opt/alt or ctrl/cmd+q surfaces quick items with numeric badges, then a digit selects one". Tap-Alt-then-digit is exactly that: Alt surfaces the badges and a digit selects. Holding was dropped because Alt is also a pointer and OS modifier (reviewer D1–D3, verified fixed). `Ctrl/Cmd+Q` stays rejected because it quits browsers.
- Windows: the nook `preventDefault`s the tap's keyup, so the browser's menu bar doesn't take it. F10 still opens it (the guide says so). Linux: `Alt+1…8` may switch tabs in some browsers, and tap-then-digit avoids that entirely.

### 5.4 Nook's own default keys

| Action | Default |
|---|---|
| Quick items | tap `Alt` → digit; `Alt+1…9` direct (fixed) |
| Find | `Mod+K` (works in fields) |
| Actions only | `Alt+P`, or `>` in Find |
| Menu | `Alt+M` |
| Nook options | `Alt+,` |
| Keyboard shortcuts | `?` |
| Guide | `Alt+G` |
| Close / back | `Esc`; `Backspace` on an empty Find field |

"Everything has a default shortcut" applies to **every nook surface**, not to every app item (reviewer Q-F, open in §11). Find and `?` are the universal key path to app items.

### 5.5 Sequences

- Cross-app conventions: `g x` = go, `c x` = create. Single letters for contextual verbs.
- Overlay after a 300 ms pause, then **no timeout**.
- **Dead ends (DS ruling):** an unmatched **plain** key cancels the sequence, is **swallowed**, and the overlay explains it ("`g x` isn't a shortcut"). An unmatched **modified chord** (`g` then `⌘K`) cancels and is then **processed normally**. `Tab`/arrows cancel without `preventDefault`. `Esc` cancels and is swallowed.
- No binding may be a prefix of another in an overlapping scope. `ui.keys.validate` refuses it, and the DS warns in development.

### 5.6 Scoping and precedence (mirrors `ui.keys`)

0. **Listener semantics:** bubble phase, skip if `defaultPrevented` (widgets and nook surfaces handle their keys first), skip `isComposing`/`Process`, skip `e.repeat` unless the binding sets `repeat: true` (holding "1" grades one card).
1. **Modal layer open** (not nook's, no nook scope): only `inLayer` bindings.
2. **Nook surface open:** the surface owns keys. Only `Mod+K` and `Esc` pass.
3. **Editable target**, judged on `composedPath()[0]` so shadow-DOM fields count (donki): only `Mod`/`Ctrl`/`Meta` chords and `allowInInput` items. No sequences.
4. **Focused interactive element** (button, link, option, tab, slider…): plain `Space`/`Enter`/arrows/`Home`/`End`/`PageUp`/`PageDown` belong to it, unless a binding sets `onInteractive: true` (reviewer D6).
5. **Single-key switch off:** plain-key bindings are ignored, except `Esc`.
6. Ties go to the **most specific scope**: numeric `priority` in `ui.keys` (DS ruling). Nook maps study 3 > card 2 > deck 1 > global 0. Then item priority.

### 5.7 Keymap editor

Recording: a modified chord commits at once, and a plain key waits 0.9 s for a second chord. `Esc` cancels, `Backspace` unbinds. Validation (`ui.keys.validate`):
- **Reserved** keys, with a reason: `Mod+W/T/N/Q/R/L/Tab`, `Mod+1…9`, `Mod+Shift+N/P/T/I/J/C`, `F5/F11/F12`. Mac: `Mod+[ ] , H M`. Windows/Linux: `Alt+←/→/D/F/E/F4`. **`Alt+1…9`** "picks quick item N (and switches tabs in some Linux browsers)".
- **Duplicates:** Use here, unassign there / Swap / Cancel.
- **Prefix clashes**, **plain keys on `allowInInput` items** and **Mac dead keys** are refused.
- A dot marks custom bindings. Reset per row and reset all.

---

## 6. Registration API

```js
import * as x3ui from '@3sln/ui';
import { installNook } from '@3sln/nook';

const ui = x3ui.install(document);                 // single instance per document (DS: keyed on Symbol.for('@3sln/ui'))
const nook = installNook(ui, { app: 'tomo', label: 'Tomo', dock: '#tabbar .nook-cell' /* optional */ });

const off = nook.register({
  id: 'player.toggle', kind: 'do',                 // 'go' | 'do' | 'toggle' | 'choice' | 'range'
  label: (c) => c.playing ? 'Pause' : 'Play', icon: (c) => c.playing ? 'pause' : 'play',
  description: undefined, group: 'player', priority: 99,
  keys: ['Space', 'K', 'MediaPlayPause'],
  when: (c) => !!c.book,                           // enabled; a stable strip slot stays (dimmed) when false
  unavailable: 'when something is playing',        // why it's dimmed
  run: (c) => player.toggle(),
  // choice: options [{value,label,icon?}], value(c), set(v,c)
  // range:  min, max, step, bigStep, perPx, format(v), value(c), set(v,c) — nook shows Undo after strip commits
  // go:     href | run, current(c)
  // flags:  quick, palette:false, allowInInput, inLayer, repeat, onInteractive, dedupe:'deck:es'
});
nook.registerAll([...]); nook.replaceGroup('go.decks', items);
nook.group('player', { label: (c) => `Now playing · ${c.book.title}`, order: 1, context: false });
const unmount = nook.scope('study', () => items);                         // view lifetime + key scope
const closeReaderScope = nook.scope('reader', () => items, { layer: readerDialog });  // modal opt-in (§3.8)
nook.context.set({ route, selection });

nook.search.provide({
  id: 'books', label: 'Books', icon: 'book', minQuery: 1, debounce: 80,
  async search(q, { signal, limit }) { return results; },  // [{id, title, subtitle, icon|thumb, score?, dedupe?, run|href}]
  persistRecents: true,
});

nook.open('find', { scope: 'books' });   // 'quick' | 'menu' | 'find' | 'self' | 'keys' | 'guide'
await nook.ask({ title, options });       // chained Find step
nook.adopt(root);                         // optional: [data-nook] buttons/links become items (label = accessible name)
```

The model is pull, not push: functions are evaluated when a surface opens. In development, nook warns about duplicate ids, prefix clashes, reserved defaults, choices without options and strip-eligible items without icons.

**Element name (open, Q-I):** nook renders one element per document, created by `installNook`. The reviewer suggests `<x3ui-nook>`. DS D1 reserves `x3ui-` for elements *owned by the @3sln/ui package*, and nook is a separate package, so I suggest `<nook-root>` (package prefix = owner, the same logic as DS D1).

---

## 7. Plugging nook into the apps

### 7.1 Shared preset `@3sln/nook/presets/player` (Storia + Tomo cannot drift)

```js
export function playerPreset(nook, p) {
  nook.group('player', { label: (c) => `Now playing · ${c.book?.title ?? ''}` });
  const has = (c) => !!c.book, why = 'when a book is loaded';
  return nook.registerAll([
    { id: 'player.toggle', group: 'player', priority: 99, icon: (c) => c.playing ? 'pause' : 'play', label: (c) => c.playing ? 'Pause' : 'Play',
      keys: ['Space', 'K', 'MediaPlayPause'], when: has, unavailable: why, run: p.toggle },
    { id: 'player.back', group: 'player', priority: 95, icon: 'replay', label: 'Back 10 seconds', keys: ['J', 'ArrowLeft'], when: has, unavailable: why, run: () => p.skip(-10) },
    { id: 'player.fwd', group: 'player', priority: 90, icon: 'forward-skip', label: 'Forward 30 seconds', keys: ['L', 'ArrowRight'], when: has, unavailable: why, run: () => p.skip(30) },
    { id: 'player.seek', kind: 'range', group: 'player', priority: 85, icon: 'waveform', label: 'Seek', when: has, unavailable: why,
      value: () => p.state().pos, min: 0, max: () => p.state().dur, perPx: 6, step: 60, bigStep: 300, format: fmtTime, set: p.seek },
    { id: 'player.speed', kind: 'choice', group: 'player', priority: 80, icon: 'speed', label: 'Speed', when: has, unavailable: why,
      options: [0.8, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: `${v}×` })), value: () => p.state().speed, set: p.speed },
    { id: 'player.sleep', kind: 'choice', group: 'player', priority: 60, icon: 'timer', label: 'Sleep timer', when: has, unavailable: why, options: SLEEP_OPTIONS, value: () => p.state().sleep, set: p.sleep },
    { id: 'player.next', group: 'player', priority: 40, icon: 'skip-forward', label: 'Next chapter', keys: ['MediaTrackNext', 'Shift+N'], when: has, run: () => p.chapter(+1) },
    { id: 'player.prev', group: 'player', priority: 39, icon: 'skip-back', label: 'Previous chapter', keys: ['MediaTrackPrevious', 'Shift+P'], when: has, run: () => p.chapter(-1) },
  ]);
}
```

Arrow-key and Space bindings never steal from a focused slider or button (§5.6, step 4). Before playback starts the strip keeps its five slots, dimmed (no collapse, no shift).

### 7.2 Tomo (docked in the tab bar)

```js
const nook = installNook(ui, { app: 'tomo', label: 'Tomo', dock: '.app-nav .nook-cell' });   // end cell of the bottom tab bar (<900px)
playerPreset(nook, storiaPlayerAdapter(playerEl));
watch(appState$, (s) => nook.context.set({ route: s.route, book: s.player.book, playing: s.player.playing, selection: s.selection }));
for (const [id, label, icon, key] of ROUTES) nook.register({ id: `go.${id}`, kind: 'go', group: 'go', icon, label, keys: [`G ${key}`], href: `/${id}`, current: (c) => c.route === id });
nook.register({ id: 'search.books', group: 'go', priority: 70, quick: true, icon: 'search', label: 'Search library', keys: ['/'], run: () => nook.open('find', { scope: 'books' }) });
nook.register({ id: 'view.theme', kind: 'choice', group: 'view', icon: 'system', label: 'Theme', options: THEMES, value: () => prefs.theme, set: (v) => ui.setScheme(v) });
nook.register({ id: 'app.sync', group: 'app', icon: 'refresh', label: 'Sync now', description: () => `Last synced ${ago(sync.at)}`, run: syncNow });
nook.register({ id: 'book.download', group: 'context', icon: 'cloud-download', label: 'Download for offline', when: (c) => !!c.selection, run: (c) => downloads.add(c.selection) });
nook.register({ id: 'book.remove', group: 'context', icon: 'delete', label: 'Remove download…', when: (c) => !!c.selection?.downloaded, run: (c) => confirmRemove(c.selection) }); // the confirm suspends nook
nook.search.provide({ id: 'books', label: 'Books', icon: 'book', search: (q, o) => library.searchBooks(q, o) });
nook.search.provide({ id: 'people', label: 'Authors & narrators', icon: 'users', search: (q, o) => library.searchPeople(q, o) });
```

The tab bar keeps Home / Library / Search / Downloads, and the fifth cell is the nook ("More"). On wide screens (rail layout) nook floats. The visible Search tab stays (D1).

### 7.3 Storia (player, reader, console, discover on one origin, so shared prefs really are shared)

```js
playerPreset(nook, mediaElementAdapter(audio));
nook.search.provide({ id: 'chapters', label: 'Chapters', icon: 'chapters', minQuery: 0, search: async (q) => chaptersMatching(q) });
nook.search.provide({ id: 'bookmarks', label: 'Bookmarks', icon: 'bookmark', search: (q) => bookmarks.match(q) });

// Reader overlay (z 1000 today → x3ui-dialog). It opts into nook, so quick controls stay reachable inside the modal.
function openReader() {
  readerDialog.show();
  const off = nook.scope('reader', () => [
    { id: 'reader.size', kind: 'range', priority: 104, icon: 'text', label: 'Text size', min: 80, max: 160, perPx: 0.5, step: 5, bigStep: 20, format: (v) => `${v}%`, value: () => rp.size, set: setSize },
    { id: 'reader.theme', kind: 'choice', priority: 103, icon: 'light', label: 'Reader theme', options: READER_THEMES, value: () => rp.theme, set: setTheme },
    { id: 'reader.play', priority: 102, icon: (c) => c.playing ? 'pause' : 'play', label: (c) => c.playing ? 'Pause' : 'Play', keys: ['Space'], run: player.toggle },
    { id: 'reader.fullscreen', kind: 'toggle', priority: 101, icon: 'expand', label: 'Full screen', keys: ['F'], value: isFullscreen, run: toggleFullscreen },
    { id: 'reader.close', priority: 100, icon: 'close', label: 'Close reader', keys: ['Escape'], run: () => readerDialog.close() },
  ], { layer: readerDialog });
  readerDialog.addEventListener('close', off, { once: true });
}

// Console: wizard steps as contextual go items + publications provider
nook.scope('wizard', () => STEPS.map((s, i) => ({ id: `wizard.${s.id}`, kind: 'go', group: 'context', icon: s.icon, label: s.label, keys: [`G ${i + 1}`], current: (c) => c.wizard.step === s.id, run: () => goStep(s.id) })));
nook.search.provide({ id: 'publications', label: 'Publications', icon: 'book', search: (q, o) => api.publications(q, o) });
// Discover keeps its visible search field; it calls nook.open('find', {scope:'catalogue'}) on small screens.
nook.search.provide({ id: 'catalogue', label: 'Books', icon: 'discover', search: (q, o) => api.discover(q, o) });
```

### 7.4 Donki (what desktop.html runs)

```js
nook.scope('deck', () => [
  { id: 'deck.study', icon: 'study', label: 'Study now', priority: 90, keys: ['S'], run: startStudy },
  { id: 'deck.add', icon: 'add', label: 'Add card', priority: 85, keys: ['C C'], run: addCard },
  { id: 'deck.export', icon: 'download', label: 'Export deck', run: exportDeck },
]);
nook.scope('study', () => [
  { id: 'study.reveal', icon: 'show', label: 'Show answer', priority: 99, keys: ['Space', 'Enter'], when: (c) => !c.revealed, run: reveal },
  ...GRADES.map((g, i) => ({ id: `study.${g.id}`, icon: g.icon, label: g.label, priority: 104 - i, keys: [`${i + 1}`],
    when: (c) => c.revealed, unavailable: 'after Show answer', run: () => rate(g.id) })),   // takeover: Alt+1…4 = keys 1…4
  { id: 'study.undo', icon: 'undo', label: 'Undo last grade', keys: ['Mod+Z'], run: undoGrade },
  { id: 'study.end', icon: 'stop', label: 'End session', keys: ['Escape'], run: endSession },
]);
decks$.subscribe((ds) => nook.replaceGroup('go.decks', ds.slice(0, 9).map((d, i) => ({ id: `go.deck.${d.id}`, dedupe: `deck:${d.id}`, kind: 'go', group: 'go', icon: 'layers', label: d.name, keys: [`G ${i + 1}`], href: `#/deck/${d.id}` }))));
nook.scope('editor', () => MD_SHORTCUTS.map((s) => ({ ...s, group: 'editor', quick: false, allowInInput: true, inLayer: true })));
nook.search.provide({ id: 'cards', label: 'Cards', icon: 'text', search: (q, o) => db.cards.search(q, o) });
nook.search.provide({ id: 'decks', label: 'Decks', icon: 'layers', search: (q) => decks.match(q).map((d) => ({ ...d, dedupe: `deck:${d.id}` })) });
```

Mobile study: the strip *is* the grade bar, dimmed until the answer shows, so a thumb grades from the corner. Shadow-DOM editor fields never fire single-key shortcuts (`composedPath`), and Alt+Shift (JP↔EN switching) never pops the strip.

### 7.5 Plume Studio

As in rev 1 (workspaces `g l/s/w/p/r`, undo/redo, write-scope manuscript tools, Produce transport + zoom range, edition exports, project/lore/scenes providers), with three changes:
- **Recording is its own scope** with takeover: `nook.scope('recording', () => [stop, mark in, mark out, retake], …)` is mounted only while a take records. `take.stop` no longer sits at 120 inside `produce`, where its placeholder would take over the strip permanently.
- **Docked into the status bar on desktop** (`dock: '.st-status .nook-cell'`). There is no floating circle over the editor's corner (reviewer Studio scenario).
- Alt-drag and Option-click in the timeline never open the strip (tap-only Alt).

---

## 8. Customisation and persistence

| Key | Scope | Content |
|---|---|---|
| `nook:v1:shared` | every 3sln app on this origin | `{v, side, sensitivity, haptics, singleKeys, hintSeen, guideSeen:{mobile,desktop}}` |
| `nook:v1:app:<appId>` | one app | `{v, keys:{[id]: binding \| ''}, pins:[id] \| null, recents:[…20], uses:{[id]:{n,t}}}` |

- Independent of the app. A `storage` event syncs tabs. On a version mismatch, drop the stored value (re-baseline).
- **Cross-origin:** Tomo, Donki, Studio and Storia are different origins and can't share. Storia's player, console and discover share one origin and do. **Export/import is deferred** (reviewer Q-C, adopted). Keymaps and pins are keyed by per-app ids, so only side, sensitivity and haptics would transfer, and side is now one tap in the first-run hint. Revisit with an account backend.
- Frecency (7-day half-life) ranks Find only. In-memory fallback when storage is blocked.

---

## 9. Dependencies on @3sln/ui

Aligned with the revised DS concept (`concepts/design-system/CONCEPT.md` §8, `x3ui.proto.js`, landed during this revision). The prototypes use its `--x3-*` names as stand-ins. Nook adds no token system of its own.

| Seam | Ruling / status | Nook uses it for |
|---|---|---|
| `--x3-*` tokens, motion, `--x3-motion-scale` | present | all styling. Nothing nook-specific |
| `X3UI.defineIcon(name, nodes, layers?)` / `ui.icons.define` | **landed** (module-level registry) | the nook mark, `pin`, grade icons |
| `ui.keys` matching | **landed** (letters by `e.key` unless Alt held or non-ASCII; digits by code). **Open refinement (§5.2):** with Alt held, keep an ASCII `e.key`, because the code fallback breaks Windows/Linux AZERTY `Alt+M` | all bindings |
| `ui.keys` dead ends | **accepted**: swallow plain keys and emit `pending {deadEnd}`; modified chords pass through | sequence overlay "isn't a shortcut" |
| `ui.keys.validate(id, keys)` → `{ok, problems:[{combo, reason:'invalid'\|'reserved'\|'duplicate'\|'prefix', with}]}` | **landed** | keymap editor. Nook adds `Alt+1…9` (quick items) to the reserved list |
| scope rank | **accepted as numeric `priority`** | study 3 > card 2 > deck 1 > global 0 |
| sequence timeout | **landed**: `ui.keys.configure({sequenceTimeout})`, default 1.5 s | nook sets it to `Infinity` once its overlay is visible (needs `Infinity` to be accepted) |
| `ui.layers.push(el, {modal, passive, container})`, `.modal`, `.topModal`, `.blocking`; observes native `:modal`/popovers | **landed** | strip and overlay push as `passive` (never block app keys). Suspend while `topModal` isn't nook's. An opted-in layer scope (§3.8) mounts nook into `topModal.container`, the same mechanism the DS uses for toasts |
| single instance (`window[Symbol.for('@3sln/ui')]`, DS D16) | **landed** | nook lists the app's shortcuts |
| top layer; `popover="manual"` for strip and overlay | **accepted** | strip/overlay never light-dismiss the app's popovers |
| insets | **landed**: generic `--x3-overlay-inset-bottom` (nook writes) + `--x3-app-inset-bottom` (app writes) → `--x3-reserve-bottom` | nook writes the bottom inset. **Still asked:** `--x3-overlay-inset-inline` for the floating handle's side footprint (the mini-player sits beside it, not above) |
| `ui.contextMenu(target, menu)` | present | right-click / `Shift+F10` on the handle. **Ask:** an `openOn: 'release'` option for touch (its timer-based long-press would race the swipe) |
| `ui.place`, `--x3-keyboard-inset`, `ui.toast` (with an action) | present | anchoring, hide-on-keyboard, Undo toasts |

---

## 10. Removed or deprecated, and the Studio migration

Element naming follows DS D1: `x3ui-nook` if nook is declared part of the family, otherwise owner-prefixed (Q-I). Rev 1's table stands: settings, the dial, timing-based gesture modes, the 8 positions, `nook-panel`, `nook-command`/`nook-arg`, declarative-only registration, feedback/capture (moving to `@3sln/nook-feedback`), the attention pulse, `*-keybind` attributes, Backspace-as-back, `--nook-*` and `::part` catalogue, and the legacy aliases. **Rev 2 also removes** hold-Alt-to-reveal, release-to-cycle on 3+ option choices, and export/import from v1.

Studio migration (one PR): replace the dock mount and position setting with `installNook(ui, {dock})`. Map `refreshNook()` commands to `register()` (`hidden` → `when`). `nook-search.js` becomes a `project` provider. `shortcuts()` bindings become items, and the hand-written shortcut modal is replaced by `?`. Delete `.st-nook-band`, `--st-nook-strip`, the `nookBlocked()` inert toggling (layers do it), the `--studio-palette-inset` hack and the `!nook &&` duplicates. The Escape chain moves to `ui.layers`.

---

## 11. Open questions: reviewer's and my recommendations side by side

The prototypes implement the column marked ★.

| # | Question | Reviewer | Me |
|---|---|---|---|
| Q-A | Keep "rest + slide up" (lift)? | Choice now. Range only after a device test; drop if > 2% accidental expands while walking | ★ Keep both, **gated**: 150 ms dwell, ⊥-lift, range commits only after sideways scrub, Undo. Same drop criterion. The reader text-size use case argues for range |
| Q-B | Hold-Alt or tap-Alt only? | Tap only + Alt+digit | ★ **Agree**: tap only + Alt+digit (meets the maintainer's spec) |
| Q-C | Export/import in v1? | Defer | ★ **Agree**: deferred. One-tap side switch in the first-run hint |
| Q-D | Desktop strip digit order | 1 leftmost (keyboard order) | ★ **Agree** on desktop. Mobile keeps 1 nearest the thumb |
| Q-E | Floating handle on desktop? | Show by default, allow docking, pref "auto / docked / hidden (keys only)" | ★ Agree. The pref goes in the nook menu (not prototyped) |
| Q-F | "Everything has a default shortcut" | Every nook surface; not every app item | ★ **Agree** |
| Q-G | Release on a multi-option choice | Cycle 2-option only, else show options | ★ **Agree**: 3+ options appear as tappable buttons |
| Q-H | Chips/tags on every menu row | Only items on the strip or with a key, subdued; drop the "here only" notes | ★ **Agree** |
| Q-I | Element name | `x3ui-nook` | `nook-root` (owner-prefixed, like DS D1). Maintainer's call |
| Q-J | Tomo tab bar | Keep it; dock nook as its end cell | ★ **Agree**. Label it "More" (nook mark icon). Alternative: no label |
| Q-K | Dead-end policy | Swallow | ★ Swallow plain keys, pass modified chords (DS ruling) |
| Q-L | Nook under app modals | (DS) suspend | ★ Suspend by default; modals opt in with a layer scope (§3.8) |
| Q-M | Strip-vs-menu angle | Tune on devices | 35° until data says otherwise |
| Q-N | Single-key switch | Keep | ★ Shipped in the nook menu (shared pref) |

---

## 12. Falsifiable claims (attack these first)

1. **A rising thumb arc never expands Seek.** The ⊥-lift on a straight 15–25° arc is ≈ 0, and the dwell isn't reached while sweeping. Fails if the 10-person walking test shows > 2% accidental expands.
2. **35° separates sideways from up-swipes.** Fails if > 5% of intended swipes cross the line, either way.
3. **The highlighted icon is never occluded** (≥ 34 px clearance measured 69 px).
4. **Blind flicks work and stay valid** with stable slots: no shift on selection or before playback.
5. **The 300 ms reveal shows no flash to experts**, and with no timeout slow typists never lose a sequence.
6. **A tap on Alt never fires by accident.** Fails if Alt+Shift, ⌥⌃, Option-click, Alt-drag or Alt+Tab ever open the strip (verified in headless Chromium; needs real Windows, Mac+VoiceOver and Linux checks).
7. **The Find highlight never changes underneath the user**, and Enter runs what is highlighted. Verified at 60/200/500 ms.
8. **Every item is reachable without gestures or shortcuts** (tap → menu, Find).
9. **The docked handle never sits in the Android back zone** (centre at 48 px on all widths).

---

## 13. Prototypes

- **mobile.html:** a fake Tomo with a **tab bar dock** (or floating; toggle in the side panel). It covers the strip with stable slots, rest + slide up (Speed options, Seek scrub with Undo), tap options for 3+ choices, the menu (IME-safe, mirrored quick row with exactly N, grouped headings, range nudges from the item), hold-ring-release for the nook menu, the first-run "Tap or swipe · Left-handed?", the **reader modal with its own nook scope** and the **confirm that suspends nook**. Debug readout: `D`. Full-bleed on real phones, landscape included.
- **desktop.html:** a fake Donki. It covers tap-Alt strip (1…N left to right, focused, dimmed placeholders) with `Alt+digit` direct, Find (stable top hit, dedupe, queued Enter, grouped ARIA), sequences (delayed overlay, no timeout, dead-end rules), the grouped menu, the keymap editor (reserved incl. `Alt+1…9`, prefix, swap), the single-key switch, the study takeover, and the shadow-DOM, focused-button and repeat guards. A platform toggle simulates Mac and PC.
- **Not prototyped:** top-layer mounting and the real `ui.keys`/`ui.layers`; hiding the handle while the on-screen keyboard is up; the desktop "show nook button" pref and status-bar dock; `nook.adopt`; i18n/RTL; provider thumbnails.

## 14. Verification

- `node .claude/coord/scratch/nook/test-mobile.mjs`: **43/43** (CDP touch at 390×844, a 15/20/25° arc regression, hold-then-swipe, reader scope, suspension, landscape).
- `node .claude/coord/scratch/nook/test-desktop.mjs`: **60/60** (Alt+Shift, ⌥⌃, Option-click, AZERTY Windows `Alt+M`/`Alt+,`, Mac `µ`, shadow-DOM typing, Space on a focused button, repeat, stable slots, Find stability/dedupe/queued Enter, slow sequence, modified chord after a prefix, single-key switch).
- Reviewer scripts (`.claude/coord/scratch/nook-review/`) re-run:
  - Mobile: arcs 0–25° never seek (`pos 751→751`). Hesitate-then-swipe = strip. Quick row = strip = 5. IME `たべ → 食べ` intact. Nudges `−5:00 … +5:00`. Handle 48 px from the edge at 320/430.
  - Desktop: [1–3] never open the strip. [4] AZERTY Windows correct. [5] `vis` typed. [6] one card per hold. [7] no rows move, and "to" no longer gets a mid-word top hit. [9] `Alt+1` refused. [10] slow `g … d` works. Space-focus: the button wins. Strip-shift: unchanged.
  - Remaining: [4b] Mac AZERTY needs `getLayoutMap` (headless reports US, and there is none in Safari/Firefox). That is documented in §5.2.

## 15. Review response

| Item | Response |
|---|---|
| M1 accidental seek via lift | **Fixed.** ⊥-lift relative to the swipe line, 150 ms dwell to arm, range commits only after ≥ 8 px sideways scrub, Undo toast. |
| M2 stale strip highlight in scrub | **Fixed** (repaint on expand). |
| M3 hesitate → nook menu | **Fixed.** Hold arms a ring. Opens on release only. Movement continues as a swipe. |
| M4 mirrored quick row | **Fixed** (row-reverse on the right; 1 nearest the nook). |
| M5 count mismatch | **Fixed.** The menu row uses the strip's capacity. Tags only up to N. |
| M6 IME rebuild | **Fixed.** Shell rendered once. Body-only updates. Providers on committed text. |
| M7 hard-coded minute nudges | **Fixed** (`step`/`bigStep`/`format`). |
| M8 "lift" wording | **Changed** to "rest, then slide up". |
| M9 zero items | **Fixed.** No handle when empty. Search-only: tap focuses Find, sideways opens the menu. |
| M10 landscape | **Fixed** (full-bleed on coarse pointers ≤ 500 px tall). Option-column clipping is noted as a gap. |
| M11 group semantics | **Fixed** (`role=group` + headings; tags `aria-hidden`). |
| M12 caption overlap / "hold me" | **Changed** to "Tap or swipe · Left-handed?", dismissed on first touch. |
| D1–D3 Alt conflicts | **Fixed:** tap-only with modifier, pointer and wheel guards. `Alt+digit` direct. |
| D4 AZERTY | **Fixed:** ASCII `e.key` first, code fallback via layout map for non-ASCII. The DS ruling is refined (§5.2). Mac AZERTY without a layout map remains a gap. |
| D5 shadow-DOM fields | **Fixed** (`composedPath()[0]`). |
| D6 Space on a focused button | **Fixed:** bubble phase, `defaultPrevented`, interactive-element guard. |
| D7 top hit changes | **Fixed:** top hit is from actions only, synchronous, word-start ≥ 1.1. |
| D8 duplicates | **Fixed** (`dedupe` key). |
| D9 slow sequence | **Fixed** (no timeout once revealed). |
| D10 strip positions move | **Fixed:** active-scope candidates, context groups excluded below 100, dimmed placeholders. |
| D11 Alt+1 accepted in editor | **Fixed** (reserved, with the Linux note). |
| D12 Alt tap steals menu bar | **Changed:** stated in the guide and §5.3. Kept by design (F10 remains). |
| D13 listbox headers / names | **Fixed** (groups + `aria-keyshortcuts`). |
| D2 toggle with flipping label | **Changed:** Play/Pause is a `do`. Toggles have static labels. |
| D3 dead gestures | **Fixed** (sideways → menu when no strip items). |
| D5e release cycles N options | **Changed:** 2-option choices flip; 3+ show tappable options. |
| D6d timeout / D6e swallow | **Changed** per the DS ruling (§5.5). |
| D9 export/import | **Changed:** deferred. |
| §3.1 edge clearance | **Fixed:** centre ≥ 48 px, hit area inward, safe-area aware. |
| Tomo tab bar | **Designed and prototyped** (dock mode, D11). |
| Storia reader under modal | **Designed and prototyped** (§3.8 layer scopes, suspend otherwise). |
| Studio floating handle / Alt-drag | **Changed:** status-bar dock; tap-only Alt. |
| Q-I element name | **Open** (§11). Counter-proposal `nook-root`. |
| Q-A range scrub before device test | **Declined in part:** shipped gated (dwell + scrub + Undo) instead of disabled. Same drop criterion. |
| "Everything has a default shortcut" | **Clarified** (nook surfaces; Q-F). |

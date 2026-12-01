# @3sln/ui composite components: concept

Status: **concept for maintainer review, revision 1** (2026-12-01). Nothing here is built for real. It builds on `concepts/design-system/` (DS, revision 2 plus the classes/contrast/theme amendments that landed during this work) and supersedes the *packaging and decomposition* of `concepts/nook/` (nook rev 2). It keeps that concept's gesture, slot-stability and keyboard-guard results unless §13 says otherwise.

Every decision has a number (**C1…**) and a "would change my mind" line, so critics can attack it by reference. §17 lists the falsifiable claims, and §18 says which of them a script checks.

| File | What it proves |
|---|---|
| `x3ui-components.proto.js` | The runtime prototype for every part below. One classic script loaded after `../design-system/x3ui.proto.js`; both open from `file://`. It extends the DS package with `ui.commands`, `ui.anchors`, `ui.gesture`, `ui.search`, `ui.keymap` and `ui.pick`, and defines the 8 elements. |
| `palette-standalone.html` | Commands declared in the DOM. Native invoker buttons share a command's state with the palette. A shadow-root button is bound from JS. Payload triggers, dynamic JS registration, the choice "ask" step, toggles that keep the palette open, recents. No nook on the page. |
| `search-standalone.html` | Source registry. Lexical, a toy semantic engine and hybrid RRF swapped at runtime. A streaming "server" source, the settle/freeze stability rule, top hit, `>` prefix, queued Enter, recents, CJK and fuzzy matching. An inline form plus a dialog form. No nook on the page. |
| `keymap.html` | Hold-Alt/hold-Mod candidates and every failure case from the nook review. Sequence hints with no timeout and dead-end text. The standalone keymap editor (record, swap, reserved, persistence). A controller log says why each press did or didn't show. No nook on the page. |
| `nook-frame.html` | Desktop Studio-like app: nook **on/off** preference with the conventional toolbar as the fallback (no remount), toolbar and nook sharing commands, handle **auto / docked (status bar) / floating / hidden**, Alt-hold strip anchored to whichever applies, scope takeover (recording), suspension under an app confirm, toast anchoring by width. |
| `tomo-mobile.html` | Tomo's tab bar as the canonical D case: **off** (tabs + More), **docked** (nook in the More cell), **minimal** (floating, no tab bar). A real seek bar and scrollable list under the nook, gesture ownership, slide-up-to-scrub with its safeguards, and a Settings switch bound to the nook's own command. |

The demos load the shared proto with `<script src="x3ui-components.proto.js">`, next to the DS proto. That is one more relative script than "inline only". I chose it on purpose: one runtime driving five pages is the composability claim. Copying it into each page would hide drift.

**Verification:** `sh .claude/coord/scratch/arch/run-all.sh` runs **130 checks: 130 pass** in headless Chromium (palette 19, search 16, keymap 47 under emulated Mac *and* PC, nook-frame 25, tomo 23). Each check prints its claim by name, and the sections below cite the script. Screenshots are in `.claude/coord/scratch/arch/shots/`. Details and gaps are in §18.

Contents: 1 Decisions · 2 Packaging (A) · 3 Parts and APIs (B) · 4 Names (C) · 5 Opt-in nook (D) · 6 Anchoring (E) · 7 Hold modifiers (F) · 8 Handle preference (G) · 9 Nook vs standalone, the player (H) · 10 Gesture ownership (maintainer rule) · 11 Composition examples · 12 Per-app integration · 13 What moves out of the nook concept · 14 Prior art · 15 Asks of the DS · 16 Open questions · 17 Falsifiable claims · 18 Verification and known gaps

---

## 1. Decisions at a glance

| # | Decision | Would change my mind |
|---|---|---|
| C1 | **One npm package `@3sln/ui` with subpath exports for the composites, plus one DOM-free sibling `@3sln/audiobook`** (the storia-player core, media and lpf code), both in the `3sln/ui` repo as workspaces. One deck covers both. | A composite that needs a heavy dependency (e.g. an embedding model). That ships as its own package, the way `@3sln/audiobook` does. |
| C2 | **Commands are the model; every surface is a view.** One registry (`ui.commands`) holds *what* (name, label, kind, state, availability, run). Keys are *how* (`ui.keys` bindings created from `keys`, remappable). Palette, search, nook, toolbar buttons, menus, the lock screen and scrubbers are *where*. | A surface that needs per-surface state the registry can't express. None has so far: toggle, choice and range state lives on the command. |
| C3 | **`ui.commands`, `ui.anchors` and `ui.gesture` belong in DS core**, next to `ui.keys`/`ui.layers`. They are small, other core pieces consume them (toolbar, menus, tooltips, toasts, sheets), and the one-instance-per-window rule (DS D16) needs one registry. UIs are subpaths. | Core size pressure. They are ~6 KB min together in the proto's terms; a lazy `@3sln/ui/commands` that augments the package would also work. |
| C4 | **`<x3ui-command>` registers a command by being in the DOM** and fires `x3ui-invoke` when triggered from any surface. Its default action updates its own state (`checked`, `value`); `preventDefault()` makes it controlled. Native invoker buttons (`commandfor` + `command="--invoke"`, payload = `value`) are the zero-JS trigger and get state reflected onto them. JS apps use `ui.commands.register()` / `bind()`. | The Invoker Commands API not reaching Baseline. The prototype polyfills it in ~10 lines (light DOM only). |
| C5 | **Palette and search share one shell (`ui.pick`, VS Code's QuickPick).** The palette is the shell over the command source with a lexical engine. Search is the shell over registered sources with the app's engine. Nook's Find is search with the command source included and `>` to narrow. | A palette that must look and behave unlike search. I haven't found one in the prior art (VS Code, Linear and Raycast all share one). |
| C6 | **Search contract: sources either *retrieve* (`search(q)` streams results) or *supply documents* (`documents()`), and the APP picks the engine** for document sources: lexical (shipped default), semantic (the app supplies `embed`), or hybrid (shipped RRF combinator). There is no cross-source score merging: sources are sections. | Evidence that users want one blended list across sources. Then RRF across sections becomes an opt-in ranker. |
| C7 | **Stability rule:** rows painted for a query never move once the user has interacted or 250 ms have passed since first paint. Later sections and hits append below. Before that, canonical order applies. The highlight is tracked by key, and Enter runs exactly the highlighted row (queued if none yet). | A user study showing the 250 ms settle reorder is noticed (then 0 ms: append-only from the first paint). |
| C8 | **Keymap = `ui.keys` + `@3sln/ui/keymap`**. Core matches and dispatches. The subpath persists remaps, computes candidates and owns the hint overlay (`x3ui-key-hints`) and the editor (`x3ui-keymap-editor`). There is no second registry. | — |
| C9 | **Hold a modifier → see that modifier's chords, until release** (Alt 450 ms, Mod 900 ms). The display is **passive** (no focus, no state, aria-hidden) and is **cancelled by anything else**: any key incl. modifiers, a pointer down, > 8 px of pointer travel, wheel, blur, an editable target (Alt), AltGr, an app modal. A tap does nothing, so the browser default is kept. The Alt keyup is `preventDefault`-ed only after a hint was shown. The same overlay shows sequence candidates. | Field data that 450 ms flashes the strip for layout-switch users (raise to 600 ms) or delays novices (it's a pref). |
| C10 | **Nook is opt-in clutter reduction.** The preference is per user and per app (default per app: tomo off, studio on). The frame exposes `:state(on|off|docked|floating|hidden)`. The **app** decides what conventional chrome to hide in each state with plain CSS, so nothing remounts. `<x3ui-nook-dock>` is the per-spot "slot": its children are the fallback. | An app whose conventional UI is too costly to keep mounted while hidden. Then it renders lazily on `x3ui-nook-change`, which is the same contract. |
| C11 | **Anchors are by purpose, not by provider.** `ui.anchors.resolve('status'|'hints', {shape})` is answered by the highest-priority eligible provider, else the viewport default. Nook is just one provider, eligible only when on, visible and not inert under a modal. | A third consumer that needs geometry names. Then providers gain named sub-regions; consumers still ask by purpose. |
| C12 | **Handle preference `auto / docked / floating / hidden`.** Auto = docked if the app offers a visible dock spot, else floating, fading to 45% on fine pointers away from it. Hidden is offered only where a keyboard is likely (fine pointer). The Alt strip and hints then anchor to the virtual corner. | — |
| C13 | **Gesture ownership is a DS rule** (maintainer). Rule A: a control reacts only to gestures that *begin* on it. Rule B: a claimed gesture is exclusive (capture, underlay, click suppression, no scroll). `ui.gesture.drag()` is the single helper, and nook, sheets, scrubbers and the player use it. | — (maintainer rule). My measurement of what the underlay adds is in §10.4. |
| C14 | **The storia player splits three ways.** DOM-free `@3sln/audiobook` (transport, cues, m4b/lpf, MediaSession policy). Generic `@3sln/ui/media` (transport contract, `mediaCommands()`, `x3ui-media-scrubber`, rate and time parts). `@3sln/ui/audiobook` (`<x3ui-audiobook>`: cover stage, chapters, downloads UI, panels via slots). Tomo and storia get player verbs from one `mediaCommands()`, so the mini-player buttons, the nook strip, the keys and the lock screen cannot drift. | Tomo needing a materially different transport. `mediaCommands` takes any transport, so this only changes adapters. |

---

## 2. Packaging and repo layout (A)

### 2.1 Layout

```
3sln/ui  (MIT; bun workspaces)
├─ package.json                 workspaces: ["packages/*", "deck"]
├─ packages/
│  ├─ ui/                       → npm @3sln/ui
│  │  ├─ src/core/              install(), tokens, icons, layers, place, keys, commands*, anchors*, gesture*, toast, menu, dialog, toolbar
│  │  ├─ src/theme/             @3sln/ui/theme            (DOM-free, unchanged)
│  │  ├─ src/pick/              @3sln/ui/pick             (quick-pick shell; = DS's planned ui.choose)
│  │  ├─ src/palette/           @3sln/ui/palette          <x3ui-command-palette>
│  │  ├─ src/search/            @3sln/ui/search           <x3ui-search>, registry, engines/lexical, engines/hybrid
│  │  ├─ src/keymap/            @3sln/ui/keymap           <x3ui-key-hints>, <x3ui-keymap-editor>, persist, hold controller
│  │  ├─ src/nook/              @3sln/ui/nook             <x3ui-nook-frame>, <x3ui-nook-dock>
│  │  ├─ src/media/             @3sln/ui/media            transport contract, adapters, mediaCommands(), <x3ui-media-*>
│  │  └─ src/audiobook/         @3sln/ui/audiobook        <x3ui-audiobook>  (peer: @3sln/audiobook)
│  └─ audiobook/                → npm @3sln/audiobook  (ex @3sln/storia-player/{core,media,lpf,sources}; zero deps)
├─ deck/                        ONE deck: cards/design-system/**, cards/components/**, demos/** (each element has a <deck-demo>)
└─ concepts/                    these concept folders (removed once real code lands)
```
`*` = new in core (C3).

`@3sln/ui` exports map (excerpt):
```json
{ ".": "./src/core/index.js", "./theme": "./src/theme/index.js", "./pick": "./src/pick/index.js",
  "./palette": "./src/palette/index.js", "./search": "./src/search/index.js", "./search/engines/*": "./src/search/engines/*.js",
  "./keymap": "./src/keymap/index.js", "./nook": "./src/nook/index.js", "./media": "./src/media/index.js",
  "./audiobook": "./src/audiobook/index.js", "./icons/*": "./src/icons/*.js" }
```
Each subpath's side effect is `customElements.define` of its own elements, guarded and idempotent. Each also exports a `define*()` for apps that want no side effects.

### 2.2 Options wargamed

| Option | For | Against | Verdict |
|---|---|---|---|
| **One package, subpaths** (chosen for everything with a DOM) | Version skew between the registry and nook is impossible. The DS one-instance rule (D16) stays trivially true. Tree-shaking by subpath. One changelog, one deck. | A palette bug fix bumps the DS version. Pre-1.0 this costs nothing. | **Chosen** |
| `@3sln/ui` + `@3sln/nook` + `@3sln/ui-search`… (a package per composite) | Independent release cadence | A peer-dependency matrix (nook@x needs palette@y needs ui@z). Two registries if a dedupe fails, which DS D16 only papers over with a warning. Six things to version for one author. | Rejected |
| Domain code (m4b/lpf parsing) inside `@3sln/ui` | Fewer packages | **Tomo's server imports `@3sln/storia-player/media` and `/lpf`** (`tomo/src/server/domain/probe.js:9-10`) in Node. A server must not depend on a UI package, and "zero dependencies, runs in a Worker" is that code's selling point (its README). | Rejected → `@3sln/audiobook` |
| Leave the player in the storia repo | No move | The maintainer wants it decoupled. Storia's main branch doesn't even use the element yet (`origin/claude/storia-player-custom-element-iqeuex` "Storia's player IS the element" is unmerged). Tomo depends on 0.0.2 from npm. | Rejected |

**Deck:** one deck at `deck/`. Cards are grouped `design-system/…` and `components/{commands,palette,search,keymap,nook,media,audiobook}.md`, and each has a `<deck-demo>`. The five HTML prototypes here become the seed demos. The deck's driver exposes properties: platform (Mac/PC emulation via `?mac=`), engine, nook preference, handle mode, hold delays.

### 2.3 Module graph

```
                         ┌──────────────────────── @3sln/ui (core) ───────────────────────────┐
                         │ install(document) → ui                                              │
                         │  tokens · icons · motion · layers · place · popover/menu/dialog     │
                         │  ui.keys ◄──── ui.commands ────► x3ui-command (+ invoker bridge)    │
                         │  ui.anchors ◄── ui.toast            ui.gesture ◄── popover sheets   │
                         └──────▲───────────▲───────────▲───────────▲───────────▲──────────────┘
                                │           │           │           │           │
                     @3sln/ui/pick    @3sln/ui/keymap   │     @3sln/ui/media    │
                      (QuickPick)      persist, hold,   │      transport,       │
                        ▲     ▲        hints, editor    │      mediaCommands,   │
                        │     │            ▲            │      x3ui-media-*     │
          @3sln/ui/palette  @3sln/ui/search│            │           ▲           │
          x3ui-command-     x3ui-search,   │            │           │           │
          palette           registry,      │            │   @3sln/ui/audiobook ─┼──► @3sln/audiobook (peer, DOM-free)
                ▲           engines        │            │   x3ui-audiobook      │      core · media(m4b) · lpf
                │             ▲            │            │                       │          ▲
                └──── lazy ───┴── lazy ────┴────────────┴── @3sln/ui/nook ──────┘          └── tomo server (Node)
                                                            x3ui-nook-frame, x3ui-nook-dock
```
Arrows point at dependencies. Nook imports palette, search and keymap **lazily** (`import()` on first open), so a nook-only page pays for core + nook until a surface opens. Nothing depends on nook. That is how H ("each part usable without nook") is enforced structurally: three of the five demos load no nook at all.

---

## 3. Parts and APIs (B)

### 3.1 Commands (B1): registry, element, invokers

```js
const ui = install(document, {app: 'tomo'});          // DS ask: app id namespaces all composite persistence (§15)

const off = ui.commands.register({
  name: 'player.toggle',                              // identity; also the ui.keys binding id (so remaps key off it)
  kind: 'do',                                         // 'do' | 'go' | 'toggle' | 'choice' | 'range'
  label: (ctx) => ctx.playing ? 'Pause' : 'Play',     // values or functions of ctx (pull model: read when a surface paints)
  icon:  (ctx) => ctx.playing ? 'pause' : 'play',
  description, group: 'Now playing', aliases: ['resume'],
  keys: ['Space', 'K', 'MediaPlayPause'],             // DEFAULT bindings → ui.keys.bind under the hood
  priority: 99,                                       // ordering in lists; ≥ 60 = nook strip candidate; ≥ 100 = takeover
  quick: 99 | true | false,                           // explicit nook strip opt-in/out (overrides priority)
  when: (ctx) => !!ctx.book, unavailable: 'when something is playing',   // dimmed, never removed (stable slots)
  run: (value, meta) => player.toggle(),              // value = new state for toggle/choice/range; meta.source says who
  // toggle/choice/range: value(ctx); choice: options [{value,label,icon}]; range: min,max,step,bigStep,format
  // go: href | run, current(ctx)    flags: palette:false, allowInEditable, repeat, overrideControls, inLayer
});
ui.commands.scope('study', defs, {priority: 3, layer: dialogEl})  // lifetime + key priority + modal opt-in → disposer
ui.commands.invoke(name, payload, {source})          // THE entry point every surface calls → {ok, value} | {ok:false, why}
ui.commands.bind(control, name)                      // any <button>/<input type=range> anywhere (shadow DOM): reflect + run
ui.commands.get(name)                                // resolved state {label, icon, enabled, unavailable, checked, value, display…}
ui.commands.list(), .context.set({...}), .asSource()  // asSource(): the registry as a search document source
ui.commands.addEventListener('change' | 'invoke' | 'refused', …)
```

**Availability (one rule for every surface).** A command is available when its scope is active, it isn't under an app modal it doesn't belong to (layer rule, §3.7), `when(ctx)` is true, and it isn't `disabled`. Unavailable commands keep their place: dimmed in lists, `aria-disabled` on buttons (still focusable, with a reason on activation), and dimmed placeholders on the strip. **Command surfaces are exempt from the layer rule.** The palette's own modal `<dialog>` must not suspend the commands it exists to run. The prototype hit exactly this bug: an empty palette. Under a surface, only the *keys* pause, except `allowInEditable` ones.

**The element.** The DOM is a registration API, so non-JS-heavy pages (storia SSR, docs) and dodo apps both work:

```html
<x3ui-command id="view.theme" label="Theme" icon="system" kind="choice" value="light dark" group="View" aliases="dark mode">
  <option value="light dark">System</option><option value="light">Light</option><option value="dark">Dark</option>
</x3ui-command>
<x3ui-command id="fmt.bold" label="Bold" icon="bold" kind="toggle" keys="Mod+B" group="Format"></x3ui-command>

<!-- Native invokers: no JS, state reflected (aria-pressed, aria-disabled, aria-keyshortcuts, aria-label if unlabelled) -->
<button commandfor="fmt.bold" command="--invoke"><x3ui-icon key="bold"></x3ui-icon></button>
<button commandfor="view.theme" command="--invoke" value="dark">Dark</button>   <!-- value = payload -->
```
```js
document.addEventListener('x3ui-invoke', (e) => {   // bubbles, composed, cancelable; from the <x3ui-command>
  const {name, value, previous, source, invoker} = e.detail;       // source: invoker|control|key|palette|search|nook|strip|alt-digit|mediasession|api|undo
  if (name === 'fmt.bold') editor.bold(value);
});
el.run = (value, meta) => …;   el.when = (ctx) => …;   el.invoke(150, {source: 'button'});   // JS conveniences
```
- **Identity:** `name` attribute, else `id`. Using the id as the name keeps one identifier and makes `commandfor` work. Dots are valid in ids.
- **Attributes:** `name label description icon group kind keys priority quick checked value min max step big-step href disabled unavailable hidden scope aliases`. `keys` is comma-separated, and the comma key is spelled `Comma`. `hidden` = registered but not listed (`data-no-palette` in the proto).
- **Default action vs controlled:** after `x3ui-invoke`, a toggle flips `checked` and a choice/range sets `value`, unless a listener called `preventDefault()` (controlled: the app sets the attribute). This mirrors `<input>` + `change`.
- **Invoker reach:** `commandfor` is an IDREF, so it only works within one tree scope. The element reflects state onto invokers *in its own root*. Buttons inside other shadow roots use `ui.commands.bind(button, name)`. The prototype verifies both on one command (test-palette).
- **Browser support (to verify, not assumed):** Invoker Commands (`command`/`commandfor`, custom `--` commands) shipped in Chromium 135 and Firefox 144. Safari is in the 26.x line, so check Baseline before relying on it. The proto polyfills light-DOM invokers with a delegated click. Playwright's Chromium has native support (test-palette).

**Prior art:** VS Code separates `commands.registerCommand(id, fn)`, `keybindings` (key + `when`) and `menus` contributions, and so do we (command / `keys` default + user remap / surfaces). Obsidian `addCommand({id, name, callback, checkCallback, hotkeys})`: `checkCallback` = our `when`. Old nook had `<nook-command>` DOM definitions, so the element is familiar to its users. kbar `actions` have `section`, `shortcut` and nested `parent`. Nested choice is our `ask` step.

### 3.2 Keymap (B2)

`ui.keys` (core, unchanged except the asks in §15) matches and dispatches. `@3sln/ui/keymap` adds:

```js
ui.keymap.load('donki')                 // apply user remaps from localStorage x3ui:v1:app:donki:keys (storage event syncs tabs)
ui.keymap.remap(id, ['Alt+F'] | null)   // persist + ui.keys.remap
ui.keymap.validate(id, keys)            // ui.keys.validate + composite reservations (nook: Alt+1…9) + Mac ⌥E/U/I/N/` dead keys
ui.keymap.reserve('Alt+1', reason)      // composites reserve chords with a human reason
ui.keymap.candidates({mods:Set|prefix}) // what can follow the current partial input (eligible bindings only)
ui.keymap.configure({holdDelay:{Alt:450, Mod:900}, seqDelay:300, holdHints:true, sequenceHints:true})
ui.keymap.addEventListener('hold' | 'sequence' | 'hold-log', …)   // the overlay and the demo log listen
```
```html
<x3ui-key-hints></x3ui-key-hints>        <!-- one per document; nook creates it if absent; passive manual popover, aria-hidden -->
<x3ui-keymap-editor></x3ui-keymap-editor> <!-- standalone: put it in a settings page; nook shows it for `?` on desktop -->
```
- **One overlay, two triggers:** held modifiers (§7) and sequence prefixes (`g …`, shown after 300 ms and then waiting with no timeout until Esc, click, blur or a key). Dead ends say "`G` then that key isn't a shortcut". Swallow and pass-through follow DS §7.8.
- **Editor:** grouped by command group, with a filter. Record: a modified chord commits at once, and a plain key waits 0.9 s for a second key. Esc cancels, Backspace clears. Duplicates offer *Use here, unassign there / Swap / Cancel*. Reserved and prefix clashes are refused with a reason. Custom bindings get a dot and a Reset.
- **Accessibility:** the overlay is a visual aid (`aria-hidden`). Screen-reader users get `aria-keyshortcuts` on every bound control, the editor (a real list) and `?`.

### 3.3 Search (B3): sources, engine, ranking, streaming

```ts
interface SearchSource {
  id: string; label: string; icon?: string;
  priority?: number;        // section order (higher first); commands = 1000
  minQuery?: number;        // chars before it runs (0 ⇒ may offer suggest() on empty)
  debounce?: number;        // ms, per source (servers)
  // EITHER retrieve (server, IndexedDB FTS, the app's own vector DB):
  search?(q: Query, ctx: {signal: AbortSignal, limit: number}): Result[] | Promise<Result[]> | AsyncIterable<Result[]>;
  // OR supply a corpus and let the app's engine match:
  documents?(): Doc[] | Promise<Doc[]>;          // Doc: {id, title, subtitle?, keywords?, icon?, vector?}
  toResult?(doc: Doc, hit: Hit): Result;
  suggest?(): Result[] | Promise<Result[]>;        // empty-query rows ("Suggested here")
  open?(docOrResult): void | Promise<void>;        // or Result.run / Result.href
  engine?: SearchEngine;                           // per-source override of the app default
}
interface SearchEngine {          // the APP decides lexical vs semantic vs hybrid
  id: string;
  index(sourceId: string, docs: Doc[]): void | Promise<void>;      // incremental index per source; ui.search.refresh(id) re-reads
  query(q: Query, o: {sourceIds: string[], signal, limit}): AsyncIterable<{sourceId, hits: Hit[], final: boolean, replace?: boolean}>;
}
type Query  = {text: string, tokens: string[]};                         // committed text only (IME-safe)
type Hit    = {id, score: number, matches?: [start, end][], why?: string};   // matches → <mark> highlight
type Result = {id, title, subtitle?, icon?, thumb?, kbd?, href?, run?(), dedupe?: string, score?, matches?};
```
```js
import {createLexicalEngine, hybrid} from '@3sln/ui/search';
const semantic = createSemanticEngine({embed: (text) => worker.embed(text), threshold: .45}); // app-owned model
await ui.search.configure({engine: hybrid([createLexicalEngine(), semantic], {k: 60})});
const off = ui.search.provide({id: 'cards', label: 'Cards', icon: 'text', documents: () => db.cards.all()});
ui.search.provide({id: 'catalogue', label: 'Catalogue', minQuery: 2, debounce: 60, async *search(q, {signal}) { yield* api.stream(q.text, {signal}); }});
```
- **Shipped engines.** `createLexicalEngine({fields})`: NFKD fold, word-start/prefix/substring/fuzzy scoring (the tightest subsequence window wins), every token must match, CJK substring (no word boundaries), title highlights. `hybrid(engines, {k})`: reciprocal-rank fusion that streams the fastest engine first and then a fused `replace`. `createSemanticEngine({embed})` is a ~20-line *shell*: cosine over app-provided vectors. **We never ship a model.** The app computes vectors (a Worker, a server, plume's on-device stack).
- **Ranking and merging.** Within a section: the engine's or the source's order. Across sections: priority order, no score comparison. Calibrating BM25 against cosine against a server's opaque score is ill-posed, and a blended list moves rows. **Top hit** exists only when commands are included. It is decided synchronously at first paint from a word-start command match (score ≥ 1.1), as nook rev 2 did. `dedupe` keys drop a later row that duplicates an earlier section's row.
- **Streaming and stability (C7).** Each query gets an AbortController. Sources report `pending`, then batches, then `final`. Painting is canonical until the user interacts (arrow key, pointer) or 250 ms after first paint. From then on it is **append-only**: painted rows keep their positions, late hits and late sections go below, and `replace` batches only add rows that weren't already there. Search tests 7–10 measure both regimes with a 600 ms "model" and a 180 ms one.
- **Recents:** `x3ui:v1:app:<app>:recents` (20; snapshot title, icon and source). Shown first on an empty query, filtered by the active scope. A source may rehydrate or drop stale ones with `resolve(id)` (not prototyped).
- **IME-safe input:** the `<input>` is created once per instance and never re-rendered. Queries run on `input` only when not composing, and on `compositionend`. Enter/arrows with `isComposing || keyCode 229` are ignored. Keys typed in the field never reach app shortcuts. Palette test 19 checks it with `た → 食`.
- **Prior art:** Algolia Autocomplete (`getSources()` returning sources with `getItems`, plugins for recent searches and query suggestions) is the closest model. We keep their "sources are sections" and drop "every source is async". DocSearch (sections per hierarchy level, recents and favourites on empty). cmdk (the filter is pluggable, and `shouldFilter=false` for server results is our retrieving source). Raycast root search (fixed sections, no cross-section re-rank). Spotlight's late top hit is the anti-pattern the settle rule exists for.

### 3.4 Quick pick and palette (B1 UI)

```js
const pick = ui.pick(hostWithShadowRoot, {presentation: 'dialog'|'inline', placeholder, scopes, settle: 250,
  provider(text, scope, sink, signal) { sink.section({id, label, order}, rows, {final, replace}); sink.pending(meta); },
  onAccept(row, {section}) { return 'close' | 'stay' | {ask: {title, provider, onPick}} } });
```
```html
<x3ui-command-palette keys="Mod+Shift+P"></x3ui-command-palette>   <!-- `keys=""` = no shortcut; open() from JS -->
```
Palette behaviour per kind: **do/go** run and close. **toggle** flips and stays open (switch shown, as in the nook rule "switches stay open"). **choice** chains an *ask* step listing its options in the same field (Backspace on empty goes back). **range** asks with ±step/±bigStep rows plus "Set to N" when a number is typed, then commits with an Undo toast. The empty query shows *Recently used* (MRU 10), then all commands grouped by scope priority. **Default keys:** `Mod+Shift+P` always. `Mod+K` goes to the broadest finder present: `<x3ui-search>` if the page has one, else the palette (the demo page sets `keys="Mod+Shift+P, Mod+K"` because it has no search).

### 3.5 Nook (B4)

```html
<x3ui-nook-frame app="tomo" default="off" side="end">   <!-- display: contents; wraps the app; owns nook surfaces -->
  …app…
  <nav class="tabbar">… <x3ui-nook-dock label="More"><a href="#settings">More</a></x3ui-nook-dock></nav>
</x3ui-nook-frame>
```
```css
x3ui-nook-frame:state(floating) .tabbar { display: none; }      /* the app decides what nook replaces (C10) */
x3ui-nook-frame:state(on) .toolbar .extra { display: none; }
```
```js
frame.prefs                    // {enabled, handle:'auto'|'docked'|'floating'|'hidden', side, expand:'slide-up'|'tap', holdHints}
frame.mode                     // 'off' | 'docked' | 'floating' | 'hidden'  (pref resolved against what the app offers + input)
frame.setPref({...}); frame.open('menu'|'options'|'keys'|'find'); frame.quick()   // resolved strip slots
frame.addEventListener('x3ui-nook-change', e => e.detail)   // for apps whose conventional UI is JS-rendered
```
**What the frame contributes, only when its inputs exist:**

| Surface | Appears when | Notes |
|---|---|---|
| Handle (floating or docked) | nook on, mode ≠ hidden, not suspended | Gestures as nook rev 2 (tap → menu, sideways → strip, up/diagonal → menu, hold-release → options), now on `ui.gesture` (§10) |
| Quick strip | ≥ 1 command with an icon and `quick` or priority ≥ 60 (global scope), or a takeover ≥ 100 | Stable slots, dimmed placeholders, capacity by room (4–6 on phones, 9 on desktop). Desktop: rendered inside the Alt-hold hint with badges 1…N |
| Menu ("Everything here") | nook on | Quick row (exactly the strip's N) + an **inline quick-pick**: empty = every command grouped, typing = Find (actions + all search sources). One field, IME-safe |
| Find dialog | an `<x3ui-search>` is on the page | `Mod+K` |
| Palette | always (commands exist the moment nook does) | Via the menu, or `Mod+Shift+P` if the app includes the palette element |
| Keymap editor | ui.keys has bindings **and** a fine pointer is present | `?`, and in nook options |
| Key hints | the keymap module is loaded | Created by nook if absent; anchored by nook (§6) |
| Nook options | always | On/off, button, side, strip expand mode (touch), hold hints (desktop), shortcuts… |

Nook registers its own commands, and they are ordinary commands: `nook.enabled` (toggle), `nook.menu` (`Alt+M`), `nook.options` (`Alt+,`), `keys.show` (`?`), `quick.1…9` (`Alt+1…9`, reserved in the editor with a reason). Because `nook.enabled` is a command, **the app's Settings page can bind a switch to it** (tomo demo) and the palette can find "Nook" while nook is off (test-nook-frame). That answers "how does a user who turned nook off turn it back on?" without nook-specific UI in the app.

### 3.6 Anchors (E) and toasts

```js
ui.anchors.provide('hints', {id: 'nook', priority: 10, when: () => on, rect: () => handleRect, placement: {row: 'top-end', column: 'top-end'}})
ui.anchors.resolve('status', {shape: 'column'})   // → {id:'nook'|'viewport'|…, rect, placement, offset}
ui.anchors.place(el, 'hints', {shape: 'row'})    // positions a fixed/top-layer element; sets data-anchored-by (tests)
ui.toast(msg, {undo, action, timeout})            // DS toast; the region is placed through anchors('status')
```
Purposes today: `status` (toasts, Undo) and `hints` (key candidates, Alt strip). Defaults: status = viewport bottom-centre above `--x3-reserve-bottom`, hints = viewport bottom-end. See §6 for the decision.

### 3.7 Modal layers (unchanged rule, new home)

The DS rule stands: under an app modal, nook suspends and toasts mount inside the modal. It now lives in **commands**: a command whose scope isn't tied to the top modal is unavailable ("not while a dialog is open"), so keys, the strip, the palette and invokers all refuse it consistently. A modal that wants controls registers `ui.commands.scope('reader', defs, {layer: readerDialog})` (the Storia reader). Nook then shows only that scope, mounted in the layer's container. The prototype covers suspension (test-nook-frame). The layer-scope mount is as prototyped in nook rev 2 `mobile.html`, not re-prototyped here.

### 3.8 Media (H)

```ts
interface Transport extends EventTarget {            // 'change' events
  state(): {title?, playing, position, duration, rate, buffering?, chapter?, chapters?, sleep?};
  play(); pause(); toggle(); seek(s); skipBy(d); setRate(r); next?(); prev?(); setSleep?(v);
}
mediaCommands(ui, transport, {prefix:'player', group, skip:[10,30], rates, scope, quick:{toggle:99, seek:85, rate:80}}) → off
// registers player.{toggle,back,forward,seek(range),rate(choice),sleep(choice),next,prev} + MediaSession handlers → invoke()
fromMediaElement(audioEl) → Transport        // adapters; @3sln/audiobook's Player satisfies Transport natively
```
```html
<x3ui-media-scrubber command="player.seek" label="Seek"></x3ui-media-scrubber>   <!-- role=slider; Rule A; one commit per drag -->
<button data-command="player.toggle">…</button>  → ui.commands.bind(btn, 'player.toggle')      <!-- or a commandfor invoker -->
```
`quick` lets each app choose which player verbs sit on its strip, which tomo needs: its strip must also carry navigation in minimal mode.

---

## 4. Element and event names (C)

| Element | Role | Why this name |
|---|---|---|
| `x3ui-nook-frame` | Wraps the app; provides the nook overlay, preference, states and anchors | The maintainer's pick. "Frame" says *container that provides an overlay*, not "a widget you place". `display: contents`, so it costs no layout |
| `x3ui-nook-dock` | A spot in app chrome where the handle can dock; its children are the fallback | "Dock" = where the handle docks (nook rev 2 vocabulary) |
| `x3ui-command` | Registers a command by being in the DOM; fires `x3ui-invoke` | Matches VS Code/Obsidian "command" and the native `command`/`commandfor` invokers it pairs with |
| `x3ui-command-palette` | Palette dialog over commands | Not `x3ui-palette`: in a design system with colour palettes and tokens, "palette" alone is ambiguous |
| `x3ui-search` | Omni search (dialog or `presentation="inline"`) | Short. Distinct from the native `<search>` landmark, which an app may still wrap it in |
| `x3ui-key-hints` | Candidate overlay for held modifiers and sequences | "Hints" (as in Vimium link hints, Office KeyTips) |
| `x3ui-keymap-editor` | Keyboard shortcut list and editor | — |
| `x3ui-media-scrubber`, `x3ui-media-rate`, `x3ui-media-time`, `x3ui-media-transport` | Generic media parts | One `x3ui-media-` family; only the scrubber is prototyped |
| `x3ui-audiobook` | The ex-`<storia-player>` | Says what it plays, not which product it came from. Storia, tomo and plume previews all use it |

**Events:** `x3ui-invoke` (command ran; cancelable default action), `x3ui-pick` (a palette/search row was chosen), `x3ui-nook-change` (preference or mode), `x3ui-nook-open` (`{view}`), `x3ui-hints` (overlay shown; for tests and analytics), `x3ui-scrub` (`{value, previous}`, for Undo). All bubble and are composed.
**States:** `x3ui-nook-frame:state(on|off|docked|floating|hidden)`. Per the DS amendment, styling hooks are custom states or classes, never data attributes. The proto also mirrors `data-mode` for tests only.
**Storage keys:** `x3ui:v1:shared:nook` (side, expand, holdHints: shared across 3sln apps on one origin) and `x3ui:v1:app:<app>:{nook,keys,recents,palette-recents}`. The nook rev 2 keys (`nook:v1:*`) are re-baselined with no migration (no back-compat yet).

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
| **e. Commands as the shared logic** | Toolbar button and nook item bound to one command | ✓ Tabs are `go.*` commands; mini-player buttons are `player.*` | ✓ Every toolbar button is an invoker | — | **Chosen**: it's what makes c and d free |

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
| `hints` | Nook on: docked cell, floating handle, **or the virtual corner when hidden** (so hold-Alt shows the strip where the handle would be) | Viewport bottom-end (keymap demo: no nook) |
| `status` (toasts) | Nook on, handle visible, **compact width** (thumb reach for Undo after a strip action) | Viewport bottom-centre (Material snackbar position, where desktop users look) |

Verified: hints anchor to the docked cell, the floating handle and the hidden corner, and fall back to the viewport when nook is off. Toasts are bottom-centre at 1280 px and beside the nook at 400 px (test-nook-frame; test-keymap). Under an app modal, nook's provider is inert and skipped, so the DS "toasts mount inside the modal" rule still holds.

---

## 7. Desktop: holding a modifier (F)

### 7.1 The rule

**Holding a modifier shows the chords for that modifier until it's released.** Hold Alt/⌥ for the quick items (Alt+1…N, rendered by nook as a badged strip) plus the app's Alt chords. Hold Ctrl/⌘ longer to list the Mod chords. While the overlay shows, pressing the rest of a chord runs it (it *is* a chord: `ui.keys` handles it; the overlay just closes). Sequence prefixes use the same overlay. This generalises iPadOS (hold ⌘ for the shortcut HUD) and PowerToys Shortcut Guide (hold ⊞ for ~1 s), and keeps Emacs which-key's idea of delayed candidates after a prefix.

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

## 8. Desktop handle preference (G)

| Pref | Desktop | Touch |
|---|---|---|
| **auto** (default) | Docked if the app offers a visible `x3ui-nook-dock` (Studio's status bar), else floating, idling at 45% opacity while the pointer is > 160 px away (AssistiveTouch's idle fade) | Docked if a dock exists (tomo tab bar), else floating |
| **docked** | In the dock spot. Offered only if the app has one | Same |
| **floating** | Corner button above `--x3-app-inset-bottom` | Same; the floating handle writes `--x3-overlay-inset-bottom` |
| **hidden (keys only)** | No handle. Alt-hold strip, hints and the menu (`Alt+M`) anchor to the virtual corner. Offered only with a fine pointer | Not offered (no keyboard); falls back to docked/floating |

The options view shows only applicable choices and explains what Auto resolves to ("Auto = in the app's bar; fades when the pointer is away"). Verified in test-nook-frame. **Integration rule found while prototyping:** an app with bottom chrome (Studio's status bar) must reserve it in `--x3-app-inset-bottom`, or a floating handle overlaps it. The first screenshot did exactly that.

---

## 9. What is nook, what stands alone, and the player (H)

### 9.1 Decision

| Part | Where | Usable without nook? | Why it isn't nook |
|---|---|---|---|
| Command registry, `<x3ui-command>`, invoker bridge, `bind` | **core** | Yes (palette demo) | Toolbars, menus, tooltips and the lock screen all consume it |
| Anchors, gesture ownership | **core** | Yes | Toasts, sheets, scrubbers, the player |
| Quick pick (`ui.pick`) | `@3sln/ui/pick` | Yes | It is DS's planned `ui.choose` |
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
| `core/mediasession.js` | Policy stays in `@3sln/audiobook` as the default `mediaSession` option. *Binding* lock-screen actions to commands → `mediaCommands()` | Generic mechanism, audiobook policy |
| Scrubber (chapter-relative, with chapter ticks), skip buttons, rate choice, time display, sleep timer | `@3sln/ui/media`: `x3ui-media-scrubber` etc., and `player.*` commands | **Generic** (podcasts, Studio previews, donki TTS) |
| `ui/index.js` (dodo vnodes), `ui/styles.js` (`--storia-*`), `ui/icons.js` (Material paths) | `<x3ui-audiobook>` re-built on `--x3-*` tokens, `<x3ui-icon>`, commands and media parts. `--storia-*` is deleted; tomo's 15-line token mapping (`app.css:681-700`) disappears | Audiobook shell |
| Slots and panels (`slot="panel" data-panel=…`) | Kept as is (a good contract) | — |
| Render hooks (`trackActions`, `chapterRow`, `stage`) that need *the app's* dodo injected | **Replaced**: per-row actions are commands registered with `scope: 'audiobook.chapter'` and invoked with payload `{cueId}`, shown in each row's ⋯ menu; the stage is a slot. The element renders its own shadow DOM, so the injected-dodo identity problem goes away | — |
| `storia-*` events | `x3ui-audiobook-*` for player lifecycle (`loadedmetadata`, `downloadrequest`…). Transport *verbs* are commands, so `x3ui-invoke` covers them | — |

**How player controls plug into nook and commands:** `mediaCommands(ui, el.transport, {quick})` registers `player.*` once. The element's own buttons, the app's mini-player (`ui.commands.bind`), the nook strip (Seek as a range, Speed as a choice), the keys (Space/K, J/L, arrows: never stealing from a focused control, DS §7.8), and the OS lock screen (MediaSession handlers → `invoke`, `source: 'mediasession'`) are views of the same eight commands. Tomo and storia call the same function, so they can't drift (nook rev 2's "preset" idea, now a plain media function).

---

## 10. Gesture ownership (maintainer rule)

### 10.1 The rule

- **Rule A (origin).** A control reacts only to a gesture that **begins in its own hit area**: `pointerdown` on it, then `setPointerCapture`. Never to hover, never to `mousemove` on `window`, never to a drag that started elsewhere. Native `<input type=range>` already behaves this way, and custom controls must match it.
- **Rule B (exclusive claim).** Before the **claim threshold** the browser may still scroll (the owner declares `touch-action` for the axes it doesn't claim). Once a component claims, it owns that pointer until it lifts: pointer capture, a transparent top-layer **underlay** that swallows other pointers, wheel and hover, **suppression of the trailing click**, and no scroll. One claim per pointer; the first claimer wins and later claims return `null`.

### 10.2 The DS seam

```js
const c = ui.gesture.claim(pointerEvent, {owner, underlay: true, suppressClick: true, below: [surfacesToKeepAbove]});
c?.release();                                   // also automatic on pointerup; survives a lost capture (owner removed)
ui.gesture.drag(el, {threshold: 8, axis: 'x'|'y'|'both', onDown, onStart, onMove, onEnd, onTap, onCancel})
  // sets touch-action (axis 'x' → pan-y: vertical page scroll still works until the claim),
  // claims at the threshold (onStart may return false: "not my gesture"), onTap if never claimed
ui.gesture.addEventListener('claim' | 'release', …)   ui.gesture.active
```

| Consumer | threshold / axis | Claimed means |
|---|---|---|
| Nook handle | 16 px, both | Strip or menu decided by angle (35°); nothing underneath sees the rest |
| Sheet drag-to-dismiss (DS `x3ui-popover` grip) | 8 px, y | Page doesn't scroll behind the sheet |
| `x3ui-media-scrubber` | 4 px, x | Preview while dragging, **one** commit on release (one Undo). A tap jumps (like native) |
| `x3ui-audiobook` cover swipe (if any) | 12 px, x | — |

### 10.3 Verified (tomo-mobile.html, CDP touch at 390×844)

- A nook swipe that sweeps across the seek bar and the list leaves the seek position, row clicks and `scrollY` unchanged (test-tomo).
- A drag that **starts outside** the bar and crosses it doesn't move it, and nor does mouse hover across it (10–11).
- A drag that **starts on** the bar scrubs, commits exactly once and offers Undo (12–13).
- A *vertical* drag starting on the bar scrolls the page and never seeks: the claim is horizontal only (14–15).
- The second-finger and mouse-release variants also pass (21–22).

### 10.4 What the underlay buys: measured, and less than expected

I ran **controls with the underlay and click suppression disabled** (`control-underlay.mjs`, `control-mouse.mjs`, `control-hover.mjs`, `control-wheel.mjs`, `control-lost.mjs`). In Chromium **and** Firefox, **pointer capture plus Rule A alone already stopped every leak I could provoke**: second-finger taps, a mouse release over a row, hover and boundary events, wheel during a held drag, even the capture owner being *removed* mid-gesture. So tomo checks 21–22 pass with or without the underlay: **they are not evidence for it.** I say so here rather than let them read as such.

**Recommendation:** keep `claim()` as the single seam (Rule A, capture, threshold semantics and click suppression are the parts that matter, and the scrubber and nook demos depend on them). Keep the underlay **on** for gestures whose owner re-parents or hides mid-gesture (nook strip, sheets), as the maintainer specified. It is cheap, and **WebKit/iOS is unverified**: iOS has the most historical capture quirks. **Change it to opt-in** if a WebKit device run of the same controls shows no difference. A cost found: surfaces opened *during* a claim must re-enter the top layer above the underlay (`below:`), an ordering hazard each consumer must remember.

### 10.5 Slide-up-to-scrub on the strip (maintainer leaning: keep, option a)

Prototyped as the default (`expand: 'slide-up'`), with **all rev-2 safeguards kept**: ⊥-lift measured against the swipe's own line, 150 ms dwell on the slot before lift counts, a range commits only after ≥ 8 px of sideways scrub, and an Undo toast. Ownership fixes *cross-component* leakage. It does **not** fix nook misreading its own thumb arc, and those safeguards are what do. Verified: dwell + lift expands, sideways scrub commits with Undo, the list sees nothing, and a 15–25° rising arc without dwell never scrubs (test-tomo). Option b (`expand: 'tap'`: release on a choice/range slot opens tappable options or a slider) is the same command contract and the same pref, so either decision is a one-line default change.

---

## 11. Composition examples

**Palette only** (a docs site, a console):
```html
<x3ui-command id="theme.toggle" kind="toggle" label="Dark theme" icon="dark" keys="Mod+Shift+L"></x3ui-command>
<x3ui-command-palette keys="Mod+Shift+P, Mod+K"></x3ui-command-palette>
<script type="module">import {install} from '@3sln/ui'; import '@3sln/ui/palette'; install(document, {app: 'docs'});</script>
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
<script type="module">import {install} from '@3sln/ui'; import '@3sln/ui/nook'; install(document, {app: 'studio'}); /* palette/search/keymap load lazily */</script>
```

---

## 12. Per-app integration sketches

### 12.1 Storia (SSR, light DOM, publisher themes; one origin for player, console and discover)
```js
// player page (SSR'd <x3ui-audiobook src=…> + <x3ui-command> definitions for static verbs)
const ui = install(document, {app: 'storia'});
const book = document.querySelector('x3ui-audiobook');
mediaCommands(ui, book.transport, {quick: {toggle: 99, back: 95, forward: 90, seek: 85, rate: 80}});
ui.search.provide({id: 'chapters', label: 'Chapters', icon: 'chapters', minQuery: 0, documents: () => book.cues.map(c => ({id: c.id, title: c.title})), open: (d) => book.play(d.id)});
// reader modal opts into nook controls (rule §3.7)
reader.addEventListener('open', () => { const off = ui.commands.scope('reader', READER_CMDS, {priority: 5, layer: reader}); reader.addEventListener('close', off, {once: true}); });
// console: wizard steps as go commands; publications as a retrieving source. Discover: inline <x3ui-search>.
```
Nook default: **on** for the player (a single canvas where the corner replaces the `np-nav` bottom bar), **off** for the console (forms-heavy; palette via `Mod+K` only). SSR: `<x3ui-command>` elements render inertly (hidden) and register on upgrade, so the no-JS page loses nothing.

### 12.2 Tomo (prototyped in `tomo-mobile.html`)
```js
const ui = install(document, {app: 'tomo'});
mediaCommands(ui, audiobookEl.transport, {quick: {toggle: 99, seek: 85, rate: 80}});
ROUTES.forEach(([id, label, icon, key, prio]) => ui.commands.register({name: `go.${id}`, kind: 'go', label, icon, group: 'Go to', priority: prio, quick: prio >= 90 ? prio : false, keys: [`G ${key}`], current: c => c.route === id, run: () => navigate(id)}));
for (const b of document.querySelectorAll('[data-command]')) ui.commands.bind(b, b.dataset.command);   // mini-player
ui.search.provide({id: 'books', label: 'Books', documents: () => library.books()}); ui.search.provide({id: 'people', label: 'Authors & narrators', search: …});
// Settings: <button class="switch" data-command="nook.enabled">
```
```css
x3ui-nook-frame:state(floating) .app-nav { @media (width < 64rem) { display: none } }
```

### 12.3 Donki (shadow DOM everywhere, dodo 0.0.10)
- Commands are registered from JS per view (`ui.commands.scope('study', …, {priority: 3})`), and in-shadow buttons use `ui.commands.bind()`. Editability uses `composedPath()[0]` (DS §7.8), so typing in shadow fields never fires single keys (test-palette is the light-DOM analogue; nook rev 2 covered shadow fields).
- Study grades `1–4` take over the strip at priority ≥ 100 while studying. The mobile strip *is* the grade bar, dimmed until reveal.
- Search: `decks` (lexical document source) + `cards` with **hybrid** search, where the app embeds card text with its on-device stack in a Worker (`createSemanticEngine({embed})`). "food words" finds 食べる cards. CJK lexical works as-is (test-search).
- Nook default **off** on desktop (a single-column app with little chrome to reduce) and **on** on phones.

### 12.4 Plume Studio (prototyped in spirit by `nook-frame.html`)
- Nook default **on**. Auto docks into the status bar (`<x3ui-nook-dock>`; the fallback is a "Commands" button that opens search with `>`).
- The 45-button Produce/Story toolbars (`UI-DESIGN.md` audit) become invokers, with `.extra` hidden under `:state(on)`. Nook off restores them with no remount.
- The recording scope takes over (stop, mark, retake) only while recording (test-nook-frame).
- Search: `scenes` + `lore` with hybrid search over plume's on-device models. A query like "who is the keeper's sister?" is where semantic earns its place.
- Alt-drag on the timeline is safe by §7.3. Timeline scrubbing uses `ui.gesture.drag(axis:'x')`.
- Migration deletes `.st-nook-band`, `--st-nook-strip`, `nookBlocked()`, the hand-written shortcut modal (→ `?` editor) and `nook-search.js` (→ a source).

---

## 13. What moves out of the nook rev-2 concept

| Rev 2 had | Now |
|---|---|
| `installNook(ui)` with `nook.register/registerAll/replaceGroup/scope/context/search.provide/ask/adopt` | `ui.commands.register/scope/context`, `ui.search.provide`, `ui.pick` asks. `nook.adopt` → native invokers + `bind` |
| `@3sln/nook` package, `<nook-root>` / `x3ui-nook` | `@3sln/ui/nook`, `<x3ui-nook-frame>` + `<x3ui-nook-dock>` |
| `dock: '.selector'` option | `<x3ui-nook-dock>` element with fallback children |
| Tap-Alt sticky strip + `Alt+digit` | **Hold** Alt (passive overlay) + `Alt+digit` (§7). Tap does nothing |
| Find = nook-only | `<x3ui-search>` (nook includes it); the nook menu's field is an inline Find |
| `@3sln/nook/presets/player` | `mediaCommands()` in `@3sln/ui/media` |
| Nook writes Undo toasts at a fixed place | `ui.toast({undo})` through anchors `status` |
| Sequence overlay inside nook | `<x3ui-key-hints>` (keymap); nook only *anchors* it |
| Keymap editor inside nook | `<x3ui-keymap-editor>`; nook shows it for `?` |
| Storage `nook:v1:*` | `x3ui:v1:shared:nook`, `x3ui:v1:app:<app>:*` |
| "Nook is always there" | Opt-in per user, per-app default (C10) |
| **Kept unchanged:** kinds, stable slots + placeholders + takeover, mobile gesture geometry (48 px edge clearance, 35°, above-the-finger strip), 2-option flip / 3+ show options, the modal-suspend rule, the single-key switch, the IME rules, group semantics, `aria-keyshortcuts` | |

---

## 14. Prior art, where it changed a decision

| Prior art | Took | Didn't take |
|---|---|---|
| VS Code: command registry, keybindings with `when`, menus contributions, QuickPick | Command/keys/surface separation (C2); one shell for palette and pickers (C5); `>` prefix | `when` *strings*: our `when(ctx)` is a function (no expression language to learn) |
| Raycast / Linear / Superhuman Cmd+K | One field; sections never re-rank across each other | Raycast's extension-store model |
| cmdk / kbar | Pluggable filter (cmdk), nested actions as `ask` (kbar) | React-only APIs |
| Algolia Autocomplete / DocSearch | Sources → sections, recents on empty, streaming | A blended score across sources |
| Obsidian commands | `checkCallback` ≈ `when`; hotkeys user-editable per command | — |
| iPadOS hold-⌘ HUD; PowerToys Shortcut Guide (hold ⊞ ~1 s); macOS Option revealing alternate menu items | Hold-to-reveal for modifiers, with delays (C9) | Full-screen overlays: ours is a small card by the nook |
| Office KeyTips (tap Alt) | Badges on quick items | Tap-to-latch (it fights the browser's Alt) |
| Emacs which-key, Vimium hints | Delayed candidates after a prefix; no timeout once shown | — |
| Android MediaSession / iOS MPRemoteCommandCenter / Web Media Session | The lock screen is one more surface → commands; keep storia's "skip, don't change chapter" policy (Android 13 System UI only shows 4 actions) | — |
| Native Invoker Commands (`command`/`commandfor`) | The zero-JS trigger for `<x3ui-command>` (C4) | — |
| AssistiveTouch | Idle fade of the floating handle (C12) | — |

---

## 15. Asks of the design system (owner: the DS designer)

1. **`ui.commands`, `ui.anchors`, `ui.gesture` in core** (C3), with `install(document, {app})` as the persistence namespace.
2. `ui.keys.candidates({mods | prefix})` and `ui.keys.cancel()`. The proto computes candidates from `list()` and cancels with a synthetic Esc.
3. `sequenceTimeout: Infinity` accepted. **Bug found:** in the DS proto `setTimeout(fn, Infinity)` fires immediately, so the proto uses `2147483647`.
4. `ui.keys.list()` exposing eligibility (`when`), so hints never list dead chords for non-command bindings.
5. A layer flag `surface: true` (palette, search, nook menu), so the layer rule exempts them (§3.1). The proto keeps a WeakSet.
6. `ui.toast` takes its placement from anchors (`status`); add `{undo}` sugar.
7. `x3ui-popover`'s sheet grip on `ui.gesture.drag(axis:'y')`.
8. Still open from nook rev 2: `--x3-overlay-inset-inline` (mini-player beside a floating handle; tomo demo hard-codes 84 px of padding).

---

## 16. Open questions (recommendations marked ★)

| # | Question | Options | Recommendation |
|---|---|---|---|
| Q1 | Slide-up-to-scrub on strip sliders (**maintainer's call**) | a) keep with safeguards; b) release-then-tap | ★ a, as the maintainer leans: the safeguards stay. Drop to b if a 10-person walking test shows > 2% accidental expands. Both are prototyped behind one pref |
| Q2 | Underlay default | on (spec) / opt-in | ★ on for nook and sheets until a WebKit run of `control-*.mjs` shows no difference, then opt-in (§10.4) |
| Q3 | Hold delays | Alt 450 / Mod 900 | ★ As is; tune with telemetry of cancels-after-show |
| Q4 | Per-app nook default | tomo off, donki off (desktop) / on (phone), storia player on, studio on | ★ As listed; the user pref always wins |
| Q5 | Commands in core vs `@3sln/ui/commands` | core / lazy subpath | ★ core (C3); revisit if core > 40 KB min |
| Q6 | `x3ui-search` blended mode | sections only / opt-in RRF across sections | ★ sections only for v1 |
| Q7 | Element name `x3ui-audiobook` vs keeping `storia-player` | — | ★ `x3ui-audiobook`; publish a final `@3sln/storia-player` that re-exports with a deprecation (re-baseline, no shims) |
| Q8 | Should `<x3ui-command>` support `scope` + `layer` declaratively (`layer="#reader"`)? | — | ★ yes (IDREF), small; not prototyped |
| Q9 | Tap-Alt as an a11y opt-in ("Alt tap shows quick items") | — | ★ not until someone asks; Sticky Keys and `Alt+M` cover it |

---

## 17. Falsifiable claims (attack these)

1. **One registry, no drift:** a command's state, availability and shortcut are identical on every surface at every moment (test-palette, test-nook-frame).
2. **No remount:** switching nook on/off/docked/floating never re-creates app DOM (test-nook-frame; test-tomo).
3. **Hold-Alt never fires by accident and never changes state:** none of the §7.3 cases shows a hint, and a shown hint never takes focus (test-keymap, Mac and PC emulation).
4. **A tap of Alt keeps the browser's behaviour** (keyup not prevented) (test-keymap). Needs a real Windows Firefox/Chrome check.
5. **Rows never move after interaction or 250 ms** (test-search), and **Enter runs what is highlighted, or the first row to arrive** (test-search).
6. **The app picks the engine** without UI changes (test-search).
7. **Gesture ownership:** nothing under a nook swipe sees it; a control never reacts to a gesture that started elsewhere (test-tomo).
8. **The underlay is not needed in Chromium/Firefox** for the cases tested (`control-*.mjs`). This claim is *against* my own spec, so attack it.
9. **Anchors fall back correctly:** off → viewport, hidden → virtual corner, modal → skipped (test-nook-frame; test-keymap).
10. **Each part works with no nook on the page** (palette, search and keymap demos load no nook).

---

## 18. Verification and known gaps

Run `sh .claude/coord/scratch/arch/run-all.sh` (Playwright from `../nook/node_modules`): **palette 19/19, search 16/16, keymap 47/47 (Mac + PC), nook-frame 25/25, tomo 23/23**, in headless Chromium, with zero page errors. Screenshots are in `.claude/coord/scratch/arch/shots/`. The suite was re-run after the DS classes revision landed (16:21): `data-variant` → `.x3-*` classes are applied in these files.

**Known gaps (so critics don't have to find them):**
- **WebKit untested** (iOS gestures, the invoker polyfill path, `:state()` on Safari 17.4+). Firefox was run only for the underlay controls.
- Real hardware: Windows menu-bar Alt behaviour, VoiceOver/NVDA, Linux `Alt+digit` tab switching, the AltGr emulation (synthetic `modifierAltGraph`).
- The nook layer-scope mount (Storia reader) and the nook guide aren't re-prototyped here; nook rev 2 `mobile.html` has them.
- `<x3ui-audiobook>`, `x3ui-media-rate/time/transport` and `fromMediaElement` aren't prototyped; the transport is fake (`fakeTransport`).
- The proto's `ui.keys` labels for dynamic commands are captured at bind time (fine for hints, stale in `ui.keys.list()`); see ask 4.
- Toolbar `.extra` hiding is per-button app CSS; `x3ui-toolbar` priorities could fold instead (a follow-up: nook on ⇒ the toolbar's budget shrinks).
- Recents rehydration (`resolve(id)`), source error UI, and RTL are not prototyped.

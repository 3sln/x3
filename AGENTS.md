# Working in @3sln/ui

@3sln/ui is the shared design system, styling runtime and custom elements for
3sln apps. Read `DEVLOG.md` (what is being built, in what order, and the
decisions) and the deck cards in `deck/` (what the system is) before changing
anything.

Rules for every contributor, human or agent:

* **Don't block on the maintainer.** Decide, record the decision as the next
  `D###` in DEVLOG, and continue. Big decisions get a sign-off box
  (`- [ ] **Signed off** (@raystubbs)`), never pre-ticked. Only pivotal
  decisions block: mark the item `[!]` with "needs maintainer". Pivotal means:
  making the repo public or publishing to npm (the repo stays **private**
  until the maintainer has seen the deck demo), any change to another repo
  (moving the storia player source out of storia, deprecating the standalone
  nook repo, migrating an app), and licence changes.
* **The deck is the documentation.** Cards in `deck/` are canonical and must
  read as plain Markdown on GitHub as well as in the deck server. `README.md`
  is a short pointer: no D-numbers, phase IDs or process. Never duplicate a
  card's content elsewhere. Every component ships with a card and a live
  demo (`deck/contributing.md`). The concept phase is retired: its
  prototypes live only in version control; the cards hold every rule.
  Cards just document the thing: what it is, how to use it, what users see.
  No history, decisions, rationale essays, status or budgets (those go in
  DEVLOG.md). See "Writing cards" in `deck/contributing.md`.
* **State is cells.** Command state, UI flags and `when` clauses are Cells
  (`{onDirty, getValue, hasValue?}`, the dodo/ngin protocol); never add a
  function-valued state field or a manual "changed" nudge. Drivers depend on
  the protocol only, never on a cell library: apps, demos and cards make cells
  with dodo's `cell`/`derive`/`constant` (`@3sln/dodo/reactive`); the drivers'
  own cells come from `src/internal/cells.js` (not public).
* **dodo only where it earns it.** Core, the spine and leaf controls never
  import dodo. A composition that renders data-driven lists (the settings
  screen, the keymap editor) renders with dodo through `src/internal/dodo.js` (`dodoFor(options.dodo)`:
  the app's instance, else one shared instance imported lazily on first
  render), and takes `dodo` as an install option. Never import `@3sln/dodo`
  anywhere else (the import lint enforces it).
* **Keep core light.** Core (`@3sln/ui`) never imports a composition
  (`@3sln/ui/<name>`) or the spine (`@3sln/ui/ui-flags`, `/keys`, `/commands`),
  and nothing is mounted on `ui` beyond core: UI flags, keys, commands and every
  composition are opt-in drivers (`install(ui, options)`) that take the drivers
  they depend on as options. Every entry has a size budget; a change that
  breaks one is not done.
* **Worktrees for parallel work.** Each agent building an item works in its
  own git worktree on its own branch. Never kill processes you did not start.
* **Scratch** goes in the session scratchpad you were given or in a
  gitignored `.scratch/` at the repo root, never `/tmp`.
* **Git.** Never push, fetch-reset or change remotes: the coordinator pushes.
  Commit only when your task says so, by explicit path (no `git add -A`/`.`).
* **Sibling repos are read-only**: `../deck`, `../dodo`, `../nook`,
  `../storia`, `../tomo`, `../donki`, `../plume`, bab. If one needs a change,
  write it under DEVLOG "Found upstream" (deck issues #7 and #8 are already
  filed at 3sln/deck).
* **Never claim a check passed that you did not run.** Say which engines ran
  (Chromium, Firefox; WebKit is unavailable locally).
* Refactoring UI and other references are distilled in our own words only; no
  copied text.
* Record what was learnt, with the commit, in the DEVLOG item you finished.

## Layout

```
packages/ui/src/core/**             → "@3sln/ui"
packages/ui/src/spine/<x>.js        → "@3sln/ui/ui-flags" | "/keys" | "/commands" (opt-in drivers)
packages/ui/src/compositions/<x>/** → "@3sln/ui/<x>"
packages/ui/src/theme/**            → "@3sln/ui/theme" (DOM-free)
packages/ui/src/icons/**            → generated icon sets (lucide: lazy shards; "@3sln/ui/icons/material")
packages/ui/src/internal/**         → not public (cells.js: the drivers' cells; dodo.js: the dodo seam)
packages/audiobook/**               → "@3sln/audiobook" (DOM-free)
deck/                               → cards (*.md) and demos (deck/demos/)
```

`.claude/coord/` (requirements, research, reviews, prototype scratch) is
local and gitignored.

## Tests

DOM modules: web-test-runner with the Playwright launcher, Chromium and
Firefox (dodo's convention). DOM-free modules (`theme`, `audiobook`, key
identity, i18n chain): `node:test`, run under both Node and Bun (nook's
convention). Size: `size-limit` per entry. See DEVLOG D043-D044.

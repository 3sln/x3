# Working in x3

x3 is the shared design system, styling runtime and custom elements for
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
  demo (`CONTRIBUTING.md`). The concept phase is retired: its
  prototypes live only in version control; the cards hold every rule.
  Cards just document the thing: what it is, how to use it, what users see.
  No history, decisions, rationale essays, status or budgets (those go in
  DEVLOG.md). See "Writing cards" in `CONTRIBUTING.md`.
* **State is cells.** Command state, app context flags and `when` clauses are Cells
  (`{onDirty, getValue, hasValue?}`, the dodo/ngin protocol); never add a
  function-valued state field or a manual "changed" nudge. Drivers depend on
  the protocol only, never on a cell library: apps, demos and cards make cells
  with dodo's `cell`/`derive`/`constant` (`@3sln/dodo/reactive`); the drivers'
  own cells come from `src/internal/cells.js` (not public).
* **dodo only where it earns it.** Core and leaf controls never import dodo. A
  data-driven screen (the preferences screen, the keymap editor) renders with
  dodo through `src/internal/dodo.js` (`dodoFor(option)`: the app's instance,
  `install(document, {dodo})` or the composition's `dodo` option, else one shared
  instance imported lazily on first render). Never import `@3sln/dodo` anywhere
  else (the import lint enforces it).
* **The registries are core; compositions are opt-in.** `install(document)`
  mounts the four registries every app has: `ui.flags` (app context flags),
  `ui.bindings` (key bindings), `ui.commands` and `ui.prefs` (preferences over
  stores). Compositions (`@3sln/x3/<name>`) are opt-in drivers
  (`install(ui, options)`) that read those registries from `ui`; no composition
  takes a registry as an option, and nothing else is mounted on `ui`. Core
  never imports a composition, except that its lazy preferences screen
  (`core/preferences-view.js`, loaded when the first `<x3-preferences>`
  connects) renders with the adaptive fields. A heavy, rarely used part of core
  loads lazily (the preferences screen, the reserved-chord tables, touch mode,
  light dismiss's pointer half). Every entry has a size budget; a change that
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
packages/x3/src/core/**             → "@3sln/x3" (with the registries: flags.js, bindings.js, commands.js, prefs.js, stores.js, fields.js)
packages/x3/src/compositions/<x>/** → "@3sln/x3/<x>"
packages/x3/src/theme/**            → "@3sln/x3/theme" (DOM-free)
packages/x3/src/icons/**            → generated icon sets (lucide: lazy shards; "@3sln/x3/icons/material")
packages/x3/src/internal/**         → not public (cells.js: the drivers' cells; dodo.js: the dodo seam)
packages/audiobook/src/**           → "@3sln/audiobook" (DOM-free audiobook engine; "./sw" for service workers)
deck/                               → cards (*.md) and demos (deck/demos/)
```

`.claude/coord/` (requirements, research, reviews, prototype scratch) is
local and gitignored.

## Tests

DOM modules: web-test-runner with the Playwright launcher, Chromium and
Firefox (dodo's convention). DOM-free modules (`theme`, key
identity, i18n chain): `node:test`, run under both Node and Bun (nook's
convention). Size: `size-limit` per entry. See DEVLOG D043-D044.

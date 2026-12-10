# x3

The UI framework for 3sln apps: a design system, a styling runtime, custom elements and opt-in components. The package is `@3sln/x3`.

The documentation lives in the deck cards under [`deck/`](deck/). Read them as Markdown on GitHub (start with [`deck/overview.md`](deck/overview.md)), or run the deck site with search and demos (below).

Status: core (with the commands, key bindings, app context flags and preferences registries), the theme generator and the compositions (quick pick, command palette, app search, keymap, toolbar, toasts, select, player controls, audiobook, nook, tours, feedback) are built, with the DOM-free audiobook engine `@3sln/audiobook` beside the package. The package is private and unpublished.

## Run the docs

```sh
bun install
bun run dev      # the deck with live demos (vite prints the URL, usually http://localhost:5173)
bun run build    # the static site, in deck/out
```

The demos need the deck. Each demo has a **Source** tab, and many have **Properties** (knobs such as placement, density or seeds). Try demos at desktop and phone width (the browser's device toolbar with touch), in light and dark. To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md).

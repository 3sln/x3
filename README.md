# x3

The UI framework for 3sln apps: a design system, a styling runtime, custom elements and opt-in components. The package is `@3sln/x3`.

> [!WARNING]
> x3 is made for 3sln projects. It is open source ([MIT](LICENSE)) and you are free to read, use, fork or borrow from it, but it is not meant for others to depend on: the API is not stable and can change in any commit, without deprecations or a migration path.

The documentation lives in the deck cards under [`deck/`](deck/). Read them as Markdown on GitHub (start with [`deck/overview.md`](deck/overview.md)), or run the deck site with search and demos (below).

Status: core (with the commands, key bindings, app context flags and preferences registries), the theme generator and the compositions (quick pick, command palette, app search, keymap, toolbar, toasts, select, nook, tours, feedback) are built. The package is private and unpublished.

## Run the docs

```sh
bun install
bun run dev      # the deck with live demos (vite prints the URL, usually http://localhost:5173)
bun run build    # the static site, in deck/out
```

The demos need the deck. Each demo has a **Source** tab, and many have **Properties** (knobs such as placement, density or seeds). Try demos at desktop and phone width (the browser's device toolbar with touch), in light and dark. To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md).

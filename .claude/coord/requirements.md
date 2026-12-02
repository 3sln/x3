# @3sln/ui — maintainer requirements (2026-12-01)

Repo: github.com/3sln/ui (public, MIT) — local at /Users/raystubbs/Projects/@3sln/ui. Package @3sln/ui.

## What the repo is
1. Documents a unified design system for 3sln apps: patterns, preferences, style, semantic design tokens.
2. Provides the wiring + base CSS for plugging into the semantic design system.
3. Provides shared utilities added as needed: animations, tooltips that stay in the viewport, popups/dialogs, conveniences missing from core HTML.

## Hard constraints
- Docs live as deck cards (../deck conventions). Deck includes a demo for every component.
- Every component shipped is a custom element. Build on ../dodo where it fits; don't force it.
- No CSS files shipped. Ship a factory: `document -> { ...styling package }`. Installing it registers top-level things through JS (CSS.registerProperty / @property, @keyframes, font imports, custom element definitions, sprite map) and yields a package (constructed CSSStyleSheets, anything else needed to plug into the system, e.g. for adoption into shadow roots).
- Install also adopts a shared normalization/preflight sheet into the document (Tailwind-preflight-like). Borrow Tailwind's default font fallback stacks.
- Icon sprite map installed for common semantic icons, used as `<x3ui-icon key="name">` (inline-box styling). Icons styled via CSS custom properties so multi-colour icons are easy.

## Style
- Minimal and functional. Uncluttered: only the most prominent/necessary UI at the top level of a canvas; the rest behind context menus, overflow menus, detail zooms.
- Specialised mobile vs desktop guidance wherever decisions differ. Minimalism matters most on mobile.

## Process
- Concepts/prototypes with examples first, for maintainer review (good/bad/adjust).
- Wargame against common design scenarios, other UI frameworks (Tailwind, Radix, shadcn, Material, Apple HIG, Open Props, Shoelace/Web Awesome, etc.), usability, convenience, taste.

## Nook redesign (../nook; becomes a dependent of @3sln/ui via local dep)
- Drop the settings concept → general navigation + operations UI, consistent across apps so users learn it once.
- Opinionated but each surface optional: command palette, quick settings/quick items, NEW omni Search with easy app hooks (appears only if used).
- User customisation stored in localStorage, independent of the app.
- Nook's own context menu holds: tutorial/guide (mobile- or desktop-specific), keymap setup, etc. — never intruding on the app.
- Mobile: gesture oriented. Drop the vertical-swipe-for-settings. Try: vertical/diagonal swipe → full annotated grouped menu of all nook items. Horizontal swipe → quick strip of N highest-priority items, icon only, current one highlighted as finger moves; icons render ABOVE the finger, never under it.
- Desktop: keyboard-first. Central registry for all app shortcuts; user-remappable; while typing a sequence, likely candidates surface in a small overlay near the nook. Quick items via e.g. Alt/Opt or Ctrl/Cmd+Q with numeric badges, digit selects. Everything has a default shortcut; all nook UIs trivially keyboard-navigable.
- Designer should think outside the box about plugging nook into storia, tomo, donki, plume/studio.

## Maintainer decisions, components round (2026-12-01) — pending fold-in to components rev 2
- Drop native `<button commandfor command="--invoke">` support: no global MutationObserver. Commands register via <x3ui-command> or JS only.
- Contexts / when-clauses: commands and key bindings enable conditionally on UI context. Proposed (coordinator, maintainer to confirm): named flags with labels (`ui.context.define(id,{label})`); sources: focus-derived via focusin/composedPath (`ui.context.track(el,'table',{focus:true})` → table.focused), visibility via per-element IntersectionObserver (→ player.visible), manual `ui.context.set`. `when: ['table.focused','!table.editing']` (all-of tags, ! negation, function escape hatch). Most-specific matching binding wins (replaces scope ranking). Chips with labels in keymap editor, palette (unavailable hidden by default), hold-modifier overlay shows only live chords.
- Rest of components architecture: approved in principle.

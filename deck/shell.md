---
title: App shell
summary: "The app shell to start with: a bottom bar, rail or sidebar of the app's destinations, a page header with Back and ⋯, and page actions that move into the nook when it is on."
tags: [composition]
slug: shell
---

# App shell

`<x3-shell>` from `@3sln/x3/shell` is the frame most apps start with: the app's destinations as a bottom bar on a narrow screen, a rail or a sidebar on a wider one, and a page header with Back, the page title and "⋯" for the page's actions. Everything the app can do is visible or one step away. An app can later offer the [nook](./?c=%2Fnook.md) as a minimal alternative, with no change to its pages.

<deck-demo id="x3-shell" src="/demos/shell.js" style="height: min(62rem, 94dvh); max-height: none"></deck-demo>

```js
import {install} from '@3sln/x3';
import * as shell from '@3sln/x3/shell';

const ui = install(document, {app: 'work'});
const sh = shell.install(ui);

ui.commands.register([
  {name: 'go.inbox', label: 'Inbox', icon: 'home', group: 'Go to', href: '/inbox', current: atInbox, run: () => router.go('/inbox')},
  {name: 'go.today', label: 'Today', icon: 'calendar', group: 'Go to', href: '/today', current: atToday, run: () => router.go('/today')},
]);

// when the inbox page shows
const page = sh.page({title: 'Inbox', actions: [
  {label: 'Mark all read', icon: 'check', run: markAllRead},
  '-',
  {label: 'Empty folder', description: 'Its mail goes to Trash', danger: true, run: emptyFolder},
]});
// when it goes
page.dispose();
```

```html
<x3-shell label="Sections">
  <main>…the page…</main>
</x3-shell>
```

The shell draws the page header itself, just before `main`, so `main` holds only your page: render into it or replace its content freely.

## Destinations

The destinations are the commands with an `href`. Each is a link: `current` (a cell) marks the page you are on with `aria-current="page"`, and a click runs the command's `run` (your router), or follows the `href` when it has none. That includes a press on the page you are on: go back to the top of that destination then. A click with a modifier key, or a middle click, is the browser's (a new tab). Pass `nav` to choose other commands: `shell.install(ui, {nav: s => s.group === 'Go to'})`.

A destination can show a count: give the command a `badge`, a number or `{count, label}`, constant or a cell. `label` says what is counted for people who can't see the badge. Zero shows nothing, and above 99 it is "99+".

```js
{name: 'go.review', label: 'Review', icon: 'check', href: '/review', badge: derive(pending, n => ({count: n, label: `${n} to review`}))}
```

## Layout

The shell lays itself out by its own width (a container query), never by the device:

| Shell width | Navigation |
|---|---|
| Below 40rem | A bottom bar: up to five destinations, icon over label. With more, four and a "More" that lists the rest |
| 40rem to 64rem | A rail at the start edge, icon over label |
| 64rem and wider | A sidebar at the start edge, label beside icon |

Inside a nook frame, the last item is "More", which opens the nook's menu (everything the app can do) also while the nook is off, without the quick items then. The shell fills the window's height by default (`min-block-size: 100dvh`); give it another size in your CSS to put it in a panel.

### The app's name

Put a `.x3-shell-brand` in the shell to show which app this is: the rail shows its icon or image, the sidebar the words in its `<span>` too. The bottom bar has no room for it.

```html
<x3-shell label="Sections">
  <a class="x3-shell-brand" href="/"><img src="/mark.svg" alt="" width="28" height="28"><span>Acme</span></a>
  <main>…the page…</main>
</x3-shell>
```

### Your own controls in the header

The `header` option draws something of the app's own beside "⋯", such as a sign that devices are syncing. It is called for each shell and may return a function that cleans up:

```js
shell.install(ui, {header: el => {
  const b = Object.assign(document.createElement('button'), {className: 'x3-quiet', ariaLabel: 'Syncing with 2 devices', onclick: showDevices});
  b.innerHTML = '<x3-icon key="refresh"></x3-icon>';
  el.append(b);
  return () => b.remove();
}});
```

Keep it to one or two icon buttons. What belongs to a page goes in its `actions`.

### Page width

The header and `main` share one page column. To cap it, set `--x3-shell-page-max-inline-size` to a length on the shell or any element above it: the column is at most that wide and centred in the space beside the navigation, and the header's Back, title and "⋯" line up with the page under them. The navigation stays at the window's edge. Unset, the column fills that space less the shell's padding. Each side always keeps at least the shell's padding and the safe-area inset.

```css
x3-shell { --x3-shell-page-max-inline-size: 48rem; }
```

### Safe area

Everything sits inside the safe area: the bar pads with `--x3-inset-bottom` and the side insets, the rail with the start side's, the header with `--x3-inset-top`. While the bottom bar is at the window's bottom it sets `--x3-app-inset-bottom` to its height, so [toasts](./?c=%2Ftoast.md) sit above it.

## With the nook

To offer the nook, install it, pass it to the shell and wrap the shell in its frame. It starts off, and people turn it on in the app's preferences:

```js
const n = nook.install(ui);
const sh = shell.install(ui, {nook: n});
```

```html
<x3-nook-frame>
  <x3-shell label="Sections"><main>…the page…</main></x3-shell>
</x3-nook-frame>
```

The nook lists the same destinations and page actions, and the shell follows the frame's `mode`:

- **Nook off**: the navigation shows, and the page's actions are the header's "⋯".
- **Nook on**: the navigation hides (the nook holds it) and the page's actions become the nook's first group, named after the page. "⋯" hides.

The page's markup does not change between the two; switching moves the actions at once. If focus was on something that hides, it moves to the page's heading.

## Page actions

`sh.page({title, back, actions, nav})` declares the page now shown and returns `{update(patch), dispose()}`. The newest page is the current one; disposing it brings back the one before.

| Option | |
|---|---|
| `title` | The page's `h1`, a string or a cell. It also names the actions' group in the nook. |
| `back` | An href, or a function, for the header's Back. Without it there is no Back. |
| `actions` | [`fillMenu`](./?c=%2Fmenu.md) items (`label`, `icon`, `description`, `danger`, `disabled`, `items` for a submenu, `run`), `'-'`, and command names. A command with `params` is asked for them. |
| `nav` | `false` sets the navigation aside while the page shows, for a task that wants the whole screen, such as a study session. Give such a page a `back`. To do it on phones only, pass `false` there and `page.update({nav})` when the width changes. |

A command you name keeps its own group and `when` in the nook; in "⋯" it shows with its label, icon and shortcut, and only while its `when` holds. "⋯" hides when there is nothing to list.

With no shell (an app that draws its own header), read the same driver: `sh.current` is a cell of the current page, `sh.inNook` a cell that holds while the actions are the nook's, `sh.items()` the actions as menu items, and `sh.open(anchor)` opens them as a menu.

## Moving between pages

Put the pages in [`<x3-views>`](./?c=%2Fviews.md) inside `main` to animate the change. Use `motion="fade"` between destinations, and the default slide where one page leads deeper:

```html
<x3-shell label="Sections"><main>
  <x3-views selected="inbox" motion="fade">
    <section slot="inbox">…</section>
    <section slot="today">…</section>
  </x3-views>
</main></x3-shell>
```

Each page keeps its scroll position. Two pages are laid out while the change runs, so leave it out where pages are very long.

## Tabs inside a page

The bar and the rail are navigation (links), not ARIA tabs. For tabs within a page, write `role="tablist"` markup and call `tabs(list)`:

```html
<div role="tablist" class="x3-tabs" aria-label="Project">
  <button role="tab" id="t-files" aria-controls="files" aria-selected="true">Files</button>
  <button role="tab" id="t-activity" aria-controls="activity">Activity</button>
</div>
<div role="tabpanel" id="files" aria-labelledby="t-files">…</div>
<div role="tabpanel" id="activity" aria-labelledby="t-activity" hidden>…</div>
```

```js
import {tabs} from '@3sln/x3/shell';
const t = tabs(document.querySelector('[role=tablist]'));   // {select(tab), dispose()}
```

The selected tab is the list's one Tab stop. The arrow keys follow the reading direction (Up and Down with `aria-orientation="vertical"`), Home and End jump, and a tab is selected as it is reached; pass `{manual: true}` to select with Enter or Space instead. A change fires `x3-tab` (`detail: {tab, panel}`). A tab may be a link (`<a role="tab" href="?tab=activity">`): with its panel in the page it switches in place, and otherwise it stays a link, so a server can render each tab as its own page.

## From the server

`ssr.shell()` from `@3sln/x3/ssr` writes the same markup, and `ssr.head({shell: true})` adds its styles. With no script the links navigate, the bottom bar's "More" is a disclosure, and "⋯" is a native popover menu whose items are links or buttons that submit a form of the page:

```js
ssr.head({shell: true}) + ssr.shell({
  title: 'Inbox', label: 'Sections', content: '<p>…</p>',
  destinations: [{href: '/inbox', label: 'Inbox', icon: 'home', current: true}, {href: '/today', label: 'Today', icon: 'calendar'}],
  actions: [{label: 'Mark all read', form: 'read'}, '-', {label: 'Empty folder', danger: true, form: 'empty'}],
});
```

`brand` takes the brand element as HTML.

The words (`skip`, `backLabel`, `more`, `moreActions`) default to English; pass the page's own. When the page later calls `install()` and the shell's install, `<x3-shell>` takes the links over as soon as destinations are registered, and the page's actions once a page is declared.

## Keyboard and accessibility

- A "Skip to content" link comes first and moves focus to `main`. The navigation is a `<nav>` (named by `label`), and each page's title is its `h1`, which takes focus (`tabindex="-1"`) when what had focus goes.
- "⋯" is named "More actions" and opens a menu: the arrows move, Escape closes it and focus returns to "⋯". On a phone it is a bottom sheet.
- The bottom bar's "More" list closes on Escape (focus returns to it) and on a press outside.
- Every target is at least 44 px. In right-to-left text the rail sits on the right and Back points right. In forced colours the current destination is drawn in the system highlight.

## Sheets

`<x3-shell>` and `tabs()` add the `shell` sheet (exported from `@3sln/x3/shell`) to their root, the document or a shadow root. A shadow root that holds a shell also adopts `norm`, `focus` and `hidden` ([Sheets](./?c=%2Finstall.md)).

See also: [Nook](./?c=%2Fnook.md), [Commands](./?c=%2Fcommands.md), [Mobile vs desktop](./?c=%2Fmobile-desktop.md), [Server-rendered pages](./?c=%2Fserver-pages.md).

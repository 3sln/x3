---
title: Server-rendered pages
summary: "Pages that must work without JavaScript, such as sign-in, consent and recovery: x3's server helpers, and the small page kit that enhances them."
tags: [guide]
slug: server-pages
---

# Server-rendered pages

Use `@3sln/x3/ssr` for pages a server renders and that must work with no script, such as sign-in, consent and recovery. It writes x3's stylesheet and the form controls as plain HTML strings. Add `@3sln/x3/page` (the page kit) to enhance that markup with menus, toasts and sheets, without the whole app setup.

<deck-demo id="x3-server-page" src="/demos/server-page.js"></deck-demo>

```js
import {ssr} from '@3sln/x3/ssr';
import {schemesFor} from '@3sln/x3/theme';

const html = `<!doctype html><html lang="en"><head>
  ${ssr.head({nonce, app: 'notes', theme: {seeds: schemesFor('#c8581f')}})}
</head><body><form method="post">
  ${ssr.secret(code, {label: 'Your new recovery code', id: 'code'})}
  ${ssr.choices({name: 'via', legend: 'Send sign-in codes to', value: 'email', options: [
    {value: 'email', label: 'Email'}, {value: 'sms', label: 'Text message'}]})}
  ${ssr.select({name: 'lang', label: 'Language', value: 'en', options: [{value: 'en', label: 'English'}, {value: 'fr', label: 'Français'}]})}
  <button class="x3-primary">Continue</button>
</form><script type="module" src="/page.js"></script></body></html>`;
```

```js
// page.js
import {page} from '@3sln/x3/page';
page(document);
```

## The head

`ssr.head({nonce, app, theme, status, chart})` returns the layer order, x3's stylesheet and, with `app`, a script that applies the stored light or dark choice before first paint. `theme` takes what `themeCss` takes ([Theming](./?c=%2Ftheming.md)); the theme goes in the same `<style>`, after x3's defaults. `status: true` adds the status sheet there, which the badges, callouts, progress bars, meters and content states need ([Status](./?c=%2Fstatus.md)), and `chart: true` the chart sheet ([Charts](./?c=%2Fchart.md)). Put your own styles after it.

`ssr.styleText({theme, status, chart})` is that stylesheet alone. A build that ships a static stylesheet writes it to a file:

```js
writeFileSync('public/x3.css', ssr.styleText({theme: {seeds: schemesFor('#c8581f')}}));
```

## Form controls

Each helper returns a native control inside a `.x3-field`: a label, the control, and an optional hint and error line tied to it with `aria-describedby` (an `error` also sets `aria-invalid`). Every value is escaped.

| Helper | Renders |
|---|---|
| `ssr.select({options, value})` | A native `<select>`. `options`: strings, `{value, label, disabled}`, or `{group, options}` |
| `ssr.textarea({value, rows, placeholder, maxlength})` | A `<textarea>` |
| `ssr.choices({legend, options, value, multiple, switch})` | A `<fieldset>` of radios, or checkboxes with `multiple` (`value` is then an array). `switch: true` draws checkboxes as switches. Options take a `description` line |
| `ssr.stepper({value, min, max, step, decrease, increase})` | An `<input type="number">` with − and + buttons |
| `ssr.input({type, value, min, max, step, minlength, maxlength, placeholder, readonly})` | An `<input>`, `type="text"` unless you say |
| `ssr.controls(params, {values, errors, prefix})` | A control for each [adaptive field](./?c=%2Fadaptive-fields.md), named by field id, a nested object's fields in a `<fieldset>` with its title as the legend. `values` and `errors` are by field id; `prefix` goes before each element id. A choice is a select, a range or number a stepper, a toggle a switch |
| `ssr.secret(value, {label, id, copy, copied})` | A read-only field to select and copy, with a Copy button |
| `ssr.toast(message, {action: {label, href}, kind, timeout})` | A status line, shown as a toast once the page kit runs |
| `ssr.badge(text, {tone, icon})` | A status badge ([Status](./?c=%2Fstatus.md)). This one and the next five need `ssr.head({status: true})` |
| `ssr.callout({tone, title, text, icon, actions, dismiss, role})` | A callout with the tone's icon. `actions`: `{label, href}` links, `{label, action, name, value}` buttons that post a form, or `{label, attrs}` buttons for script; `primary: true` on one |
| `ssr.progress({label, value, max, text, tone})` | A labelled `<progress>` with its value line; indeterminate without `value` |
| `ssr.spinner({label})` | A spinner: named by `label`, or hidden beside words |
| `ssr.meter({label, value, max, low, high, optimum, text, parts})` | A labelled `<meter>`, or with `parts` (`{label, value, text}`) a segmented bar and its legend |
| `ssr.state({icon, busy, title, text, actions, role})` | A content state: empty, an error, or connecting with `busy` ([Media and content states](./?c=%2Fmedia-empty-states.md)) |
| `ssr.chart(spec, {locale, tableLabel})` | A chart with its data table ([Charts](./?c=%2Fchart.md)); needs `ssr.head({chart: true})` |

Every control takes `name`, `label` (`legend` for choices), `id` (default `name`), `value`, `hint`, `error`, `required`, `disabled` and `attrs` (more attributes for the control). The button labels (`decrease`, `increase`, `copy`, `copied`) default to English; pass your own translations.

Without script, x3's stylesheet styles checkboxes, radios, switches (`role="switch"` on a checkbox), fieldsets and legends, `<details>` and `<summary>`, selects and text fields: focus ring, disabled, invalid (`aria-invalid` or the browser's own check after an edit), light and dark, right-to-left and forced colours. The stepper's buttons, Copy and a callout's dismiss without `action` stay hidden until the page kit shows them; without script the reader types the number, or selects the code and copies it.

A select stays a native `<select>` with the page kit too. For a filter on long lists, icons, detail lines and a bottom sheet on phones, use `<x3-select>` with `install(document)` ([Select](./?c=%2Fselect.md)).

## Menus and dialogs

Write menus and dialogs as markup; native invokers open them with no script:

```html
<button class="x3-quiet" popovertarget="acct">Ana</button>
<x3-menu id="acct" popover>
  <a role="menuitem" href="/help">Help</a>
  <button type="submit" form="sign-out">Sign out</button>
</x3-menu>

<button class="x3-ghost" commandfor="lost" command="show-modal">Lost access?</button>
<dialog id="lost"><h2>Lost access?</h2><p>…</p>
  <button class="x3-secondary" commandfor="lost" command="close">Done</button></dialog>
```

Without script the menu is a native popover beside its button, and the dialog a native modal. Menu items are direct children: links, or buttons that submit a form elsewhere with `form`.

## The page kit

`page(document, options)` takes `install()`'s options (`dev`, `app`, `nonce`, `input`, `fonts`) and returns `{ui, toast, enhance(root), dispose()}`. On the same markup it adds:

- **Menus**: `<x3-menu>` gets arrow keys, typeahead, focus return and a bottom sheet on phones ([Menu](./?c=%2Fmenu.md)). `<x3-popover>` and `<x3-dialog>` work too.
- **Toasts**: each `ssr.toast` line becomes a toast, its link the toast's action; F6 reaches the action. `toast.show(message, options)` shows more ([Toast](./?c=%2Ftoast.md)).
- **Sheets**: a `command="show-modal"` invoker opens its dialog through `ui.dialog`, so on a phone it is a bottom sheet with a grip ([Dialog](./?c=%2Fdialog.md)).
- **Copy** appears where the page can write to the clipboard, copies the secret and shows the `copied` toast.
- **Stepper** buttons appear and step the number, firing `input` and `change`.
- **Dismiss**: a callout's ✕ from `ssr.callout({dismiss: {}})` appears, removes the callout and fires `x3-dismiss` (bubbling, `detail: {id}`) on it. Listen for it to remember the dismiss; with `dismiss: {action}` the ✕ posts to your server instead and works without script.

The kit needs `ssr.head()` in the page: the page's styles come from that stylesheet. Its elements' shadow roots adopt the sheets they render themselves, and a shadow root of yours adopts the ones it uses ([Sheets](./?c=%2Finstall.md)), `status` too for status pieces. Call `enhance(root)` after you add server-rendered markup to the page. The kit sets up no commands, key bindings, flags or preferences, no `<x3-icon>` (draw icons with `ssr.iconSvg`), no `data-tip` tooltips, and no `ui.openMenu` or `ui.contextMenu`; calling `install(document)` later adds them all to the same `ui`.

## Icons in script on the page

A script on the page that calls `install(document)` (an island) can draw the icons the server already loaded, with no extra download. Put their glyphs in the page:

```js
await ssr.loadIcons(['play', 'pause']);
const body = ssr.iconSvg('play') + ssr.iconData(['play', 'pause']);   // a JSON <script> install() reads
```

See also: [Install](./?c=%2Finstall.md), [Icons](./?c=%2Ficons.md).

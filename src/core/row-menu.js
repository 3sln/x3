// @3sln/x3/row-menu: a menu for each row of a list. A row (`.x3-row`) holds its primary action first (a link or a
// button) and a muted "⋯" button (`.x3-row-more`) last. `rowMenu(ui, list, menu, options)` opens the row's menu from
// "⋯", right-click, a touch long-press and Shift+F10 or the menu key, on rows already in the page (server markup) or
// rendered later. "⋯" shows on hover and focus with a fine pointer, and always on touch, in touch mode or with no
// hover. The sheet goes into the list's root (the document or a shadow root). Not imported by core.
//
//   const rows = rowMenu(ui, list, row => itemsFor(row.dataset.id));
//   rows.refresh();   // after rendering new rows: names their "⋯"
//   rows.dispose();
import {i18n} from './i18n.js';
import {hover} from './tokens.js';
import {focusTo} from './focus.js';
import {sheet} from './sheet.js';

// a <tr> keeps its table layout (the table styles its own rows); every row gets the "⋯" rules and the held look
export const ROW_CSS = `:where(.x3-row:not(tr)){display:flex;align-items:center;gap:var(--x3-space-1);min-block-size:var(--x3-hit)}
:where(.x3-row:not(tr))>:first-child{flex:1;min-inline-size:0}
:where(.x3-row-text){display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--x3-row-lines,1);overflow:hidden;overflow-wrap:break-word}
:where(.x3-row:not(tr).x3-pressing){background:var(--x3-state-hover)}
:where(.x3-row.x3-pressing){-webkit-user-select:none;user-select:none}
:where(.x3-row-more){flex:none;--x3-icon-size:1rem}
${hover(':where(.x3-row:not(tr):hover){background:var(--x3-state-hover)}@media (pointer:fine){:where(.x3-row-more:not([aria-expanded=true])){opacity:0}:where(.x3-row:hover,.x3-row:focus-within) .x3-row-more{opacity:1}}')}`;
/** The rows' sheet (`.x3-row`, `.x3-row-more`): `rowMenu` adopts it into the list's root; a server page or a root that shows rows without it adopts `row(root)`. */
const ROW = /* @__PURE__ */ sheet(ROW_CSS);
export {ROW as row};

const FOCUSABLE = 'a[href],button,input,select,textarea,[tabindex]';
const named = new WeakSet(); // the "⋯" buttons a rowMenu named (renamed on a refresh or a locale change)

/**
 * Give every row of `list` (`rows`, default `.x3-row`) one menu. `menu` is a `fillMenu` item list or `row => items`
 * (evaluated at open time). Options: `more` (the "⋯" selector, default `.x3-row-more`), `label` (`row => string`, the
 * row's name; default its `aria-label` or its primary action's text), `placement`. "⋯" is named "More actions for
 * {name}" unless it has its own `aria-label`. Returns {refresh(), dispose()}.
 */
export function rowMenu(ui, list, menu, {rows = '.x3-row', more = '.x3-row-more', label, placement} = {}) {
  const root = list.getRootNode(), css = root.adoptedStyleSheets && ROW(root);
  if (css && !root.adoptedStyleSheets.includes(css)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, css];
  const items = row => (typeof menu === 'function' ? menu(row) : menu);
  // the row's primary action (the row itself when it is a stop, as in a roving grid): focus comes back here after a long-press
  const primary = row => (row.matches('[tabindex]') ? row : [...row.querySelectorAll(FOCUSABLE)].find(n => !n.matches(more)) ?? row);
  const name = row => label?.(row) ?? row.getAttribute('aria-label') ?? primary(row).textContent.trim();

  function refresh() {
    for (const b of list.querySelectorAll(more)) {
      const row = b.closest(rows);
      if (!row || (b.hasAttribute('aria-label') && !named.has(b))) continue;
      named.add(b);
      b.setAttribute('aria-label', i18n.text(list, tr => tr('More actions for {name}', {name: name(row)}), 'x3'));
      b.setAttribute('aria-haspopup', 'menu');
    }
  }

  const off = ui.contextMenu(list, ({item}) => items(item), {for: rows, placement, label: ({item}) => name(item),
    onOpen: (source, row) => source === 'long-press' && focusTo(primary(row), {preventScroll: true, quiet: true})});
  const ac = new ui.win.AbortController();
  list.addEventListener('click', e => {
    const b = e.composedPath().find(n => n.matches?.(more) && list.contains(n)), row = b?.closest(rows);
    if (!row) return;
    focusTo(b, {preventScroll: true, quiet: true}); // a click does not focus a button everywhere; the menu returns focus here
    const m = ui.openMenu(items(row), {anchor: b, label: name(row), placement});
    if (!m) return;
    b.setAttribute('aria-expanded', 'true');
    m.addEventListener('toggle', ev => ev.newState === 'closed' && b.setAttribute('aria-expanded', 'false'));
  }, {signal: ac.signal});
  const unwatch = i18n.watch(list, refresh);
  refresh();
  return {refresh, dispose() { off(); ac.abort(); unwatch?.(); }};
}

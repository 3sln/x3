// @3sln/x3/roving-grid: the ARIA grid keyboard model on any markup. One tab stop: the active cell (or row) has
// tabindex=0 and every other one -1. Arrows move, Home/End go to the row's ends, Ctrl+Home/End to the grid's,
// PageUp/PageDown by `page` rows; the side arrows follow the text direction. A cell holding a control (a link, a button,
// a checkbox) focuses the control. Hidden rows and cells (no layout box) are skipped. The active row is remembered by its
// `data-key`, so a re-render keeps it. Not imported by core; DOM-free apart from the element it is given.
//
//   const grid = rovingGrid(table, {focus: 'cell', page: 10});
//   grid.refresh();   // after rendering new rows
//   grid.dispose();

const EDITING = 'input:not([type=checkbox],[type=radio],[type=button]),textarea,select,[contenteditable]:not([contenteditable=false])';
const FOCUSABLE = 'a[href],button,input,select,textarea,[tabindex]';

/**
 * The next position for `key` from `at` ({row, col}; col -1 is the row itself in row focus), or null when the key is not
 * a grid key. `counts[r]` is the number of cells in row r. Never wraps; the side arrows are swapped when `rtl`.
 */
export function gridStep(at, key, {counts, mod = false, rtl = false, page = 10, rows = false}) {
  const last = counts.length - 1, {row} = at;
  if (last < 0) return null;
  const end = r => Math.max(0, counts[r] - 1);
  const clamp = r => Math.max(0, Math.min(last, r));
  const keep = (r, col) => ({row: r, col: col < 0 ? -1 : Math.min(col, end(r))});
  const side = (rtl ? {ArrowLeft: 1, ArrowRight: -1} : {ArrowLeft: -1, ArrowRight: 1})[key];
  const col = at.col;
  if (side) return {row, col: Math.max(rows ? -1 : 0, Math.min(end(row), col + side))};
  switch (key) {
    case 'ArrowDown': return keep(clamp(row + 1), col);
    case 'ArrowUp': return keep(clamp(row - 1), col);
    case 'PageDown': return keep(clamp(row + page), col);
    case 'PageUp': return keep(clamp(row - page), col);
    case 'Home': return mod ? {row: 0, col: rows ? -1 : 0} : rows && col < 0 ? {row: 0, col: -1} : {row, col: 0};
    case 'End': return mod ? {row: last, col: rows ? -1 : end(last)} : rows && col < 0 ? {row: last, col: -1} : {row, col: end(row)};
    default: return null;
  }
}

/**
 * Rove focus over `root`'s rows (`rows` selector, default `[role=row]`) and cells (`cells`, default the grid cell roles).
 * `focus: 'row'` makes rows the stops: ArrowRight enters a row's cells and ArrowLeft from the first cell goes back.
 * Returns {refresh(), focus(row?, col?), position(), dispose()}.
 */
export function rovingGrid(root, {rows: rowSel = '[role=row]', cells: cellSel = '[role=gridcell],[role=columnheader],[role=rowheader]', focus = 'cell', page = 10} = {}) {
  const win = root.ownerDocument.defaultView, byRows = focus === 'row';
  const shown = el => el.getClientRects().length > 0;
  const rowsOf = () => [...root.querySelectorAll(rowSel)].filter(shown);
  const cellsOf = tr => [...tr.querySelectorAll(cellSel)].filter(c => c.closest(rowSel) === tr && shown(c));
  const target = cell => [...cell.querySelectorAll(FOCUSABLE)].find(shown) ?? cell;
  let key = null, col = byRows ? -1 : 0; // the active row's data-key (or the row itself) and column
  const keyOf = tr => tr.dataset.key ?? tr;

  // the active row, else the first body row (the one after a header row), else the first
  const active = list => list.find(tr => keyOf(tr) === key) ?? list.find(tr => !tr.querySelector('[role=columnheader]')) ?? list[0];
  const stop = (tr, c) => (c < 0 ? tr : target(cellsOf(tr)[Math.min(c, cellsOf(tr).length - 1)] ?? tr));

  function refresh() {
    const list = rowsOf();
    for (const tr of list) {
      if (byRows) tr.tabIndex = -1;
      for (const c of cellsOf(tr)) { const t = target(c); t.tabIndex = -1; if (t !== c) c.removeAttribute('tabindex'); }
    }
    const tr = active(list);
    if (tr) stop(tr, byRows && keyOf(tr) !== key ? -1 : col).tabIndex = 0;
  }

  function position(el = root.getRootNode().activeElement) {
    const tr = el?.closest?.(rowSel);
    if (!tr || !root.contains(tr)) return null;
    const list = rowsOf();
    const c = el === tr ? -1 : cellsOf(tr).findIndex(cell => cell.contains(el));
    return {row: list.indexOf(tr), col: c, el: tr};
  }

  function move(r, c, list = rowsOf()) {
    const tr = list[r];
    if (!tr) return;
    key = keyOf(tr); col = c;
    refresh();
    stop(tr, c).focus();
  }

  const ac = new win.AbortController(), o = {signal: ac.signal};
  root.addEventListener('focusin', e => {
    const p = position(e.composedPath()[0]);
    if (p && p.row >= 0) { key = keyOf(p.el); col = p.col; refresh(); }
  }, o);
  root.addEventListener('keydown', e => {
    const t = e.composedPath()[0];
    if (e.defaultPrevented || e.isComposing || e.altKey || t.matches?.(EDITING)) return;
    const p = position(t);
    if (!p || p.row < 0) return;
    const list = rowsOf();
    const counts = list.map(tr => cellsOf(tr).length);
    const rtl = win.getComputedStyle(root).direction === 'rtl';
    const to = gridStep({row: p.row, col: p.col}, e.key, {counts, mod: e.ctrlKey || e.metaKey, rtl, page, rows: byRows});
    if (!to) return;
    e.preventDefault();
    move(to.row, to.col, list);
  }, o);
  refresh();

  return {
    refresh,
    position: () => position(),
    /** Focus a row (by index; default the active one) and column. */
    focus(r, c = col) { const list = rowsOf(); move(r ?? Math.max(0, list.indexOf(active(list))), c, list); },
    dispose: () => ac.abort(),
  };
}

// The table's pure rules: sort order, the next sort, the select-all state, ranges and pages. DOM-free.

/** A cell's sort key: `{value}` when given, else its text, else the cell itself. */
export const keyOf = v => (v != null && typeof v === 'object' ? v.value ?? v.text : v);

/** The sort after pressing `column`'s header: its natural direction first (default ascending), then the other one. */
export function nextSort(sort, column) {
  const first = column.sort === 'descending' ? 'descending' : 'ascending';
  if (sort?.column !== column.id) return {column: column.id, direction: first};
  return {column: column.id, direction: sort.direction === 'ascending' ? 'descending' : 'ascending'};
}

/**
 * `rows` ordered by `sort` ({column, direction}; null keeps the order). Numbers compare as numbers, everything else with
 * `Intl.Collator(locale, {numeric: true})`; empty values go last either way. Stable, and returns a new array.
 */
export function sortRows(rows, sort, locale) {
  if (!sort) return [...rows];
  const collator = new Intl.Collator(locale, {numeric: true, sensitivity: 'base'});
  const dir = sort.direction === 'descending' ? -1 : 1;
  const empty = v => v == null || v === '';
  return rows.map((row, i) => [row, keyOf(row[sort.column]), i]).sort(([, a, i], [, b, j]) => {
    if (empty(a) || empty(b)) return empty(a) - empty(b) || i - j;
    const c = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
    return c * dir || i - j;
  }).map(([row]) => row);
}

/** 'all', 'some' or 'none' of `ids` are in `selected` (a Set). */
export function selectState(ids, selected) {
  const n = ids.filter(id => selected.has(id)).length;
  return n && n === ids.length ? 'all' : n ? 'some' : 'none';
}

/** The ids from `from` to `to` (either order) in `ids`; just `to` when `from` is not there. */
export function rangeOf(ids, from, to) {
  const a = ids.indexOf(from), b = ids.indexOf(to);
  if (a < 0 || b < 0) return [to];
  return ids.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** Page `page` of `total` rows at `size` a page: {page (clamped), pages, start, end} (end exclusive). */
export function pageOf(total, size, page) {
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.max(0, Math.min(pages - 1, page | 0));
  return {page: p, pages, start: p * size, end: Math.min(total, (p + 1) * size)};
}

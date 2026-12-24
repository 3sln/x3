// A chart's markup (D625), DOM-free: one source for `chart(el, spec)` (@3sln/x3/chart) and `ssr.chart(spec)`. The plot is an
// SVG on a 100 x 100 viewBox stretched to its box (non-scaling strokes); text and markers are HTML placed in percentages, so
// they keep their size at any width and stay left to right in right-to-left text (the body and the sparkline are `direction: ltr`; D629).
import {isCell} from '../../internal/cells.js';

const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r2 = v => +v.toFixed(2);
const read = v => (isCell(v) ? (v.hasValue?.() === false ? undefined : v.getValue()) : v);

/** A spec with its cells read: `x` and each series' `values` as arrays, at most three series. */
export const resolve = spec => {
  const s = read(spec) ?? {};
  return {...s, x: read(s.x) ?? [], series: (read(s.series) ?? []).slice(0, 3).map(r => ({...r, values: read(r.values) ?? []}))};
};
/** Every cell in a spec (the spec, `x`, `series` and each series' `values`), to watch. */
export const cellsOf = spec => {
  const s = read(spec) ?? {};
  return [spec, s.x, s.series, ...(read(s.series) ?? []).map(r => r.values)].filter(isCell);
};

/** A clean step (1, 2, 2.5 or 5 x 10^n) that cuts `span` into about `count` parts. */
export function niceStep(span, count = 3) {
  const raw = span / count, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= raw * (1 - 1e-9));
}
/** Tick values from `lo` down to a step and `hi` up to one: the gridlines of a card chart. */
export function ticks(lo, hi, count = 3) {
  if (!(hi > lo)) hi = lo + 1;
  const step = niceStep(hi - lo, count), a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
  return Array.from({length: Math.round((b - a) / step) + 1}, (_, i) => +(a + i * step).toPrecision(12));
}
/** Paths through consecutive defined points ([x, y] or null): a gap breaks the line. `close` (a baseline y) makes areas. */
export function paths(pts, close) {
  const out = [];
  let run = [];
  for (const p of [...pts, null]) {
    if (p) { run.push(p); continue; }
    if (run.length) {
      const d = run.map(([x, y], i) => `${i ? 'L' : 'M'}${r2(x)},${r2(y)}`).join('');
      out.push(close == null ? d : `${d}L${r2(run.at(-1)[0])},${close}L${r2(run[0][0])},${close}Z`);
    }
    run = [];
  }
  return out;
}

/** The geometry: positions (0-100) of every x, the y scale, its ticks. Spark lines span their own extent. */
export function model(spec) {
  const {x, series, kind = 'line', size} = spec, n = x.length, spark = size === 'spark', bar = kind === 'bar';
  const all = series.flatMap(s => s.values).filter(v => v != null);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (!all.length) lo = hi = 0;
  if (!spark || kind !== 'line') lo = Math.min(0, spec.min ?? 0, lo);
  const tk = spark ? [] : ticks(lo, hi);
  if (!spark) { lo = tk[0]; hi = tk.at(-1); }
  if (!(hi > lo)) hi = lo + 1;
  const xAt = i => (bar ? (i + 0.5) / n * 100 : n < 2 ? 50 : i / (n - 1) * 100);
  return {n, spark, bar, lo, hi, ticks: tk, xAt, yAt: v => 100 - (v - lo) / (hi - lo) * 100};
}

/** Formats in `locale`: values by `spec.y` (Intl.NumberFormat options), ticks compact, x by `spec.xFormat` (dates, UTC) or as text. */
export function formats(spec, locale = 'en') {
  const num = new Intl.NumberFormat(locale, spec.y), tick = new Intl.NumberFormat(locale, {...spec.y, notation: 'compact', maximumSignificantDigits: 3});
  const date = new Intl.DateTimeFormat(locale, {timeZone: 'UTC', ...(spec.xFormat ?? {month: 'short', day: 'numeric'})});
  const list = new Intl.ListFormat(locale, {type: 'unit'});
  const value = v => (v == null ? '–' : num.format(v)), xText = v => (typeof v === 'string' ? v : date.format(v));
  // a point in words: its x, then each series' value (named when there are several)
  const point = i => list.format([xText(spec.x[i]), ...spec.series.map(s => (spec.series.length > 1 ? `${s.label} ` : '') + value(s.values[i]))]);
  return {value, tick: v => tick.format(v), x: xText, point};
}

const pos = (x, y) => `inset-inline-start:${r2(x)}%${y == null ? '' : `;inset-block-start:${r2(y)}%`}`;

/**
 * The chart's HTML. `spec`: {kind: 'line'|'area'|'bar', size: 'card'|'spark', label, summary, x, series: [{label, values}],
 * y, xFormat, xLabel, min, empty} (cells read). Options: locale, tableLabel (the data table's summary), points (the
 * focusable points a script wires), still (no draw-in).
 */
export function chartHtml(spec, {locale = 'en', tableLabel = 'Show data', points = false, still = false} = {}) {
  const s = resolve(spec), {kind = 'line', series} = s, m = model(s), f = formats(s, locale), {xAt, yAt, n} = m;
  const cls = `x3-chart${m.spark ? ' x3-spark' : ''}${still ? ' x3-chart-still' : ''}`;
  const name = [s.label, s.summary].filter(Boolean).join('. ');
  const marks = series.map((r, j) => {
    const v = r.values, sc = `x3-s${j + 1}`;
    if (m.bar) {
      const band = 100 / n, g = band * (m.spark ? 0.8 : 0.7), w = g / series.length, base = yAt(Math.max(m.lo, 0));
      return `<g class="${sc}">${v.map((y, i) => y == null ? '' : `<rect class="x3-chart-bar" x="${r2(xAt(i) - g / 2 + j * w + w * 0.06)}" y="${r2(Math.min(yAt(y), base))}" width="${r2(w * 0.88)}" height="${r2(Math.abs(yAt(y) - base))}"/>`).join('')}</g>`;
    }
    const pts = v.map((y, i) => (y == null ? null : [xAt(i), yAt(y)]));
    const area = kind === 'area' ? paths(pts, r2(yAt(Math.max(m.lo, 0)))).map(d => `<path class="x3-chart-area" d="${d}"/>`).join('') : '';
    return `<g class="${sc}">${area}${paths(pts).map(d => `<path class="x3-chart-line" d="${d}"/>`).join('')}</g>`;
  }).join('');
  // the last value of each line carries a marker (its series' shape)
  const ends = m.bar ? '' : series.map((r, j) => {
    const i = r.values.findLastIndex(v => v != null);
    return i < 0 ? '' : `<i class="x3-s${j + 1}" aria-hidden="true" style="${pos(xAt(i), yAt(r.values[i]))}"></i>`;
  }).join('');
  const svg = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">${
    m.ticks.map(t => `<line class="x3-chart-${t === 0 ? 'axis' : 'grid'}" x1="0" x2="100" y1="${r2(yAt(t))}" y2="${r2(yAt(t))}"/>`).join('')}${marks}</svg>`;
  if (m.spark) return `<span class="${cls}" data-kind="${kind}" role="img" aria-label="${esc(name)}">${svg}${ends}</span>`;

  const caption = `<figcaption><strong>${esc(s.label ?? '')}</strong>${s.summary ? `<span>${esc(s.summary)}</span>` : ''}</figcaption>`;
  if (!n) return `<figure class="${cls}" data-kind="${kind}">${caption}${s.empty ? `<p>${esc(s.empty)}</p>` : ''}</figure>`;
  const key = series.length > 1 ? `<ul class="x3-chart-key">${series.map((r, j) => `<li class="x3-s${j + 1}"><i></i>${esc(r.label)}</li>`).join('')}</ul>` : '';
  const y = `<div class="x3-chart-y" aria-hidden="true">${[...m.ticks].reverse().map(t => `<span>${esc(f.tick(t))}</span>`).join('')}</div>`;
  // x labels: the first, middle and last of a line; every k-th bar, at most six
  const k = Math.ceil(n / 6), at = m.bar ? [...Array(n).keys()].filter(i => i % k === 0) : [...new Set([0, n >> 1, n - 1])];
  const x = `<div class="x3-chart-x" aria-hidden="true">${at.map(i => `<span${m.bar || n < 2 ? '' : i === 0 ? ' data-edge="start"' : i === n - 1 ? ' data-edge="end"' : ''} style="${pos(xAt(i))}">${esc(f.x(s.x[i]))}</span>`).join('')}</div>`;
  // focusable points (with script): a band per x, named in words, holding a dot per series
  const w = m.bar || n < 2 ? 100 / n : 100 / (n - 1);
  const pts = points ? `<div class="x3-chart-pts" role="group" aria-label="${esc(s.label ?? '')}">${s.x.map((_, i) => `<span class="x3-chart-pt" role="img" tabindex="${i === n - 1 ? 0 : -1}" data-i="${i}" aria-label="${esc(f.point(i))}" style="${pos(xAt(i) - w / 2)};inline-size:${r2(w)}%">${
    series.map((r, j) => (r.values[i] == null ? '' : `<i class="x3-s${j + 1}" style="inset-block-start:${r2(yAt(r.values[i]))}%"></i>`)).join('')}</span>`).join('')}</div>` : '';
  const table = `<details class="x3-chart-data"><summary>${esc(tableLabel)}</summary><table><thead><tr><th scope="col">${esc(s.xLabel ?? '')}</th>${
    series.map(r => `<th scope="col">${esc(r.label ?? '')}</th>`).join('')}</tr></thead><tbody>${s.x.map((v, i) => `<tr><th scope="row">${esc(f.x(v))}</th>${
    series.map(r => `<td>${esc(f.value(r.values[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
  return `<figure class="${cls}" data-kind="${kind}">${caption}${key}<div class="x3-chart-body">${y}<div class="x3-chart-plot">${svg}${ends}${pts}</div>${x}</div>${table}</figure>`;
}

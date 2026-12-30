// @3sln/x3/chart: small line, area and bar charts (D625), a card chart or an inline sparkline, as SVG on x3 tokens.
// `chart(el, spec)` renders into `el` from plain arrays or cells and re-renders when a cell or the locale changes; the
// same markup comes from `ssr.chart(spec)` with no script. With script, a card chart's points take keyboard focus (one
// tab stop, the arrow keys) and a fine pointer's hover, each with a readout placed by `place`. The `charts` sheet styles
// it: `install(ui)` adopts it into the document; a shadow root that shows charts adopts `charts(root)` itself (D611).
import {single} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {place} from '../../core/place.js';
import {i18n, localeOf} from '../../core/i18n.js';
import {chartCss} from './css.js';
import {chartHtml, resolve, cellsOf, formats} from './render.js';

export {chartCss, chartHtml};

/** The chart sheet: `charts(node)` is the copy for that node's document. */
export const charts = /* @__PURE__ */ sheet(chartCss);

/** Adopts `charts` into `ui`'s document. Returns `{dispose()}`, which takes it out again. */
export function install(ui) {
  return single('chart', ui, {}, () => {
    const doc = ui.doc, s = charts(doc);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets.filter(x => x !== s), s];
    return {dispose() { doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(x => x !== s); }};
  });
}

/**
 * Render `spec` into `el` (see render.js for its fields; `x`, `series` and each `values` may be cells). Options:
 * `tableLabel` (default "Show data", translated). Returns {update(spec), dispose()}; dispose leaves the static chart.
 */
export function chart(el, spec, {tableLabel} = {}) {
  const doc = el.ownerDocument, win = doc.defaultView, ac = new win.AbortController(), on = {signal: ac.signal};
  const fine = win.matchMedia('(hover:hover) and (pointer:fine)');
  let offs = [], frame = 0, drawn = false, s, f, at = -1, box = null;
  const pt = i => el.querySelector(`.x3-chart-pt[data-i="${i}"]`), focused = () => el.querySelector('.x3-chart-pt:focus');
  const render = () => {
    frame = 0;
    const had = focused()?.dataset.i; // a point that had focus keeps it through a new render
    s = resolve(spec);
    f = formats(s, localeOf(el));
    // the places go in through the CSSOM: a strict content policy refuses `style` attributes (quotes in the texts are escaped, so only ours match)
    el.innerHTML = chartHtml(s, {locale: localeOf(el), tableLabel: tableLabel ?? i18n.text(el, tr => tr('Show data'), 'x3'), points: true, still: drawn}).replaceAll(' style="', ' data-place="');
    for (const n of el.querySelectorAll('[data-place]')) { n.style.cssText = n.dataset.place; n.removeAttribute('data-place'); }
    drawn = true;
    at = -1;
    box = el.querySelector('figure') && 'showPopover' in el ? doc.createElement('div') : null; // a readout where popovers exist
    if (box) { box.className = 'x3-chart-readout'; box.popover = 'manual'; box.setAttribute('aria-hidden', 'true'); el.firstChild.append(box); }
    const p = had != null && pt(Math.min(had, s.x.length - 1));
    if (p) { pt(s.x.length - 1).tabIndex = -1; p.tabIndex = 0; p.focus(); }
  };
  const later = () => { frame ||= win.requestAnimationFrame(render); };
  const watch = () => { offs.forEach(o => o()); offs = cellsOf(spec).map(c => c.onDirty(later)); };
  const show = i => {
    const p = pt(i);
    if (!p) return;
    for (const o of el.querySelectorAll('[data-on]')) o.removeAttribute('data-on');
    p.dataset.on = '';
    at = i;
    if (!box) return;
    box.replaceChildren(f.x(s.x[i]));
    s.series.forEach((r, j) => {
      const row = doc.createElement('span'), dot = doc.createElement('i');
      dot.className = `x3-s${j + 1}`;
      row.append(dot, f.value(r.values[i]) + (s.series.length > 1 ? ` ${r.label}` : ''));
      box.append(row);
    });
    if (!box.matches(':popover-open')) box.showPopover();
    const top = [...p.children].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0] ?? p;
    place(box, top, {placement: 'top-center', offset: 10});
  };
  const hide = () => {
    at = -1;
    for (const o of el.querySelectorAll('[data-on]')) o.removeAttribute('data-on');
    if (box?.matches(':popover-open')) { box.hidePopover(); return true; }
  };
  // hover: a fine pointer that hovers (not touch mode), snapping to the nearest x
  el.addEventListener('pointermove', e => {
    const plot = el.querySelector('.x3-chart-plot');
    if (!plot || !fine.matches || e.pointerType === 'touch' || doc.documentElement.dataset.x3Input === 'touch' || !plot.contains(e.target)) return;
    const r = plot.getBoundingClientRect(), n = s.x.length;
    const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const i = Math.round(s.kind === 'bar' ? u * n - 0.5 : u * (n - 1));
    if (i !== at) show(Math.max(0, Math.min(n - 1, i)));
  }, on);
  el.addEventListener('pointerleave', () => { const p = focused(); p ? show(+p.dataset.i) : hide(); }, on);
  el.addEventListener('focusin', e => e.target.matches('.x3-chart-pt') && show(+e.target.dataset.i), on);
  el.addEventListener('focusout', e => !el.contains(e.relatedTarget) && hide(), on);
  // one tab stop: the arrows move along the time axis as drawn (left to right in every direction, D629), Home and End to the ends
  el.addEventListener('keydown', e => {
    const p = e.target.closest?.('.x3-chart-pt');
    if (!p) return;
    if (e.key === 'Escape') { if (hide()) { e.preventDefault(); e.stopPropagation(); } return; }
    const n = s.x.length, i = +p.dataset.i;
    const to = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1}[e.key];
    if (to == null) return;
    e.preventDefault();
    const q = pt(Math.max(0, Math.min(n - 1, to)));
    p.tabIndex = -1;
    q.tabIndex = 0;
    q.focus();
    show(+q.dataset.i);
  }, on);
  const unwatch = i18n.watch(el, render);
  watch();
  render();
  return {
    update(next) { spec = next; watch(); render(); },
    dispose() { ac.abort(); offs.forEach(o => o()); unwatch?.(); if (frame) win.cancelAnimationFrame(frame); hide(); box?.remove(); },
  };
}

import {adopt} from './adopt.js';
import {cell} from '@3sln/dodo/reactive';
import {install as installCharts, chart, charts} from '@3sln/x3/chart';

// A workspace's usage page: storage over the last 30 or 7 days (an area chart whose spec is a cell the range buttons set),
// spend per month (bars) and requests by client (two lines), with today's requests as a sparkline in the header.
// "Phone width" is the same page in a 390 px column.
const DAY = 86400000, END = Date.UTC(2026, 11, 22);
const days = n => Array.from({length: n}, (_, i) => END - (n - 1 - i) * DAY);
const wave = (n, base, step, seed) => Array.from({length: n}, (_, i) => +(base + step * i + Math.sin(i * 1.7 + seed) * step * 3).toFixed(2));
const used = wave(30, 2.1, 0.09, 1);
const months = Array.from({length: 6}, (_, i) => Date.UTC(2026, 6 + i, 1));
const CSS = `
.usage{display:grid;gap:var(--x3-space-5);max-inline-size:var(--w)}
.usage header{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--x3-space-2) var(--x3-space-4)}
.usage h3{font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong);margin-inline-end:auto}
.usage .today{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.usage .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr));gap:var(--x3-space-5)}
.usage .card{display:grid;gap:var(--x3-space-2);padding:var(--x3-space-4);border:1px solid var(--x3-line);border-radius:var(--x3-radius-card)}
.usage .range{display:flex;gap:var(--x3-space-1);justify-self:end}`;

function mount(container, signal, {narrow}) {
  installCharts(adopt(container, charts)); // the panel is a shadow root: it adopts the chart sheet itself
  container.innerHTML = `<style>${CSS}</style><div class="usage" style="--w:${narrow ? '390px' : '52rem'}">
    <header><h3>Usage</h3><span class="today">Requests today 12.4K <span id="spark"></span></span></header>
    <div class="grid">
      <div class="card"><div class="range" role="group" aria-label="Range">
        <button class="x3-quiet" aria-pressed="true" data-n="30">30 days</button><button class="x3-quiet" aria-pressed="false" data-n="7">7 days</button></div>
        <div id="storage"></div></div>
      <div class="card" id="bill"></div>
      <div class="card" id="req"></div>
    </div></div>`;
  const $ = s => container.querySelector(s);
  const range = n => ({kind: 'area', label: 'Storage', x: days(n), series: [{label: 'Used', values: used.slice(-n)}],
    summary: `Grew from ${used.at(-n).toFixed(1)} GB to ${used.at(-1).toFixed(1)} GB over ${n} days.`, y: {style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1}});
  const spec = cell(range(30)), storage = chart($('#storage'), spec); // a cell: the chart follows it
  $('.range').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const o of $('.range').children) o.setAttribute('aria-pressed', String(o === b));
    spec.setValue(range(+b.dataset.n));
  }, {signal});
  const bill = chart($('#bill'), {kind: 'bar', label: 'Spend per month', summary: 'Highest in November: $412.', x: months, xFormat: {month: 'short'},
    y: {style: 'currency', currency: 'USD', maximumFractionDigits: 0}, series: [{label: 'Spend', values: [268, 301, 296, 344, 412, 389]}]});
  const req = chart($('#req'), {kind: 'line', label: 'Requests', summary: 'The API carries most requests; the web app is steady.', x: days(14),
    series: [{label: 'API', values: wave(14, 8200, 160, 2).map(Math.round)}, {label: 'Web app', values: wave(14, 3100, 30, 4).map(Math.round)}]});
  const spark = chart($('#spark'), {kind: 'line', size: 'spark', label: 'Requests by hour', summary: 'Rising since 9:00',
    x: Array.from({length: 12}, (_, i) => i), series: [{values: wave(12, 600, 40, 3)}]});
  signal.addEventListener('abort', () => { for (const c of [storage, bill, req, spark]) c.dispose(); container.replaceChildren(); });
}

export default driver => {
  driver.panel('Desktop', (container, signal) => mount(container, signal, {narrow: false}));
  driver.panel('Phone width', (container, signal) => mount(container, signal, {narrow: true}));
};

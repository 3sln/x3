// P5.113: small charts. The pure parts of @3sln/x3/chart (ticks, the scale, paths, formats, the markup) and its SSR
// output, and the chart tokens the theme generator writes for every scheme, contrast level and forced colours.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticks, niceStep, paths, model, formats, chartHtml, resolve, cellsOf} from '../../src/compositions/chart/render.js';
import {chartCss} from '../../src/compositions/chart/css.js';
import {ssr} from '../../src/ssr/index.js';
import {deriveTheme, themeCss, schemesFor, chartHue, contrast, parseColor, FORCED, DEFAULT_SEEDS, FLOORS} from '../../src/theme/index.js';
import {tokensCss} from '../../src/core/tokens.js';
import {cell} from '../../src/internal/cells.js';

const DAY = 86400000, START = Date.UTC(2026, 10, 1);
const days = n => Array.from({length: n}, (_, i) => START + i * DAY);
const storage = {kind: 'area', label: 'Storage', summary: 'Grew from 2.1 GB to 4.8 GB.', x: days(5), series: [{label: 'Used', values: [2.1, 2.6, null, 4, 4.8]}],
  y: {style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1}};

test('niceStep and ticks: clean steps from zero, covering the data', () => {
  assert.equal(niceStep(1234, 3), 500);
  assert.equal(niceStep(0.9, 3), 0.5);
  assert.deepEqual(ticks(0, 4.8), [0, 2, 4, 6]);
  assert.deepEqual(ticks(0, 100), [0, 50, 100]);
  assert.deepEqual(ticks(-3, 7), [-5, 0, 5, 10]);
  assert.deepEqual(ticks(0, 0), [0, 0.5, 1], 'flat data still has a scale');
  assert.deepEqual(ticks(0, 0.3), [0, 0.1, 0.2, 0.3], 'no float noise');
});

test('paths: a gap breaks the line; an area closes on the baseline', () => {
  assert.deepEqual(paths([[0, 10], [50, 20], null, [100, 30]]), ['M0,10L50,20', 'M100,30']);
  assert.deepEqual(paths([[0, 10], [100, 20]], 100), ['M0,10L100,20L100,100L0,100Z']);
  assert.deepEqual(paths([null, null]), []);
});

test('model: lines span the width, bars sit in bands, the scale is zero-based except a sparkline', () => {
  const line = model(resolve(storage));
  assert.equal(line.xAt(0), 0);
  assert.equal(line.xAt(4), 100);
  assert.equal(line.yAt(0), 100);
  assert.equal(line.yAt(6), 0);
  const bars = model(resolve({...storage, kind: 'bar'}));
  assert.equal(bars.xAt(0), 10);
  assert.equal(bars.xAt(4), 90);
  const spark = model(resolve({...storage, kind: 'line', size: 'spark'}));
  assert.deepEqual(spark.ticks, []);
  assert.equal(spark.lo, 2.1);
  assert.equal(spark.hi, 4.8);
  assert.equal(model(resolve({...storage, x: [START], series: [{values: [3]}]})).xAt(0), 50, 'one point sits in the middle');
});

test('cells: x, series and values may be cells, read when rendering; every cell is found to watch', () => {
  const values = cell([1, 2]), x = cell(days(2)), spec = {kind: 'line', x, series: [{label: 'A', values}]};
  assert.deepEqual(resolve(spec).series[0].values, [1, 2]);
  assert.deepEqual(cellsOf(spec), [x, values]);
  values.setValue([5, 6]);
  assert.match(chartHtml(spec), /<td>5<\/td><\/tr><tr><th scope="row">Nov 2<\/th><td>6<\/td>/);
  const pending = {onDirty: () => () => {}, getValue: () => { throw new Error('no value'); }, hasValue: () => false};
  assert.deepEqual(resolve({kind: 'line', x: pending, series: []}).x, [], 'a cell with no value yet is empty');
  assert.equal(resolve({series: [1, 2, 3, 4].map(n => ({label: n, values: []}))}).series.length, 3, 'at most three series');
});

test('formats: Intl through the locale: units, compact ticks, UTC dates, a point in words', () => {
  const f = formats(resolve(storage), 'en');
  assert.equal(f.value(4.8), '4.8 GB');
  assert.equal(f.value(null), '–');
  assert.equal(f.x(START), 'Nov 1');
  const money = formats({...resolve(storage), y: {style: 'currency', currency: 'USD'}}, 'en');
  assert.equal(money.tick(12500), '$12.5K');
  const two = resolve({x: days(2), series: [{label: 'Requests', values: [1200, 1300]}, {label: 'Errors', values: [3, null]}], y: {notation: 'compact'}});
  assert.equal(formats(two, 'en').point(1), 'Nov 2, Requests 1.3K, Errors –');
  assert.equal(formats(resolve(storage), 'de').value(4.8), '4,8\u00a0GB');
  assert.equal(formats({...resolve(storage), x: ['Jan', 'Feb']}, 'en').x('Jan'), 'Jan', 'text x values stay as they are');
  assert.match(formats(resolve(storage), 'ar-EG').value(4.8), /[٠-٩]/, 'the locale\'s digits');
});

test('chartHtml: a card chart has a caption, gridlines, a baseline, its marks, axis labels and a data table', () => {
  const html = chartHtml(storage);
  assert.match(html, /^<figure class="x3-chart" data-kind="area"><figcaption><strong>Storage<\/strong><span>Grew from 2.1 GB to 4.8 GB.<\/span><\/figcaption>/);
  assert.equal((html.match(/<line class="x3-chart-grid"/g) || []).length, 3);
  assert.equal((html.match(/<line class="x3-chart-axis"/g) || []).length, 1);
  assert.equal((html.match(/class="x3-chart-area"/g) || []).length, 2, 'the gap splits the area');
  assert.equal((html.match(/class="x3-chart-line"/g) || []).length, 2);
  assert.match(html, /<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">/);
  assert.match(html, /<div class="x3-chart-y" aria-hidden="true"><span>6 GB<\/span><span>4 GB<\/span><span>2 GB<\/span><span>0 GB<\/span><\/div>/);
  assert.match(html, /<span data-edge="start" style="inset-inline-start:0%">Nov 1<\/span><span style="inset-inline-start:50%">Nov 3<\/span><span data-edge="end" style="inset-inline-start:100%">Nov 5<\/span>/);
  assert.match(html, /<details class="x3-chart-data"><summary>Show data<\/summary><table><thead><tr><th scope="col"><\/th><th scope="col">Used<\/th><\/tr><\/thead>/);
  assert.match(html, /<tr><th scope="row">Nov 3<\/th><td>–<\/td><\/tr>/);
  assert.match(html, /<i class="x3-s1" aria-hidden="true" style="inset-inline-start:100%;inset-block-start:20%"><\/i>/, 'the last value carries the marker');
  assert.doesNotMatch(html, /x3-chart-pt|x3-chart-key/, 'no script points; one series has no key');
});

test('chartHtml: bars, three series with a key, at most six x labels; points only when asked', () => {
  const months = Array.from({length: 12}, (_, i) => Date.UTC(2026, i, 1));
  const bill = {kind: 'bar', label: 'Billing', x: months, xFormat: {month: 'short'}, y: {style: 'currency', currency: 'USD'},
    series: ['Compute', 'Storage', 'Egress'].map((label, j) => ({label, values: months.map((_, i) => 10 + i + j)}))};
  const html = chartHtml(bill, {points: true, tableLabel: 'Values'});
  assert.equal((html.match(/<rect class="x3-chart-bar"/g) || []).length, 36);
  assert.match(html, /<ul class="x3-chart-key"><li class="x3-s1"><i><\/i>Compute<\/li><li class="x3-s2"><i><\/i>Storage<\/li><li class="x3-s3"><i><\/i>Egress<\/li><\/ul>/);
  assert.equal((html.match(/<div class="x3-chart-x"[^]*?<\/div>/)[0].match(/<span/g) || []).length, 6);
  assert.equal((html.match(/class="x3-chart-pt" role="img"/g) || []).length, 12);
  assert.match(html, /tabindex="0" data-i="11" aria-label="Dec, Compute \$21\.00, Storage \$22\.00, Egress \$23\.00"/, 'the last point is the tab stop, named in words');
  assert.equal((html.match(/tabindex="0"/g) || []).length, 1);
  assert.match(html, /<summary>Values<\/summary>/);
  assert.doesNotMatch(html, /<i class="x3-s1" aria-hidden/, 'bars carry no end markers');
});

test('chartHtml: a sparkline is an inline image named by its label and summary; text is escaped; empty data says so', () => {
  const html = chartHtml({...storage, size: 'spark', kind: 'line', label: 'A <b>&', summary: '"up"'});
  assert.match(html, /^<span class="x3-chart x3-spark" data-kind="line" role="img" aria-label="A &#60;b&#62;&#38;\. &#34;up&#34;"><svg/);
  assert.doesNotMatch(html, /figure|table|x3-chart-y/);
  assert.equal(chartHtml({...storage, x: [], series: [], empty: 'No usage yet'}), '<figure class="x3-chart" data-kind="area"><figcaption><strong>Storage</strong><span>Grew from 2.1 GB to 4.8 GB.</span></figcaption><p>No usage yet</p></figure>');
  assert.match(chartHtml(storage, {still: true}), /^<figure class="x3-chart x3-chart-still"/);
});

test('ssr.chart is chartHtml with no script points; styleText({chart}) and head({chart}) carry the chart sheet', () => {
  assert.equal(ssr.chart(storage), chartHtml(storage));
  assert.equal(ssr.chart(storage, {locale: 'de', tableLabel: 'Daten anzeigen'}), chartHtml(storage, {locale: 'de', tableLabel: 'Daten anzeigen'}));
  assert.match(ssr.chart(storage, {locale: 'de'}), /<td>4,8\u00a0GB<\/td>/);
  assert.doesNotMatch(ssr.chart(storage), /tabindex/);
  assert.ok(!ssr.styleText().includes('.x3-chart'), 'not without the option');
  assert.ok(ssr.styleText({chart: true}).includes(chartCss()));
  assert.ok(ssr.head({chart: true}).includes(chartCss()));
});

test('the chart sheet: one x3.base block, no color-mix, reduced motion and forced colours handled, the plot left to right in every direction (D629)', () => {
  const css = chartCss();
  assert.match(css, /^@layer x3\.norm, x3\.tokens, x3\.base;@layer x3\.base\{/);
  assert.doesNotMatch(css, /color-mix/);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{[^@]*animation:x3-chart-in/);
  assert.equal((css.match(/animation:/g) || []).length, 1, 'the one animation sits under no-preference');
  assert.match(css, /@media \(forced-colors:active\)\{/);
  assert.doesNotMatch(css, /scale:-1/);
  assert.match(css, /\.x3-chart-body\)\{direction:ltr;/);
  assert.match(css, /\.x3-spark\)\{direction:ltr;/);
  for (const t of ['--x3-chart-1', '--x3-chart-2', '--x3-chart-3', '--x3-chart-grid', '--x3-chart-axis']) assert.ok(css.includes(`var(${t})`), t);
});

const CHART = ['--x3-chart-1', '--x3-chart-2', '--x3-chart-3', '--x3-chart-grid', '--x3-chart-axis'];
test('theme: every scheme and contrast level has the chart tokens, the series pass the graphic floor on every surface', () => {
  const seeds = [DEFAULT_SEEDS, {seeds: schemesFor('#c8581f')}, {seeds: schemesFor('#3b82f6')}, {seeds: schemesFor('#14b8a6')}, {seeds: {bg: '#101418', accent: '#7aa2f7'}}];
  for (const input of seeds) for (const contrastLevel of ['normal', 'more']) {
    const t = deriveTheme(input.seeds ? {...input, contrast: contrastLevel} : {seeds: input, contrast: contrastLevel});
    for (const one of t.light ? [t.light, t.dark] : [t]) {
      for (const k of CHART) assert.ok(one.tokens[k], `${k} in ${one.scheme} ${contrastLevel}`);
      assert.equal(one.css['--x3-chart-1'], 'var(--x3-accent-graphic)');
      assert.equal(one.css['--x3-chart-3'], 'var(--x3-fg-muted)');
      assert.equal(one.css['--x3-chart-grid'], 'var(--x3-line)');
      for (const n of ['chart-1', 'chart-2', 'chart-3', 'chart-axis']) {
        const p = one.report.pairs.find(x => x.name === n);
        assert.ok(p?.pass, `${n} ${p?.min} >= ${p?.floor} (${one.scheme} ${contrastLevel})`);
      }
      const floor = FLOORS[contrastLevel].graphic;
      for (const s of ['--x3-bg', '--x3-surface-3', '--x3-surface-float']) assert.ok(contrast(parseColor(one.tokens['--x3-chart-2']), parseColor(one.tokens[s])) >= floor);
    }
  }
});

test('theme: the second series keeps 60 degrees from the accent; themeCss and the baked default write the tokens, forced colours map them', () => {
  assert.equal(chartHue(275), 195);
  assert.equal(chartHue(200), 320);
  assert.equal(chartHue(150), 320);
  assert.equal(chartHue(40), 195);
  const css = themeCss(DEFAULT_SEEDS);
  for (const k of CHART) assert.match(css, new RegExp(`${k}:`));
  const teal = themeCss({seeds: schemesFor('#14b8a6')}, ':root', {diff: true});
  assert.match(teal, /--x3-chart-2:/, 'a teal accent moves the second series');
  assert.doesNotMatch(themeCss({seeds: schemesFor('#c8581f')}, ':root', {diff: true}), /--x3-chart/, 'a theme that keeps them leaves them out');
  assert.equal(FORCED['--x3-chart-1'], 'CanvasText');
  assert.equal(FORCED['--x3-chart-grid'], 'GrayText');
  assert.match(teal, /@media \(forced-colors:active\)\{:root\{[^}]*--x3-chart-2:CanvasText/);
  const core = tokensCss();
  for (const k of CHART) assert.ok(core.includes(`${k}:`), `core declares ${k}`);
  assert.match(core, /@media \(forced-colors:active\)\{:root\{[^}]*--x3-chart-axis:CanvasText/);
});

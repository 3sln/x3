// P5.113: small charts (@3sln/x3/chart). Rendering in the document and in a shadow root that adopts the chart sheet
// itself, forced colours, reduced motion, keyboard point focus with its readout, a fine pointer's hover (and none in
// touch mode), the text alternative, right-to-left text, and the same chart server-rendered with no script.
import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {norm, details, focus} from '../../src/core/sheets.js';
import {install as installCharts, chart, charts} from '../../src/compositions/chart/index.js';
import {ssr} from '../../src/ssr/index.js';
import {cell} from '../../src/internal/cells.js';

const DAY = 86400000, START = Date.UTC(2026, 10, 1);
const days = n => Array.from({length: n}, (_, i) => START + i * DAY);
const STORAGE = {kind: 'area', label: 'Storage', summary: 'Grew from 2 GB to 4.8 GB.', x: days(5), series: [{label: 'Used', values: [2, 2.6, 3.1, 4, 4.8]}],
  y: {style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1}};
const REQUESTS = {kind: 'line', label: 'Requests', x: days(4), y: {notation: 'compact'},
  series: [{label: 'API', values: [8000, 8400, 8100, 9000]}, {label: 'Web', values: [3000, 3100, null, 3300]}]};

const ui = install(document);
const charted = installCharts(ui);
const frames = (n = 2) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const media = o => executeServerCommand('media', o);
const mouse = (x, y) => executeServerCommand('mouse', {type: 'move', x: Math.round(x), y: Math.round(y)});
const cs = (el, p) => getComputedStyle(el).getPropertyValue(p);
/** The colour `value` (a token or a system colour) computes to here. */
const colour = (value, root = document.body) => { const p = document.createElement('i'); p.style.color = value; root.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };

const made = [];
/** A chart in a fixed box at the top left: `{el, c}`. */
function mount(spec, {width = 480, dir, lang, root = document.body, options} = {}) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:0;top:0;width:${width}px;background:Canvas`;
  if (dir) el.dir = dir;
  if (lang) el.lang = lang;
  root.append(el);
  const c = chart(el, spec, options);
  made.push({el, c});
  return {el, c, $: s => el.querySelector(s), $$: s => [...el.querySelectorAll(s)]};
}
const hosts = [];
afterEach(async () => {
  while (made.length) { const {el, c} = made.pop(); c.dispose(); el.remove(); }
  while (hosts.length) hosts.pop().remove();
  await media({forcedColors: 'none', reducedMotion: 'no-preference'});
  await mouse(799, 599);
});
after(() => charted.dispose());

describe('chart: rendering', () => {
  it('renders a card chart into the document: caption, plot, gridlines, axis labels, styled by the chart sheet', async () => {
    const {$, $$} = mount(STORAGE);
    expect($('figure.x3-chart figcaption strong').textContent).to.equal('Storage');
    expect($('figcaption span').textContent).to.equal('Grew from 2 GB to 4.8 GB.');
    expect(cs($('.x3-chart-body'), 'display')).to.equal('grid');
    const plot = $('.x3-chart-plot').getBoundingClientRect();
    expect(plot.height).to.be.within(100, 160, 'compact by default: an 8rem plot');
    expect(plot.width).to.be.above(380);
    expect($$('.x3-chart-grid').length + $$('.x3-chart-axis').length).to.equal(4);
    expect($$('.x3-chart-y span').map(s => s.textContent)).to.deep.equal(['6 GB', '4 GB', '2 GB', '0 GB']);
    expect(cs($('.x3-chart-line'), 'stroke')).to.equal(colour('var(--x3-chart-1)'));
    expect(cs($('.x3-chart-grid'), 'stroke')).to.equal(colour('var(--x3-chart-grid)'));
    expect(cs($('.x3-chart-line'), 'vector-effect')).to.equal('non-scaling-stroke');
  });

  it('adapts to an author-set size: the plot fills a taller figure', async () => {
    const {el, $} = mount(STORAGE);
    $('figure').style.blockSize = '320px';
    await frames();
    expect($('.x3-chart-plot').getBoundingClientRect().height).to.be.above(200);
    el.style.width = '300px';
    await frames();
    expect($('.x3-chart-plot').getBoundingClientRect().width).to.be.below(300);
  });

  it('renders in a shadow root that adopts the chart sheet itself, and not without it', async () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:480px';
    document.body.append(host);
    hosts.push(host);
    const root = host.attachShadow({mode: 'open'});
    const a = document.createElement('div'), b = document.createElement('div');
    root.append(a, b);
    root.adoptedStyleSheets = [norm(root), details(root), focus(root)];
    const bare = chart(b, STORAGE);
    expect(cs(b.querySelector('.x3-chart-body'), 'display')).to.equal('block', 'no chart sheet: no chart styles');
    root.adoptedStyleSheets = [norm(root), details(root), focus(root), charts(root)];
    const c = chart(a, REQUESTS);
    expect(charts(root)).to.equal(charts(document), 'one copy per document');
    expect(cs(a.querySelector('.x3-chart-body'), 'display')).to.equal('grid');
    const [one, two] = a.querySelectorAll('.x3-chart-line');
    expect(cs(one, 'stroke')).to.equal(colour('var(--x3-chart-1)', root));
    expect(cs(two, 'stroke')).to.equal(colour('var(--x3-chart-2)', root));
    expect(cs(two, 'stroke-dasharray')).to.not.equal('none', 'the second series is dashed');
    expect(a.querySelectorAll('.x3-chart-key li').length).to.equal(2);
    c.dispose(); bare.dispose();
  });

  it('follows its cells: a new value re-renders without the draw-in, and the spec itself may be a cell', async () => {
    const values = cell([1, 2, 3]), spec = cell({...STORAGE, x: days(3), series: [{label: 'Used', values}]});
    const {$, $$} = mount(spec);
    expect($('figure').classList.contains('x3-chart-still')).to.equal(false);
    values.setValue([1, 2, 9]);
    await frames();
    expect($$('td').map(t => t.textContent)).to.deep.equal(['1 GB', '2 GB', '9 GB']);
    expect($('figure').classList.contains('x3-chart-still')).to.equal(true, 'an update does not draw in again');
    spec.setValue({...STORAGE, label: 'Storage (7 days)'});
    await frames();
    expect($('figcaption strong').textContent).to.equal('Storage (7 days)');
  });

  it('a sparkline is an inline image, sized by the text around it, with no axes', async () => {
    const {$} = mount({...STORAGE, kind: 'line', size: 'spark'});
    const s = $('.x3-spark');
    expect(s.getAttribute('role')).to.equal('img');
    expect(s.getAttribute('aria-label')).to.equal('Storage. Grew from 2 GB to 4.8 GB.');
    expect(cs(s, 'display')).to.equal('inline-block');
    const r = s.getBoundingClientRect();
    expect(r.height).to.be.within(15, 25);
    expect($('.x3-chart-y, .x3-chart-pt, details')).to.equal(null);
  });
});

describe('chart: accessibility', () => {
  it('has a text alternative: the caption, then a data table revealed by a translated summary', async () => {
    const {$, $$} = mount(REQUESTS);
    const d = $('details.x3-chart-data');
    expect(d.open).to.equal(false);
    expect($('summary').textContent).to.equal('Show data');
    expect($('table').checkVisibility()).to.equal(false, 'closed');
    d.open = true;
    expect($('table').checkVisibility()).to.equal(true);
    expect($$('thead th').map(t => t.textContent)).to.deep.equal(['', 'API', 'Web']);
    expect($$('tbody tr').map(r => r.textContent)).to.deep.equal(['Nov 18K3K', 'Nov 28.4K3.1K', 'Nov 38.1K–', 'Nov 49K3.3K']);
    expect($('svg').getAttribute('aria-hidden')).to.equal('true');
    expect($('.x3-chart-y').getAttribute('aria-hidden')).to.equal('true');
    const de = mount(STORAGE, {lang: 'de'});
    await ui.i18n.ready();
    ui.i18n.refresh();
    expect(de.$('summary').textContent).to.equal('Daten anzeigen');
    expect(de.$('td').textContent).to.equal('2 GB');
  });

  it('keyboard: one tab stop on the latest point; arrows, Home and End move along x with a readout; Escape hides it', async () => {
    const before = document.createElement('button');
    before.textContent = 'before';
    document.body.prepend(before);
    hosts.push(before);
    const {$, $$} = mount(REQUESTS);
    expect($$('.x3-chart-pt').map(p => p.tabIndex)).to.deep.equal([-1, -1, -1, 0]);
    expect($('.x3-chart-pts').getAttribute('role')).to.equal('group');
    before.focus();
    await sendKeys({press: 'Tab'});
    const last = $('.x3-chart-pt[data-i="3"]');
    expect(document.activeElement).to.equal(last);
    expect(last.getAttribute('aria-label')).to.equal('Nov 4, API 9K, Web 3.3K');
    const box = $('.x3-chart-readout');
    expect(box.matches(':popover-open')).to.equal(true);
    expect(box.getAttribute('aria-hidden')).to.equal('true');
    expect(box.textContent).to.equal('Nov 49K API3.3K Web');
    expect(cs(last, 'outline-style')).to.equal('solid', 'a focus ring');
    const b = box.getBoundingClientRect(), p = last.getBoundingClientRect();
    expect(b.bottom).to.be.at.most(p.bottom, 'the readout sits above the point');
    await sendKeys({press: 'ArrowLeft'});
    expect(document.activeElement.dataset.i).to.equal('2');
    expect(box.textContent).to.equal('Nov 38.1K API– Web');
    expect($$('.x3-chart-pt').map(x => x.tabIndex)).to.deep.equal([-1, -1, 0, -1], 'roving');
    await sendKeys({press: 'Home'});
    expect(document.activeElement.dataset.i).to.equal('0');
    await sendKeys({press: 'ArrowLeft'});
    expect(document.activeElement.dataset.i).to.equal('0', 'stops at the end');
    await sendKeys({press: 'End'});
    expect(document.activeElement.dataset.i).to.equal('3');
    await sendKeys({press: 'Escape'});
    expect(box.matches(':popover-open')).to.equal(false);
    expect(document.activeElement.dataset.i).to.equal('3', 'focus stays');
    await sendKeys({press: 'Shift+Tab'});
    expect(document.activeElement).to.equal(before);
  });

  it('hover: a fine pointer shows the nearest point; leaving hides it; touch mode never does', async () => {
    const {$} = mount(STORAGE);
    const plot = $('.x3-chart-plot').getBoundingClientRect();
    expect(matchMedia('(hover:hover) and (pointer:fine)').matches).to.equal(true, 'the suite has a mouse');
    await mouse(plot.left + plot.width * 0.26, plot.top + plot.height / 2);
    await frames();
    expect($('.x3-chart-pt[data-on]')?.dataset.i).to.equal('1');
    expect($('.x3-chart-readout').matches(':popover-open')).to.equal(true);
    expect($('.x3-chart-readout').textContent).to.equal('Nov 22.6 GB');
    await mouse(plot.right - 2, plot.top + 4);
    expect($('.x3-chart-pt[data-on]').dataset.i).to.equal('4');
    await mouse(plot.left + 2, plot.bottom + 200);
    await frames();
    expect($('.x3-chart-pt[data-on]')).to.equal(null);
    expect($('.x3-chart-readout').matches(':popover-open')).to.equal(false);
    document.documentElement.dataset.x3Input = 'touch';
    try {
      await mouse(plot.left + plot.width / 2, plot.top + plot.height / 2);
      await frames();
      expect($('.x3-chart-pt[data-on]')).to.equal(null, 'touch mode: no hover');
    } finally { delete document.documentElement.dataset.x3Input; }
  });

  it('reduced motion: nothing animates; with motion allowed the first render draws in', async () => {
    const moving = mount(STORAGE);
    expect(moving.$('figure').getAnimations({subtree: true}).length).to.be.above(0);
    await media({reducedMotion: 'reduce'});
    const still = mount(STORAGE);
    expect(still.$('figure').getAnimations({subtree: true}).length).to.equal(0);
  });

  it('forced colours: series and lines in system colours, series told apart by dashes and markers', async () => {
    await media({forcedColors: 'active'});
    const {$, $$} = mount(REQUESTS);
    const [one, two] = $$('.x3-chart-line');
    const text = colour('CanvasText'), grey = colour('GrayText');
    expect(cs(one, 'stroke')).to.equal(text);
    expect(cs(two, 'stroke')).to.equal(text);
    expect(cs($('.x3-chart-grid'), 'stroke')).to.equal(grey);
    expect(cs(one, 'stroke-dasharray')).to.equal('none');
    expect(cs(two, 'stroke-dasharray')).to.not.equal('none');
    const [m1, m2] = $$('.x3-chart-plot > i');
    expect(getComputedStyle(m1, '::before').borderTopLeftRadius).to.equal('50%');
    expect(getComputedStyle(m2, '::before').borderTopLeftRadius).to.equal('1px', 'a square');
    expect(getComputedStyle(m1, '::before').backgroundColor).to.equal(text);
    const area = mount(STORAGE);
    expect(cs(area.$('.x3-chart-area'), 'fill')).to.equal('none');
  });

  it('right-to-left: time still runs left to right (latest at the right), the text is right-to-left, and the arrows move as drawn', async () => {
    const {$, $$} = mount(STORAGE, {dir: 'rtl'});
    expect(cs($('svg'), 'scale')).to.equal('none');
    expect(cs($('figcaption'), 'direction')).to.equal('rtl', 'the caption reads right to left');
    expect(cs($('.x3-chart-data'), 'direction')).to.equal('rtl', 'the data table reads right to left');
    const [first, , last] = $$('.x3-chart-x span').map(s => s.getBoundingClientRect());
    expect(last.left).to.be.above(first.left);
    const pts = $$('.x3-chart-pt').map(p => p.getBoundingClientRect().left);
    expect(pts[4]).to.be.above(pts[0]);
    const y = $('.x3-chart-y').getBoundingClientRect(), plot = $('.x3-chart-plot').getBoundingClientRect();
    expect(y.right).to.be.at.most(plot.left + 1, 'the y labels on the left');
    const end = $('.x3-chart-plot > i').getBoundingClientRect();
    expect(Math.abs(end.left - plot.right)).to.be.below(2, 'the latest marker at the right edge');
    $('.x3-chart-pt[data-i="3"]').focus();
    await sendKeys({press: 'ArrowRight'});
    expect(document.activeElement.dataset.i).to.equal('4', 'right goes forward in time');
    await sendKeys({press: 'ArrowLeft'});
    expect(document.activeElement.dataset.i).to.equal('3');
  });
});

describe('chart: server-rendered, no script', () => {
  async function page(body, {dir = 'ltr', head = ssr.head({chart: true})} = {}) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:500px;border:0';
    f.srcdoc = `<!doctype html><html lang="en" dir="${dir}"><head>${head}</head><body>${body}</body></html>`;
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    document.body.append(f);
    hosts.push(f);
    await loaded;
    return f.contentDocument;
  }
  it('ssr.chart with head({chart: true}) draws the same chart with no script', async () => {
    const doc = await page(ssr.chart(REQUESTS) + ssr.chart({...STORAGE, size: 'spark', kind: 'line'}));
    expect(doc.scripts.length).to.equal(0);
    const w = doc.defaultView, $ = s => doc.querySelector(s);
    expect(w.getComputedStyle($('.x3-chart-body')).display).to.equal('grid');
    expect($('.x3-chart-plot').getBoundingClientRect().height).to.be.above(100);
    const probe = doc.createElement('i');
    probe.style.color = 'var(--x3-chart-2)';
    doc.body.append(probe);
    expect(w.getComputedStyle(doc.querySelectorAll('.x3-chart-line')[1]).stroke).to.equal(w.getComputedStyle(probe).color);
    expect($('details summary').textContent).to.equal('Show data');
    expect(doc.querySelectorAll('tbody tr').length).to.equal(4);
    expect($('.x3-chart-pt')).to.equal(null, 'no points without script');
    expect(w.getComputedStyle($('.x3-spark')).display).to.equal('inline-block');
    // the client renders the same markup over it, adding only the points and the readout
    const el = doc.createElement('div');
    el.innerHTML = ssr.chart(REQUESTS);
    const c = chart(el, REQUESTS);
    // (the client sets the places through the CSSOM, which writes them with spaces)
    const strip = h => h.replace(/ style="([^"]*)"/g, (_, s) => ` style="${s.replace(/([:;]) /g, '$1').replace(/;$/, '')}"`).replace(/<div class="x3-chart-pts"[^]*?<\/div>|<div class="x3-chart-readout"[^>]*><\/div>/g, '');
    expect(strip(el.innerHTML)).to.equal(ssr.chart(REQUESTS).replace(/<(line|rect|path)([^>]*)\/>/g, '<$1$2></$1>'));
    c.dispose();
  });
  it('without head({chart: true}) the classes do nothing', async () => {
    const doc = await page(ssr.chart(STORAGE), {head: ssr.head()});
    expect(doc.defaultView.getComputedStyle(doc.querySelector('.x3-chart-body')).display).to.equal('block');
  });
  it('right-to-left with no script: time still runs left to right', async () => {
    const doc = await page(ssr.chart(STORAGE), {dir: 'rtl'});
    const [first, , last] = [...doc.querySelectorAll('.x3-chart-x span')].map(s => s.getBoundingClientRect());
    expect(last.left).to.be.above(first.left);
    expect(doc.defaultView.getComputedStyle(doc.querySelector('svg')).scale).to.equal('none');
    expect(doc.defaultView.getComputedStyle(doc.querySelector('figcaption')).direction).to.equal('rtl');
  });
});

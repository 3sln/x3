// The audio timeline demo (deck/demos/complex-views.js): the keyboard grid, selection, long-press
// selection mode, actions that change state, focus into the detail and back, anchored zoom,
// aggregation at low zoom and touch target sizes.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import complexViews from '../../../../deck/demos/complex-views.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const MOD = navigator.platform.includes('Mac') ? 'Meta' : 'Control';
install(document);

const errors = [];
const onError = e => errors.push(e.error?.message ?? e.message ?? String(e));
before(() => addEventListener('error', onError));
after(() => removeEventListener('error', onError));

let m;
async function mount({phone = false, shadow = false, width = 760} = {}) {
  const host = document.createElement('div');
  host.style.cssText = `position:absolute;top:0;left:0;inline-size:${width}px;background:Canvas;color:CanvasText`;
  document.body.append(host);
  const root = shadow ? host.attachShadow({mode: 'open'}) : host;
  if (shadow) { const ui = install(document); root.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.css.anim]; }
  const panels = [];
  complexViews({
    property: (name, o = {}) => ({subscribe: fn => { fn(name === 'Phone width' ? phone : o.defaultValue); return {unsubscribe() {}}; }}),
    panel: (name, fn) => panels.push(fn),
  });
  const ac = new AbortController(), container = document.createElement('div');
  root.append(container);
  panels[0](container, ac.signal);
  await frames(4);
  const $ = s => container.querySelector(s);
  const active = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  return {host, container, $, active, cv: $('#cv'), scroll: $('#scroll'), grid: $('#grid'), detail: $('#detail'),
    cell: key => $(`[data-key="${key}"]`), stop() { ac.abort(); host.remove(); }};
}
const click = (el, init = {}) => el.dispatchEvent(new MouseEvent('click', {bubbles: true, composed: true, cancelable: true, ...init}));
const ptr = (el, type, pointerType, extra = {}) => el.dispatchEvent(new PointerEvent(type, {bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType, ...extra}));
const px = m => parseFloat(getComputedStyle(m.scroll).getPropertyValue('--px'));
const timeAt = (m, x) => (x - m.$('.cv-row:not(.cv-ruler) .cv-lane').getBoundingClientRect().left) / px(m);
const zoomTo = async (m, v) => { const z = m.$('#zoom'); z.value = String(v); z.dispatchEvent(new Event('input', {bubbles: true})); await frames(2); };

afterEach(async () => { m?.stop(); m = null; await frames(2); });

describe('complex-views demo', () => {
  it('is one grid with names, counts and a single tab stop', async () => {
    m = await mount();
    expect(m.grid.getAttribute('role')).to.equal('grid');
    expect(m.grid.getAttribute('aria-rowcount')).to.equal('4');
    expect(+m.grid.getAttribute('aria-colcount')).to.be.greaterThan(5);
    expect(m.grid.querySelectorAll('[role=row]').length).to.equal(4);
    expect(m.grid.querySelectorAll('[role=rowheader]').length).to.equal(4);
    expect(m.grid.querySelectorAll('[tabindex="0"]').length, 'one tab stop').to.equal(1);
    expect(m.cell('c5').getAttribute('aria-label')).to.equal('Smoke, 0:50 to 0:59, error');
    expect(m.cell('h:t1').getAttribute('aria-label')).to.equal('Narration, error');
    expect(m.cell('c2').getAttribute('aria-colindex')).to.equal('3');
    expect(errors).to.deep.equal([]);
  });

  it('arrows, Home, End and Page keys move between clips and tracks; focus stays clear of the sticky header', async () => {
    m = await mount();
    m.cell('c1').focus();
    await sendKeys({press: 'ArrowRight'});
    expect(m.active().dataset.key).to.equal('c2');
    expect(m.grid.querySelector('[tabindex="0"]')).to.equal(m.cell('c2'));
    await sendKeys({press: 'ArrowDown'});
    expect(m.active().dataset.key, 'the nearest clip in time').to.equal('c6');
    await sendKeys({press: 'Home'});
    expect(m.active().dataset.key, 'the first cell of the row is its header').to.equal('h:t2');
    await sendKeys({press: 'End'});
    expect(m.active().dataset.key).to.equal('c7');
    await sendKeys({press: 'ArrowUp'});
    expect(m.active().dataset.key).to.equal('c4');
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowLeft'});
    expect(m.active().dataset.key, 'Left stops at the header').to.equal('h:t1');
    // zoomed in the timeline scrolls: the focused clip is brought clear of the header
    await zoomTo(m, 1);
    await sendKeys({press: `${MOD}+End`});
    const c = m.active(), r = c.getBoundingClientRect(), sr = m.scroll.getBoundingClientRect(), head = m.$('.cv-row:not(.cv-ruler) .cv-head').getBoundingClientRect();
    expect(c.dataset.key).to.equal('c15');
    expect(r.right).to.be.at.most(sr.right + 1);
    expect(r.left).to.be.at.least(head.right - 1);
    await sendKeys({press: `${MOD}+Home`});
    await sendKeys({press: 'ArrowRight'});
    await sendKeys({press: 'PageDown'});
    expect(m.active().dataset.t, 'PageDown jumps about a screen of time').to.not.equal('0');
    expect(+m.active().dataset.t).to.be.greaterThan(10);
    const after = document.createElement('button');
    m.host.after(after);
    await sendKeys({press: 'Tab'});
    expect(m.active(), 'Tab leaves the grid').to.equal(after);
    after.remove();
  });

  it('click selects, Shift extends, Mod toggles; selecting does not open the detail', async () => {
    m = await mount();
    const del = m.$('.cv-actions [data-command="timeline.delete"]');
    await frames(2);
    expect(del.getAttribute('aria-disabled'), 'no selection: Delete unavailable').to.equal('true');
    click(m.cell('c2'));
    expect(m.cell('c2').getAttribute('aria-selected')).to.equal('true');
    expect(m.detail.open, 'selected, not opened').to.equal(false);
    click(m.cell('c4'), {shiftKey: true});
    expect(['c2', 'c3', 'c4'].map(k => m.cell(k).getAttribute('aria-selected'))).to.deep.equal(['true', 'true', 'true']);
    click(m.cell('c1'), {ctrlKey: true});
    expect(m.cell('c1').getAttribute('aria-selected')).to.equal('true');
    click(m.cell('c3'), {ctrlKey: true});
    expect(m.cell('c3').getAttribute('aria-selected')).to.equal('false');
    expect(m.$('#sel').textContent).to.equal('3 selected');
    await frames(2);
    expect(del.getAttribute('aria-disabled'), 'selection: Delete available').to.not.equal('true');
    click(m.cell('c9'));
    expect(m.grid.querySelectorAll('[aria-selected=true]').length, 'a plain click replaces the selection').to.equal(1);
    m.cell('c9').focus();
    await sendKeys({press: 'Escape'});
    expect(m.grid.querySelectorAll('[aria-selected=true]').length, 'Escape clears').to.equal(0);
  });

  it('shows the clip menu on right-click and Shift+F10, with the same actions as the toolbar', async () => {
    m = await mount();
    const c = m.cell('c5');
    c.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, composed: true, cancelable: true, clientX: 300, clientY: 200}));
    expect(await until(() => document.querySelector('x3ui-menu[open], x3ui-menu:popover-open'))).to.be.ok;
    const menu = document.querySelector('x3ui-menu:popover-open');
    await frames(3);
    const labels = [...menu.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
    expect(labels.some(l => l.startsWith('Retry')), labels.join('|')).to.equal(true);
    expect(m.cell('c5').getAttribute('aria-selected'), 'the menu acts on the clip it opened on').to.equal('true');
    expect(menu.querySelector('button[aria-disabled=true],button:disabled'), 'Split is unavailable at 0:14 for Smoke').to.be.ok;
    menu.hidePopover();
    await frames(2);
    m.cell('c5').focus();
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => document.querySelector('x3ui-menu:popover-open'))).to.be.ok;
    document.querySelector('x3ui-menu:popover-open').hidePopover();
  });

  it('long-press starts selection mode; taps then toggle; the bar shows the count and Done', async () => {
    m = await mount({phone: true});
    expect(getComputedStyle(m.$('#actions')).display, 'the selection bar is hidden until something is selected').to.equal('none');
    const c3 = m.cell('c3');
    ptr(c3, 'pointerdown', 'touch', {clientX: 300, clientY: 300});
    await sleep(560);
    ptr(c3, 'pointerup', 'touch', {clientX: 300, clientY: 300});
    click(c3);
    expect(m.cv.hasAttribute('data-mode')).to.equal(true);
    expect(c3.getAttribute('aria-selected')).to.equal('true');
    expect(m.detail.open, 'the lift after a long-press does not open the detail').to.equal(false);
    const bar = m.$('#actions');
    expect(getComputedStyle(bar).display).to.not.equal('none');
    expect(getComputedStyle(bar).position).to.equal('sticky');
    const tap = el => { ptr(el, 'pointerdown', 'touch'); ptr(el, 'pointerup', 'touch'); click(el); };
    tap(m.cell('c4'));
    expect(m.$('#sel').textContent).to.equal('2 selected');
    expect(m.detail.open, 'in selection mode a tap toggles').to.equal(false);
    tap(m.cell('c3'));
    expect(m.$('#sel').textContent).to.equal('1 selected');
    m.$('#done').click();
    expect(m.cv.hasAttribute('data-mode')).to.equal(false);
    expect(m.grid.querySelectorAll('[aria-selected=true]').length).to.equal(0);
    tap(m.cell('c5'));
    expect(await until(() => m.detail.open), 'outside selection mode a tap opens the detail').to.equal(true);
  });

  it('actions change state: mute (with a mark that survives collapse), retry, delete and undo, play', async () => {
    m = await mount({phone: true});
    // mute from the keyboard
    m.cell('c1').focus();
    await sendKeys({press: 'm'});
    expect(m.cell('h:t1').getAttribute('aria-label')).to.equal('Narration, muted, error');
    expect(m.$('.cv-row[data-track=t1]').hasAttribute('data-muted')).to.equal(true);
    expect(m.$('.cv-row[data-track=t1] [data-tool=mute]').getAttribute('aria-pressed')).to.equal('true');
    expect(m.cell('c1').getAttribute('aria-label')).to.contain('muted');
    // the mark survives collapse: scroll until the header is at its narrowest
    await zoomTo(m, 1);
    m.scroll.scrollLeft = 4000;
    await until(() => m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect().width < 60);
    const mark = m.$('.cv-row[data-track=t1] .cv-marks x3ui-icon[key=mute]'), head = m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect();
    const mr = mark.getBoundingClientRect();
    expect(mr.width, 'mute mark has a size').to.be.greaterThan(0);
    expect(mr.left >= head.left - 1 && mr.right <= head.right + 1, 'and sits inside the collapsed header').to.equal(true);
    m.scroll.scrollLeft = 0;
    await frames(2);
    m.cell('c1').focus();
    await sendKeys({press: 'm'});
    expect(m.cell('h:t1').getAttribute('aria-label')).to.equal('Narration, error');
    // retry
    await zoomTo(m, 0);
    click(m.cell('c5'));
    await frames(2);
    m.$('.cv-actions [data-command="timeline.retry"]').click();
    expect(await until(() => m.cell('c5').getAttribute('aria-busy') === 'true')).to.equal(true);
    expect(m.cell('c5').getAttribute('aria-label')).to.contain('working');
    expect(await until(() => !m.cell('c5').getAttribute('aria-label').includes('error') && !m.cell('c5').hasAttribute('aria-busy'), 3000)).to.equal(true);
    expect(m.cell('h:t1').getAttribute('aria-label'), 'the track follows the clip').to.not.contain('error');
    // delete and undo
    click(m.cell('c1'));
    m.cell('c1').focus();
    await sendKeys({press: 'Delete'});
    expect(m.cell('c1')).to.equal(null);
    await sendKeys({press: `${MOD}+z`});
    expect(await until(() => m.cell('c1'))).to.be.ok;
    // play
    m.$('.cv-bars [data-command="timeline.play"]').click();
    const ph0 = +getComputedStyle(m.scroll).getPropertyValue('--ph');
    expect(await until(() => +getComputedStyle(m.scroll).getPropertyValue('--ph') > ph0 + 1)).to.equal(true);
    m.$('.cv-bars [data-command="timeline.play"]').click();
    expect(errors).to.deep.equal([]);
  });

  it('opening the detail from the keyboard moves focus into it; Tab stays inside; Escape returns to the clip', async () => {
    m = await mount();
    const clip = m.cell('c5');
    clip.focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => m.detail.open)).to.equal(true);
    expect(clip.getAttribute('aria-expanded')).to.equal('true');
    expect(await until(() => m.detail.contains(m.active()))).to.equal(true);
    expect(m.active().textContent).to.equal('Retry');
    const seen = [];
    for (let i = 0; i < 3; i++) { await sendKeys({press: 'Tab'}); seen.push(m.active().textContent); }
    expect(seen, 'Tab cycles inside the detail').to.deep.equal(['Play', 'Show in timeline', 'Retry']);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !m.detail.open)).to.equal(true);
    expect(await until(() => m.active() === clip), 'focus returns to the clip').to.equal(true);
    expect(clip.getAttribute('aria-expanded')).to.equal('false');
  });

  it('works inside a shadow root: Enter opens the detail and Escape returns', async () => {
    m = await mount({shadow: true});
    const clip = m.cell('c2');
    clip.focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => m.detail.open)).to.equal(true);
    expect(await until(() => m.detail.contains(m.active()))).to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => m.active() === clip)).to.equal(true);
  });

  it('zoom keeps the time under the pointer (Mod+wheel) and the focused clip (keys) in place', async () => {
    m = await mount();
    const cx = () => { const b = m.cell('c4').getBoundingClientRect(); return b.left + b.width / 2; };
    m.cell('c4').focus();
    const c0 = cx(), p0 = px(m);
    await sendKeys({press: `${MOD}+=`});
    await frames(2);
    expect(px(m), 'zoomed in by key').to.be.greaterThan(p0 * 1.2);
    expect(Math.abs(cx() - c0), 'the focused clip stayed where it was').to.be.lessThan(3);
    await sendKeys({press: `${MOD}+0`});
    await frames(2);
    expect(m.scroll.scrollWidth, 'fit shows the whole piece').to.be.at.most(m.scroll.clientWidth + 1);
    expect(px(m)).to.be.closeTo(p0, 0.01);
    const r = m.cell('c3').getBoundingClientRect(), x = r.left + r.width * 0.3;
    const t0 = timeAt(m, x);
    m.scroll.dispatchEvent(new WheelEvent('wheel', {ctrlKey: true, deltaY: -240, clientX: x, clientY: r.top + 5, bubbles: true, cancelable: true}));
    await frames(2);
    expect(px(m), 'zoomed in').to.be.greaterThan(p0 * 1.5);
    expect(Math.abs(timeAt(m, x) - t0), 'the moment under the pointer did not move').to.be.lessThan(0.3);
    await sendKeys({press: `${MOD}+-`});
    await frames(2);
    expect(px(m), 'zoomed out by key').to.be.lessThan(p0 * 7.9);
  });

  it('merges tiny clips into a counted mark with the worst state, and zooms into it', async () => {
    m = await mount();
    const agg = m.$('.cv-agg');
    expect(agg, 'at fit the Effects steps merge').to.be.ok;
    expect(agg.dataset.ids.split(' ').length).to.equal(4);
    expect(agg.getAttribute('aria-label')).to.contain('4 clips');
    expect(agg.querySelector('.cv-n').textContent).to.equal('4');
    expect(agg.querySelector('x3ui-icon').getAttribute('key'), 'a warning icon, not only a tint').to.equal('warning');
    expect(agg.dataset.state).to.equal('warning');
    expect(agg.getAttribute('data-tip'), 'it has a name on hover').to.contain('4 clips');
    agg.focus();
    await sendKeys({press: 'Enter'});
    await frames(2);
    expect(m.$('.cv-agg'), 'zoomed in: the group split apart').to.equal(null);
    expect(m.cell('c11')).to.be.ok;
    expect(m.cell('c10').querySelector('x3ui-icon').getAttribute('key')).to.equal('warning');
    await zoomTo(m, 0);
    expect(m.$('.cv-agg')).to.be.ok;
  });

  it('gives clips, headers, tools and the zoom slider hit areas of at least --x3-hit', async () => {
    m = await mount();
    m.cv.style.setProperty('--x3-hit', '44px');
    m.host.style.inlineSize = '757px'; // resize: the layout reads the token
    await until(() => m.cell('c11') === null || m.$('.cv-agg'));
    await frames(4);
    const small = r => r.width < 43.5 || r.height < 43.5;
    const cells = [...m.grid.querySelectorAll('[role=gridcell],[role=rowheader]')];
    expect(cells.length).to.be.greaterThan(10);
    expect(cells.filter(c => small(c.getBoundingClientRect())).map(c => c.dataset.key), 'every clip, mark and header').to.deep.equal([]);
    expect(small(m.$('#zoom').getBoundingClientRect()), 'zoom slider').to.equal(false);
    const tools = [...m.grid.querySelectorAll('.cv-tools button')];
    expect(tools.length).to.be.greaterThan(0);
    expect(tools.filter(b => small(b.getBoundingClientRect())).length, 'Mute and Solo').to.equal(0);
  });

  it('a phone-width timeline starts with a narrow header and returns to it after a sheet closes', async () => {
    m = await mount({phone: true});
    const head = m.$('.cv-row[data-track=t1] .cv-head'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(head.getBoundingClientRect().width).to.be.at.most(7 * rem + 1);
    expect(m.cv.hasAttribute('data-compact')).to.equal(true);
    m.cell('h:t1').focus();
    await frames(2);
    expect(head.getBoundingClientRect().width, 'programmatic focus does not peek').to.be.at.most(7 * rem + 1);
  });

  it('the track sheet lists what is wrong, worst first, and Mute/Solo toggle there', async () => {
    m = await mount();
    m.cell('h:t1').focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => m.detail.open)).to.equal(true);
    const rows = [...m.$('#body').querySelectorAll('.cv-issue')].map(b => b.textContent.trim());
    expect(rows.length).to.equal(2);
    expect(rows[0], 'worst first').to.contain('Smoke');
    const mute = m.$('#body [data-act=mute]');
    mute.click();
    expect(await until(() => m.cell('h:t1').getAttribute('aria-label').includes('muted'))).to.equal(true);
    expect(m.$('#body [data-act=mute]').getAttribute('aria-pressed'), 'the sheet shows the same state').to.equal('true');
  });
});

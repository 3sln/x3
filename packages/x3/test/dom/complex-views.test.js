// The audio timeline demo (deck/demos/complex-views.js): the keyboard grid, selection, long-press
// selection mode, actions that change state, focus into the detail and back, anchored zoom,
// aggregation at low zoom and touch target sizes.
import {expect} from 'chai';
import {sendKeys, sendMouse, setViewport} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import complexViews from '../../../../deck/demos/complex-views.js';
import * as x3css from '../../src/core/sheets.js';
import {anim} from '../../src/core/motion.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const MOD = navigator.platform.includes('Mac') ? 'Meta' : 'Control';

const errors = [];
const onError = e => errors.push(e.error?.message ?? e.message ?? String(e));
before(() => addEventListener('error', onError));
after(() => removeEventListener('error', onError));

let m;
async function mount({phone = false, shadow = false, width = 760} = {}) {
  // the real pointer parks where the last test left it: over the new timeline it would hover a header or clip, whose
  // tooltip opens 550 ms later and takes the next Escape first (as it should), so a slow run would close the tooltip, not the detail
  await sendMouse({type: 'move', position: [innerWidth - 1, innerHeight - 1]});
  const host = document.createElement('div');
  host.style.cssText = `position:absolute;top:0;left:0;inline-size:${width}px;background:Canvas;color:CanvasText`;
  document.body.append(host);
  const root = shadow ? host.attachShadow({mode: 'open'}) : host;
  if (shadow) { const ui = install(document); root.adoptedStyleSheets = [...x3css.SHEETS.map(s => s(ui.doc)), anim(ui.doc)]; } // a demo panel: every core sheet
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
  const detail = $('#detail'), sheet = $('#sheet');
  return {host, container, $, active, cv: $('#cv'), scroll: $('#scroll'), grid: $('#grid'), detail, sheet,
    isOpen: () => detail.open || !!sheet?.open, panel: () => (sheet?.open ? sheet : detail), hide() { detail.hide(); sheet?.close(); },
    cell: key => $(`[data-key="${key}"]`), stop() { ac.abort(); host.remove(); }};
}
const tipOpen = () => document.querySelector('x3-tooltip:popover-open');
const keydown = (el, key, modifiers) => el.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, composed: true, cancelable: true, ...modifiers}));
const escape = el => keydown(el, 'Escape');
const click = (el, init = {}) => el.dispatchEvent(new MouseEvent('click', {bubbles: true, composed: true, cancelable: true, ...init}));
const ptr = (el, type, pointerType, extra = {}) => el.dispatchEvent(new PointerEvent(type, {bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType, ...extra}));
const px = m => parseFloat(getComputedStyle(m.scroll).getPropertyValue('--px'));
const timeAt = (m, x) => (x - m.$('.cv-row:not(.cv-ruler) .cv-lane').getBoundingClientRect().left) / px(m);
const zoomTo = async (m, v) => { const z = m.$('#zoom'); z.value = String(v); z.dispatchEvent(new Event('input', {bubbles: true})); await frames(2); };

afterEach(async () => { if (m) { m.active()?.blur(); m.stop(); m = null; } await frames(2); });

describe('complex-views demo', () => {
  it('is one grid with names, counts and a single tab stop', async () => {
    m = await mount();
    expect(m.grid.getAttribute('role')).to.equal('grid');
    expect(m.grid.getAttribute('aria-rowcount')).to.equal('4');
    expect(m.grid.hasAttribute('aria-colcount'), 'tracks have different lengths: no shared columns').to.equal(false);
    expect(m.grid.querySelector('[aria-colindex]')).to.equal(null);
    expect(m.grid.hasAttribute('aria-multiselectable')).to.equal(true);
    expect(m.grid.querySelector('[role=rowheader] button'), 'no controls inside a header cell').to.equal(null);
    expect(m.grid.querySelector('.cv-tools').getAttribute('aria-hidden')).to.equal('true');
    expect(m.grid.querySelectorAll('[role=row]').length).to.equal(4);
    expect(m.grid.querySelectorAll('[role=rowheader]').length).to.equal(4);
    expect(m.grid.querySelectorAll('[tabindex="0"]').length, 'one tab stop').to.equal(1);
    expect(m.cell('c5').getAttribute('aria-label')).to.equal('Smoke, 0:50 to 0:59, error');
    expect(m.cell('h:t1').getAttribute('aria-label')).to.equal('Narration, error');
    expect(errors).to.deep.equal([]);
  });

  it('arrows, Home and End move between clips and tracks', async () => {
    m = await mount();
    m.cell('c1').focus();
    const steps = [
      ['ArrowRight', 'c2'], ['ArrowDown', 'c6'], ['Home', 'h:t2'], ['End', 'c7'], ['ArrowUp', 'c4'],
      ['ArrowLeft', 'c3'], ['ArrowLeft', 'c2'], ['ArrowLeft', 'c1'], ['ArrowLeft', 'h:t1'], ['ArrowLeft', 'h:t1'],
    ];
    for (const [key, cell] of steps) {
      keydown(m.active(), key);
      expect(m.active()?.dataset.key, key).to.equal(cell);
      expect(m.grid.querySelector('[tabindex="0"]')?.dataset.key, `${key} tab stop`).to.equal(cell);
    }
  });

  it('modified Home and End and Page keys keep the focused clip clear of the sticky header', async () => {
    m = await mount();
    await zoomTo(m, 1);
    m.cell('c1').focus();
    const mod = MOD === 'Meta' ? {metaKey: true} : {ctrlKey: true};
    keydown(m.active(), 'End', mod);
    const c = m.active(), r = c.getBoundingClientRect(), sr = m.scroll.getBoundingClientRect(), head = m.$('.cv-row:not(.cv-ruler) .cv-head').getBoundingClientRect();
    expect(c.dataset.key).to.equal('c15');
    expect(r.right).to.be.at.most(sr.right + 1);
    expect(r.left).to.be.at.least(head.right - 1);
    keydown(m.active(), 'Home', mod);
    expect(m.active().dataset.key).to.equal('h:t1');
    keydown(m.active(), 'ArrowRight');
    keydown(m.active(), 'PageDown');
    expect(m.active().dataset.t, 'PageDown jumps about a screen of time').to.not.equal('0');
    expect(+m.active().dataset.t).to.be.greaterThan(10);
  });

  it('one native Tab leaves the timeline grid', async () => {
    m = await mount();
    m.cell('c1').focus();
    const after = document.createElement('button');
    m.host.after(after);
    try {
      await sendKeys({press: 'Tab'});
      expect(m.active(), 'Tab leaves the grid').to.equal(after);
    } finally { after.remove(); }
  });

  it('click selects, Shift extends, Mod toggles; selecting does not open the detail', async () => {
    m = await mount();
    const del = m.$('.cv-actions [data-command="timeline.delete"]');
    await frames(2);
    expect(del.checkVisibility(), 'no selection: the selection actions are not shown').to.equal(false);
    expect(m.$('#sel').textContent, 'and there is no "Nothing selected"').to.equal('');
    click(m.cell('c2'));
    expect(m.cell('c2').getAttribute('aria-selected')).to.equal('true');
    expect(m.isOpen(), 'selected, not opened').to.equal(false);
    click(m.cell('c4'), {shiftKey: true});
    expect(['c2', 'c3', 'c4'].map(k => m.cell(k).getAttribute('aria-selected'))).to.deep.equal(['true', 'true', 'true']);
    click(m.cell('c1'), {ctrlKey: true});
    expect(m.cell('c1').getAttribute('aria-selected')).to.equal('true');
    click(m.cell('c3'), {ctrlKey: true});
    expect(m.cell('c3').getAttribute('aria-selected')).to.equal('false');
    expect(m.$('#sel').textContent).to.equal('3 selected');
    await frames(2);
    expect(del.checkVisibility(), 'selection: Delete is there').to.equal(true);
    expect(del.getAttribute('aria-disabled'), 'selection: Delete available').to.not.equal('true');
    click(m.cell('c9'));
    expect(m.grid.querySelectorAll('[aria-selected=true]').length, 'a plain click replaces the selection').to.equal(1);
    m.cell('c9').focus();
    escape(m.active());
    expect(m.grid.querySelectorAll('[aria-selected=true]').length, 'Escape clears').to.equal(0);
  });

  it('shows the clip menu on right-click and Shift+F10, with the same actions as the toolbar', async () => {
    m = await mount();
    const c = m.cell('c5');
    c.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, composed: true, cancelable: true, clientX: 300, clientY: 200}));
    expect(await until(() => document.querySelector('x3-menu[open], x3-menu:popover-open'))).to.be.ok;
    const menu = document.querySelector('x3-menu:popover-open');
    await frames(3);
    const labels = [...menu.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
    expect(labels.some(l => l.startsWith('Retry')), labels.join('|')).to.equal(true);
    expect(m.cell('c5').getAttribute('aria-selected'), 'the menu acts on the clip it opened on').to.equal('true');
    expect(menu.querySelector('button[aria-disabled=true],button:disabled'), 'Split is unavailable at 0:14 for Smoke').to.be.ok;
    menu.hidePopover();
    await frames(2);
    m.cell('c5').focus();
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => document.querySelector('x3-menu:popover-open'))).to.be.ok;
    document.querySelector('x3-menu:popover-open').hidePopover();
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
    expect(m.isOpen(), 'the lift after a long-press does not open the detail').to.equal(false);
    const bar = m.$('#actions');
    expect(getComputedStyle(bar).display).to.not.equal('none');
    expect(getComputedStyle(bar).position, 'docked below the timeline, not floating over it').to.equal('static');
    expect(bar.getBoundingClientRect().top, 'below the lanes').to.be.at.least(m.scroll.getBoundingClientRect().bottom - 1);
    const tap = el => { ptr(el, 'pointerdown', 'touch'); ptr(el, 'pointerup', 'touch'); click(el); };
    tap(m.cell('c4'));
    expect(m.$('#sel').textContent).to.equal('2 selected');
    expect(m.isOpen(), 'in selection mode a tap toggles').to.equal(false);
    tap(m.cell('c3'));
    expect(m.$('#sel').textContent).to.equal('1 selected');
    m.$('#done').click();
    expect(m.cv.hasAttribute('data-mode')).to.equal(false);
    expect(m.grid.querySelectorAll('[aria-selected=true]').length).to.equal(0);
    tap(m.cell('c5'));
    expect(await until(() => m.isOpen()), 'outside selection mode a tap opens the detail').to.equal(true);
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
    const mark = m.$('.cv-row[data-track=t1] .cv-marks x3-icon[key=mute]'), head = m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect();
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
    expect(await until(() => m.isOpen())).to.equal(true);
    expect(clip.getAttribute('aria-expanded')).to.equal('true');
    expect(await until(() => m.panel().contains(m.active()))).to.equal(true);
    expect(m.active().textContent).to.equal('Retry');
    const seen = [];
    for (let i = 0; i < 3; i++) { await sendKeys({press: 'Tab'}); seen.push(m.active().textContent); }
    expect(seen, 'Tab cycles inside the detail (the sheet has its Close button too)').to.deep.equal(['Play', 'Show in timeline', 'Move to playhead']);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !m.isOpen())).to.equal(true);
    expect(await until(() => m.active() === clip), 'focus returns to the clip').to.equal(true);
    expect(clip.getAttribute('aria-expanded')).to.equal('false');
  });

  for (const phone of [false, true]) {
    it(`Escape dismisses the tooltip before the detail ${phone ? 'dialog' : 'popover'}`, async () => {
      m = await mount({phone, width: phone ? 360 : 760});
      const clip = m.cell('c5');
      clip.focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => m.isOpen() && m.panel().contains(m.active()))).to.equal(true);
      const play = m.panel().querySelector('[data-act=play]');
      play.dataset.tip = 'Play from this clip';
      await sendKeys({press: 'Tab'});
      expect(m.active()).to.equal(play);
      ptr(play, 'pointerover', 'mouse');
      expect(await until(() => tipOpen()?.shadowRoot.querySelector('.l').textContent === play.dataset.tip), 'the Play tooltip opened').to.equal(true);

      await sendKeys({press: 'Escape'});
      expect(m.isOpen(), 'the detail stays open').to.equal(true);
      expect(tipOpen()).to.equal(null);
      expect(m.active()).to.equal(play);

      await sendKeys({press: 'Escape'});
      expect(await until(() => !m.isOpen())).to.equal(true);
      expect(await until(() => m.active() === clip)).to.equal(true);
    });
  }

  it('works inside a shadow root: Enter opens the detail and Escape returns', async () => {
    m = await mount({shadow: true});
    const clip = m.cell('c2');
    clip.focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => m.isOpen())).to.equal(true);
    expect(await until(() => m.panel().contains(m.active()))).to.equal(true);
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
    m.scroll.dispatchEvent(new WheelEvent('wheel', {ctrlKey: true, deltaY: -150, clientX: x, clientY: r.top + 5, bubbles: true, cancelable: true}));
    await frames(2);
    expect(px(m), 'zoomed in').to.be.greaterThan(p0 * 1.4);
    expect(Math.abs(timeAt(m, x) - t0), 'the moment under the pointer did not move').to.be.lessThan(0.3);
    await sendKeys({press: `${MOD}+-`});
    await frames(2);
    expect(px(m), 'zoomed out by key').to.be.lessThan(p0 * 7.9);
  });

  it('merges tiny clips into a counted mark with the worst state, and zooms into it', async () => {
    m = await mount();
    const agg = m.$('.cv-agg');
    expect(agg, 'at fit the Effects steps merge').to.be.ok;
    const n = agg.dataset.ids.split(' ').length;
    expect(n).to.be.greaterThan(1);
    expect(agg.querySelector('.cv-n').textContent).to.equal(String(n));
    expect(agg.querySelector('x3-icon').getAttribute('key'), 'a warning icon, not only a tint').to.equal('warning');
    expect(agg.dataset.state).to.equal('warning');
    expect(agg.getAttribute('data-tip'), 'it has a name on hover').to.equal(agg.getAttribute('aria-label'));
    agg.focus();
    await sendKeys({press: 'Enter'});
    await frames(2);
    expect(m.cell('c10'), 'zoomed in: the group split apart').to.be.ok;
    expect(m.cell('c10').querySelector('x3-icon').getAttribute('key')).to.equal('warning');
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
    const row = m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect();
    await sendMouse({type: 'move', position: [Math.round(row.left + 20), Math.round(row.top + 20)]});
    await frames(3);
    const tools = [...m.$('.cv-row[data-track=t1] .cv-tools').querySelectorAll('button')];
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
    expect(await until(() => m.isOpen())).to.equal(true);
    const rows = [...m.$('#body').querySelectorAll('.cv-issue')].map(b => b.textContent.trim());
    expect(rows.length).to.equal(2);
    expect(rows[0], 'worst first').to.contain('Smoke');
    const mute = m.$('#body [data-act=mute]');
    mute.click();
    expect(await until(() => m.cell('h:t1').getAttribute('aria-label').includes('muted'))).to.equal(true);
    expect(m.$('#body [data-act=mute]').getAttribute('aria-pressed'), 'the sheet shows the same state').to.equal('true');
  });
});

// ---- round 2: hit geometry, the sheet, Delete and its Undo, Escape, drag, the bar, command keys, names ----
// The demo owns its toaster (anchored below the lanes) and disposes it on stop, so the tests read the toasts from the DOM.
const toaster = {
  get region() { return document.querySelector('x3-toasts'); },
  clear() { document.querySelectorAll('x3-toasts').forEach(r => r.shadowRoot.querySelectorAll('.t').forEach(t => t.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})))); },
};
const toastsNow = () => [...(toaster.region?.shadowRoot.querySelectorAll('.t:not(.out)') ?? [])];
const tapOn = el => { ptr(el, 'pointerdown', 'touch'); ptr(el, 'pointerup', 'touch'); click(el); };
const hold = async el => { ptr(el, 'pointerdown', 'touch', {clientX: 300, clientY: 300}); await sleep(560); ptr(el, 'pointerup', 'touch', {clientX: 300, clientY: 300}); click(el); };
afterEach(async () => { toaster.clear(); await until(() => !toaster.region?.matches(':popover-open'), 1000); });
const undoButton = () => toaster.region?.shadowRoot.querySelector('.t button');
async function touchify(m, width) { // a coarse pointer: 44px hit areas; the layout reads the token on resize
  m.cv.style.setProperty('--x3-hit', '44px');
  m.host.style.inlineSize = `${width + 1}px`;
  await frames(3);
  m.host.style.inlineSize = `${width}px`;
  await frames(4);
}
/** Every clip and mark is at least `hit` wide, hit areas of a track never overlap, and the topmost element at each pixel of a cell is that cell. */
function hitProblems(m, hit = 44) {
  const bad = [];
  m.cv.scrollIntoView({block: 'start'}); // elementFromPoint only sees what is on screen
  for (const row of m.grid.querySelectorAll('.cv-row')) {
    const cells = [...row.querySelectorAll('[role=gridcell]')].map(c => [c, c.getBoundingClientRect()]).sort((a, b) => a[1].left - b[1].left);
    cells.forEach(([c, r], i) => {
      if (r.width < hit - 0.5 || r.height < hit - 0.5) bad.push(`${c.dataset.key} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (i && r.left < cells[i - 1][1].right - 0.5) bad.push(`${c.dataset.key} overlaps ${cells[i - 1][0].dataset.key}`);
      const view = m.scroll.getBoundingClientRect(), head = m.$('.cv-row:not(.cv-ruler) .cv-head').getBoundingClientRect();
      if (r.left < head.right || r.right > view.right) return; // scrolled out of sight: only the geometry above applies
      let n = 0;
      for (let x = Math.ceil(r.left) + 1; x < r.right - 1; x++) if (document.elementFromPoint(x, r.top + r.height / 2)?.closest('[role=gridcell]') === c) n++;
      if (n < Math.min(hit, r.width) - 3) bad.push(`${c.dataset.key} has ${n}px of its own`);
    });
  }
  return bad;
}

describe('complex-views demo, round 2', () => {
  for (const width of [390, 320]) {
    it(`never overlaps hit areas at ${width}px with 44px targets, and not after Split either`, async () => {
      m = await mount({phone: true, width});
      await touchify(m, width);
      expect(hitProblems(m), 'at fit').to.deep.equal([]);
      const head = m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect();
      expect(head.width, 'the collapsed header is a target too').to.be.at.least(43.5);
      click(m.cell('c6'));
      m.cell('c6').focus();
      await sendKeys({press: 's'}); // the playhead (0:14) is inside Market crowd
      await frames(3);
      expect(m.$('.cv-clip[data-ids~="c6s14"]'), 'the pieces exist').to.be.ok;
      expect(hitProblems(m), 'after Split').to.deep.equal([]);
      await zoomTo(m, 1);
      expect(hitProblems(m), 'zoomed in').to.deep.equal([]);
      expect(m.cell('c6s14'), 'zoomed in the pieces stand apart').to.be.ok;
    });
  }

  it('merges what cannot both get a target, with the worst state and its count in the name', async () => {
    m = await mount({phone: true, width: 320});
    await touchify(m, 320);
    const agg = [...m.grid.querySelectorAll('.cv-agg')].find(a => a.dataset.ids.includes('c10'));
    expect(agg, 'Effects merge at 320').to.be.ok;
    expect(agg.getAttribute('aria-label')).to.match(/^\d clips, 0:\d\d to 0:\d\d, \d warnings?$/);
    expect(agg.getAttribute('aria-label'), 'no instruction in the name').to.not.contain('Activate');
    expect(agg.getAttribute('aria-description'), 'the hint is the description').to.equal('Activate to zoom in');
    expect([...m.grid.querySelectorAll('.cv-agg')].every(a => !/other states/.test(a.getAttribute('aria-label')))).to.equal(true);
  });

  it('keeps the clip clear of the detail sheet, also when the timeline sits low in the page', async () => {
    m = await mount({phone: true, width: 360});
    m.host.style.top = `${innerHeight - 260}px`; // the timeline starts near the bottom of the viewport
    await frames(3);
    tapOn(m.cell('c5'));
    expect(await until(() => m.isOpen())).to.equal(true);
    const surface = () => m.sheet;
    expect(await until(() => { const r = m.cell('c5').getBoundingClientRect(); return r.bottom <= surface().getBoundingClientRect().top && r.top >= 0; }, 3000), 'the clip is visible above the sheet').to.equal(true);
    expect(await until(() => m.panel().contains(m.active())), 'focus is on the first control, not the sheet').to.equal(true);
    expect(m.active().textContent).to.equal('Retry');
    expect(m.sheet.matches(':modal'), 'the sheet is a modal dialog: the browser makes the whole page behind it inert').to.equal(true);
    const outside = document.createElement('button');
    m.host.after(outside);
    outside.focus();
    expect(document.activeElement, 'a control outside the demo cannot take focus while the sheet is open').to.not.equal(outside);
    outside.remove();
    m.hide();
    expect(await until(() => !m.isOpen())).to.equal(true);
    expect(m.sheet.matches(':modal')).to.equal(false);
  });

  it('opens the anchored popover at 1024 wide with a fine pointer, and focuses its first control every time', async () => {
    await setViewport({width: 1100, height: 800});
    try {
      m = await mount({width: 500});
      expect(m.cv.hasAttribute('data-compact'), 'the timeline itself is compact').to.equal(true);
      for (const key of ['c3', 'c5', 'c3', 'c5', 'c2']) {
        m.cell(key).focus();
        await sendKeys({press: 'Enter'});
        expect(await until(() => m.isOpen())).to.equal(true);
        expect(m.detail.presentation, 'a popover, not a sheet').to.equal('popover');
        expect(await until(() => m.panel().contains(m.active()) && m.active().localName === 'button'), `focus on a control (${key})`).to.equal(true);
        await sendKeys({press: 'Escape'});
        expect(await until(() => !m.isOpen())).to.equal(true);
        expect(await until(() => m.active() === m.cell(key))).to.equal(true);
      }
    } finally { await setViewport({width: 800, height: 600}); }
  });

  describe('after Delete, focus stays near and Undo is offered', () => {
    const settled = async (m, key) => {
      expect(await until(() => m.grid.contains(m.active()) && m.active().dataset.key === key), `focus on ${key}, was ${m.active()?.dataset?.key ?? m.active()?.localName}`).to.equal(true);
      expect(await until(() => undoButton()?.textContent === 'Undo'), 'an Undo toast').to.equal(true);
    };
    afterEach(() => toaster.clear());

    it('from the key: the next clip of the same track, the view does not jump, Mod+Z works', async () => {
      m = await mount({width: 760});
      await zoomTo(m, 0.3);
      const r4 = m.cell('c4').getBoundingClientRect(), sr = m.scroll.getBoundingClientRect();
      m.scroll.scrollLeft += r4.left - (sr.left + sr.width * 0.4); // The road east's neighbour well inside the view
      click(m.cell('c3'));
      m.cell('c3').focus();
      await frames(3);
      const x0 = m.scroll.scrollLeft;
      expect(x0).to.be.greaterThan(50);
      await sendKeys({press: 'Delete'});
      await settled(m, 'c4');
      expect(toaster.region.shadowRoot.querySelector('.t .msg').textContent, 'the toast names what went').to.equal('Deleted "The road east".');
      expect(m.scroll.scrollLeft, 'the view stayed').to.be.closeTo(x0, 2);
      await sendKeys({press: `${MOD}+z`});
      expect(await until(() => m.cell('c3'))).to.be.ok;
    });

    it('the last clip of a track hands focus to the previous one, and an emptied track to its header', async () => {
      m = await mount({width: 760});
      click(m.cell('c5'));
      m.cell('c5').focus();
      await sendKeys({press: 'Delete'});
      await settled(m, 'c4');
      toaster.clear();
      click(m.cell('c8'));
      click(m.cell('c9'), {ctrlKey: true});
      m.cell('c9').focus();
      await sendKeys({press: 'Delete'});
      await settled(m, 'h:t3');
    });

    it('from the toolbar button, then Mod+Z undoes', async () => {
      m = await mount({width: 760});
      click(m.cell('c2'));
      await frames(2);
      const del = m.$('.cv-actions [data-command="timeline.delete"]');
      del.focus();
      del.click();
      await settled(m, 'c3');
      await sendKeys({press: `${MOD}+z`});
      expect(await until(() => m.cell('c2'))).to.be.ok;
    });

    it('from the context menu, then Mod+Z undoes', async () => {
      m = await mount({width: 760});
      m.cell('c3').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, composed: true, cancelable: true, clientX: 300, clientY: 200}));
      expect(await until(() => document.querySelector('x3-menu:popover-open'))).to.be.ok;
      await frames(3);
      const del = [...document.querySelector('x3-menu:popover-open').querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Delete'));
      del.click();
      await settled(m, 'c4');
      await sendKeys({press: `${MOD}+z`});
      expect(await until(() => m.cell('c3'))).to.be.ok;
    });

    it('from the selection bar on a phone, and the Undo toast button restores it and refocuses the grid', async () => {
      m = await mount({phone: true, width: 360});
      await hold(m.cell('c2'));
      await frames(4);
      const tb = m.$('.cv-actions x3-toolbar'), del = m.$('.cv-actions [data-command="timeline.delete"]');
      if (!del.hidden) del.click();
      else {
        tb.shadowRoot.querySelector('.more').click();
        await frames(4);
        [...tb.shadowRoot.querySelectorAll('x3-menu button')].find(b => b.textContent.includes('Delete')).click();
      }
      await settled(m, 'c3');
      undoButton().click();
      expect(await until(() => m.cell('c2'))).to.be.ok;
      expect(await until(() => m.grid.contains(m.active()))).to.equal(true);
    });
  });

  it('Escape clears the selection and is consumed; with nothing selected it is left to the page', async () => {
    m = await mount();
    let seen = 0;
    const onKey = e => { if (e.key === 'Escape') seen++; };
    addEventListener('keydown', onKey);
    try {
      click(m.cell('c2'));
      m.cell('c2').focus();
      escape(m.active());
      expect(m.grid.querySelectorAll('[aria-selected=true]').length).to.equal(0);
      expect(seen, 'consumed: the page did not see it').to.equal(0);
      escape(m.active());
      expect(seen, 'nothing to clear: the page sees it').to.equal(1);
      click(m.cell('c2'));
      await frames(2);
      m.$('.cv-actions [data-command="timeline.mute"]').focus();
      escape(m.active());
      expect(m.grid.querySelectorAll('[aria-selected=true]').length, 'also from the toolbar').to.equal(0);
      expect(seen).to.equal(1);
    } finally { removeEventListener('keydown', onKey); }
  });

  it('in selection mode a drag on a selected clip moves it (snapped, one undo step); elsewhere it does not', async () => {
    m = await mount({phone: true, width: 360});
    await hold(m.cell('c7'));
    expect(m.cv.hasAttribute('data-mode')).to.equal(true);
    expect(getComputedStyle(m.cell('c7')).touchAction, 'the selected clip does not pan').to.equal('none');
    const c = m.cell('c7'), r = c.getBoundingClientRect(), y = r.top + 10, x0 = r.left + 10, p = px(m);
    ptr(c, 'pointerdown', 'touch', {clientX: x0, clientY: y});
    for (let i = 1; i <= 4; i++) ptr(c, 'pointermove', 'touch', {clientX: x0 + (p * 3 * i) / 4 + 0.4, clientY: y});
    expect(c.style.translate, 'it follows the finger').to.not.equal('');
    ptr(c, 'pointerup', 'touch', {clientX: x0 + p * 3 + 0.4, clientY: y});
    click(c); // the click that follows a drag is ignored
    await frames(3);
    expect(+m.cell('c7').dataset.t, 'moved 3.4 s, snapped so its end meets the end of Theme reprise').to.equal(28);
    expect(m.isOpen()).to.equal(false);
    expect(m.$('#sel').textContent, 'still selected, not toggled').to.equal('1 selected');
    m.$('.cv-actions [data-command="timeline.undo"]').click();
    await frames(2);
    expect(+m.cell('c7').dataset.t, 'one undo puts it back').to.equal(24);
    // a drag that starts elsewhere is the scroller's: no clip moves
    const other = m.cell('c6'), ox = other.getBoundingClientRect().left + 10;
    ptr(other, 'pointerdown', 'touch', {clientX: ox, clientY: y});
    ptr(other, 'pointermove', 'touch', {clientX: ox + p * 4, clientY: y});
    ptr(other, 'pointerup', 'touch');
    expect(+m.cell('c6').dataset.t).to.equal(0);
  });

  it('the selection bar never covers a lane: it sits below the timeline at 390 and 320', async () => {
    for (const width of [390, 320]) {
      m = await mount({phone: true, width});
      await touchify(m, width);
      await hold(m.cell('c6'));
      await frames(2);
      const bar = m.$('#actions').getBoundingClientRect(), lanes = m.$('.cv-row[data-track=t4]').getBoundingClientRect();
      expect(bar.top, `bar below Effects at ${width}`).to.be.at.least(lanes.bottom - 0.5);
      expect(getComputedStyle(m.$('#actions')).position).to.not.equal('sticky');
      const agg = m.$('.cv-agg'), ar = agg.getBoundingClientRect();
      expect(document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2).closest('[role=gridcell]'), 'the Effects mark is tappable').to.equal(agg);
      m.stop(); m = null;
      await frames(2);
    }
  });

  it('command keys work while focus is in the clip actions toolbar, not only in the grid', async () => {
    m = await mount();
    click(m.cell('c7'));
    await frames(2);
    const solo = m.$('.cv-actions [data-command="timeline.solo"]');
    solo.click();
    solo.focus();
    await frames(2);
    expect(m.cell('h:t2').getAttribute('aria-label')).to.contain('solo');
    await sendKeys({press: `${MOD}+z`});
    expect(await until(() => !m.cell('h:t2').getAttribute('aria-label').includes('solo')), 'Mod+Z from the toolbar').to.equal(true);
    m.$('.cv-actions [data-command="timeline.solo"]').focus();
    await sendKeys({press: 'm'});
    expect(await until(() => m.cell('h:t2').getAttribute('aria-label').includes('muted')), 'M from the toolbar').to.equal(true);
    m.$('.cv-actions [data-command="timeline.solo"]').focus();
    await sendKeys({press: 'Delete'});
    expect(await until(() => m.cell('c7') === null), 'Delete from the toolbar').to.equal(true);
    toaster.clear();
  });

  it('the clip actions toolbar has a rendered tab stop although its Play item is hidden on wide layouts', async () => {
    m = await mount({width: 900});
    click(m.cell('c2'));
    await frames(3);
    const tb = m.$('.cv-actions x3-toolbar');
    expect([...tb.children].filter(c => c.getAttribute('tabindex') === '0' && c.checkVisibility()).length, 'one rendered tab stop').to.equal(1);
  });

  it('Mod+wheel steps the zoom by the same amount on Ctrl and Meta', async () => {
    m = await mount();
    const at = init => { m.scroll.dispatchEvent(new WheelEvent('wheel', {deltaY: -100, clientX: 300, clientY: 200, bubbles: true, cancelable: true, ...init})); };
    const p0 = px(m);
    at({metaKey: true});
    await frames(2);
    const meta = px(m);
    await zoomTo(m, 0);
    at({ctrlKey: true});
    await frames(2);
    expect(px(m), 'one notch is one step either way').to.be.closeTo(meta, 0.01);
    expect(meta / p0, 'about one zoom step, not half the range').to.be.within(1.3, 1.5);
  });

  it('the slider zooms around the middle of the view with nothing selected', async () => {
    m = await mount();
    await zoomTo(m, 0.3);
    const mid = () => { const r = m.scroll.getBoundingClientRect(), head = m.$('.cv-row:not(.cv-ruler) .cv-head').getBoundingClientRect(); return timeAt(m, (head.right + r.right) / 2); };
    const t0 = mid();
    await zoomTo(m, 0.6);
    expect(Math.abs(mid() - t0), 'the middle moment stayed').to.be.lessThan(1.5);
  });

  it('with nothing selected the toolbar holds Undo alone; selecting brings the clip actions', async () => {
    m = await mount();
    const bar = m.$('.cv-actions x3-toolbar');
    const shown = () => [...bar.children].filter(b => b.matches('button') && b.checkVisibility()).map(b => b.dataset.command);
    expect(shown()).to.deep.equal(['timeline.undo']);
    expect(m.$('.cv-actions').textContent).to.not.contain('Nothing selected');
    click(m.cell('c2'));
    await frames(3);
    expect(shown()).to.include.members(['timeline.split', 'timeline.delete', 'timeline.undo']);
  });

  it('the ruler has no "Track" column header', async () => {
    m = await mount();
    expect(m.$('#ruler .cv-head').textContent.trim()).to.equal('');
  });

  it('Mute and Solo show on the pointer or on focus, stay filled while engaged, and keep their place for touch', async () => {
    m = await mount();
    const tools = r => [...m.$(`.cv-row[data-track=${r}] .cv-tools`).querySelectorAll('button')];
    const hovers = matchMedia('(hover:hover)').matches;
    if (!hovers) return expect(tools('t1').every(b => b.checkVisibility()), 'without hover they are always there').to.equal(true);
    await sendMouse({type: 'move', position: [900, 700]});
    await frames(3);
    expect(tools('t1').some(b => b.checkVisibility()), 'at rest: hidden').to.equal(false);
    const h = m.$('.cv-row[data-track=t1] .cv-head').getBoundingClientRect();
    await sendMouse({type: 'move', position: [Math.round(h.left + 20), Math.round(h.top + 20)]});
    await frames(3);
    expect(tools('t1').every(b => b.checkVisibility()), 'hover on the row shows both').to.equal(true);
    expect(tools('t2').some(b => b.checkVisibility()), 'only that row').to.equal(false);
    await sendMouse({type: 'move', position: [900, 700]});
    m.cell('h:t3').focus();
    await sendKeys({press: 'Shift'});
    await frames(3);
    expect(tools('t3').every(b => b.checkVisibility()), 'focus on the header shows them').to.equal(true);
    m.cell('h:t3').blur();
    m.$('.cv-row[data-track=t2] [data-tool=mute]').dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await frames(3);
    const on = m.$('.cv-row[data-track=t2] [data-tool=mute]');
    expect(on.getAttribute('aria-pressed')).to.equal('true');
    expect(on.checkVisibility(), 'engaged: stays').to.equal(true);
    expect(tools('t2')[1].checkVisibility(), 'the other one is still hidden').to.equal(false);
    expect(on.tabIndex, 'not a tab stop of its own: the grid is one stop, M and O do the same').to.equal(-1);
  });

  it('gives Mute and Solo in the header and truncated clips a name on hover; the Solo button is an icon, not an S', async () => {
    m = await mount();
    const tools = [...m.grid.querySelectorAll('.cv-tools button')];
    expect(tools.map(b => b.textContent.trim()), 'icons, not letters that read like keys').to.deep.equal(tools.map(() => ''));
    expect(tools[0].getAttribute('data-tip')).to.match(/^Mute Narration/);
    expect(tools[1].getAttribute('data-tip')).to.match(/^Solo Narration/);
    expect(m.cell('c2').getAttribute('data-tip')).to.equal('The ledger, 0:12 to 0:21, warning');
  });

  it('wraps the long issue rows of the track sheet inside it', async () => {
    m = await mount({phone: true, width: 320});
    m.cell('h:t1').focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => m.isOpen())).to.equal(true);
    await frames(6);
    const sheet = m.sheet.getBoundingClientRect();
    for (const b of m.$('#body').querySelectorAll('.cv-issue')) {
      const r = b.getBoundingClientRect();
      expect(r.right, b.textContent).to.be.at.most(sheet.right + 0.5);
      expect(b.scrollWidth, 'no overflow inside the row').to.be.at.most(b.clientWidth + 1);
    }
  });
});

// ---- round 3: toasts that name their edit, one clear toast, clicks that only select, the 44px header, drag that
// stops at a neighbour, focus after the bar, the sheet's Close and focus, mouse drag, Move to playhead, focus at maximum zoom ----
const rect = el => el.getBoundingClientRect();
const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
const toastText = () => toastsNow().map(t => t.querySelector('.msg').textContent);
const clipT = (m, key) => +m.cell(key)?.dataset.t;

describe('complex-views demo, round 3', () => {
  describe('an Undo toast undoes the edit it names', () => {
    it('goes away when Mod+Z has already taken that edit back, and when another edit has followed it', async () => {
      m = await mount({width: 760});
      click(m.cell('c4'));
      m.cell('c4').focus();
      await sendKeys({press: 'Delete'});
      expect(await until(() => toastText().join() === 'Deleted "Larrow".'), toastText().join()).to.equal(true);
      await sendKeys({press: `${MOD}+z`});
      expect(m.cell('c4'), 'Mod+Z brought Larrow back').to.be.ok;
      expect(await until(() => toastsNow().length === 0), 'the toast for an edit that is undone is gone').to.equal(true);
      // an edit after Delete: its toast can no longer undo only the Delete, so it goes
      click(m.cell('c4'));
      m.cell('c4').focus();
      await sendKeys({press: 'Delete'});
      expect(await until(() => toastsNow().length === 1)).to.equal(true);
      const stale = toaster.region.shadowRoot.querySelector('.t:not(.out) button');
      await sendKeys({press: 'm'});
      expect(await until(() => toastsNow().length === 0), 'a later edit (mute) retires the toast').to.equal(true);
      stale.click();
      expect(m.cell('c4'), 'a stale Undo does not undo anything else').to.equal(null);
      expect(m.cell('h:t1').getAttribute('aria-label')).to.contain('muted');
    });

    it('shows one toast at a time; its Undo undoes only its edit and the older edit stays undoable with Mod+Z', async () => {
      m = await mount({width: 760});
      click(m.cell('c4'));
      m.cell('c4').focus();
      await sendKeys({press: 'Delete'});
      expect(await until(() => toastsNow().length === 1)).to.equal(true);
      click(m.cell('c6'));
      m.cell('c6').focus();
      await sendKeys({press: 'Delete'});
      expect(await until(() => toastText().join() === 'Deleted "Market crowd".'), toastText().join()).to.equal(true);
      expect(toastsNow().length, 'the newest replaces the older').to.equal(1);
      toaster.region.shadowRoot.querySelector('.t:not(.out) button').click();
      expect(await until(() => m.cell('c6')), 'Undo brought back what its toast names').to.be.ok;
      expect(m.cell('c4'), 'and nothing else').to.equal(null);
      await sendKeys({press: `${MOD}+z`});
      expect(await until(() => m.cell('c4')), 'the older edit is still undoable').to.be.ok;
    });
  });

  it('puts the toast below the lanes and above the phone selection bar, and ', async () => {
    m = await mount({phone: true, width: 390});
    await touchify(m, 390);
    await hold(m.cell('c6'));
    await frames(3);
    m.cell('c6').focus();
    await sendKeys({press: 's'}); // the playhead (0:14) is inside Market crowd
    expect(await until(() => toastsNow().length === 1), 'one toast').to.equal(true);
    await frames(8);
    const t = rect(toastsNow()[0]), bar = rect(m.$('#actions')), lanes = rect(m.scroll);
    expect(apart(t, bar), `the toast ${JSON.stringify(t)} does not cover the selection bar ${JSON.stringify(bar)}`).to.equal(true);
    expect(apart(t, lanes), 'nor the lanes').to.equal(true);
    expect(apart(t, rect(m.$('#sel'))), 'nor the selection count').to.equal(true);
    expect(t.bottom, 'inside the viewport').to.be.at.most(innerHeight + 0.5);
    for (const control of ['.cv-play', '#done']) expect(document.elementFromPoint(rect(m.$(control)).left + 4, rect(m.$(control)).top + 4)?.closest('x3-toasts'), `${control} is not under the toast`).to.equal(null);
  });

  it('clicking the state icon of a clip only selects it, and Enter opens its detail without pressing Retry', async () => {
    await setViewport({width: 1100, height: 800});
    try {
      m = await mount({width: 760});
      const glyph = m.cell('c5').querySelector('.cv-glyph');
      click(glyph);
      expect(m.cell('c5').getAttribute('aria-selected'), 'selected').to.equal('true');
      await frames(3);
      expect(m.isOpen(), 'the icon is not a detail control').to.equal(false);
      m.cell('c5').focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => m.isOpen() && m.panel().contains(m.active()))).to.equal(true);
      expect(m.active().textContent, 'focus lands on Retry').to.equal('Retry');
      await sendKeys({press: 'Enter'}); // a stray second Enter right after opening
      await sleep(250);
      expect(m.cell('c5').hasAttribute('aria-busy'), 'Retry did not run').to.equal(false);
      expect(m.cell('c5').dataset.state, 'still failed').to.equal('error');
    } finally { await setViewport({width: 800, height: 600}); }
  });

  it('keeps a collapsed track header at least 44px wide, hit area included', async () => {
    m = await mount({phone: true, width: 390});
    await touchify(m, 390);
    await zoomTo(m, 1);
    m.scroll.scrollLeft = m.scroll.scrollWidth;
    await frames(4);
    for (const h of m.grid.querySelectorAll('[role=rowheader]')) expect(rect(h).width, h.getAttribute('aria-label')).to.be.at.least(43.9);
  });

  describe('dragging a selected clip', () => {
    const drag = async (m, key, dxSeconds, type = 'touch') => {
      const c = m.cell(key), r = rect(c), y = r.top + 10, x0 = r.left + 10, p = px(m);
      ptr(c, 'pointerdown', type, {clientX: x0, clientY: y, button: 0});
      for (let i = 1; i <= 4; i++) ptr(c, 'pointermove', type, {clientX: x0 + (p * dxSeconds * i) / 4 + 0.4, clientY: y});
      return {c, end: () => ptr(c, 'pointerup', type, {clientX: x0 + p * dxSeconds + 0.4, clientY: y})};
    };

    it('stops at the neighbouring clip, shows a guide there, and leaves an Undo toast', async () => {
      m = await mount({phone: true, width: 360});
      await hold(m.cell('c4')); // Larrow 0:37-0:49, with Smoke at 0:50
      const d = await drag(m, 'c4', 5);
      expect(m.$('#guide').hidden, 'a guide marks the edge it stopped at').to.equal(false);
      expect(+m.$('#guide').style.getPropertyValue('--g'), 'at the start of Smoke').to.equal(50);
      d.end();
      click(d.c);
      await frames(3);
      expect(clipT(m, 'c4'), 'one second, not five: Larrow ends where Smoke starts').to.equal(38);
      expect(m.$('#guide').hidden).to.equal(true);
      expect(m.grid.querySelector('.cv-agg'), 'no clips merged by an overlap').to.satisfy(a => !a || !a.dataset.ids.includes('c4 c5'));
      expect(await until(() => toastText().join().startsWith('Moved')), toastText().join()).to.equal(true);
      toaster.region.shadowRoot.querySelector('.t:not(.out) button').click();
      await frames(2);
      expect(clipT(m, 'c4'), 'Undo puts it back').to.equal(37);
    });

    it('moves with the mouse too, when the clip is selected first', async () => {
      m = await mount({width: 760});
      click(m.cell('c7')); // Wind, open road 0:24-0:54; free from 0:21 to 1:00
      const d = await drag(m, 'c7', 3, 'mouse');
      expect(m.cell('c7').style.translate, 'it follows the pointer').to.not.equal('');
      d.end();
      click(d.c);
      await frames(3);
      expect(clipT(m, 'c7')).to.equal(27);
      expect(m.isOpen(), 'a drag does not open the detail').to.equal(false);
      expect(m.cell('c7').getAttribute('aria-selected')).to.equal('true');
      m.$('.cv-actions [data-command="timeline.undo"]').click();
      await frames(2);
      expect(clipT(m, 'c7')).to.equal(24);
      // an unselected clip is not moved by a mouse drag
      const o = await drag(m, 'c6', 3, 'mouse');
      o.end();
      expect(clipT(m, 'c6')).to.equal(0);
    });

    it('the arrow keys stop at a neighbour too', async () => {
      m = await mount({width: 760});
      click(m.cell('c4'));
      m.cell('c4').focus();
      for (let i = 0; i < 3; i++) await sendKeys({press: 'Alt+ArrowRight'});
      expect(clipT(m, 'c4'), 'Smoke is in the way after one second').to.equal(38);
    });
  });

  describe('closing the selection bar returns focus to the clip', () => {
    it('Done on a phone', async () => {
      m = await mount({phone: true, width: 360});
      await hold(m.cell('c6'));
      await frames(3);
      m.$('#done').focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => m.active() === m.cell('c6')), `focus is ${m.active()?.localName}`).to.equal(true);
    });

    it('Escape from a bar button at a compact desktop width', async () => {
      m = await mount({width: 500});
      expect(m.cv.hasAttribute('data-compact')).to.equal(true);
      click(m.cell('c2'));
      await frames(3);
      m.$('.cv-actions [data-command="timeline.mute"]').focus();
      escape(m.active());
      expect(m.grid.querySelectorAll('[aria-selected=true]').length).to.equal(0);
      expect(await until(() => m.grid.contains(m.active())), `focus is ${m.active()?.localName}`).to.equal(true);
      await sendKeys({press: 'ArrowRight'});
      expect(m.active().dataset.key, 'the arrow keys work again').to.equal('c3');
    });
  });

  describe('the sheet', () => {
    it('has a Close button in its header that AT and keyboard reach, and focuses its first control (track and clip)', async () => {
      m = await mount({phone: true, width: 360});
      await touchify(m, 360);
      m.cell('h:t1').focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => m.sheet.open && m.sheet.contains(m.active()))).to.equal(true);
      expect(m.active().dataset.act, 'the first issue, not the dialog').to.equal('open');
      const close = m.sheet.querySelector('.cv-dh [data-act=close]');
      expect(close.getAttribute('aria-label')).to.equal('Close');
      expect(rect(close).width, 'visible and a 44px target').to.be.at.least(43.5);
      close.focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => !m.sheet.open)).to.equal(true);
      expect(await until(() => m.active() === m.cell('h:t1')), 'focus returns to the header').to.equal(true);
      tapOn(m.cell('c5'));
      expect(await until(() => m.sheet.open && m.sheet.contains(m.active()))).to.equal(true);
      expect(m.active().textContent, 'the clip sheet: Retry').to.equal('Retry');
      m.sheet.querySelector('[data-act=close]').click();
      expect(await until(() => !m.sheet.open)).to.equal(true);
    });

    it('offers Move to playhead, which moves the clip to the playhead with an Undo', async () => {
      m = await mount({phone: true, width: 360});
      const lane = m.$('.cv-row:not(.cv-ruler) .cv-lane');
      click(m.$('#ruler .cv-lane'), {clientX: rect(lane).left + 2.2 * px(m)});
      expect(m.$('#clock').textContent).to.match(/^0:02/);
      tapOn(m.cell('c6'));
      expect(await until(() => m.sheet.open)).to.equal(true);
      const move = m.sheet.querySelector('[data-act=move]');
      expect(move.textContent).to.equal('Move to playhead');
      move.click();
      expect(await until(() => clipT(m, 'c6') === 2), `Market crowd starts at ${clipT(m, 'c6')}`).to.equal(true);
      expect(await until(() => toastText().join().startsWith('Moved'))).to.equal(true);
      toaster.region.shadowRoot.querySelector('.t:not(.out) button').click();
      expect(await until(() => clipT(m, 'c6') === 0)).to.equal(true);
    });
  });

  it('scrolls a focused clip clear of the sticky header at maximum zoom (Tab, and after Delete)', async () => {
    m = await mount({width: 760});
    await zoomTo(m, 1);
    const clear = key => { const r = rect(m.cell(key)), head = rect(m.$('.cv-row:not(.cv-ruler) .cv-head')), sr = rect(m.scroll); return r.left >= head.right - 1 && r.left < sr.right - 8; };
    click(m.cell('c5')); // selected and active, far to the right
    m.scroll.scrollLeft = 0;
    await frames(3);
    const before = document.createElement('button');
    m.host.after(before);
    before.focus();
    await sendKeys({press: 'Shift+Tab'});
    expect(m.active(), 'Tab lands on the active clip').to.equal(m.cell('c5'));
    await frames(4); // the header collapses with the scroll (a frame later where there is no scroll-driven animation)
    expect(clear('c5'), `clear of the header: ${JSON.stringify([rect(m.cell('c5')).left, rect(m.$('.cv-row:not(.cv-ruler) .cv-head')).right, rect(m.scroll).right, m.scroll.scrollLeft])}`).to.equal(true);
    before.remove();
    // after Delete the view stays unless the next clip would be hidden
    click(m.cell('c1'));
    m.cell('c1').focus();
    await frames(3);
    m.scroll.scrollLeft = 0;
    await sendKeys({press: 'Delete'});
    expect(await until(() => m.active()?.dataset.key === 'c2')).to.equal(true);
    await frames(4);
    expect(clear('c2'), 'the successor is not left under the header').to.equal(true);
  });

  it('gives track names a tooltip with the full name', async () => {
    m = await mount({width: 760});
    expect(m.cell('h:t1').getAttribute('data-tip')).to.equal('Narration');
  });
});

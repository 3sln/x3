import {expect} from 'chai';
import {sendKeys, executeServerCommand, setViewport} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {install as installFields} from '../../src/compositions/adaptive-fields/index.js';
import {cell} from '../../src/internal/cells.js';
import selectDemo from '../../deck/demos/select.js';
import preferencesDemo from '../../deck/demos/preferences.js';
import toolbarDemo from '../../deck/demos/toolbar.js';
import * as x3css from '../../src/core/sheets.js';
import {anim} from '../../src/core/motion.js';
import {adaptiveFields} from '../../src/compositions/adaptive-fields/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
const drv = installSelect(ui);
installToolbar(ui);
const fields = installFields(ui);

const made = [];
afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  made.splice(0).forEach(e => e.remove());
  document.documentElement.removeAttribute('dir');
  document.activeElement?.blur?.();
  await executeServerCommand('media', {forcedColors: 'none', colorScheme: null});
});

const FRUIT = ['Apple', 'Banana', 'Cherry', 'Date'].map(v => ({value: v.toLowerCase(), label: v}));
const many = n => Array.from({length: n}, (_, i) => ({value: `v${i}`, label: `Item ${i}`}));
/** A select in a wrapper; `o` sets properties, `attrs` attributes. */
function mk(options, {attrs = {}, props = {}, html = '', parent = document.body} = {}) {
  const el = document.createElement('x3-select');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (html) el.innerHTML = html;
  Object.assign(el, props);
  if (options) el.options = options;
  parent.append(el);
  made.push(el);
  return el;
}
const root = el => el.shadowRoot;
const trigger = el => root(el).querySelector('.trigger');
const popup = el => root(el).querySelector('x3-popover');
const rows = el => [...root(el).querySelectorAll('.o')];
const label = r => r.querySelector('.t').textContent;
const labels = el => rows(el).map(label);
const activeRow = el => rows(el).find(r => r.hasAttribute('data-active'));
const filter = el => root(el).querySelector('input');
const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const open = async el => { el.show(); await until(() => el.open); await frames(3); };
const press = k => sendKeys({press: k});
const events = el => { const out = []; for (const t of ['input', 'change']) el.addEventListener(t, () => out.push(t)); return out; };
const same = (a, b, msg) => expect(a === b, msg).to.equal(true);

describe('select: the element and its trigger', () => {
  it('install(ui) defines <x3-select> and returns one driver with its sheet', () => {
    expect(customElements.get('x3-select')).to.be.a('function');
    expect(installSelect(ui)).to.equal(drv);
    expect(drv).to.not.have.property('css');
    expect([...mk(FRUIT).shadowRoot.adoptedStyleSheets.at(-1).cssRules].some(r => /\.trigger/.test(r.cssText)), 'its own sheet last').to.equal(true);
  });

  it('the trigger is a combobox with aria-haspopup, aria-expanded and aria-controls into the listbox', async () => {
    const el = mk(FRUIT, {attrs: {'aria-label': 'Fruit'}});
    const t = trigger(el), list = root(el).querySelector('[role=listbox]');
    expect(t.getAttribute('role')).to.equal('combobox');
    expect(t.getAttribute('aria-haspopup')).to.equal('listbox');
    expect(t.getAttribute('aria-expanded')).to.equal('false');
    expect(t.getAttribute('aria-controls')).to.equal(list.id);
    expect(t.getAttribute('aria-label')).to.equal('Fruit');
    await open(el);
    expect(t.getAttribute('aria-expanded')).to.equal('true');
    el.hide();
    await until(() => t.getAttribute('aria-expanded') === 'false');
  });

  it('is named by <label for>, aria-labelledby and aria-label, and clicking the label focuses it', async () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<label for="s1">Size</label><x3-select id="s1"></x3-select><span id="n">Colour name</span><x3-select id="s2" aria-labelledby="n"></x3-select>';
    document.body.append(wrap);
    made.push(wrap);
    const [s1, s2] = wrap.querySelectorAll('x3-select');
    s1.options = FRUIT; s2.options = FRUIT;
    await frames(2);
    s1.focus(); s2.focus();
    expect(trigger(s1).getAttribute('aria-label')).to.equal('Size');
    expect(trigger(s2).getAttribute('aria-label')).to.equal('Colour name');
    wrap.querySelector('label').click();
    await frames(1);
    expect(deep(), 'the label focuses the trigger').to.equal(trigger(s1));
  });

  it('shows the placeholder while empty, else the first option like a native select; the value is announced as the trigger text', async () => {
    const empty = mk(FRUIT, {attrs: {placeholder: 'Pick a fruit'}});
    expect(root(empty).querySelector('.value').textContent).to.equal('Pick a fruit');
    expect(root(empty).querySelector('.value').hasAttribute('data-empty')).to.equal(true);
    expect(empty.value).to.equal('');
    const def = mk(FRUIT);
    expect(root(def).querySelector('.value').textContent).to.equal('Apple');
    expect(def.value).to.equal('apple');
    def.value = 'cherry';
    expect(root(def).querySelector('.value').textContent).to.equal('Cherry');
    expect(def.selectedOption.label).to.equal('Cherry');
  });

  it('the chevron sits the same inline distance from the edge as the text start; both mirror in RTL', async () => {
    for (const dir of ['ltr', 'rtl']) {
      document.documentElement.dir = dir;
      const el = mk(FRUIT);
      el.style.inlineSize = '16rem';
      await frames(2);
      const t = trigger(el).getBoundingClientRect(), v = root(el).querySelector('.value').getBoundingClientRect(), c = root(el).querySelector('.chev').getBoundingClientRect();
      const start = dir === 'ltr' ? v.left - t.left : t.right - v.right, end = dir === 'ltr' ? t.right - c.right : c.left - t.left;
      expect(Math.abs(start - end), `${dir}: ${start} vs ${end}`).to.be.lessThan(1.5);
      expect(start, `${dir}: padded, not flush`).to.be.greaterThan(8);
      expect(dir === 'ltr' ? c.left > v.left : c.right < v.right, `${dir}: the chevron is at the inline end`).to.equal(true);
    }
  });

  it('the width follows --x3-field-inline-size and does not change with the value', async () => {
    const wrap = document.createElement('div');
    wrap.style.setProperty('--x3-field-inline-size', '13rem');
    document.body.append(wrap);
    made.push(wrap);
    const el = mk([{value: 'a', label: 'A'}, {value: 'b', label: 'A much longer option label here'}], {parent: wrap});
    await frames(2);
    expect(el.getBoundingClientRect().width).to.be.closeTo(13 * parseFloat(getComputedStyle(document.documentElement).fontSize), 1);
    const free = mk([{value: 'a', label: 'A'}, {value: 'b', label: 'A much longer option label here'}]);
    await frames(2);
    const w = free.getBoundingClientRect().width;
    free.value = 'b';
    await frames(2);
    expect(free.getBoundingClientRect().width, 'same width for either value').to.equal(w);
  });
});

describe('select: keyboard', () => {
  it('Down, Up, Enter, Space and Alt+Down open it with the current option active; focus stays on the trigger', async () => {
    for (const k of ['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Alt+ArrowDown']) {
      const el = mk(FRUIT, {props: {value: 'cherry'}});
      el.focus();
      if (k.startsWith('Alt')) { await sendKeys({down: 'Alt'}); await press('ArrowDown'); await sendKeys({up: 'Alt'}); } else await press(k === ' ' ? 'Space' : k);
      expect(await until(() => el.open), `${k} opens`).to.equal(true);
      await frames(3);
      expect(label(activeRow(el)), `${k}: the current option is active`).to.equal('Cherry');
      expect(deep(), `${k}: focus stays on the trigger`).to.equal(trigger(el));
      expect(trigger(el).getAttribute('aria-activedescendant')).to.equal(activeRow(el).id);
      el.hide();
      await until(() => !el.open);
      el.remove();
    }
  });

  it('arrows, Home, End and PageDown move the active row without wrapping; Enter chooses, closes and fires input then change once', async () => {
    const el = mk(many(12), {attrs: {search: 'never'}});
    const ev = events(el);
    el.focus();
    await press('ArrowDown');
    await until(() => el.open); await frames(3);
    expect(label(activeRow(el))).to.equal('Item 0');
    await press('ArrowUp');
    expect(label(activeRow(el)), 'no wrap at the top').to.equal('Item 0');
    await press('ArrowDown'); await press('ArrowDown');
    expect(label(activeRow(el))).to.equal('Item 2');
    await press('End');
    expect(label(activeRow(el))).to.equal('Item 11');
    await press('ArrowDown');
    expect(label(activeRow(el)), 'no wrap at the bottom').to.equal('Item 11');
    await press('Home');
    expect(label(activeRow(el))).to.equal('Item 0');
    await press('PageDown');
    expect(Number(label(activeRow(el)).split(' ')[1]), 'PageDown moves by a page').to.be.greaterThan(1);
    await press('Home'); await press('ArrowDown'); await press('ArrowDown');
    await press('Enter');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('v2');
    expect(ev).to.deep.equal(['input', 'change']);
    expect(deep(), 'focus is back on the trigger').to.equal(trigger(el));
  });

  it('Space chooses the active row when no typing is under way; Alt+Up chooses and closes', async () => {
    const el = mk(FRUIT);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown');
    await press('Space');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('banana');
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown');
    await sendKeys({down: 'Alt'}); await press('ArrowUp'); await sendKeys({up: 'Alt'});
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('cherry');
  });

  it('Escape closes without a change and restores focus; Tab closes without a change', async () => {
    const el = mk(FRUIT);
    const ev = events(el);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown'); await press('ArrowDown');
    await press('Escape');
    expect(await until(() => !el.open), 'Escape closes').to.equal(true);
    expect(el.value).to.equal('apple');
    expect(deep()).to.equal(trigger(el));
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown');
    await press('Tab');
    expect(await until(() => !el.open), 'Tab closes').to.equal(true);
    expect(el.value, 'Tab does not change the value').to.equal('apple');
    expect(ev).to.deep.equal([]);
  });

  it('type-ahead without a filter: letters move the active row, a repeated letter cycles, and a closed select opens on a letter', async () => {
    const el = mk([...'Apple,Avocado,Banana,Blueberry,Cherry'.split(',')].map(l => ({value: l, label: l})), {attrs: {search: 'never'}});
    el.focus();
    await press('KeyB');
    expect(await until(() => el.open), 'a letter opens').to.equal(true);
    await frames(3);
    expect(label(activeRow(el))).to.equal('Banana');
    await sleep(800);
    await press('KeyB');
    expect(label(activeRow(el)), 'the same letter steps on').to.equal('Blueberry');
    await sleep(800);
    await sendKeys({type: 'ch'});
    expect(label(activeRow(el)), 'a typed prefix finds its option').to.equal('Cherry');
    await sleep(800);
    await sendKeys({type: 'av'});
    expect(label(activeRow(el))).to.equal('Avocado');
  });

  it('keeps arrow-key reach on rows that are disabled with a reason, skips the ones without, and never chooses them', async () => {
    const el = mk([{value: 'a', label: 'A'}, {value: 'b', label: 'B', disabled: true}, {value: 'c', label: 'C', disabled: true, why: 'Needs a plan'}, {value: 'd', label: 'D'}]);
    const ev = events(el);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown');
    expect(label(activeRow(el)), 'B is skipped, C is reachable').to.equal('C');
    const c = activeRow(el);
    expect(c.getAttribute('aria-disabled')).to.equal('true');
    expect(c.getAttribute('aria-description')).to.equal('Needs a plan');
    expect(c.querySelector('.d').textContent, 'the reason is shown').to.equal('Needs a plan');
    expect(c.querySelector('.d').getAttribute('aria-hidden'), 'and read once: as the description, not also in the name').to.equal('true');
    await press('Enter');
    expect(el.open, 'a disabled row does not choose').to.equal(true);
    expect(ev).to.deep.equal([]);
    await press('ArrowDown');
    expect(label(activeRow(el))).to.equal('D');
    expect(rows(el)[1].getAttribute('aria-disabled')).to.equal('true');
  });

  it('RTL: the row layout mirrors, and the vertical keys are unchanged', async () => {
    document.documentElement.dir = 'rtl';
    const el = mk(FRUIT);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    const row = rows(el)[0].getBoundingClientRect(), ic = rows(el)[0].querySelector('.ck').getBoundingClientRect();
    expect(ic.left - row.left, 'the check sits at the inline end (left in RTL)').to.be.lessThan(row.right - ic.right);
    await press('ArrowDown');
    expect(label(activeRow(el))).to.equal('Banana');
    await press('Enter');
    expect(await until(() => el.value === 'banana')).to.equal(true);
  });
});

describe('select: pointer', () => {
  const center = el => { const r = el.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
  const click = el => executeServerCommand('mouse', {type: 'click', ...center(el)});

  it('click opens, clicking a row chooses and closes, clicking the trigger again or outside dismisses without a change', async () => {
    const el = mk(FRUIT);
    const ev = events(el);
    const out = document.createElement('button');
    out.textContent = 'outside';
    out.style.cssText = 'position:fixed;inset-block-start:2px;inset-inline-end:2px';
    document.body.append(out);
    made.push(out);
    await click(trigger(el));
    expect(await until(() => el.open), 'click opens').to.equal(true);
    await frames(3);
    await click(trigger(el));
    expect(await until(() => !el.open), 'a second click on the trigger closes it').to.equal(true);
    await sleep(100);
    expect(el.open, 'and it does not reopen').to.equal(false);
    await click(trigger(el));
    await until(() => el.open); await frames(3);
    await click(out);
    expect(await until(() => !el.open), 'click outside dismisses').to.equal(true);
    expect(ev).to.deep.equal([]);
    await click(trigger(el));
    await until(() => el.open); await frames(3);
    await click(rows(el)[2]);
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('cherry');
    expect(ev).to.deep.equal(['input', 'change']);
  });

  it('hovering moves the active row; a touch scroll or hover alone never chooses', async () => {
    const el = mk(many(30), {attrs: {search: 'never'}});
    const ev = events(el);
    el.show();
    await until(() => el.open); await frames(3);
    const r = rows(el)[3];
    await executeServerCommand('mouse', {type: 'move', ...center(r)});
    expect(await until(() => activeRow(el) === r)).to.equal(true);
    expect(trigger(el).getAttribute('aria-activedescendant')).to.equal(r.id);
    expect(ev).to.deep.equal([]);
    expect(el.open).to.equal(true);
  });

  it('a sheet (narrow or coarse): the options open as a sheet, the listbox owns focus, and Enter chooses', async () => {
    const el = mk(FRUIT, {attrs: {presentation: 'sheet', 'aria-label': 'Fruit'}});
    el.focus();
    await open(el);
    expect(popup(el).presentation).to.equal('sheet');
    expect(popup(el).matches(':state(sheet)')).to.equal(true);
    expect(deep(), 'the listbox holds focus').to.equal(root(el).querySelector('[role=listbox]'));
    await press('ArrowDown'); await press('ArrowDown');
    await press('Enter');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('cherry');
    expect(deep(), 'focus returns to the trigger').to.equal(trigger(el));
  });
});

describe('select: touch', () => {
  // Chromium: real touch pointers (CDP). Firefox cannot inject touch: a real mouse tap stands in, and the scroll case is skipped.
  const TOUCH = !navigator.userAgent.includes('Firefox');
  const at = el => { const r = el.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
  const tap = async el => {
    const p = at(el);
    if (TOUCH) { await executeServerCommand('touch', {type: 'down', id: 1, ...p}); await executeServerCommand('touch', {type: 'up', id: 1, ...p}); } else await executeServerCommand('mouse', {type: 'click', ...p});
  };
  afterEach(() => TOUCH && executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0}));

  it('a tap opens the sheet and a tap on a row chooses; dragging the list to scroll chooses nothing', async () => {
    const el = mk(many(60), {attrs: {presentation: 'sheet', search: 'never', 'aria-label': 'Items'}});
    const ev = events(el);
    await tap(trigger(el));
    expect(await until(() => el.open), 'a tap opens').to.equal(true);
    await frames(4);
    await Promise.all(popup(el).getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); // the sheet slides in: measure where it ends up
    await frames(2);
    expect(popup(el).presentation).to.equal('sheet');
    const surface = root(el).querySelector('.list');
    if (TOUCH) {
      const r = surface.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height * 0.7);
      await executeServerCommand('touch', {type: 'down', id: 1, x, y});
      for (let i = 1; i <= 8; i++) await executeServerCommand('touch', {type: 'move', id: 1, x, y: y - i * 25});
      await executeServerCommand('touch', {type: 'up', id: 1, x, y: y - 200});
      // the flick glides on after the finger lifts, for longer on Linux: a tap on a gliding list only stops it
      let last = -1;
      await sleep(150);
      for (let i = 0; i < 40 && surface.scrollTop !== last; i++) { last = surface.scrollTop; await sleep(100); }
      expect(surface.scrollTop, 'the list scrolled').to.be.greaterThan(40);
      expect(el.open, 'a scroll chose nothing and did not close').to.equal(true);
      expect(ev).to.deep.equal([]);
    }
    const s = surface.getBoundingClientRect(), shown = rows(el).find(r => { const b = r.getBoundingClientRect(); return r.getAttribute('aria-selected') === 'false' && b.top > s.top + 40 && b.bottom < s.bottom - 10; });
    await tap(shown ?? rows(el)[2]);
    expect(await until(() => !el.open), 'a tap on a row chooses and closes').to.equal(true);
    expect(ev).to.deep.equal(['input', 'change']);
  });
});

describe('select: adaptive search', () => {
  it('no filter at 8 options (type-ahead instead); the filter appears above 8; search and search-threshold override', async () => {
    const a = mk(many(8)), b = mk(many(9)), c = mk(many(3), {attrs: {search: 'always'}}), d = mk(many(40), {attrs: {search: 'never'}}), e = mk(many(5), {attrs: {'search-threshold': '4'}});
    const vis = async el => { await open(el); const v = !root(el).querySelector('.filter').hidden; el.hide(); await until(() => !el.open); return v; };
    expect(await vis(a), '8 options').to.equal(false);
    expect(await vis(b), '9 options').to.equal(true);
    expect(await vis(c), 'always').to.equal(true);
    expect(await vis(d), 'never').to.equal(false);
    expect(await vis(e), 'threshold 4, 5 options').to.equal(true);
  });

  it('the filter is the flat field: no box, and a 1px line under it only while results follow', async () => {
    const el = mk(many(30));
    await open(el);
    const f = filter(el), box = root(el).querySelector('.filter');
    expect(getComputedStyle(f).borderTopWidth, 'no box').to.equal('0px');
    expect(getComputedStyle(f).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(box).borderBottomWidth, 'results follow').to.equal('1px');
    f.value = 'zzzz'; f.dispatchEvent(new Event('input', {bubbles: true}));
    await until(() => root(el).querySelector('.list').childElementCount === 0);
    expect(getComputedStyle(box).borderBottomWidth, 'no results: no line').to.equal('0px');
  });

  it('the filter owns focus (aria-activedescendant into the listbox); typing filters on label and detail with highlighted matches', async () => {
    const el = mk([
      {value: 'a', label: 'Alpha', detail: 'first'}, {value: 'b', label: 'Beta'}, {value: 'c', label: 'Gamma', detail: 'third beta'}, {value: 'd', label: 'Épsilon'},
      ...many(6),
    ], {attrs: {'aria-label': 'Greek'}});
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    expect(deep(), 'the filter has focus').to.equal(filter(el));
    expect(filter(el).getAttribute('role')).to.equal('combobox');
    await sendKeys({type: 'beta'});
    expect(await until(() => rows(el).length === 2)).to.equal(true);
    expect(labels(el)).to.deep.equal(['Beta', 'Gamma']);
    expect(rows(el)[0].querySelector('mark').textContent.toLowerCase(), 'the label match is marked').to.equal('beta');
    expect(rows(el)[1].querySelector('.d mark'), 'the detail match is marked').to.be.ok;
    expect(filter(el).getAttribute('aria-activedescendant')).to.equal(rows(el)[0].id);
    await press('ArrowDown');
    expect(label(activeRow(el))).to.equal('Gamma');
    await press('Enter');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('c');
    expect(deep(), 'focus back on the trigger').to.equal(trigger(el));
  });

  it('matching ignores case and accents; "No matches" shows when nothing matches; clearing restores the list with the current option active', async () => {
    const el = mk([{value: 'e', label: 'Épsilon'}, ...many(9)], {props: {value: 'v5'}});
    await open(el);
    expect(label(activeRow(el)), 'opens on the current option').to.equal('Item 5');
    await sendKeys({type: 'EPSI'});
    expect(await until(() => rows(el).length === 1)).to.equal(true);
    expect(label(rows(el)[0])).to.equal('Épsilon');
    for (let i = 0; i < 4; i++) await press('Backspace');
    await sendKeys({type: 'zzz'});
    expect(await until(() => rows(el).length === 0)).to.equal(true);
    expect(root(el).querySelector('.msg').textContent).to.equal('No matches');
    expect(filter(el).hasAttribute('aria-activedescendant')).to.equal(false);
    for (let i = 0; i < 3; i++) await press('Backspace');
    expect(await until(() => rows(el).length === 10)).to.equal(true);
    expect(root(el).querySelector('.msg').textContent).to.equal('');
    expect(label(activeRow(el)), 'the current option is active again').to.equal('Item 5');
    const surface = root(el).querySelector('.list'), a = activeRow(el).getBoundingClientRect(), s = surface.getBoundingClientRect();
    expect(a.top >= s.top - 1 && a.bottom <= s.bottom + 1, 'and in view').to.equal(true);
  });

  it('Space types in the filter; Escape closes and restores focus; Tab closes and leaves the value', async () => {
    const el = mk([{value: 'x', label: 'New York'}, ...many(9)]);
    const ev = events(el);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await sendKeys({type: 'new y'});
    expect(await until(() => rows(el).length === 1)).to.equal(true);
    expect(filter(el).value).to.equal('new y');
    await press('Escape');
    expect(await until(() => !el.open)).to.equal(true);
    expect(deep()).to.equal(trigger(el));
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('Tab');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('x');
    expect(ev).to.deep.equal([]);
    expect(filter(el).value, 'the filter is cleared for the next time').to.equal('');
  });

  it('typing a letter on a closed searchable select opens it with that letter in the filter', async () => {
    const el = mk(many(12));
    el.focus();
    await press('KeyI');
    expect(await until(() => el.open)).to.equal(true);
    expect(filter(el).value).to.equal('i');
  });

  it('async options: always searchable; asked on open and per query (signal passed); loading and error states', async () => {
    const calls = [];
    let fail = false, finishFirst;
    const first = new Promise(resolve => { finishFirst = resolve; });
    const el = mk(null, {props: {options: async (q, {signal}) => {
      calls.push([q, signal]);
      if (calls.length === 1) await first;
      if (fail) throw new Error('down');
      return many(30).filter(o => o.label.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
    }}});
    el.focus();
    await press('ArrowDown');
    await until(() => el.open);
    expect(root(el).querySelector('.filter').hidden, 'a filter even for a short list').to.equal(false);
    expect(root(el).querySelector('.msg').textContent).to.equal('Loading…');
    finishFirst();
    expect(await until(() => rows(el).length === 5)).to.equal(true);
    expect(calls[0][0]).to.equal('');
    const input = filter(el);
    for (const char of 'item 2') {
      input.value += char;
      input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true}));
    }
    expect(await until(() => rows(el).length === 5 && label(rows(el)[0]) === 'Item 2', 3000)).to.equal(true);
    expect(calls.map(([query]) => query), 'a typing burst is debounced').to.deep.equal(['', 'item 2']);
    await press('Enter');
    expect(await until(() => !el.open)).to.equal(true);
    expect(el.value).to.equal('v2');
    expect(root(el).querySelector('.value').textContent, 'the trigger shows the chosen label').to.equal('Item 2');
    fail = true;
    await press('ArrowDown');
    await until(() => el.open);
    expect(await until(() => root(el).querySelector('.msg').textContent === 'Could not load options')).to.equal(true);
    expect(rows(el).length).to.equal(0);
  });

  it('1,000 options: renders each visible row once and reuses the rows for arrow navigation', async () => {
    const rendered = [];
    const el = mk(many(1000), {props: {renderOption: option => { rendered.push(option.value); }}});
    el.focus();
    await press('ArrowDown');
    expect(await until(() => el.open && root(el).activeElement === filter(el))).to.equal(true);
    expect(rows(el).length).to.equal(1000);
    expect(rendered).to.deep.equal(many(1000).map(option => option.value));

    const input = filter(el);
    rendered.length = 0;
    input.value = 'item 99';
    input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true}));
    const matches = [99, ...Array.from({length: 10}, (_, i) => 990 + i)];
    expect(labels(el)).to.deep.equal(matches.map(i => `Item ${i}`));
    expect(rendered).to.deep.equal(matches.map(i => `v${i}`));

    const filtered = rows(el);
    for (let i = 0; i < 10; i++) {
      input.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, composed: true, cancelable: true}));
    }
    expect(activeRow(el)).to.equal(filtered.at(-1));
    expect(input.getAttribute('aria-activedescendant')).to.equal(filtered.at(-1).id);
    expect(rows(el).every((row, i) => row === filtered[i])).to.equal(true);
    expect(rendered.length, 'arrows draw no new rows').to.equal(matches.length);
  });
});

describe('select: options, rendering and groups', () => {
  it('options come from data, a cell (it follows), or child <option> and <optgroup> elements (it follows)', async () => {
    const c = cell([{value: 1, label: 'One'}]);
    const a = mk(c);
    expect(a.choices.map(o => o.label)).to.deep.equal(['One']);
    c.setValue([{value: 1, label: 'One'}, {value: 2, label: 'Two'}]);
    expect(a.choices.map(o => o.label)).to.deep.equal(['One', 'Two']);
    const b = mk(null, {html: '<option value="s">Small</option><optgroup label="Big"><option value="l" selected>Large</option><option value="x" disabled>Huge</option></optgroup>'});
    await frames(2);
    expect(b.value).to.equal('l');
    b.focus();
    await open(b);
    expect(labels(b)).to.deep.equal(['Small', 'Large', 'Huge']);
    const g = root(b).querySelector('[role=group]');
    expect(g.querySelector('.g').textContent).to.equal('Big');
    expect(g.getAttribute('aria-labelledby')).to.equal(g.querySelector('.g').id);
    expect(rows(b)[2].getAttribute('aria-disabled')).to.equal('true');
    b.append(Object.assign(document.createElement('option'), {value: 'n', textContent: 'New'}));
    expect(await until(() => rows(b).length === 4)).to.equal(true);
    b.remove();
  });

  it('values keep their type: a number option gives a number, and the form value is its text', async () => {
    const el = mk([{value: 1, label: 'One'}, {value: 2, label: 'Two'}], {attrs: {name: 'n'}});
    el.choose(2);
    same(el.value, 2, 'a number');
    const form = document.createElement('form');
    document.body.append(form); made.push(form);
    form.append(el);
    expect(new FormData(form).get('n')).to.equal('2');
  });

  it('groups: a labelled group per heading, in order', async () => {
    const el = mk([{value: 'a', label: 'Apple', group: 'Fruit'}, {value: 'b', label: 'Beet', group: 'Veg'}, {value: 'c', label: 'Carrot', group: 'Veg'}]);
    await open(el);
    const groups = [...root(el).querySelectorAll('[role=group]')];
    expect(groups.map(g => g.querySelector('.g').textContent)).to.deep.equal(['Fruit', 'Veg']);
    expect(groups[1].querySelectorAll('[role=option]').length).to.equal(2);
  });

  it('icon and detail: a ui icon name or a node, in the rows and the trigger; the selected row has a check and aria-selected', async () => {
    const node = document.createElement('i');
    node.className = 'dot';
    const el = mk([{value: 'a', label: 'Alpha', icon: 'search', detail: '12 ms'}, {value: 'b', label: 'Beta', icon: node, detail: 'slow'}], {props: {value: 'a'}});
    expect(root(el).querySelector('.value x3-icon').getAttribute('key')).to.equal('search');
    expect(root(el).querySelector('.value .d').textContent).to.equal('12 ms');
    await open(el);
    expect(rows(el)[0].getAttribute('aria-selected')).to.equal('true');
    expect(rows(el)[1].getAttribute('aria-selected')).to.equal('false');
    expect(rows(el)[1].querySelector('i.dot'), 'a node is cloned in').to.be.ok;
    expect(rows(el)[0].querySelector('.d').textContent).to.equal('12 ms');
    const ck = rows(el)[0].querySelector('.ck');
    expect(getComputedStyle(ck).visibility, 'checked').to.equal('visible');
    expect(getComputedStyle(rows(el)[1].querySelector('.ck')).visibility).to.equal('hidden');
  });

  it('renderOption and renderValue draw the content; the row keeps role=option, aria-selected, and its name from the text', async () => {
    const seen = [];
    const el = mk([{value: 'r', label: 'Red', hex: '#c00'}, {value: 'g', label: 'Green', hex: '#0a0'}], {props: {
      value: 'g',
      renderOption: (o, st) => { seen.push(st); const s = document.createElement('span'); s.innerHTML = `<b class="sw" style="display:inline-block;inline-size:1em;block-size:1em;background:${o.hex}"></b> <span class="t">${o.label}</span>`; return s; },
      renderValue: o => Object.assign(document.createElement('b'), {textContent: `■ ${o.label}`}),
    }});
    expect(root(el).querySelector('.value').textContent).to.equal('■ Green');
    await open(el);
    expect(rows(el).map(r => r.getAttribute('role'))).to.deep.equal(['option', 'option']);
    expect(rows(el).map(r => r.getAttribute('aria-selected'))).to.deep.equal(['false', 'true']);
    expect(rows(el).map(label)).to.deep.equal(['Red', 'Green']);
    expect(rows(el)[0].querySelector('.sw')).to.be.ok;
    expect(seen.some(s => s.selected === true) && seen.every(s => 'query' in s && 'active' in s)).to.equal(true);
  });
});

describe('select: forms', () => {
  const form = html => {
    const f = document.createElement('form');
    f.innerHTML = html;
    document.body.append(f);
    made.push(f);
    return f;
  };

  it('is form-associated: name and value submit, an unnamed or disabled one does not', async () => {
    const f = form('<x3-select name="fruit"></x3-select><x3-select name="off" disabled></x3-select><x3-select></x3-select>');
    const [a, off, nameless] = f.querySelectorAll('x3-select');
    for (const s of [a, off, nameless]) s.options = FRUIT;
    expect(new FormData(f).get('fruit'), 'the default is the first option, like native').to.equal('apple');
    a.value = 'date';
    expect(new FormData(f).get('fruit')).to.equal('date');
    expect([...new FormData(f).keys()]).to.deep.equal(['fruit']);
    expect(a.form).to.equal(f);
    expect(f.elements.fruit).to.equal(a);
  });

  it('required: empty is :invalid with a message, choosing makes it valid; reset goes back to the initial value', async () => {
    const f = form('<x3-select name="s" required placeholder="Choose" aria-label="S"></x3-select>');
    const s = f.querySelector('x3-select');
    s.options = FRUIT;
    expect(s.matches(':invalid'), ':invalid while empty').to.equal(true);
    expect(s.validity.valueMissing).to.equal(true);
    expect(s.checkValidity()).to.equal(false);
    expect(s.validationMessage).to.equal('Choose an option');
    s.focus();
    await press('ArrowDown'); await until(() => s.open); await frames(3);
    await press('Enter');
    await until(() => !s.open);
    expect(s.value).to.equal('apple');
    expect(s.matches(':valid')).to.equal(true);
    expect(new FormData(f).get('s')).to.equal('apple');
    f.reset();
    expect(s.value, 'reset to empty').to.equal('');
    expect(s.matches(':invalid')).to.equal(true);
    const g = form('<x3-select name="t" value="cherry"></x3-select>');
    const t = g.querySelector('x3-select');
    t.options = FRUIT;
    t.value = 'date';
    g.reset();
    expect(t.value, 'reset to the value attribute').to.equal('cherry');
    const h = form('<x3-select name="u"><option value="a">A</option><option value="b" selected>B</option></x3-select>');
    const u = h.querySelector('x3-select');
    await frames(2);
    expect(u.value).to.equal('b');
    u.value = 'a';
    h.reset();
    expect(u.value, 'reset to the selected child').to.equal('b');
  });

  it('a disabled one neither opens nor takes focus; a disabled fieldset disables it', async () => {
    const f = form('<fieldset disabled><x3-select name="a"></x3-select></fieldset><x3-select name="b" disabled></x3-select>');
    const [a, b] = f.querySelectorAll('x3-select');
    a.options = FRUIT; b.options = FRUIT;
    a.show(); b.show();
    expect(a.open || b.open).to.equal(false);
    expect(trigger(b).getAttribute('aria-disabled')).to.equal('true');
    expect(trigger(b).tabIndex).to.equal(-1);
    expect(trigger(a).getAttribute('aria-disabled'), 'a disabled fieldset').to.equal('true');
    expect(new FormData(f).has('a')).to.equal(false);
  });

  it('programmatic value changes fire no events', async () => {
    const el = mk(FRUIT);
    const ev = events(el);
    el.value = 'date';
    el.choose('cherry');
    expect(el.value).to.equal('cherry');
    expect(ev, 'choose() is a user-style change').to.deep.equal(['input', 'change']);
    ev.length = 0;
    el.value = 'apple';
    expect(ev).to.deep.equal([]);
  });
});

describe('select: forced colours and theming', () => {
  it('forced colours: the active row is Highlight on HighlightText and the check shows on the selected row', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    const el = mk(FRUIT, {props: {value: 'banana'}});
    await open(el);
    await frames(3);
    const act = activeRow(el), sel = rows(el)[1];
    await executeServerCommand('mouse', {type: 'move', ...(r => ({x: Math.round(r.left + 8), y: Math.round(r.top + r.height / 2)}))(rows(el)[2].getBoundingClientRect())});
    await until(() => activeRow(el) === rows(el)[2]);
    const a = getComputedStyle(activeRow(el));
    const canvas = getComputedStyle(popup(el).shadowRoot.querySelector('.surface')).backgroundColor;
    expect(a.backgroundColor, 'the active row is not the canvas').to.not.equal(canvas);
    expect(a.color).to.not.equal(a.backgroundColor);
    expect(getComputedStyle(sel.querySelector('.ck')).visibility).to.equal('visible');
    expect(getComputedStyle(sel.querySelector('.ck x3-icon')).color, 'the check is not invisible against its row').to.not.equal(getComputedStyle(sel).backgroundColor);
    expect(act).to.be.ok;
    const t = getComputedStyle(trigger(el));
    expect(t.borderTopColor, 'the trigger border is a system colour').to.not.equal('rgba(0, 0, 0, 0)');
  });

  it('exposes parts for the trigger, chevron, popup, rows, check, icon, detail, group label and filter', async () => {
    const el = mk([{value: 'a', label: 'A', icon: 'search', detail: 'd', group: 'G'}, ...many(9)]);
    await open(el);
    const parts = new Set([...root(el).querySelectorAll('[part]')].flatMap(p => p.getAttribute('part').split(/\s+/)));
    for (const p of ['trigger', 'value', 'chevron', 'popup', 'row', 'check', 'icon', 'detail', 'label', 'group-label', 'filter', 'list', 'message']) expect(parts.has(p), p).to.equal(true);
    expect(popup(el).getAttribute('exportparts')).to.include('popup-surface');
  });

  it('hard-coded colours are absent: the sheet uses tokens and system colours only', () => {
    const css = [...mk(FRUIT).shadowRoot.adoptedStyleSheets.at(-1).cssRules].map(r => r.cssText).join('\n');
    expect(css).to.not.match(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|color-mix/i);
  });
});

describe('select: in a toolbar and in fields', () => {
  it('a toolbar folds an x3-select into More as a submenu of radio rows, and choosing one changes the select', async () => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'inline-size:600px';
    wrap.innerHTML = '<x3-toolbar aria-label="T"><button type="button" aria-label="A" data-priority="1" style="inline-size:40px;padding:0">A</button><x3-select aria-label="Text size"></x3-select></x3-toolbar>';
    document.body.append(wrap);
    made.push(wrap);
    const bar = wrap.firstElementChild, sel = bar.querySelector('x3-select');
    sel.options = ['Body', 'Large', 'Heading one'].map(v => ({value: v, label: v}));
    bar.refresh();
    await frames(3);
    expect(sel.hidden, 'shown while it fits').to.equal(false);
    wrap.style.inlineSize = '60px';
    expect(await until(() => sel.hidden)).to.equal(true);
    expect(bar.folded).to.include(sel);
    const menu = bar.shadowRoot.querySelector('x3-menu'), more = bar.shadowRoot.querySelector('.more');
    const row = [...menu.querySelectorAll(':scope>button')].find(r => r.textContent.includes('Text size'));
    expect(row, 'an entry named by aria-label').to.be.ok;
    expect(row.querySelector('.why').textContent, 'shows the current value').to.equal('Body');
    const ev = events(sel);
    more.focus(); more.click();
    expect(await until(() => menu.open)).to.equal(true);
    const radios = [...row.nextElementSibling.children];
    expect(radios.map(r => r.getAttribute('role'))).to.deep.equal(['menuitemradio', 'menuitemradio', 'menuitemradio']);
    expect(radios.map(r => r.getAttribute('aria-checked'))).to.deep.equal(['true', 'false', 'false']);
    radios[2].click();
    expect(sel.value).to.equal('Heading one');
    expect(ev).to.deep.equal(['input', 'change']);
  });

  it('a select in a toolbar is quiet: no border or fill at rest, the state layer on hover, still a combobox', async () => {
    const wrap = document.createElement('div');
    wrap.style.inlineSize = '600px';
    wrap.innerHTML = '<x3-toolbar aria-label="T"><button type="button" aria-label="A" data-priority="1">A</button><x3-select aria-label="Text size"></x3-select></x3-toolbar>';
    document.body.append(wrap); made.push(wrap);
    const sel = wrap.querySelector('x3-select');
    sel.options = FRUIT;
    await frames(4);
    const t = trigger(sel), alone = mk(FRUIT);
    expect(t.getAttribute('role')).to.equal('combobox');
    expect(getComputedStyle(t).borderTopColor, 'no border at rest').to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(t).backgroundColor, 'no fill at rest').to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(trigger(alone)).borderTopColor, 'a select outside a toolbar keeps its field').to.not.equal('rgba(0, 0, 0, 0)');
    expect(t.querySelector('.chev'), 'the chevron stays').to.be.ok;
  });

  it('a toolbar keeps an x3-select in the arrow-key order, with Up and Down left to the select', async () => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'inline-size:600px';
    wrap.innerHTML = '<x3-toolbar aria-label="T"><button type="button" aria-label="A" style="inline-size:40px;padding:0">A</button><x3-select aria-label="S"></x3-select><button type="button" aria-label="B" style="inline-size:40px;padding:0">B</button></x3-toolbar>';
    document.body.append(wrap);
    made.push(wrap);
    const bar = wrap.firstElementChild, sel = bar.querySelector('x3-select'), [a, b] = bar.querySelectorAll('button');
    sel.options = FRUIT;
    bar.refresh();
    await frames(3);
    a.focus();
    await press('ArrowRight');
    expect(document.activeElement, 'the arrow reaches the select').to.equal(sel);
    await press('ArrowRight');
    expect(document.activeElement, 'and moves on from it').to.equal(b);
  });

  it('the fields choice control is an x3-select over the options cell, written through set() on change only', async () => {
    const fl = fields, value = cell('b'), opts = cell([{value: 'a', label: 'A'}, {value: 'b', label: 'B'}]), writes = [];
    const el = fl.control({id: 'f', label: 'Pick', type: 'choice', options: opts}, {cell: value, set: v => { writes.push(v); value.setValue(v); }, surface: 'row'});
    expect(el.localName).to.equal('x3-select');
    document.body.append(el);
    made.push(el);
    await until(() => customElements.get('x3-select') && root(el));
    await frames(3);
    expect(el.value).to.equal('b');
    expect(trigger(el).getAttribute('aria-label')).to.equal('Pick');
    value.setValue('a');
    expect(el.value, 'follows the cell').to.equal('a');
    expect(writes, 'a cell change is not a write').to.deep.equal([]);
    opts.setValue([{value: 'a', label: 'A'}, {value: 'b', label: 'B'}, {value: 'c', label: 'C'}]);
    expect(el.choices.length).to.equal(3);
    el.focus();
    await press('ArrowDown'); await until(() => el.open); await frames(3);
    await press('ArrowDown'); await press('ArrowDown');
    await press('Enter');
    expect(await until(() => writes.length === 1)).to.equal(true);
    expect(writes).to.deep.equal(['c']);
  });

  it('fields controls share --x3-field-inline-size', async () => {
    const wrap = document.createElement('div');
    wrap.style.cssText = '--x3-field-inline-size:11rem;display:grid;justify-items:start;gap:4px';
    document.body.append(wrap);
    made.push(wrap);
    const fl = fields;
    if (!document.adoptedStyleSheets.includes(adaptiveFields(document))) document.adoptedStyleSheets = [...document.adoptedStyleSheets, adaptiveFields(document)];
    const mkc = (f, v) => fl.control(f, {cell: cell(v), set() {}, surface: 'panel'});
    const els = [mkc({id: 't', label: 'T', type: 'text'}, 'x'), mkc({id: 'n', label: 'N', type: 'number'}, 1), mkc({id: 'c', label: 'C', type: 'choice', options: FRUIT}, 'apple'),
      mkc({id: 'r', label: 'R', type: 'range', min: 0, max: 10}, 3), mkc({id: 'k', label: 'K', type: 'color'}, '#336699')];
    wrap.append(...els);
    await until(() => customElements.get('x3-select'));
    await frames(3);
    const want = 11 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const e of els) expect(e.getBoundingClientRect().width, e.localName + (e.type ?? '')).to.be.closeTo(want, 1);
  });
});

const rgb = c => { const x = document.createElement('canvas').getContext('2d', {willReadFrequently: true}); x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const inView = (el, row) => { const l = root(el).querySelector('.list').getBoundingClientRect(), r = row.getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; };

describe('select: trial round 1 fixes', () => {
  it('a select in a wrapping <label> is named by the label text alone, not by its options; the listbox agrees', async () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<label>Priority <x3-select><option>Low</option><option>Normal</option><option>High</option></x3-select></label><span id="n">Size <x3-select id="in"><option>S</option><option>L</option></x3-select></span><x3-select id="lb" aria-labelledby="n"></x3-select>';
    document.body.append(wrap);
    made.push(wrap);
    const [a] = wrap.querySelectorAll('x3-select'), lb = wrap.querySelector('#lb');
    lb.options = FRUIT;
    await frames(2);
    a.focus();
    expect(trigger(a).getAttribute('aria-label')).to.equal('Priority');
    expect(root(a).querySelector('[role=listbox]').getAttribute('aria-label')).to.equal('Priority');
    lb.focus();
    expect(trigger(lb).getAttribute('aria-label'), 'aria-labelledby over a container of another select').to.equal('Size');
  });

  it('opening scrolls the current option into view once the popup is placed; clearing the filter does it again', async () => {
    const el = mk(many(40), {props: {value: 'v30'}, attrs: {'aria-label': 'Long'}});
    el.focus();
    await open(el);
    expect(await until(() => activeRow(el) && inView(el, activeRow(el)), 1500), 'the current option is in view').to.equal(true);
    expect(label(activeRow(el))).to.equal('Item 30');
    expect(root(el).querySelector('.list').scrollTop, 'the list scrolled').to.be.greaterThan(0);
    await sendKeys({type: 'item 1'});
    await until(() => rows(el).length < 40);
    for (let i = 0; i < 6; i++) await press('Backspace');
    expect(await until(() => rows(el).length === 40)).to.equal(true);
    expect(await until(() => label(activeRow(el)) === 'Item 30' && inView(el, activeRow(el)), 1500), 'in view again').to.equal(true);
  });

  it('a long value truncates inside the trigger: the control shrinks to its cell and the chevron and icon stay visible', async () => {
    const long = 'Portuguese (Brazil) - Community translation with regional terminology and more';
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;inline-size:200px;--x3-field-inline-size:100%';
    document.body.append(grid);
    made.push(grid);
    const flex = document.createElement('div');
    flex.style.cssText = 'display:flex;inline-size:200px;gap:4px';
    document.body.append(flex);
    made.push(flex);
    const mkIn = (parent, icon) => mk([{value: 'a', label: 'Short', ...(icon && {icon: 'search'})}, {value: 'l', label: long, ...(icon && {icon: 'search'})}], {props: {value: 'l'}, parent});
    const els = [mkIn(grid), mkIn(grid, true), mkIn(flex)];
    await frames(3);
    for (const [i, el] of els.entries()) {
      const h = el.getBoundingClientRect(), c = root(el).querySelector('.chev').getBoundingClientRect(), v = root(el).querySelector('.value');
      expect(h.width, `#${i} fits its cell`).to.be.at.most(201);
      expect(c.right <= h.right + 1 && c.left >= h.left - 1 && c.width > 0, `#${i} the chevron is inside the control`).to.equal(true);
      const tt = v.querySelector('.t');
      expect(tt.scrollWidth > tt.clientWidth, `#${i} the value is truncated`).to.equal(true);
    }
    const ic = root(els[1]).querySelector('.value .ic').getBoundingClientRect(), t = els[1].getBoundingClientRect();
    expect(ic.width > 0 && ic.left >= t.left && ic.right <= t.right, 'the icon stays visible').to.equal(true);
    document.documentElement.style.fontSize = '200%';
    await frames(3);
    const w = els[0].getBoundingClientRect().width;
    document.documentElement.style.fontSize = '';
    expect(w, 'also at 200% text').to.be.at.most(201);
  });

  it('a touch-initiated open gives the sheet and leaves search unfocused; a mouse open is a popover with focus in the filter', async () => {
    const el = mk(many(30), {attrs: {'aria-label': 'Items'}});
    const down = type => trigger(el).dispatchEvent(new PointerEvent('pointerdown', {pointerType: type, bubbles: true, composed: true}));
    down('touch');
    trigger(el).click();
    expect(await until(() => el.open)).to.equal(true);
    await frames(3);
    expect(popup(el).presentation, 'a sheet').to.equal('sheet');
    expect(deep(), 'the filter is not focused').to.not.equal(filter(el));
    expect(root(el).querySelector('.filter').hidden, 'the filter is there to tap').to.equal(false);
    el.hide();
    await until(() => !el.open);
    down('mouse');
    trigger(el).click();
    expect(await until(() => el.open)).to.equal(true);
    await frames(3);
    expect(popup(el).presentation, 'a popover').to.equal('popover');
    expect(deep(), 'focus in the filter').to.equal(filter(el));
    el.hide();
    await until(() => !el.open);
    await frames(3);
    down('touch');
    el.focus();
    await press('ArrowDown');
    expect(await until(() => el.open)).to.equal(true);
    await frames(3);
    expect(popup(el).presentation, 'a stale touch does not decide a keyboard open').to.equal('popover');
  });

  it('the filter shows a search icon and a placeholder', async () => {
    const el = mk(many(12));
    await open(el);
    expect(filter(el).placeholder).to.equal('Search options');
    const ic = root(el).querySelector('.filter .si x3-icon');
    expect(ic.getAttribute('key')).to.equal('search');
    const i = ic.getBoundingClientRect(), f = filter(el).getBoundingClientRect();
    expect(i.width > 0 && i.left >= f.left && i.right <= f.right, 'inside the field').to.equal(true);
    expect(getComputedStyle(filter(el)).paddingInlineStart, 'the text clears the icon').to.not.equal('0px');
  });

  it('a sheet keeps its grip, title and filter fixed; only the options scroll', async () => {
    const el = mk(many(60), {attrs: {presentation: 'sheet', 'aria-label': 'Items'}});
    await open(el);
    await Promise.all(popup(el).getAnimations({subtree: true}).map(a => a.finished.catch(() => {})));
    await frames(2);
    const list = root(el).querySelector('.list'), surface = popup(el).shadowRoot.querySelector('.surface'), box = root(el).querySelector('.filter'), grip = popup(el).shadowRoot.querySelector('.grip');
    const before = [box.getBoundingClientRect().top, grip.getBoundingClientRect().top];
    list.scrollTop = 400;
    await frames(2);
    expect(list.scrollTop).to.be.greaterThan(100);
    expect(surface.scrollTop, 'the sheet itself does not scroll').to.equal(0);
    expect([box.getBoundingClientRect().top, grip.getBoundingClientRect().top], 'filter and grip stay put').to.deep.equal(before);
  });

  it('after a failed submit the trigger is marked invalid and described by the reason, until the value is valid; reset clears it', async () => {
    const f = document.createElement('form');
    f.innerHTML = '<x3-select name="s" required placeholder="Choose" aria-label="S"></x3-select>';
    document.body.append(f);
    made.push(f);
    const s = f.querySelector('x3-select');
    s.options = FRUIT;
    expect(trigger(s).hasAttribute('aria-invalid'), 'not before the user tries').to.equal(false);
    const base = getComputedStyle(trigger(s)).borderTopColor;
    f.requestSubmit();
    expect(await until(() => trigger(s).getAttribute('aria-invalid') === 'true')).to.equal(true);
    expect(trigger(s).getAttribute('aria-description')).to.include('Choose an option');
    expect(getComputedStyle(trigger(s)).borderTopColor, 'error styling').to.not.equal(base);
    s.choose('apple');
    expect(trigger(s).hasAttribute('aria-invalid'), 'valid again').to.equal(false);
    expect(trigger(s).hasAttribute('aria-description')).to.equal(false);
    s.value = '';
    f.requestSubmit();
    await until(() => trigger(s).hasAttribute('aria-invalid'));
    f.reset();
    expect(trigger(s).hasAttribute('aria-invalid'), 'reset clears it').to.equal(false);
    const app = mk(FRUIT, {attrs: {'aria-invalid': 'true', 'aria-errormessage': 'e', 'aria-label': 'A'}});
    expect(trigger(app).getAttribute('aria-invalid'), 'apps can still set it').to.equal('true');
  });

  it('one Tab from the filter closes the list and moves focus to the next control; Shift+Tab to the previous', async () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<button id="before">before</button><x3-select aria-label="L"></x3-select><button id="after">after</button>';
    document.body.append(wrap);
    made.push(wrap);
    const el = wrap.querySelector('x3-select');
    el.options = many(12);
    await frames(2);
    el.focus();
    await press('ArrowDown');
    await until(() => el.open); await frames(3);
    expect(deep()).to.equal(filter(el));
    await press('Tab');
    expect(await until(() => !el.open)).to.equal(true);
    await frames(3);
    expect(deep(), 'one Tab reaches the next control').to.equal(wrap.querySelector('#after'));
    el.focus();
    await press('ArrowDown');
    await until(() => el.open); await frames(3);
    await sendKeys({down: 'Shift'}); await press('Tab'); await sendKeys({up: 'Shift'});
    expect(await until(() => !el.open)).to.equal(true);
    await frames(3);
    expect(deep(), 'Shift+Tab reaches the previous control').to.equal(wrap.querySelector('#before'));
  });

  it('forced colours: the selected row and the active row look different, and detail text follows its row', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    const el = mk([{value: 'p', label: 'Python', detail: '1991'}, {value: 'r', label: 'Rust', detail: '2010'}, {value: 'g', label: 'Go', detail: '2009'}], {props: {value: 'p'}});
    el.focus();
    await open(el);
    await press('ArrowDown');
    await frames(3);
    const [sel, act] = [rows(el)[0], rows(el)[1]];
    expect(sel.hasAttribute('data-active')).to.equal(false);
    expect(act.hasAttribute('data-active')).to.equal(true);
    const a = getComputedStyle(act), s = getComputedStyle(sel);
    expect(s.backgroundColor, 'the selected row is not drawn as active').to.not.equal(a.backgroundColor);
    expect(getComputedStyle(act.querySelector('.d')).color, 'detail on Highlight is its text colour').to.equal(a.color);
    expect(getComputedStyle(sel.querySelector('.d')).color, 'detail on the selected row is its text colour').to.equal(s.color);
    expect(s.outlineStyle, 'the selected row is outlined').to.not.equal('none');
  });

  it('a disabled option keeps its reason at 4.5:1 (light and dark), dims only the label, and announces the reason once', async () => {
    for (const scheme of ['light', 'dark']) {
      await executeServerCommand('media', {colorScheme: scheme});
      const el = mk([{value: 'a', label: 'Alpha'}, {value: 'h', label: 'Haskell', disabled: true, why: 'Not supported yet'}]);
      await open(el);
      await Promise.all(popup(el).getAnimations({subtree: true}).map(a => a.finished.catch(() => {})));
      await frames(2);
      const row = rows(el)[1], why = row.querySelector('.d');
      for (let n = why; n && n !== document; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode) if (n.nodeType === 1) expect(getComputedStyle(n).opacity, `${scheme}: no opacity on ${n.localName}`).to.equal('1');
      const bg = getComputedStyle(popup(el).shadowRoot.querySelector('.surface')).backgroundColor;
      expect(contrast(getComputedStyle(why).color, bg), `${scheme}: the reason`).to.be.at.least(4.5);
      expect(getComputedStyle(row.querySelector('.t')).color, 'the label is dimmed').to.not.equal(getComputedStyle(rows(el)[0].querySelector('.t')).color);
      expect(row.getAttribute('aria-description')).to.equal('Not supported yet');
      expect(why.getAttribute('aria-hidden'), 'hidden from the name').to.equal('true');
      el.hide();
      await until(() => !el.open);
    }
  });

  it('an ungrouped option after a group is set apart by a separator; options before any group are not', async () => {
    const el = mk([{value: 'n', label: 'None'}, {value: 'a', label: 'JavaScript', group: 'Compiled'}, {value: 'b', label: 'Rust', group: 'Compiled'}, {value: 'c', label: 'Haskell'}]);
    await open(el);
    const kids = [...root(el).querySelector('[role=listbox]').children];
    expect(kids.map(k => k.classList.contains('sep') ? 'sep' : k.getAttribute('role'))).to.deep.equal(['option', 'group', 'sep', 'option']);
    expect(kids[2].getAttribute('aria-hidden')).to.equal('true');
    expect(rows(el).length, 'separators are not rows').to.equal(4);
  });

  it('when any option has an icon, rows without one reserve the icon column so labels align', async () => {
    const el = mk([{value: 'a', label: 'Alpha', icon: 'search'}, {value: 'b', label: 'None'}]);
    await open(el);
    const [a, b] = rows(el).map(r => r.querySelector('.t').getBoundingClientRect().left);
    expect(Math.abs(a - b)).to.be.lessThan(1);
    const plain = mk(FRUIT);
    await open(plain);
    expect(root(plain).querySelector('.ic.gap'), 'no icons, no column').to.equal(null);
  });
});

describe('select: where the cards claim it', () => {
  const mount = demo => {
    const ps = [], host = document.body.appendChild(document.createElement('div')), ac = new AbortController();
    made.push(host);
    demo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div'));
    ps[0](c, ac.signal);
    return {c, ac};
  };
  afterEach(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('x3-demo:')) localStorage.removeItem(k); });

  it('the preferences demo renders its choice preferences as x3-select and the whole list opens inside its frame', async () => {
    const {c, ac} = mount(preferencesDemo), f = c.querySelector('iframe');
    await until(() => f.contentDocument.querySelector('x3-preferences')?.shadowRoot?.querySelector('.grp'), 4000);
    const el = f.contentDocument.querySelector('x3-preferences');
    el.group = 'Reading';
    await until(() => el.shadowRoot.querySelector('.row[data-id=size] x3-select')?.shadowRoot);
    const sel = el.shadowRoot.querySelector('.row[data-id=size] x3-select');
    expect(sel, 'a select, not a native one').to.be.ok;
    await frames(3);
    sel.focus();
    sel.show();
    expect(await until(() => sel.open)).to.equal(true);
    const view = f.contentWindow.innerHeight; // a phone-sized page: the list is a sheet that slides in, so wait for it to settle
    await until(() => [...sel.shadowRoot.querySelectorAll('.o')].every(r => r.getBoundingClientRect().bottom <= view + 1), 2000);
    for (const r of sel.shadowRoot.querySelectorAll('.o')) {
      const b = r.getBoundingClientRect();
      expect(b.bottom <= view + 1 && b.top >= -1, `${r.textContent} is inside the frame (${b.top}..${b.bottom} of ${view})`).to.equal(true);
    }
    const list = sel.shadowRoot.querySelector('.list');
    expect(list.scrollHeight - list.clientHeight, 'nothing needs scrolling').to.be.at.most(1);
    ac.abort();
  });

  it('the toolbar demo uses an x3-select, not a native select', async () => {
    const {c, ac} = mount(toolbarDemo);
    await frames(3);
    expect(c.querySelector('x3-toolbar x3-select'), 'an x3-select in the bar').to.be.ok;
    expect(c.querySelector('x3-toolbar select'), 'no native select').to.equal(null);
    ac.abort();
  });
});

describe('select: the deck demo', () => {
  for (const rtl of [false, true]) {
    it(`works inside a shadow root${rtl ? ', right to left' : ''}: filter a long list, choose with the keyboard, async options, reset, required`, async () => {
      const host = document.createElement('div');
      document.body.append(host);
      made.push(host);
      const sr = host.attachShadow({mode: 'open'});
      sr.adoptedStyleSheets = [...x3css.SHEETS.map(s => s(ui.doc)), anim(ui.doc)]; // a demo panel: every core sheet
      const panels = [];
      selectDemo({panel: (n, fn) => panels.push(fn)});
      const ac = new AbortController();
      const c = document.createElement('div');
      sr.append(c);
      panels[0](c, ac.signal);
      await frames(3);
      const form = c.querySelector('form');
      if (rtl) form.dir = 'rtl';
      const lang = form.querySelector('[name=language]');
      expect(lang.validity.valueMissing, 'required and empty').to.equal(true);
      lang.focus();
      await press('ArrowDown'); await until(() => lang.open); await frames(3);
      expect(root(lang).querySelector('.filter').hidden, 'more than 8 options: a filter').to.equal(false);
      await sendKeys({type: 'rust'});
      expect(await until(() => rows(lang).length === 1)).to.equal(true);
      await press('Enter');
      await until(() => !lang.open);
      expect(lang.value).to.equal('rust');
      expect(new FormData(form).get('language')).to.equal('rust');
      const assignee = form.querySelector('[name=assignee]');
      assignee.focus();
      await press('ArrowDown'); await until(() => assignee.open);
      expect(await until(() => rows(assignee).length === 6, 3000)).to.equal(true);
      await press('Escape');
      await until(() => !assignee.open);
      form.reset();
      expect(lang.value).to.equal('');
      expect(form.querySelector('[name=priority]').value).to.equal('normal');
      ac.abort();
    });
  }
});

describe('select: trial round 2', () => {
  const root2 = document.documentElement;
  afterEach(async () => { root2.style.fontSize = ''; await setViewport({width: 800, height: 600}); await sleep(80); });
  const settle = async el => { await Promise.all(popup(el).getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await frames(2); };
  const typeIn = (el, v) => { filter(el).value = v; filter(el).dispatchEvent(new Event('input', {bubbles: true})); };

  for (const text of ['', '200%']) {
    it(`the trigger keeps the label readable and gives the detail up first${text ? ' at 200% text' : ''}`, async () => {
      root2.style.fontSize = text;
      const el = mk([{value: 'js', label: 'JavaScript', detail: '1995 and then a good deal more besides'}], {props: {value: 'js'}});
      el.style.setProperty('--x3-field-inline-size', '60rem');
      await frames(3);
      const t = root(el).querySelector('.value .t'), d = root(el).querySelector('.value .d');
      const tw = t.getBoundingClientRect().width, chrome = trigger(el).getBoundingClientRect().width - root(el).querySelector('.value').getBoundingClientRect().width;
      el.style.setProperty('--x3-field-inline-size', `${Math.ceil(tw + chrome + 28)}px`); // the label fits with a sliver to spare, the detail cannot
      await frames(3);
      expect(t.scrollWidth, 'the label is whole').to.be.at.most(t.clientWidth + 1);
      expect(getComputedStyle(d).display === 'none' || d.getBoundingClientRect().width < 40, 'the detail yielded').to.equal(true);
      el.style.setProperty('--x3-field-inline-size', `${Math.ceil(tw * 0.5 + chrome)}px`); // not even the label fits: it truncates and the detail is gone
      await frames(3);
      expect(getComputedStyle(d).display, 'the detail hides before the label truncates').to.equal('none');
      expect(t.getBoundingClientRect().width, 'the label has the room').to.be.above(tw * 0.4);
    });
  }

  it('at 200% text the option icon goes before the label truncates; the chevron stays', async () => {
    root2.style.fontSize = '200%';
    const el = mk([{value: 'js', label: 'JavaScript', icon: 'info'}], {props: {value: 'js'}});
    el.style.setProperty('--x3-field-inline-size', '9rem');
    await frames(3);
    const v = root(el).querySelector('.value'), ic = v.querySelector(':scope > .ic');
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
    probe.textContent = '0'.repeat(9);
    v.append(probe);
    const nine = probe.getBoundingClientRect().width; probe.remove();
    if (v.getBoundingClientRect().width < nine) expect(getComputedStyle(ic).display, 'no room: the icon is dropped').to.equal('none');
    el.style.setProperty('--x3-field-inline-size', '5rem');
    await frames(3);
    expect(getComputedStyle(ic).display).to.equal('none');
    expect(root(el).querySelector('.chev').getBoundingClientRect().width, 'the chevron stays').to.be.above(0);
    el.style.setProperty('--x3-field-inline-size', '60rem');
    await frames(3);
    expect(getComputedStyle(ic).display, 'with room the icon is back').to.not.equal('none');
  });

  it('the sheet keeps its height while the filter has text, so the field does not move', async () => {
    const el = mk(many(30), {attrs: {presentation: 'sheet', 'aria-label': 'Items'}});
    el.focus();
    await open(el); await settle(el);
    expect(deep(), 'the filter owns focus').to.equal(filter(el));
    const h0 = popup(el).getBoundingClientRect().height, f0 = filter(el).getBoundingClientRect().top;
    typeIn(el, 'Item 2'); await frames(3);
    expect(rows(el).length, 'the list shrank').to.be.below(30);
    expect(Math.abs(popup(el).getBoundingClientRect().height - h0), 'same height').to.be.below(1.5);
    expect(Math.abs(filter(el).getBoundingClientRect().top - f0), 'the field stayed').to.be.below(1.5);
    typeIn(el, 'zzz'); await frames(3);
    expect(Math.abs(filter(el).getBoundingClientRect().top - f0), 'also with no match').to.be.below(1.5);
    typeIn(el, ''); await frames(3);
    expect(popup(el).style.getPropertyValue('--x3sel-keep'), 'released with the text').to.equal('');
  });

  it('forced colours keep a visible invalid state: an error icon and the message under the field', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    const msg = document.body.appendChild(document.createElement('p')); msg.id = 'fc-msg'; msg.textContent = 'Choose a language'; made.push(msg);
    const el = mk(FRUIT, {attrs: {'aria-label': 'Language', 'aria-invalid': 'true', 'aria-errormessage': 'fc-msg'}});
    await frames(3);
    const err = root(el).querySelector('.err');
    expect(getComputedStyle(err).display).to.equal('flex');
    expect(err.textContent).to.equal('Choose a language');
    expect(err.querySelector('x3-icon'), 'an icon').to.be.ok;
    expect(err.getBoundingClientRect().top, 'under the trigger').to.be.at.least(trigger(el).getBoundingClientRect().bottom - 1);
    el.removeAttribute('aria-invalid');
    await frames(2);
    expect(getComputedStyle(err).display, 'valid again: gone').to.equal('none');
    await executeServerCommand('media', {forcedColors: 'none'});
    el.setAttribute('aria-invalid', 'true');
    await frames(2);
    expect(getComputedStyle(err).display, 'not shown outside forced colours').to.equal('none');
  });

  it('a failed submit shows the validation message in forced colours', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    const form = document.body.appendChild(document.createElement('form')); made.push(form);
    const el = mk(FRUIT, {attrs: {required: '', placeholder: 'Fruit', 'aria-label': 'Fruit'}, parent: form});
    await frames(2);
    el.dispatchEvent(new Event('invalid'));
    await frames(2);
    const err = root(el).querySelector('.err');
    expect(getComputedStyle(err).display).to.equal('flex');
    expect(err.textContent).to.equal('Choose an option');
  });

  it('popup rows wrap their detail and disabled reason, even an unbroken string, while the trigger stays on one line', async () => {
    const long = 'x'.repeat(120), reason = 'Not supported yet, and the reason is a fairly long explanation of why';
    const el = mk([{value: 'a', label: 'Alpha', detail: long}, {value: 'b', label: 'Bravo', disabled: true, why: reason}, {value: 'c', label: 'Charlie', detail: 'short'}], {props: {value: 'a'}});
    el.style.setProperty('--x3-field-inline-size', '9rem');
    await open(el); await settle(el);
    const list = root(el).querySelector('.list').getBoundingClientRect();
    for (const r of rows(el).slice(0, 2)) {
      const d = r.querySelector('.d'), b = r.getBoundingClientRect();
      expect(d.scrollWidth, `${label(r)}: nothing cut off`).to.be.at.most(d.clientWidth + 1);
      expect(d.getBoundingClientRect().height, `${label(r)}: wrapped onto lines`).to.be.above(parseFloat(getComputedStyle(d).lineHeight) * 1.5);
      expect(b.right).to.be.at.most(list.right + 1);
    }
    expect(getComputedStyle(root(el).querySelector('.value .d')).whiteSpace, 'the trigger is single-line').to.equal('nowrap');
  });

  it('a description given twice reaches the trigger once, and joins without a double full stop', async () => {
    const wrap = document.body.appendChild(document.createElement('div')); made.push(wrap);
    wrap.innerHTML = '<span id="dd-a">How large the text reads.</span><span id="dd-b">All your devices</span>';
    const el = mk(FRUIT, {attrs: {'aria-label': 'Size', 'aria-description': 'How large the text reads.', 'aria-describedby': 'dd-a dd-b'}, parent: wrap});
    await frames(3);
    expect(trigger(el).getAttribute('aria-description')).to.equal('How large the text reads. All your devices');
    el.setAttribute('aria-description', 'Plain words');
    await frames(2);
    expect(trigger(el).getAttribute('aria-description'), 'no full stop: one is added').to.equal('Plain words. How large the text reads. All your devices');
    el.removeAttribute('aria-description');
    el.setAttribute('aria-describedby', 'dd-a');
    await frames(2);
    expect(trigger(el).getAttribute('aria-description')).to.equal('How large the text reads.');
  });

  it('a mouse press focuses the trigger without scrolling, so one partly under the edge still opens', async () => {
    const spacer = document.body.appendChild(document.createElement('div')); spacer.style.cssText = 'block-size:2500px'; made.push(spacer);
    const el = mk(FRUIT, {attrs: {'aria-label': 'Fruit'}});
    const after = document.body.appendChild(document.createElement('div')); after.style.cssText = 'block-size:2500px'; made.push(after);
    const md = new MouseEvent('mousedown', {bubbles: true, composed: true, cancelable: true, button: 0});
    trigger(el).dispatchEvent(md);
    expect(md.defaultPrevented, 'the browser does not move focus itself').to.equal(true);
    expect(deep()).to.equal(trigger(el));
    el.blur(); el.hide();
    // a few pixels under the fold: a real press on its visible part
    const r0 = trigger(el).getBoundingClientRect();
    window.scrollTo(0, Math.floor(window.scrollY + r0.bottom - window.innerHeight - 3));
    await frames(3);
    const y0 = window.scrollY, r = trigger(el).getBoundingClientRect();
    expect(r.bottom, 'partly below the fold').to.be.above(window.innerHeight);
    await executeServerCommand('mouse', {type: 'click', x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 6)});
    expect(await until(() => el.open), 'it opened').to.equal(true);
    expect(window.scrollY, 'the press did not scroll the page').to.equal(y0);
    el.hide();
    window.scrollTo(0, 0);
  });

  it('a mouse open in a narrow frame is a popover; a keyboard open follows the window', async () => {
    await setViewport({width: 500, height: 700}); await sleep(120);
    const el = mk(many(30), {attrs: {'aria-label': 'Items'}});
    const down = type => trigger(el).dispatchEvent(new PointerEvent('pointerdown', {pointerType: type, bubbles: true, composed: true}));
    down('mouse'); trigger(el).click();
    expect(await until(() => el.open)).to.equal(true); await frames(3);
    expect(popup(el).presentation, 'a mouse press').to.equal('popover');
    el.hide(); await until(() => !el.open); await frames(3);
    el.focus();
    await press('ArrowDown');
    expect(await until(() => el.open)).to.equal(true); await frames(3);
    expect(popup(el).presentation, 'the keyboard in a narrow window').to.equal('sheet');
  });

  it('the toolbar demo\'s width slider reaches the select\'s fold into More', async () => {
    const ps = [], host = document.body.appendChild(document.createElement('div')); made.push(host);
    toolbarDemo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div')), ac = new AbortController();
    ps[0](c, ac.signal);
    await frames(4);
    const w = c.querySelector('#w'), bar = c.querySelector('x3-toolbar'), sel = bar.querySelector('x3-select');
    host.style.inlineSize = '556px';
    w.value = w.min; w.dispatchEvent(new Event('input'));
    expect(await until(() => bar.folded.includes(sel)), 'the select folded at the slider minimum').to.equal(true);
    w.value = '100'; w.dispatchEvent(new Event('input'));
    expect(await until(() => !bar.folded.includes(sel))).to.equal(true);
    ac.abort();
  });

  it('the preferences demo frame is bounded by the window, scrolls inside, and does not enlarge itself for a sheet', async () => {
    await setViewport({width: 500, height: 560}); await sleep(120);
    const ps = [], host = document.body.appendChild(document.createElement('div')); made.push(host);
    preferencesDemo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div')), ac = new AbortController();
    ps[0](c, ac.signal);
    const f = c.querySelector('iframe');
    await until(() => f.contentDocument.querySelector('x3-preferences')?.shadowRoot?.querySelector('.grp'), 4000);
    await frames(6); await sleep(100);
    expect(f.getBoundingClientRect().height, 'shorter than the window').to.be.below(window.innerHeight);
    const el = f.contentDocument.querySelector('x3-preferences');
    el.group = 'Reading';
    await until(() => el.shadowRoot.querySelector('.row[data-id=size] x3-select')?.shadowRoot);
    await frames(6); await sleep(100);
    const h = f.getBoundingClientRect().height, sel = el.shadowRoot.querySelector('.row[data-id=size] x3-select');
    trigger(sel).dispatchEvent(new PointerEvent('pointerdown', {pointerType: 'mouse', bubbles: true, composed: true}));
    trigger(sel).click();
    expect(await until(() => sel.open)).to.equal(true);
    await frames(8); await sleep(100);
    expect(f.getBoundingClientRect().height, 'the frame did not grow').to.equal(h);
    expect(getComputedStyle(f).position, 'nor leave the page').to.not.equal('fixed');
    expect(sel.shadowRoot.querySelector('x3-popover').presentation, 'the phone is in touch mode: a mouse press is a finger, so a sheet').to.equal('sheet');
    ac.abort();
  });
});

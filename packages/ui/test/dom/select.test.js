import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {spine} from './spine.js';
import {cell} from '../../src/internal/cells.js';
import selectDemo from '../../../../deck/demos/select.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
const sp = spine(ui);
const drv = installSelect(ui);
installToolbar(ui, {commands: sp.commands});

const made = [];
afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  made.splice(0).forEach(e => e.remove());
  document.documentElement.removeAttribute('dir');
  document.activeElement?.blur?.();
  await executeServerCommand('media', {forcedColors: 'none'});
});

const FRUIT = ['Apple', 'Banana', 'Cherry', 'Date'].map(v => ({value: v.toLowerCase(), label: v}));
const many = n => Array.from({length: n}, (_, i) => ({value: `v${i}`, label: `Item ${i}`}));
/** A select in a wrapper; `o` sets properties, `attrs` attributes. */
function mk(options, {attrs = {}, props = {}, html = '', parent = document.body} = {}) {
  const el = document.createElement('x3ui-select');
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
const popup = el => root(el).querySelector('x3ui-popover');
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
  it('install(ui) defines <x3ui-select> and returns one driver with its sheet', () => {
    expect(customElements.get('x3ui-select')).to.be.a('function');
    expect(installSelect(ui)).to.equal(drv);
    expect(drv.css.select).to.be.instanceOf(CSSStyleSheet);
    expect(mk(FRUIT).shadowRoot.adoptedStyleSheets.includes(drv.css.select)).to.equal(true);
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
    wrap.innerHTML = '<label for="s1">Size</label><x3ui-select id="s1"></x3ui-select><span id="n">Colour name</span><x3ui-select id="s2" aria-labelledby="n"></x3ui-select>';
    document.body.append(wrap);
    made.push(wrap);
    const [s1, s2] = wrap.querySelectorAll('x3ui-select');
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
    const surface = popup(el).shadowRoot.querySelector('.surface');
    if (TOUCH) {
      const r = surface.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height * 0.7);
      await executeServerCommand('touch', {type: 'down', id: 1, x, y});
      for (let i = 1; i <= 8; i++) await executeServerCommand('touch', {type: 'move', id: 1, x, y: y - i * 25});
      await executeServerCommand('touch', {type: 'up', id: 1, x, y: y - 200});
      await sleep(150);
      expect(surface.scrollTop, 'the list scrolled').to.be.greaterThan(40);
      expect(el.open, 'a scroll chose nothing and did not close').to.equal(true);
      expect(ev).to.deep.equal([]);
    }
    const s = surface.getBoundingClientRect(), shown = rows(el).find(r => { const b = r.getBoundingClientRect(); return r.getAttribute('aria-selected') === 'false' && b.top > s.top + 40 && b.bottom < s.bottom - 10; });
    await tap(shown ?? rows(el)[2]);
    expect(await until(() => !el.open)).to.equal(true);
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
    const surface = popup(el).shadowRoot.querySelector('.surface'), a = activeRow(el).getBoundingClientRect(), s = surface.getBoundingClientRect();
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
    let fail = false;
    const el = mk(null, {props: {options: async (q, {signal}) => {
      calls.push([q, signal]);
      await sleep(30);
      if (fail) throw new Error('down');
      return many(30).filter(o => o.label.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
    }}});
    el.focus();
    await press('ArrowDown');
    await until(() => el.open);
    expect(root(el).querySelector('.filter').hidden, 'a filter even for a short list').to.equal(false);
    expect(root(el).querySelector('.msg').textContent).to.equal('Loading…');
    expect(await until(() => rows(el).length === 5)).to.equal(true);
    expect(calls[0][0]).to.equal('');
    await sendKeys({type: 'item 2'});
    expect(await until(() => rows(el).length === 5 && label(rows(el)[0]) === 'Item 2', 3000)).to.equal(true);
    expect(calls.at(-1)[0]).to.equal('item 2');
    expect(calls.length, 'typing is debounced').to.be.lessThan(5);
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

  it('1,000 options: opens, filters and moves fast', async () => {
    const el = mk(many(1000));
    el.focus();
    const t0 = performance.now();
    await press('ArrowDown');
    await until(() => el.open);
    const openMs = performance.now() - t0;
    expect(rows(el).length).to.equal(1000);
    const t1 = performance.now();
    await sendKeys({type: 'item 99'});
    await until(() => rows(el).length === 11);
    const filterMs = performance.now() - t1;
    expect(labels(el)[0]).to.equal('Item 99');
    const t2 = performance.now();
    for (let i = 0; i < 10; i++) await press('ArrowDown');
    const moveMs = performance.now() - t2;
    console.log(`select 1,000 options: open ${openMs.toFixed(0)} ms (incl. key round trip), type+filter ${filterMs.toFixed(0)} ms, 10 arrows ${moveMs.toFixed(0)} ms`);
    expect(openMs, 'open').to.be.lessThan(1500);
    expect(filterMs, 'filter').to.be.lessThan(1500);
    expect(moveMs, 'arrows').to.be.lessThan(2000);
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
    expect(root(el).querySelector('.value x3ui-icon').getAttribute('key')).to.equal('search');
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
    const f = form('<x3ui-select name="fruit"></x3ui-select><x3ui-select name="off" disabled></x3ui-select><x3ui-select></x3ui-select>');
    const [a, off, nameless] = f.querySelectorAll('x3ui-select');
    for (const s of [a, off, nameless]) s.options = FRUIT;
    expect(new FormData(f).get('fruit'), 'the default is the first option, like native').to.equal('apple');
    a.value = 'date';
    expect(new FormData(f).get('fruit')).to.equal('date');
    expect([...new FormData(f).keys()]).to.deep.equal(['fruit']);
    expect(a.form).to.equal(f);
    expect(f.elements.fruit).to.equal(a);
  });

  it('required: empty is :invalid with a message, choosing makes it valid; reset goes back to the initial value', async () => {
    const f = form('<x3ui-select name="s" required placeholder="Choose" aria-label="S"></x3ui-select>');
    const s = f.querySelector('x3ui-select');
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
    const g = form('<x3ui-select name="t" value="cherry"></x3ui-select>');
    const t = g.querySelector('x3ui-select');
    t.options = FRUIT;
    t.value = 'date';
    g.reset();
    expect(t.value, 'reset to the value attribute').to.equal('cherry');
    const h = form('<x3ui-select name="u"><option value="a">A</option><option value="b" selected>B</option></x3ui-select>');
    const u = h.querySelector('x3ui-select');
    await frames(2);
    expect(u.value).to.equal('b');
    u.value = 'a';
    h.reset();
    expect(u.value, 'reset to the selected child').to.equal('b');
  });

  it('a disabled one neither opens nor takes focus; a disabled fieldset disables it', async () => {
    const f = form('<fieldset disabled><x3ui-select name="a"></x3ui-select></fieldset><x3ui-select name="b" disabled></x3ui-select>');
    const [a, b] = f.querySelectorAll('x3ui-select');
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
    expect(getComputedStyle(sel.querySelector('.ck x3ui-icon')).color, 'the check is not invisible against its row').to.not.equal(getComputedStyle(sel).backgroundColor);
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
    const css = [...drv.css.select.cssRules].map(r => r.cssText).join('\n');
    expect(css).to.not.match(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|color-mix/i);
  });
});

describe('select: in a toolbar and in fields', () => {
  it('a toolbar folds an x3ui-select into More as a submenu of radio rows, and choosing one changes the select', async () => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'inline-size:600px';
    wrap.innerHTML = '<x3ui-toolbar aria-label="T"><button type="button" aria-label="A" data-priority="1" style="inline-size:40px;padding:0">A</button><x3ui-select aria-label="Text size"></x3ui-select></x3ui-toolbar>';
    document.body.append(wrap);
    made.push(wrap);
    const bar = wrap.firstElementChild, sel = bar.querySelector('x3ui-select');
    sel.options = ['Body', 'Large', 'Heading one'].map(v => ({value: v, label: v}));
    bar.refresh();
    await frames(3);
    expect(sel.hidden, 'shown while it fits').to.equal(false);
    wrap.style.inlineSize = '60px';
    expect(await until(() => sel.hidden)).to.equal(true);
    expect(bar.folded).to.include(sel);
    const menu = bar.shadowRoot.querySelector('x3ui-menu'), more = bar.shadowRoot.querySelector('.more');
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

  it('a toolbar keeps an x3ui-select in the arrow-key order, with Up and Down left to the select', async () => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'inline-size:600px';
    wrap.innerHTML = '<x3ui-toolbar aria-label="T"><button type="button" aria-label="A" style="inline-size:40px;padding:0">A</button><x3ui-select aria-label="S"></x3ui-select><button type="button" aria-label="B" style="inline-size:40px;padding:0">B</button></x3ui-toolbar>';
    document.body.append(wrap);
    made.push(wrap);
    const bar = wrap.firstElementChild, sel = bar.querySelector('x3ui-select'), [a, b] = bar.querySelectorAll('button');
    sel.options = FRUIT;
    bar.refresh();
    await frames(3);
    a.focus();
    await press('ArrowRight');
    expect(document.activeElement, 'the arrow reaches the select').to.equal(sel);
    await press('ArrowRight');
    expect(document.activeElement, 'and moves on from it').to.equal(b);
  });

  it('the fields choice control is an x3ui-select over the options cell, written through set() on change only', async () => {
    const fl = sp.fields, value = cell('b'), opts = cell([{value: 'a', label: 'A'}, {value: 'b', label: 'B'}]), writes = [];
    const el = fl.control({id: 'f', label: 'Pick', type: 'choice', options: opts}, {cell: value, set: v => { writes.push(v); value.setValue(v); }, surface: 'row'});
    expect(el.localName).to.equal('x3ui-select');
    document.body.append(el);
    made.push(el);
    await until(() => customElements.get('x3ui-select') && root(el));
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
    const fl = sp.fields;
    if (!document.adoptedStyleSheets.includes(fl.css.fields)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, fl.css.fields];
    const mkc = (f, v) => fl.control(f, {cell: cell(v), set() {}, surface: 'panel'});
    const els = [mkc({id: 't', label: 'T', type: 'text'}, 'x'), mkc({id: 'n', label: 'N', type: 'number'}, 1), mkc({id: 'c', label: 'C', type: 'choice', options: FRUIT}, 'apple'),
      mkc({id: 'r', label: 'R', type: 'range', min: 0, max: 10}, 3), mkc({id: 'k', label: 'K', type: 'color'}, '#336699')];
    wrap.append(...els);
    await until(() => customElements.get('x3ui-select'));
    await frames(3);
    const want = 11 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const e of els) expect(e.getBoundingClientRect().width, e.localName + (e.type ?? '')).to.be.closeTo(want, 1);
  });
});

describe('select: the deck demo', () => {
  for (const rtl of [false, true]) {
    it(`works inside a shadow root${rtl ? ', right to left' : ''}: filter a long list, choose with the keyboard, async options, reset, required`, async () => {
      const host = document.createElement('div');
      document.body.append(host);
      made.push(host);
      const sr = host.attachShadow({mode: 'open'});
      sr.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.css.anim];
      const panels = [];
      selectDemo({panel: (n, fn) => panels.push(fn)});
      const ac = new AbortController();
      const c = document.createElement('div');
      sr.append(c);
      panels[0](c, ac.signal);
      await frames(3);
      const form = c.querySelector('form');
      if (rtl) { form.querySelector('#rtl').click(); expect(form.dir).to.equal('rtl'); }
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

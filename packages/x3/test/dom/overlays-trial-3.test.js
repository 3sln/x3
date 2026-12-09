// Overlays trial, round 3: each finding the quorum raised against build 08a543d, driven with real input.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {fillMenu} from '../../src/core/menu.js';
import dialogDemo from '../../../../deck/demos/dialog.js';

const FIREFOX = navigator.userAgent.includes('Firefox');
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x, y});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
// let enter transitions finish: getBoundingClientRect includes `translate`
const settle = async el => { await frames(2); await Promise.all(el.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await frames(1); };
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

const ui = install(document);
let host;
const mk = (html, parent = host) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild;
  parent.append(el);
  return el;
};
const ITEMS = () => [{label: 'Open'}, {label: 'Move to', items: [{label: 'Inbox', disabled: true}, {label: 'Archive'}]},
  {label: 'Star', checked: false}, '-', {label: 'Delete', keys: 'Mod+Backspace'}];

beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = `position:fixed;left:0;top:0;width:${Math.min(700, innerWidth)}px;height:${innerHeight}px`;
  document.body.append(host);
});
afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) p.hidePopover();
  host.remove();
  await mouse('move', 5, 5); // park the pointer where no sheet is, so it hovers nothing in the next test
  await frames(2);
});

describe('trial r3: aria-keyshortcuts names real keys (design-r3-aria-keyshortcuts-mod)', () => {
  it('a Mod combo is announced as both platforms\' chords, never "Mod"', async () => {
    const m = mk('<x3ui-menu></x3ui-menu>');
    fillMenu(m, [{label: 'Delete', keys: 'Mod+Backspace'}, {label: 'Save', keys: 'Mod+Shift+S'}, {label: 'Open', keys: 'Meta+O'}]);
    const [del, save, open] = [...m.querySelectorAll(':scope > button')].map(b => b.getAttribute('aria-keyshortcuts'));
    expect(del).to.equal('Control+Backspace Meta+Backspace');
    expect(save).to.equal('Control+Shift+S Shift+Meta+S');
    expect(open, 'an explicit chord stays as written').to.equal('Meta+O');
    for (const v of [del, save, open]) expect(v).to.not.include('Mod');
  });
});

describe('trial r3: forced colours tell the expanded parent from the focused item (design-r3-fc-expanded-trigger-ring)', () => {
  it('the expanded trigger is dashed CanvasText; the focused item keeps the solid ring', async function () {
    if (FIREFOX) this.skip();
    const m = mk('<x3ui-menu></x3ui-menu>');
    fillMenu(m, ITEMS());
    m.show({x: 60, y: 60});
    await frames();
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      await sendKeys({press: 'ArrowDown'});
      await sendKeys({press: 'ArrowRight'});
      const sub = m.querySelector('x3ui-menu'), parent = m.querySelectorAll(':scope > button')[1];
      await until(() => sub.open && document.activeElement?.parentNode === sub);
      await frames();
      const expanded = getComputedStyle(parent), focused = getComputedStyle(document.activeElement);
      expect(focused.outlineStyle).to.equal('solid');
      expect(expanded.outlineStyle).to.equal('dashed');
      expect(expanded.outlineWidth).to.equal('1px');
      expect(expanded.outlineColor).to.not.equal(focused.outlineColor);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });
});

describe('trial r3: a menu sheet drags from its whole top and from its items (phone-menu-header-bottom-band-dead)', () => {
  const sheet = async (onSelect, items = ITEMS()) => {
    const m = mk('<x3ui-menu presentation="sheet" label="Quarterly notes"></x3ui-menu>');
    fillMenu(m, items);
    if (onSelect) m.addEventListener('x3ui-select', onSelect);
    m.show({x: 0, y: 0});
    expect(await until(() => m.style.touchAction === 'pan-x')).to.equal(true); // the drag code loads on the first sheet
    await settle(m);
    return m;
  };
  const slow = async (x, y, dy) => { // press, drag down slowly (inside the viewport: Firefox drops pointers that leave it), lift
    const to = Math.min(innerHeight - 4, y + dy);
    await mouse('move', x, y); await mouse('down', x, y);
    for (let i = 1; i <= 8; i++) await mouse('move', x, y + (to - y) * i / 8);
    await mouse('up', x, to);
  };

  for (const into of [8, 30, 45, 48, 'the gap above the first item']) {
    it(`a drag that starts ${typeof into === 'number' ? into + 'px below the sheet top' : 'in ' + into} dismisses it`, async () => {
      const m = await sheet();
      const s = m.getBoundingClientRect(), first = m.querySelector(':scope > button').getBoundingClientRect();
      const y = typeof into === 'number' ? s.top + into : first.top - 2;
      await slow(s.left + s.width / 2, y, 200);
      expect(await until(() => !m.open, 1200)).to.equal(true);
    });
  }

  it('a drag that starts on an item hands over to the sheet, and no item is selected', async () => {
    const picked = [];
    const m = await sheet(e => picked.push(e.detail.value));
    const [x, y] = mid(m.querySelector(':scope > button'));
    await slow(x, y, 220);
    expect(await until(() => !m.open, 1200)).to.equal(true);
    expect(picked).to.deep.equal([]);
  });

  it('a tap on an item still selects it', async () => {
    const picked = [];
    const m = await sheet(e => picked.push(e.detail.value));
    const [x, y] = mid(m.querySelector(':scope > button'));
    await mouse('click', x, y);
    expect(await until(() => picked.length === 1)).to.equal(true);
    expect(picked).to.deep.equal(['Open']);
  });

  it('a touch drag from an item (Chromium) dismisses it; a touch tap selects', async function () {
    if (FIREFOX) this.skip();
    const picked = [];
    const m = await sheet(e => picked.push(e.detail.value));
    const [x, y] = mid(m.querySelector(':scope > button'));
    await touch('down', x, y);
    for (let i = 1; i <= 10; i++) { await touch('move', x, y + i * 18); await sleep(20); }
    await touch('up', x, y + 180);
    expect(await until(() => !m.open, 1200), 'closed').to.equal(true);
    expect(picked).to.deep.equal([]);
    const m2 = await sheet(e => picked.push(e.detail.value));
    const [x2, y2] = mid(m2.querySelectorAll(':scope > button')[2]);
    await touch('down', x2, y2); await touch('up', x2, y2);
    expect(await until(() => picked.length === 1)).to.equal(true);
    expect(picked).to.deep.equal(['Star']);
  });

  it('a submenu sheet drags back to its parent from an item', async () => {
    const m = await sheet(null, [{label: 'Open'}, {label: 'Move to', items: ['Inbox', 'Archive', 'Shared', 'Work', 'Home'].map(label => ({label}))}]);
    const sub = m.querySelector('x3ui-menu');
    sub.setAttribute('presentation', 'sheet');
    sub.show(m.querySelectorAll(':scope > button')[1]);
    expect(await until(() => sub.style.touchAction === 'pan-x')).to.equal(true);
    await settle(sub);
    expect(sub.open).to.equal(true);
    const [x, y] = mid(sub.querySelectorAll(':scope > button')[0]);
    await slow(x, y, 220);
    expect(await until(() => !sub.open, 1200)).to.equal(true);
    expect(m.open, 'the parent stays').to.equal(true);
  });

  it('a long sheet menu still scrolls from an item (touch-action stays pan-y)', async () => {
    const m = mk('<x3ui-menu presentation="sheet" label="Long"></x3ui-menu>');
    fillMenu(m, Array.from({length: 40}, (_, i) => ({label: 'Item ' + i})));
    m.show({x: 0, y: 0});
    await sleep(450);
    expect(getComputedStyle(m.querySelector(':scope > button')).touchAction).to.equal('auto');
  });

  it('a popover-presented menu is not draggable by its items (mouse click with jitter selects)', async () => {
    const picked = [];
    const m = mk('<x3ui-menu presentation="popover"></x3ui-menu>');
    fillMenu(m, ITEMS());
    m.addEventListener('x3ui-select', e => picked.push(e.detail.value));
    m.show({x: 60, y: 60});
    await frames();
    const [x, y] = mid(m.querySelector(':scope > button'));
    await mouse('move', x, y); await mouse('down', x, y); await mouse('move', x, y + 6); await mouse('up', x, y + 6);
    expect(await until(() => picked.length === 1)).to.equal(true);
  });
});

describe('trial r3: the dialog demo keeps focus where the user is (desktop-r3-restore-focus-body, phone-demo-panel-clips)', () => {
  let demo, ac;
  const mount = () => {
    const panels = [];
    dialogDemo({property: (_n, o = {}) => ({subscribe: fn => { fn(o.defaultValue); return {unsubscribe() {}}; }}), panel: (_n, fn) => panels.push(fn)});
    const c = document.createElement('div');
    host.append(c);
    ac = new AbortController();
    panels[0](c, ac.signal);
    demo = c;
    return s => c.querySelector(s);
  };
  afterEach(() => ac?.abort());

  it('Restore hands focus to the restored note\'s Delete button', async () => {
    const $ = mount();
    await frames(3);
    $('#delete').click();
    const confirm = () => document.querySelector('dialog[open]:not(#d)');
    expect(await until(confirm)).to.equal(true);
    const [, yes] = confirm().querySelectorAll('button');
    yes.click();
    expect(await until(() => document.activeElement === $('#restore'))).to.equal(true);
    $('#restore').click();
    expect(await until(() => document.activeElement === $('#delete'))).to.equal(true);
    expect($('#gone').hidden).to.equal(true);
  });

  it('the result line sits above the note, so it shows inside a short demo panel', async () => {
    const $ = mount();
    await frames(3);
    expect($('.demo-say').compareDocumentPosition($('.note')) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the note').to.be.ok;
    expect(demo.isConnected).to.equal(true);
  });
});

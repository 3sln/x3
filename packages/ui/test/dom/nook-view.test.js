// The nook menu as a list or a grid (P5.72): the `nook.view` preference (list by default), the header's switch, focus
// and scroll kept across a switch, the keys in each layout, and whole labels in a narrow list at 200% text. Chromium and Firefox.
import {expect} from 'chai';
import {setViewport, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {commandSystem} from './command-system.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document, {app: 'view'});
const sp = commandSystem(ui);
installNook(ui, {commands: sp.commands, preferences: sp.preferences});
const made = [], offs = [];
const menuOf = f => f.root.querySelector('x3ui-popover.menu');
const tiles = f => [...menuOf(f).querySelectorAll('.tile')];
const tile = (f, name) => [...menuOf(f).querySelectorAll('.groups .tile')].find(t => t.dataset.name === name);
const sections = f => [...menuOf(f).querySelectorAll('.gs:not([hidden])')].map(s => [s.querySelector('.gh').textContent, [...s.querySelectorAll('.tile')].map(t => t.dataset.name)]);
const head = (f, sel) => menuOf(f)?.querySelector('.pk > div')?.shadowRoot?.querySelector(sel);
const key = (el, k, init = {}) => el.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}));
const view = () => sp.preferences.cell('nook.view').getValue();
const stored = () => JSON.parse(localStorage.getItem('x3ui:v1:app:view:preferences:nook.view'));
const isList = f => menuOf(f).classList.contains('ls');
const r = x => x.getBoundingClientRect();

const LONG = 'Download every chapter of this book for reading offline';
function sample() {
  offs.push(sp.preferences.define([
    {id: 'p.mute', type: 'toggle', label: 'Mute', icon: 'volume', group: 'Playback', quick: 80, default: false},
    {id: 'p.speed', type: 'choice', label: 'Speed', icon: 'speed', group: 'Playback', quick: 70, default: '1',
      options: [{value: '1', label: '1x'}, {value: '2', label: '2x'}]},
  ]));
  const many = Array.from({length: 14}, (_, i) => ({name: `l.item${i}`, label: `Shelf ${i + 1}`, icon: 'book', group: 'Library', run() {}}));
  offs.push(sp.commands.register([
    {name: 'p.toggle', label: 'Play', icon: 'play', group: 'Playback', quick: 90, keys: ['Alt+P'], description: 'Start or pause the book', run() {}},
    {name: 'l.offline', label: LONG, icon: 'download', group: 'Library', description: 'Keeps a copy on this device', run() {}},
    ...many,
    {name: 'a.about', label: 'About this app', group: 'App', run() {}},
  ]));
  offs.push(sp.commands.group('Playback', {icon: 'play'}), sp.commands.group('Library', {icon: 'library'}));
}

afterEach(async () => {
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  document.documentElement.style.fontSize = '';
  await frames(2);
});

const open = async ({grid = false} = {}) => {
  localStorage.setItem('x3ui:v1:app:view:preferences:nook.hinted', 'true');
  if (grid) localStorage.setItem('x3ui:v1:app:view:preferences:nook.view', '"grid"');
  sample();
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'view');
  f.innerHTML = '<main><input id="field"></main>';
  document.body.append(f);
  made.push(f);
  await frames(2);
  await f.open('menu');
  await until(() => tiles(f).length > 10);
  await frames(2);
  return f;
};

describe('nook menu: list or grid', () => {
  it('the list is the default: one row per item with its icon, whole name, description, value, switch or shortcut; no tooltip', async () => {
    const f = await open();
    expect(view()).to.equal('list');
    expect(isList(f)).to.equal(true);
    const play = tile(f, 'p.toggle'), offline = tile(f, 'l.offline');
    const l = play.querySelector('.l');
    expect(getComputedStyle(l).display, 'the name shows').to.not.equal('none');
    expect(l.textContent).to.equal('Play');
    expect(play.querySelector('.d').textContent).to.equal('Start or pause the book');
    expect(getComputedStyle(play.querySelector('.d')).display).to.not.equal('none');
    expect(play.querySelector('.k').textContent, 'its shortcut').to.match(/P/);
    expect(getComputedStyle(play.querySelector('.k')).display, 'shown in a row wider than 360 px').to.not.equal('none');
    expect(play.dataset.tip, 'no tooltip: the name is there').to.equal(undefined);
    expect(getComputedStyle(tile(f, 'p.speed').querySelector('.v')).display, 'a choice shows its value').to.not.equal('none');
    expect(tile(f, 'p.speed').querySelector('.v').textContent).to.equal('1x');
    const sw = tile(f, 'p.mute').querySelector('.sw');
    expect(getComputedStyle(sw).display, 'a toggle shows a switch').to.not.equal('none');
    // one column: each row is below the one before it, as wide as its list
    const lib = [...menuOf(f).querySelectorAll('.groups .gs')].find(s => s.querySelector('.gh').textContent === 'Library');
    const rows = [...lib.querySelectorAll('.tile')];
    for (let i = 1; i < rows.length; i++) expect(r(rows[i]).top, 'one per row').to.be.at.least(r(rows[i - 1]).bottom - 1);
    expect(Math.round(r(rows[0]).width)).to.equal(Math.round(r(lib.querySelector('.gg')).width));
    for (const t of tiles(f)) expect(r(t).height, t.dataset.name).to.be.at.least(44);
    expect(offline.getAttribute('aria-label')).to.equal(LONG);
  });

  it('both layouts render every section, in the same order, with the same items', async () => {
    const f = await open();
    const list = sections(f);
    expect(list.map(s => s[0])).to.include.members(['Quick items', 'Playback', 'Library', 'App', 'Nook']);
    await f.setPref({view: 'grid'});
    expect(await until(() => !isList(f))).to.equal(true);
    expect(sections(f), 'the grid has the same sections and items').to.deep.equal(list);
    for (const s of menuOf(f).querySelectorAll('.gs:not([hidden])')) expect(r(s).height, s.querySelector('.gh').textContent).to.be.above(0);
    expect(getComputedStyle(tile(f, 'p.toggle').querySelector('.l')).display, 'grid tiles are icons').to.equal('none');
    expect(tile(f, 'p.toggle').dataset.tip, 'named by a tooltip').to.equal('Play');
  });

  it('the header switch shows the other layout, is named for it, and switches and persists through the preference', async () => {
    const f = await open();
    const vw = head(f, '.vw'), opt = head(f, '.opt');
    expect(vw, 'beside the options button').to.equal(opt.previousElementSibling);
    expect(vw.getAttribute('aria-label')).to.equal('Show as grid');
    expect(vw.firstChild.getAttribute('key')).to.equal('grid');
    vw.click();
    expect(await until(() => !isList(f))).to.equal(true);
    expect(view()).to.equal('grid');
    expect(stored(), 'saved').to.equal('grid');
    expect(vw.getAttribute('aria-label')).to.equal('Show as list');
    expect(vw.firstChild.getAttribute('key')).to.equal('list');
    expect(menuOf(f).open, 'the menu stays open').to.equal(true);
    f.close();
    await until(() => !menuOf(f).open);
    await f.open('menu');
    expect(await until(() => menuOf(f).open)).to.equal(true);
    expect(isList(f), 'opens as it was left').to.equal(false);
    head(f, '.vw').click();
    expect(await until(() => isList(f) && view() === 'list')).to.equal(true);
  });

  it('a switch keeps focus on the same item and the item at the top of the view in place; the menu keeps its size', async () => {
    const f = await open();
    const body = menuOf(f).querySelector('.body'), t = tile(f, 'l.item9');
    t.focus();
    t.scrollIntoView({block: 'center'});
    await frames(2);
    const sf = menuOf(f).shadowRoot.querySelector('[part=surface]'), h = r(sf).height, y = r(t).top;
    expect(body.scrollTop, 'scrolled').to.be.above(0);
    await f.setPref({view: 'grid'});
    expect(await until(() => !isList(f))).to.equal(true);
    await frames(2);
    expect(f.root.activeElement, 'focus stays on the item').to.equal(t);
    expect(Math.abs(r(t).top - y), 'the focused item stays where it was').to.be.below(2);
    expect(Math.abs(r(sf).height - h), 'the menu keeps its size').to.be.below(2);
    await f.setPref({view: 'list'});
    expect(await until(() => isList(f))).to.equal(true);
    await frames(2);
    expect(f.root.activeElement).to.equal(t);
    expect(Math.abs(r(t).top - y), 'and back').to.be.below(2);
  });

  it('the list: Up and Down step through every item across sections, Left and Right do nothing, Home and End go to its ends', async () => {
    const f = await open();
    const all = tiles(f), at = () => f.root.activeElement;
    expect(all.filter(t => t.tabIndex === 0).length, 'one Tab stop').to.equal(1);
    all[0].focus();
    key(at(), 'ArrowRight');
    expect(at(), 'Right stays').to.equal(all[0]);
    key(at(), 'ArrowLeft');
    expect(at(), 'Left stays').to.equal(all[0]);
    for (let i = 1; i < all.length; i++) { key(at(), 'ArrowDown'); expect(at(), `Down to ${i}`).to.equal(all[i]); }
    key(at(), 'ArrowDown');
    expect(at(), 'stops at the last').to.equal(all.at(-1));
    key(at(), 'ArrowUp');
    expect(at()).to.equal(all.at(-2));
    key(at(), 'Home');
    expect(at()).to.equal(all[0]);
    key(at(), 'End');
    expect(at()).to.equal(all.at(-1));
  });

  it('the grid: arrows move as drawn (Left and Right along, Up and Down by rows)', async () => {
    const f = await open({grid: true});
    expect(isList(f)).to.equal(false);
    const lib = [...menuOf(f).querySelectorAll('.groups .gs')].find(s => s.querySelector('.gh').textContent === 'Library');
    const [a, b] = lib.querySelectorAll('.tile'), at = () => f.root.activeElement;
    a.focus();
    key(at(), 'ArrowRight');
    expect(at()).to.equal(b);
    expect(r(b).top, 'on the same row').to.equal(r(a).top);
    key(at(), 'ArrowLeft');
    key(at(), 'ArrowDown');
    expect(r(at()).top, 'a lower row').to.be.above(r(a).top);
  });

  it('the nook options list Menu layout (List or Grid, one of two), which sets the preference', async () => {
    const f = await open();
    f.close();
    await f.open('options');
    const opts = () => [...f.root.children].find(e => e.localName === 'x3ui-menu');
    expect(await until(() => opts()?.open)).to.equal(true);
    const item = [...opts().querySelectorAll('[role^=menuitem]')].find(b => b.textContent.trim() === 'Menu layout');
    expect(item, 'listed').to.be.ok;
    const sub = item.nextElementSibling?.localName === 'x3ui-menu' ? item.nextElementSibling : opts().querySelector('x3ui-menu');
    const choices = [...sub.querySelectorAll('[aria-checked]')];
    expect(choices.map(c => [c.textContent.trim(), c.getAttribute('role'), c.getAttribute('aria-checked')])).to.deep.equal([['List', 'menuitemradio', 'true'], ['Grid', 'menuitemradio', 'false']]);
    choices[1].click();
    expect(await until(() => view() === 'grid')).to.equal(true);
    expect(sp.preferences.field('nook.view').group?.getValue?.() ?? sp.preferences.field('nook.view').group, 'in the Nook group').to.equal('Nook');
    f.close();
  });

  it('at 320 px and 200% text the list wraps each name whole (nothing cut off or wider than its row) and drops the shortcuts', async () => {
    await setViewport({width: 320, height: 640});
    document.documentElement.style.fontSize = '200%';
    try {
      const f = await open();
      await frames(3);
      expect(isList(f)).to.equal(true);
      for (const t of tiles(f)) {
        const l = t.querySelector('.l');
        expect(l.scrollWidth, `${t.dataset.name}: not cut across`).to.be.at.most(l.clientWidth + 1);
        expect(l.scrollHeight, `${t.dataset.name}: not cut down`).to.be.at.most(l.clientHeight + 1);
        expect(getComputedStyle(l).textOverflow).to.not.equal('ellipsis');
        expect(r(l).right, `${t.dataset.name}: inside its row`).to.be.at.most(r(t).right + 1);
        expect(r(t).right, `${t.dataset.name}: on screen`).to.be.at.most(321);
      }
      expect(getComputedStyle(tile(f, 'p.toggle').querySelector('.k')).display, 'a row under 360 px drops its shortcut').to.equal('none');
      const l = tile(f, 'l.offline').querySelector('.l');
      expect(r(l).height, 'the long name wraps').to.be.above(parseFloat(getComputedStyle(l).lineHeight) * 1.5);
    } finally {
      document.documentElement.style.fontSize = '';
      await setViewport({width: 800, height: 600});
    }
  });

  it('right to left: the icon at the start (right), the switch at the end (left)', async () => {
    document.documentElement.dir = 'rtl';
    try {
      const f = await open();
      const mute = tile(f, 'p.mute'), icon = mute.querySelector('x3ui-icon'), sw = mute.querySelector('.sw');
      expect(r(icon).left, 'the icon on the right').to.be.above(r(sw).left);
      expect(r(sw).right, 'the switch at the left end').to.be.below(r(mute).left + r(mute).width / 2);
    } finally { document.documentElement.dir = ''; }
  });

  it('a toggle preference flips in the list and its switch follows', async () => {
    const f = await open();
    const mute = tile(f, 'p.mute');
    const bg = () => getComputedStyle(mute.querySelector('.sw')).backgroundColor, before = bg();
    mute.click();
    expect(await until(() => mute.getAttribute('aria-pressed') === 'true')).to.equal(true);
    expect(bg(), 'the switch is on').to.not.equal(before);
    expect(menuOf(f).open).to.equal(true);
  });
  it('forced colours: the switch keeps its outline and its knob shows the state by position', async () => {
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await sleep(50);
      const f = await open();
      const mute = tile(f, 'p.mute'), sw = mute.querySelector('.sw');
      const knob = () => parseFloat(getComputedStyle(sw, '::after').marginInlineStart) || 0;
      expect(getComputedStyle(sw).borderTopStyle).to.equal('solid');
      expect(parseFloat(getComputedStyle(sw, '::after').borderTopWidth), 'the knob is drawn by its border').to.be.above(0);
      const off = knob();
      mute.click();
      expect(await until(() => mute.getAttribute('aria-pressed') === 'true')).to.equal(true);
      expect(knob(), 'the knob moved to the end').to.be.above(off);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });
});

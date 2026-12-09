// The nook menu as a grid (P5.48): tiles by command group, icon-only by default, the app's own search embedded,
// quick items by context, and the long-press menu on a tile. Chromium and Firefox.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {commandSystem} from './command-system.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document, {app: 'grid'});
const sp = commandSystem(ui);
const search = installSearch(ui, {commands: sp.commands});
const nook = installNook(ui, {commands: sp.commands, preferences: sp.preferences, search});
const made = [], offs = [];
const menuOf = f => f.root.querySelector('x3ui-popover.menu');
const tiles = f => [...menuOf(f).querySelectorAll('.tile')];
const tile = (f, name, quick = false) => [...menuOf(f).querySelectorAll(quick ? '.qr .tile' : '.groups .tile')].find(t => t.dataset.name === name);
const sections = f => [...menuOf(f).querySelectorAll('.groups .gs')].map(s => [s.querySelector('.gh').textContent, s.querySelector('.gh x3ui-icon')?.getAttribute('key') ?? null]);
const found = f => [...(menuOf(f)?.querySelector('.pk > div')?.shadowRoot.querySelectorAll('.row') ?? [])];
const key = (el, k, init = {}) => el.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}));
const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const preference = id => sp.preferences.cell(id).getValue();
const stored = id => JSON.parse(localStorage.getItem(`x3ui:v1:app:grid:preferences:nook.${id}`));

function mount() {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'grid');
  f.setAttribute('optional', '');
  f.innerHTML = '<main><input id="field"></main>';
  document.body.append(f);
  made.push(f);
  return f;
}
const playing = cell(false);
const ran = [];
function sample() {
  // Mute and Speed are preferences with `quick`: nook items in their group that keep their fast paths
  offs.push(sp.preferences.define([
    {id: 'p.mute', type: 'toggle', label: 'Mute', icon: 'volume', group: 'Playback', quick: {rank: 80, when: playing}, default: false},
    {id: 'p.speed', type: 'choice', label: 'Speed', icon: 'bold', group: 'Playback', quick: {rank: 70, when: playing}, default: '1',
      options: [{value: '1', label: '1x'}, {value: '1.5', label: '1.5x'}, {value: '2', label: '2x'}]},
  ]));
  offs.push(sp.commands.register([
    {name: 'p.toggle', label: 'Play', icon: 'play', group: 'Playback', quick: {rank: 90, when: playing}, run() { ran.push('play'); }},
    {name: 'l.find', label: 'Find a book', description: 'Search the library by title', icon: 'search', group: 'Library', quick: {rank: 90, when: cellNot(playing)}, run() { ran.push('find'); }},
    {name: 'l.sort', label: 'Sort', icon: 'sort', group: 'Library', quick: {rank: 80, when: cellNot(playing)}, run() { ran.push('sort'); }},
    {name: 'a.theme', label: 'Theme', icon: 'star', group: 'App', quick: 10, keys: ['Alt+S'], run() { ran.push('theme'); }},
    {name: 'a.about', label: 'About this app', group: 'App', description: 'Version and licences', run() { ran.push('about'); }}, // no icon: always labelled
  ]));
  offs.push(sp.commands.group('Playback', {icon: 'play'}), sp.commands.group('Library', {icon: 'library'}));
}
// a Cell<boolean> that follows another one, negated (the protocol: onDirty and getValue)
function cellNot(c) { return {onDirty: fn => c.onDirty(fn), getValue: () => !c.getValue(), hasValue: () => true}; }

afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  playing.setValue(false);
  ran.length = 0;
  await frames(2);
});

const open = async () => {
  localStorage.setItem('x3ui:v1:app:grid:preferences:nook.hinted', 'true');
  sample();
  const f = mount();
  await frames(2);
  const m = await f.open('menu');
  await until(() => tiles(f).length > 5);
  await frames(2);
  return {f, m};
};

describe('nook menu: the grid', () => {
  it('one section per command group, the group\'s icon on its header, nook\'s own group last', async () => {
    const {f} = await open();
    const s = sections(f);
    expect(s.map(x => x[0])).to.include.members(['Playback', 'Library', 'App', 'Nook']);
    expect(s.find(x => x[0] === 'Playback')[1]).to.equal('play');
    expect(s.find(x => x[0] === 'Library')[1]).to.equal('library');
    expect(s.slice(-2).map(x => x[0]), 'nook own groups last').to.include('Nook');
    const play = [...menuOf(f).querySelectorAll('.groups .gs')].find(x => x.querySelector('.gh').textContent === 'Playback');
    expect([...play.querySelectorAll('.tile')].map(t => t.dataset.name), 'preferences with `quick` are tiles in their group, beside its commands').to.deep.equal(['p.toggle', 'p.mute', 'p.speed']);
  });

  it('tiles are at least 44px, the columns are even, and a tile has a name for assistive tech', async () => {
    const {f} = await open();
    for (const t of tiles(f)) {
      const r = t.getBoundingClientRect();
      expect(r.width, t.dataset.name).to.be.at.least(44);
      expect(r.height, t.dataset.name).to.be.at.least(44);
      expect(t.getAttribute('aria-label'), t.dataset.name).to.be.ok;
    }
    const row = [...menuOf(f).querySelectorAll('.groups .gs')].find(s => s.querySelector('.gh').textContent === 'Playback').querySelectorAll('.tile');
    const widths = [...row].map(t => Math.round(t.getBoundingClientRect().width));
    expect(new Set(widths).size, `even columns: ${widths}`).to.equal(1);
  });

  it('icon-only by default: a desktop tooltip names it (the shortcut comes from aria-keyshortcuts); a tile without an icon shows its label', async () => {
    const {f} = await open();
    const speedTile = tile(f, 'p.speed');
    expect(getComputedStyle(speedTile.querySelector('.l')).display, 'no label').to.equal('none');
    expect(speedTile.dataset.tip).to.equal('Speed: 1x');
    expect(tile(f, 'a.theme').getAttribute('aria-keyshortcuts')).to.contain('Alt+S');
    expect(speedTile.hasAttribute('aria-keyshortcuts'), 'a preference has no shortcut').to.equal(false);
    expect(speedTile.querySelector('.v').textContent, 'a choice preference shows its value').to.equal('1x');
    const about = tile(f, 'a.about');
    expect(getComputedStyle(about.querySelector('.l')).display, 'without an icon the label shows').to.not.equal('none');
    expect(about.dataset.tip, 'and needs no tooltip').to.equal(undefined);
  });

  it('Show labels names every tile and drops the tooltips; it is a preference', async () => {
    const {f} = await open();
    expect(preference('nook.labels')).to.equal(false);
    await f.setPref({labels: true});
    expect(await until(() => getComputedStyle(tile(f, 'p.speed').querySelector('.l')).display !== 'none')).to.equal(true);
    expect(tile(f, 'p.speed').dataset.tip).to.equal(undefined);
    expect(stored('labels')).to.equal(true);
    await f.setPref({labels: false});
    expect(await until(() => getComputedStyle(tile(f, 'p.speed').querySelector('.l')).display === 'none')).to.equal(true);
  });

  it('a toggle preference tile is pressed and flips in place; a choice preference with 3 options asks in the search field; a plain action closes the menu and runs after it', async () => {
    const {f, m} = await open();
    const mute = tile(f, 'p.mute');
    expect(mute.getAttribute('aria-pressed')).to.equal('false');
    mute.click();
    expect(await until(() => mute.getAttribute('aria-pressed') === 'true')).to.equal(true);
    expect(m.isOpen, 'a switch keeps the menu open').to.equal(true);
    tile(f, 'p.speed').click();
    expect(await until(() => menuOf(f).hasAttribute('data-q') && found(f).length === 3), 'the options, in the same field').to.equal(true);
    expect(found(f).map(r => r.querySelector('.t').textContent)).to.deep.equal(['1x', '1.5x', '2x']);
    found(f)[2].click();
    expect(await until(() => preference('p.speed') === '2')).to.equal(true);
    expect(preference('p.mute')).to.equal(true, 'the switch set the preference');
    expect(await until(() => !menuOf(f).hasAttribute('data-q')), 'back to the grid').to.equal(true);
    tile(f, 'a.theme').click();
    expect(await until(() => !menuOf(f).open && ran.includes('theme'))).to.equal(true);
  });

  it('an unavailable tile stays in place, dimmed, and says why', async () => {
    const off = cell('Offline');
    offs.push(sp.commands.register({name: 'x.sync', label: 'Sync', icon: 'refresh', group: 'App', disabled: off, run() { ran.push('sync'); }}));
    const {f} = await open();
    const t = tile(f, 'x.sync');
    expect(t.getAttribute('aria-disabled')).to.equal('true');
    t.click();
    expect(await until(() => menuOf(f).querySelector('.why').textContent.includes('Offline'))).to.equal(true);
    expect(ran).to.not.include('sync');
  });
});

describe('nook menu: the keyboard', () => {
  it('the grid is one Tab stop; arrows move through it as drawn, Up and Down to the nearest tile in the next row, Home and End along a row', async () => {
    const {f} = await open();
    expect(tiles(f).filter(t => t.tabIndex === 0).length).to.equal(1);
    const first = tiles(f)[0];
    first.focus();
    const at = () => f.root.activeElement;
    key(at(), 'ArrowRight');
    expect(at()).to.equal(tiles(f)[1]);
    key(at(), 'ArrowLeft');
    expect(at()).to.equal(first);
    const top = first.getBoundingClientRect().top;
    key(at(), 'ArrowDown');
    expect(at().getBoundingClientRect().top, 'a lower row').to.be.greaterThan(top);
    key(at(), 'ArrowUp');
    expect(at().getBoundingClientRect().top).to.equal(top);
    key(at(), 'End');
    const row = [...menuOf(f).querySelectorAll('.qr .tile')]; // the first row: the quick items
    expect(at()).to.equal(row.at(-1));
    key(at(), 'Home');
    expect(at()).to.equal(row[0]);
    const r = x => x.getBoundingClientRect(), last = tiles(f).sort((a, b) => r(a).top - r(b).top || r(a).left - r(b).left).at(-1); // before focus scrolls the grid
    key(at(), 'End', {ctrlKey: true});
    expect(at(), 'Ctrl+End: the grid\'s last tile as drawn').to.equal(last);
  });

  it('arrows follow what is drawn in a right-to-left page too', async () => {
    document.documentElement.dir = 'rtl';
    try {
      const {f} = await open();
      const [a, b] = [...menuOf(f).querySelectorAll('.groups .gs')][0].querySelectorAll('.tile');
      a.focus();
      const left = b.getBoundingClientRect().left < a.getBoundingClientRect().left;
      key(f.root.activeElement, left ? 'ArrowLeft' : 'ArrowRight');
      expect(f.root.activeElement, 'the arrow toward the neighbour goes to it').to.equal(b);
    } finally { document.documentElement.dir = ''; }
  });

  it('typing jumps to the search with the character; Escape clears, then leaves the search, then closes the menu', async () => {
    const {f} = await open();
    tiles(f)[0].focus();
    key(f.root.activeElement, 'b');
    expect(await until(() => found(f).length > 0 || menuOf(f).querySelector('.pk > div')), 'the field').to.be.ok;
    const input = menuOf(f).querySelector('.pk > div').shadowRoot.querySelector('input');
    expect(await until(() => input.value === 'b')).to.equal(true);
    expect(await until(() => document.activeElement && deep() === input)).to.equal(true);
    expect(menuOf(f).hasAttribute('data-q'), 'the grid gives way to the results').to.equal(true);
    key(input, 'Escape');
    expect(await until(() => input.value === '')).to.equal(true);
    expect(menuOf(f).hasAttribute('data-q'), 'an empty field shows the grid again').to.equal(false);
    key(input, 'Escape');
    expect(await until(() => menuOf(f).querySelector('.pk').hidden), 'out of the search, back in the grid').to.equal(true);
    expect(menuOf(f).open).to.equal(true);
    expect(f.root.activeElement?.classList.contains('tile')).to.equal(true);
    key(f.root.activeElement, 'Escape');
    expect(await until(() => !menuOf(f).open)).to.equal(true);
  });

  it('Mod+K focuses the menu\'s own search while it is open', async () => {
    const {f} = await open();
    expect(sp.commands.get('nook.find')?.keys).to.include('Mod+K');
    await sp.commands.invoke('nook.find');
    expect(await until(() => !menuOf(f).querySelector('.pk').hidden)).to.equal(true);
    expect(await until(() => deep() === menuOf(f).querySelector('.pk > div').shadowRoot.querySelector('input'))).to.equal(true);
  });
});

describe('nook menu: trial round 2', () => {
  const tipUp = () => [...document.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open'));

  it('a tile that takes focus on its own (the menu opening, search clearing) shows no tooltip over the heading above it', async () => {
    const {f} = await open();
    await sleep(700);
    expect(tipUp(), 'opened by the keyboard: nothing named until a key moves on').to.equal(false);
    await sp.commands.invoke('nook.find');
    expect(await until(() => deep() === menuOf(f).querySelector('.pk > div').shadowRoot.querySelector('input'))).to.equal(true);
    key(deep(), 'Escape');
    expect(await until(() => f.root.activeElement?.classList.contains('tile')), 'focus is back on a tile').to.equal(true);
    await sleep(700);
    expect(tipUp(), 'clearing the search names nothing either').to.equal(false);
  });

  it('after the arrow keys move between tiles the tooltip sits below the tile (beside it on a section\'s last row) and never covers a section heading', async () => {
    const {f} = await open();
    await sleep(500);
    const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const tip = () => [...document.querySelectorAll('x3ui-tooltip')].find(t => t.matches(':popover-open'));
    let seen = 0;
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft']) {
      await sendKeys({press: k}); // real keys: focus a key moved rings (a synthetic one is not a key to the browser)
      await until(() => tip(), 1500);
      const t = tip(), on = f.root.activeElement;
      if (!t || !on?.classList.contains('tile')) continue;
      seen++;
      const r = t.getBoundingClientRect(), tr = on.getBoundingClientRect();
      expect(r.top >= tr.bottom - 1 || r.left >= tr.right - 1 || r.right <= tr.left + 1, `${k}: below or beside its tile, never above`).to.equal(true);
      for (const h of menuOf(f).querySelectorAll('.gh')) if (h.getBoundingClientRect().height) expect(hit(r, h.getBoundingClientRect()), `${k}: clear of the "${h.textContent}" heading`).to.equal(false);
      await sleep(250);
    }
    expect(seen, 'a tooltip was shown for the keys').to.be.above(1);
  });

  it('the Nook group: no Nook options tile (the header has the button), Move nook has its own glyph', async () => {
    const {f} = await open();
    expect(tile(f, 'nook.options'), 'no tile').to.equal(undefined);
    expect(menuOf(f).querySelector('.mhd .opt'), 'the header button').to.not.equal(null);
    expect(tile(f, 'nook.move').firstChild.getAttribute('key')).to.equal('move');
    expect(sp.commands.get('nook.options'), 'still a command (the palette, the keymap)').to.be.ok;
    expect(sp.commands.get('nook.toggle'), 'an optional nook has its on/off command').to.be.ok;
    expect(sp.commands.get('nook.enabled'), 'nook.enabled is a preference only').to.equal(null);
  });
});

describe('nook menu: the app\'s search inside it', () => {
  const SIZES = [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}];
  it('detailed results: icon, name, details (group with its icon, description), shortcut; a plain command closes and runs; a preference is changed right in the row', async () => {
    offs.push(sp.preferences.define([
      {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
      {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false},
    ]));
    offs.push(search.provide(sp.preferences.source()));
    const {f} = await open();
    menuOf(f).querySelector('.find').click();
    await until(() => menuOf(f).querySelector('.pk > div'));
    const input = menuOf(f).querySelector('.pk > div').shadowRoot.querySelector('input');
    const type = text => { input.value = text; input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
    type('find a');
    expect(await until(() => found(f).some(r => r.textContent.includes('Find a book')))).to.equal(true);
    const row = found(f).find(r => r.querySelector('.t').textContent.includes('Find a book'));
    expect(row.querySelector('.s').textContent, 'group, then description').to.equal('Library · Search the library by title');
    expect(row.querySelector('.s x3ui-icon').getAttribute('key'), 'the group\'s icon').to.equal('library');
    type('font');
    expect(await until(() => found(f).length === 1)).to.equal(true);
    const line = found(f)[0].closest('.line');
    expect(line.classList.contains('c')).to.equal(true);
    const sel = line.querySelector('.ctl x3ui-select');
    expect(sel, 'a live control beside the option').to.be.ok;
    expect(line.querySelector('.ctl').contains(found(f)[0]), 'never inside the option').to.equal(false);
    await until(() => sel.shadowRoot);
    sel.choose('l');
    expect(await until(() => preference('reader.size') === 'l')).to.equal(true);
    expect(menuOf(f).open, 'changing a preference keeps the menu open').to.equal(true);
    type('justify');
    expect(await until(() => found(f).length === 1)).to.equal(true);
    const sw = found(f)[0].closest('.line').querySelector('.ctl [role=switch]');
    expect(sw).to.be.ok;
    sw.click();
    expect(await until(() => preference('reader.justify') === true)).to.equal(true);
    type('find a');
    await until(() => found(f).some(r => r.textContent.includes('Find a book')));
    found(f).find(r => r.textContent.includes('Find a book')).click();
    expect(await until(() => !menuOf(f).open && ran.includes('find')), 'closed, then ran').to.equal(true);
  });
});

describe('nook menu: a tile\'s own menu', () => {
  const context = t => t.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: 10, clientY: 10}));
  const tileMenu = f => menuOf(f).querySelector('x3ui-menu');
  const items = f => [...(tileMenu(f)?.querySelectorAll('[role^=menuitem]') ?? [])].map(b => b.textContent.trim());

  it('names the tile, its description and what can be done; never runs it; the nook menu stays open', async () => {
    const {f} = await open();
    context(tile(f, 'l.find'));
    expect(await until(() => tileMenu(f)?.open)).to.equal(true);
    expect(tileMenu(f).textContent).to.contain('Find a book');
    expect(tileMenu(f).textContent).to.contain('Search the library by title');
    expect(items(f), 'it is a quick item now: it can be taken out').to.deep.equal(['Remove from quick items']);
    expect(ran).to.deep.equal([]);
    expect(menuOf(f).open, 'the nook menu is still there').to.equal(true);
  });

  it('pin and unpin: the choice is per context and beats the app\'s ranks', async () => {
    const {f} = await open();
    expect(f.quick().map(s => s.name)).to.deep.equal(['l.find', 'l.sort', 'a.theme'], 'the library: the app\'s ranks');
    expect(f.quickContext()).to.equal('l.find,l.sort');
    context(tile(f, 'a.about')); // no icon: it can't be a quick item
    await until(() => tileMenu(f)?.open);
    expect(items(f)).to.not.include('Add to quick items');
    tileMenu(f).hide();
    context(tile(f, 'p.mute'));
    await until(() => tileMenu(f)?.open);
    [...tileMenu(f).querySelectorAll('[role^=menuitem]')].find(b => b.textContent.includes('Add to quick items')).click();
    expect(await until(() => f.quick().some(s => s.name === 'p.mute'))).to.equal(true);
    expect(f.quick().map(s => s.name), 'appended to this context\'s slots').to.deep.equal(['l.find', 'l.sort', 'a.theme', 'p.mute']);
    expect(await until(() => tile(f, 'p.mute', true))).to.be.ok;
    playing.setValue(true);
    await frames(3);
    expect(f.quickContext()).to.equal('p.mute,p.speed,p.toggle');
    expect(f.quick().map(s => s.name), 'another context keeps the app\'s ranks').to.deep.equal(['p.toggle', 'p.mute', 'p.speed', 'a.theme']);
    playing.setValue(false);
    await frames(3);
    context(tile(f, 'p.mute', true));
    await until(() => tileMenu(f)?.open);
    [...tileMenu(f).querySelectorAll('[role^=menuitem]')].find(b => b.textContent.includes('Remove from quick items')).click();
    expect(await until(() => !f.quick().some(s => s.name === 'p.mute'))).to.equal(true);
  });
});

describe('quick items by context', () => {
  it('while playing: the transport items; in the library: search and sort; slots stay put within a context', async () => {
    sample();
    const f = mount();
    await frames(3);
    expect(f.quick().map(s => s.name)).to.deep.equal(['l.find', 'l.sort', 'a.theme']);
    playing.setValue(true);
    await frames(3);
    expect(f.quick().map(s => s.name)).to.deep.equal(['p.toggle', 'p.mute', 'p.speed', 'a.theme']);
    const before = f.quick().map(s => s.name);
    await sp.preferences.set('p.mute', true); // a value change that is not a context change
    await frames(3);
    expect(f.quick().map(s => s.name)).to.deep.equal(before);
    playing.setValue(false);
    await frames(3);
    expect(f.quick().map(s => s.name)).to.deep.equal(['l.find', 'l.sort', 'a.theme']);
  });

  it('an unavailable item keeps its slot; the strip and the menu\'s quick items agree', async () => {
    const down = cell('Offline');
    offs.push(sp.commands.register({name: 'q.sync', label: 'Sync', icon: 'refresh', group: 'App', quick: 95, disabled: down, run() {}}));
    const {f} = await open();
    expect(f.quick().map(s => s.name)[0]).to.equal('q.sync');
    expect(tile(f, 'q.sync', true).getAttribute('aria-disabled')).to.equal('true');
    expect([...menuOf(f).querySelectorAll('.qr .tile')].map(t => t.dataset.name)).to.deep.equal(f.quick().map(s => s.name));
  });
});

describe('search results: rows with a live control (pick `ctl`)', () => {
  it('a row\'s control is made once per key, sits beside the option, and is released when the pick is disposed', async () => {
    const made2 = [];
    const p = (await import('../../src/compositions/pick/index.js')).install(ui).create({
      presentation: 'dialog',
      sources: [{id: 's', label: 'S', run: () => [{id: 'a', title: 'Alpha', ctl: {key: 'a', make(signal) { const b = document.createElement('button'); b.textContent = 'live'; made2.push(signal); return b; }}}]}],
      onAccept: () => 'stay',
    });
    p.open();
    expect(await until(() => p.list.querySelector('.ctl button'))).to.be.ok;
    const row = p.list.querySelector('.row'), line = row.closest('.line');
    expect(line.querySelector('.ctl button')).to.be.ok;
    expect(row.contains(line.querySelector('.ctl')), 'beside, not inside').to.equal(false);
    p.requery();
    await sleep(100);
    expect(made2.length, 'made once').to.equal(1);
    p.dispose();
    expect(made2[0].aborted, 'released').to.equal(true);
  });
});

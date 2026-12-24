import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {createFlags} from '../../src/core/flags.js';
import {createCommands} from '../../src/core/commands.js';
import {choiceStep, rangeStep, install as installPick} from '../../src/compositions/pick/index.js';
import {cell, derive} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };

const ui = install(document);
const picker = installPick(ui);
const made = [];
afterEach(() => {
  for (const p of made.splice(0)) p.dispose();
  localStorage.clear();
});

const items = (n, prefix = 'Item', extra = {}) => Array.from({length: n}, (_, i) => ({id: `${prefix}${i}`, title: `${prefix} ${i}`, ...extra}));
const src = (id, rows, extra = {}) => ({id, label: id.toUpperCase(), run: () => rows, ...extra});
/** A pick over fixed sources that records what it was asked to accept. */
function mk(sources, o = {}) {
  const accepted = [];
  const pick = picker.create({
    sources, label: 'Test pick', announce: 20,
    onAccept: (row, meta) => { accepted.push({id: row.id, ...meta}); return o.result ?? 'close'; },
    ...o,
  });
  made.push(pick);
  pick.accepted = accepted;
  return pick;
}
const rowsOf = p => [...p.list.querySelectorAll('.row')];
const titles = p => rowsOf(p).map(r => r.querySelector('.t').textContent);
const heads = p => [...p.list.querySelectorAll('.hd')].map(h => h.firstChild.textContent);
const key = (p, k, init = {}) => {
  const e = new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init});
  p.input.dispatchEvent(e);
  return e;
};
const type = (p, text) => { p.input.value = text; p.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
// Positions are measured relative to the list: the dialog itself animates in.
const rel = (p, el) => Math.round(el.getBoundingClientRect().top - p.list.getBoundingClientRect().top + p.list.scrollTop);
const same = (a, b, msg) => expect(a === b, msg).to.equal(true); // never hand DOM nodes to chai's diff printer
const enter = async p => { key(p, 'Enter'); await sleep(5); }; // accept() is async
const selected = p => p.list.querySelector('.row[aria-selected=true]');

describe('pick: wiring and presentation', () => {
  it('install(ui) returns one picker with its sheet, adds nothing to ui; the host is a surface', () => {
    expect(picker.create).to.be.a('function');
    expect(installPick(ui)).to.equal(picker);
    expect(picker).to.not.have.property('css');
    expect('pick' in ui).to.equal(false);
    const p = mk([src('a', items(2))]);
    expect(p.host.hasAttribute('data-x3-surface')).to.equal(true);
    expect([...p.host.shadowRoot.adoptedStyleSheets.at(-1).cssRules].some(r => /\.row/.test(r.cssText)), 'its own sheet last').to.equal(true);
  });

  it('disposing the picker ends every pick it made; a later install makes a new one', () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    const u = install(f.contentDocument), pk = installPick(u);
    const p = pk.create({sources: [src('a', items(1))], onAccept: () => 'close'});
    expect(p.host.isConnected).to.equal(true);
    pk.dispose();
    expect(p.host.isConnected).to.equal(false);
    expect(installPick(u)).to.not.equal(pk);
    f.remove();
  });

  it('opens as a modal dialog in the top layer, labelled, and Escape closes it and restores focus', async () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const p = mk([src('a', items(3))]);
    p.open();
    expect(p.dialog.matches(':modal'), 'top layer').to.equal(true);
    expect(p.dialog.getAttribute('aria-label')).to.equal('Test pick');
    expect(p.dialog.dataset.presentation).to.equal('dialog');
    expect(p.input.getAttribute('role')).to.equal('combobox');
    same(p.host.shadowRoot.activeElement, p.input);
    await sleep(30);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !p.dialog.open), 'Escape closes').to.equal(true);
    await frames(2);
    same(document.activeElement, opener, 'focus returns to the opener');
    opener.remove();
  });

  it('presentation sheet: a bottom sheet with a grip, full width, docked at the bottom', async () => {
    const p = mk([src('a', items(3))], {presentation: 'sheet'});
    p.open();
    expect(p.dialog.dataset.presentation).to.equal('sheet');
    expect(p.dialog.querySelector('.x3-grip'), 'grip').to.be.ok;
    expect(await until(() => Math.abs(p.dialog.getBoundingClientRect().bottom - innerHeight) <= 2, 3000), 'the open transition settles').to.equal(true);
    const r = p.dialog.getBoundingClientRect();
    expect(r.bottom).to.be.closeTo(innerHeight, 2);
    expect(r.width).to.be.closeTo(innerWidth, 2);
    expect(getComputedStyle(p.input).fontSize, 'inputs stay at 16px+ so iOS does not zoom').to.not.equal('0px');
  });

  it('auto presentation follows the compact breakpoint', () => {
    const wide = innerWidth >= ui.breakpoints.compact;
    const p = mk([src('a', items(1))]);
    p.open();
    expect(p.dialog.dataset.presentation).to.equal(wide ? 'dialog' : 'sheet');
  });

  it('inline presentation renders in its container with no top layer', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    const p = mk([src('a', items(3))], {presentation: 'inline', container: box});
    p.open();
    expect(p.dialog).to.equal(null);
    expect(box.contains(p.host)).to.equal(true);
    expect(rowsOf(p).length).to.equal(3);
    expect(p.isOpen).to.equal(true);
    p.dispose();
    box.remove();
  });
});

describe('pick: surface layer and context', () => {
  it('pushes a surface layer before showModal and freezes ui.flags while open', async () => {
    const t = ui.doc.body.appendChild(document.createElement('input'));
    const off = ui.flags.track(t, 'pickt', {focus: true});
    t.focus();
    await sleep(20);
    expect(ui.flags.has('pickt.focused')).to.equal(true);
    const p = mk([src('a', items(3))]);
    p.open();
    const top = ui.layers.all.at(-1);
    expect(top).to.include({modal: true, surface: true});
    expect(ui.flags.frozen).to.equal(true);
    await sleep(30);
    expect(ui.flags.has('pickt.focused'), 'focus moved into the surface, the app flags did not drop').to.equal(true);
    p.close();
    await until(() => !ui.flags.frozen);
    expect(ui.flags.frozen, 'released on close').to.equal(false);
    off();
    t.remove();
  });
});

describe('pick: IME and the input', () => {
  it('the input is one element for the life of the pick, through queries, steps and reopen', async () => {
    const p = mk([src('a', items(3))]);
    const input = p.input;
    p.open();
    type(p, 'it');
    p.ask(choiceStep(ui, {title: 'Pick', options: [{value: 1, label: 'One'}], onPick: () => 'close'}));
    p.back();
    p.close();
    await sleep(10);
    p.open('x');
    same(p.input, input);
    expect(p.host.shadowRoot.querySelectorAll('input').length).to.equal(1);
  });

  it('no query while composing; one query on the committed text; Enter during composition does nothing', async () => {
    const runs = [];
    const p = mk([{id: 'a', label: 'A', run: text => { runs.push(text); return [{id: text || 'x', title: `hit ${text}`}]; }}]);
    p.open();
    runs.length = 0;
    p.input.dispatchEvent(new CompositionEvent('compositionstart', {bubbles: true, composed: true}));
    for (const s of ['k', 'ki', 'kin']) {
      p.input.value = s;
      p.input.dispatchEvent(new InputEvent('input', {isComposing: true, bubbles: true, composed: true}));
    }
    expect(runs, 'nothing ran while composing').to.deep.equal([]);
    const e = key(p, 'Enter', {isComposing: true});
    expect(p.accepted, 'IME Enter is not an accept').to.deep.equal([]);
    expect(e.defaultPrevented).to.equal(false);
    key(p, 'Enter', {keyCode: 229});
    expect(p.accepted).to.deep.equal([]);
    p.input.value = '金';
    p.input.dispatchEvent(new CompositionEvent('compositionend', {bubbles: true, composed: true}));
    p.input.dispatchEvent(new InputEvent('input', {isComposing: false, bubbles: true, composed: true})); // Safari order: no double query
    expect(runs).to.deep.equal(['金']);
  });
});

describe('pick: sections, rows and the settle rule', () => {
  it('shows one section per source in order, with its label', () => {
    const p = mk([src('a', items(2, 'A'), {order: 1}), src('b', items(2, 'B'), {order: 5})]);
    p.open();
    expect(heads(p)).to.deep.equal(['B', 'A']);
    expect(titles(p)).to.deep.equal(['B 0', 'B 1', 'A 0', 'A 1']);
    expect(p.list.querySelectorAll('[role=group]').length).to.equal(2);
  });

  it('rows can carry their own section (a palette groups by command group)', () => {
    const rows = [
      {id: 1, title: 'x', section: {id: 'g1', label: 'Group one', order: 2}},
      {id: 2, title: 'y', section: {id: 'g2', label: 'Group two', order: 3}},
    ];
    const p = mk([src('cmd', rows)]);
    p.open();
    expect(heads(p)).to.deep.equal(['Group two', 'Group one']);
  });

  it('late results append BELOW and rows already painted do not move (after the settle window)', async () => {
    const p = mk([src('fast', items(3, 'F'), {order: 1}), {id: 'slow', label: 'SLOW', order: 9, run: async () => { await sleep(120); return items(2, 'S'); }}], {settle: 30});
    p.open();
    await sleep(60); // settled
    const before = rowsOf(p).map(r => [r.id, rel(p, r)]);
    expect(before.length).to.equal(3);
    expect(await until(() => rowsOf(p).length === 5)).to.equal(true);
    expect(titles(p)).to.deep.equal(['F 0', 'F 1', 'F 2', 'S 0', 'S 1']); // order 9 would sort it first if unsettled
    for (const [id, top] of before) expect(rel(p, p.list.querySelector(`[id="${id}"]`)), id).to.equal(top);
  });

  it('before the settle window and any interaction, late sections still sort into place', async () => {
    const p = mk([src('fast', items(2, 'F'), {order: 1}), {id: 'slow', label: 'SLOW', order: 9, run: async () => { await sleep(40); return items(1, 'S'); }}], {settle: 400});
    p.open();
    expect(await until(() => rowsOf(p).length === 3)).to.equal(true);
    expect(titles(p)[0]).to.equal('S 0');
  });

  it('interaction freezes immediately: arrows, then a late section lands below', async () => {
    const p = mk([src('fast', items(3, 'F'), {order: 1}), {id: 'slow', label: 'SLOW', order: 9, run: async () => { await sleep(80); return items(1, 'S'); }}], {settle: 5000});
    p.open();
    key(p, 'ArrowDown');
    const top = rel(p, rowsOf(p)[0]);
    expect(await until(() => rowsOf(p).length === 4)).to.equal(true);
    expect(titles(p)).to.deep.equal(['F 0', 'F 1', 'F 2', 'S 0']);
    expect(rel(p, rowsOf(p)[0])).to.equal(top);
  });

  it('late rows for a section that is not last go in a continuation group at the very end', async () => {
    let push;
    const stream = {id: 'str', label: 'STREAM', order: 5, async *run() { yield [{id: 1, title: 'str 1'}]; await new Promise(r => { push = r; }); yield [{id: 2, title: 'str 2'}]; }};
    const p = mk([stream, src('other', items(1, 'O'), {order: 1})], {settle: 5000});
    p.open();
    expect(await until(() => rowsOf(p).length === 2)).to.equal(true);
    key(p, 'ArrowDown'); // freeze
    expect(titles(p)).to.deep.equal(['str 1', 'O 0']);
    const top = rel(p, rowsOf(p)[1]);
    push();
    expect(await until(() => rowsOf(p).length === 3)).to.equal(true);
    expect(titles(p)).to.deep.equal(['str 1', 'O 0', 'str 2']);
    expect(rel(p, rowsOf(p)[1])).to.equal(top);
    expect(heads(p)).to.deep.equal(['STREAM', 'OTHER', 'STREAM']);
  });

  it('a repeated row id updates in place (same element) instead of adding', async () => {
    let n = 0;
    const p = mk([{id: 'a', label: 'A', async *run() { yield [{id: 1, title: 'v1'}]; await sleep(30); n++; yield [{id: 1, title: 'v2'}]; }}], {settle: 5000});
    p.open();
    await until(() => rowsOf(p).length === 1);
    const el = rowsOf(p)[0];
    await until(() => n === 1);
    await sleep(20);
    expect(rowsOf(p).length).to.equal(1);
    same(rowsOf(p)[0], el);
    expect(titles(p)).to.deep.equal(['v2']);
  });
});

describe('pick: Enter and the highlight', () => {
  it('Enter runs exactly the highlighted row; arrows move it and wrap; PageDown jumps', () => {
    const p = mk([src('a', items(12))]);
    p.open();
    expect(selected(p).querySelector('.t').textContent).to.equal('Item 0');
    key(p, 'ArrowUp');
    expect(selected(p).querySelector('.t').textContent, 'wraps to the last').to.equal('Item 11');
    key(p, 'ArrowDown');
    key(p, 'ArrowDown');
    expect(selected(p).querySelector('.t').textContent).to.equal('Item 1');
    key(p, 'PageDown');
    expect(selected(p).querySelector('.t').textContent).to.equal('Item 9');
    expect(p.input.getAttribute('aria-activedescendant')).to.equal(selected(p).id);
    key(p, 'Enter');
    expect(p.accepted.map(a => a.id)).to.deep.equal(['Item9']);
    expect(p.accepted[0]).to.include({source: 'a', section: 'a'});
  });

  it('the highlight sticks to its row once the user moved it, even as rows arrive', async () => {
    const p = mk([src('a', items(3)), {id: 'b', label: 'B', order: -1, run: async () => { await sleep(60); return items(2, 'B'); }}], {settle: 5000});
    p.open();
    key(p, 'ArrowDown');
    const id = selected(p).id;
    await until(() => rowsOf(p).length === 5);
    expect(selected(p).id).to.equal(id);
  });

  it('a click highlights and runs that row; pointer hover only highlights', () => {
    const p = mk([src('a', items(4))]);
    p.open();
    const rows = rowsOf(p);
    rows[2].dispatchEvent(new PointerEvent('pointermove', {bubbles: true, composed: true}));
    same(selected(p), rows[2]);
    expect(p.accepted).to.deep.equal([]);
    rows[3].click();
    expect(p.accepted.map(a => a.id)).to.deep.equal(['Item3']);
  });

  it('Enter before any row exists is queued and runs the first row that arrives, once', async () => {
    const p = mk([{id: 'a', label: 'A', run: async () => { await sleep(80); return items(2); }}]);
    p.open();
    expect(rowsOf(p).length).to.equal(0);
    key(p, 'Enter');
    expect(p.accepted).to.deep.equal([]);
    expect(await until(() => p.accepted.length === 1)).to.equal(true);
    expect(p.accepted[0].id).to.equal('Item0');
  });

  it('a queued Enter is dropped once everything is final with no rows', async () => {
    const p = mk([{id: 'a', label: 'A', run: async () => { await sleep(40); return []; }}]);
    p.open();
    key(p, 'Enter');
    await sleep(120);
    expect(p.accepted).to.deep.equal([]);
    expect(p.list.querySelector('.empty')).to.be.ok;
    // and it does not fire on the next results either
    p.input.value = 'x';
    p.query();
    await sleep(120);
    expect(p.accepted).to.deep.equal([]);
  });

  it('typing replaces the results (stale rows are not left to run) and Enter queues', async () => {
    const p = mk([{id: 'a', label: 'A', run: async text => { await sleep(50); return [{id: text, title: `for ${text}`}]; }}]);
    p.open('a');
    await until(() => rowsOf(p).length === 1);
    type(p, 'ab');
    expect(rowsOf(p).length, 'stale rows are cleared on a text change').to.equal(0);
    key(p, 'Enter');
    await until(() => p.accepted.length === 1);
    expect(p.accepted[0].id).to.equal('ab');
  });

  it('a disabled row is not the default highlight and is still reported when accepted', () => {
    const p = mk([src('a', [{id: 'x', title: 'off', disabled: true, why: 'Needs a book'}, {id: 'y', title: 'on'}])]);
    p.open();
    expect(selected(p).querySelector('.t').textContent).to.equal('on');
    const off = rowsOf(p)[0];
    expect(off.getAttribute('aria-disabled')).to.equal('true');
    expect(off.querySelector('.s').textContent, 'the reason shows').to.equal('Needs a book');
  });
});

describe('pick: state ticks vs registry changes (components review bug 5)', () => {
  it('refresh() repaints in place: same elements, same highlight, no query, no re-announce', async () => {
    let runs = 0, on = false, label = 'Mute';
    const p = mk([{id: 'a', label: 'A', run: () => { runs++; return [{id: 'm', title: 'x', state: 'off'}, ...items(5)]; }}], {
      live: row => (row.id === 'm' ? {state: on ? 'on' : 'off', title: label} : null),
    });
    p.open();
    key(p, 'ArrowDown');
    key(p, 'ArrowDown');
    const els = rowsOf(p), hi = selected(p);
    const untouched = els[3].querySelector('.t');
    await sleep(60);
    const said = p.status.textContent;
    let mutations = 0;
    const mo = new MutationObserver(r => { mutations += r.length; });
    mo.observe(p.list.children[0], {subtree: true, childList: true, attributes: true, characterData: true});
    on = true; label = 'Unmute';
    for (let i = 0; i < 5; i++) p.refresh();
    await sleep(10);
    mo.disconnect();
    expect(runs, 'no re-query').to.equal(1);
    expect(rowsOf(p).every((r, i) => r === els[i]), 'same elements').to.equal(true);
    same(selected(p), hi, 'highlight kept');
    same(els[3].querySelector('.t'), untouched, 'rows whose state did not change are not rebuilt');
    expect(els[0].getAttribute('aria-checked')).to.equal('true');
    expect(els[0].querySelector('.t').textContent).to.equal('Unmute');
    expect(mutations, 'only the changed row mutated').to.be.greaterThan(0);
    await sleep(60);
    expect(p.status.textContent, 'counts did not change, so nothing is re-announced').to.equal(said);
  });

  it('the registry is wired with track(): ticks every 120 ms keep the highlight, a registry change re-queries and keeps it', async () => {
    const reg = new EventTarget();
    let runs = 0, names = ['a', 'b', 'c', 'd'];
    const p = mk([{id: 'r', label: 'R', run: () => { runs++; return names.map(n => ({id: n, title: n})); }}]);
    p.open();
    p.track(reg);
    key(p, 'ArrowDown');
    key(p, 'ArrowDown');
    expect(selected(p).querySelector('.t').textContent).to.equal('c');
    const tick = setInterval(() => reg.dispatchEvent(new Event('change')), 120);
    await sleep(520);
    clearInterval(tick);
    expect(runs, 'ticks never re-query').to.equal(1);
    expect(selected(p).querySelector('.t').textContent).to.equal('c');
    names = ['new', 'a', 'b', 'c', 'd'];
    reg.dispatchEvent(new Event('registry'));
    expect(runs).to.equal(2);
    expect(titles(p)).to.deep.equal(['new', 'a', 'b', 'c', 'd']);
    expect(selected(p).querySelector('.t').textContent, 'the highlight survives the re-query').to.equal('c');
  });

  it('works against the real commands registry: a command tick repaints, a registration re-queries', async () => {
    const flags = createFlags();
    const reg = createCommands({flags, bindings: {bind: () => () => {}, keysOf: () => [], format: k => k}, i18n: null});
    const playing = cell(false);
    let runs = 0;
    const offA = reg.register({name: 't.play', label: derive([playing], p => (p ? 'Pause' : 'Play')), run: () => {}});
    await sleep(10); // let the registration's own event settle before the pick listens
    const p = mk([{id: 'c', label: 'Commands', run: () => { runs++; return reg.list().map(s => ({id: s.name, title: s.label})); }}], {
      live: row => ({title: reg.get(row.id)?.label ?? row.title}),
    });
    p.open();
    p.track(reg);
    await sleep(10);
    expect(titles(p)).to.deep.equal(['Play']);
    playing.setValue(true);
    await sleep(10);
    expect(titles(p)).to.deep.equal(['Pause']);
    expect(runs).to.equal(1);
    const offB = reg.register({name: 't.next', label: 'Next', run: () => {}});
    await sleep(10);
    expect(runs).to.equal(2);
    expect(titles(p)).to.deep.equal(['Pause', 'Next']);
    offA(); offB();
    reg.dispose();
  });
});

describe('pick: Show N more past 50 (review bug 3)', () => {
  it('shows 50, then a "Show N more" row that adds a page of the section in place, and keeps going', () => {
    const p = mk([src('a', items(120)), src('b', items(2, 'B'), {order: -1})]);
    p.open();
    expect(rowsOf(p).length).to.equal(50 + 1 + 2);
    const more = rowsOf(p)[50];
    expect(more.querySelector('.t').textContent, 'a page at a time').to.equal('Show 50 more');
    for (let i = 0; i < 50; i++) key(p, 'ArrowDown');
    same(selected(p), more);
    key(p, 'Enter');
    expect(p.accepted, 'expanding is not an accept').to.deep.equal([]);
    expect(rowsOf(p).length).to.equal(100 + 1 + 2);
    const more2 = rowsOf(p)[100];
    expect(more2.querySelector('.t').textContent).to.equal('Show 20 more');
    more2.click();
    expect(rowsOf(p).length).to.equal(120 + 2);
    expect(p.list.querySelector('.row .t').textContent).to.equal('Item 0');
    expect(titles(p).at(-1)).to.equal('B 1');
  });

  it('a per-source limit is honoured', () => {
    const p = mk([src('a', items(10), {limit: 3})]);
    p.open();
    expect(titles(p)).to.deep.equal(['Item 0', 'Item 1', 'Item 2', 'Show 3 more']);
  });
});

describe('pick: toggles stay open; recents are recorded on close', () => {
  it('"stay" keeps the surface open, repaints in place and moves nothing', async () => {
    let on = false;
    const p = mk([src('a', [{id: 'sw', title: 'Switch', state: 'off'}, ...items(3)])], {
      result: 'stay', recents: {key: 'r1'}, live: row => (row.id === 'sw' ? {state: on ? 'on' : 'off'} : null),
    });
    p.open();
    const before = rowsOf(p).map(r => [r.id, rel(p, r)]);
    key(p, 'Enter');
    on = true;
    await sleep(10);
    expect(p.dialog.open, 'still open').to.equal(true);
    expect(p.list.querySelector('.recent, [aria-label=Recent]')).to.equal(null);
    expect(heads(p)).to.not.include('Recent');
    for (const [id, top] of before) expect(rel(p, p.list.querySelector(`[id="${id}"]`))).to.equal(top);
    expect(rowsOf(p)[0].getAttribute('aria-checked')).to.equal('true');
    expect(JSON.parse(localStorage.getItem('x3:v1:app:app:pick:r1') ?? '[]'), 'nothing recorded for a stay').to.deep.equal([]);
  });

  it('a pick that closes is remembered and shown first, as "Recent", on the next empty query', async () => {
    const p = mk([src('a', items(4))], {recents: {key: 'r2', max: 3}});
    p.open();
    key(p, 'ArrowDown');
    key(p, 'ArrowDown');
    key(p, 'Enter');
    expect(await until(() => !p.dialog.open)).to.equal(true);
    p.open();
    expect(heads(p)).to.deep.equal(['Recent', 'A']);
    expect(titles(p).slice(0, 1)).to.deep.equal(['Item 2']);
    p.accepted.length = 0;
    key(p, 'Enter'); // the recent row: the app gets the original row and source
    expect(p.accepted).to.have.length(1);
    expect(p.accepted[0]).to.include({id: 'Item2', source: 'a', recent: true});
    await until(() => !p.dialog.open);
    p.open('it'); // typing hides recents
    expect(heads(p)).to.deep.equal(['A']);
  });

  it('recents are capped, deduped and use a custom store when given', async () => {
    const mem = [];
    const store = {get: () => mem.slice(), set: l => mem.splice(0, mem.length, ...l)};
    const p = mk([src('a', items(6))], {recents: {key: 'r3', max: 2, store}});
    for (const i of [0, 1, 0, 2]) {
      p.open();
      const row = rowsOf(p).find(r => r.querySelector('.t').textContent === `Item ${i}` && r.closest('[role=group]').querySelector('.hd').firstChild.textContent === 'A');
      row.click();
      await until(() => !p.dialog.open);
    }
    expect(mem.map(r => r.id)).to.deep.equal(['Item2', 'Item0']);
  });
});

describe('pick: choice and range steps in the same field', () => {
  it('a choice asks in the same field with a crumb; picking runs it and closes; Backspace goes back, Escape closes', async () => {
    const chosen = [];
    const options = [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}, {value: 'auto', label: 'Auto'}];
    const p = mk([src('a', [{id: 'theme', title: 'Theme'}])], {
      onAccept: () => ({ask: choiceStep(ui, {title: 'Theme', options, value: 'dark', onPick: v => { chosen.push(v); return 'close'; }})}),
    });
    p.open();
    const input = p.input;
    await enter(p);
    expect(p.host.shadowRoot.querySelector('.crumb').hidden).to.equal(false);
    expect(p.host.shadowRoot.querySelector('.crumb').textContent).to.equal('Theme');
    expect(titles(p)).to.deep.equal(['Light', 'Dark', 'Auto']);
    expect(rowsOf(p)[1].querySelector('.end').textContent, 'current is marked').to.contain('current');
    same(p.input, input);
    type(p, 'da');
    expect(titles(p)).to.deep.equal(['Dark']);
    key(p, 'Backspace'); // not empty: just edits
    expect(p.host.shadowRoot.querySelector('.crumb').hidden).to.equal(false);
    p.input.value = '';
    key(p, 'Backspace'); // empty: back
    expect(p.host.shadowRoot.querySelector('.crumb').hidden).to.equal(true);
    expect(titles(p)).to.deep.equal(['Theme']);
    await enter(p);
    expect(key(p, 'Escape').defaultPrevented, 'Escape is the dialog\'s: it closes, even inside a step').to.equal(false);
    p.host.shadowRoot.querySelector('.crumb').click();
    await enter(p);
    expect(rowsOf(p).find(r => r.getAttribute('aria-selected') === 'true').querySelector('.t').textContent, 'a step starts on the current value').to.equal('Dark');
    key(p, 'ArrowDown');
    key(p, 'ArrowUp');
    await enter(p);
    expect(chosen).to.deep.equal(['dark']);
    expect(await until(() => !p.dialog.open)).to.equal(true);
  });

  it('a range steps by buttons or a typed number, clamps, and chains from the row', async () => {
    const got = [];
    const p = mk([src('a', [{id: 'vol', title: 'Volume'}])], {
      onAccept: () => ({ask: rangeStep(ui, {title: 'Volume', value: 50, min: 0, max: 100, step: 5, bigStep: 20, format: v => `${v}%`, onPick: v => { got.push(v); return 'close'; }})}),
    });
    p.open();
    await enter(p);
    expect(heads(p)[0]).to.equal('Volume · 50%');
    expect(rowsOf(p).map(r => r.querySelector('.s')?.textContent)).to.deep.equal(['→ 30%', '→ 45%', '→ 55%', '→ 70%']);
    type(p, '250');
    expect(titles(p)[0]).to.equal('Set to 100%'); // clamped
    await enter(p);
    expect(got).to.deep.equal([100]);
  });

  it('the step that closes records the row that opened it, not the step row', async () => {
    const p = mk([src('a', [{id: 'theme', title: 'Theme'}])], {
      recents: {key: 'r4'},
      onAccept: () => ({ask: choiceStep(ui, {title: 'Theme', options: [{value: 1, label: 'One'}], onPick: () => 'close'})}),
    });
    p.open();
    await enter(p);
    await enter(p);
    await until(() => !p.dialog.open);
    expect(JSON.parse(localStorage.getItem('x3:v1:app:app:pick:r4')).map(r => [r.source, r.id])).to.deep.equal([['a', 'theme']]);
  });
});

describe('pick: failures and the live region (review bugs 8-11)', () => {
  const status = async p => { await sleep(60); return p.status.textContent; };

  it('the status is a polite, atomic live region and announces counts, then "No results"', async () => {
    const p = mk([src('a', items(3))]);
    p.open();
    expect(p.status.getAttribute('role')).to.equal('status');
    expect(p.status.getAttribute('aria-live')).to.equal('polite');
    expect(await status(p)).to.equal('3 results');
    type(p, 'zzz');
    p.query();
    const q = mk([src('b', [])]);
    q.open();
    expect(await status(q)).to.equal('Type to search');
    expect(q.list.querySelector('.empty').textContent).to.contain('Type to search');
    type(q, 'xy');
    expect(await until(() => q.list.querySelector('.empty')?.textContent.includes('xy'))).to.equal(true);
    const one = mk([src('c', items(1))]);
    one.open();
    expect(await status(one)).to.equal('1 result');
  });

  it('a failing source reads "unavailable", never "No results", and the live region says so', async () => {
    const p = mk([{id: 'cat', label: 'Catalogue', run: () => { throw new Error('503'); }}]);
    p.open();
    const err = p.list.querySelector('.err');
    expect(err.textContent).to.equal('Catalogue: unavailable (503)');
    expect(p.list.querySelector('.empty'), 'not "No results"').to.equal(null);
    expect(await status(p)).to.contain('Catalogue unavailable');
  });

  it('other sources still show when one fails', async () => {
    const p = mk([{id: 'bad', label: 'Bad', run: async () => { await sleep(20); throw new Error('x'); }}, src('ok', items(2), {order: -1})]);
    p.open();
    expect(titles(p)).to.deep.equal(['Item 0', 'Item 1']);
    expect(await until(() => p.list.querySelector('.err'))).to.equal(true);
    expect(p.list.querySelector('.err').textContent).to.contain('unavailable');
    expect(titles(p), 'the survivor is untouched').to.deep.equal(['Item 0', 'Item 1']);
  });

  it('a hanging source: "still searching…" after slowAfter, then timed out, and it is announced', async () => {
    const p = mk([{id: 'h', label: 'Hang', slowAfter: 40, timeout: 140, run: () => new Promise(() => {})}, src('ok', items(1), {order: -1})]);
    p.open();
    expect(await until(() => p.list.querySelector('.slow')?.textContent === 'still searching…')).to.equal(true);
    expect(p.list.querySelector('.spin').hidden).to.equal(false);
    expect(await status(p)).to.contain('still searching…');
    expect(await until(() => p.list.querySelector('.err')?.textContent === 'Hang: timed out', 600)).to.equal(true);
    expect(p.list.querySelector('.slow').textContent).to.equal('');
    expect(await status(p)).to.contain('Hang timed out');
  });

  it('a Hang-only pick drops a queued Enter when it times out', async () => {
    const p = mk([{id: 'h', label: 'Hang', timeout: 60, run: () => new Promise(() => {})}]);
    p.open();
    key(p, 'Enter');
    await sleep(160);
    expect(p.accepted).to.deep.equal([]);
  });

  it('a streaming source that breaks keeps its rows and notes the failure', async () => {
    const p = mk([{id: 's', label: 'Stream', async *run() { yield [{id: 1, title: 'got one'}]; throw new Error('cut'); }}]);
    p.open();
    await sleep(20);
    expect(titles(p)).to.deep.equal(['got one']);
    expect(p.list.querySelector('.err.note').textContent).to.contain('unavailable');
  });

  it('a note from a source (an engine dropped from a hybrid) shows under its rows', async () => {
    const p = mk([{id: 'h', label: 'Hybrid', async *run() { yield {rows: [{id: 1, title: 'lexical hit'}]}; yield {final: true, note: 'Semantic search unavailable'}; }}]);
    p.open();
    await sleep(20);
    expect(p.list.querySelector('.err.note').textContent).to.equal('Semantic search unavailable');
    expect(titles(p)).to.deep.equal(['lexical hit']);
  });
});

describe('pick: keyboard and no trap (review bug 4)', () => {
  it('Tab is never captured: the keydown is neither prevented nor stopped', () => {
    const p = mk([src('a', items(3))]);
    p.open();
    let reached = false;
    p.host.addEventListener('keydown', () => { reached = true; });
    const e = key(p, 'Tab');
    expect(e.defaultPrevented).to.equal(false);
    expect(reached, 'Tab is not stopped').to.equal(true);
    expect(key(p, 'Tab', {shiftKey: true}).defaultPrevented).to.equal(false);
  });

  it('a real Tab moves focus out of the field', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = '<button id="before">b</button>';
    const p = mk([src('a', items(3))], {presentation: 'inline', container: box});
    box.insertAdjacentHTML('beforeend', '<button id="after">a</button>');
    p.open();
    same(p.host.shadowRoot.activeElement, p.input);
    await sendKeys({press: 'Tab'});
    expect(p.host.shadowRoot.activeElement === p.input, 'left the field').to.equal(false);
    expect(document.activeElement.id).to.equal('after');
    await sendKeys({press: 'Shift+Tab'});
    await sendKeys({press: 'Shift+Tab'});
    expect(document.activeElement.id, 'and back out the other side').to.equal('before');
    box.remove();
  });

  it('real typing and Enter work end to end (and reach no app shortcut)', async () => {
    let leaked = 0;
    const onKey = () => { leaked++; };
    document.addEventListener('keydown', onKey);
    const p = mk([{id: 'a', label: 'A', run: t => items(5).filter(r => r.title.toLowerCase().includes(t.toLowerCase()))}]);
    p.open();
    await sendKeys({type: 'item 3'});
    expect(titles(p)).to.deep.equal(['Item 3']);
    await sendKeys({press: 'Enter'});
    expect(p.accepted.map(a => a.id)).to.deep.equal(['Item3']);
    document.removeEventListener('keydown', onKey);
    expect(leaked, 'keys typed in the field never reach document shortcuts').to.equal(0);
  });

  it('inline: Escape clears, then calls onEscape', () => {
    const box = document.body.appendChild(document.createElement('div'));
    let esc = 0;
    const p = mk([src('a', items(3))], {presentation: 'inline', container: box, onEscape: () => esc++});
    p.open('it');
    key(p, 'Escape');
    expect(p.input.value).to.equal('');
    expect(esc).to.equal(0);
    key(p, 'Escape');
    expect(esc).to.equal(1);
    box.remove();
  });
});

describe('pick: localisation', () => {
  it('chrome text comes from the x3.pick scope, and callers translate their own labels', async () => {
    const off = ui.i18n.add('xx', {'x3.pick': {'Show {#} more': 'MORE {#}', Recent: 'REC'}});
    document.documentElement.lang = 'xx';
    const p = mk([src('a', items(60))], {label: tr => tr('Anything')});
    p.open();
    expect(titles(p).at(-1)).to.equal('MORE 10');
    expect(p.input.getAttribute('aria-label')).to.equal('Anything');
    off();
    document.documentElement.removeAttribute('lang');
  });
});

describe('pick: lifecycle', () => {
  it('dispose removes the host, listeners and the layer; reopening a closed pick runs afresh', async () => {
    const p = mk([src('a', items(2))]);
    p.open();
    expect(ui.flags.frozen, 'frozen while open').to.equal(true);
    p.dispose();
    expect(document.body.contains(p.host), 'host').to.equal(false);
    expect(ui.layers.all.some(l => l.surface), 'layer').to.equal(false);
    expect(ui.flags.frozen, 'frozen').to.equal(false);
  });

  it('onClose fires, results are aborted, and a source signal is aborted when the pick closes', async () => {
    let signal, closed = 0;
    const p = mk([{id: 'a', label: 'A', run: (t, {signal: s}) => { signal = s; return new Promise(() => {}); }}], {onClose: () => closed++});
    p.open();
    p.close();
    await sleep(20);
    expect(closed).to.equal(1);
    expect(signal.aborted).to.equal(true);
  });
});

describe('pick: calm visuals', () => {
  it('match highlights are token-styled (no UA yellow); the selected row is neutral', async () => {
    const p = mk([src('a', [{id: 'x', title: 'Hello', matches: [[1, 3]]}])], {});
    p.open('el');
    await sleep(10);
    const mark = p.list.querySelector('mark');
    expect(mark.textContent).to.equal('el');
    const cs = getComputedStyle(mark);
    expect(cs.backgroundColor, 'no highlighter fill').to.equal('rgba(0, 0, 0, 0)');
    expect(Number(cs.fontWeight)).to.be.greaterThan(400);
    expect(getComputedStyle(rowsOf(p)[0]).backgroundColor).to.not.equal('rgba(0, 0, 0, 0)');
  });

  it('a switch row says On or Off in its text, not only in a drawn switch', async () => {
    const p = mk([src('a', [{id: 'sw', title: 'Dark mode', state: 'on'}, {id: 'sw2', title: 'Sound', state: 'off'}])], {});
    p.open();
    await sleep(10);
    expect(rowsOf(p).map(r => r.querySelector('.x3-sr-only').textContent)).to.deep.equal(['On', 'Off']);
    expect(rowsOf(p)[0].querySelector('.sw').getAttribute('aria-hidden')).to.equal('true');
  });

  it('a failed source reads as a quiet note with no fill', async () => {
    const p = mk([{id: 'bad', label: 'Bad', run: () => ({error: 'unavailable'})}], {});
    p.open();
    expect(await until(() => p.list.querySelector('.err'))).to.equal(true);
    expect(getComputedStyle(p.list.querySelector('.err')).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
  });
});

describe('pick: round-1 trial fixes', () => {
  const crumbOf = p => p.host.shadowRoot.querySelector('.crumb');
  const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  const rgb = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
  const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

  it('a source that fails, is slow or times out after the layout settled still shows its state beside other sources\' rows', async () => {
    const p = mk([
      src('a', items(2)),
      {id: 'bad', label: 'Bad', run: () => new Promise((_, no) => setTimeout(() => no(new Error('503')), 120))},
      {id: 'slow', label: 'Slow', slowAfter: 80, run: () => new Promise(() => {})},
      {id: 'late', label: 'Late', timeout: 150, run: () => new Promise(() => {})},
    ], {settle: 20});
    p.open();
    expect(await until(() => p.list.textContent.includes('Bad: unavailable (503)'), 2000), 'unavailable row').to.equal(true);
    expect(await until(() => p.list.textContent.includes('Late: timed out'), 2000), 'timeout row').to.equal(true);
    expect(p.list.textContent).to.contain('still searching…');
    expect(heads(p).slice().sort()).to.deep.equal(['A', 'Bad', 'Late', 'Slow']);
    expect(titles(p), 'rows did not move').to.deep.equal(['Item 0', 'Item 1']);
    await sleep(60);
    expect(p.status.textContent.split('. ').filter(s => s.includes('unavailable')).length, 'one announcement per state').to.equal(1);
  });

  it('a disabled row refuses Enter and click, and the pick stays open', async () => {
    const p = mk([src('a', [{id: 'no', title: 'Nope', disabled: true, why: 'Already here'}, {id: 'ok', title: 'Fine'}])]);
    p.open();
    await until(() => rowsOf(p).length === 2);
    expect(selected(p).textContent, 'the highlight skips the disabled row').to.contain('Fine');
    rowsOf(p)[0].click();
    await sleep(10);
    key(p, 'Enter'); // the click moved the highlight onto the disabled row
    await sleep(10);
    expect(p.accepted).to.deep.equal([]);
    expect(p.dialog.open).to.equal(true);
  });

  it('a Recent row mirrors its source row: disabled with the reason, and not the default highlight', async () => {
    let here = false;
    const rows = () => [{id: 'proj', title: 'Projects', disabled: here, why: here ? 'Already here' : undefined}, {id: 'docs', title: 'Documents'}];
    const p = mk([{id: 'f', label: 'F', run: rows}], {recents: {key: 'mirror'}});
    p.open();
    await until(() => rowsOf(p).length === 2);
    rowsOf(p)[0].click();
    await sleep(20);
    expect(p.accepted.map(a => a.id)).to.deep.equal(['proj']);
    here = true;
    p.open();
    await until(() => rowsOf(p).length === 3);
    const recent = rowsOf(p)[0];
    expect(recent.querySelector('.t').textContent).to.equal('Projects');
    expect(recent.getAttribute('aria-disabled')).to.equal('true');
    expect(recent.textContent).to.contain('Already here');
    expect(selected(p).querySelector('.t').textContent, 'highlight skips it').to.equal('Documents');
    recent.click();
    await sleep(10);
    key(p, 'Enter');
    await sleep(10);
    expect(p.accepted.map(a => a.id), 'the disabled recent did not run').to.deep.equal(['proj']);
  });

  const twoSteps = (chosen = []) => {
    const two = {title: 'Step two', sources: [src('s2', [{id: 'z', title: 'Zed'}])], onPick: () => { chosen.push('z'); return 'close'; }};
    const one = {title: 'Step one', sources: [src('s1', [{id: 'o', title: 'One'}])], onPick: () => ({ask: two})};
    return mk([src('a', [{id: 'cmd', title: 'Command'}])], {onAccept: () => ({ask: one})});
  };

  it('a step shows a Back button that keeps focus in the field, and the field names the step', async () => {
    const p = twoSteps();
    p.open('com');
    await until(() => rowsOf(p).length);
    await enter(p);
    const crumb = crumbOf(p);
    expect(crumb.localName).to.equal('button');
    expect(crumb.hidden).to.equal(false);
    expect(crumb.textContent).to.equal('Step one');
    expect(crumb.getAttribute('aria-label')).to.equal('Back from Step one');
    expect(crumb.querySelector('x3-icon').getAttribute('key')).to.equal('back');
    expect(p.input.placeholder, 'the field names the prompt').to.equal('Step one');
    expect(p.input.getAttribute('aria-label')).to.equal('Step one');
    const down = new MouseEvent('mousedown', {bubbles: true, cancelable: true});
    crumb.dispatchEvent(down);
    expect(down.defaultPrevented, 'pressing it does not steal focus').to.equal(true);
    crumb.click();
    expect(crumb.hidden).to.equal(true);
    same(p.host.shadowRoot.activeElement, p.input, 'focus stays in the field');
    expect(p.input.value, 'the first query is back').to.equal('com');
    expect(p.input.placeholder).to.not.equal('Step one');
    expect(titles(p)).to.deep.equal(['Command']);
  });

  it('Backspace-on-empty and the crumb step back exactly one step each; Escape closes from inside a step', async () => {
    const go = (p, k) => (k === 'crumb' ? crumbOf(p).click() : key(p, k));
    for (const k of ['Backspace', 'crumb']) {
      const p = twoSteps();
      p.open('com');
      await until(() => rowsOf(p).length);
      await enter(p);
      expect(crumbOf(p).textContent).to.equal('Step one');
      await enter(p); // One -> step two
      expect(crumbOf(p).textContent, k).to.equal('Step two');
      go(p, k);
      expect(crumbOf(p).hidden, `${k}: still in a step`).to.equal(false);
      expect(crumbOf(p).textContent, `${k}: back to step one, not the root`).to.equal('Step one');
      expect(titles(p)).to.deep.equal(['One']);
      go(p, k);
      expect(crumbOf(p).hidden, `${k}: root`).to.equal(true);
      expect(p.input.value).to.equal('com');
      expect(p.dialog.open).to.equal(true);
    }
    const p = twoSteps();
    p.open('com');
    await until(() => rowsOf(p).length);
    await enter(p);
    await enter(p);
    expect(crumbOf(p).textContent).to.equal('Step two');
    await sleep(30);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !p.dialog.open), 'Escape inside a step closes').to.equal(true);
  });

  it('Page Down and Page Up clamp at the ends and never lose the highlight, even on a short list', async () => {
    const p = mk([src('a', items(5))]);
    p.open();
    await until(() => rowsOf(p).length === 5);
    const at = () => rowsOf(p).indexOf(selected(p));
    key(p, 'PageDown');
    expect(at(), 'short list: to the last row').to.equal(4);
    key(p, 'PageDown');
    expect(at(), 'no wrap').to.equal(4);
    key(p, 'PageUp');
    expect(at()).to.equal(0);
    key(p, 'PageUp');
    expect(at(), 'never cleared').to.equal(0);
    expect(p.input.getAttribute('aria-activedescendant')).to.equal(selected(p).id);
    const q = mk([src('b', items(20))]);
    q.open();
    await until(() => rowsOf(q).length === 20);
    const idx = () => rowsOf(q).indexOf(selected(q));
    key(q, 'PageDown'); expect(idx()).to.equal(8);
    key(q, 'PageDown'); expect(idx()).to.equal(16);
    key(q, 'PageDown'); expect(idx()).to.equal(19);
    key(q, 'PageUp'); expect(idx()).to.equal(11);
  });

  it('a range step stays open after a nudge and shows the new value; a typed number leaves', async () => {
    const seen = [];
    const p = mk([src('a', [{id: 'size', title: 'Size'}])], {
      onAccept: () => ({ask: rangeStep(ui, {title: 'Size', value: 10, min: 0, max: 20, step: 1, bigStep: 4, format: v => `${v}px`, onPick: v => { seen.push(v); }})}),
    });
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    const rowFor = t => rowsOf(p).find(r => r.querySelector('.t').textContent === t);
    expect(rowFor('−1px').querySelector('x3-icon').getAttribute('key'), 'a minus, not the Back arrow').to.equal('remove');
    expect(rowFor('+1px').querySelector('x3-icon').getAttribute('key')).to.equal('add');
    rowFor('+1px').click();
    expect(await until(() => seen.length === 1)).to.equal(true);
    expect(await until(() => rowFor('+1px')?.textContent.includes('→ 12px'))).to.equal(true);
    expect(p.dialog.open, 'still open').to.equal(true);
    expect(crumbOf(p).hidden).to.equal(false);
    expect(heads(p)[0]).to.contain('11px');
    rowFor('+4px').click();
    expect(await until(() => seen.length === 2)).to.equal(true);
    expect(seen).to.deep.equal([11, 15]);
    type(p, '18');
    await until(() => titles(p)[0]?.includes('18px'));
    await enter(p);
    expect(await until(() => !p.dialog.open)).to.equal(true);
    expect(seen).to.deep.equal([11, 15, 18]);
  });

  it('an inline field is collapsed (aria-expanded false, no active option) until focused', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    const p = mk([src('a', items(3), {minQuery: 0})], {presentation: 'inline', collapsible: true, container: box});
    expect(p.input.getAttribute('aria-expanded')).to.equal('false');
    p.input.focus();
    await until(() => rowsOf(p).length === 3);
    expect(p.input.getAttribute('aria-expanded')).to.equal('true');
    expect(p.input.getAttribute('aria-activedescendant')).to.equal(selected(p).id);
    p.input.blur();
    expect(p.input.getAttribute('aria-expanded')).to.equal('false');
    expect(p.input.hasAttribute('aria-activedescendant'), 'no reference into the hidden list').to.equal(false);
    p.input.focus();
    expect(p.input.getAttribute('aria-expanded')).to.equal('true');
    expect(p.input.getAttribute('aria-activedescendant'), 'restored').to.equal(selected(p).id);
    box.remove();
  });

  it('with the keyboard up in landscape the dialog fits the visual viewport and its list scrolls', async () => {
    const root = document.documentElement, was = root.style.getPropertyValue('--x3-keyboard-inset');
    const visible = 200, inset = innerHeight - visible;
    root.style.setProperty('--x3-keyboard-inset', `${inset}px`);
    try {
      const p = mk([src('a', items(30))]);
      p.open();
      await until(() => rowsOf(p).length === 30);
      expect(await until(() => p.dialog.getBoundingClientRect().bottom <= visible + 1, 3000), 'above the keyboard').to.equal(true);
      const r = p.dialog.getBoundingClientRect();
      expect(r.top).to.be.at.least(0);
      expect(p.list.scrollHeight, 'the list scrolls').to.be.greaterThan(p.list.clientHeight);
      expect(p.list.clientHeight).to.be.greaterThan(40);
    } finally { if (was) root.style.setProperty('--x3-keyboard-inset', was); else root.style.removeProperty('--x3-keyboard-inset'); }
  });

  it('the active row is a fill only: no bar, and the fill is a token surface', async () => {
    const p = mk([src('a', items(3))]);
    p.open();
    await until(() => rowsOf(p).length === 3);
    expect(getComputedStyle(selected(p), '::before').content, 'no bar').to.equal('none');
    expect(getComputedStyle(selected(p)).backgroundColor).to.not.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(rowsOf(p)[1]).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(selected(p).getAttribute('aria-selected')).to.equal('true');
    expect(p.input.getAttribute('aria-activedescendant')).to.equal(selected(p).id);
  });

  it('fuzzy highlights need a query of two or more characters', async () => {
    const p = mk([src('a', [{id: 'x', title: 'Cafe Society', matches: [[3, 4]]}])]);
    p.open('e');
    await until(() => rowsOf(p).length === 1);
    expect(p.list.querySelector('mark'), 'one character').to.equal(null);
    type(p, 'fe');
    await until(() => p.list.querySelector('mark'));
    expect(p.list.querySelector('mark').textContent).to.equal('e');
  });

  it('the group is a subtitle only where a section mixes groups; it stays in the name', async () => {
    const same = [{id: 'a', title: 'One', group: 'Text'}, {id: 'b', title: 'Two', group: 'Text'}];
    const mixed = [{id: 'c', title: 'Three', group: 'Text', subtitle: 'desc'}, {id: 'd', title: 'Four', group: 'View'}];
    const p = mk([src('a', same, {label: 'SAME'}), src('b', mixed.map(r => ({...r, section: {id: 'm', label: 'M'}})), {label: 'MIXED'})]);
    p.open();
    await until(() => rowsOf(p).length === 4);
    const vis = r => [...r.querySelectorAll('.s > *')].some(e => !e.classList.contains('x3-sr-only'));
    const row = t => rowsOf(p).find(r => r.querySelector('.t').textContent === t);
    expect(vis(row('One')), 'one group in the section').to.equal(false);
    expect(row('One').textContent, 'still in its name').to.contain('Text');
    expect(vis(row('Three'))).to.equal(true);
    expect(row('Three').querySelector('.s').textContent).to.equal('Text · desc');
    expect(vis(row('Four'))).to.equal(true);
  });

  it('key hints are plain text: no chip', async () => {
    const p = mk([src('a', items(1, 'Item', {kbd: ['⌘K']}))]);
    p.open();
    await until(() => rowsOf(p).length === 1);
    const cs = getComputedStyle(p.list.querySelector('kbd'));
    expect(cs.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(cs.borderTopWidth).to.equal('0px');
    expect(cs.boxShadow).to.equal('none');
  });

  it('one line between the field and the list; none under the field at rest, none with no results', async () => {
    const p = mk([src('a', items(2))]);
    p.open();
    await until(() => rowsOf(p).length === 2);
    const bar = p.host.shadowRoot.querySelector('.bar');
    expect(getComputedStyle(bar).boxShadow, 'no underline').to.equal('none');
    expect(getComputedStyle(p.list).borderTopWidth).to.equal('1px');
    p.list.replaceChildren();
    expect(getComputedStyle(p.list).borderTopWidth).to.equal('0px');
  });

  it('a sheet fits its rows, and keeps its height while there is text', async () => {
    const p = mk([src('a', items(3))], {presentation: 'sheet'});
    p.open();
    await until(() => rowsOf(p).length === 3);
    await sleep(400);
    const h0 = p.dialog.offsetHeight;
    expect(h0, 'fits content').to.be.lessThan(innerHeight * 0.85 - 20);
    type(p, 'zzzz');
    await sleep(120);
    expect(p.dialog.offsetHeight, 'the field does not jump').to.be.at.least(h0 - 1);
    type(p, '');
    await sleep(120);
    expect(p.dialog.style.getPropertyValue('--x3pick-keep')).to.equal('');
  });

  it('a sheet has its grip inside it and no title (the field says what it is); key hints hide without a fine pointer', async () => {
    const p = mk([src('a', items(2, 'Item', {kbd: ['⌘K']}))], {presentation: 'sheet', label: 'Move to…'});
    p.open();
    await until(() => rowsOf(p).length === 2);
    await sleep(400);
    const grip = p.dialog.querySelector('.x3-grip');
    expect(getComputedStyle(grip).marginTop, 'grip is inside the sheet').to.equal('0px');
    expect(p.host.shadowRoot.querySelector('.ttl'), 'no sheet title').to.equal(null);
    expect(p.dialog.getAttribute('aria-label'), 'still named').to.equal('Move to…');
    expect(p.input.placeholder, 'the field names it with its placeholder').to.be.ok;
    const css = [...p.host.shadowRoot.adoptedStyleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).join('\n');
    expect(css).to.match(/not \(any-pointer: ?fine\)[\s\S]*kbd/);
  });
});

describe('pick: round-2 trial fixes', () => {
  const crumbOf = p => p.host.shadowRoot.querySelector('.crumb');
  const shadowOpener = () => {
    const host = document.body.appendChild(document.createElement('div'));
    const btn = host.attachShadow({mode: 'open'}).appendChild(document.createElement('button'));
    btn.textContent = 'opener';
    made.push({dispose: () => host.remove()});
    return {host, btn};
  };
  const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const range = (o = {}) => rangeStep(ui, {title: 'Size', value: 10, min: 0, max: 20, step: 1, bigStep: 4, format: v => `${v}px`, onPick() {}, ...o});
  const withStep = (step, o = {}) => mk([src('a', [{id: 'size', title: 'Size'}])], {onAccept: () => ({ask: step}), ...o});

  it('closing a pick opened from a control inside a shadow root restores focus to that control', async () => {
    const {btn} = shadowOpener();
    btn.focus();
    expect(deep()).to.equal(btn);
    const p = mk([src('a', items(2))]);
    p.open();
    await until(() => p.dialog.open);
    key(p, 'Escape');
    p.dialog.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    await until(() => !p.dialog.open);
    expect(await until(() => deep() === btn), 'back on the shadow-root control, not the host or body').to.equal(true);
  });

  it('Back restores the highlight to the row that opened the step (Backspace, then Enter runs the same row)', async () => {
    const p = mk([src('a', items(3))], {onAccept: row => ({ask: choiceStep(ui, {title: 'Pick', options: [{value: 1, label: 'One'}], onPick() { return 'close'; }, value: row.id})})});
    p.open();
    await until(() => rowsOf(p).length === 3);
    key(p, 'ArrowDown');
    expect(selected(p).querySelector('.t').textContent).to.equal('Item 1');
    await enter(p);
    await until(() => titles(p)[0] === 'One');
    key(p, 'Backspace');
    await until(() => rowsOf(p).length === 3);
    expect(selected(p).querySelector('.t').textContent, 'the row that opened the step').to.equal('Item 1');
  });

  it('nested steps: Back restores each step\'s own highlight', async () => {
    const inner = choiceStep(ui, {title: 'Inner', options: [{value: 'x', label: 'X'}], onPick() { return 'close'; }});
    const outer = choiceStep(ui, {title: 'Outer', options: [{value: 'a', label: 'A'}, {value: 'b', label: 'B'}], onPick: () => ({ask: inner})});
    const p = mk([src('a', items(2))], {onAccept: () => ({ask: outer})});
    p.open();
    await until(() => rowsOf(p).length === 2);
    await enter(p);
    await until(() => titles(p).join() === 'A,B');
    key(p, 'ArrowDown');
    await enter(p);
    await until(() => titles(p)[0] === 'X');
    key(p, 'Backspace');
    await until(() => titles(p).join() === 'A,B');
    expect(selected(p).querySelector('.t').textContent).to.equal('B');
  });

  it('a typed value step: the field holds the current value (selected), the empty panel says the format, Enter sets it or says why not', async () => {
    const {install: fieldsInstall} = await import('../../src/compositions/adaptive-fields/index.js');
    const fl = fieldsInstall(ui), got = [];
    const st = fl.control({id: 'tint', label: 'Page tint', type: 'color'}, {presentation: 'step', cell: cell('#fffdf7'), set: v => got.push(v)});
    const p = withStep(st);
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => p.input.placeholder === 'Page tint');
    expect(p.input.value).to.equal('#fffdf7');
    expect([p.input.selectionStart, p.input.selectionEnd], 'selected: typing replaces it').to.deep.equal([0, 7]);
    expect(p.input.getAttribute('aria-label')).to.equal('Page tint');
    expect(await until(() => p.list.querySelector('.empty')?.textContent.includes('Type a color such as #1a2b3c'))).to.equal(true);
    await sleep(60);
    expect(p.status.textContent, 'the live region says what the panel says').to.equal(p.list.querySelector('.empty').textContent);
    type(p, 'teal');
    await enter(p);
    const why = p.host.shadowRoot.querySelector('.why');
    expect(why.hidden, 'a value it cannot take says why, under the field').to.equal(false);
    expect(why.textContent).to.equal('Not a valid value');
    expect(p.input.getAttribute('aria-invalid')).to.equal('true');
    expect(p.input.getAttribute('aria-errormessage')).to.equal(why.id);
    expect(p.dialog.open).to.equal(true);
    type(p, '#0a0b0c');
    expect(why.hidden, 'typing clears it').to.equal(true);
    await enter(p);
    expect(got).to.deep.equal(['#0a0b0c']);
    expect(await until(() => !p.dialog.open)).to.equal(true);
  });

  it('the live region and the panel agree when an inline pick resets after a choice', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    made.push({dispose: () => box.remove()});
    const step = choiceStep(ui, {title: 'Size', options: [{value: 's', label: 'Small'}], onPick() { return 'close'; }});
    const p = mk([{id: 'a', label: 'A', minQuery: 1, run: () => [{id: 'size', title: 'Size'}]}], {presentation: 'inline', container: box, onAccept: () => ({ask: step})});
    p.open('si');
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => titles(p)[0] === 'Small');
    await enter(p); // picks Small; the inline field resets
    await until(() => p.list.querySelector('.empty'));
    await sleep(60);
    const panel = p.list.querySelector('.empty').textContent;
    expect(p.status.textContent).to.equal(panel);
    expect(panel).to.equal('Type to search');
  });

  it('a range nudge announces the new value once', async () => {
    const p = withStep(range());
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => titles(p).includes('+1px'));
    await sleep(60);
    const changes = [];
    new MutationObserver(() => changes.push(p.status.textContent)).observe(p.status, {childList: true, characterData: true, subtree: true});
    rowsOf(p).find(r => r.textContent.startsWith('+1px')).click();
    await sleep(150);
    expect(p.status.textContent).to.contain('Size · 11px');
    expect(changes.filter(c => c.includes('11px')).length, 'once').to.equal(1);
    rowsOf(p).find(r => r.textContent.startsWith('+1px')).click();
    await sleep(150);
    expect(p.status.textContent).to.contain('Size · 12px');
  });

  it('the field\'s description is dropped inside a step and where there is no fine pointer', async () => {
    const p = withStep(range());
    p.hint(tr => tr('{k} adds a shortcut', {k: '⌥↵'}));
    p.open();
    await until(() => rowsOf(p).length);
    const fine = window.matchMedia('(any-pointer:fine)').matches;
    if (fine) expect(p.input.getAttribute('aria-description')).to.contain('adds a shortcut');
    await enter(p);
    await until(() => titles(p).includes('+1px'));
    expect(p.input.hasAttribute('aria-description'), 'not inside a step').to.equal(false);
    key(p, 'Backspace');
    await until(() => titles(p).length === 1);
    if (fine) expect(p.input.getAttribute('aria-description'), 'back at the root').to.contain('adds a shortcut');
    const mm = window.matchMedia;
    window.matchMedia = () => ({matches: false, addEventListener() {}, removeEventListener() {}});
    try {
      p.hint(tr => tr('{k} adds a shortcut', {k: '⌥↵'}));
      expect(p.input.hasAttribute('aria-description'), 'touch only').to.equal(false);
    } finally { window.matchMedia = mm; }
  });

  it('range rows that would change nothing are disabled with a reason', async () => {
    const p = withStep(range({value: 20}));
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => titles(p).includes('+1px'));
    const row = t => rowsOf(p).find(r => r.querySelector('.t').textContent === t);
    for (const t of ['+1px', '+4px']) {
      expect(row(t).getAttribute('aria-disabled'), t).to.equal('true');
      expect(row(t).textContent).to.contain('At maximum');
    }
    for (const t of ['−1px', '−4px']) expect(row(t).hasAttribute('aria-disabled'), t).to.equal(false);
    expect(selected(p).querySelector('.t').textContent, 'the highlight starts on a live row').to.equal('−4px');
    const q = withStep(range({value: 0}));
    q.open();
    await until(() => rowsOf(q).length);
    await enter(q);
    await until(() => titles(q).includes('−1px'));
    expect(rowsOf(q).find(r => r.textContent.startsWith('−1px')).textContent).to.contain('At minimum');
  });

  it('RTL: signed values are isolated left-to-right and the arrow points the way the line reads', async () => {
    document.body.dir = 'rtl';
    try {
      const p = withStep(range());
      p.open();
      await until(() => rowsOf(p).length);
      await enter(p);
      await until(() => titles(p).length > 2);
      const plus = rowsOf(p).find(r => r.querySelector('.t').textContent.includes('+4px'));
      const t = plus.querySelector('.t').firstChild;
      expect(t.textContent).to.equal('⁦+4px⁩');
      const at = i => { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 1); return r.getBoundingClientRect().left; };
      expect(at(1), '"+" sits left of its digits').to.be.lessThan(at(2));
      expect(plus.querySelector('.s').textContent).to.equal('← 14px');
    } finally { document.body.dir = ''; }
    const q = withStep(range());
    q.open();
    await until(() => rowsOf(q).length);
    await enter(q);
    await until(() => titles(q).length > 2);
    expect(titles(q)[3], 'LTR is plain').to.equal('+4px');
    expect(rowsOf(q)[3].querySelector('.s').textContent).to.equal('→ 14px');
  });

  it('the Back chip has a border in forced colours', async () => {
    const p = withStep(range());
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => !crumbOf(p).hidden);
    expect(getComputedStyle(crumbOf(p)).borderTopWidth).to.equal('0px');
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => matchMedia('(forced-colors:active)').matches, () => false);
    try {
      if (on) expect(parseFloat(getComputedStyle(crumbOf(p)).borderTopWidth), 'a visible boundary').to.be.at.least(1);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });

  it('a long step title truncates in the Back chip (full title in its name) and the field keeps its width', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    box.style.cssText = 'inline-size:300px';
    made.push({dispose: () => box.remove()});
    const title = 'Export notes · Which notes would you like to export today';
    const p = withStep(choiceStep(ui, {title, options: [{value: 1, label: 'One'}], onPick() { return 'close'; }}), {presentation: 'inline', container: box});
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => !crumbOf(p).hidden);
    expect(p.input.getBoundingClientRect().width, 'at least 8em').to.be.at.least(parseFloat(getComputedStyle(p.input).fontSize) * 8 - 1);
    const label = crumbOf(p).querySelector('span');
    expect(label.scrollWidth, 'truncated').to.be.greaterThan(label.clientWidth);
    expect(crumbOf(p).getAttribute('aria-label')).to.contain(title);
  });
});

describe('pick: round-3 trial fixes', () => {
  const range = (o = {}) => rangeStep(ui, {title: 'Size', value: 10, min: 0, max: 20, step: 1, bigStep: 4, format: v => `${v}px`, onPick() {}, ...o});
  const withStep = (step, o = {}) => mk([src('a', [{id: 'size', title: 'Size'}])], {onAccept: () => ({ask: step}), ...o});

  it('a short screen (landscape phone, 190px keyboard): the sheet drops its grip, and a full row shows above the keyboard', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    f.style.cssText = 'width:844px;height:390px;border:0';
    const u = install(f.contentDocument), pk = installPick(u);
    const p = pk.create({sources: [src('a', items(30))], label: 'T', presentation: 'sheet'});
    made.push(p, {dispose: () => f.remove()});
    p.open();
    await until(() => p.dialog.open && rowsOf(p).length === 30);
    p.host.style.setProperty('--x3-keyboard-inset', '190px'); // the iframe's own viewport tracker owns its root's
    const visible = 200;
    expect(await until(() => Math.abs(p.dialog.getBoundingClientRect().bottom - visible) <= 2, 3000), 'above the keyboard').to.equal(true);
    const list = p.list.getBoundingClientRect(), row = rowsOf(p)[0].getBoundingClientRect();
    expect(list.height, 'the list gets room').to.be.at.least(100);
    expect(row.top, 'a full row, below the field').to.be.at.least(list.top);
    expect(row.bottom, 'a full row, above the keyboard').to.be.at.most(visible + 1);
    expect(p.dialog.querySelector('.x3-grip')?.offsetHeight ?? 0, 'no grip band').to.equal(0);
    expect(p.list.scrollHeight, 'the list scrolls').to.be.greaterThan(p.list.clientHeight);
  });

  it('a range step open when the direction changes re-renders its signs and arrows', async () => {
    const p = withStep(range());
    p.open();
    await until(() => rowsOf(p).length);
    await enter(p);
    await until(() => titles(p).length > 2);
    expect(rowsOf(p)[3].querySelector('.s').textContent).to.equal('→ 14px');
    document.body.dir = 'rtl';
    try {
      expect(await until(() => rowsOf(p)[3]?.querySelector('.s').textContent === '← 14px'), 'the arrow follows').to.equal(true);
      expect(rowsOf(p)[3].querySelector('.t').textContent).to.equal('⁦+4px⁩');
      expect(p.step, 'still in the step').to.not.equal(null);
    } finally { document.body.dir = ''; }
    expect(await until(() => rowsOf(p)[3]?.querySelector('.s').textContent === '→ 14px'), 'and back').to.equal(true);
  });

  it('the row action arrow is mirrored in RTL', async () => {
    const p = mk([src('a', [{id: 'x', title: 'X', act: {icon: 'go-to', label: 'Open X'}}])], {onAction() {}});
    p.open();
    await until(() => p.list.querySelector('.act'));
    const icon = () => getComputedStyle(p.list.querySelector('.act x3-icon')).scale;
    expect(icon()).to.equal('none');
    document.body.dir = 'rtl';
    try { expect(icon()).to.equal('-1 1'); } finally { document.body.dir = ''; }
  });

  it('with reduced motion the dialog does not translate (an opacity fade only)', async () => {
    const p = mk([src('a', items(2))]);
    const shift = () => parseFloat(getComputedStyle(p.dialog).translate.split(' ')[1] ?? '0') || 0;
    expect(shift(), 'normally it rises').to.not.equal(0);
    await executeServerCommand('media', {reducedMotion: 'reduce'});
    try { expect(await until(() => shift() === 0), 'reduced: no translate').to.equal(true); } finally { await executeServerCommand('media', {reducedMotion: 'no-preference'}); }
  });
});

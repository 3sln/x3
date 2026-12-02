import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {createPalette, install as installPalette} from '../../src/compositions/palette/index.js';
import {spine} from './spine.js';
import {cell} from '../../src/cell/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };

const ui = install(document);
const sp = spine(ui);
const palette = installPalette(ui, {commands: sp.commands});
const cmds = sp.commands;
const offs = [];
const made = [];
let p = null; // the palette under test
const reg = (def, opts) => { const off = cmds.register({group: 'Test', ...def}, opts); offs.push(off); return off; };
/** Open a palette (the shared one, or a private one with options) and wait for rows. */
const open = async (text = '', o) => {
  p = o ? createPalette(ui, {commands: sp.commands, shortcuts: false, ...o}) : palette;
  if (o) made.push(p);
  p.open(text);
  await until(() => p.pick.isOpen);
  await until(() => rows().length);
};
afterEach(() => {
  palette.close();
  for (const q of made.splice(0)) q.dispose();
  while (offs.length) offs.pop()();
  localStorage.clear();
});

const rows = () => [...p.pick.list.querySelectorAll('.row')];
const row = title => rows().find(r => r.querySelector('.t').textContent === title);
const titles = () => rows().map(r => r.querySelector('.t').textContent);
const heads = () => [...p.pick.list.querySelectorAll('.hd')].map(h => h.firstChild.textContent);
const type = text => { p.pick.input.value = text; p.pick.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
const key = k => p.pick.input.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true}));
const enter = async () => { key('Enter'); await sleep(20); };
const selTitle = () => p.pick.list.querySelector('.row[aria-selected=true] .t')?.textContent;
const closed = async () => { p.close(); await until(() => !p.pick.isOpen); };

describe('palette: the commands view', () => {
  it('install(ui) returns the palette, defines the element and palette.open with remappable default keys', () => {
    expect(palette.open).to.be.a('function');
    expect(installPalette(ui, {commands: sp.commands})).to.equal(palette);
    expect('palette' in ui).to.equal(false);
    expect(customElements.get('x3ui-command-palette')).to.be.a('function');
    expect(cmds.has('palette.open')).to.equal(true);
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Mod+K', 'Mod+Shift+P']);
    sp.keys.remap('palette.open', ['Alt+Shift+J']);
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Alt+Shift+J']);
    sp.keys.remap('palette.open', null);
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Mod+K', 'Mod+Shift+P']);
  });

  it('the real shortcut opens it, even from a text field, and Escape closes it', async () => {
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    await sendKeys({press: sp.keys.isMac ? 'Meta+k' : 'Control+k'});
    expect(await until(() => palette.pick.isOpen), 'the shortcut opens it').to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !palette.pick.isOpen)).to.equal(true);
    field.remove();
  });

  it('lists commands in sections by group with icon, label, key hint and description; unlisted and unavailable are hidden', async () => {
    reg({name: 't.a', label: 'Alpha', group: 'Zed', icon: 'check', description: 'First one', keys: ['Alt+Shift+A'], run() {}});
    reg({name: 't.b', label: 'Beta', group: 'Zed', run() {}});
    reg({name: 't.c', label: 'Gamma', group: 'Yak', run() {}});
    reg({name: 't.u', label: 'Unlisted', group: 'Yak', listed: false, run() {}});
    reg({name: 't.off', label: 'Off', group: 'Yak', disabled: 'because', run() {}});
    await open();
    expect(heads()).to.include.members(['Zed', 'Yak']);
    expect(titles()).to.include.members(['Alpha', 'Beta', 'Gamma']);
    expect(titles()).to.not.include('Unlisted');
    expect(titles()).to.not.include('Off');
    const a = row('Alpha');
    expect(a.querySelector('.s').textContent).to.equal('First one');
    expect(a.querySelector('kbd').textContent).to.equal(sp.keys.format('Alt+Shift+A'));
    expect(a.firstElementChild.tagName).to.not.equal('SPAN'); // the icon
  });

  it('showUnavailable lists them dimmed with the reason', async () => {
    reg({name: 't.off', label: 'Off', disabled: 'because', run() {}});
    await open('', {showUnavailable: true});
    const r = row('Off');
    expect(r.getAttribute('aria-disabled')).to.equal('true');
    expect(r.querySelector('.s').textContent).to.equal('because');
    await enter(); // accepting a dimmed row does nothing and keeps the palette open
    expect(p.pick.isOpen).to.equal(true);
  });

  it('context chips: a contextual command shows its context as a chip and its group first; it goes away with the context', async () => {
    sp.context.define('t.mode', {label: 'Test mode'});
    reg({name: 't.plain', label: 'Plain', group: 'Aaa', priority: 5, run() {}});
    reg({name: 't.ctx', label: 'Needs mode', group: 'Zzz', when: sp.context.cell('t.mode'), run() {}});
    await open();
    expect(titles()).to.not.include('Needs mode');
    await closed();
    sp.context.set('t.mode', true);
    await open();
    expect(heads()[0], 'contextual group first').to.equal('Zzz');
    expect([...row('Needs mode').querySelectorAll('.chip')].map(c => c.textContent)).to.deep.equal(['Test mode']);
    sp.context.set('t.mode', false); // a manual flag flips while open: the row goes, the rest stays
    expect(await until(() => !row('Needs mode'))).to.equal(true);
    expect(row('Plain')).to.not.equal(undefined);
  });

  it('opened from a focused table, the table commands are still there (the surface froze the context)', async () => {
    const table = document.body.appendChild(document.createElement('div'));
    table.tabIndex = 0;
    const un = sp.context.track(table, 'ptable');
    reg({name: 't.next', label: 'Next row', when: sp.context.cell('ptable.focused'), run() {}});
    table.focus();
    await sleep(30);
    await open();
    expect(row('Next row')).to.not.equal(undefined);
    expect(row('Next row').querySelector('.chip').textContent).to.match(/focused/i);
    await closed();
    un();
    table.remove();
  });

  it('typing filters on label, group and aliases, ranks label matches first, highlights, and a leading > is ignored', async () => {
    reg({name: 't.x', label: 'Open file', group: 'File', run() {}});
    reg({name: 't.y', label: 'Reveal', group: 'Misc', aliases: ['open folder'], run() {}});
    reg({name: 't.z', label: 'Close', group: 'File', run() {}});
    await open();
    type('open');
    await until(() => titles().length === 2);
    expect(titles()).to.deep.equal(['Open file', 'Reveal']);
    expect(row('Open file').querySelector('mark').textContent.toLowerCase()).to.equal('open');
    type('> open');
    await until(() => titles().length === 2);
    expect(titles()).to.deep.equal(['Open file', 'Reveal']);
    type('zzzz');
    await until(() => !titles().length);
    expect(await until(() => /no results/i.test(p.pick.status.textContent))).to.equal(true);
  });

  it('a plain command runs after the palette has closed, with focus back where it was', async () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    let seen = null;
    reg({name: 't.run', label: 'Runs', run: (v, meta) => { seen = {open: p.pick.isOpen, focus: document.activeElement === opener, source: meta.source}; }});
    await open('runs');
    await enter();
    expect(await until(() => seen)).to.equal(true);
    expect(seen).to.deep.equal({open: false, focus: true, source: 'palette'});
    opener.remove();
  });

  it('review bug 6: a toggle stays open, shows its state, moves nothing and is not recorded', async () => {
    const on = cell(false);
    reg({name: 't.sw', label: 'Switch', kind: 'toggle', value: on, run: v => on.setValue(v)});
    reg({name: 't.other', label: 'Other', run() {}});
    await open();
    const before = titles();
    for (let i = 0; i < 6 && selTitle() !== 'Switch'; i++) key('ArrowDown');
    const el = row('Switch');
    expect(el.getAttribute('aria-checked')).to.equal('false');
    await enter();
    expect(await until(() => el.getAttribute('aria-checked') === 'true')).to.equal(true);
    expect(p.pick.isOpen).to.equal(true);
    expect(titles()).to.deep.equal(before);
    expect(row('Switch') === el, 'the same element').to.equal(true);
    expect(selTitle()).to.equal('Switch');
    await closed();
    await open();
    expect(heads()).to.not.include('Recent');
  });

  it('review bug 5: a ticking command repaints in place, the highlight and rows are kept; a registration re-queries', async () => {
    const n = cell(0);
    reg({name: 't.tick', label: 'Counter', kind: 'range', min: 0, max: 100, value: n, run() {}});
    reg({name: 't.k', label: 'Keep', run() {}});
    await open();
    key('ArrowDown'); key('ArrowDown');
    const was = selTitle(), els = rows();
    for (let i = 1; i <= 5; i++) { n.setValue(i); await sleep(15); }
    expect(row('Counter').querySelector('.end').textContent).to.contain('5');
    expect(selTitle()).to.equal(was);
    expect(rows().every((r, i) => r === els[i])).to.equal(true);
    reg({name: 't.new', label: 'Newcomer', run() {}});
    expect(await until(() => row('Newcomer'))).to.equal(true);
    expect(selTitle()).to.equal(was);
  });

  it('a choice asks in the same field and runs with the picked value; a range takes a typed number', async () => {
    const theme = cell('dark'), vol = cell(40);
    const seen = [];
    reg({name: 't.theme', label: 'Theme', kind: 'choice', options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}], value: theme, run: v => { theme.setValue(v); seen.push(v); }});
    reg({name: 't.vol', label: 'Volume', kind: 'range', min: 0, max: 100, step: 5, value: vol, run: v => { vol.setValue(v); seen.push(v); }});
    await open();
    expect(row('Theme').querySelector('.end').textContent).to.contain('Dark');
    type('theme');
    await until(() => titles().length === 1);
    await enter();
    expect(await until(() => titles().includes('Light'))).to.equal(true);
    expect(p.pick.isOpen).to.equal(true);
    row('Light').click();
    expect(await until(() => seen.length === 1)).to.equal(true);
    expect(seen).to.deep.equal(['light']);
    expect(await until(() => !p.pick.isOpen)).to.equal(true);
    await open('volume');
    await enter();
    await until(() => titles().includes('+5'));
    type('70');
    await until(() => /70/.test(titles()[0] ?? ''));
    await enter();
    expect(await until(() => seen.length === 2)).to.equal(true);
    expect(seen[1]).to.equal(70);
  });

  it('a command with params steps through them in the same field, then runs with them all; next time it starts from those', async () => {
    const seen = [];
    reg({name: 't.sleep', label: 'Sleep timer', run: v => seen.push(v), params: [
      {id: 'then', label: 'Then', type: 'choice', options: [{value: 'stop', label: 'Stop'}, {value: 'pause', label: 'Pause'}], default: 'stop'},
      {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
      {id: 'note', label: 'Note', type: 'text'},
    ]});
    await open('sleep');
    await enter();
    expect(await until(() => titles().includes('Pause'))).to.equal(true);
    expect(p.pick.input.getRootNode().querySelector('.crumb').textContent).to.contain('Then');
    row('Pause').click();
    expect(await until(() => titles().includes('Off'))).to.equal(true, 'the toggle asks On or Off');
    row('Off').click();
    expect(await until(() => p.pick.input.getRootNode().querySelector('.crumb').textContent.includes('Note'))).to.equal(true);
    type('night');
    await until(() => /night/.test(titles()[0] ?? ''));
    await enter();
    expect(await until(() => seen.length === 1)).to.equal(true);
    expect(seen[0]).to.deep.equal({then: 'pause', fade: false, note: 'night'});
    expect(await until(() => !p.pick.isOpen)).to.equal(true);
    await open('sleep');
    await enter();
    expect(await until(() => titles().includes('Pause'))).to.equal(true);
    expect(row('Pause').textContent, 'last used marked current').to.contain('current');
  });

  it('recents: a command that closed the palette is offered first next time', async () => {
    reg({name: 't.r1', label: 'Recent one', group: 'Zed', run() {}});
    reg({name: 't.r2', label: 'Other', group: 'Aaa', run() {}});
    await open('recent one');
    await enter();
    await until(() => !p.pick.isOpen);
    await open();
    expect(heads()[0]).to.equal('Recent');
    expect(titles()[0]).to.equal('Recent one');
  });

  it('library text is translated: the placeholder follows the language', async () => {
    reg({name: 't.i', label: 'Intl', run() {}});
    await open();
    expect(p.pick.input.placeholder).to.equal('Run a command…');
    ui.doc.documentElement.lang = 'es';
    ui.i18n.refresh();
    const ok = await until(() => p.pick.input.placeholder === 'Ejecuta un comando…');
    ui.doc.documentElement.removeAttribute('lang');
    ui.i18n.refresh();
    expect(ok).to.equal(true);
  });
});

describe('palette: <x3ui-command-palette>', () => {
  const mount = html => {
    const t = document.createElement('div');
    t.innerHTML = html;
    const el = t.firstElementChild;
    document.body.append(el);
    made.push({dispose: () => el.remove()});
    return el;
  };

  it('is hidden, registers palette.open from its keys and opens', async () => {
    const el = mount('<x3ui-command-palette keys="Alt+Shift+J"></x3ui-command-palette>');
    expect(getComputedStyle(el).display).to.equal('none');
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Alt+Shift+J']);
    reg({name: 't.el', label: 'From element', run() {}});
    el.open();
    p = el.palette;
    expect(await until(() => p.pick.isOpen)).to.equal(true);
    await until(() => row('From element'));
    expect(row('From element')).to.not.equal(undefined);
    el.close();
  });

  it('review bug 1: removing a second palette element leaves palette.open working', async () => {
    const a = mount('<x3ui-command-palette keys="Alt+Shift+J"></x3ui-command-palette>');
    const b = mount('<x3ui-command-palette keys="Alt+Shift+K"></x3ui-command-palette>');
    expect(cmds.depth('palette.open')).to.equal(3); // the service's, a's and b's
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Alt+Shift+K']);
    b.remove();
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Alt+Shift+J']);
    a.remove();
    expect(sp.keys.keysOf('palette.open')).to.deep.equal(['Mod+K', 'Mod+Shift+P']);
    expect((await cmds.invoke('palette.open')).ok).to.equal(true);
    p = palette;
    expect(await until(() => p.pick.isOpen)).to.equal(true);
  });

  it('show-unavailable lists unavailable commands dimmed', async () => {
    const el = mount('<x3ui-command-palette show-unavailable></x3ui-command-palette>');
    reg({name: 't.dis', label: 'Disabled one', disabled: 'no way', run() {}});
    p = el.palette;
    p.open();
    await until(() => row('Disabled one'));
    expect(row('Disabled one').getAttribute('aria-disabled')).to.equal('true');
    p.close();
  });
});

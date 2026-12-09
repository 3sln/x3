import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {createPalette} from '../../src/compositions/command-palette/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {commandSystem} from './command-system.js';

// Both compositions default to Mod+K. Binding priority, not import or registration order, decides:
// with both loaded Mod+K opens search; the palette keeps Mod+Shift+P.
const ui = install(document);
const sp = commandSystem(ui);
const search = installSearch(ui, {commands: sp.commands});
search.provide(sp.preferences.source());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };
const press = init => document.body.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, composed: true, cancelable: true, ...init}));
const MOD = () => (sp.bindings.isMac ? {metaKey: true} : {ctrlKey: true});
const cleanup = [];
afterEach(() => { cleanup.splice(0).forEach(f => f()); localStorage.clear(); });

function mountSearch() {
  const el = document.createElement('x3ui-app-search');
  el.setAttribute('presentation', 'dialog');
  document.body.append(el);
  cleanup.push(() => { el.pick?.close(); el.remove(); });
  return el;
}

for (const order of ['search registered after the palette', 'search registered before the palette']) {
  describe(`Mod+K with both loaded (${order})`, () => {
    let search, palette;
    beforeEach(() => {
      if (order.includes('before')) { search = mountSearch(); palette = createPalette(ui, {commands: sp.commands}); } else { palette = createPalette(ui, {commands: sp.commands}); search = mountSearch(); }
      cleanup.push(() => { palette.close(); palette.dispose(); });
    });

    it('Mod+K opens search, not the palette', async () => {
      press({key: 'k', code: 'KeyK', ...MOD()});
      await sleep(60);
      expect(search.pick.isOpen).to.equal(true);
      expect(palette.pick.isOpen).to.equal(false);
    });

    it('Mod+Shift+P still opens the palette', async () => {
      press({key: 'P', code: 'KeyP', shiftKey: true, ...MOD()});
      await sleep(60);
      expect(palette.pick.isOpen).to.equal(true);
      expect(search.pick.isOpen).to.equal(false);
    });
  });
}

describe('Mod+K with only the palette', () => {
  it('the palette owns it when no search is present', async () => {
    const palette = createPalette(ui, {commands: sp.commands});
    cleanup.push(() => { palette.close(); palette.dispose(); });
    press({key: 'k', code: 'KeyK', ...MOD()});
    await sleep(60);
    expect(palette.pick.isOpen).to.equal(true);
  });
});

describe('search: commands and preferences are separate sections', () => {
  let p;
  const rows = () => [...p.list.querySelectorAll('.row')];
  const row = title => rows().find(r => r.querySelector('.t')?.textContent === title);
  const heads = () => [...p.list.querySelectorAll('.hd')].map(h => h.firstChild.textContent);
  const lineOf = r => r.closest('.line') ?? r.parentElement;
  beforeEach(() => {
    const ran = [];
    cleanup.push(sp.preferences.define([
      {id: 't.size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
      {id: 't.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false},
    ]));
    cleanup.push(sp.commands.register([
      {name: 't.bigger', label: 'Make text bigger', group: 'Reading', run: () => ran.push('bigger')},
      {name: 't.textsize', label: 'Set text size for this page', group: 'Reading', run: v => ran.push(v),
        params: [{id: 'size', label: 'Size', type: 'choice', options: [{value: 's', label: 'Small'}, {value: 'l', label: 'Large'}], default: 's'}]},
    ]));
    p = search.pick({commands: true, presentation: 'dialog'});
    p.ran = ran;
    cleanup.push(() => { p.close(); p.dispose(); sp.preferences.reset(); });
  });

  it('a preference row keeps its live control; a command row never shows a switch, select or slider', async () => {
    p.open('text');
    expect(await until(() => row('Text size') && row('Make text bigger'))).to.equal(true);
    expect(heads()).to.include.members(['Commands', 'Preferences']);
    const pref = lineOf(row('Text size')), cmd = lineOf(row('Make text bigger')), withParams = lineOf(row('Set text size for this page'));
    expect(await until(() => pref.querySelector('.ctl x3ui-select, .ctl select'))).to.equal(true, 'the preference row carries its control');
    for (const l of [cmd, withParams]) {
      expect(l.querySelector('.ctl'), 'no control on a command row').to.equal(null);
      expect(l.querySelector('.sw'), 'no switch on a command row').to.equal(null);
    }
    p.input.value = 'justify';
    p.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true}));
    expect(await until(() => row('Justify text'))).to.equal(true);
    expect(await until(() => lineOf(row('Justify text')).querySelector('.ctl [role=switch], .ctl input[type=checkbox]'))).to.equal(true, 'a toggle preference keeps its switch');
  });

  it('a command with params asks in the same field, then runs with the payload', async () => {
    p.open('set text size');
    expect(await until(() => row('Set text size for this page'))).to.equal(true);
    row('Set text size for this page').click();
    expect(await until(() => row('Large'))).to.equal(true);
    expect(p.ran).to.deep.equal([]);
    row('Large').click();
    expect(await until(() => p.ran.length === 1)).to.equal(true);
    expect(p.ran[0]).to.deep.equal({size: 'l'});
    expect(sp.preferences.cell('t.size').getValue()).to.equal('m', 'a command is not the preference');
  });
});

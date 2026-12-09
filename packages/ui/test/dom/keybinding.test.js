// <x3ui-command-keybinding> (defined by commands.install) and the palette's "Add shortcut" row action.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {install as installPalette} from '../../src/compositions/command-palette/index.js';
import {commandSystem} from './command-system.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };
const settle = () => sleep(20);

const ui = install(document, {app: 'kb-test'});
const sp = commandSystem(ui);
const keymap = installKeymap(ui, {commands: sp.commands, storage: null});
const palette = installPalette(ui, {commands: sp.commands, keymap});
const mac = sp.bindings.isMac;
let cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); keymap.reset(); });
const later = f => cleanups.push(f);
const mount = html => {
  const h = document.createElement('p');
  h.innerHTML = html;
  document.body.append(h);
  later(() => h.remove());
  return h.firstElementChild;
};
const keysOf = el => [...el.shadowRoot.querySelectorAll('kbd')].map(k => k.textContent);
const text = el => el.shadowRoot.textContent;

describe('<x3ui-command-keybinding>', () => {
  it('is defined by commands.install and shows the first shortcut for the platform in <kbd part="key">', async () => {
    expect(customElements.get('x3ui-command-keybinding')).to.be.a('function');
    later(sp.commands.register({name: 'kb.bold', label: 'Bold', keys: ['Mod+B', 'Mod+Shift+B'], run() {}}));
    const el = mount('Press <x3ui-command-keybinding command="kb.bold"></x3ui-command-keybinding> to bold.');
    expect(keysOf(el)).to.deep.equal([mac ? '⌘B' : 'Ctrl+B']);
    expect(el.shadowRoot.querySelector('kbd').getAttribute('part')).to.equal('key');
    expect(el.hasAttribute('aria-hidden')).to.equal(false);
    expect(el.matches(':state(unbound)')).to.equal(false);
  });

  it('show="all" lists every plain shortcut with a separator; a sequence reads "G then H"', async () => {
    later(sp.commands.register({name: 'kb.home', label: 'Go home', keys: ['g h', 'Alt+H'], run() {}}));
    const el = mount('<x3ui-command-keybinding command="kb.home" show="all"></x3ui-command-keybinding>');
    expect(text(el)).to.equal(`G then H or ${mac ? '⌥H' : 'Alt+H'}`);
    el.setAttribute('separator', ' / ');
    expect(text(el)).to.equal(`G then H / ${mac ? '⌥H' : 'Alt+H'}`);
  });

  it('follows remaps, added and removed bindings; unbound it renders nothing and matches :state(unbound)', async () => {
    later(sp.commands.register({name: 'kb.archive', label: 'Archive', run() {}}));
    const el = mount('<x3ui-command-keybinding command="kb.archive" show="all"></x3ui-command-keybinding>');
    expect(text(el)).to.equal('');
    expect(el.matches(':state(unbound)')).to.equal(true);
    const id = keymap.add({command: 'kb.archive', keys: 'Alt+A'});
    expect(keysOf(el)).to.deep.equal([mac ? '⌥A' : 'Alt+A']);
    expect(el.matches(':state(unbound)')).to.equal(false);
    keymap.change(id, {keys: 'Alt+Z'});
    expect(keysOf(el)).to.deep.equal([mac ? '⌥Z' : 'Alt+Z']);
    keymap.remove(id);
    expect(text(el)).to.equal('');
    expect(el.matches(':state(unbound)')).to.equal(true);
  });

  it('show="live" lists only the shortcuts whose condition holds now', async () => {
    sp.flags.define('kb.reading', {label: 'Reading'});
    later(() => sp.flags.set('kb.reading', false));
    later(sp.commands.register({name: 'kb.next', label: 'Next', keys: ['n', {keys: 'Space', when: sp.flags.cell('kb.reading')}], run() {}}));
    const el = mount('<x3ui-command-keybinding command="kb.next" show="live"></x3ui-command-keybinding>');
    expect(keysOf(el)).to.deep.equal(['N'], 'records with args or a condition elsewhere are not the command as it is… N only');
    sp.flags.set('kb.reading', true);
    await settle();
    expect(keysOf(el)).to.deep.equal(['N', 'Space']);
  });

  it('speaks the element\'s language', async () => {
    later(sp.commands.register({name: 'kb.big', label: 'Bigger', keys: ['Shift+Space'], run() {}}));
    const el = mount('<x3ui-command-keybinding lang="es" command="kb.big"></x3ui-command-keybinding>');
    await until(() => text(el).includes('Espacio')); // the Spanish catalogue loads on demand
    expect(text(el)).to.include(mac ? '⇧' : 'Mayús').and.include('Espacio');
  });
});

describe('palette: Add shortcut', () => {
  const open = async () => {
    palette.open('kb.target');
    await until(() => palette.pick.isOpen && palette.pick.list.querySelector('.row'));
  };
  afterEach(async () => {
    palette.close();
    for (const d of document.querySelectorAll('dialog')) if (d.querySelector('x3ui-keymap-editor')) d.close();
    await settle();
  });

  it('each command row has a keyboard button that opens the shortcut editor at that command', async () => {
    later(sp.commands.register({name: 'kb.target', label: 'kb.target thing', run() {}}));
    await open();
    const sel = palette.pick.list.querySelector('.row[aria-selected=true]');
    const b = sel.nextElementSibling;
    expect(b?.matches('button.act'), 'the row action is the option\'s sibling button').to.equal(true);
    expect(sel.querySelector('button'), 'no control inside the option').to.equal(null);
    expect(b.getAttribute('aria-label')).to.equal('Add shortcut');
    expect(sel.getAttribute('aria-description')).to.include('adds a shortcut');
    expect(palette.pick.input.getAttribute('aria-description')).to.include('shortcut');
    b.click();
    await until(() => !palette.pick.isOpen && document.querySelector('dialog[open] x3ui-keymap-editor'));
    const ed = document.querySelector('dialog[open] x3ui-keymap-editor');
    expect(ed, 'the editor opens in a dialog').to.not.equal(null);
    await ed.ready;
    expect(ed.shadowRoot.activeElement?.dataset.f).to.equal('add:kb.target');
  });

  it('Alt+Enter on the highlighted row does the same (and does not run the command)', async () => {
    let ran = 0;
    later(sp.commands.register({name: 'kb.target', label: 'kb.target thing', run: () => ran++}));
    await open();
    palette.pick.input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', altKey: true, bubbles: true, composed: true, cancelable: true}));
    await until(() => document.querySelector('dialog[open] x3ui-keymap-editor'));
    await settle();
    expect(ran).to.equal(0);
    const ed = document.querySelector('dialog[open] x3ui-keymap-editor');
    await ed.ready;
    expect(ed.shadowRoot.activeElement?.dataset.f).to.equal('add:kb.target');
    // the user can record straight away
    await sendKeys({press: 'Enter'});
    await sendKeys({press: 'Alt+Shift+T'});
    await settle();
    expect(sp.bindings.keysOf('kb.target').map(sp.bindings.normalize)).to.deep.equal([sp.bindings.normalize('Alt+Shift+T')]);
  });
});

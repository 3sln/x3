import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {createCommands, defineCommand} from '../../src/command-system/commands.js';
import {createFlags} from '../../src/command-system/app-context-flags.js';
import {cell} from '../../src/internal/cells.js';
import {createKeys} from '../../src/command-system/key-bindings.js';
import {createLayers} from '../../src/core/layers.js';

const tick = () => new Promise(r => setTimeout(r, 30));
const flags = createFlags();
const keys = createKeys({platform: false});
const reg = createCommands({flags, bindings: keys, i18n: null});
defineCommand({commands: reg});

let hosts, offs;
beforeEach(() => { hosts = []; offs = []; });
afterEach(() => { offs.forEach(o => o()); hosts.forEach(h => h.remove()); document.activeElement?.blur?.(); });
const mount = html => {
  const h = document.createElement('div');
  h.innerHTML = html;
  document.body.append(h);
  hosts.push(h);
  return h;
};
const count = type => { const n = {n: 0}; const f = () => n.n++; reg.addEventListener(type, f); offs.push(() => reg.removeEventListener(type, f)); return n; };

describe('<x3ui-command>: lifecycle', () => {
  it('registers by being in the DOM and unregisters when removed (no observers)', () => {
    const h = mount('<x3ui-command name="t.a" label="Alpha" group="Test" icon="star" description="d" aliases="first, one"></x3ui-command>');
    const s = reg.get('t.a');
    expect(s).to.include({label: 'Alpha', group: 'Test', icon: 'star', description: 'd', kind: 'do', listed: true});
    expect(s.aliases).to.deep.equal(['first', 'one']);
    expect(s.element === h.firstElementChild).to.equal(true);
    h.remove();
    expect(reg.has('t.a')).to.equal(false);
    document.body.append(h); // reconnect registers again
    expect(reg.has('t.a')).to.equal(true);
  });

  it('id works like name, and a late name attribute registers', () => {
    const h = mount('<x3ui-command id="t.id" label="By id"></x3ui-command><x3ui-command label="Late"></x3ui-command>');
    expect(reg.get('t.id').label).to.equal('By id');
    h.lastElementChild.setAttribute('name', 't.late');
    expect(reg.get('t.late').label).to.equal('Late');
    h.lastElementChild.setAttribute('name', 't.late2');
    expect(reg.has('t.late')).to.equal(false);
    expect(reg.has('t.late2')).to.equal(true);
  });

  it('review bug 1: duplicates stack, and removing the newest pops back to the survivor', () => {
    const a = mount('<x3ui-command name="t.dup" label="A"></x3ui-command>');
    const b = mount('<x3ui-command name="t.dup" label="B"></x3ui-command>');
    expect(reg.get('t.dup').label).to.equal('B');
    b.remove();
    expect(reg.has('t.dup')).to.equal(true);
    expect(reg.get('t.dup').label).to.equal('A');
    a.remove();
    expect(reg.has('t.dup')).to.equal(false);
  });

  it('review bug 1: removing the older duplicate keeps the newest live', () => {
    const a = mount('<x3ui-command name="t.dup2" label="A"></x3ui-command>');
    mount('<x3ui-command name="t.dup2" label="B"></x3ui-command>');
    a.remove();
    expect(reg.get('t.dup2').label).to.equal('B');
    expect(reg.depth('t.dup2')).to.equal(1);
  });

  it('review bug 1: a JS registration and an element stack together', () => {
    const off = reg.register({name: 't.mix', label: 'JS', run: () => {}});
    offs.push(off);
    const h = mount('<x3ui-command name="t.mix" label="El"></x3ui-command>');
    expect(reg.get('t.mix').label).to.equal('El');
    h.remove();
    expect(reg.get('t.mix').label).to.equal('JS');
  });

  it('review bug 6: toggling checked is state, not a re-registration', async () => {
    const lower = mount('<x3ui-command name="t.tog" kind="toggle" label="Lower"></x3ui-command>');
    const h = mount('<x3ui-command name="t.tog" kind="toggle" label="Top"></x3ui-command>');
    await tick();
    const registry = count('registry'), change = count('change');
    const rec = reg.get('t.tog');
    h.firstElementChild.toggleAttribute('checked', true);
    lower.firstElementChild.toggleAttribute('checked', true); // the buried one, too
    await tick();
    expect(registry.n).to.equal(0);
    expect(change.n).to.be.greaterThan(0);
    expect(reg.depth('t.tog')).to.equal(2);
    expect(reg.get('t.tog').element === rec.element).to.equal(true); // still the same live registration, same order
    expect(reg.get('t.tog').order).to.equal(rec.order);
    expect(reg.get('t.tog').checked).to.equal(true);
    h.firstElementChild.toggleAttribute('checked', false);
    expect(reg.get('t.tog').checked).to.equal(false);
  });

  it('a label or keys attribute patches in place and keeps its stack position', async () => {
    const lower = mount('<x3ui-command name="t.pos" label="Lower" keys="Alt+Shift+Y"></x3ui-command>');
    mount('<x3ui-command name="t.pos" label="Top"></x3ui-command>');
    await tick();
    const registry = count('registry');
    lower.firstElementChild.setAttribute('label', 'Changed');
    lower.firstElementChild.setAttribute('keys', 'Alt+Shift+Z');
    await tick();
    expect(registry.n).to.equal(0);
    expect(reg.get('t.pos').label).to.equal('Top'); // the newest is still live
    lower.nextElementSibling.remove();
    expect(reg.get('t.pos').label).to.equal('Changed');
    expect(reg.get('t.pos').keys).to.deep.equal(['Alt+Shift+Z']);
  });

  it('review bug 2: `hidden` keeps the app meaning; `unlisted` is what hides it from lists', () => {
    const h = mount('<x3ui-command name="t.hid" label="Hidden attr" hidden></x3ui-command><x3ui-command name="t.unl" label="Unlisted" unlisted></x3ui-command>');
    expect(reg.get('t.hid').listed).to.equal(true);
    expect(reg.get('t.unl').listed).to.equal(false);
    expect(reg.asSource().documents().map(d => d.id)).to.include('t.hid').and.not.include('t.unl');
    const plain = h.firstElementChild.cloneNode();
    plain.removeAttribute('hidden');
    h.append(plain);
    expect(getComputedStyle(plain).display).to.equal('none'); // never renders, with or without `hidden`
    expect(plain.hasAttribute('hidden')).to.equal(false); // and it never sets it itself
  });

  it('choice options come from <option> children, read when needed (no observer)', () => {
    const h = mount('<x3ui-command name="t.ch" kind="choice" value="dark" label="Theme"><option value="light">Light</option><option value="dark" data-icon="moon">Dark</option></x3ui-command>');
    expect(reg.get('t.ch').options).to.deep.equal([{value: 'light', label: 'Light', icon: undefined}, {value: 'dark', label: 'Dark', icon: 'moon'}]);
    const o = document.createElement('option');
    o.value = 'auto';
    o.textContent = 'Auto';
    h.firstElementChild.append(o);
    expect(reg.get('t.ch').options.map(x => x.value)).to.deep.equal(['light', 'dark', 'auto']);
    expect(reg.get('t.ch').value).to.equal('dark');
  });

  it('quick, disabled (its text is the reason), keys with Comma', () => {
    mount('<x3ui-command name="t.q1" quick></x3ui-command><x3ui-command name="t.q2" quick="90" disabled="Start a book first" keys="Mod+Comma, F9"></x3ui-command>');
    expect(reg.get('t.q1').quick).to.equal(true);
    expect(reg.get('t.q2').quick).to.equal(90);
    expect(reg.get('t.q2')).to.include({enabled: false, unavailable: 'Start a book first'});
    expect(reg.get('t.q2').keys).to.deep.equal(['Mod+,', 'F9']);
  });
});

describe('<x3ui-command>: x3ui-invoke', () => {
  it('fires a composed, bubbling, cancelable event with the detail, from inside a shadow root too', async () => {
    const host = mount('<div></div>').firstElementChild;
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<x3ui-command name="t.sh" label="In shadow"></x3ui-command>';
    const seen = [];
    let first = null;
    document.addEventListener('x3ui-invoke', e => { seen.push(e); first = e.composedPath()[0]; }, {once: true});
    const r = await reg.invoke('t.sh', 'hello', {source: 'test'});
    expect(r.ok).to.equal(true);
    const e = seen[0];
    expect(e.composed && e.bubbles && e.cancelable).to.equal(true);
    expect(e.detail).to.include({name: 't.sh', payload: 'hello', source: 'test'});
    expect(e.target === host).to.equal(true); // retargeted at the document
    expect(first === root.firstElementChild).to.equal(true); // the element itself inside
  });

  it('manual trigger with a payload goes through the same path', async () => {
    const el = mount('<x3ui-command name="t.man" label="Manual"></x3ui-command>').firstElementChild;
    let detail;
    el.addEventListener('x3ui-invoke', e => { detail = e.detail; });
    await el.invoke({id: 7});
    expect(detail).to.include({name: 't.man', source: 'api'});
    expect(detail.payload).to.deep.equal({id: 7});
  });

  it('default action: a toggle flips checked, a choice sets value', async () => {
    const h = mount('<x3ui-command name="t.d1" kind="toggle"></x3ui-command><x3ui-command name="t.d2" kind="choice" value="a"><option value="a">A</option><option value="b">B</option></x3ui-command>');
    const [tog, ch] = h.children;
    await reg.invoke('t.d1');
    expect(tog.hasAttribute('checked')).to.equal(true);
    await reg.invoke('t.d1');
    expect(tog.hasAttribute('checked')).to.equal(false);
    await reg.invoke('t.d2', 'b');
    expect(ch.getAttribute('value')).to.equal('b');
    expect(reg.get('t.d2').value).to.equal('b');
  });

  it('preventDefault is controlled mode: the app sets the state itself', async () => {
    const tog = mount('<x3ui-command name="t.ctl" kind="toggle"></x3ui-command>').firstElementChild;
    tog.addEventListener('x3ui-invoke', e => { e.preventDefault(); expect(e.detail.value).to.equal(true); });
    await reg.invoke('t.ctl');
    expect(tog.hasAttribute('checked')).to.equal(false);
  });

  it('a disabled or flag-gated element is refused and never fires', async () => {
    const el = mount('<x3ui-command name="t.off" disabled="Not yet"></x3ui-command>').firstElementChild;
    let fired = 0;
    el.addEventListener('x3ui-invoke', () => fired++);
    const refused = [];
    reg.addEventListener('refused', e => refused.push(e.detail.why));
    expect((await reg.invoke('t.off')).ok).to.equal(false);
    expect(fired).to.equal(0);
    expect(refused).to.deep.equal(['Not yet']);
    el.removeAttribute('disabled');
    expect((await reg.invoke('t.off')).ok).to.equal(true);
    expect(fired).to.equal(1);
  });

  it('when reads flags; JS registrations use run, not the event', async () => {
    flags.define('t.flag', {label: 'Flag is up'});
    mount('<x3ui-command name="t.when" when="t.flag" label="Gated"></x3ui-command>');
    expect(reg.get('t.when')).to.include({enabled: false, unavailable: 'needs: Flag is up'});
    flags.set('t.flag');
    offs.push(() => flags.set('t.flag', false));
    expect(reg.get('t.when').enabled).to.equal(true);
    let ran = 0, evs = 0;
    offs.push(reg.register({name: 't.js', run: () => ran++}));
    const l = () => evs++;
    document.addEventListener('x3ui-invoke', l);
    offs.push(() => document.removeEventListener('x3ui-invoke', l));
    await reg.invoke('t.js');
    expect([ran, evs]).to.deep.equal([1, 0]);
  });
});

describe('keys: default bindings, remappable', () => {
  it('a keys attribute runs the command; the survivor takes the key back after a duplicate leaves', async () => {
    const seen = [];
    const l = e => seen.push(e.target.getAttribute('label'));
    document.addEventListener('x3ui-invoke', l);
    offs.push(() => document.removeEventListener('x3ui-invoke', l));
    mount('<x3ui-command name="t.key" label="A" keys="Alt+Shift+K"></x3ui-command>');
    const b = mount('<x3ui-command name="t.key" label="B" keys="Alt+Shift+K"></x3ui-command>');
    document.body.focus();
    await sendKeys({press: 'Alt+Shift+K'});
    b.remove();
    await sendKeys({press: 'Alt+Shift+K'});
    expect(seen).to.deep.equal(['B', 'A']);
  });

  it('remapping through the key-bindings driver moves the binding; a disabled command ignores its key', async () => {
    const seen = [];
    const l = e => seen.push(e.detail.source);
    document.addEventListener('x3ui-invoke', l);
    offs.push(() => document.removeEventListener('x3ui-invoke', l));
    const el = mount('<x3ui-command name="t.remap" keys="Alt+Shift+J"></x3ui-command>').firstElementChild;
    keys.remap('t.remap', ['Alt+Shift+H']);
    offs.push(() => keys.remap('t.remap', null));
    await sendKeys({press: 'Alt+Shift+J'});
    await sendKeys({press: 'Alt+Shift+H'});
    expect(seen).to.deep.equal(['key']);
    el.setAttribute('disabled', '');
    await sendKeys({press: 'Alt+Shift+H'});
    expect(seen.length).to.equal(1);
    expect(reg.get('t.remap').display).to.deep.equal(['Alt+Shift+H']);
  });

  it('a JS command with keys, its label a cell', async () => {
    let n = 0;
    const label = cell('Lbl');
    offs.push(reg.register({name: 't.js.key', label, keys: ['Alt+Shift+L'], run: () => n++}));
    document.body.focus();
    await sendKeys({press: 'Alt+Shift+L'});
    expect(n).to.equal(1);
    expect(reg.get('t.js.key').label).to.equal('Lbl');
    label.setValue('Other');
    expect(reg.get('t.js.key').label).to.equal('Other');
  });

  it('<x3ui-command>: el.when takes a cell from JS; checked and value attributes repaint without re-registering', async () => {
    const el = mount('<x3ui-command name="t.cw" kind="toggle" label="Wrap"></x3ui-command>').firstElementChild;
    const ok = cell(false);
    el.when = ok;
    expect(reg.get('t.cw').enabled).to.equal(false);
    ok.setValue(true);
    expect(reg.get('t.cw').enabled).to.equal(true);
    await tick();
    const registry = count('registry'), change = count('change');
    el.setAttribute('checked', '');
    await tick();
    expect(reg.get('t.cw').checked).to.equal(true);
    expect([registry.n, change.n]).to.deep.equal([0, 1]);
  });
});

describe('bind and bindAll', () => {
  it('reflects state onto a button and runs the command on click', async () => {
    const on = cell(false);
    offs.push(reg.register({name: 't.b1', kind: 'toggle', label: 'Bold', keys: ['Alt+Shift+B'], value: on, run: v => on.setValue(v)}));
    const h = mount('<button data-command="t.b1"><i></i></button>');
    const btn = h.firstElementChild;
    offs.push(reg.bind(btn, 't.b1'));
    expect(btn.getAttribute('aria-pressed')).to.equal('false');
    expect(btn.getAttribute('aria-label')).to.equal('Bold');
    expect(btn.getAttribute('aria-keyshortcuts')).to.equal('Alt+Shift+B');
    btn.click();
    await tick();
    expect(on.getValue()).to.equal(true);
    expect(btn.getAttribute('aria-pressed')).to.equal('true');
  });

  it('an unavailable command: aria-disabled, the reason, the class, and no run', async () => {
    let ran = 0;
    offs.push(reg.register({name: 't.b2', disabled: true, unavailable: 'Nothing to undo', run: () => ran++}));
    const btn = mount('<button>Undo</button>').firstElementChild;
    offs.push(reg.bind(btn, 't.b2'));
    expect(btn.getAttribute('aria-disabled')).to.equal('true');
    expect(btn.getAttribute('aria-description')).to.equal('Nothing to undo');
    expect(btn.classList.contains('x3-unavailable')).to.equal(true);
    expect(btn.hasAttribute('disabled')).to.equal(false); // still focusable
    const refused = count('refused');
    btn.click();
    await tick();
    expect([ran, refused.n]).to.deep.equal([0, 1]);
  });

  it('bind twice replaces; unbind detaches; a button value is the payload', async () => {
    const got = [];
    offs.push(reg.register({name: 't.b3', kind: 'choice', value: 'a', options: [{value: 'a'}, {value: 'b'}], run: v => got.push(v)}));
    const btn = mount('<button value="b">B</button>').firstElementChild;
    reg.bind(btn, 't.b3');
    const off = reg.bind(btn, 't.b3');
    btn.click();
    await tick();
    expect(got).to.deep.equal(['b']); // one invoke, not two
    expect(btn.getAttribute('aria-pressed')).to.equal('false');
    off();
    btn.click();
    await tick();
    expect(got.length).to.equal(1);
  });

  it('bindAll binds every [data-command] under a root, shadow roots included when given the root', async () => {
    const got = [];
    offs.push(reg.register([{name: 't.c1', run: () => got.push(1)}, {name: 't.c2', run: () => got.push(2)}]));
    const h = mount('<button data-command="t.c1">1</button><div></div>');
    const root = h.lastElementChild.attachShadow({mode: 'open'});
    root.innerHTML = '<button data-command="t.c2">2</button>';
    offs.push(reg.bindAll(h));
    offs.push(reg.bindAll(root));
    h.firstElementChild.click();
    root.firstElementChild.click();
    await tick();
    expect(got).to.deep.equal([1, 2]);
  });

  it('a bound control follows the stack: the survivor repaints it after the duplicate leaves', async () => {
    offs.push(reg.register({name: 't.b4', label: 'Under'}));
    const top = reg.register({name: 't.b4', label: 'Over'});
    const btn = mount("<button><i></i></button>").firstElementChild;
    offs.push(reg.bind(btn, 't.b4'));
    expect(btn.getAttribute('aria-label')).to.equal('Over');
    top();
    await tick();
    expect(btn.getAttribute('aria-label')).to.equal('Under');
  });

  it('review bug 20: a role=switch div is activated with Space and Enter', async () => {
    const on = cell(false);
    offs.push(reg.register({name: 't.sw', kind: 'toggle', value: on, run: v => on.setValue(v)}));
    const sw = mount('<div role="switch" tabindex="0">S</div>').firstElementChild;
    offs.push(reg.bind(sw, 't.sw'));
    sw.focus();
    await sendKeys({press: 'Space'});
    expect(on.getValue()).to.equal(true);
    await sendKeys({press: 'Enter'});
    expect(on.getValue()).to.equal(false);
  });

  it('a range control invokes with its number and takes the state value', async () => {
    const got = [];
    const v = cell(3);
    offs.push(reg.register({name: 't.r', kind: 'range', min: 0, max: 10, value: v, run: x => { got.push(x); v.setValue(x); }}));
    const r = mount('<input type="range" min="0" max="10">').firstElementChild;
    offs.push(reg.bind(r, 't.r'));
    expect(r.value).to.equal('3');
    r.value = '8';
    r.dispatchEvent(new Event('change', {bubbles: true}));
    await tick();
    expect(got).to.deep.equal([8]);
  });
});

describe('background churn (review bug 5, registry level)', () => {
  it('a state change does not fire registry; change events coalesce', async () => {
    const t = cell(0), label = {...t, getValue: () => `time ${t.getValue()}`};
    offs.push(reg.register({name: 't.churn', label}));
    await tick();
    const registry = count('registry'), change = count('change');
    for (let i = 0; i < 5; i++) t.update(n => n + 1);
    await tick();
    expect(registry.n).to.equal(0);
    expect(change.n).to.equal(1);
    expect(reg.get('t.churn').label).to.equal('time 5');
  });
});

describe('install(): the flags, keys and commands drivers, and the element', () => {
  const iframe = async () => {
    const f = document.createElement('iframe');
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    f.srcdoc = '<!doctype html><html><body></body></html>';
    document.body.append(f);
    hosts.push(f);
    await loaded;
    return {doc: f.contentDocument, win: f.contentWindow};
  };

  it('yields working drivers per document and defines <x3ui-command>, which uses its own document\'s driver', async () => {
    const {install} = await import('../../src/core/install.js');
    const {commandSystem} = await import('./command-system.js');
    const {doc, win} = await iframe();
    const ui = install(doc);
    expect(win.customElements.get('x3ui-command'), 'not before the commands driver').to.equal(undefined);
    const d = commandSystem(ui);
    expect(typeof d.bindings.bind).to.equal('function');
    expect(typeof d.commands.register).to.equal('function');
    expect(d.bindings === keys).to.equal(false);
    expect(d.commands.bindings === d.bindings && d.commands.flags === d.flags && !('context' in d.bindings)).to.equal(true);
    expect(win.customElements.get('x3ui-command')).to.be.a('function');
    // a second document gets its own drivers; its element registers there, not here
    const other = await iframe(), ui2 = install(other.doc), d2 = commandSystem(ui2);
    other.doc.body.innerHTML = '<x3ui-command name="i.other" label="Other"></x3ui-command>';
    doc.body.innerHTML = '<x3ui-command name="i.a" label="Installed" keys="Alt+Shift+Q"></x3ui-command><button data-command="i.a">x</button>';
    expect(d.commands.get('i.a').label).to.equal('Installed');
    expect(d.commands.get('i.a').element.ownerDocument === doc).to.equal(true);
    expect(d.commands.has('i.other')).to.equal(false);
    expect(d2.commands.has('i.other')).to.equal(true);
    let fired = 0;
    doc.addEventListener('x3ui-invoke', () => fired++);
    doc.dispatchEvent(new win.KeyboardEvent('keydown', {key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true, bubbles: true, cancelable: true}));
    await tick();
    expect(fired).to.equal(1);
    offs.push(d.commands.bindAll(doc));
    doc.querySelector('button').click();
    await tick();
    expect(fired).to.equal(2);
    d.commands.dispose(); d.bindings.dispose(); d.flags.dispose();
    expect(d.commands.has('i.a')).to.equal(false);
    for (const x of [d2.commands, d2.bindings, d2.flags]) x.dispose();
  });

  it('one driver per ui: a repeat install returns it, a development build warns on different options; dispose forgets it', async () => {
    const {install} = await import('../../src/core/install.js');
    const ctxMod = await import('../../src/command-system/app-context-flags.js');
    const keysMod = await import('../../src/command-system/key-bindings.js');
    const cmdMod = await import('../../src/command-system/commands.js');
    const {doc} = await iframe();
    const ui = install(doc);
    const c = ctxMod.install(ui), k = keysMod.install(ui), m = cmdMod.install(ui, {keys: k, flags: c});
    expect(ctxMod.install(ui)).to.equal(c);
    expect(keysMod.install(ui)).to.equal(k);
    expect(cmdMod.install(ui, {keys: k, flags: c})).to.equal(m);
    const warn = console.warn, said = [];
    console.warn = x => said.push(String(x));
    try {
      expect(keysMod.install(ui, {platform: 'MacIntel'})).to.equal(k);
      expect(cmdMod.install(ui, {keys: k})).to.equal(m);
    } finally { console.warn = warn; }
    expect(said.filter(x => /installed again with different options/.test(x)).length).to.equal(2);
    m.dispose(); k.dispose(); c.dispose();
    const k2 = keysMod.install(ui);
    expect(k2).to.not.equal(k);
    k2.dispose();
  });

  it('keys and commands take a when cell without any flags; commands without keys have no shortcuts', async () => {
    const {install} = await import('../../src/core/install.js');
    const keysMod = await import('../../src/command-system/key-bindings.js');
    const cmdMod = await import('../../src/command-system/commands.js');
    const {doc, win} = await iframe();
    const ui = install(doc), k = keysMod.install(ui), m = cmdMod.install(ui);
    let ran = 0;
    const yes = cell(true);
    k.bind({id: 'w', keys: 'Alt+Shift+W', when: yes, run: () => ran++});
    m.register({name: 'n.a', label: 'A', keys: ['Alt+Shift+A'], when: yes});
    doc.dispatchEvent(new win.KeyboardEvent('keydown', {key: 'W', code: 'KeyW', altKey: true, shiftKey: true, bubbles: true, cancelable: true}));
    expect(ran).to.equal(1);
    expect(m.get('n.a').enabled).to.equal(true);
    expect(m.get('n.a').keys).to.deep.equal([]);
    expect(k.keysOf('n.a')).to.deep.equal([]);
    m.dispose(); k.dispose();
  });

  it('a command registered for a modal layer is unlisted and its key does nothing while the modal is closed', async () => {
    const {install} = await import('../../src/core/install.js');
    const {commandSystem} = await import('./command-system.js');
    const palette = await import('../../src/compositions/command-palette/index.js');
    const {doc, win} = await iframe();
    const ui = install(doc), d = commandSystem(ui);
    const src = palette.commandsSource(ui, d.commands);
    const dlg = doc.createElement('dialog');
    dlg.innerHTML = '<button>in</button>';
    doc.body.append(dlg);
    let ran = 0;
    d.commands.register({name: 'reader.next', label: 'Next page', keys: ['Alt+Shift+N'], run: () => ran++}, {layer: dlg});
    d.commands.register({name: 'app.home', label: 'Home', run() {}});
    const titles = () => src.run('').map(r => r.title);
    const press = () => doc.dispatchEvent(new win.KeyboardEvent('keydown', {key: 'N', code: 'KeyN', altKey: true, shiftKey: true, bubbles: true, cancelable: true}));
    expect(titles()).to.deep.equal(['Home']);
    expect(d.commands.get('reader.next')).to.include({enabled: false, suspended: true, unavailable: 'its dialog is closed'});
    press();
    expect(ran).to.equal(0);
    dlg.showModal();
    await tick();
    expect(titles()).to.deep.equal(['Next page']);
    press();
    expect(ran).to.equal(1);
    dlg.close();
    await tick();
    press();
    expect(ran).to.equal(1);
    expect(titles()).to.deep.equal(['Home']);
    for (const x of [d.commands, d.bindings, d.flags]) x.dispose();
  });
});

describe('commands.bind: icon rendering', () => {
  it('renders the command icon into an empty control, follows it, and never clobbers content', async () => {
    const playing = cell(false), icon = {...playing, getValue: () => (playing.getValue() ? 'pause' : 'play')};
    offs.push(reg.register({name: 'ic.toggle', label: 'Play', icon, run: () => {}}));
    const h = mount('<button id="e"></button><button id="t">Text</button><button id="l" aria-label="Own"></button>');
    for (const b of h.querySelectorAll('button')) offs.push(reg.bind(b, 'ic.toggle'));
    const e = h.querySelector('#e');
    expect(e.querySelector('x3ui-icon').getAttribute('key')).to.equal('play');
    playing.setValue(true); await tick();
    expect(e.querySelector('x3ui-icon').getAttribute('key')).to.equal('pause');
    expect(h.querySelector('#t').children.length).to.equal(0);
    expect(h.querySelector('#l').querySelector('x3ui-icon')).to.be.ok; // an aria-label alone is not content
    const off = reg.bind(e, 'ic.toggle'); off();
    expect(e.querySelector('x3ui-icon')).to.equal(null);
  });
});

describe('commands follow the layer they sit in', () => {
  let layers;
  beforeEach(() => { layers = createLayers(document); reg.configure({layers}); });
  afterEach(() => { layers.dispose(); reg.configure({layers: null}); });

  it('an <x3ui-command> in a <dialog> works while it is open, and is off while closed', () => {
    const h = mount('<dialog id="d"><x3ui-command name="lay.in" label="In"></x3ui-command></dialog><x3ui-command name="lay.page" label="Page"></x3ui-command>');
    const d = h.querySelector('dialog');
    expect(reg.get('lay.in').enabled).to.equal(false);
    expect(reg.get('lay.in').unavailable).to.equal('its dialog is closed');
    expect(reg.get('lay.page').enabled).to.equal(true);
    d.showModal();
    expect(reg.get('lay.in').enabled).to.equal(true);
    expect(reg.get('lay.page').enabled).to.equal(false);
    d.close();
    expect(reg.get('lay.in').enabled).to.equal(false);
    expect(reg.get('lay.page').enabled).to.equal(true);
  });

  it('an <x3ui-command> in an open shadow root inside the dialog follows the dialog', () => {
    const h = mount('<dialog id="d"><div id="host"></div></dialog>');
    const d = h.querySelector('dialog'), root = h.querySelector('#host').attachShadow({mode: 'open'});
    root.innerHTML = '<x3ui-command name="lay.shadow" label="Shadow"></x3ui-command>';
    expect(reg.get('lay.shadow').enabled).to.equal(false);
    d.showModal();
    expect(reg.get('lay.shadow').enabled).to.equal(true);
    d.close();
    expect(reg.get('lay.shadow').enabled).to.equal(false);
  });
});

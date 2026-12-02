// <x3ui-nook-frame> and <x3ui-nook-dock> (P3.1): opt-in states without remounting, docking, the
// handle's geometry, the lazy menu and options, suspension under app modals and modal scopes,
// anchors, the interaction guard, and a clean disconnect. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {anchors} from '../../src/internal/anchors.js';
import '../../src/compositions/nook/index.js';
import {scope, SHARED, appKey} from '../../src/compositions/nook/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const A = anchors(ui);
const made = [], offs = [];
const state = (el, s) => el.matches(`:state(${s})`);
const states = el => ['on', 'off', 'docked', 'floating'].filter(s => state(el, s));
const inset = () => document.documentElement.style.getPropertyValue('--x3-overlay-inset-bottom');
const handleOf = f => f.root.querySelector('.handle');
const menuOf = f => f.root.querySelector('x3ui-popover.menu');
const rows = f => [...(menuOf(f)?.querySelector('.pk > div')?.shadowRoot.querySelectorAll('.row') ?? [])];
const heads = f => [...(menuOf(f)?.querySelector('.pk > div')?.shadowRoot.querySelectorAll('.sec .hd span:first-child') ?? [])].map(e => e.textContent);
const quickRow = f => [...(menuOf(f)?.querySelectorAll('.qr button') ?? [])];
const optionsMenu = f => f.root.querySelector('x3ui-menu');

function mount({app = 't', on = false, dock = false, hand} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', app);
  if (on) f.setAttribute('default', 'on');
  if (hand) f.setAttribute('hand', hand);
  f.innerHTML = `<main><input id="field" value=""><nav class="bar" style="display:flex">
    <a href="#home" style="flex:1">Home</a>${dock ? '<x3ui-nook-dock label="More" style="flex:1"><a id="fallback" href="#more">More</a></x3ui-nook-dock>' : ''}</nav></main>`;
  document.body.append(f);
  made.push(f);
  return f;
}
function cmds(list) { offs.push(ui.commands.register(list)); }
const sample = () => {
  let bold = false;
  cmds([
    {name: 'go.home', label: 'Home', icon: 'home', group: 'Go to', quick: 50, run() {}},
    {name: 'go.search', label: 'Search books', icon: 'search', group: 'Go to', quick: 90, run() {}},
    {name: 'fmt.bold', kind: 'toggle', label: 'Bold', icon: 'bold', group: 'Format', quick: 70, value: () => bold, run: v => { bold = v; }},
    {name: 'fmt.clear', label: 'Clear formatting', icon: 'close', group: 'Format', quick: 60, disabled: () => 'nothing selected', run() {}},
    {name: 'app.about', label: 'About', group: 'App', run() {}},
  ]);
};

afterEach(async () => {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('nook:')) localStorage.removeItem(k);
  ui.toast?.clear();
  await frames(2);
});

describe('x3ui-nook-frame: opt-in and states', () => {
  it('is off by default: :state(off), no handle, nook.enabled registered and off, no inset', async () => {
    const f = mount();
    await frames(2);
    expect(states(f)).to.deep.equal(['off']);
    expect(handleOf(f).hidden).to.equal(true);
    expect(f.handle).to.equal(null);
    expect(ui.nook).to.equal(f);
    const s = ui.commands.get('nook.enabled');
    expect(s.kind).to.equal('toggle');
    expect(s.checked).to.equal(false);
    expect(inset()).to.equal('');
  });

  it('nook.enabled turns it on without remounting app content, stores per app and fires x3ui-nook-change', async () => {
    const f = mount();
    const main = f.querySelector('main'), field = f.querySelector('#field');
    field.value = 'typed';
    field.focus();
    const seen = [];
    f.addEventListener('x3ui-nook-change', e => seen.push(e.detail.mode));
    await ui.commands.invoke('nook.enabled');
    await frames(2);
    expect(states(f)).to.deep.equal(['on', 'floating']);
    expect(f.querySelector('main')).to.equal(main);
    expect(field.value).to.equal('typed');
    expect(document.activeElement).to.equal(field, 'focus kept: nothing remounted');
    expect(handleOf(f).hidden).to.equal(false);
    expect(JSON.parse(localStorage.getItem(appKey('t')))).to.deep.include({v: 1, enabled: true});
    expect(ui.commands.get('nook.enabled').checked).to.equal(true);
    expect(seen).to.include('floating');
    expect(inset()).to.equal('78px');
    await ui.commands.invoke('nook.enabled', false);
    await frames(1);
    expect(states(f)).to.deep.equal(['off']);
    expect(inset()).to.equal('');
  });

  it('default="on" and a shared everywhere choice; the app choice wins', async () => {
    localStorage.setItem(SHARED, JSON.stringify({v: 1, enabled: true}));
    const f = mount({app: 'other'});
    await frames(1);
    expect(state(f, 'on')).to.equal(true);
    f.setPref({enabled: false});
    expect(state(f, 'off')).to.equal(true);
    expect(JSON.parse(localStorage.getItem(SHARED)).enabled).to.equal(true, 'the shared choice is untouched');
  });

  it('auto docks into a visible dock: the cell is named by its text, described as Nook; floating gives the children back', async () => {
    const f = mount({on: true, dock: true});
    const dock = f.querySelector('x3ui-nook-dock'), fallback = f.querySelector('#fallback');
    await until(() => state(f, 'docked'));
    expect(states(f)).to.deep.equal(['on', 'docked']);
    expect(dock.matches(':state(docked)')).to.equal(true);
    expect(handleOf(f).hidden).to.equal(true);
    const cell = dock.shadowRoot.querySelector('.cell');
    expect(cell.textContent.trim()).to.equal('More');
    expect(cell.getAttribute('aria-description')).to.equal('Nook');
    expect(cell.hasAttribute('aria-label')).to.equal(false, 'label-in-name: the visible text is the name');
    expect(f.handle).to.equal(cell);
    expect(fallback.checkVisibility()).to.equal(false, 'the fallback is not rendered while docked');
    expect(inset()).to.equal('', 'docked: the bar already reserves its space');
    f.setPref({handle: 'floating'});
    expect(states(f)).to.deep.equal(['on', 'floating']);
    expect(dock.matches(':state(docked)')).to.equal(false);
    expect(fallback.isConnected && fallback.checkVisibility()).to.equal(true, 'the same element, shown again');
  });

  it('a dock the app hides with CSS is not offered: auto floats, and docks again when shown', async () => {
    const f = mount({on: true, dock: true});
    await until(() => state(f, 'docked'));
    f.querySelector('nav').style.display = 'none';
    expect(await until(() => state(f, 'floating'))).to.equal(true);
    f.querySelector('nav').style.display = 'flex';
    expect(await until(() => state(f, 'docked'))).to.equal(true);
  });

  it('the dock stays the fallback while the nook is off; disabled docks are skipped', async () => {
    const f = mount({dock: true});
    await frames(2);
    expect(f.querySelector('#fallback').checkVisibility()).to.equal(true);
    f.querySelector('x3ui-nook-dock').setAttribute('disabled', '');
    f.setPref({enabled: true});
    await frames(2);
    expect(state(f, 'floating')).to.equal(true);
  });

  it('syncs when another tab changes the stored preference (storage event)', async () => {
    const f = mount();
    await frames(1);
    localStorage.setItem(appKey('t'), JSON.stringify({v: 1, enabled: true}));
    window.dispatchEvent(new StorageEvent('storage', {key: appKey('t')}));
    expect(state(f, 'on')).to.equal(true);
  });
});

describe('x3ui-nook-frame: the handle', () => {
  it('sits on the hand\'s side with its centre at least 48 px from the edge; the hit area grows inward only', async () => {
    for (const hand of ['right', 'left']) {
      const f = mount({on: true, hand});
      await frames(2);
      const r = handleOf(f).getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const fromEdge = hand === 'right' ? innerWidth - cx : cx;
      expect(fromEdge, hand).to.be.at.least(48);
      expect(innerHeight - cy, 'centre clear of the home indicator').to.be.at.least(56);
      const hit = (x, y) => f.root.elementFromPoint(x, y) === handleOf(f);
      const inward = hand === 'right' ? r.left - 10 : r.right + 10, outward = hand === 'right' ? r.right + 3 : r.left - 3;
      expect(hit(inward, cy), 'inward extension').to.equal(true);
      expect(hit(outward, cy), 'nothing toward the edge').to.equal(false);
      expect(hit(cx, r.bottom + 3), 'nothing below').to.equal(false);
      f.remove();
    }
  });

  it('the hand preference is shared and moves the handle', async () => {
    const f = mount({on: true});
    await frames(1);
    f.setPref({hand: 'left'});
    expect(handleOf(f).dataset.hand).to.equal('left');
    expect(JSON.parse(localStorage.getItem(SHARED)).hand).to.equal('left');
    expect(handleOf(f).getBoundingClientRect().left).to.be.below(innerWidth / 2);
  });

  it('fades while a mouse is far away and comes back near it', async () => {
    const f = mount({on: true});
    await frames(2);
    const r = handleOf(f).getBoundingClientRect();
    await executeServerCommand('mouse', {type: 'move', x: 20, y: 20});
    expect(await until(() => handleOf(f).hasAttribute('data-idle'))).to.equal(true);
    await executeServerCommand('mouse', {type: 'move', x: Math.round(r.left - 40), y: Math.round(r.top)});
    expect(await until(() => !handleOf(f).hasAttribute('data-idle'))).to.equal(true);
  });
});

describe('x3ui-nook-frame: menu and options', () => {
  it('a click opens the menu: a surface popover with the quick row in slot order and every command grouped', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    handleOf(f).click();
    expect(await until(() => menuOf(f)?.open && rows(f).length > 0)).to.equal(true);
    expect(await until(() => ui.layers.isSurface(menuOf(f))), 'a command surface (pushed on the toggle event)').to.equal(true);
    expect(handleOf(f).getAttribute('aria-expanded')).to.equal('true');
    expect(quickRow(f).map(b => b.dataset.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
    const clear = quickRow(f)[2];
    expect(clear.getAttribute('aria-disabled')).to.equal('', 'unavailable keeps its slot, dimmed');
    expect(clear.title).to.contain('nothing selected');
    expect(heads(f)).to.include.members(['Go to', 'Format', 'App', 'Nook']);
    expect(heads(f).at(-1)).to.equal('Nook');
    const dim = rows(f).find(r => r.textContent.includes('Clear formatting'));
    expect(dim.getAttribute('aria-disabled')).to.equal('true', 'unavailable rows stay listed, dimmed');
    expect(rows(f).some(r => r.textContent.includes('quick.'))).to.equal(false);
    handleOf(f).click();
    expect(await until(() => !menuOf(f).open && handleOf(f).getAttribute('aria-expanded') === 'false')).to.equal(true);
  });

  it('the quick row repaints in place: focus survives a state tick, a toggle stays open', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    await until(() => quickRow(f).length === 4);
    const bold = quickRow(f)[1];
    bold.focus();
    bold.click();
    await until(() => bold.getAttribute('aria-pressed') === 'true');
    ui.commands.changed();
    await frames(2);
    expect(quickRow(f)[1]).to.equal(bold);
    expect(f.root.activeElement).to.equal(bold);
    expect(menuOf(f).open).to.equal(true);
  });

  it('accepting a do command closes the menu and runs it after close', async () => {
    let ran = 0;
    cmds([{name: 'x.go', label: 'Go somewhere', group: 'X', run() { ran++; }}]);
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    await until(() => rows(f).length);
    rows(f).find(r => r.textContent.includes('Go somewhere')).click();
    expect(await until(() => !menuOf(f).open && ran === 1)).to.equal(true);
  });

  it('typing filters the menu', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    const m = await f.open('menu');
    m.pick.input.value = 'bold';
    m.pick.input.dispatchEvent(new Event('input'));
    expect(await until(() => rows(f).length === 1)).to.equal(true);
    expect(rows(f)[0].textContent).to.contain('Bold');
  });

  it('right-click opens nook options (its own menu); Left moves the handle; Turn off turns it off', async () => {
    const f = mount({on: true});
    await frames(2);
    const r = handleOf(f).getBoundingClientRect();
    handleOf(f).dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: r.left, clientY: r.top}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    const items = () => [...optionsMenu(f).querySelectorAll('button')].map(b => b.textContent.trim());
    expect(items()).to.include.members(['Guide', 'Side', 'Button', 'Turn the nook off', 'Reset nook for this app']);
    expect(items().includes('Keyboard shortcuts'), 'only with @3sln/ui/keymap (the keyboard layer loads it)').to.equal(!!ui.keymap);
    [...optionsMenu(f).querySelectorAll('x3ui-menu button')].find(b => b.textContent.trim() === 'Left').click();
    expect(handleOf(f).dataset.hand).to.equal('left');
    handleOf(f).dispatchEvent(new KeyboardEvent('keydown', {key: 'F10', shiftKey: true, bubbles: true, composed: true, cancelable: true}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    [...optionsMenu(f).querySelectorAll(':scope > button')].find(b => b.textContent.trim() === 'Turn the nook off').click();
    expect(state(f, 'off')).to.equal(true);
  });

  it('the guide is a labelled dialog that survives the suspension it causes', async () => {
    const f = mount({on: true});
    await frames(2);
    await f.open('guide');
    const d = document.querySelector('dialog[open]');
    expect(d).to.not.equal(null);
    expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('Guide');
    await frames(2);
    expect(f.suspended).to.equal(true);
    expect(d.open).to.equal(true);
    d.close();
    await until(() => !f.suspended);
    expect(handleOf(f).hidden).to.equal(false);
  });

  it('open() re-checks after the lazy load: turned off meanwhile, nothing opens', async () => {
    const f = mount({on: true});
    await frames(1);
    const p = f.open('options');
    f.setPref({enabled: false});
    expect(await p).to.equal(null);
    expect(optionsMenu(f)).to.equal(null);
  });

  it('find and palette fall back to the menu when neither composition is loaded', async () => {
    const f = mount({on: true});
    await frames(1);
    await f.open('find');
    expect(menuOf(f)?.open).to.equal(true);
  });
});

describe('x3ui-nook-frame: modals, scopes, interactions', () => {
  it('suspends under a plain dialog.showModal(): handle hidden, menu closed, anchors skip it, commands refused', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    expect(A.resolve('hints').id).to.equal('nook');
    const d = document.createElement('dialog');
    d.innerHTML = '<button>in</button>';
    document.body.append(d);
    made.push(d);
    d.showModal();
    expect(await until(() => f.suspended)).to.equal(true);
    expect(handleOf(f).hidden).to.equal(true);
    expect(menuOf(f).open).to.equal(false);
    expect(A.resolve('hints').id).to.equal('viewport');
    expect(A.resolve('status').id).to.equal('viewport');
    expect(inset()).to.equal('');
    expect((await ui.commands.invoke('nook.menu')).ok).to.equal(false);
    expect((await f.runQuick(0)).ok).to.equal(false);
    expect(ui.commands.get('nook.enabled').enabled).to.equal(true, 'nook.enabled stays reachable (app settings dialog)');
    d.close();
    expect(await until(() => !f.suspended)).to.equal(true);
    expect(handleOf(f).hidden).to.equal(false);
  });

  it('a modal scope: the nook mounts inside the dialog with only that scope\'s items, and works there', async () => {
    sample();
    const f = mount({on: true});
    await frames(1);
    const d = document.createElement('dialog');
    d.innerHTML = '<p>Reader</p>';
    document.body.append(d);
    made.push(d);
    let size = 1;
    offs.push(scope(ui, 'reader', [
      {name: 'reader.size', kind: 'choice', label: 'Text size', icon: 'search', quick: 2, options: [{value: 1, label: 'S'}, {value: 2, label: 'L'}], value: () => size, run: v => { size = v; }},
      {name: 'reader.close', label: 'Close reader', icon: 'close', quick: 1, run: () => d.close()},
    ], {layer: d}));
    d.showModal();
    await until(() => f.scoped);
    expect(f.suspended).to.equal(false);
    expect(f.scoped.name).to.equal('reader');
    expect(d.contains(f.root.host)).to.equal(true, 'mounted inside the modal: not inert');
    expect(handleOf(f).hidden).to.equal(false);
    expect(f.quick().map(s => s.name)).to.deep.equal(['reader.size', 'reader.close']);
    expect((await f.runQuick(0, {source: 'test'})).ok).to.equal(true, 'a two-option choice flips');
    expect(size).to.equal(2);
    await f.open('menu');
    await until(() => rows(f).length);
    expect(heads(f)).to.not.include('Go to');
    d.close();
    expect(await until(() => !f.scoped && f.shadowRoot.contains(f.root.host))).to.equal(true);
  });

  it('a takeover scope is the whole strip while it lives', async () => {
    sample();
    const f = mount({on: true});
    await frames(1);
    const off = scope(ui, 'recording', [{name: 'rec.stop', label: 'Stop', icon: 'close', quick: 1, run() {}}], {takeover: true});
    expect(f.quick().map(s => s.name)).to.deep.equal(['rec.stop']);
    off();
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
  });

  it('runQuick: unavailable says why and runs nothing; 3+ choices and ranges ask instead of running', async () => {
    let rate = 1;
    cmds([
      {name: 'p.rate', kind: 'choice', label: 'Speed', icon: 'speed', quick: 9, options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), value: () => rate, run: v => { rate = v; }},
      {name: 'p.off', label: 'Nope', icon: 'close', quick: 8, disabled: () => 'not now', run() { throw new Error('ran'); }},
    ]);
    const f = mount({on: true});
    await frames(1);
    const r = await f.runQuick(0);
    expect(r.expand?.name).to.equal('p.rate');
    expect(rate).to.equal(1);
    expect((await f.runQuick(1)).why).to.equal('not now');
    expect(await until(() => ui.toast?.region?.shadowRoot.textContent.includes('Nope: not now'))).to.equal(true);
  });

  it('turning the nook off mid-interaction aborts it: the release runs nothing', async () => {
    let ran = 0;
    cmds([{name: 'q.one', label: 'One', icon: 'home', quick: 1, run() { ran++; }}]);
    const f = mount({on: true});
    await frames(1);
    const ix = f.interaction();
    let aborted = false;
    ix.signal.addEventListener('abort', () => { aborted = true; });
    await ui.commands.invoke('nook.enabled', false); // e.g. a Settings switch under a second finger
    expect(aborted).to.equal(true);
    f.setPref({enabled: true});
    expect((await f.runQuick(0, {signal: ix.signal})).ok).to.equal(false);
    expect(ran).to.equal(0);
    const ok = f.interaction();
    expect((await f.runQuick(0, {signal: ok.signal})).ok).to.equal(true);
    expect(ran).to.equal(1);
  });

  it('a layer gets every handle element and can take the click; it is disposed on disconnect', async () => {
    const seen = [];
    let disposed = 0;
    const f = mount({on: true, dock: true});
    await until(() => state(f, 'docked'));
    f.use(() => ({
      handle(el) {
        const take = e => e.preventDefault();
        el.addEventListener('click', take, {capture: true});
        seen.push(el.className);
        return () => el.removeEventListener('click', take, {capture: true});
      },
      dispose() { disposed++; },
    }));
    expect(seen.sort()).to.deep.equal(['cell', 'handle']);
    f.handle.click();
    await sleep(50);
    expect(menuOf(f)?.open ?? false).to.equal(false, 'the layer took the click');
    f.remove();
    expect(disposed).to.equal(1);
  });
});

describe('x3ui-nook-frame: keymap', () => {
  it('offers keyboard shortcuts only once @3sln/ui/keymap is loaded and the app has bindings', async () => {
    await import('../../src/compositions/keymap/index.js');
    cmds([{name: 'k.save', label: 'Save', group: 'File', keys: ['Mod+Shift+S'], run() {}}]);
    const f = mount({on: true});
    await frames(1);
    await f.open('options');
    const items = [...optionsMenu(f).querySelectorAll(':scope > button')].map(b => b.textContent.trim());
    expect(items).to.include('Keyboard shortcuts');
    f.close();
    await f.open('keys');
    const d = document.querySelector('dialog[open]');
    expect(d?.querySelector('x3ui-keymap-editor')).to.not.equal(null);
    d.close();
  });
});

describe('x3ui-nook-frame: anchors and disconnect', () => {
  it('provides hints beside the handle and status only on narrow screens', async () => {
    const f = mount({on: true, dock: true});
    await until(() => state(f, 'docked'));
    const cell = f.handle;
    const h = A.resolve('hints', {shape: 'row'});
    expect(h.id).to.equal('nook');
    expect(h.rect.x).to.be.closeTo(cell.getBoundingClientRect().left, 1);
    expect(A.resolve('status').id).to.equal(ui.env().compact ? 'nook' : 'viewport');
    f.setPref({enabled: false});
    expect(A.resolve('hints').id).to.equal('viewport');
  });

  it('disconnect leaves nothing behind: no ui.nook, no commands, no anchors, no inset, docks show their children', async () => {
    const f = mount({on: true, dock: true});
    await until(() => state(f, 'docked'));
    f.setPref({handle: 'floating'});
    await f.open('menu');
    expect(inset()).to.equal('78px');
    f.remove();
    expect('nook' in ui).to.equal(false);
    for (const n of ['nook.enabled', 'nook.menu', 'nook.options']) expect(ui.commands.has(n), n).to.equal(false);
    expect(A.ids('hints')).to.not.include('nook');
    expect(inset()).to.equal('');
    expect(f.root.host.isConnected).to.equal(false);
    // reconnecting brings it all back
    document.body.append(f);
    await frames(1);
    expect(ui.nook).to.equal(f);
    expect(ui.commands.has('nook.enabled')).to.equal(true);
    expect(A.ids('hints')).to.include('nook');
  });
});

// <x3ui-nook-frame> (P3.1, P5.47): opt-in states without remounting, the handle at the edge, the
// handle's geometry, the lazy menu and options, suspension under app modals and modal scopes,
// anchors, the interaction guard, and a clean disconnect. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {anchors} from '../../src/internal/anchors.js';
import {install as installNook} from '../../src/compositions/nook/index.js';

// nook's preferences are settings: one localStorage key per setting, under the settings driver's app ('app' here)
const K = (id, app = 'app') => `x3ui:v1:app:${app}:settings:nook.${id}`;
const stored = id => JSON.parse(localStorage.getItem(K(id)));
const hinted = () => localStorage.setItem(K('hinted'), 'true');
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {spine} from './spine.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const sp = spine(ui);
const toaster = installToast(ui);
let nook = installNook(ui, {commands: sp.commands, settings: sp.settings, toast: toaster});
const A = anchors(ui);
const made = [], offs = [];
const state = (el, s) => el.matches(`:state(${s})`);
const states = el => ['on', 'off'].filter(s => state(el, s));
const inset = () => document.documentElement.style.getPropertyValue('--x3-overlay-inset-bottom');
const handleOf = f => f.root.querySelector('.handle');
const menuOf = f => f.root.querySelector('x3ui-popover.menu');
const rows = f => [...(menuOf(f)?.querySelectorAll('.groups .tile') ?? [])]; // the grid's tiles, one per command, by group
const heads = f => [...(menuOf(f)?.querySelectorAll('.groups .gh') ?? [])].map(e => e.textContent);
const quickRow = f => [...(menuOf(f)?.querySelectorAll('.qr .tile') ?? [])];
const found = f => [...(menuOf(f)?.querySelector('.pk > div')?.shadowRoot.querySelectorAll('.row') ?? [])]; // the embedded search's results
const optionsMenu = f => f.root.querySelector('x3ui-menu');

function mount({app = 't', on = false, hand} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', app);
  f.setAttribute('optional', ''); // these tests turn the nook on and off
  if (!on) f.setAttribute('default', 'off');
  if (hand) f.setAttribute('hand', hand);
  f.innerHTML = `<main><input id="field" value=""><nav class="bar" style="display:flex">
    <a href="#home" style="flex:1">Home</a></nav></main>`;
  document.body.append(f);
  made.push(f);
  return f;
}
function cmds(list) { offs.push(sp.commands.register(list)); }
const clearWhy = cell('nothing selected'); // a state cell the tests tick
const sample = () => {
  const bold = cell(false);
  cmds([
    {name: 'go.home', label: 'Home', icon: 'home', group: 'Go to', quick: 50, run() {}},
    {name: 'go.search', label: 'Search books', icon: 'search', group: 'Go to', quick: 90, run() {}},
    {name: 'fmt.bold', kind: 'toggle', label: 'Bold', icon: 'bold', group: 'Format', quick: 70, value: bold, run: v => bold.setValue(v)},
    {name: 'fmt.clear', label: 'Clear formatting', icon: 'close', group: 'Format', quick: 60, disabled: clearWhy, run() {}},
    {name: 'app.about', label: 'About', group: 'App', run() {}},
  ]);
};

afterEach(async () => {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  toaster.clear();
  await frames(2);
});

describe('x3ui-nook-frame: opt-in and states', () => {
  it('is off by default: :state(off), no handle, nook.enabled registered and off, no inset', async () => {
    const f = mount();
    await frames(2);
    expect(states(f)).to.deep.equal(['off']);
    expect(handleOf(f).hidden).to.equal(true);
    expect(f.handle).to.equal(null);
    expect(nook.frame).to.equal(f);
    const s = sp.commands.get('nook.enabled');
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
    await sp.commands.invoke('nook.enabled');
    await frames(2);
    expect(states(f)).to.deep.equal(['on']);
    expect(f.querySelector('main')).to.equal(main);
    expect(field.value).to.equal('typed');
    expect(document.activeElement).to.equal(field, 'focus kept: nothing remounted');
    expect(handleOf(f).hidden).to.equal(false);
    expect(stored('enabled')).to.equal(true);
    expect(sp.commands.get('nook.enabled').checked).to.equal(true);
    expect(seen).to.include('on');
    expect(inset()).to.equal('40px', 'a bottom handle reserves its visible half and some air');
    await sp.commands.invoke('nook.enabled', false);
    await frames(1);
    expect(states(f)).to.deep.equal(['off']);
    expect(inset()).to.equal('');
  });

  it('on or off is per app: another app\'s choice does not carry; default="on" applies until the app chooses', async () => {
    localStorage.setItem(K('enabled', 'other'), 'true');
    const f = mount();
    await frames(1);
    expect(states(f)).to.deep.equal(['off'], 'app t has no record: its default stands');
    f.remove();
    const g = mount({on: true});
    await frames(1);
    expect(state(g, 'on')).to.equal(true);
    g.setPref({enabled: false});
    expect(state(g, 'off')).to.equal(true);
    expect(stored('enabled')).to.equal(false, 'the stored setting wins over default="on"');
    expect(JSON.parse(localStorage.getItem(K('enabled', 'other')))).to.equal(true, 'the other app is untouched');
    expect(Object.keys(localStorage).filter(k => k.startsWith('x3ui:v1:') && !k.startsWith('x3ui:v1:app:'))).to.deep.equal([], 'no key outside an app');
  });

  it('syncs when another tab changes the stored preference (storage event)', async () => {
    const f = mount();
    await frames(1);
    localStorage.setItem(K('enabled'), 'true');
    window.dispatchEvent(new StorageEvent('storage', {key: K('enabled')}));
    expect(state(f, 'on')).to.equal(true);
  });
});

describe('x3ui-nook-frame: several frames, one app id, events', () => {
  it('x3ui-nook-open bubbles and is composed, like x3ui-nook-change', async () => {
    const f = mount({on: true});
    await frames(2);
    const seen = [], on = e => seen.push([e.detail.view, e.bubbles, e.composed]);
    document.addEventListener('x3ui-nook-open', on);
    await f.open('menu');
    document.removeEventListener('x3ui-nook-open', on);
    expect(seen).to.deep.equal([['menu', true, true]]);
  });

  it('the app id: the frame\'s `app` attribute, else install(document, {app})', async () => {
    const fr = document.createElement('iframe');
    fr.srcdoc = '<!doctype html><body></body>';
    const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
    document.body.append(fr);
    await loaded;
    try {
      const u = install(fr.contentDocument, {app: 'notes'}), n = installNook(u, {commands: spine(u).commands, settings: spine(u).settings});
      expect(u.app).to.equal('notes');
      expect(ui.app).to.equal('app', 'the default id');
      const f = fr.contentDocument.createElement('x3ui-nook-frame');
      fr.contentDocument.body.append(f);
      expect(f.app).to.equal('notes');
      f.setAttribute('app', 'other');
      expect(f.app).to.equal('other');
      f.setPref({enabled: true});
      expect(fr.contentWindow.localStorage.getItem(K('enabled', 'notes'))).to.equal('true', 'stored under the settings driver\'s app');
      f.remove();
      n.dispose();
      await frames(2); await sleep(30); // let the detached frame's queued work finish before its window goes
    } finally { fr.remove(); }
  });
});

describe('x3ui-nook-frame: the handle', () => {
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
    expect(clear.getAttribute('aria-disabled')).to.equal('true', 'unavailable keeps its slot, dimmed');
    expect(clear.getAttribute('aria-description')).to.contain('nothing selected');
    expect(heads(f)).to.include.members(['Go to', 'Format', 'App', 'Nook']);
    expect(heads(f).slice(-2)).to.include('Nook');
    const dim = rows(f).find(r => r.getAttribute('aria-label') === 'Clear formatting');
    expect(dim.getAttribute('aria-disabled')).to.equal('true', 'unavailable rows stay listed, dimmed');
    expect(rows(f).some(r => r.dataset.name.startsWith('quick.'))).to.equal(false);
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
    clearWhy.update(w => (w === 'nothing selected' ? 'select some text first' : 'nothing selected')); // a state tick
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
    rows(f).find(r => r.getAttribute('aria-label') === 'Go somewhere').click();
    expect(await until(() => !menuOf(f).open && ran === 1)).to.equal(true);
  });

  it('typing filters the menu', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    const m = await f.open('menu');
    menuOf(f).querySelector('.find').click();
    expect(await until(() => m.pick?.input)).to.be.ok;
    m.pick.input.value = 'bold';
    m.pick.input.dispatchEvent(new Event('input'));
    expect(await until(() => found(f).length === 1)).to.equal(true);
    expect(found(f)[0].textContent).to.contain('Bold');
    expect(menuOf(f).hasAttribute('data-q'), 'the grid gives way to the results').to.equal(true);
  });

  it('right-click opens nook options (its own menu); Turn off turns it off', async () => {
    const f = mount({on: true});
    await frames(2);
    const r = handleOf(f).getBoundingClientRect();
    handleOf(f).dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: r.left, clientY: r.top}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    const items = () => [...optionsMenu(f).querySelectorAll('button')].map(b => b.textContent.trim());
    expect(items()).to.include.members(['Guide', 'Move nook', 'Turn the nook off', 'Reset nook for this app']);
    expect(items().includes('Side') || items().includes('Button'), 'no side or button choice any more').to.equal(false);
    expect(items().includes('Keyboard shortcuts'), 'only with a keymap driver').to.equal(false);
    handleOf(f).dispatchEvent(new KeyboardEvent('keydown', {key: 'F10', shiftKey: true, bubbles: true, composed: true, cancelable: true}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    [...optionsMenu(f).querySelectorAll(':scope > button')].find(b => b.textContent.trim() === 'Turn the nook off').click();
    expect(state(f, 'off')).to.equal(true);
  });

  it('the guide is a labelled dialog the nook mounts in; an app modal over it suspends the nook but not the guide', async () => {
    const f = mount({on: true});
    await frames(2);
    await f.open('guide');
    const d = document.querySelector('dialog[open]');
    expect(d).to.not.equal(null);
    expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('The nook');
    expect(await until(() => f.scoped)).to.equal(true);
    const app = document.createElement('dialog');
    document.body.append(app);
    made.push(app);
    app.showModal();
    expect(await until(() => f.suspended)).to.equal(true);
    expect(d.open).to.equal(true, 'nook\'s own dialog is not closed by the suspension');
    app.close();
    d.close();
    await until(() => !f.suspended && !f.scoped);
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

const hintOf = f => f.root.querySelector('.hint');
const withTouch = async fn => { // ui.env().touch as on a phone (the media queries stay the browser's)
  const env = ui.env;
  ui.env = () => ({...env(), touch: true});
  try { return await fn(); } finally { ui.env = env; }
};

describe('x3ui-nook-frame: guide, first-run hint, preferences (P3.4)', () => {
  it('the first time the nook appears in an app: one calm hint beside it, stored as shown, gone on Got it, never again', async () => {
    const f = mount({on: true});
    expect(await until(() => hintOf(f)?.matches(':popover-open'))).to.equal(true);
    expect(f.prefs.hinted).to.equal(false, 'not stored yet: a page that goes away at once shows it again');
    expect(hintOf(f).getAttribute('role')).to.equal('note');
    const labels = [...hintOf(f).querySelectorAll('button')].map(b => b.textContent);
    expect(labels).to.deep.equal(['Show me', 'Got it'], 'no side switch without touch');
    const h = handleOf(f).getBoundingClientRect(), r = hintOf(f).getBoundingClientRect();
    expect(r.bottom).to.be.at.most(h.top + 1, 'above the handle');
    hintOf(f).querySelector('button:last-child').click();
    expect(hintOf(f)).to.equal(null);
    expect(await until(() => f.prefs.hinted), 'stored once it has been seen and dismissed').to.equal(true);
    expect(stored('hinted')).to.equal(true);
    f.remove();
    const g = mount({on: true});
    await frames(3);
    await sleep(50);
    expect(hintOf(g)).to.equal(null, 'never intrudes again');
  });

  it('the hint waits for the nook to appear, goes when a nook surface opens, and on touch mirrors the spot in one tap', async () => {
    await withTouch(async () => {
      const f = mount();
      await frames(2);
      await sleep(30);
      expect(hintOf(f)).to.equal(null, 'off: no hint');
      await sp.commands.invoke('nook.enabled', true);
      expect(await until(() => hintOf(f))).to.equal(true);
      const side = [...hintOf(f).querySelectorAll('button')].find(b => b.textContent === 'Left-handed?');
      expect(side, 'a one-tap side switch on touch').to.not.equal(undefined);
      side.click();
      expect(await until(() => f.position === 'bottom-left'), 'mirrored to the other side').to.equal(true);
      expect(await until(() => side.textContent === 'Right-handed?')).to.equal(true);
      await f.open('menu');
      expect(hintOf(f)).to.equal(null, 'any surface opening dismisses it');
    });
  });

  it('the guide teaches with the real nook: it mounts inside with three practice items, and steps tick as they are done', async () => {
    sample();
    hinted();
    const f = mount({on: true});
    await frames(2);
    const g = await f.open('guide');
    const d = g.el;
    expect(d.open).to.equal(true);
    expect(await until(() => f.scoped?.name === 'guide')).to.equal(true);
    const end = [...d.querySelectorAll('form > button')].at(-1);
    expect(end.textContent, 'the guide ends with Done').to.equal('Done');
    expect(end.className).to.equal('x3-secondary');
    expect(f.suspended).to.equal(false);
    expect(d.contains(f.root.host)).to.equal(true);
    expect(f.quick().map(s => s.name)).to.deep.equal(['guide.star', 'guide.bell', 'guide.speed'], 'only the practice items');
    const done = () => d.querySelectorAll('li[data-done]').length;
    const steps = [...d.querySelectorAll('li')].map(li => li.textContent);
    expect(steps.some(t => t.includes('hold Alt'))).to.equal(true, 'the keyboard guide on a fine pointer');
    expect(await f.open('guide')).to.equal(g, 'one guide');
    await f.open('menu');
    expect(menuOf(f).open).to.equal(true);
    expect(d.open).to.equal(true, 'the menu opens inside the guide, which stays');
    expect(done()).to.equal(1);
    expect(d.querySelector('[role=status]').textContent).to.contain('Done');
    f.close();
    await until(() => !menuOf(f).open && !d.open);
    expect(await until(() => !f.scoped && !sp.commands.get('guide.star'))).to.equal(true, 'closing the guide drops the practice scope');
  });

  it('the touch guide: a strip pick and a speed picked on the strip tick their steps', async () => {
    await withTouch(async () => {
      hinted();
      const f = mount({on: true});
      await frames(2);
      const {el: d} = await f.open('guide');
      await until(() => f.scoped);
      expect([...d.querySelectorAll('li')][1].textContent).to.contain('Swipe sideways');
      expect(d.querySelector('form').classList.contains('touch')).to.equal(true, 'room at the bottom for the handle');
      await f.runQuick(1, {source: 'strip'}); // Bell, released on the strip
      await sp.commands.invoke('guide.speed', 2, {source: 'strip'}); // rest, slide up, pick
      expect([...d.querySelectorAll('li')].map(li => li.hasAttribute('data-done'))).to.deep.equal([false, true, true, false]);
      d.close();
    });
  });

  it('preferences are nook.* settings: setPref writes them, every write tells the layers, reset puts them all back', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    const seen = [];
    f.addEventListener('x3ui-nook-change', e => seen.push(e.detail.prefs));
    await f.setPref({portrait: 'top-left', landscape: 'bottom-center', quick: ['go.home']});
    expect(seen.at(-1)).to.deep.include({portrait: 'top-left', landscape: 'bottom-center'});
    expect([stored('portrait'), stored('landscape'), stored('quick'), stored('hinted')]).to.deep.equal(['top-left', 'bottom-center', ['go.home'], true]);
    expect(sp.settings.cell('nook.portrait').getValue()).to.equal('top-left', 'the same value through the settings driver');
    await f.reset();
    expect(f.prefs).to.deep.include({portrait: 'auto', landscape: 'auto', quick: null, hinted: false, enabled: true});
    expect(seen.at(-1)).to.deep.include({portrait: 'auto', hinted: false});
    expect(localStorage.getItem(K('portrait'))).to.equal(null);
  });

  it('the person\'s quick items (a setting) replace the app\'s order; the editor in nook options changes them', async () => {
    sample();
    hinted();
    const f = mount({on: true});
    await frames(2);
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
    await sp.settings.set('nook.quick', ['go.home', 'fmt.bold']);
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.home', 'fmt.bold']);
    const s = await f.open('quick-items');
    const box = await until(() => document.querySelector('dialog[open] .x3nk-slots')) && document.querySelector('dialog[open] .x3nk-slots');
    const finish = [...document.querySelectorAll('dialog[open] form > button')].at(-1);
    expect(finish.textContent, 'live-saving: a quiet Done, not a primary Close').to.equal('Done');
    expect(finish.className).to.equal('x3-secondary');
    expect([...box.querySelectorAll('li span')].map(e => e.textContent)).to.deep.equal(['Home', 'Bold']);
    const order = () => sp.settings.cell('nook.quick').getValue()[''];
    box.querySelector('button[aria-label="Move Bold up"]').click();
    expect(order()).to.deep.equal(['fmt.bold', 'go.home']);
    expect(document.activeElement?.getAttribute('aria-label')).to.match(/Move Bold (up|down)/, 'focus stays on the moved item');
    const add = box.querySelector('select');
    add.value = 'go.search';
    add.dispatchEvent(new Event('change'));
    expect(order()).to.deep.equal(['fmt.bold', 'go.home', 'go.search']);
    s.close();
    await frames(1);
    expect(f.quick().map(x => x.name)).to.deep.equal(['fmt.bold', 'go.home', 'go.search'], 'the strip follows');
    await sp.settings.reset('nook.quick');
    expect(f.quick()[0].name).to.equal('go.search', 'back to the app\'s order');
  });

  it('the menu quick row mirrors the strip on touch (1 nearest the thumb) and arrows move along it as drawn', async () => {
    sample();
    hinted();
    const f = mount({on: true});
    await frames(2);
    await withTouch(() => f.open('menu'));
    await until(() => quickRow(f).length === 4);
    const x = b => b.getBoundingClientRect().left;
    const [one, two] = quickRow(f);
    expect(x(one)).to.be.greaterThan(x(two), 'right hand: slot 1 is rightmost, like the strip');
    f.close();
    await until(() => !menuOf(f).open);
    await f.open('menu');
    await until(() => menuOf(f).open);
    await frames(3); // the nook's own commands finish registering: the grid settles
    const bs = quickRow(f);
    expect(x(bs[0])).to.be.lessThan(x(bs[1]), 'keyboard: 1 is leftmost, like the hold strip');
    bs[0].focus();
    const key = k => f.root.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true}));
    key('ArrowRight');
    expect(f.root.activeElement).to.equal(bs[1]);
    key('End');
    expect(f.root.activeElement).to.equal(bs[3]);
    key('ArrowLeft');
    expect(f.root.activeElement).to.equal(bs[2]);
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
    expect((await sp.commands.invoke('nook.menu')).ok).to.equal(false);
    expect((await f.runQuick(0)).ok).to.equal(false);
    expect(sp.commands.get('nook.enabled').enabled).to.equal(true, 'nook.enabled stays reachable (app settings dialog)');
    d.close();
    expect(await until(() => !f.suspended)).to.equal(true);
    expect(handleOf(f).hidden).to.equal(false);
  });

  it('a frame inside a shadow root sees the modals of its own tree (it observes that root for layers)', async () => {
    sample();
    const host = document.createElement('div');
    document.body.append(host);
    made.push(host);
    const sr = host.attachShadow({mode: 'open'});
    const f = document.createElement('x3ui-nook-frame');
    f.setAttribute('app', 't');
    f.setAttribute('optional', '');
    f.innerHTML = '<main>app</main><dialog><button>in</button></dialog>';
    sr.append(f);
    await frames(2);
    expect(f.suspended).to.equal(false);
    f.querySelector('dialog').showModal();
    expect(await until(() => f.suspended)).to.equal(true, 'a modal in the frame\'s shadow tree suspends it');
    f.querySelector('dialog').close();
    expect(await until(() => !f.suspended)).to.equal(true);
  });

  it('a modal scope: the nook mounts inside the dialog with only that scope\'s items, and works there', async () => {
    sample();
    const f = mount({on: true});
    await frames(1);
    const d = document.createElement('dialog');
    d.innerHTML = '<p>Reader</p>';
    document.body.append(d);
    made.push(d);
    const size = cell(1);
    offs.push(nook.scope('reader', [
      {name: 'reader.size', kind: 'choice', label: 'Text size', icon: 'search', quick: 2, options: [{value: 1, label: 'S'}, {value: 2, label: 'L'}], value: size, run: v => size.setValue(v)},
      {name: 'reader.close', label: 'Close reader', icon: 'close', quick: 1, run: () => d.close()},
    ], {layer: d}));
    // closed: the scope's items belong to the dialog, so neither the strip nor the menu shows them
    expect(f.quick().map(s => s.name)).to.not.include.members(['reader.size', 'reader.close']);
    await f.open('menu');
    await until(() => rows(f).length);
    expect(rows(f).map(r => r.textContent).join(' ')).to.not.include('Close reader');
    f.close();
    d.showModal();
    await until(() => f.scoped);
    expect(f.suspended).to.equal(false);
    expect(f.scoped.name).to.equal('reader');
    expect(d.contains(f.root.host)).to.equal(true, 'mounted inside the modal: not inert');
    expect(handleOf(f).hidden).to.equal(false);
    expect(f.quick().map(s => s.name)).to.deep.equal(['reader.size', 'reader.close']);
    expect((await f.runQuick(0, {source: 'test'})).ok).to.equal(true, 'a two-option choice flips');
    expect(size.getValue()).to.equal(2);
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
    const off = nook.scope('recording', [{name: 'rec.stop', label: 'Stop', icon: 'close', quick: 1, run() {}}], {takeover: true});
    expect(f.quick().map(s => s.name)).to.deep.equal(['rec.stop']);
    off();
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
  });

  it('runQuick: unavailable says why and runs nothing; 3+ choices and ranges ask instead of running', async () => {
    const rate = cell(1);
    cmds([
      {name: 'p.rate', kind: 'choice', label: 'Speed', icon: 'speed', quick: 9, options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), value: rate, run: v => rate.setValue(v)},
      {name: 'p.off', label: 'Nope', icon: 'close', quick: 8, disabled: 'not now', run() { throw new Error('ran'); }},
    ]);
    const f = mount({on: true});
    await frames(1);
    const r = await f.runQuick(0);
    expect(r.expand?.name).to.equal('p.rate');
    expect(rate.getValue()).to.equal(1);
    expect((await f.runQuick(1)).why).to.equal('not now');
    expect(await until(() => toaster.region?.shadowRoot.textContent.includes('Nope: not now'))).to.equal(true);
  });

  it('turning the nook off mid-interaction aborts it: the release runs nothing', async () => {
    let ran = 0;
    cmds([{name: 'q.one', label: 'One', icon: 'home', quick: 1, run() { ran++; }}]);
    const f = mount({on: true});
    await frames(1);
    const ix = f.interaction();
    let aborted = false;
    ix.signal.addEventListener('abort', () => { aborted = true; });
    await sp.commands.invoke('nook.enabled', false); // e.g. a Settings switch under a second finger
    expect(aborted).to.equal(true);
    f.setPref({enabled: true});
    expect((await f.runQuick(0, {signal: ix.signal})).ok).to.equal(false);
    expect(ran).to.equal(0);
    const ok = f.interaction();
    expect((await f.runQuick(0, {signal: ok.signal})).ok).to.equal(true);
    expect(ran).to.equal(1);
  });

  it('a layer gets the handle element and can take the click; it is disposed on disconnect', async () => {
    const seen = [];
    let disposed = 0;
    const f = mount({on: true});
    await frames(2);
    f.use(() => ({
      handle(el) {
        const take = e => e.preventDefault();
        el.addEventListener('click', take, {capture: true});
        seen.push(el.className);
        return () => el.removeEventListener('click', take, {capture: true});
      },
      dispose() { disposed++; },
    }));
    expect(seen).to.deep.equal(['handle sp']);
    f.handle.click();
    await sleep(50);
    expect(menuOf(f)?.open ?? false).to.equal(false, 'the layer took the click');
    f.remove();
    expect(disposed).to.equal(1);
  });
});

describe('x3ui-nook-frame: keymap', () => {
  it('offers keyboard shortcuts once nook has a keymap driver and the app has bindings', async () => {
    nook.dispose();
    nook = installNook(ui, {commands: sp.commands, settings: sp.settings, toast: toaster, keymap: installKeymap(ui, {keys: sp.keys})});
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
    const f = mount({on: true});
    await frames(2);
    const cell = f.handle;
    const h = A.resolve('hints', {shape: 'row'});
    expect(h.id).to.equal('nook');
    expect(h.rect.x).to.be.closeTo(cell.getBoundingClientRect().left, 1);
    expect(A.resolve('status').id).to.equal(ui.env().compact ? 'nook' : 'viewport');
    f.setPref({enabled: false});
    expect(A.resolve('hints').id).to.equal('viewport');
  });

  it('disconnect leaves nothing behind: no frame, no commands, no anchors, no inset', async () => {
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    expect(inset()).to.equal('40px');
    expect(f.style.getPropertyValue('--x3-nook-inset-bottom-right')).to.contain('64px');
    f.remove();
    expect(nook.frame).to.equal(null);
    expect('nook' in ui).to.equal(false);
    for (const n of ['nook.menu', 'nook.options']) expect(sp.commands.has(n), n).to.equal(false);
    expect(sp.commands.has('nook.enabled'), 'a setting of the nook driver, not of the frame').to.equal(true);
    expect(A.ids('hints')).to.not.include('nook');
    expect(inset()).to.equal('');
    expect(f.style.getPropertyValue('--x3-nook-inset-bottom-right'), 'the footprint it set is gone').to.equal('');
    expect(f.root.host.isConnected).to.equal(false);
    // reconnecting brings it all back
    document.body.append(f);
    await frames(1);
    expect(nook.frame).to.equal(f);
    expect(sp.commands.has('nook.enabled')).to.equal(true);
    expect(A.ids('hints')).to.include('nook');
  });
});

describe('x3ui-nook-frame: desktop trial round 1 (P5.35)', () => {
  const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const press = key => (deep() ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {key, code: key, bubbles: true, cancelable: true, composed: true}));

  it('the handle has aria-expanded="false" from the start and true while the menu is open', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    const cell = f.handle;
    expect(cell.getAttribute('aria-expanded'), 'before any open').to.equal('false');
    expect(cell.getAttribute('aria-label')).to.equal('Nook');
    await f.open('menu');
    expect(cell.getAttribute('aria-expanded')).to.equal('true');
    f.close();
    await until(() => cell.getAttribute('aria-expanded') === 'false');
  });

  it('closing the menu by Escape or by picking a row returns focus to where it was: the nook if it had it, else the element Alt+M left', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const field = f.querySelector('#field'), h = handleOf(f);
    h.focus();
    await f.open('menu');
    expect(await until(() => menuOf(f).open && deep() !== h), 'focus moved into the menu').to.equal(true);
    press('Escape');
    expect(await until(() => !menuOf(f).open)).to.equal(true);
    expect(await until(() => f.root.activeElement === h), 'the nook button again').to.equal(true);
    // opened from elsewhere (Alt+M): focus goes back to that element
    field.focus();
    await f.open('menu');
    await until(() => menuOf(f).open);
    press('Escape');
    expect(await until(() => document.activeElement === field && !menuOf(f).open), 'the field it was in').to.equal(true);
    // a row picked: the same
    await f.open('menu');
    await until(() => menuOf(f).open && rows(f).length);
    rows(f).find(r => r.getAttribute('aria-label') === 'About').click();
    expect(await until(() => !menuOf(f).open)).to.equal(true);
    expect(await until(() => document.activeElement === field), 'after picking a row').to.equal(true);
  });

  it('a message about a quick item that is unavailable sits beside the nook on a wide screen too, and the anchor goes with it', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const plain = ui.env().compact ? 'nook' : 'viewport';
    expect(A.resolve('status').id, 'a plain toast: the default place').to.equal(plain);
    const i = f.quick().findIndex(s => s.name === 'fmt.clear');
    await f.runQuick(i, {source: 'menu'});
    expect(A.resolve('status').id, 'while the reason shows').to.equal('nook');
    expect(await until(() => [...document.querySelectorAll('x3ui-toasts')].some(t => t.matches(':popover-open')))).to.equal(true);
    const t = [...document.querySelectorAll('x3ui-toasts')].find(x => x.matches(':popover-open')), h = handleOf(f).getBoundingClientRect();
    await frames(3);
    const r = t.getBoundingClientRect();
    expect(r.bottom <= h.top + 4 && r.right <= innerWidth && r.left > innerWidth / 2, `above the nook: toast ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}, nook ${Math.round(h.left)},${Math.round(h.top)}`).to.equal(true);
    toaster.clear();
    expect(await until(() => A.resolve('status').id === plain)).to.equal(true);
  });

  it('the first-run hint is stored as shown only once it was seen: dismissed, or on screen for 2 s (a page that goes away at once shows it again)', async () => {
    const f = mount({on: true});
    expect(await until(() => hintOf(f)?.matches(':popover-open'))).to.equal(true);
    expect(stored('hinted')).to.not.equal(true);
    f.remove(); // the page goes away before it was seen
    const g = mount({on: true});
    expect(await until(() => hintOf(g)?.matches(':popover-open')), 'shown again').to.equal(true);
    await sleep(2100);
    expect(stored('hinted'), 'on screen for 2 s: seen').to.equal(true);
  }).timeout(6000);

  it('the panel and every nook surface use the system\'s button styles (the nook\'s root adopts the reset)', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const {present} = await import('../../src/compositions/nook/present.js');
    await present(f, {name: 't.panel', label: 'Panel', enabled: true, kind: 'do', params: [{id: 'a', label: 'Amount', type: 'range', min: 0, max: 10, default: 3}, {id: 'b', label: 'On', type: 'toggle', default: true}], run() {}}, {ui, input: 'touch-tap', at: {x: 300, y: 400}});
    const b = [...f.root.querySelectorAll('.nfp footer button')];
    expect(b.map(x => x.textContent)).to.deep.equal(['Cancel', 'Run']);
    for (const x of b) expect(getComputedStyle(x).borderTopStyle === 'outset' || getComputedStyle(x).borderTopWidth === '2px', 'no UA outset border').to.equal(false);
    f.root.querySelector('.nf').hidePopover();
    await present(f, {name: 't.pick', label: 'Pick', enabled: true, kind: 'choice', value: 1, options: [1, 2, 3].map(v => ({value: v, label: `N${v}`})), run() {}}, {ui, input: 'touch-tap', at: {x: 300, y: 400}});
    const nf = [...f.root.querySelectorAll('.nf')].find(x => !x.classList.contains('nfp')), cs = getComputedStyle(nf);
    expect(cs.boxShadow, 'one outline: the strip draws it, not the popover around it').to.equal('none');
    expect(cs.borderRadius).to.equal('0px');
    nf.hidePopover();
  });
});

describe('x3ui-nook-frame: guide and menu details for a mouse (P5.35)', () => {
  const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  it('the keyboard guide opens at its heading (not on Close) and says clicking is enough; running a practice item from the menu\'s quick row ticks its own step', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const g = await f.open('guide'), d = g.el;
    expect(await until(() => f.scoped?.name === 'guide')).to.equal(true);
    expect(d.scrollTop, 'at the top').to.equal(0);
    expect(deep(), 'focus on the heading, with the first step in view').to.equal(d.querySelector('h2'));
    expect(d.textContent).to.contain('With a mouse, clicking is enough');
    const step = [...d.querySelectorAll('li')].find(li => li.textContent.includes('Click an item in the menu'));
    expect(step, 'a step with a pointer path').to.not.equal(undefined);
    expect(step.hasAttribute('data-done')).to.equal(false);
    await f.open('menu');
    expect(await until(() => quickRow(f).length === 3)).to.equal(true);
    quickRow(f)[0].click(); // Star, from the quick row
    expect(await until(() => step.hasAttribute('data-done')), 'ticked by a click').to.equal(true);
    d.close();
  });

  it('forced colours: the shortcut chip in the highlighted row stays readable', async function () {
    cmds([{name: 'k.one', label: 'Alpha', icon: 'home', group: 'K', quick: 1, keys: ['S'], run() {}}]); hinted();
    const f = mount({on: true});
    await frames(2);
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      const m = await f.open('menu');
      menuOf(f).querySelector('.find').click(); // the shortcut chip is in the search's results
      await until(() => m.pick);
      m.pick.input.value = 'Alpha';
      m.pick.input.dispatchEvent(new Event('input'));
      expect(await until(() => found(f).some(r => r.getAttribute('aria-selected') === 'true' && r.querySelector('kbd')))).to.equal(true);
      const kbd = found(f).find(r => r.getAttribute('aria-selected') === 'true').querySelector('kbd'), cs = getComputedStyle(kbd);
      expect(ratio(cs.color, cs.backgroundColor), `${cs.color} on ${cs.backgroundColor}`).to.be.at.least(4.5);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });
});

describe('x3ui-nook-frame: touch round 3 + desktop round 2 (P5.37)', () => {
  const css = text => { const s = document.createElement('style'); s.textContent = text; document.head.append(s); return () => s.remove(); };

  it('ND2-P3: picking an unavailable item in the open menu shows its reason inside the menu, not in a message over it', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    expect(await until(() => quickRow(f).length > 0)).to.equal(true);
    const b = quickRow(f).find(x => x.getAttribute('aria-disabled') === 'true');
    expect(b, 'a dimmed quick item').to.not.equal(undefined);
    b.click();
    const why = menuOf(f).querySelector('.why');
    expect(await until(() => why.textContent.startsWith('Clear formatting: ')), 'the reason under the quick row').to.equal(true);
    expect([...document.querySelectorAll('x3ui-toasts')].some(t => t.matches(':popover-open')), 'no message over the menu').to.equal(false);
    f.close();
  });

  it('nt3-tab-3: a menu opened without a key shows no focus ring until a key is pressed', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    window.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerType: 'touch'}));
    await f.open('options');
    const m = optionsMenu(f);
    await until(() => m.open);
    const ov = f.root.host;
    expect(ov.hasAttribute('data-kb'), 'opened by a pointer').to.equal(false);
    const row = m.querySelector(':scope > button');
    row.focus();
    expect(getComputedStyle(row).outlineStyle, 'no ring on a row a finger opened').to.equal('none');
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    expect(ov.hasAttribute('data-kb'), 'a key').to.equal(true);
    f.close();
  });

  it('nd-a8: the guide\'s title is a heading style and its text keeps clear of the practice nook\'s side', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const g = await f.open('guide'), d = g.el;
    await until(() => f.scoped?.name === 'guide');
    const form = d.querySelector('form'), h = d.querySelector('h2'), body = getComputedStyle(d.querySelector('p'));
    expect(parseFloat(getComputedStyle(h).fontSize), 'larger than the body').to.be.above(parseFloat(body.fontSize));
    expect(parseInt(getComputedStyle(h).fontWeight, 10)).to.be.at.least(600);
    expect(form.dataset.pos).to.equal('bottom-right');
    expect(parseFloat(getComputedStyle(form).marginRight), 'room for the nook at the right').to.be.at.least(48);
    await f.setPosition('bottom-left');
    expect(await until(() => form.dataset.pos === 'bottom-left')).to.equal(true);
    expect(parseFloat(getComputedStyle(form).marginLeft)).to.be.at.least(48);
    d.close();
  });

  it('nd-a9: the sequence hints card has one border (the app\'s popover look is not drawn around it)', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    const {default: attach} = await import('../../src/compositions/nook/desktop.js'); // its sheet carries the rule
    const l = f.use(attach);
    try {
      const h = document.createElement('x3ui-key-hints');
      f.root.append(h);
      const cs = getComputedStyle(h);
      expect(cs.boxShadow, 'no shadow on the host').to.equal('none');
      expect(parseFloat(cs.paddingTop)).to.equal(0);
      h.remove();
    } finally { l.dispose(); }
  });
});

describe('x3ui-nook-frame: desktop trial round 3 (P5.38)', () => {
  const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
  const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const subOf = (m, label) => [...m.querySelectorAll(':scope > x3ui-menu')].find(x => x.getAttribute('label') === label);
  const rowOf = (m, label) => [...m.querySelectorAll(':scope > button')].find(b => b.textContent.trim() === label);
  const onRow = f => f.root.activeElement?.textContent.trim();

  it('R3-D3: the menu\'s quick row is one Tab stop; arrow keys move along it and the stop follows', async () => {
    hinted();
    const f = mount({on: true});
    sample();
    await frames(2);
    await f.open('menu');
    expect(await until(() => quickRow(f).length >= 3)).to.equal(true);
    const stops = () => quickRow(f).filter(b => b.tabIndex === 0);
    expect(stops()).to.have.length(1);
    expect(stops()[0]).to.equal(quickRow(f)[0]);
    quickRow(f)[0].focus();
    await sendKeys({press: 'ArrowRight'});
    expect(f.root.activeElement).to.equal(quickRow(f)[1]);
    expect(stops()).to.deep.equal([quickRow(f)[1]]);
  });

  it('ND3-P2 / R3-D2: the practice nook stays inside the guide dialog while the steps scroll', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    const g = await f.open('guide'), d = g.el;
    await until(() => f.scoped?.name === 'guide');
    d.style.maxBlockSize = '300px';
    await sleep(500); // the dialog's entrance has settled
    await frames(2);
    const form = d.querySelector('form'), h = () => handleOf(f).getBoundingClientRect(), box = () => d.getBoundingClientRect();
    expect(form.scrollHeight, 'there is something to scroll').to.be.above(form.clientHeight + 20);
    const before = h().top;
    form.scrollTop = form.scrollHeight;
    await frames(2);
    expect(h().top, 'it did not ride up with the steps').to.be.closeTo(before, 1);
    expect(h().top).to.be.at.least(box().top);
    d.close();
  });
});

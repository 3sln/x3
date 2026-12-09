// <x3ui-nook-frame> (P3.1, P5.47): opt-in states without remounting, the handle at the edge, the
// handle's geometry, the lazy menu and options, suspension under app modals and modal scopes,
// anchors, the interaction guard, and a clean disconnect. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {anchors} from '../../src/internal/anchors.js';
import {install as installNook} from '../../src/compositions/nook/index.js';

// nook's options are preferences: one localStorage key per preference, under the preferences driver's app ('app' here)
const K = (id, app = 'app') => `x3ui:v1:app:${app}:preferences:nook.${id}`;
const stored = id => JSON.parse(localStorage.getItem(K(id)));
const hinted = () => localStorage.setItem(K('hinted'), 'true');
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {commandSystem} from './command-system.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const sp = commandSystem(ui);
const toaster = installToast(ui);
let nook = installNook(ui, {commands: sp.commands, preferences: sp.preferences, toast: toaster});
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

function mount({app = 't', on = false, hand, hint} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', app);
  if (hint) f.setAttribute('hint', hint);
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
function prefs(list) { offs.push(sp.preferences.define(list)); }
const clearWhy = cell('nothing selected'); // a state cell the tests tick
const sample = () => {
  // Bold is a preference with `quick`: a nook item that keeps its toggle fast path
  prefs([{id: 'fmt.bold', type: 'toggle', label: 'Bold', icon: 'bold', group: 'Format', quick: 70, default: false}]);
  cmds([
    {name: 'go.home', label: 'Home', icon: 'home', group: 'Go to', quick: 50, run() {}},
    {name: 'go.search', label: 'Search books', icon: 'search', group: 'Go to', quick: 90, run() {}},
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
  it('is off by default: :state(off), no handle, nook.enabled a preference and off, nook.toggle offered, no inset', async () => {
    const f = mount();
    await frames(2);
    expect(states(f)).to.deep.equal(['off']);
    expect(handleOf(f).hidden).to.equal(true);
    expect(f.handle).to.equal(null);
    expect(nook.frame).to.equal(f);
    expect(sp.preferences.cell('nook.enabled').getValue()).to.equal(false);
    expect(sp.commands.has('nook.enabled'), 'a preference, not a command').to.equal(false);
    const s = sp.commands.get('nook.toggle');
    expect(s.label).to.equal('Turn the nook on', 'a plain command: its label follows the preference');
    expect('value' in s || 'kind' in s).to.equal(false);
    expect(inset()).to.equal('');
  });

  it('nook.toggle turns it on without remounting app content, stores per app and fires x3ui-nook-change', async () => {
    const f = mount();
    const main = f.querySelector('main'), field = f.querySelector('#field');
    field.value = 'typed';
    field.focus();
    const seen = [];
    f.addEventListener('x3ui-nook-change', e => seen.push(e.detail.mode));
    await sp.commands.invoke('nook.toggle');
    await frames(2);
    expect(states(f)).to.deep.equal(['on']);
    expect(f.querySelector('main')).to.equal(main);
    expect(field.value).to.equal('typed');
    expect(document.activeElement).to.equal(field, 'focus kept: nothing remounted');
    expect(handleOf(f).hidden).to.equal(false);
    expect(stored('enabled')).to.equal(true);
    expect(await until(() => sp.commands.get('nook.toggle').label === 'Turn the nook off')).to.equal(true);
    expect(seen).to.include('on');
    expect(inset()).to.equal('40px', 'a bottom handle reserves its visible half and some air');
    await sp.commands.invoke('nook.toggle');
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
    expect(stored('enabled')).to.equal(false, 'the stored preference wins over default="on"');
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
      const u = install(fr.contentDocument, {app: 'notes'}), n = installNook(u, {commands: commandSystem(u).commands, preferences: commandSystem(u).preferences});
      expect(u.app).to.equal('notes');
      expect(ui.app).to.equal('app', 'the default id');
      const f = fr.contentDocument.createElement('x3ui-nook-frame');
      fr.contentDocument.body.append(f);
      expect(f.app).to.equal('notes');
      f.setAttribute('app', 'other');
      expect(f.app).to.equal('other');
      f.setPref({enabled: true});
      expect(fr.contentWindow.localStorage.getItem(K('enabled', 'notes'))).to.equal('true', 'stored under the preferences driver\'s app');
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

  it('a command with params asks first (a step in the menu\'s field, from its default), then dispatches the payload; a toggle preference tile flips in place', async () => {
    const got = [];
    cmds([{name: 'p.sleep', label: 'Sleep timer', icon: 'timer', group: 'Player', params: [{id: 'minutes', label: 'Minutes', type: 'choice', default: 30,
      options: [15, 30, 45].map(v => ({value: v, label: `${v} min`}))}], run: p => got.push(p)}]);
    sample();
    const f = mount({on: true});
    await frames(2);
    await f.open('menu');
    await until(() => rows(f).length);
    const bold = rows(f).find(r => r.dataset.name === 'fmt.bold');
    expect(heads(f), 'the preference is a tile in its group').to.include('Format');
    expect(bold.getAttribute('aria-pressed')).to.equal('false');
    bold.click();
    expect(await until(() => bold.getAttribute('aria-pressed') === 'true')).to.equal(true);
    expect(sp.preferences.cell('fmt.bold').getValue(), 'its fast path sets the preference').to.equal(true);
    rows(f).find(r => r.dataset.name === 'p.sleep').click();
    expect(await until(() => found(f).length === 3), 'the param\'s options, in the menu\'s field').to.equal(true);
    expect(found(f).map(r => r.querySelector('.t').textContent)).to.deep.equal(['15 min', '30 min', '45 min']);
    expect(got, 'nothing runs before the answer').to.deep.equal([]);
    found(f)[2].click();
    expect(await until(() => got.length === 1)).to.equal(true);
    expect(got[0]).to.deep.equal({minutes: 45});
  });

  it('typing filters the menu', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    const m = await f.open('menu');
    expect(await until(() => m.pick?.input)).to.be.ok;
    m.pick.input.value = 'clear form';
    m.pick.input.dispatchEvent(new Event('input'));
    expect(await until(() => found(f).length === 1)).to.equal(true);
    expect(found(f)[0].textContent).to.contain('Clear formatting');
    expect(menuOf(f).hasAttribute('data-q'), 'the grid gives way to the results').to.equal(true);
  });

  it('right-click opens nook options (its own menu); Turn off turns it off', async () => {
    const f = mount({on: true});
    await frames(2);
    const r = handleOf(f).getBoundingClientRect();
    handleOf(f).dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: r.left, clientY: r.top}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    const items = () => [...optionsMenu(f).querySelectorAll('button')].map(b => b.textContent.trim());
    expect(items()).to.include.members(['Move nook', 'Turn the nook off', 'Reset nook for this app']);
    expect(items().includes('Side') || items().includes('Button'), 'no side or button choice any more').to.equal(false);
    expect(items().includes('Keyboard shortcuts'), 'only with a keymap driver').to.equal(false);
    handleOf(f).dispatchEvent(new KeyboardEvent('keydown', {key: 'F10', shiftKey: true, bubbles: true, composed: true, cancelable: true}));
    expect(await until(() => optionsMenu(f)?.open)).to.equal(true);
    [...optionsMenu(f).querySelectorAll(':scope > button')].find(b => b.textContent.trim() === 'Turn the nook off').click();
    expect(state(f, 'off')).to.equal(true);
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

describe('x3ui-nook-frame: first-run hint, preferences (P3.4)', () => {
  it('the first time the nook appears in an app: one calm hint beside it, stored as shown, gone on Got it, never again', async () => {
    const f = mount({on: true});
    expect(await until(() => hintOf(f)?.matches(':popover-open'), 300), 'off by default').to.equal(false);
    f.setAttribute('hint', 'auto');
    expect(await until(() => hintOf(f)?.matches(':popover-open'))).to.equal(true);
    expect(f.prefs.hinted).to.equal(false, 'not stored yet: a page that goes away at once shows it again');
    expect(hintOf(f).getAttribute('role')).to.equal('note');
    const labels = [...hintOf(f).querySelectorAll('button')].map(b => b.textContent);
    expect(labels).to.deep.equal(['Got it'], 'no side switch without touch');
    const h = handleOf(f).getBoundingClientRect(), r = hintOf(f).getBoundingClientRect();
    expect(r.bottom).to.be.at.most(h.top + 1, 'above the handle');
    hintOf(f).querySelector('button:last-child').click();
    expect(hintOf(f)).to.equal(null);
    expect(await until(() => f.prefs.hinted), 'stored once it has been seen and dismissed').to.equal(true);
    expect(stored('hinted')).to.equal(true);
    f.remove();
    const g = mount({on: true, hint: 'auto'});
    await frames(3);
    await sleep(50);
    expect(hintOf(g)).to.equal(null, 'never intrudes again');
  });

  it('the hint waits for the nook to appear, goes when a nook surface opens, and on touch mirrors the spot in one tap', async () => {
    await withTouch(async () => {
      const f = mount({hint: 'auto'});
      await frames(2);
      await sleep(30);
      expect(hintOf(f)).to.equal(null, 'off: no hint');
      await sp.preferences.set('nook.enabled', true);
      expect(await until(() => hintOf(f))).to.equal(true);
      const side = [...hintOf(f).querySelectorAll('button')].find(b => b.textContent === 'Move to left side');
      expect(side, 'a one-tap side switch on touch').to.not.equal(undefined);
      side.click();
      expect(await until(() => f.position === 'bottom-left'), 'mirrored to the other side').to.equal(true);
      expect(await until(() => side.textContent === 'Move to right side')).to.equal(true);
      await f.open('menu');
      expect(hintOf(f)).to.equal(null, 'any surface opening dismisses it');
    });
  });

  it('preferences are nook.* preferences: setPref writes them, every write tells the layers, reset puts them all back', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    const seen = [];
    f.addEventListener('x3ui-nook-change', e => seen.push(e.detail.prefs));
    await f.setPref({portrait: 'top-left', landscape: 'bottom-center', quick: ['go.home']});
    expect(seen.at(-1)).to.deep.include({portrait: 'top-left', landscape: 'bottom-center'});
    expect([stored('portrait'), stored('landscape'), stored('quick'), stored('hinted')]).to.deep.equal(['top-left', 'bottom-center', ['go.home'], true]);
    expect(sp.preferences.cell('nook.portrait').getValue()).to.equal('top-left', 'the same value through the preferences driver');
    await f.reset();
    expect(f.prefs).to.deep.include({portrait: 'auto', landscape: 'auto', quick: null, hinted: false, enabled: true});
    expect(seen.at(-1)).to.deep.include({portrait: 'auto', hinted: false});
    expect(localStorage.getItem(K('portrait'))).to.equal(null);
  });

  it('the person\'s quick items (a preference) replace the app\'s order; the editor in nook options changes them', async () => {
    sample();
    hinted();
    const f = mount({on: true});
    await frames(2);
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
    await sp.preferences.set('nook.quick', ['go.home', 'fmt.bold']);
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.home', 'fmt.bold']);
    const s = await f.open('quick-items');
    const box = await until(() => document.querySelector('dialog[open] .x3nk-slots')) && document.querySelector('dialog[open] .x3nk-slots');
    const finish = [...document.querySelectorAll('dialog[open] form > button')].at(-1);
    expect(finish.textContent, 'live-saving: a quiet Done, not a primary Close').to.equal('Done');
    expect(finish.className).to.equal('x3-secondary');
    expect([...box.querySelectorAll('li span')].map(e => e.textContent)).to.deep.equal(['Home', 'Bold']);
    const order = () => sp.preferences.cell('nook.quick').getValue()[''];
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
    await sp.preferences.reset('nook.quick');
    expect(f.quick()[0].name).to.equal('go.search', 'back to the app\'s order');
  });

  it('the menu quick row reads in order on touch too (slot 1 first, like the groups) and arrows move along it as drawn', async () => {
    sample();
    hinted();
    localStorage.setItem(K('view'), '"grid"'); // the quick row as drawn in the grid
    const f = mount({on: true});
    await frames(2);
    await withTouch(() => f.open('menu'));
    await until(() => quickRow(f).length === 4);
    const x = b => b.getBoundingClientRect().left;
    const [one, two] = quickRow(f);
    expect(x(one)).to.be.lessThan(x(two), 'right hand: slot 1 is first in reading order');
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
  it('under a plain dialog.showModal() the nook sits under the scrim, inert, in its own spot: menu closed, anchors skip it, commands refused', async () => {
    sample();
    const f = mount({on: true});
    await frames(2);
    const before = handleOf(f).getBoundingClientRect(), spot = f.position, was = inset();
    await f.open('menu');
    expect(A.resolve('hints').id).to.equal('nook');
    const d = document.createElement('dialog');
    d.innerHTML = '<button>in</button>';
    document.body.append(d);
    made.push(d);
    d.showModal();
    expect(await until(() => f.suspended)).to.equal(true);
    await frames(2);
    expect(handleOf(f).hidden, 'still there').to.equal(false);
    const now = handleOf(f).getBoundingClientRect();
    expect([now.left, now.top, now.width, now.height], 'in its spot, not moved or re-hosted').to.deep.equal([before.left, before.top, before.width, before.height]);
    expect(f.shadowRoot.contains(f.root.host), 'not re-hosted into the dialog').to.equal(true);
    expect(d.contains(f.root.host)).to.equal(false);
    expect(f.root.host.inert, 'inert').to.equal(true);
    // behind the scrim: a point on the handle hits the dialog's backdrop, never the nook
    const x = Math.min(window.innerWidth - 2, Math.max(2, now.left + now.width / 2)), y = Math.min(window.innerHeight - 2, Math.max(2, now.top + now.height / 2));
    const top = document.elementFromPoint(x, y);
    expect(top === d || d.contains(top), 'the scrim is over it').to.equal(true);
    expect(f.position).to.equal(spot);
    expect(inset(), 'the bars keep their padding').to.equal(was);
    expect(menuOf(f).open).to.equal(false);
    expect(A.resolve('hints').id).to.equal('viewport');
    expect(A.resolve('status').id).to.equal('viewport');
    expect((await sp.commands.invoke('nook.menu')).ok).to.equal(false);
    expect((await f.runQuick(0)).ok).to.equal(false);
    expect(sp.commands.get('nook.toggle').enabled).to.equal(true, 'nook.toggle stays reachable (overLayers: an app preferences dialog)');
    d.close();
    expect(await until(() => !f.suspended)).to.equal(true);
    await frames(2);
    expect(f.root.host.inert).to.equal(false);
    const after = handleOf(f).getBoundingClientRect();
    expect([after.left, after.top], 'unchanged after it closes').to.deep.equal([before.left, before.top]);
    expect(handleOf(f).hidden).to.equal(false);
  });

  it('a sheet (a modal x3ui dialog) and a popover: the sheet puts the nook under its scrim, a popover or toast leaves it live', async () => {
    const f = mount({on: true});
    await frames(2);
    const p = document.createElement('div');
    p.setAttribute('popover', 'manual');
    document.body.append(p);
    made.push(p);
    p.showPopover();
    await frames(2);
    expect(f.suspended, 'a popover does not suspend').to.equal(false);
    expect(f.root.host.inert).to.equal(false);
    p.hidePopover();
    const d = document.createElement('dialog');
    d.innerHTML = '<p>sheet</p>';
    document.body.append(d);
    made.push(d);
    const shown = ui.dialog(d).show({presentation: 'sheet'});
    expect(await until(() => f.suspended)).to.equal(true);
    expect(handleOf(f).hidden).to.equal(false);
    expect(f.root.host.inert).to.equal(true);
    d.close('');
    await shown;
    expect(await until(() => !f.suspended)).to.equal(true);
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

  it('a takeover scope is the whole strip while it lives', async () => {
    sample();
    const f = mount({on: true});
    await frames(1);
    const off = nook.scope('recording', [{name: 'rec.stop', label: 'Stop', icon: 'close', quick: 1, run() {}}], {takeover: true});
    expect(f.quick().map(s => s.name)).to.deep.equal(['rec.stop']);
    off();
    expect(f.quick().map(s => s.name)).to.deep.equal(['go.search', 'fmt.bold', 'fmt.clear', 'go.home']);
  });

  it('runQuick: unavailable says why and runs nothing; a 3+ choice preference and a command with params ask instead of running', async () => {
    const ran = [];
    prefs([{id: 'p.rate', type: 'choice', label: 'Speed', icon: 'speed', quick: 9, options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), default: 1}]);
    cmds([
      {name: 'p.sleep', label: 'Sleep', icon: 'timer', quick: 8.5, params: [{id: 'minutes', type: 'choice', options: [15, 30].map(v => ({value: v, label: `${v} min`})), default: 15}], run: v => ran.push(v)},
      {name: 'p.off', label: 'Nope', icon: 'close', quick: 8, disabled: 'not now', run() { throw new Error('ran'); }},
    ]);
    const f = mount({on: true});
    await frames(1);
    const r = await f.runQuick(0);
    expect(r.expand?.name).to.equal('p.rate');
    expect(r.expand.pref, 'the item carries its preference field').to.equal(sp.preferences.field('p.rate'));
    expect(sp.preferences.cell('p.rate').getValue()).to.equal(1);
    expect((await f.runQuick(1)).expand?.name, 'a command with params asks').to.equal('p.sleep');
    expect(ran).to.deep.equal([]);
    expect((await f.runQuick(2)).why).to.equal('not now');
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
    await sp.preferences.set('nook.enabled', false); // e.g. a Preferences switch under a second finger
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
    nook = installNook(ui, {commands: sp.commands, preferences: sp.preferences, toast: toaster, keymap: installKeymap(ui, {bindings: sp.bindings})});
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
    expect(sp.commands.has('nook.toggle'), 'a command of the nook driver, not of the frame').to.equal(true);
    expect(A.ids('hints')).to.not.include('nook');
    expect(inset()).to.equal('');
    expect(f.style.getPropertyValue('--x3-nook-inset-bottom-right'), 'the footprint it set is gone').to.equal('');
    expect(f.root.host.isConnected).to.equal(false);
    // reconnecting brings it all back
    document.body.append(f);
    await frames(1);
    expect(nook.frame).to.equal(f);
    expect(sp.commands.has('nook.toggle')).to.equal(true);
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
    const f = mount({on: true, hint: 'auto'});
    expect(await until(() => hintOf(f)?.matches(':popover-open'))).to.equal(true);
    expect(stored('hinted')).to.not.equal(true);
    f.remove(); // the page goes away before it was seen
    const g = mount({on: true, hint: 'auto'});
    expect(await until(() => hintOf(g)?.matches(':popover-open')), 'shown again').to.equal(true);
    await sleep(2100);
    expect(stored('hinted'), 'on screen for 2 s: seen').to.equal(true);
  }).timeout(6000);

  it('the panel and every nook surface use the system\'s button styles (the nook\'s root adopts the reset)', async () => {
    sample(); hinted();
    const f = mount({on: true});
    await frames(2);
    const {present} = await import('../../src/compositions/nook/present.js');
    await present(f, {name: 't.panel', label: 'Panel', enabled: true, params: [{id: 'a', label: 'Amount', type: 'range', min: 0, max: 10, default: 3}, {id: 'b', label: 'On', type: 'toggle', default: true}], run() {}}, {ui, input: 'touch-tap', at: {x: 300, y: 400}});
    const b = [...f.root.querySelectorAll('.nfp footer button')];
    expect(b.map(x => x.textContent)).to.deep.equal(['Cancel', 'Run']);
    for (const x of b) expect(getComputedStyle(x).borderTopStyle === 'outset' || getComputedStyle(x).borderTopWidth === '2px', 'no UA outset border').to.equal(false);
    f.root.querySelector('.nf').hidePopover();
    await present(f, {name: 't.pick', label: 'Pick', enabled: true, params: [{id: 'n', type: 'choice', options: [1, 2, 3].map(v => ({value: v, label: `N${v}`})), default: 1}]}, {ui, input: 'touch-tap', at: {x: 300, y: 400}});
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

  it('forced colours: the shortcut chip in the highlighted row stays readable', async function () {
    cmds([{name: 'k.one', label: 'Alpha', icon: 'home', group: 'K', quick: 1, keys: ['S'], run() {}}]); hinted();
    const f = mount({on: true});
    await frames(2);
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      const m = await f.open('menu');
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

  it('nt3-tab-3: a menu opened without a key shows no focus ring; one opened after a key does', async () => {
    hinted();
    const f = mount({on: true});
    await frames(2);
    window.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerType: 'touch'}));
    await f.open('options');
    const m = optionsMenu(f);
    await until(() => m.open);
    const row = m.querySelector(':scope > button');
    expect(await until(() => f.root.activeElement === row), 'the first row has focus').to.equal(true);
    expect(row.matches(':focus-visible'), 'no ring on a row a finger opened').to.equal(false);
    f.close();
    await until(() => !m.isConnected);
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    await f.open('options');
    const m2 = optionsMenu(f);
    await until(() => m2.open && f.root.activeElement === m2.querySelector(':scope > button'));
    expect(m2.querySelector(':scope > button').matches(':focus-visible'), 'a key: the row rings').to.equal(true);
    f.close();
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
    localStorage.setItem(K('view'), '"grid"'); // the quick row as drawn in the grid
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

});

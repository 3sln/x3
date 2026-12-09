// The nook tour (P5.62b, @3sln/ui/nook/tutorial): opt-in only, how it starts (auto, offer, off), shown once, replay, Skip and Escape,
// per-medium steps, interactive advance by doing what a step teaches, app steps that point at a command's tile, nothing under a
// modal, names and focus, keys from the live keymap. Every test runs in its own iframe (own window, ui, nook and storage keys).
// Chromium: touch steps with real CDP touch; Firefox: a real mouse on the same handle.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {overlay} from '../../src/internal/overlay.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import attach from '../../src/compositions/nook/mobile.js';
import {tutorial, medium} from '../../src/compositions/nook/tutorial.js';
import {commandSystem} from './command-system.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 4000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};

const iframes = [];
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0}).catch(() => {});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const r of iframes.splice(0)) {
    const doc = r.fr.contentDocument;
    for (const d of doc?.querySelectorAll('dialog[open]') ?? []) d.close();
    doc?.querySelector('x3ui-nook-frame')?.remove();
    for (const d of r.drivers) d.dispose();
    doc && install(doc).dispose();
    await sleep(20);
    r.fr.remove();
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:') || k.startsWith('nook:')) localStorage.removeItem(k);
});

const ran = [];
let uid = 0;
/**
 * An iframe with a nook frame. `attrs`: attributes of the frame (`tutorial`, `swipe-zone`...); `kind`: the tutorial's medium;
 * `steps`: the tutorial's `steps` option; `plain`: no tutorial driver at all; `cmds`: commands to register.
 */
async function rig({attrs = {}, kind = 'desktop', steps, plain = false, cmds = [], touchLayer = false, keep = false} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;background:white';
  fr.srcdoc = '<!doctype html><html><head></head><body></body></html>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const win = fr.contentWindow, doc = fr.contentDocument;
  Object.defineProperty(win.navigator, 'platform', {get: () => 'Win32', configurable: true});
  const app = `tut${uid++}`, ui = install(doc, {app}), sp = commandSystem(ui), keymap = installKeymap(ui, {bindings: sp.bindings});
  const tut = plain ? undefined : tutorial({medium: () => kind, steps});
  const nook = installNook(ui, {commands: sp.commands, preferences: sp.preferences, keymap, tutorial: tut});
  const rec = {fr, drivers: [nook, keymap, sp.commands, sp.bindings, sp.flags]};
  iframes.push(rec);
  sp.commands.register([
    {name: 't.play', label: 'Play', icon: 'play', group: 'Playback', quick: 90, run: () => ran.push('play')},
    {name: 't.back', label: 'Back 10 s', icon: 'back', group: 'Playback', quick: 80, run: () => ran.push('back')},
    {name: 't.sleep', label: 'Sleep timer', icon: 'timer', group: 'Playback', run: () => ran.push('sleep')},
    {name: 't.dark', label: 'Dark', icon: 'dark', group: 'Display', run: () => ran.push('dark')},
    ...cmds,
  ]);
  const attrText = Object.entries({app, optional: '', hand: 'right', ...attrs}).map(([k, v]) => (v === null ? '' : ` ${k}="${v}"`)).join('');
  doc.body.innerHTML = `<x3ui-nook-frame${attrText}><main style="block-size:100vh"><button id="app" type="button">App</button></main></x3ui-nook-frame>`;
  const f = doc.querySelector('x3ui-nook-frame');
  await until(() => f.handle);
  if (touchLayer) { const l = f.use(attach); rec.drivers.push({dispose: () => l.dispose()}); await sleep(700); } // the touch layer swallows a click in the first 600 ms of a window's life (its `swallow` starts at 0 and `now()` is the window's clock)
  const host = () => overlay(ui).element?.querySelector('[data-x3-tour]');
  const q = s => host()?.shadowRoot?.querySelector(s);
  return {
    fr, win, doc, ui, sp, nook, f, keymap, tut, host, q,
    callout: () => q('.x3tour-callout'),
    title: () => (q('[part=title]')?.hidden ? '' : q('[part=title]')?.textContent ?? ''),
    showing: () => !!q('.x3tour-callout') && !q('.x3tour-callout').hidden,
    banner: () => f.root.querySelector('.tut'),
    hint: () => f.root.querySelector('.hint'),
    menu: () => f.root.querySelector('x3ui-popover.menu'),
    click: part => q(`[part=${part}]`).click(),
    key: (init, type = 'keydown') => { const e = new win.KeyboardEvent(type, {bubbles: true, cancelable: true, composed: true, ...init}); doc.dispatchEvent(e); return e; },
    topAt: (x, y) => { let e = doc.elementFromPoint(x, y); while (e?.shadowRoot) { const i = e.shadowRoot.elementFromPoint(x, y); if (!i || i === e) break; e = i; } return e; },
  };
}
const centre = e => { const r = e.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
const toured = f => !!f.prefs.toured;
beforeEach(() => { ran.length = 0; });
// the first touch tap on a freshly loaded page can be dropped (see nook-mobile.test.js): warm real input up once
before(async () => {
  await input('down', 5, 5);
  await input('up', 5, 5);
  await sleep(400);
});

describe('nook tour: optional, and how it starts', function () {
  this.timeout(30000);
  it('is nothing without the tutorial option: no tour, no menu item, the plain first-run hint still shows', async () => {
    const r = await rig({plain: true, attrs: {tutorial: 'auto'}});
    expect(r.f.tutorial).to.equal('off');
    expect(await r.f.tour()).to.equal('unavailable');
    expect(await until(() => r.hint())).to.equal(true, 'the hint shows');
    r.f.open('options');
    await until(() => r.f.root.querySelector('x3ui-menu')?.open);
    expect(r.f.root.querySelector('x3ui-menu').textContent).to.not.include('Show the tour');
    await sleep(1200);
    expect(r.showing()).to.equal(false);
  });

  it('an app that hands it over but sets no attribute never starts it by itself, and replays it from the options and frame.tour()', async () => {
    const r = await rig();
    expect(r.f.tutorial).to.equal('off');
    await sleep(1400);
    expect(r.showing(), 'nothing starts by itself').to.equal(false);
    expect(r.banner()).to.equal(null);
    expect(await until(() => r.hint())).to.equal(true, 'the plain first-run hint is untouched');
    r.f.open('options');
    await until(() => r.f.root.querySelector('x3ui-menu')?.open);
    const item = [...r.f.root.querySelectorAll('x3ui-menu button')].find(b => b.textContent.includes('Show the tour'));
    expect(item, 'nook options offers the tour').to.not.equal(undefined);
    item.click();
    expect(await until(r.showing)).to.equal(true);
    expect(r.title()).to.equal('Open the menu');
    r.click('skip');
    expect(await until(() => !r.showing())).to.equal(true);
    const again = r.f.tour();
    expect(await until(r.showing), 'frame.tour() replays it after it was seen').to.equal(true);
    r.click('skip');
    expect(await again).to.equal('skipped');
  });

  it('auto starts by itself once the app is settled, and is shown once per app (Skip counts)', async () => {
    const r = await rig({attrs: {tutorial: 'auto'}});
    expect(r.f.tutorial).to.equal('auto');
    expect(r.hint(), 'it replaces the plain hint').to.equal(null);
    expect(await until(r.showing, 6000), 'starts by itself').to.equal(true);
    expect(r.title()).to.equal('Open the menu');
    expect(r.callout().getAttribute('role')).to.equal('dialog');
    r.click('skip');
    expect(await until(() => !r.showing())).to.equal(true);
    expect(toured(r.f)).to.equal(true, 'remembered for this app');
    expect(r.f.prefs.hinted, 'the plain hint is not owed afterwards').to.equal(true);
    r.f.remove();
    r.doc.body.append(r.f);
    await until(() => r.f.handle);
    await sleep(1500);
    expect(r.showing(), 'not again').to.equal(false);
    await r.f.reset();
    expect(toured(r.f), 'Reset nook for this app brings it back').to.equal(false);
    expect(await until(r.showing, 6000)).to.equal(true);
  });

  it('offer shows a banner beside the handle; "Not now" counts as seen, "Show me" starts the tour', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(r.banner, 6000)).to.equal(true);
    expect(r.hint()).to.equal(null);
    const b = r.banner().getBoundingClientRect(), vw = r.win.innerWidth, vh = r.win.innerHeight;
    expect(b.left >= 0 && b.right <= vw && b.top >= 0 && b.bottom <= vh, 'inside the viewport').to.equal(true);
    const [no, yes] = r.banner().querySelectorAll('button');
    expect([no.textContent, yes.textContent]).to.deep.equal(['Not now', 'Show me']);
    no.click();
    expect(r.banner()).to.equal(null);
    expect(toured(r.f)).to.equal(true);
    expect(r.showing()).to.equal(false);

    const s = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(s.banner, 6000)).to.equal(true);
    s.banner().querySelectorAll('button')[1].click();
    expect(await until(s.showing)).to.equal(true);
    expect(s.banner()).to.equal(null);
  });

  it('does not start under a modal, and starts when it closes', async () => {
    const r = await rig({attrs: {tutorial: 'auto'}});
    r.f.remove(); // start again with a modal in place
    const d = r.doc.createElement('dialog');
    d.innerHTML = '<p>An app dialog</p><button>OK</button>';
    r.doc.body.append(d);
    d.showModal();
    r.doc.body.append(r.f);
    await sleep(2200);
    expect(r.showing(), 'nothing under a modal').to.equal(false);
    d.close();
    expect(await until(r.showing, 8000)).to.equal(true);
  });
});

describe('nook tour: the steps', function () {
  this.timeout(30000);
  it('desktop: the shortcuts come from the live keymap, and doing what a step teaches advances it', async () => {
    const r = await rig();
    r.keymap.remap('nook.menu', 'Alt+J');
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    const body = () => r.q('[part=body]').textContent;
    expect(body(), 'the text follows the remap').to.match(/Alt\+J/);
    r.click('skip');
    await until(() => !r.showing());
    r.keymap.remap('nook.menu', 'Alt+M');
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    expect(body()).to.match(/Alt\+M/);
    // a click on the handle, through the hole, opens the menu and the step moves on
    const c = centre(r.f.handle.firstElementChild);
    expect(r.topAt(c.x, c.y).getRootNode(), 'the handle is in a hole: the press lands on the nook, not the tour').to.not.equal(r.host().shadowRoot);
    r.f.handle.click();
    expect(await until(() => r.title() === 'Around the menu')).to.equal(true);
    expect(r.menu().open, 'the menu stays open for it').to.equal(true);
    r.click('next');
    expect(await until(() => r.title() === 'Quick items')).to.equal(true);
    expect(r.menu().open, 'closed for a step that is not about it').to.equal(false);
    // only the keys the step teaches reach the app
    const stray = r.key({key: 'm', code: 'KeyM', altKey: false});
    expect(stray.defaultPrevented, 'other keys are held back').to.equal(true);
    r.key({key: 'ArrowRight', code: 'ArrowRight', altKey: true});
    expect(await until(() => r.f.root.querySelector('.kn:popover-open')), 'Alt+Arrow opened the list').to.not.equal(false);
    await sleep(300);
    expect(r.title(), 'and the step stays: the list is there to try').to.equal('Quick items');
    expect(r.f.root.querySelector('.kn:popover-open')).to.not.equal(null);
    expect(r.key({key: 'ArrowRight', code: 'ArrowRight'}).defaultPrevented, 'its own keys reach it').to.equal(true);
    r.click('next');
    expect(await until(() => r.title() === 'Groups')).to.equal(true);
    expect(r.f.root.querySelector('.kn:popover-open'), 'closed when the step moves on').to.equal(null);
    r.key({key: 'ArrowUp', code: 'ArrowUp', altKey: true});
    expect(await until(() => r.f.root.querySelector('.kn:popover-open'))).to.not.equal(null);
    await sleep(300);
    expect(r.title()).to.equal('Groups');
    expect(r.q('[part=body]').textContent, 'it names the arrow that opens a group here (the nook is at the bottom right)').to.match(/←/);
    r.click('next');
    expect(await until(() => r.title() === 'Numbered quick items')).to.equal(true);
    expect(r.f.root.querySelector('.kn'), 'the lists are closed when the step moves on').to.equal(null);
    r.click('next');
    expect(await until(() => r.title() === 'Find anything')).to.equal(true);
    r.click('next');
    expect(await until(() => r.title() === 'Move the nook')).to.equal(true);
    expect(r.q('[part=next]').textContent).to.equal('Done');
    r.click('next');
    expect(await until(() => !r.showing())).to.equal(true);
    expect(toured(r.f)).to.equal(true);
  });

  it('Escape skips: it is remembered, and the nook\'s surfaces close', async () => {
    const r = await rig();
    const done = r.f.tour();
    await until(r.showing);
    r.f.handle.click();
    await until(() => r.title() === 'Around the menu');
    r.key({key: 'Escape', code: 'Escape'});
    expect(await done).to.equal('skipped');
    expect(toured(r.f)).to.equal(true);
    expect(await until(() => !r.menu()?.open)).to.equal(true);
  });

  it('the last step waits for the nook to be moved, and finishes the tour when it is', async () => {
    const r = await rig();
    const done = r.f.tour('move');
    await until(r.showing);
    expect(r.title()).to.equal('Move the nook');
    await r.f.setPosition(r.f.spots.find(s => s !== r.f.position));
    expect(await done).to.equal('done');
    expect(toured(r.f)).to.equal(true);
  });

  it('each step is a labelled dialog and focus is in it', async () => {
    const r = await rig();
    r.f.tour();
    await until(r.showing);
    const c = r.callout(), t = r.q('[part=title]');
    expect(c.getAttribute('aria-labelledby')).to.equal(t.id);
    expect(t.textContent).to.equal('Open the menu');
    expect(c.getRootNode().activeElement, 'focus is in the callout').to.equal(c);
    expect(r.q('[part=count]').textContent).to.match(/Step 1 of 7/);
    expect(c.getAttribute('aria-describedby')).to.include(r.q('[part=body]').id);
  });

  it('the medium decides the steps, by input capability: touch gets the swipes, desktop the shortcuts', async () => {
    const t = await rig({kind: 'touch'});
    expect(t.nook.drivers.tutorial.steps(t.f).map(s => s.id)).to.deep.equal(['tap', 'menu', 'across', 'down', 'diagonal', 'move']);
    const d = await rig({kind: 'desktop'});
    expect(d.nook.drivers.tutorial.steps(d.f).map(s => s.id)).to.deep.equal(['tap', 'menu', 'across', 'down', 'digits', 'find', 'move']);
    expect(medium({env: () => ({touch: true})}), 'one function chooses').to.equal('touch');
    expect(medium({env: () => ({touch: false})})).to.equal('desktop');
    t.f.tour();
    await until(t.showing);
    expect(t.title()).to.equal('Tap the nook');
    expect(t.q('[part=count]').textContent).to.match(/Step 1 of 6/);
  });

  it('touch: doing the gesture advances the step (tap, then a swipe across), with Next always there', async () => {
    const r = await rig({kind: 'touch', touchLayer: true});
    await r.f.setPref({hinted: true});
    r.f.tour();
    await until(r.showing);
    expect(r.title()).to.equal('Tap the nook');
    expect(r.q('[part=next]').hidden, 'Next is available').to.equal(false);
    expect(r.q('.x3tour-finger'), 'a finger shows only on a gesture step').to.equal(null);
    const m = centre(r.f.handle.firstElementChild);
    await input('down', m.x, m.y);
    await input('up', m.x, m.y);
    expect(await until(() => r.title() === 'The menu'), 'a tap opened the menu and the step moved on ').to.equal(true);
    r.click('next');
    expect(await until(() => r.title() === 'Swipe across')).to.equal(true);
    expect(r.menu().open).to.equal(false);
    await until(() => r.q('.x3tour-finger'));
    expect(r.q('.x3tour-finger'), 'the finger path loops').to.not.equal(null);
    // swipe across for real: from the handle's mark toward the middle, along the edge, then let go
    const p = centre(r.f.handle.firstElementChild);
    const btn = r.doc.getElementById('app');
    btn.style.cssText = 'position:fixed;left:20px;top:20px;width:80px;height:40px';
    let clicks = 0;
    btn.addEventListener('click', () => clicks++);
    await executeServerCommand('mouse', {type: 'click', x: 60, y: 40});
    expect(clicks, 'the tour blocks the app outside the hole').to.equal(0);
    await input('down', p.x, p.y);
    for (let i = 1; i <= 8; i++) await input('move', p.x - i * 14, p.y);
    expect(r.f.trace, 'the nook is asked for its swipe trace while the step waits').to.equal(true);
    await input('up', p.x - 8 * 14, p.y);
    expect(await until(() => r.title() === 'Swipe up or down'), 'the swipe advanced it').to.equal(true);
    // straight up, toward the middle: the groups
    await sleep(300);
    await input('down', p.x, p.y);
    for (let i = 1; i <= 8; i++) await input('move', p.x, p.y - i * 14);
    await input('up', p.x, p.y - 8 * 14);
    expect(await until(() => r.title() === 'Swipe diagonally'), 'the vertical swipe advanced it').to.equal(true);
    await sleep(400);
    expect(r.title(), 'the menu a release on a group opened does not advance the diagonal step').to.equal('Swipe diagonally');
    expect(r.menu()?.open ?? false, 'and it is shut again').to.equal(false);
    await input('down', p.x, p.y);
    for (let i = 1; i <= 8; i++) await input('move', p.x - i * 12, p.y - i * 12);
    await input('up', p.x - 8 * 12, p.y - 8 * 12);
    expect(await until(() => r.title() === 'Move the nook'), 'the diagonal swipe advanced it').to.equal(true);
    expect(r.f.trace, 'the trace is switched off again when the swipe steps are left').to.equal(undefined);
  });
});

describe('nook tour: app steps', function () {
  this.timeout(30000);
  const sleepStep = {id: 'sleep', target: {command: 't.sleep'}, title: 'Sleep timer lives here', body: 'Set it once and forget it.'};

  it('a step can point at a command\'s tile: the menu opens, the tile is spotlit, and pressing it does nothing', async () => {
    const r = await rig({steps: (defs) => [sleepStep, ...defs]});
    expect(r.nook.drivers.tutorial.steps(r.f).map(s => s.id)[0]).to.equal('sleep');
    r.f.tour('sleep');
    expect(await until(r.showing)).to.equal(true);
    expect(r.title()).to.equal('Sleep timer lives here');
    expect(r.menu().open, 'the tour opened the menu').to.equal(true);
    const tile = r.menu().querySelector('.tile[data-name="t.sleep"]'), c = centre(tile);
    await frames(3);
    const top = r.topAt(c.x, c.y);
    expect(top.getAttribute?.('part'), 'the tile is in a spotlight').to.equal('hole');
    const ring = r.q('.x3tour-hole').getBoundingClientRect(), tr = tile.getBoundingClientRect();
    expect(ring.left <= tr.left && ring.right >= tr.right && ring.top <= tr.top && ring.bottom >= tr.bottom, 'the hole holds the tile').to.equal(true);
    await executeServerCommand('mouse', {type: 'click', ...c});
    expect(ran, 'looking, not pressing').to.not.include('sleep');
    expect(r.menu().open, 'the menu stays open under the tour').to.equal(true);
    r.click('next');
    expect(await until(() => r.title() === 'Open the menu')).to.equal(true);
  });

  it('app steps are appended after the built-in ones, added with add(), and may point at a group or a quick slot', async () => {
    const r = await rig({steps: [{id: 'grp', target: {group: 'Display'}, title: 'Display', body: 'Looks.'}, {id: 'q1', target: {quick: 1}, title: 'First quick', body: 'Play.'}]});
    const ids = () => r.nook.drivers.tutorial.steps(r.f).map(s => s.id);
    expect(ids().slice(-2)).to.deep.equal(['grp', 'q1']);
    const off = r.nook.drivers.tutorial.add({id: 'extra', title: 'Extra', body: 'More.', target: {handle: true}}, {after: 'tap'});
    expect(ids().slice(0, 3)).to.deep.equal(['tap', 'extra', 'menu']);
    off();
    expect(ids()).to.not.include('extra');
    r.f.tour('grp');
    await until(r.showing);
    expect(r.title()).to.equal('Display');
    const sec = [...r.menu().querySelectorAll('.groups .gs')].find(s => s.firstChild.textContent === 'Display');
    const near = () => { const hole = r.q('.x3tour-hole').getBoundingClientRect(), sr = sec.getBoundingClientRect(); return Math.abs(hole.top - sr.top) < 12 && Math.abs(hole.left - sr.left) < 12; };
    expect(await until(near), 'the group is the spotlight').to.equal(true);
    r.click('next');
    await until(() => r.title() === 'First quick');
    expect(r.q('.x3tour-hole').getBoundingClientRect().width).to.be.greaterThan(20);
  });

  it('steps for the other medium are left out', async () => {
    const r = await rig({kind: 'desktop', steps: (defs) => [...defs.slice(0, 1), {id: 'only-touch', medium: 'touch', target: {handle: true}, title: 'x'}, {id: 'only-desktop', medium: 'desktop', target: {handle: true}, title: 'y'}]});
    expect(r.nook.drivers.tutorial.steps(r.f).map(s => s.id)).to.deep.equal(['tap', 'only-desktop']);
  });
});

describe('nook tour: trial round 1', function () {
  this.timeout(40000);
  const size = async (r, w, h) => { Object.assign(r.fr.style, {inset: 'auto', left: '0', top: '0', width: `${w}px`, height: `${h}px`}); await frames(4); };
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const surface = el => (el.shadowRoot?.querySelector('[part=surface]') ?? el).getBoundingClientRect();
  const deep = doc => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

  it('the callout never covers the menu it explains: beside it on desktop, on the half away from the nook on a phone', async () => {
    for (const [kind, w, h] of [['desktop', 1024, 700], ['touch', 390, 844]]) {
      const r = await rig({kind});
      await size(r, w, h);
      r.f.tour('menu');
      expect(await until(() => r.showing() && r.menu()?.open), `${kind}: the menu step`).to.equal(true);
      expect(await until(() => !hit(r.callout().getBoundingClientRect(), surface(r.menu()))), `${kind}: the callout is clear of the menu`).to.equal(true);
      if (kind === 'touch') expect(r.callout().getBoundingClientRect().bottom, 'phone: the nook is at the bottom, the card is in the top half').to.be.below(h / 2 + 8);
      r.click('skip');
      await until(() => !r.showing());
    }
  });

  it('the callout stays out of a swipe\'s path on a phone, and Skip, Back and Next stay on one row at 320 px and at 200% text', async () => {
    const r = await rig({kind: 'touch'});
    await size(r, 320, 640);
    r.f.tour('across');
    expect(await until(r.showing)).to.equal(true);
    const rows = () => ['skip', 'back', 'next'].map(p => r.q(`[part=${p}]`).getBoundingClientRect().top);
    await frames(3);
    const tops = rows();
    expect(Math.max(...tops) - Math.min(...tops), 'one row').to.be.below(3);
    const m = centre(r.f.handle.firstElementChild);
    expect(r.callout().getBoundingClientRect().bottom, 'clear of the handle and the swipe from it').to.be.below(m.y - 120);
    r.doc.documentElement.style.fontSize = '200%';
    await frames(4);
    const t2 = rows();
    expect(Math.max(...t2) - Math.min(...t2), 'one row at 200%').to.be.below(3);
    expect(r.q('[part=next]').getBoundingClientRect().right, 'and inside the callout').to.be.at.most(r.callout().getBoundingClientRect().right + 1);
    r.click('skip');
  });

  it('the handle is never a Tab stop in the tour', async () => {
    const r = await rig();
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    const seen = new Set();
    for (let i = 0; i < 7; i++) { r.key({key: 'Tab', code: 'Tab'}); await frames(1); const a = deep(r.doc); seen.add(a?.classList?.contains('handle') ? 'handle' : a?.getAttribute?.('part') ?? a?.localName); }
    expect([...seen]).to.not.include('handle');
    expect(seen.size, 'it did cycle').to.be.above(1);
    r.click('skip');
  });

  it('the first-run hint steps aside when the tour starts', async () => {
    const r = await rig();
    expect(await until(() => r.hint()), 'the hint shows').to.not.equal(null);
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    expect(await until(() => !r.hint()), 'and is gone under the tour').to.equal(true);
    r.click('skip');
  });

  it('the move step spotlights the nook options once they open, and the callout stays off them; Escape closes an open list before it skips the tour', async () => {
    const r = await rig();
    r.f.tour('move');
    expect(await until(() => r.showing() && r.title() === 'Move the nook')).to.equal(true);
    r.f.open('options');
    expect(await until(() => r.f.root.querySelector('x3ui-menu')?.open)).to.equal(true);
    const row = [...r.f.root.querySelectorAll('x3ui-menu button')].find(b => b.textContent.includes('Move nook'));
    expect(await until(() => { const h = r.q('.x3tour-hole')?.getBoundingClientRect(), b = row.getBoundingClientRect(); return h && !r.q('.x3tour-hole').hidden && h.left <= b.left && h.right >= b.right && h.top <= b.top && h.bottom >= b.bottom; }), 'the Move nook row is in the hole').to.equal(true);
    expect(await until(() => !hit(r.callout().getBoundingClientRect(), row.getBoundingClientRect())), 'the card is not over the row').to.equal(true);
    r.click('skip');
    await until(() => !r.showing());
    const q = await rig();
    q.f.tour('across');
    expect(await until(() => q.showing() && q.title() === 'Quick items')).to.equal(true);
    q.key({key: 'ArrowRight', code: 'ArrowRight', altKey: true});
    expect(await until(() => q.f.root.querySelector('.kn:popover-open'))).to.not.equal(null);
    q.key({key: 'Escape', code: 'Escape'});
    expect(await until(() => !q.f.root.querySelector('.kn:popover-open')), 'the list closed').to.equal(true);
    expect(q.showing(), 'the tour is still up').to.equal(true);
    q.click('skip');
  });
});

describe('nook tour: trial round 2', function () {
  this.timeout(120000);
  const size = async (r, w, h) => { Object.assign(r.fr.style, {inset: 'auto', left: '0', top: '0', width: `${w}px`, height: `${h}px`}); await frames(4); };
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const surface = el => (el.shadowRoot?.querySelector('[part=surface]') ?? el).getBoundingClientRect();
  /** Frames until the card and the menu stop moving (a sheet slides in, the card follows). */
  const still = async r => {
    const read = () => [r.callout().getBoundingClientRect(), r.menu()?.open ? surface(r.menu()) : null].map(b => b && [b.left, b.top, b.width, b.height].map(Math.round).join()).join('|');
    let was = '', n = 0;
    for (let i = 0; i < 120 && n < 5; i++) { await frames(1); const now = read(); n = now === was ? n + 1 : 0; was = now; }
  };

  /** What the step shows and the card must not cover: its spotlight holes, and the nook's menu with its grip when it is open. */
  const targets = (r, whole) => {
    const out = whole ? [...r.host().shadowRoot.querySelectorAll('.x3tour-hole')].filter(h => !h.hidden).map(h => h.getBoundingClientRect()) : [];
    if (r.menu()?.open) { // the whole menu where there is room for the card beside it; else its grip, header and quick items at least
      if (whole) out.push(surface(r.menu()));
      for (const e of [r.menu().shadowRoot.querySelector('[part=grip]'), r.menu().querySelector('.mhd'), r.menu().querySelector('.qs:not([hidden])')]) { const b = e?.getBoundingClientRect(); if (b?.height) out.push(b); }
    }
    return out;
  };

  for (const [kind, w, h, text] of [['touch', 320, 640, ''], ['touch', 320, 640, '200%'], ['touch', 390, 844, ''], ['desktop', 704, 416, ''], ['desktop', 704, 416, '200%']]) {
    it(`${kind} ${w}x${h}${text ? ` at ${text} text` : ''}: on every step the card is on screen, clear of what it explains, its scrolling body keeps Skip, Back and Next on one row with whole labels`, async () => {
      const r = await rig({kind});
      await size(r, w, h);
      if (text) r.doc.documentElement.style.fontSize = text;
      await frames(3);
      const ids = r.tut.steps(r.f).map(s => s.id);
      expect(ids.length).to.be.above(5);
      for (const id of ids) {
        r.f.tour(id);
        expect(await until(() => r.showing() && r.q('[part=body]') && !r.callout().hidden), `${id}: shown`).to.equal(true);
        if (id === 'menu') expect(await until(() => r.menu()?.open), `${id}: the menu is open`).to.equal(true);
        await still(r);
        const c = r.callout().getBoundingClientRect(), say = m => `${kind} ${w}x${h} ${text} ${id}: ${m}`;
        expect(c.left >= -1 && c.top >= -1 && c.right <= w + 1 && c.bottom <= h + 1, say(`on screen (${Math.round(c.left)},${Math.round(c.top)} ${Math.round(c.width)}x${Math.round(c.height)})`)).to.equal(true);
        for (const t of targets(r, true)) expect(hit(c, t), say(`clear of ${Math.round(t.left)},${Math.round(t.top)} ${Math.round(t.width)}x${Math.round(t.height)}`)).to.equal(false);
        const btns = ['skip', 'back', 'next'].map(p => r.q(`[part=${p}]`)).filter(b => !b.hidden);
        const tops = btns.map(b => b.getBoundingClientRect().top);
        expect(Math.max(...tops) - Math.min(...tops), say('one row')).to.be.below(3);
        for (const b of btns) {
          const br = b.getBoundingClientRect();
          expect(b.scrollWidth <= b.clientWidth + 1 && br.right <= c.right + 1 && br.left >= c.left - 1 && br.bottom <= c.bottom + 1, say(`${b.getAttribute('part')} is whole and inside the card`)).to.equal(true);
          expect(r.win.getComputedStyle(b).whiteSpace, say('labels never break mid-word')).to.equal('nowrap');
        }
        const body = r.q('[part=body]');
        if (body.scrollHeight > body.clientHeight + 1) expect(r.win.getComputedStyle(body).overflowY, say('a body too tall for its room scrolls')).to.equal('auto');
        r.click('skip');
        await until(() => !r.showing());
      }
    });
  }

  for (const [kind, w, h, text] of [['touch', 320, 640, ''], ['touch', 320, 640, '200%'], ['touch', 390, 844, '200%'], ['desktop', 704, 416, '200%']]) {
    it(`${kind} ${w}x${h}${text ? ` at ${text} text` : ''}: with no room beside the menu the card is a one-line bar in the free strip, its body on demand, and the sheet is capped only when no strip is big enough`, async () => {
      const r = await rig({kind});
      await size(r, w, h);
      if (text) r.doc.documentElement.style.fontSize = text;
      await frames(3);
      r.f.tour('menu');
      expect(await until(() => r.showing() && r.menu()?.open)).to.equal(true);
      await still(r);
      const card = () => r.callout().getBoundingClientRect(), say = m => `${kind} ${w}x${h} ${text}: ${m}`;
      expect(r.callout().getAttribute('data-compact'), say('a bar')).to.equal('bar');
      const more = r.q('[part=more]'), body = r.q('[part=body]'), room = !!more.offsetWidth; // the title's button gives way when the three buttons leave it no room (320 px at 200%)
      if (room) expect(more.getBoundingClientRect().width, say('the title is a button')).to.be.above(40);
      else expect(w <= 320 && text === '200%', say('only the tightest screen drops it')).to.equal(true);
      expect(more.getAttribute('aria-expanded')).to.equal('false');
      expect(r.win.getComputedStyle(body).display, say('the body is not drawn')).to.equal('none');
      expect(r.callout().getAttribute('aria-describedby').split(' '), say('but it describes the card')).to.include(body.id);
      expect(r.callout().getAttribute('aria-labelledby'), say('the card is still named by its title')).to.equal(r.q('[part=title]').id);
      expect(card().height, say('one line')).to.be.below(90);
      const strip = [card().top - 0, h - card().bottom];
      expect(hit(card(), surface(r.menu())), say('clear of the menu')).to.equal(false);
      expect(Math.min(...strip) >= -1 && card().left >= -1 && card().right <= w + 1, say('on screen')).to.equal(true);
      for (const b of [...r.callout().querySelectorAll('button')].filter(b => !b.hidden && b.offsetWidth)) { const br = b.getBoundingClientRect(); expect(br.left >= card().left - 1 && br.right <= card().right + 1, say(`${b.getAttribute('part')} inside the bar (${[...r.callout().querySelectorAll('button')].filter(b => !b.hidden && b.offsetWidth).map(b => `${b.getAttribute('part')} ${Math.round(b.getBoundingClientRect().left)}..${Math.round(b.getBoundingClientRect().right)}`)}; bar ${Math.round(card().left)}..${Math.round(card().right)})`)).to.equal(true); }
      if (kind === 'desktop' || h < 700) expect(r.menu().style.getPropertyValue('--x3nk-cap') !== '' || surface(r.menu()).top > card().bottom || surface(r.menu()).bottom < card().top, say('the menu leaves the bar a strip')).to.equal(true);
      if (room) {
        more.click();
        await frames(4);
        expect(more.getAttribute('aria-expanded')).to.equal('true');
        expect(r.win.getComputedStyle(body).display, say('the body on demand')).to.equal('block');
        expect(card().top >= -1 && card().bottom <= h + 1, say('the open card is on screen')).to.equal(true);
        more.click();
        await frames(4);
        expect(r.win.getComputedStyle(body).display).to.equal('none');
      }
      r.click('next');
      await until(() => r.title() !== 'Around the menu' && r.title() !== 'The menu');
      expect(r.menu()?.style.getPropertyValue('--x3nk-cap') ?? '', say('the cap is gone with the step')).to.equal('');
      r.click('skip');
    });
  }

  it('a card with room beside the menu stays a card: no bar, no cap', async () => {
    const r = await rig({kind: 'desktop'});
    await size(r, 1024, 700);
    r.f.tour('menu');
    expect(await until(() => r.showing() && r.menu()?.open)).to.equal(true);
    await still(r);
    expect(r.callout().getAttribute('data-compact')).to.not.equal('bar');
    expect(r.menu().style.getPropertyValue('--x3nk-cap')).to.equal('');
    r.click('skip');
  });

  it('compact controls keep their names: Back is an arrow with its own label, Skip is short, and they come back when there is room', async () => {
    const r = await rig({kind: 'touch'});
    await size(r, 320, 640);
    r.doc.documentElement.style.fontSize = '200%';
    r.f.tour('across');
    expect(await until(r.showing)).to.equal(true);
    await frames(6);
    expect(r.callout().hasAttribute('data-compact'), 'compact at 320 px and 200%').to.equal(true);
    expect(r.q('[part=back]').getAttribute('aria-label')).to.equal('Back');
    expect(r.q('[part=skip]').getAttribute('aria-label')).to.equal('Skip tour');
    expect(r.q('[part=skip]').dataset.short).to.equal('Skip');
    r.doc.documentElement.style.fontSize = '';
    await size(r, 390, 844);
    await frames(6);
    expect(r.callout().hasAttribute('data-compact'), 'whole words when they fit').to.equal(false);
    r.click('skip');
  });

  it('nook surfaces opened during a step never cover the card: the hold-Alt panel (Numbered quick items) and the Move nook outlines and caption', async () => {
    const r = await rig({kind: 'desktop'});
    await size(r, 704, 416);
    r.f.tour('digits');
    expect(await until(() => r.showing() && r.title() === 'Numbered quick items')).to.equal(true);
    r.key({key: 'Alt', code: 'AltLeft', altKey: true});
    expect(await until(() => r.f.root.querySelector('.qh:popover-open'), 5000), 'the hold panel is up').to.not.equal(null);
    await frames(8);
    const panel = r.f.root.querySelector('.qh .card').getBoundingClientRect();
    const c0 = r.callout().getBoundingClientRect();
    expect(hit(c0, panel), 'the card is clear of the panel').to.equal(false);
    expect(r.topAt(c0.left + c0.width / 2, c0.top + c0.height / 2)?.getRootNode(), 'and nothing paints over it').to.equal(r.host().shadowRoot);
    r.key({key: 'Alt', code: 'AltLeft', altKey: false}, 'keyup');
    r.click('skip');
    await until(() => !r.showing());

    const m = await rig({kind: 'desktop'});
    await size(m, 704, 416);
    m.f.tour('move');
    expect(await until(() => m.showing() && m.title() === 'Move the nook')).to.equal(true);
    m.f.open('options');
    expect(await until(() => m.f.root.querySelector('x3ui-menu')?.open)).to.equal(true);
    [...m.f.root.querySelectorAll('x3ui-menu button')].find(b => b.textContent.includes('Move nook')).click();
    expect(await until(() => m.f.root.querySelector('.mv:popover-open .cp'), 4000), 'the move caption is up').to.not.equal(null);
    await frames(8);
    const cp = m.f.root.querySelector('.mv .cp').getBoundingClientRect(), c = m.callout().getBoundingClientRect();
    expect(hit(c, cp), 'the card is clear of the caption').to.equal(false);
    expect(m.topAt(c.left + c.width / 2, c.top + c.height / 2)?.getRootNode(), 'the card is on top').to.equal(m.host().shadowRoot);
    m.click('skip');
  });

  it('the first-run hint keeps clear of the app\'s bars (--x3-app-inset-*) and inward of the handle', async () => {
    const r = await rig({kind: 'touch', plain: true});
    await size(r, 390, 844);
    expect(await until(() => r.hint()), 'the hint shows').to.not.equal(null);
    r.doc.documentElement.style.setProperty('--x3-app-inset-bottom', '200px');
    r.win.dispatchEvent(new r.win.Event('resize'));
    expect(await until(() => { const b = r.hint().getBoundingClientRect(); return b.height > 0 && b.bottom <= 844 - 200 - 7; }), 'above the 200 px of bars').to.equal(true);
    const h = r.hint().getBoundingClientRect();
    expect(h.left >= 0 && h.right <= 390, 'inside the screen').to.equal(true);
    r.doc.documentElement.style.setProperty('--x3-app-inset-top', '150px');
    r.doc.documentElement.style.setProperty('--x3-app-inset-bottom', '0px');
    r.win.dispatchEvent(new r.win.Event('resize'));
    expect(await until(() => r.hint().getBoundingClientRect().top >= 150 + 7), 'and below bars at the top').to.equal(true);
  });
});

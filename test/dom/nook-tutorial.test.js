// The nook tour (P5.62b, @3sln/x3/nook/tutorial): opt-in only, how it starts (auto, offer, off), shown once, replay, Skip and Escape,
// per-medium steps, interactive advance by doing what a step teaches, app steps that point at a command's tile, nothing under a
// modal, names and focus, keys from the live keymap. Every test runs in its own iframe (own window, ui, nook and storage keys).
// Chromium: touch steps with real CDP touch; Firefox: a real mouse on the same handle.
import {expect} from 'chai';
import {shapeOf} from './callout-helpers.js';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {overlay} from '../../src/internal/overlay.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import attach, {TH} from '../../src/compositions/nook/mobile.js';
import {enter} from './nook-swipe.js';
import {tutorial, medium} from '../../src/compositions/nook/tutorial.js';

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
    doc?.querySelector('x3-nook-frame')?.remove();
    for (const d of r.drivers) d.dispose();
    doc && install(doc).dispose();
    await sleep(20);
    r.fr.remove();
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3:') || k.startsWith('nook:')) localStorage.removeItem(k);
});

const ran = [];
let uid = 0;
/**
 * An iframe with a nook frame. `attrs`: attributes of the frame (`tutorial`, `swipe-zone`...); `kind`: the tutorial's medium;
 * `steps`: the tutorial's `steps` option; `plain`: no tutorial driver at all; `cmds`: commands to register.
 */
async function rig({attrs = {}, kind = 'desktop', steps, plain = false, cmds = [], touchLayer = false, keep = false, size = null, dir = 'ltr'} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;width:${size ? `${size[0]}px` : '100%'};height:${size ? `${size[1]}px` : '100%'};border:0;background:white`;
  fr.srcdoc = `<!doctype html><html dir="${dir}"><head></head><body></body></html>`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const win = fr.contentWindow, doc = fr.contentDocument;
  Object.defineProperty(win.navigator, 'platform', {get: () => 'Win32', configurable: true});
  const app = `tut${uid++}`, ui = install(doc, {app}), keymap = installKeymap(ui);
  const tut = plain ? undefined : tutorial({medium: () => kind, steps});
  const nook = installNook(ui, {keymap, tutorial: tut, hint: 'auto'});
  const rec = {fr, drivers: [nook, keymap]};
  iframes.push(rec);
  ui.commands.register([
    {name: 't.play', label: 'Play', icon: 'play', group: 'Playback', quick: 90, run: () => ran.push('play')},
    {name: 't.back', label: 'Back 10 s', icon: 'back', group: 'Playback', quick: 80, run: () => ran.push('back')},
    {name: 't.sleep', label: 'Sleep timer', icon: 'timer', group: 'Playback', run: () => ran.push('sleep')},
    {name: 't.dark', label: 'Dark', icon: 'dark', group: 'Display', run: () => ran.push('dark')},
    ...cmds,
  ]);
  const attrText = Object.entries({app, optional: '', hand: 'right', ...attrs}).map(([k, v]) => (v === null ? '' : ` ${k}="${v}"`)).join('');
  doc.body.innerHTML = `<x3-nook-frame${attrText}><main style="block-size:100vh"><button id="app" type="button">App</button></main></x3-nook-frame>`;
  const f = doc.querySelector('x3-nook-frame');
  await until(() => f.handle);
  f.zoneMouse = true; // Firefox swipes with the mouse
  if (touchLayer) { const l = f.use(attach); rec.drivers.push({dispose: () => l.dispose()}); await sleep(700); } // the touch layer swallows a click in the first 600 ms of a window's life (its `swallow` starts at 0 and `now()` is the window's clock)
  const host = () => overlay(ui).element?.querySelector('[data-x3-tour]');
  const q = s => host()?.shadowRoot?.querySelector(s);
  return {
    fr, win, doc, ui, nook, f, keymap, tut, host, q,
    callout: () => q('.x3tour-callout'),
    title: () => (q('[part=title]')?.hidden ? '' : q('[part=title]')?.textContent ?? ''),
    text: () => q('[part=text]')?.textContent ?? '',
    showing: () => !!q('.x3tour-callout') && !q('.x3tour-callout').hidden,
    asked: () => doc.querySelector('dialog[open]'),
    hint: () => f.root.querySelector('.hint'),
    offer: () => f.root.querySelector('.hint.offer'),
    menu: () => f.root.querySelector('x3-popover.menu'),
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
    await until(() => r.f.root.querySelector('x3-menu')?.open);
    expect(r.f.root.querySelector('x3-menu').textContent).to.not.include('Show the tour');
    await sleep(1200);
    expect(r.showing()).to.equal(false);
  });

  it('an app that hands it over but sets no attribute never starts it by itself, and replays it from the options and frame.tour()', async () => {
    const r = await rig();
    expect(r.f.tutorial).to.equal('off');
    await sleep(1400);
    expect(r.showing(), 'nothing starts by itself').to.equal(false);
    expect(r.asked(), 'nor asks').to.equal(null);
    expect(await until(() => r.hint())).to.equal(true, 'the plain first-run hint is untouched');
    r.f.open('options');
    await until(() => r.f.root.querySelector('x3-menu')?.open);
    const item = [...r.f.root.querySelectorAll('x3-menu button')].find(b => b.textContent.includes('Show the tour'));
    expect(item, 'nook options offers the tour').to.not.equal(undefined);
    item.click();
    expect(await until(r.showing)).to.equal(true);
    expect(r.text()).to.match(/^Click the nook/);
    r.click('end');
    expect(await until(() => !r.showing())).to.equal(true);
    const again = r.f.tour();
    expect(await until(r.showing), 'frame.tour() replays it after it was seen').to.equal(true);
    r.click('end');
    expect(await again).to.equal('skipped');
  });

  it('auto starts by itself once the app is settled, and is shown once per app (Skip counts)', async () => {
    const r = await rig({attrs: {tutorial: 'auto'}});
    expect(r.f.tutorial).to.equal('auto');
    expect(r.hint(), 'it replaces the plain hint').to.equal(null);
    expect(await until(r.showing, 6000), 'starts by itself').to.equal(true);
    expect(r.text()).to.match(/^Click the nook/);
    expect(r.callout().getAttribute('role')).to.equal('dialog');
    r.click('end');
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

  it('offer: a bubble at the handle, not a dialog: its line, "Take the tour" and an ✕ named "Not now", the line a polite status', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(() => r.offer()?.matches(':popover-open') && r.offer().querySelector('p').textContent, 6000), 'offered').to.equal(true);
    expect(r.asked(), 'no modal question').to.equal(null);
    const o = r.offer();
    expect(o.querySelector('p').textContent).to.equal('Want a quick tour of the nook?');
    expect(o.querySelector('p').getAttribute('role')).to.equal('status');
    expect(o.getAttribute('role')).to.equal('group');
    const bs = [...o.querySelectorAll('button')];
    expect(bs.map(b => b.textContent || b.getAttribute('aria-label'))).to.deep.equal(['Take the tour', 'Not now']);
    expect(r.f.handle.nextElementSibling, 'right after the handle').to.equal(o);
    expect(r.f.root.activeElement, 'it takes no focus').to.equal(null);
    expect(await until(() => o.style.visibility !== 'hidden' && !o.hasAttribute('data-paused'))).to.equal(true);
    expect(o.getAttribute('data-x3-arrow'), 'a callout with its tail toward the handle').to.be.oneOf(['top', 'bottom', 'left', 'right']);
  });

  it('offer is non-modal: the page still takes clicks and keys while it shows, and Tab from the handle reaches it', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(() => r.offer()?.querySelector('p').textContent, 6000)).to.equal(true);
    const field = r.doc.createElement('input');
    r.doc.querySelector('main').append(field);
    let clicks = 0;
    r.doc.getElementById('app').addEventListener('click', () => clicks++);
    const c = centre(r.doc.getElementById('app'));
    await input('down', c.x, c.y);
    await input('up', c.x, c.y);
    expect(await until(() => clicks === 1), 'a real press on the page reaches it').to.equal(true);
    field.focus();
    await sendKeys({type: 'hi'});
    expect(field.value, 'keys reach the page').to.equal('hi');
    expect(r.offer()?.matches(':popover-open'), 'still offered').to.equal(true);
    r.f.handle.focus();
    await sendKeys({press: 'Tab'});
    expect(r.f.root.activeElement?.textContent, 'Tab from the handle goes to the offer').to.equal('Take the tour');
    await sendKeys({press: 'Tab'});
    expect(r.f.root.activeElement?.getAttribute('aria-label')).to.equal('Not now');
  });

  it('offer: the ✕ (Not now) counts as an answer, remembered; Reset nook asks again', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(() => r.offer()?.querySelector('p').textContent, 6000)).to.equal(true);
    r.offer().querySelector('.x').click();
    expect(await until(() => toured(r.f)), 'declining counts as seen').to.equal(true);
    expect(r.offer(), 'gone').to.equal(null);
    expect(r.showing()).to.equal(false);
    r.f.remove();
    r.doc.body.append(r.f);
    await until(() => r.f.handle);
    await sleep(2400);
    expect(r.offer(), 'never offered again').to.equal(null);
    await r.f.reset();
    expect(await until(() => r.offer()?.querySelector('p').textContent, 6000), 'Reset nook for this app offers it again').to.equal(true);
  });

  it('offer: Escape inside it is "Not now", and focus goes back to the handle', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(() => r.offer()?.querySelector('p').textContent, 6000)).to.equal(true);
    r.offer().querySelector('.go').focus();
    await sendKeys({press: 'Escape'});
    expect(await until(() => r.offer() === null), 'dismissed').to.equal(true);
    expect(toured(r.f), 'remembered').to.equal(true);
    expect(r.f.root.activeElement, 'focus back on the handle').to.equal(r.f.handle);
    expect(r.showing()).to.equal(false);
  });

  it('offer: "Take the tour" starts the tour and the bubble goes', async () => {
    const r = await rig({attrs: {tutorial: 'offer'}});
    expect(await until(() => r.offer()?.querySelector('p').textContent, 6000)).to.equal(true);
    r.offer().querySelector('.go').click();
    expect(await until(r.showing), 'the tour').to.equal(true);
    expect(r.offer()).to.equal(null);
    expect(r.text()).to.match(/^Click the nook/);
    r.click('end');
    expect(await until(() => !r.showing())).to.equal(true);
    expect(toured(r.f)).to.equal(true);
    await sleep(2400);
    expect(r.offer(), 'not offered after the tour').to.equal(null);
  });

  for (const dir of ['ltr', 'rtl']) {
    it(`offer at 390 px (${dir}): inside the viewport and the safe area, clear of the page's centre, at a corner and at a side middle`, async () => {
      const r = await rig({attrs: {tutorial: 'offer'}, size: [390, 844], dir});
      expect(await until(() => r.offer()?.querySelector('p').textContent, 6000)).to.equal(true);
      for (const spot of ['bottom-right', 'bottom-left', 'right-center', 'left-center', 'top-right']) {
        await r.f.setPref({portrait: spot});
        expect(await until(() => r.f.position === spot), spot).to.equal(true);
        await frames(4);
        const o = r.offer(), b = o.getBoundingClientRect(), m = r.f.anchor.getBoundingClientRect();
        expect(b.left >= 0 && b.top >= 0 && b.right <= 390 && b.bottom <= 844, `${spot}: on screen ${JSON.stringify(b)}`).to.equal(true);
        expect(b.left <= 195 && b.right >= 195 && b.top <= 422 && b.bottom >= 422, `${spot}: clear of the centre ${JSON.stringify(b)}`).to.equal(false);
        expect(b.width, `${spot}: compact`).to.be.below(300);
        expect(b.height, `${spot}: compact`).to.be.below(110);
        const s = shapeOf(o);
        expect(Math.hypot(s.tip.x - (m.left + m.width / 2), s.tip.y - (m.top + m.height / 2)), `${spot}: the tail at the dot`).to.be.below(24);
      }
    });
  }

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
  it('desktop: the shortcuts come from the live keymap, and every step moves on by doing it (Got it on the two that explain)', async () => {
    const r = await rig();
    r.keymap.remap('nook.menu', 'Alt+J');
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    expect(r.text(), 'the text follows the remap').to.match(/Alt\+J/);
    r.click('end');
    await until(() => !r.showing());
    r.keymap.remap('nook.menu', 'Alt+M');
    const done = r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    expect(r.text()).to.match(/Alt\+M/);
    expect(r.title(), 'one line, no title').to.equal('');
    expect(r.q('[part=next]').hidden, 'a step to do has no Got it').to.equal(true);
    // a click on the handle, through the hole, opens the menu and the step moves on
    const c = centre(r.f.handle.firstElementChild);
    expect(r.topAt(c.x, c.y).getRootNode(), 'the handle is in a hole: the press lands on the nook, not the tour').to.not.equal(r.host().shadowRoot);
    r.f.handle.click();
    expect(await until(() => /^Arrow keys move/.test(r.text()))).to.equal(true);
    expect(r.menu().open, 'the menu stays open for it').to.equal(true);
    expect(r.q('[part=next]').textContent, 'a step that explains: Got it').to.equal('Got it');
    r.click('next');
    expect(await until(() => /for your quick items/.test(r.text()))).to.equal(true);
    expect(r.menu().open, 'closed for a step that is not about it').to.equal(false);
    // only the keys the step teaches reach the app
    const stray = r.key({key: 'm', code: 'KeyM', altKey: false});
    expect(stray.defaultPrevented, 'other keys are held back').to.equal(true);
    r.key({key: 'ArrowRight', code: 'ArrowRight', altKey: true});
    expect(await until(() => r.f.root.querySelector('.kn:popover-open')), 'Alt+Arrow opened the list').to.not.equal(false);
    await sleep(300);
    expect(r.text(), 'and the step stays while the list is open to try').to.match(/for your quick items/);
    expect(r.key({key: 'ArrowRight', code: 'ArrowRight'}).defaultPrevented, 'its own keys reach it').to.equal(true);
    r.key({key: 'Escape', code: 'Escape'});
    expect(await until(() => /for the groups/.test(r.text())), 'closing the list moved it on').to.equal(true);
    expect(r.showing()).to.equal(true);
    r.key({key: 'ArrowUp', code: 'ArrowUp', altKey: true});
    expect(await until(() => r.f.root.querySelector('.kn:popover-open'))).to.not.equal(null);
    await sleep(300);
    expect(r.text(), 'it names the arrow that opens a group here (the nook is at the bottom right)').to.match(/←/);
    r.key({key: 'Escape', code: 'Escape'});
    expect(await until(() => /^Hold Alt/.test(r.text()))).to.equal(true);
    r.key({key: 'Alt', code: 'AltLeft', altKey: true});
    expect(await until(() => /to search every action/.test(r.text()), 5000), 'holding Alt showed the numbered row and moved it on').to.equal(true);
    r.key({key: 'Alt', code: 'AltLeft', altKey: false}, 'keyup');
    r.click('next');
    expect(await until(() => /^Drag the nook/.test(r.text()))).to.equal(true);
    expect(r.q('[part=next]').hidden).to.equal(true);
    await r.f.setPosition(r.f.spots.find(s => s !== r.f.position));
    expect(await done).to.equal('done');
    expect(toured(r.f)).to.equal(true);
  });

  it('Escape skips: it is remembered, and the nook\'s surfaces close', async () => {
    const r = await rig();
    const done = r.f.tour();
    await until(r.showing);
    r.f.handle.click();
    await until(() => /^Arrow keys move/.test(r.text()));
    r.key({key: 'Escape', code: 'Escape'});
    expect(await done).to.equal('skipped');
    expect(toured(r.f)).to.equal(true);
    expect(await until(() => !r.menu()?.open)).to.equal(true);
  });

  it('the last step waits for the nook to be moved, and finishes the tour when it is', async () => {
    const r = await rig();
    const done = r.f.tour('move');
    await until(r.showing);
    expect(r.text()).to.match(/^Drag the nook/);
    await r.f.setPosition(r.f.spots.find(s => s !== r.f.position));
    expect(await done).to.equal('done');
    expect(toured(r.f)).to.equal(true);
  });

  it('each step is a labelled dialog and focus is in it', async () => {
    const r = await rig();
    r.f.tour();
    await until(r.showing);
    const c = r.callout();
    expect(c.getAttribute('aria-label')).to.equal('Guided tour');
    expect(c.getRootNode().activeElement, 'focus is in the callout').to.equal(c);
    expect(r.q('[part=dots]'), 'no dots').to.equal(null);
    expect(r.q('[role=status]').textContent).to.match(/^1 of 7\. Click the nook/);
    expect(c.getAttribute('aria-describedby')).to.include(r.q('[part=text]').id);
  });

  it('the medium decides the steps, by input capability: touch gets the swipes, desktop the shortcuts', async () => {
    const t = await rig({kind: 'touch'});
    expect(t.nook.drivers.tutorial.steps(t.f).map(s => s.id)).to.deep.equal(['tap', 'menu', 'across', 'turn', 'hold']);
    const d = await rig({kind: 'desktop'});
    expect(d.nook.drivers.tutorial.steps(d.f).map(s => s.id)).to.deep.equal(['tap', 'menu', 'across', 'down', 'digits', 'find', 'move']);
    await t.f.setPref({handle: 'hidden'});
    await d.f.setPref({handle: 'hidden'});
    expect(t.nook.drivers.tutorial.steps(t.f).map(s => s.id), 'a hidden handle: no tap or hold').to.deep.equal(['menu', 'across', 'turn']);
    expect(d.nook.drivers.tutorial.steps(d.f).map(s => s.id), 'a hidden handle: no click').to.deep.equal(['menu', 'across', 'down', 'digits', 'find', 'move']);
    await t.f.setPref({handle: undefined});
    await d.f.setPref({handle: undefined});
    expect(medium({env: () => ({touch: true})}), 'one function chooses').to.equal('touch');
    expect(medium({env: () => ({touch: false})})).to.equal('desktop');
    t.f.tour();
    await until(t.showing);
    expect(t.text()).to.match(/^Tap the nook/);
  });

  it('touch: every step moves on by doing it: a tap opens the menu, a swipe toward the nook and away the quick row, up on Groups the groups, a hold the options', async () => {
    const r = await rig({kind: 'touch', touchLayer: true});
    await r.f.setPref({hinted: true});
    const done = r.f.tour();
    await until(r.showing);
    expect(r.text()).to.match(/^Tap the nook/);
    expect(r.q('[part=next]').hidden, 'a step to do has no Got it').to.equal(true);
    expect(r.q('.x3tour-finger'), 'a finger shows only on a gesture step').to.equal(null);
    const m = centre(r.f.handle.firstElementChild);
    // Real input crosses the runner between press and release or the first move.
    // The explicit hold at the end uses the production duration.
    const shortPress = async (point, next, dx = 0) => {
      const hold = TH.hold;
      TH.hold = 60_000;
      try {
        await input('down', point.x, point.y);
        await input(next, point.x + dx, point.y);
      } finally { TH.hold = hold; }
    };
    await shortPress(m, 'up');
    expect(await until(() => /^Your quick items are on top/.test(r.text())), 'a tap opened the menu and the step moved on').to.equal(true);
    expect(r.q('[part=next]').textContent).to.equal('Got it');
    r.click('next');
    expect(await until(() => /^Swipe diagonally toward/.test(r.text()))).to.equal(true);
    expect(r.menu().open).to.equal(false);
    await until(() => r.q('.x3tour-finger'));
    expect(r.q('.x3tour-finger'), 'the finger path loops').to.not.equal(null);
    const p = centre(r.f.handle.firstElementChild);
    const btn = r.doc.getElementById('app');
    btn.style.cssText = 'position:fixed;left:20px;top:20px;width:80px;height:40px';
    let clicks = 0;
    btn.addEventListener('click', () => clicks++);
    await executeServerCommand('mouse', {type: 'click', x: 60, y: 40});
    expect(clicks, 'the tour blocks the app outside the hole').to.equal(0);
    // the swipe for real: the step moves on as soon as the quick row opens, while the finger is still down
    let at = await enter(input, p);
    expect(await until(() => /^Do that again/.test(r.text())), 'the quick row opened and the step moved on').to.equal(true);
    await input('up', at.x, at.y);
    // again, onto Groups and up: the groups open and the step moves on (letting go on one opens the menu, which the next step shuts)
    await sleep(300);
    at = await enter(input, p);
    await input('move', at.x - 48, at.y);
    for (let i = 1; i <= 5; i++) await input('move', at.x - 48, at.y - i * 14);
    expect(await until(() => /^Hold the nook/.test(r.text())), 'the groups opened and the step moved on').to.equal(true);
    await input('up', at.x - 48, at.y - 5 * 14);
    await sleep(400);
    expect(r.f.trace, 'the tour never needs the gesture trace').to.equal(undefined);
    // hold the handle until the ring fills, then let go: the nook options open and the tour is done
    await input('down', m.x, m.y);
    expect(await until(() => r.f.root.querySelector('.ml .rg[data-held]')), 'the hold ring filled').to.equal(true);
    await input('up', m.x, m.y);
    expect(await done).to.equal('done');
  });
});

describe('nook tour: app steps', function () {
  this.timeout(30000);
  const sleepStep = {id: 'sleep', target: {command: 't.sleep'}, title: 'Sleep timer lives here', text: 'Set it once and forget it.'};

  it('a step can point at a command\'s tile: the menu opens, the tile is spotlit, and pressing it does nothing', async () => {
    const r = await rig({steps: (defs) => [sleepStep, ...defs]});
    expect(r.nook.drivers.tutorial.steps(r.f).map(s => s.id)[0]).to.equal('sleep');
    r.f.tour('sleep');
    expect(await until(r.showing)).to.equal(true);
    expect(r.title()).to.equal('Sleep timer lives here');
    expect(r.menu().open, 'the tour opened the menu').to.equal(true);
    const tile = r.menu().querySelector('.tile[data-name="t.sleep"]');
    const spot = () => { const p = centre(tile); return r.topAt(p.x, p.y)?.getAttribute?.('part'); }; // null while the menu is still moving into place
    expect(await until(() => spot() === 'hole'), 'the tile is in a spotlight').to.equal(true);
    const c = centre(tile);
    const ring = r.q('.x3tour-hole').getBoundingClientRect(), tr = tile.getBoundingClientRect();
    expect(ring.left <= tr.left && ring.right >= tr.right && ring.top <= tr.top && ring.bottom >= tr.bottom, 'the hole holds the tile').to.equal(true);
    await executeServerCommand('mouse', {type: 'click', ...c});
    expect(ran, 'looking, not pressing').to.not.include('sleep');
    expect(r.menu().open, 'the menu stays open under the tour').to.equal(true);
    expect(r.q('[part=next]').hidden, 'a spotlight to look at: Got it').to.equal(false);
    r.click('next');
    expect(await until(() => /^Click the nook/.test(r.text()))).to.equal(true);
  });

  it('app steps are appended after the built-in ones, added with add(), and may point at a group or a quick slot', async () => {
    const r = await rig({steps: [{id: 'grp', target: {group: 'Display'}, title: 'Display', text: 'Looks.'}, {id: 'q1', target: {quick: 1}, title: 'First quick', text: 'Play.'}]});
    const ids = () => r.nook.drivers.tutorial.steps(r.f).map(s => s.id);
    expect(ids().slice(-2)).to.deep.equal(['grp', 'q1']);
    const off = r.nook.drivers.tutorial.add({id: 'extra', title: 'Extra', text: 'More.', target: {handle: true}}, {after: 'tap'});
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
      r.click('end');
      await until(() => !r.showing());
    }
  });

  it('the callout stays out of a swipe\'s path on a phone; at 320 px and 200% text its controls sit on one row with nothing cut off', async () => {
    const r = await rig({kind: 'touch'});
    await size(r, 320, 640);
    r.f.tour('across');
    expect(await until(r.showing)).to.equal(true);
    await frames(3);
    const m = centre(r.f.handle.firstElementChild);
    expect(r.callout().getBoundingClientRect().bottom, 'clear of the handle and the swipe from it').to.be.below(m.y - 120);
    r.doc.documentElement.style.fontSize = '200%';
    for (const id of ['across', 'hold']) {
      if (id !== 'across') { r.f.tour(id); await until(() => r.showing() && /^Hold/.test(r.text())); }
      await frames(4);
      const c = r.callout().getBoundingClientRect(), line = r.q('.x3tour-line'), x = r.q('[part=end]').getBoundingClientRect();
      expect(c.left >= -1 && c.right <= 321 && c.top >= -1 && c.bottom <= 641, `${id}: on screen`).to.equal(true);
      expect(x.left >= -1 && x.right <= 321 && x.top >= -1 && x.bottom <= 641, `${id}: the ✕ on screen`).to.equal(true);
      expect(x.right <= c.left || c.right <= x.left || x.bottom <= c.top || c.bottom <= x.top, `${id}: the ✕ is off the card`).to.equal(true);
      expect(r.callout().querySelectorAll('button:not([hidden])').length, `${id}: a step to do is just the text`).to.equal(0);
      expect(line.scrollWidth <= line.clientWidth + 1, `${id}: no text cut off sideways`).to.equal(true);
      if (line.scrollHeight > line.clientHeight + 1) expect(r.win.getComputedStyle(line).overflowY, `${id}: a line too tall scrolls`).to.equal('auto');
      r.click('end');
      await until(() => !r.showing());
    }
    r.f.tour('menu');
    expect(await until(() => r.showing() && !r.q('[part=next]').hidden)).to.equal(true);
    await frames(6);
    const c = r.callout().getBoundingClientRect(), btns = ['next'].map(p => r.q(`[part=${p}]`));
    for (const b of btns) { const br = b.getBoundingClientRect(); expect(b.scrollWidth <= b.clientWidth + 1 && br.left >= c.left - 1 && br.right <= c.right + 1, `${b.getAttribute('part')} whole and inside`).to.equal(true); }
    r.click('end');
  });

  it('at every nook spot the ✕ stays off the handle\'s hole: a top-end handle sends it to the other top corner', async () => {
    const r = await rig();
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    for (const spot of r.f.spots) {
      await r.f.setPosition(spot);
      r.f.tour('tap');
      expect(await until(() => r.showing() && r.q('.x3tour-hole:not([hidden])')), `${spot}: shown`).to.not.equal(null);
      await frames(3);
      const x = r.q('[part=end]').getBoundingClientRect(), hole = r.q('.x3tour-hole:not([hidden])').getBoundingClientRect(), w = r.win.innerWidth;
      expect(hit(x, hole), `${spot}: the ✕ is off the hole`).to.equal(false);
      const corner = `${x.top < r.win.innerHeight / 2 ? 'top' : 'bottom'}-${x.left < w / 2 ? 'left' : 'right'}`;
      expect(corner, `${spot}: its corner`).to.equal(spot === 'top-right' ? 'top-left' : 'top-right');
      r.click('end');
      await until(() => !r.showing());
    }
  });

  it('the handle is never a Tab stop in the tour', async () => {
    const r = await rig();
    r.f.tour('find');
    expect(await until(r.showing)).to.equal(true);
    const seen = new Set();
    for (let i = 0; i < 7; i++) { r.key({key: 'Tab', code: 'Tab'}); await frames(1); const a = deep(r.doc); seen.add(a?.classList?.contains('handle') ? 'handle' : a?.getAttribute?.('part') ?? a?.localName); }
    expect([...seen]).to.not.include('handle');
    expect(seen.size, 'it did cycle').to.be.above(1);
    r.click('end');
  });

  it('the first-run hint steps aside when the tour starts', async () => {
    const r = await rig();
    expect(await until(() => r.hint()), 'the hint shows').to.not.equal(null);
    r.f.tour();
    expect(await until(r.showing)).to.equal(true);
    expect(await until(() => !r.hint() || r.win.getComputedStyle(r.hint()).visibility === 'hidden'), 'and is out of sight under the tour').to.equal(true);
    r.click('end');
  });

  it('the move step spotlights the nook options once they open, and the callout stays off them; Escape closes an open list before it skips the tour', async () => {
    const r = await rig();
    r.f.tour('move');
    expect(await until(() => r.showing() && /^Drag the nook/.test(r.text()))).to.equal(true);
    r.f.open('options');
    expect(await until(() => r.f.root.querySelector('x3-menu')?.open)).to.equal(true);
    const row = [...r.f.root.querySelectorAll('x3-menu button')].find(b => b.textContent.includes('Move nook'));
    expect(await until(() => { const h = r.q('.x3tour-hole')?.getBoundingClientRect(), b = row.getBoundingClientRect(); return h && !r.q('.x3tour-hole').hidden && h.left <= b.left && h.right >= b.right && h.top <= b.top && h.bottom >= b.bottom; }), 'the Move nook row is in the hole').to.equal(true);
    expect(await until(() => !hit(r.callout().getBoundingClientRect(), row.getBoundingClientRect())), 'the card is not over the row').to.equal(true);
    r.click('end');
    await until(() => !r.showing());
    const q = await rig();
    q.f.tour('across');
    expect(await until(() => q.showing() && /for your quick items/.test(q.text()))).to.equal(true);
    q.key({key: 'ArrowRight', code: 'ArrowRight', altKey: true});
    expect(await until(() => q.f.root.querySelector('.kn:popover-open'))).to.not.equal(null);
    q.key({key: 'Escape', code: 'Escape'});
    expect(await until(() => !q.f.root.querySelector('.kn:popover-open')), 'the list closed').to.equal(true);
    expect(q.showing(), 'the tour is still up').to.equal(true);
    expect(await until(() => /for the groups/.test(q.text())), 'and moved on: the list was tried').to.equal(true);
    q.click('end');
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
      for (const e of [r.menu().shadowRoot.querySelector('[part=grip]'), r.menu().querySelector('.pk'), r.menu().querySelector('.qs:not([hidden])')]) { const b = e?.getBoundingClientRect(); if (b?.height) out.push(b); }
    }
    return out;
  };

  for (const [kind, w, h, text] of [['touch', 320, 640, ''], ['touch', 320, 640, '200%'], ['touch', 390, 844, ''], ['desktop', 704, 416, ''], ['desktop', 704, 416, '200%']]) {
    it(`${kind} ${w}x${h}${text ? ` at ${text} text` : ''}: on every step the card is on screen, clear of what it explains, its line scrolls in a small room and its buttons are whole`, async () => {
      const r = await rig({kind});
      await size(r, w, h);
      if (text) r.doc.documentElement.style.fontSize = text;
      await frames(3);
      const ids = r.tut.steps(r.f).map(s => s.id);
      expect(ids.length).to.be.above(4);
      for (const id of ids) {
        r.f.tour(id);
        expect(await until(() => r.showing() && r.q('[part=text]') && !r.callout().hidden), `${id}: shown`).to.equal(true);
        if (id === 'menu') expect(await until(() => r.menu()?.open), `${id}: the menu is open`).to.equal(true);
        await still(r);
        const c = r.callout().getBoundingClientRect(), say = m => `${kind} ${w}x${h} ${text} ${id}: ${m}`;
        expect(c.left >= -1 && c.top >= -1 && c.right <= w + 1 && c.bottom <= h + 1, say(`on screen (${Math.round(c.left)},${Math.round(c.top)} ${Math.round(c.width)}x${Math.round(c.height)})`)).to.equal(true);
        for (const t of targets(r, true)) expect(hit(c, t), say(`clear of ${Math.round(t.left)},${Math.round(t.top)} ${Math.round(t.width)}x${Math.round(t.height)}`)).to.equal(false);
        // an arrow, when the card has one, ends by a spotlit target: its tip is the gap (4 px) off a hole's outline
        const sh = shapeOf(r.callout());
        if (sh?.tip) {
          const off = h0 => { const b = h0.getBoundingClientRect(); return Math.hypot(Math.max(b.left - sh.tip.x, 0, sh.tip.x - b.right), Math.max(b.top - sh.tip.y, 0, sh.tip.y - b.bottom)); };
          expect([...r.host().shadowRoot.querySelectorAll('.x3tour-hole:not([hidden])')].some(h0 => Math.abs(off(h0) - 4) <= 1.5), say('the arrow ends 4 px off a spotlit target')).to.equal(true);
        }
        const xb = r.q('[part=end]').getBoundingClientRect();
        expect(xb.left >= -1 && xb.top >= -1 && xb.right <= w + 1 && xb.bottom <= h + 1, say('the ✕ is on screen')).to.equal(true);
        expect(hit(c, xb), say('the card is clear of the ✕')).to.equal(false);
        for (const t of targets(r, true).slice(0, r.host().shadowRoot.querySelectorAll('.x3tour-hole:not([hidden])').length)) expect(hit(xb, t), say('the ✕ is clear of the holes')).to.equal(false);
        const btns = ['next'].map(p => r.q(`[part=${p}]`)).filter(b => !b.hidden);
        for (const b of btns) {
          const br = b.getBoundingClientRect();
          expect(b.scrollWidth <= b.clientWidth + 1 && br.right <= c.right + 1 && br.left >= c.left - 1 && br.bottom <= c.bottom + 1, say(`${b.getAttribute('part')} is whole and inside the card ${JSON.stringify([b.scrollWidth, b.clientWidth, br.left, br.right, br.top, br.bottom, c.left, c.right, c.top, c.bottom, r.callout().hasAttribute('data-bar'), r.callout().style.maxBlockSize, r.callout().style.maxInlineSize])}`)).to.equal(true);
          expect(r.win.getComputedStyle(b).whiteSpace, say('labels never break mid-word')).to.equal('nowrap');
        }
        const body = r.q('.x3tour-line');
        if (body.scrollHeight > body.clientHeight + 1) expect(r.win.getComputedStyle(body).overflowY, say('a body too tall for its room scrolls')).to.equal('auto');
        r.click('end');
        await until(() => !r.showing());
      }
    });
  }

  for (const [kind, w, h, text] of [['touch', 320, 640, ''], ['desktop', 704, 416, '200%']]) { // at 200% text on a phone the lighter card fits beside the menu: no bar
    it(`${kind} ${w}x${h}${text ? ` at ${text} text` : ''}: with no room beside the menu the card is a one-line bar in the free strip, all of its line on a press, and the sheet is capped only when no strip is big enough`, async () => {
      const r = await rig({kind});
      await size(r, w, h);
      if (text) r.doc.documentElement.style.fontSize = text;
      await frames(3);
      r.f.tour('menu');
      expect(await until(() => r.showing() && r.menu()?.open)).to.equal(true);
      await still(r);
      const card = () => r.callout().getBoundingClientRect(), say = m => `${kind} ${w}x${h} ${text}: ${m}`;
      // the card takes any strip of 120 px or more beside the menu (the 16 px dot leaves Firefox's shorter menu such a strip above it at
      // 704x416): then there is room, and it is a whole card clear of the menu, not a bar
      const m = r.menu().getBoundingClientRect();
      if (!r.callout().hasAttribute('data-bar') && m.top - card().bottom >= 0 && card().height >= 120) return;
      expect(r.callout().hasAttribute('data-bar'), say('a bar')).to.equal(true);
      expect(r.callout().dataset.x3Arrow, say('a bar has no arrow')).to.equal('');
      const line = r.q('.x3tour-line');
      expect(r.win.getComputedStyle(line).whiteSpace, say('the line is cut to one row')).to.equal('nowrap');
      expect(r.callout().getAttribute('aria-describedby').split(' '), say('the whole text describes the card')).to.include(r.q('[part=text]').id);
      expect(card().height, say('one line')).to.be.below(90);
      expect(hit(card(), surface(r.menu())), say('clear of the menu')).to.equal(false);
      expect(card().top >= -1 && card().bottom <= h + 1 && card().left >= -1 && card().right <= w + 1, say('on screen')).to.equal(true);
      for (const b of [...r.callout().querySelectorAll('button')].filter(b => !b.hidden && b.offsetWidth)) { const br = b.getBoundingClientRect(); expect(br.left >= card().left - 1 && br.right <= card().right + 1, say(`${b.getAttribute('part')} inside the bar`)).to.equal(true); }
      if (kind === 'desktop' || h < 700) expect(r.menu().style.getPropertyValue('--x3nk-cap') !== '' || surface(r.menu()).top > card().bottom || surface(r.menu()).bottom < card().top, say('the menu leaves the bar a strip')).to.equal(true);
      line.click();
      await frames(4);
      expect(r.win.getComputedStyle(line).whiteSpace, say('all of the line on a press')).to.equal('normal');
      expect(card().top >= -1 && card().bottom <= h + 1, say('the open card is on screen')).to.equal(true);
      line.click();
      await frames(4);
      expect(r.win.getComputedStyle(line).whiteSpace).to.equal('nowrap');
      r.click('next');
      await until(() => !/^(Arrow keys move|Your quick items are on top)/.test(r.text()));
      expect(r.menu()?.style.getPropertyValue('--x3nk-cap') ?? '', say('the cap is gone with the step')).to.equal('');
      r.click('end');
    });
  }

  it('a card with room beside the menu stays a card: no bar, no cap', async () => {
    const r = await rig({kind: 'desktop'});
    await size(r, 1024, 700);
    r.f.tour('menu');
    expect(await until(() => r.showing() && r.menu()?.open)).to.equal(true);
    await still(r);
    expect(r.callout().hasAttribute('data-bar')).to.equal(false);
    expect(r.menu().style.getPropertyValue('--x3nk-cap')).to.equal('');
    r.click('end');
  });

  it('nook surfaces opened during a step never cover the card: the hold-Alt panel (Numbered quick items) and the Move nook outlines and caption', async () => {
    const r = await rig({kind: 'desktop', steps: defs => defs.map(s => (s.id === 'digits' ? {...s, listen: undefined, advance: 'next'} : s))}); // the step stays while the panel is up
    await size(r, 704, 416);
    r.f.tour('digits');
    expect(await until(() => r.showing() && /^Hold Alt/.test(r.text()))).to.equal(true);
    r.key({key: 'Alt', code: 'AltLeft', altKey: true});
    expect(await until(() => r.f.root.querySelector('.qh:popover-open'), 5000), 'the hold panel is up').to.not.equal(null);
    await frames(8);
    const panel = r.f.root.querySelector('.qh .card').getBoundingClientRect();
    const c0 = r.callout().getBoundingClientRect();
    expect(hit(c0, panel), 'the card is clear of the panel').to.equal(false);
    expect(r.topAt(c0.left + c0.width / 2, c0.top + c0.height / 2)?.getRootNode(), 'and nothing paints over it').to.equal(r.host().shadowRoot);
    r.key({key: 'Alt', code: 'AltLeft', altKey: false}, 'keyup');
    r.click('end');
    await until(() => !r.showing());

    const m = await rig({kind: 'desktop'});
    await size(m, 704, 416);
    m.f.tour('move');
    expect(await until(() => m.showing() && /^Drag the nook/.test(m.text()))).to.equal(true);
    m.f.open('options');
    expect(await until(() => m.f.root.querySelector('x3-menu')?.open)).to.equal(true);
    [...m.f.root.querySelectorAll('x3-menu button')].find(b => b.textContent.includes('Move nook')).click();
    expect(await until(() => m.f.root.querySelector('.mv:popover-open .cp'), 4000), 'the move caption is up').to.not.equal(null);
    await frames(8);
    const cp = m.f.root.querySelector('.mv .cp').getBoundingClientRect(), c = m.callout().getBoundingClientRect();
    expect(hit(c, cp), 'the card is clear of the caption').to.equal(false);
    expect(m.topAt(c.left + c.width / 2, c.top + c.height / 2)?.getRootNode(), 'the card is on top').to.equal(m.host().shadowRoot);
    m.click('end');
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

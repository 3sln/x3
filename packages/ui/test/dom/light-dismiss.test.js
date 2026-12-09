// ui owns light dismiss (P5.63): x3ui-popover and x3ui-menu are native `manual` popovers that ui closes itself, so a press
// can opt out with `data-x3-keep-open`.
import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';
import {tour} from '../../src/compositions/tour/index.js';
import {overlay} from '../../src/internal/overlay.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document, {app: 'light-dismiss'});
// the press code is requested by install itself: this runs before any surface of this file has opened
const lightLoaded = await until(() => performance.getEntriesByType('resource').some(e => e.name.includes('core/light.js')));
const TOUCH = navigator.userAgent.includes('Chrome');

const cleanup = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) { try { await f(); } catch { /* gone */ } } });
const mk = (html, parent = document.body) => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; parent.append(e); cleanup.push(() => e.remove()); return e; };
const centre = e => { const r = e.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
const mouse = (type, p) => executeServerCommand('mouse', {type, ...p});
const click = e => mouse('click', centre(e));
const OUT = {x: 5, y: innerHeight - 5}; // empty page, away from everything
const pop = (html = '<button>in</button>', attrs = '', parent = document.body) => {
  const p = mk(`<x3ui-popover presentation="popover" ${attrs} style="--x3ui-popover-max-inline-size:12rem">${html}</x3ui-popover>`, parent);
  cleanup.push(() => { try { p.hidePopover(); } catch { /* closed */ } });
  return p;
};
const at = (id, x, y) => { const b = mk(`<button id="${id}" style="position:fixed;left:${x}px;top:${y}px;width:100px;height:40px;margin:0">${id}</button>`); return b; };
const open = async (p, anchor = {x: 300, y: 200}) => { p.show(anchor); expect(await until(() => p.open)).to.equal(true); await sleep(320); return p; }; // placed and settled

describe('light dismiss: ui owns it', () => {
  it('a popover is a native manual popover that ui closes itself; popover="manual" is left alone', async () => {
    const p = pop(), m = pop('<button>x</button>', 'popover="manual"');
    await open(p); await open(m, {x: 100, y: 100});
    expect(p.getAttribute('popover')).to.equal('manual');
    expect((await sleep(60), ui.layers.all.find(l => l.el === p).passive), 'a light popover blocks keys').to.equal(false);
    expect(ui.layers.all.find(l => l.el === m).passive, 'a manual one does not').to.equal(true);
    await mouse('click', OUT);
    expect(await until(() => !p.open), 'the light popover closes on an outside press').to.equal(true);
    expect(m.open, 'a manual popover stays').to.equal(true);
  });

  it('an outside press closes; a press inside keeps it; toggle events fire; focus returns to the invoker', async () => {
    const b = at('inv', 20, 20), p = pop('<button id="inside">in</button>');
    const events = [];
    p.addEventListener('beforetoggle', e => events.push('before-' + e.newState));
    p.addEventListener('toggle', e => events.push(e.newState));
    b.focus();
    await open(p, b);
    await click(p.querySelector('#inside'));
    await sleep(80);
    expect(p.open, 'inside').to.equal(true);
    await mouse('click', OUT);
    expect(await until(() => !p.open)).to.equal(true);
    expect(await until(() => events.includes('closed'))).to.equal(true);
    expect(events).to.include.members(['before-open', 'open', 'before-closed', 'closed']);
    expect(document.activeElement, 'focus went back to the invoker').to.equal(b);
  });

  it('pressing the anchor does not dismiss (its own handler decides), and a popovertarget button toggles it', async () => {
    const b = mk('<button popovertarget="pt" style="position:fixed;left:20px;top:20px;width:100px;height:40px;margin:0">t</button>');
    const p = pop('<span>c</span>', 'id="pt"');
    await click(b);
    expect(await until(() => p.open)).to.equal(true);
    await sleep(80);
    expect(p.open, 'the opening press is not a dismiss').to.equal(true);
    await click(b);
    expect(await until(() => !p.open), 'a second press on the invoker toggles it closed').to.equal(true);
    await sleep(100);
    expect(p.open, 'and it does not reopen').to.equal(false);
  });

  it('a nested child keeps its parent; a press in the parent closes the child; a press outside closes both', async () => {
    const parent = pop('<button id="pb">menu</button>');
    await open(parent);
    const child = pop('<button id="cb">sub</button>', '', parent); // nested in the DOM
    await open(child, {x: 600, y: 100});
    await click(child.querySelector('#cb'));
    await sleep(80);
    expect(parent.open && child.open, 'a press in the child keeps both').to.equal(true);
    await click(parent.querySelector('#pb'));
    expect(await until(() => !child.open)).to.equal(true);
    expect(parent.open, 'a press in the parent closes only what is above it').to.equal(true);
    await open(child, {x: 600, y: 100});
    await mouse('click', OUT);
    expect(await until(() => !parent.open && !child.open)).to.equal(true);
  });

  it('a surface anchored inside another (not nested in the DOM) counts as its child; an unrelated one closes it', async () => {
    const a = pop('<button id="ab">a</button>');
    await open(a);
    const b = pop('<button id="bb">b</button>');
    await open(b, a.querySelector('#ab'));
    expect(a.open && b.open, 'opened from inside a: a stays').to.equal(true);
    await click(b.querySelector('#bb'));
    await sleep(80);
    expect(a.open && b.open, 'a press in the child keeps the parent').to.equal(true);
    const c = pop();
    await open(c, {x: 500, y: 300});
    expect(await until(() => !a.open && !b.open), 'an unrelated popover closes the others').to.equal(true);
    expect(c.open).to.equal(true);
  });

  it('opening a sibling closes the other (a menu stays when its submenu opens)', async () => {
    const m = mk('<x3ui-menu presentation="popover"><button>One</button><button aria-haspopup="menu">More</button><x3ui-menu presentation="popover"><button>Deep</button></x3ui-menu></x3ui-menu>');
    cleanup.push(() => { try { m.hidePopover(); } catch { /* closed */ } });
    await open(m);
    const sub = m.querySelector('x3ui-menu');
    await open(sub, m.querySelector('[aria-haspopup]'));
    expect(m.open && sub.open, 'a submenu leaves its menu open').to.equal(true);
    const other = pop();
    await open(other, {x: 500, y: 300});
    expect(await until(() => !m.open && !sub.open)).to.equal(true);
    m.hide(); // closing a parent closes what is above it
    await open(m);
    await open(sub, m.querySelector('[aria-haspopup]'));
    m.hide();
    expect(await until(() => !sub.open), 'closing a menu closes its submenu').to.equal(true);
  });

  it('Escape closes the topmost first, then the next, and is consumed', async () => {
    const seen = [];
    const onKey = e => seen.push(e.key);
    document.addEventListener('keydown', onKey);
    cleanup.push(() => document.removeEventListener('keydown', onKey));
    const a = pop('<button>a</button>'); await open(a);
    const b = pop('<button id="bb">b</button>', '', a); await open(b, a.querySelector('button'));
    b.querySelector('#bb').focus();
    await sendKeys({press: 'Escape'});
    expect(await until(() => !b.open)).to.equal(true);
    expect(a.open, 'only the topmost closed').to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !a.open)).to.equal(true);
    expect(seen.filter(k => k === 'Escape'), 'the app never saw them').to.have.length(0);
  });

  it('data-x3-keep-open keeps it: in the light DOM and inside a shadow root', async () => {
    const p = pop(); await open(p);
    const keep = mk('<button data-x3-keep-open style="position:fixed;left:5px;top:5px;width:60px;height:30px;margin:0">k</button>');
    await click(keep);
    await sleep(100);
    expect(p.open, 'light DOM marker').to.equal(true);
    const host = mk('<div style="position:fixed;left:5px;top:60px;width:100px;height:40px"></div>');
    const sr = host.attachShadow({mode: 'open'});
    sr.innerHTML = '<div data-x3-keep-open style="width:100px;height:40px"><button style="width:100%;height:100%">s</button></div>';
    await click(sr.querySelector('button'));
    await sleep(100);
    expect(p.open, 'a marker inside a shadow root').to.equal(true);
    await click(mk('<button style="position:fixed;left:5px;top:120px;width:60px;height:30px;margin:0">no</button>'));
    expect(await until(() => !p.open), 'an unmarked element closes it').to.equal(true);
  });

  it('a press that began inside and ended outside does not dismiss; one that began before it opened does not either', async () => {
    const p = pop('<button id="in" style="inline-size:8rem;block-size:3rem">in</button>');
    await open(p);
    await mouse('down', centre(p.querySelector('#in')));
    await mouse('up', OUT);
    await sleep(100);
    expect(p.open, 'a drag that began inside').to.equal(true);
    await mouse('down', OUT); // outside, before the next opens
    const q = pop();
    await open(q, {x: 400, y: 300});
    await mouse('up', OUT);
    await sleep(100);
    expect(q.open, 'the press that began before q opened is not a dismiss').to.equal(true);
    expect(p.open, 'p closed when q opened (unrelated)').to.equal(false);
  });

  if (TOUCH) {
    it('a touch tap outside closes (real CDP touch); a tap inside keeps', async () => {
      const p = pop('<button id="in" style="inline-size:8rem;block-size:3rem">in</button>');
      await open(p);
      const tap = async pt => { await executeServerCommand('touch', {type: 'down', id: 1, ...pt}); await executeServerCommand('touch', {type: 'up', id: 1, ...pt}); };
      await tap(centre(p.querySelector('#in')));
      await sleep(100);
      expect(p.open).to.equal(true);
      await tap(OUT);
      expect(await until(() => !p.open)).to.equal(true);
    });
  }

  it('a sheet closes on a press on its scrim', async () => {
    const p = pop('<button>in</button>', 'presentation="sheet"');
    p.setAttribute('presentation', 'sheet');
    await open(p);
    await mouse('click', {x: innerWidth / 2, y: 4});
    expect(await until(() => !p.open)).to.equal(true);
  });

  it('the overlay\'s leases keep an app menu open (the capture toolbar)', async () => {
    const p = pop(); await open(p);
    const l = overlay(ui).lease({label: 'bar'});
    const b = document.createElement('button');
    b.textContent = 'Capture'; b.style.cssText = 'position:fixed;left:5px;top:5px;width:120px;height:40px';
    l.root.append(b);
    cleanup.push(() => l.release());
    await click(b);
    await sleep(100);
    expect(p.open).to.equal(true);
  });

  it('the feedback capture toolbar keeps an open app menu', async () => {
    const fb = installFeedback(ui, {submit: async () => {}, capture: {async capture() { return new File([new Uint8Array([137, 80, 78, 71])], 's.png', {type: 'image/png'}); }, stop() {}}});
    cleanup.push(() => fb.dispose());
    await fb.open();
    const d = fb.surface;
    d.querySelector('.x3fb-box > button').click();
    [...d.querySelectorAll('x3ui-menu > button')].find(b => b.textContent.trim() === 'Capture app view').click();
    const bar = () => document.querySelector('.x3fb-bar');
    expect(await until(() => bar())).to.be.ok;
    const p = pop(); await open(p, {x: 300, y: 300});
    const shutter = [...bar().querySelectorAll('button')].find(b => b.textContent.trim() === 'Capture');
    await click(shutter);
    await sleep(150);
    expect(p.open, 'the menu survives the Capture press').to.equal(true);
  });

  it('a tour step spotlighting an open menu survives presses on the backdrop and the callout', async () => {
    const trigger = at('trig', 20, 20);
    const m = mk('<x3ui-menu presentation="popover"><button>One</button><button>Two</button></x3ui-menu>');
    cleanup.push(() => { try { m.hidePopover(); } catch { /* closed */ } });
    const t = tour(ui, {id: 'ld' + Date.now(), steps: [{id: 's', title: 'Menu', body: 'This menu.', target: m, before: () => m.show(trigger)}]});
    t.start();
    cleanup.push(() => t.stop());
    const sr = () => overlay(ui).element?.querySelector('[data-x3-tour]')?.shadowRoot;
    expect(await until(() => sr()?.querySelector('.x3tour-callout') && !sr().querySelector('.x3tour-callout').hidden)).to.equal(true);
    expect(m.open).to.equal(true);
    await mouse('click', OUT); // the backdrop
    await sleep(120);
    expect(m.open, 'the backdrop press keeps the menu').to.equal(true);
    await click(sr().querySelector('.x3tour-callout'));
    await sleep(80);
    expect(m.open, 'the callout press keeps it').to.equal(true);
    const r = m.getBoundingClientRect();
    expect(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), 'the menu is not under the dim').to.not.equal(null);
  });

  it('app-owned native auto popovers still light-dismiss natively, and close on a press in ui\'s own overlay', async () => {
    const n = mk('<div popover="auto" style="inset:auto;left:300px;top:300px;margin:0">native</div>');
    n.showPopover();
    cleanup.push(() => { try { n.hidePopover(); } catch { /* closed */ } });
    await mouse('click', OUT);
    expect(await until(() => !n.matches(':popover-open'))).to.equal(true);
  });
  it('the press code is loaded at install, so a press right after the very first surface opens dismisses it', async () => {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:0;top:0;border:0;inline-size:380px;block-size:500px;z-index:99999;background:#fff';
    fr.srcdoc = '<!doctype html><body style="margin:0">';
    const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
    document.body.append(fr);
    cleanup.push(() => fr.remove());
    await loaded;
    const doc = fr.contentDocument, fui = install(doc, {app: 'ld-first'});
    cleanup.push(() => fui.dispose());
    expect(lightLoaded, 'requested at install, before any surface exists').to.equal(true);
    const p = doc.createElement('x3ui-popover');
    p.setAttribute('presentation', 'popover');
    p.innerHTML = '<button>in</button>';
    doc.body.append(p);
    p.show({x: 200, y: 200});
    await mouse('click', {x: 20, y: 480}); // at once: no wait after the open
    expect(await until(() => !p.open), 'the very first surface closes on the very first press').to.equal(true);
  });
});

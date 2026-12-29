// Touch mode (P5.60): `install(doc, {input: 'touch'})` makes a document behave as touch whatever pointer drives it (a phone
// demo, a kiosk), and hover only means hover everywhere else (a finger opens no hover surface, leaves no hover style).
// Pages are iframes at the page's top-left, so a point in the iframe is the same point on the page for the real mouse.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {hover} from '../../src/core/tokens.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {medium} from '../../src/compositions/nook/tutorial.js';
import {phone} from './nook-phone.js';
import {sheet} from '../../src/core/sheet.js';
import {enter} from './nook-swipe.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x: Math.round(x), y: Math.round(y)});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x: Math.round(x), y: Math.round(y)});
const centre = e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };

const made = [];
afterEach(async () => { for (const f of made.splice(0).reverse()) { try { await f(); } catch { /* gone */ } } });

/** A page in an iframe at the top-left corner; `input: 'touch'` installs it in touch mode. */
async function page(input, html = '', left = 0) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:${left}px;top:0;border:0;inline-size:380px;block-size:500px;z-index:99999;background:#fff`;
  fr.srcdoc = `<!doctype html><body style="margin:0;padding:24px">${html}`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app: 'tm', input});
  made.push(() => { ui.dispose(); fr.remove(); });
  if (input) { // the pointer rewrite is a lazy module: wait until it is on
    let seen = '';
    doc.addEventListener('pointermove', e => { seen = e.pointerType; });
    expect(await until(() => { doc.dispatchEvent(new win.PointerEvent('pointermove', {pointerType: 'mouse'})); return seen === 'touch'; })).to.equal(true);
  }
  await frames(2);
  const at = e => { const r = e.getBoundingClientRect(), o = fr.getBoundingClientRect(); return {x: o.left + r.left + r.width / 2, y: o.top + r.top + r.height / 2}; }; // an element's centre on the page
  return {fr, doc, win, ui, at, $: s => doc.querySelector(s)};
}
const tipOpen = doc => [...doc.querySelectorAll('x3-tooltip')].some(t => t.matches(':popover-open'));
const ICON = '<button id="b" class="x3-secondary" aria-label="Save" style="width:60px;height:44px"></button>';

describe('touch mode: the document behaves as touch', () => {
  it('the input queries answer a finger, the root says so, touch targets are used; outside touch mode nothing changes', async () => {
    const t = await page('touch'), d = await page();
    expect(t.ui.env().touch).to.equal(true);
    expect(t.ui.env().hover).to.equal(false);
    expect(t.ui.mq('(any-pointer:fine)')).to.equal(false);
    expect(t.ui.mq('(any-pointer: coarse)')).to.equal(true);
    expect(t.ui.mq('(prefers-reduced-motion:reduce)'), 'other queries are real').to.equal(t.win.matchMedia('(prefers-reduced-motion:reduce)').matches);
    expect(t.doc.documentElement.getAttribute('data-x3-input')).to.equal('touch');
    expect(d.doc.documentElement.hasAttribute('data-x3-input')).to.equal(false);
    expect(d.ui.env().touch, 'a desktop browser is not touch').to.equal(false);
    const hit = p => t.win.getComputedStyle(p.doc.documentElement).getPropertyValue('--x3-hit');
    expect(hit(t), 'the touch target token').to.not.equal(hit(d));
    expect(t.ui.env().touch && medium(t.ui), 'the nook tour picks its steps from the same place').to.equal('touch');
    expect(medium(d.ui)).to.equal('desktop');
  });

  it('every pointer event says touch: hover, press, click', async () => {
    const t = await page('touch', ICON), d = await page(undefined, ICON, 400);
    for (const [p, want] of [[t, 'touch'], [d, 'mouse']]) {
      const seen = {};
      for (const k of ['pointerover', 'pointermove', 'pointerdown', 'pointerup', 'click']) p.$('#b').addEventListener(k, e => { seen[k] = e.pointerType; });
      const c = p.at(p.$('#b'));
      await mouse('move', c.x, c.y);
      await mouse('click', c.x + 1, c.y);
      await until(() => seen.click);
      expect(seen, want).to.deep.equal({pointerover: want, pointermove: want, pointerdown: want, pointerup: want, click: want});
    }
  });

  it('no tooltip in touch mode: not on hover (light DOM or a shadow root, moving between two buttons), not on a held press; outside touch mode a hover still does', async () => {
    const t = await page('touch', `${ICON}<div id="host"></div>`), d = await page(undefined, ICON, 400);
    let c = d.at(d.$('#b'));
    await mouse('move', c.x, c.y);
    expect(await until(() => tipOpen(d.doc)), 'a mouse hover shows the tooltip').to.equal(true);
    // two icon buttons in one shadow root: an over/out between them never reaches the window, where touch mode rewrites the pointer
    const root = t.$('#host').attachShadow({mode: 'open'});
    root.innerHTML = '<button id="x" aria-label="One" style="width:60px;height:44px"></button><button id="y" aria-label="Two" style="width:60px;height:44px"></button>';
    for (const el of [t.$('#b'), root.getElementById('x'), root.getElementById('y')]) {
      c = t.at(el);
      await mouse('move', c.x, c.y);
      await sleep(800);
      expect(tipOpen(t.doc), `no hover tooltip in touch mode (${el.id})`).to.equal(false);
    }
    await mouse('down', c.x, c.y);
    await sleep(900);
    expect(tipOpen(t.doc), 'a held press names nothing').to.equal(false);
    await mouse('up', c.x, c.y);
  });

  it('hover styles are off in touch mode, in the light DOM and in shadow roots; on without it', async () => {
    const html = '<button id="b" class="x3-secondary" style="width:80px;height:44px">Go</button><div id="host" style="width:80px;height:44px"></div>';
    const t = await page('touch', html), d = await page(undefined, html, 400);
    const res = {};
    for (const [k, p] of [['touch', t], ['plain', d]]) {
      const root = p.$('#host').attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [sheet(`b{display:block;inline-size:100%;block-size:100%;background:rgb(0,0,255)}${hover('b:hover{background:rgb(255,0,0)}')}`)(root)];
      root.innerHTML = '<b></b>';
      res[k] = {root, b: p.$('#b')};
      const c = p.at(res[k].b);
      await mouse('move', c.x, c.y);
      await sleep(250);
      res[k].light = p.win.getComputedStyle(res[k].b).backgroundImage;
      const h = p.at(p.$('#host'));
      await mouse('move', h.x, h.y);
      await sleep(250);
      res[k].shadow = p.win.getComputedStyle(root.querySelector('b')).backgroundColor;
    }
    expect(res.plain.light, 'a hovered button').to.contain('gradient');
    expect(res.touch.light, 'no hover style in touch mode').to.equal('none');
    expect(res.plain.shadow).to.equal('rgb(255, 0, 0)');
    expect(res.touch.shadow, 'shadow roots too').to.equal('rgb(0, 0, 255)');
  });

  it('a select opens as a sheet under a mouse click, a popover without touch mode', async () => {
    const make = async input => {
      const p = await page(input);
      installSelect(p.ui);
      const el = p.doc.createElement('x3-select');
      el.setAttribute('aria-label', 'Items');
      el.options = [{value: 'a', label: 'Apple'}, {value: 'b', label: 'Banana'}];
      p.doc.body.append(el);
      await frames(2);
      const c = p.at(el.shadowRoot.querySelector('.trigger'));
      await mouse('click', c.x, c.y);
      expect(await until(() => el.open)).to.equal(true);
      await frames(3);
      return el.shadowRoot.querySelector('x3-popover').presentation;
    };
    expect(await make('touch')).to.equal('sheet');
    expect(await make()).to.equal('popover');
  });

  it('in touch mode a press on a select sheet\'s scrim closes it and never reaches the page under it', async () => {
    const p = await page('touch', '<button id="pg" style="position:fixed;left:0;top:0;width:100%;height:120px;margin:0">page</button>');
    installSelect(p.ui);
    const seen = [];
    for (const t of ['pointerdown', 'mousedown', 'click', 'focus']) p.$('#pg').addEventListener(t, () => seen.push(t));
    const el = p.doc.createElement('x3-select');
    el.setAttribute('aria-label', 'Items');
    el.options = [{value: 'a', label: 'Apple'}, {value: 'b', label: 'Banana'}];
    el.style.cssText = 'position:fixed;left:24px;top:200px';
    p.doc.body.append(el);
    await frames(2);
    const c = p.at(el.shadowRoot.querySelector('.trigger'));
    await mouse('click', c.x, c.y);
    expect(await until(() => el.open)).to.equal(true);
    expect(el.shadowRoot.querySelector('x3-popover').presentation).to.equal('sheet');
    await sleep(400);
    await mouse('click', 190, 30); // the scrim, over the page button
    expect(await until(() => !el.open), 'the sheet closes').to.equal(true);
    await sleep(150);
    expect(seen, 'the page button saw nothing').to.deep.equal([]);
  });

  it('the coarse-pointer rules apply in touch mode too: kbd hidden, dialog checkbox rows and toast buttons take the touch size', async () => {
    const html = '<button id="b" class="x3-secondary">Go <kbd>K</kbd></button><dialog id="d" open><label id="l"><input type="checkbox"> Remember</label></dialog>';
    const t = await page('touch', html), d = await page(undefined, html, 400);
    const cs = (p, s) => p.win.getComputedStyle(p.$(s));
    expect(cs(t, '#b kbd').display, 'no keyboard hints under a finger').to.equal('none');
    expect(cs(d, '#b kbd').display, 'a mouse keeps them').to.not.equal('none');
    expect(parseFloat(cs(t, '#l').minBlockSize), 'a checkbox row is a touch target').to.be.at.least(40);
    expect(parseFloat(cs(d, '#l').minBlockSize) || 0).to.be.below(40);
    const mins = [];
    for (const p of [t, d]) {
      const toasts = installToast(p.ui);
      made.push(() => { toasts.clear(); toasts.dispose(); });
      toasts.show('Saved', {action: {label: 'Undo', run() {}}});
      await until(() => p.doc.querySelector('x3-toasts')?.shadowRoot?.querySelector('.t button'));
      mins.push(parseFloat(p.win.getComputedStyle(p.doc.querySelector('x3-toasts').shadowRoot.querySelector('.t button')).minBlockSize) || 0);
    }
    expect(mins[0], 'a toast button in touch mode').to.be.at.least(44);
    expect(mins[1]).to.be.below(44);
  });

  it('a select opened from the keyboard in touch mode is a sheet; the toolbar takes the touch size; the derived tokens resolve', async () => {
    const t = await page('touch'), d = await page(undefined, '', 400);
    for (const p of [t, d]) p.fr.style.inlineSize = '1000px'; // wide: only touch mode can make it a sheet
    const res = [];
    for (const p of [t, d]) {
      installSelect(p.ui);
      const el = p.doc.createElement('x3-select');
      el.setAttribute('aria-label', 'Items');
      el.options = [{value: 'a', label: 'Apple'}, {value: 'b', label: 'Banana'}];
      p.doc.body.append(el);
      await frames(2);
      const trig = el.shadowRoot.querySelector('.trigger');
      trig.focus();
      trig.dispatchEvent(new p.win.KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, composed: true}));
      expect(await until(() => el.open)).to.equal(true);
      await frames(3);
      res.push(el.shadowRoot.querySelector('x3-popover').presentation);
    }
    expect(res[0], 'touch mode').to.equal('sheet');
    expect(res[1], 'a wide desktop document').to.equal('popover');
    const tb = [];
    for (const p of [t, d]) {
      installToolbar(p.ui);
      const bar = p.doc.createElement('x3-toolbar');
      bar.innerHTML = '<button class="x3-quiet" aria-label="A">A</button>';
      p.doc.body.append(bar);
      await frames(2);
      tb.push(parseFloat(p.win.getComputedStyle(bar).minBlockSize) || 0);
    }
    expect(tb[0], 'toolbar in touch mode').to.be.at.least(40);
    expect(tb[1]).to.be.below(40);
    { // the tokens that replaced component colour mixes resolve to real colours
      const probe = t.doc.createElement('i');
      probe.style.cssText = 'color:red;background:var(--x3-tint);text-decoration-color:var(--x3-underline);border-color:var(--x3-fg-disabled);outline-color:var(--x3-inverse-hover)';
      t.doc.body.append(probe);
      const c = t.win.getComputedStyle(probe);
      for (const v of [c.backgroundColor, c.textDecorationColor, c.borderTopColor, c.outlineColor]) expect(v).to.not.equal('rgba(0, 0, 0, 0)');
      expect(c.backgroundColor).to.not.equal('rgba(0, 0, 0, 0)');
    }
  });

  it('a toast keeps running under a hovering mouse in touch mode, and pauses under one without it', async () => {
    const run = async input => {
      const p = await page(input);
      const toasts = installToast(p.ui);
      made.push(() => { toasts.clear(); toasts.dispose(); });
      toasts.show('Saved', {timeout: 1200, action: {label: 'View', run() {}}});
      await until(() => p.doc.querySelector('x3-toasts')?.shadowRoot?.querySelector('.t') ?? p.doc.querySelector('.t'));
      const t = p.doc.querySelector('x3-toasts').shadowRoot.querySelector('.t');
      const c = p.at(t);
      await mouse('move', c.x, c.y);
      await sleep(1800);
      return t.isConnected && !t.classList.contains('out');
    };
    expect(await run()).to.equal(true);
    expect(await run('touch')).to.equal(false);
  });
});

describe('touch mode: the nook', () => {
  it('a mouse held at the nook works like a touch, over a page that scrolls: the strip opens, no touch layer is attached by hand', async () => {
    const p = await phone(390, 560, {input: 'touch', app: 'tm-nook'});
    made.push(() => p.dispose());
    const off = p.ui.commands.register([
      {name: 'tm.a', label: 'Back', icon: 'back', quick: 90, run() {}},
      {name: 'tm.b', label: 'Play', icon: 'play', quick: 80, run() {}},
    ]);
    made.push(off);
    expect(p.ui.env().touch).to.equal(true);
    await sleep(600); // the frame loads its touch layer on its own
    const tall = p.doc.createElement('div');
    tall.style.blockSize = '3000px';
    p.doc.body.append(tall);
    p.win.scrollTo(0, 500);
    await frames(2);
    const at = await enter(async (...a) => { await mouse(...a); await frames(1); }, centre(p.f.handle.firstChild));
    expect(p.win.scrollY, 'the page stays put').to.equal(500);
    expect(await until(() => p.f.root.querySelector('.ml .s')), 'the quick strip is open under a held mouse').to.be.ok;
    await mouse('up', at.x, at.y);
  });

  it('a mouse hovering the handle shows no hover strip', async () => {
    const p = await phone(390, 560, {input: 'touch', app: 'tm-nook2'});
    made.push(() => p.dispose());
    p.ui.commands.register([{name: 'tm.a', label: 'Back', icon: 'back', quick: 90, run() {}}]);
    const c = centre(p.f.handle.firstChild);
    await mouse('move', c.x - 10, c.y - 10);
    await mouse('move', c.x, c.y);
    await sleep(700);
    expect(p.f.root.querySelector('.qh'), 'nothing hovers').to.equal(null);
    expect(p.f.root.querySelector('.s'), 'nothing opens').to.equal(null);
  });
});

describe('hover only means hover: a real touch tap', () => {
  it('a tap on an icon button shows no hover tooltip', async function () {
    if (!TOUCH) this.skip(); // Firefox has no touch injection
    const p = await page(undefined, ICON);
    const c = p.at(p.$('#b'));
    await touch('down', c.x, c.y);
    await touch('up', c.x, c.y);
    await sleep(900);
    expect(tipOpen(p.doc)).to.equal(false);
  });

  it('a tap on a menu item opens no submenu by hover', async function () {
    if (!TOUCH) this.skip();
    const p = await page(undefined, '<x3-menu id="m"><button>Plain</button><x3-menu><button slot="trigger">More</button><button>Inner</button></x3-menu></x3-menu>');
    const m = p.$('#m');
    m.show({x: 100, y: 100});
    await until(() => m.open);
    await sleep(350);
    const plain = m.querySelector(':scope > button'), c = p.at(plain);
    await touch('down', c.x, c.y);
    await touch('up', c.x, c.y);
    await sleep(600);
    expect(m.querySelector('x3-menu')?.open ?? false).to.equal(false);
  });
});

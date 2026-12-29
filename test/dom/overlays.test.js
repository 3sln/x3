import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {i18n} from '../../src/core/i18n.js';
import {fillMenu} from '../../src/core/menu.js';
import * as x3css from '../../src/core/sheets.js';

// Real input: Chromium gets CDP touch, Firefox a real mouse (see web-test-runner.config.mjs).
const FIREFOX = navigator.userAgent.includes('Firefox');
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x, y});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return fn(); };

// press at (x, y), drag down (inside the viewport: Firefox drops pointers that leave it) and lift
const pull = async (x, y, dy = Math.min(60, innerHeight - y - 4)) => {
  await mouse('move', x, y);
  await mouse('down', x, y);
  await mouse('move', x, y + 10);
  await mouse('move', x, y + dy);
  await mouse('up', x, y + dy);
};

const ui = install(document);
let host, forced = false;
const made = [];
const mk = (html, parent = host) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild;
  parent.append(el);
  made.push(el);
  return el;
};

beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px;overflow:hidden`;
  document.body.append(host);
});
afterEach(async () => {
  ui.tooltips?.hide();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const p of document.querySelectorAll(':popover-open')) p.hidePopover();
  host.remove();
  document.documentElement.removeAttribute('lang');
  if (forced) { forced = false; await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  await frames(2);
});

describe('install wiring', () => {
  it('registers the elements and the services', () => {
    for (const n of ['x3-popover', 'x3-menu', 'x3-dialog', 'x3-tooltip']) expect(customElements.get(n), n).to.be.a('function');
    expect(ui.dialog).to.be.a('function');
    expect(ui.confirm).to.be.a('function');
    expect(ui.contextMenu).to.be.a('function');
    expect(ui.tooltips.enabled).to.equal(true);
  });

  it('elements:false defines nothing and starts no tooltips; a second module copy does not redefine', async () => {
    const f = document.createElement('iframe');
    document.body.append(f);
    const w = f.contentWindow;
    const u = install(f.contentDocument, {elements: false});
    expect(w.customElements.get('x3-popover')).to.equal(undefined);
    expect(u.tooltips).to.equal(undefined);
    expect(u.dialog).to.be.a('function'); // services that need no elements still exist
    const copy = await import('../../src/core/install.js?copy=overlays');
    const f2 = document.createElement('iframe');
    document.body.append(f2);
    const u2 = copy.install(f2.contentDocument);
    install(f2.contentDocument);
    expect(f2.contentWindow.customElements.get('x3-menu')).to.be.a('function');
    expect(() => copy.install(f2.contentDocument)).to.not.throw();
    const m2 = f2.contentDocument.createElement('x3-popover');
    f2.contentDocument.body.append(m2);
    for (const s of m2.shadowRoot.adoptedStyleSheets) expect(s).to.be.instanceOf(f2.contentWindow.CSSStyleSheet);
    expect(m2.shadowRoot.adoptedStyleSheets.length).to.equal(4);
    f.remove(); f2.remove();
  });

  it('ui.dispose() stops tooltips and closes dialogs it enhanced', async () => {
    const f = document.createElement('iframe');
    document.body.append(f);
    const u = install(f.contentDocument);
    const d = f.contentDocument.createElement('dialog');
    f.contentDocument.body.append(d);
    u.dialog(d).show();
    expect(d.open).to.equal(true);
    u.dispose();
    expect(d.open).to.equal(false);
    expect(u.tooltips.enabled).to.equal(false);
    f.remove();
  });
});

describe('x3-popover', () => {
  const setup = (extra = '') => {
    const a = mk('<button id="a" style="position:absolute;left:300px;top:100px">anchor</button>');
    const p = mk(`<x3-popover id="p" ${extra}><div style="width:200px;height:80px">content</div></x3-popover>`);
    return {a, p};
  };

  it('is a top-layer popover anchored under its anchor, with no inline max-size (B6)', async () => {
    const {a, p} = setup();
    p.show(a);
    await frames();
    const r = p.getBoundingClientRect(), ar = a.getBoundingClientRect();
    expect(p.matches(':popover-open')).to.equal(true);
    expect(r.top).to.be.within(ar.bottom, ar.bottom + 12);
    expect(Math.abs(r.left - ar.left)).to.be.below(2);
    expect(p.style.maxInlineSize).to.equal('');
    expect(p.style.maxBlockSize).to.equal('');
    expect(ui.layers.top).to.equal(p);
    expect(ui.layers.blocking).to.equal(true);
    p.hide();
    await frames();
    expect(ui.layers.depth).to.equal(0);
  });

  it('flips above the anchor when there is no room below', async () => {
    const a = mk(`<button style="position:fixed;left:300px;top:${innerHeight - 40}px">anchor</button>`);
    const p = mk('<x3-popover><div style="width:200px;height:120px">c</div></x3-popover>');
    p.show(a);
    await frames();
    expect(p.getBoundingClientRect().bottom).to.be.at.most(a.getBoundingClientRect().top);
    expect(p.matches(':state(top)')).to.equal(true);
  });

  it('resolves its anchor from popovertarget and the anchor attribute, in the same tree', async () => {
    const a = mk('<button popovertarget="p2" style="position:absolute;left:100px;top:50px">t</button>');
    const p = mk('<x3-popover id="p2"><div style="height:40px">c</div></x3-popover>');
    a.click();
    await frames();
    expect(p.anchor).to.equal(a);
    expect(p.getBoundingClientRect().top).to.be.above(a.getBoundingClientRect().bottom - 1);
    const b = mk('<button id="b" style="position:absolute;left:400px;top:50px">b</button>');
    const q = mk('<x3-popover anchor="b"><div style="height:40px">c</div></x3-popover>');
    q.show();
    expect(q.anchor).to.equal(b);
  });

  it('closes when the anchor scrolls out of its clip (B7), also inside a shadow root', async () => {
    const box = mk('<div style="position:absolute;left:100px;top:100px;width:300px;height:100px;overflow:auto"><div style="height:600px;position:relative"><button style="position:absolute;top:20px">a</button></div></div>');
    const a = box.querySelector('button');
    const p = mk('<x3-popover><div style="height:40px">c</div></x3-popover>');
    p.show(a);
    await frames();
    expect(p.open).to.equal(true);
    box.scrollTop = 300;
    await until(() => !p.open);
    expect(p.open).to.equal(false);

    const sh = mk('<div style="position:absolute;left:100px;top:300px"></div>');
    const root = sh.attachShadow({mode: 'open'});
    root.innerHTML = '<div id="clip" style="width:300px;height:100px;overflow:auto"><div style="height:600px;position:relative"><button style="position:absolute;top:20px">a</button></div></div><x3-popover><div style="height:40px">c</div></x3-popover>';
    const sa = root.querySelector('button'), sp = root.querySelector('x3-popover');
    sp.show(sa);
    await frames();
    expect(sp.open, 'works inside a shadow root').to.equal(true);
    expect(sp.getBoundingClientRect().top).to.be.above(sa.getBoundingClientRect().bottom - 1);
    root.querySelector('#clip').scrollTop = 300;
    await until(() => !sp.open);
    expect(sp.open).to.equal(false);
  });

  it('does not throw when hidden with a frame pending or the anchor gone (B8)', async () => {
    const errors = [];
    const on = e => errors.push(e.message);
    window.addEventListener('error', on);
    const {a, p} = setup();
    p.show(a);
    p.hide();
    p.show(a);
    a.remove();
    await frames(4);
    p.show({x: 10, y: 10});
    p.hide();
    await frames(3);
    window.removeEventListener('error', on);
    expect(errors).to.deep.equal([]);
  });

  it('returns focus to the invoker and emits x3-open / x3-close', async () => {
    const {a, p} = setup();
    const seen = [];
    p.addEventListener('x3-open', () => seen.push('open'));
    p.addEventListener('x3-close', () => seen.push('close'));
    a.focus();
    p.show(a);
    await frames();
    mk('<button id="inner">i</button>', p).focus();
    p.hide();
    await until(() => seen.length === 2);
    expect(document.activeElement).to.equal(a);
    expect(seen).to.deep.equal(['open', 'close']);
  });

  it('restores focus to a trigger inside a shadow root', async () => {
    const sh = mk('<div style="position:absolute;left:100px;top:100px"></div>');
    const root = sh.attachShadow({mode: 'open'});
    root.innerHTML = '<button id="t">t</button><x3-popover><button id="i">i</button></x3-popover>';
    const t = root.querySelector('#t'), p = root.querySelector('x3-popover');
    t.focus();
    p.show(t);
    await frames();
    root.querySelector('#i').focus();
    p.hide();
    await until(() => root.activeElement === t);
    expect(root.activeElement).to.equal(t);
  });

  it('presentation=sheet docks to the bottom with a scrim; the grip drags it away', async function () {
    this.retries(2); // real mouse input: Firefox drops events when several pages run at once
    const {a, p} = setup('presentation="sheet" label="Filters"');
    p.show(a);
    await sleep(500);
    expect(p.matches(':state(sheet)')).to.equal(true);
    expect(p.presentation).to.equal('sheet');
    const r = p.getBoundingClientRect();
    expect(r.bottom).to.be.closeTo(innerHeight, 2);
    expect(r.width).to.be.closeTo(innerWidth, 1);
    expect(p.shadowRoot.querySelector('.head').textContent).to.equal('Filters');
    const g = p.shadowRoot.querySelector('.grip').getBoundingClientRect();
    await pull(g.left + g.width / 2, g.top + g.height / 2);
    await until(() => !p.open, 2500);
    expect(p.open).to.equal(false);
  });

  it('a popover sheet carries on behind the keyboard', async () => {
    const p = mk('<x3-popover presentation="sheet"><p>hi</p></x3-popover>');
    const root = document.documentElement, was = root.style.getPropertyValue('--x3-keyboard-inset');
    root.style.setProperty('--x3-keyboard-inset', '200px');
    p.show();
    await sleep(500);
    const r = p.getBoundingClientRect(), at = y => executeServerCommand('pixel', {x: 200, y: Math.round(y)});
    const behind = await at(innerHeight - 50), near = await at(innerHeight - 140) /* clear of the sheet's shadow */, inside = await at(r.bottom - 4);
    root.style.setProperty('--x3-keyboard-inset', was);
    expect(behind).to.deep.equal(inside);
    expect(near, 'also for a sheet shorter than the keyboard').to.deep.equal(inside);
  });

  it('a short sheet drag springs back', async function () {
    this.retries(2); // real mouse input: Firefox drops events when several pages run at once
    const {a, p} = setup('presentation="sheet"');
    p.show(a);
    await frames(6);
    const g = p.shadowRoot.querySelector('.grip').getBoundingClientRect();
    const x = g.left + g.width / 2, y = g.top + g.height / 2;
    await mouse('move', x, y);
    await mouse('down', x, y);
    await mouse('move', x, y + 10);
    await mouse('move', x, y + 14);
    await sleep(400); // slow release: below the velocity and distance thresholds
    await mouse('up', x, y + 14);
    await sleep(500);
    expect(p.open).to.equal(true);
    expect(p.style.translate).to.equal('');
  });

  it('forced colours: the surface gets a real boundary (B19)', async () => {
    const {a, p} = setup();
    p.show(a);
    await frames();
    const surf = p.shadowRoot.querySelector('.surface');
    const rules = [...p.shadowRoot.adoptedStyleSheets.at(-1).cssRules].map(r => r.cssText).join(''); // the popover's own
    expect(rules).to.include('forced-colors');
    forced = true;
    const emulated = await executeServerCommand('media', {forcedColors: 'active'}).then(() => true, () => false);
    if (emulated && matchMedia('(forced-colors:active)').matches) {
      await frames();
      expect(getComputedStyle(surf).borderTopStyle).to.equal('solid');
      expect(parseFloat(getComputedStyle(surf).borderTopWidth)).to.be.at.least(1);
    }
  });
});

describe('x3-menu', () => {
  const menuHtml = `<x3-menu id="m" label="Actions">
    <button value="a">Alpha</button><button value="b">Beta</button><button value="c" disabled>Gamma</button><button value="d">Delta</button>
  </x3-menu>`;
  const key = (el, k, init = {}) => el.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}));

  it('opens with the first item focused; arrows, Home, End and typeahead rove (skipping disabled)', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk(menuHtml);
    m.show(a);
    await frames();
    const [alpha, beta, , delta] = m.querySelectorAll('button');
    expect(m.getAttribute('role')).to.equal('menu');
    expect(alpha.getAttribute('role')).to.equal('menuitem');
    expect(document.activeElement).to.equal(alpha);
    key(alpha, 'ArrowDown');
    expect(document.activeElement).to.equal(beta);
    key(beta, 'ArrowDown');
    expect(document.activeElement).to.equal(delta);
    key(delta, 'ArrowDown');
    expect(document.activeElement, 'wraps').to.equal(alpha);
    key(alpha, 'ArrowUp');
    expect(document.activeElement).to.equal(delta);
    key(delta, 'Home');
    expect(document.activeElement).to.equal(alpha);
    key(alpha, 'End');
    expect(document.activeElement).to.equal(delta);
    key(delta, 'b');
    expect(document.activeElement).to.equal(beta);
    key(beta, 'Tab');
    expect(m.open).to.equal(false);
    await until(() => document.activeElement === a);
  });

  it('roving focus works in a shadow root, including a menu inside one (B5)', async () => {
    const sh = mk('<div style="position:absolute;left:100px;top:100px"></div>');
    const root = sh.attachShadow({mode: 'open'});
    root.innerHTML = '<button id="t">more</button>' + menuHtml;
    const m = root.querySelector('x3-menu'), t = root.querySelector('#t');
    m.show(t);
    await frames();
    const [alpha, beta, , delta] = m.querySelectorAll('button');
    const seq = [];
    for (let i = 0; i < 3; i++) { key(root.activeElement, 'ArrowDown'); seq.push(root.activeElement.textContent); }
    expect(seq, 'moves on each press, not stuck on the host').to.deep.equal(['Beta', 'Delta', 'Alpha']);
    expect(alpha && beta && delta).to.be.ok;
  });

  it('selecting an item dispatches x3-select, toggles checkboxes and returns focus', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk('<x3-menu><button value="x">One</button><button role="menuitemcheckbox" aria-checked="false" value="y">Two</button></x3-menu>');
    a.focus();
    m.show(a);
    await frames();
    const picks = [];
    m.addEventListener('x3-select', e => picks.push(e.detail.value));
    m.querySelectorAll('button')[1].click();
    expect(picks).to.deep.equal(['y']);
    expect(m.querySelectorAll('button')[1].getAttribute('aria-checked')).to.equal('true');
    expect(m.open).to.equal(false);
    await until(() => document.activeElement === a);
  });

  it('submenus open with ArrowRight, close with ArrowLeft and return focus to the trigger', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk(`<x3-menu><button value="1">One</button><button aria-haspopup="menu" value="more">More</button>
      <x3-menu><button value="s1">Sub one</button><button value="s2">Sub two</button></x3-menu></x3-menu>`);
    m.show(a);
    await frames();
    const [one, more] = m.querySelectorAll(':scope > button');
    const sub = m.querySelector('x3-menu');
    key(one, 'ArrowDown');
    expect(document.activeElement).to.equal(more);
    key(more, 'ArrowRight');
    await until(() => sub.open);
    await frames();
    expect(sub.open).to.equal(true);
    expect(m.open, 'the parent stays open').to.equal(true);
    expect(more.getAttribute('aria-expanded')).to.equal('true');
    expect(document.activeElement.textContent).to.equal('Sub one');
    expect(sub.getBoundingClientRect().left).to.be.at.least(more.getBoundingClientRect().right - 2);
    key(document.activeElement, 'ArrowDown');
    expect(document.activeElement.textContent, 'the parent ignores keys of the submenu').to.equal('Sub two');
    key(document.activeElement, 'ArrowLeft');
    await until(() => !sub.open);
    await until(() => document.activeElement === more);
    expect(document.activeElement).to.equal(more);
    expect(m.open).to.equal(true);
    key(more, 'Enter');
    await until(() => sub.open);
    const picks = [];
    m.addEventListener('x3-select', e => picks.push(e.detail.value));
    sub.querySelector('button').click();
    expect(picks).to.deep.equal(['s1']);
    expect(m.open && sub.open, 'selecting closes the whole chain').to.equal(false);
  });

  it('is a layer: blocking while open, passive popovers are not', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk(menuHtml);
    const manual = mk('<x3-popover popover="manual" surface><span>x</span></x3-popover>');
    m.show(a);
    manual.show({x: 300, y: 300});
    await frames();
    const all = ui.layers.all;
    expect(all.map(e => e.el)).to.include.members([m, manual]);
    expect(all.find(e => e.el === manual)).to.include({passive: true, surface: true, modal: false});
    expect(all.find(e => e.el === m)).to.include({passive: false, modal: false});
    expect(ui.layers.isSurface(manual)).to.equal(true);
    m.hide();
    manual.hide();
  });

  it('chrome text is translated (menu name)', async () => {
    document.documentElement.lang = 'es';
    const a = mk('<button>m</button>');
    const m = mk('<x3-menu><button>One</button></x3-menu>');
    await i18n.ready();
    m.show(a);
    await until(() => m.getAttribute('aria-label') === 'Menú');
    expect(m.getAttribute('aria-label')).to.equal('Menú');
  });
});

describe('ui.contextMenu', () => {
  const fire = (el, x, y) => el.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y}));

  it('opens an item list at the pointer on contextmenu, focuses the first item, and the disposer removes it', async () => {
    const t = mk('<div style="position:absolute;left:50px;top:50px;width:300px;height:200px">target</div>');
    const picks = [];
    const off = ui.contextMenu(t, [{label: 'Copy', value: 'copy', run: () => picks.push('copy')}, '-', {label: 'Delete', value: 'del', danger: true, keys: 'Mod+Backspace'}]);
    const ev = fire(t, 120, 90);
    expect(ev, 'default prevented').to.equal(false);
    await frames();
    const m = document.querySelector('x3-menu');
    expect(m.open).to.equal(true);
    expect(document.activeElement.textContent).to.include('Copy');
    const r = m.getBoundingClientRect();
    expect(r.left).to.be.closeTo(120, 3);
    expect(r.top).to.be.closeTo(96, 8);
    expect(m.querySelector('hr')).to.be.ok;
    expect(m.querySelector('kbd').textContent).to.not.equal('');
    expect(m.querySelectorAll('button')[1].getAttribute('aria-keyshortcuts')).to.equal('Control+Backspace Meta+Backspace');
    document.activeElement.click();
    expect(picks).to.deep.equal(['copy']);
    await until(() => !document.querySelector('x3-menu'));
    expect(document.querySelector('x3-menu'), 'generated menus are removed on close').to.equal(null);
    off();
    expect(t.classList.contains('x3-context')).to.equal(false);
    expect(fire(t, 10, 10), 'after dispose the browser menu is left alone').to.equal(true);
  });

  it('evaluates a function at open time and delegates with {for}: one set of listeners for many rows', async () => {
    const list = mk('<div style="position:absolute;left:50px;top:50px"><div class="row" data-id="1" style="height:30px">r1</div><div class="row" data-id="2" style="height:30px">r2</div><p class="x">no</p></div>');
    const seen = [];
    ui.contextMenu(list, ({item}) => { seen.push(item.dataset.id); return [{label: `Open ${item.dataset.id}`}]; }, {for: '.row'});
    fire(list.querySelectorAll('.row')[1], 60, 90);
    await frames();
    expect(seen).to.deep.equal(['2']);
    expect(document.querySelector('x3-menu button').textContent).to.include('Open 2');
    document.querySelector('x3-menu').hide();
    expect(fire(list.querySelector('.x'), 60, 150), 'non-matching descendants keep the browser menu').to.equal(true);
  });

  it('opens from the keyboard (Shift+F10 and the context-menu key)', async () => {
    const t = mk('<button style="position:absolute;left:50px;top:50px">t</button>');
    ui.contextMenu(t, [{label: 'One'}]);
    t.focus();
    t.dispatchEvent(new KeyboardEvent('keydown', {key: 'F10', shiftKey: true, bubbles: true, cancelable: true}));
    await frames();
    expect(document.querySelector('x3-menu')?.open).to.equal(true);
    document.querySelector('x3-menu').hide();
    await frames();
    t.dispatchEvent(new KeyboardEvent('keydown', {key: 'ContextMenu', bubbles: true, cancelable: true}));
    await frames();
    expect(document.querySelector('x3-menu')?.open).to.equal(true);
  });

  it('opens inside an open modal so it is not inert (B4)', async () => {
    const d = mk('<dialog><button id="in" style="margin:10px">in</button><div id="tg" style="width:200px;height:60px">t</div></dialog>');
    ui.dialog(d).show();
    await frames();
    ui.contextMenu(d.querySelector('#tg'), [{label: 'Act', value: 'act'}]);
    const picks = [];
    fire(d.querySelector('#tg'), 100, 100);
    await frames();
    const m = document.querySelector('x3-menu');
    expect(m.parentNode).to.equal(d);
    m.addEventListener('x3-select', e => picks.push(e.detail.value));
    const r = m.querySelector('button').getBoundingClientRect();
    expect(document.elementFromPoint(r.left + 5, r.top + 5), 'hit-testable, so clickable').to.equal(m.querySelector('button'));
    await mouse('move', r.left + 5, r.top + 5);
    await mouse('down', r.left + 5, r.top + 5);
    await mouse('up', r.left + 5, r.top + 5);
    expect(picks).to.deep.equal(['act']);
  });

  (FIREFOX ? it.skip : it)('long-press (480 ms) opens it on touch, and the trailing click is suppressed', async () => {
    const t = mk('<div style="position:absolute;left:50px;top:50px;width:300px;height:200px">target</div>');
    const clicks = [];
    t.addEventListener('click', () => clicks.push(1));
    ui.contextMenu(t, [{label: 'Copy'}]);
    await touch('down', 100, 100);
    await sleep(250);
    expect(document.querySelector('x3-menu')?.open ?? false, 'not before 480 ms').to.equal(false);
    await sleep(400);
    const m = document.querySelector('x3-menu');
    expect(m?.open, 'opens at 480 ms').to.equal(true);
    await touch('up', 100, 100);
    await sleep(120);
    expect(clicks, 'the click that follows the lift is swallowed').to.deep.equal([]);
    expect(m.open, 'lifting does not light-dismiss it').to.equal(true);
  });

  (FIREFOX ? it.skip : it)('the long-press pointer is claimed by the menu: its lift does not dismiss it, a later tap outside does', async () => {
    const t = mk('<div style="position:absolute;left:50px;top:50px;width:300px;height:200px">target</div>');
    ui.contextMenu(t, [{label: 'Copy'}]);
    await touch('down', 100, 100);
    await sleep(650);
    const m = document.querySelector('x3-menu');
    expect(m?.open).to.equal(true);
    await touch('up', 100, 100);
    await sleep(150);
    expect(m.open, 'own pointerup is not a light dismiss').to.equal(true);
    await touch('down', 650, 400); // a fresh press far from the menu
    await touch('up', 650, 400);
    await sleep(200);
    expect(m.open, 'a new tap outside dismisses').to.equal(false);
  });

  (FIREFOX ? it.skip : it)('moving more than 8 px cancels the long press; a mouse never long-presses', async () => {
    const t = mk('<div style="position:absolute;left:50px;top:50px;width:300px;height:200px">target</div>');
    ui.contextMenu(t, [{label: 'Copy'}]);
    await touch('down', 100, 100);
    await touch('move', 130, 100);
    await sleep(700);
    await touch('up', 130, 100);
    expect(document.querySelector('x3-menu')).to.equal(null);
  });
});

describe('ui.dialog and x3-dialog', () => {
  it('enhances a native dialog: promise with returnValue, form method=dialog closes it (B3), layer is modal', async () => {
    const d = mk('<dialog><form method="dialog"><p>hi</p><button value="yes" id="y">Yes</button><button value="no">No</button></form></dialog>');
    const h = ui.dialog(d);
    expect(ui.dialog(d), 'idempotent').to.equal(h);
    const p = h.show();
    await frames();
    expect(d.open && d.matches(':modal')).to.equal(true);
    expect(ui.layers.modal).to.equal(true);
    expect(ui.layers.all.at(-1)).to.include({modal: true});
    d.querySelector('#y').click();
    expect(await p).to.equal('yes');
    expect(d.open).to.equal(false);
    await frames();
    expect(ui.layers.modal).to.equal(false);
    // reusable; returnValue resets
    const p2 = h.show();
    d.close();
    expect(await p2).to.equal('');
  });

  it('closed and reopened before the close event: the earlier open settles, the layer (as its opener pushed it) stays, the late event is ignored', async () => {
    const d = mk('<dialog><p>x</p></dialog>');
    const h = ui.dialog(d);
    ui.layers.push(d, {modal: true, surface: true}); // a command surface registers itself first, as the pick shell does
    const p1 = h.show();
    d.close('first');
    ui.layers.push(d, {modal: true, surface: true});
    let second = false;
    h.show().then(() => { second = true; });
    expect(await p1, 'the earlier open settles with its own value').to.equal('first');
    await sleep(50); // the first close's event has fired by now
    expect(d.open).to.equal(true);
    expect(second, 'the late close event did not settle the new open').to.equal(false);
    expect(ui.layers.all.filter(l => l.el === d), 'still one layer, the surface its opener pushed').to.have.length(1);
    expect(ui.layers.isSurface(d)).to.equal(true);
    d.close();
    await until(() => second);
    expect(second).to.equal(true);
    expect(ui.layers.all.some(l => l.el === d)).to.equal(false);
  });

  it('data-close buttons close outside a form; closedby=any is set where supported', async () => {
    const d = mk('<dialog><button data-close="x" id="c" type="button">x</button></dialog>');
    const p = ui.dialog(d).show();
    if ('closedBy' in HTMLDialogElement.prototype) expect(d.getAttribute('closedby')).to.equal('any');
    d.querySelector('#c').click();
    expect(await p).to.equal('x');
  });

  it('presentation: dialog, sheet and auto (a sheet below 40rem)', async () => {
    const d = mk('<dialog><p>x</p></dialog>');
    const h = ui.dialog(d);
    h.show({presentation: 'sheet'});
    await sleep(500);
    expect(d.dataset.presentation).to.equal('sheet');
    expect(d.getBoundingClientRect().bottom).to.be.closeTo(innerHeight, 2);
    expect(d.getBoundingClientRect().width).to.be.closeTo(innerWidth, 1);
    expect(d.querySelector('.x3-grip')).to.be.ok;
    d.close();
    h.show({presentation: 'dialog'});
    await sleep(500);
    expect(d.dataset.presentation).to.equal('dialog');
    expect(d.getBoundingClientRect().width).to.be.at.most(512 + 1);
    expect(getComputedStyle(d.querySelector('.x3-grip')).display).to.equal('none');
    d.close();
    h.show({presentation: 'auto'});
    expect(d.dataset.presentation).to.equal(ui.env().compact ? 'sheet' : 'dialog');
  });

  it('a sheet stops below the top of the window with the keyboard open', async () => {
    const d = mk('<dialog><h2>Entry</h2><div style="block-size:3000px"></div></dialog>');
    ui.dialog(d).show({presentation: 'sheet'});
    const root = document.documentElement, was = root.style.getPropertyValue('--x3-keyboard-inset');
    root.style.setProperty('--x3-keyboard-inset', '200px');
    await sleep(500);
    const r = d.getBoundingClientRect();
    // under it, where the keyboard slides, is the sheet's own colour, not the dimmed page
    const at = y => executeServerCommand('pixel', {x: 200, y: Math.round(y)});
    const behind = await at(innerHeight - 100), inside = await at(r.bottom - 100), above = await at(10);
    root.style.setProperty('--x3-keyboard-inset', was);
    expect(behind).to.deep.equal(inside);
    expect(above).to.not.deep.equal(inside);
    expect(r.top).to.be.closeTo(32, 1);
    expect(r.bottom).to.be.closeTo(innerHeight - 200, 1);
  });

  it('returnFocus takes the focus when the opener is gone, and only then', async () => {
    const opener = mk('<button>open</button>'), next = mk('<button>next</button>');
    const d = mk('<dialog><button>in</button></dialog>');
    const h = ui.dialog(d, {returnFocus: () => next});
    opener.focus();
    h.show();
    await sleep(100);
    d.close();
    await sleep(100);
    expect(document.activeElement).to.equal(opener);
    h.show();
    await sleep(100);
    d.close('saved');
    opener.remove();
    expect(await until(() => document.activeElement === next)).to.equal(true);
  });

  it('the grip drags a sheet down to dismiss; the result is the empty returnValue', async function () {
    this.retries(2); // real mouse input: Firefox drops events when several pages run at once
    const d = mk('<dialog><p>x</p></dialog>');
    const p = ui.dialog(d).show({presentation: 'sheet'});
    await frames(8);
    const g = d.querySelector('.x3-grip').getBoundingClientRect();
    const x = g.left + g.width / 2, y = g.top + 12 // the bar's strip: the lower part of the grip's box lies under the content;
    await pull(x, y);
    expect(await p).to.equal('');
    expect(d.open).to.equal(false);
  });

  it('a press inside that ends on the scrim does not close it (selection drag, B21)', async function () {
    this.retries(2); // real mouse input: Firefox drops events when several pages run at once
    const d = mk('<dialog><p id="t" style="margin:0;padding:10px">select this text please</p></dialog>');
    const p = ui.dialog(d).show({presentation: 'dialog'});
    let closed = false;
    p.then(() => (closed = true));
    await frames(6);
    const r = d.querySelector('#t').getBoundingClientRect();
    await mouse('move', r.left + 12, r.top + 12);
    await mouse('down', r.left + 12, r.top + 12);
    await mouse('move', r.left + 40, r.top + 12);
    await mouse('move', 5, 5);
    await mouse('up', 5, 5);
    await sleep(150);
    expect(closed, 'still open').to.equal(false);
    // and a plain click on the scrim does close it
    await mouse('move', 5, 5);
    await mouse('down', 5, 5);
    await mouse('up', 5, 5);
    await until(() => closed);
    expect(closed).to.equal(true);
  });

  it('<x3-dialog> wraps a light-DOM dialog; .dialog is lazy and form method=dialog works', async () => {
    const x = mk('<x3-dialog><dialog><form method="dialog"><button value="ok">ok</button></form></dialog></x3-dialog>');
    expect(x.dialog).to.equal(x.querySelector('dialog'));
    const p = x.show();
    await frames();
    expect(x.open).to.equal(true);
    x.querySelector('button').click();
    expect(await p).to.equal('ok');
    const y = mk('<x3-dialog><p>bare</p></x3-dialog>');
    expect(y.dialog.localName).to.equal('dialog');
    expect(y.dialog.textContent).to.equal('bare');
    y.show();
    await frames();
    expect(y.open).to.equal(true);
    y.close('z');
    expect(y.open).to.equal(false);
  });

  it('forced colours: the dialog and its grip keep a boundary', () => {
    const text = sheet => [...sheet.cssRules].map(r => r.cssText).join('');
    expect(text(x3css.surfaces(ui.doc))).to.match(/forced-colors[\s\S]*dialog/);
    expect(text(x3css.grip(ui.doc))).to.match(/forced-colors[\s\S]*x3-grip/);
  });
});

describe('ui.confirm', () => {
  it('resolves true on confirm and false on cancel, with translated defaults', async () => {
    document.documentElement.lang = 'es';
    await i18n.ready();
    let p = ui.confirm({title: 'Delete it?', body: 'This cannot be undone.', danger: true});
    await until(() => document.querySelector('dialog[open]')); // confirm loads on first use
    await frames();
    const d = document.querySelector('dialog[open]');
    expect(d.querySelector('h2').textContent).to.equal('Delete it?');
    expect(d.getAttribute('aria-labelledby')).to.equal(d.querySelector('h2').id);
    expect(d.getAttribute('aria-describedby')).to.be.ok;
    const [no, yes] = d.querySelectorAll('button');
    expect(no.textContent).to.equal('Cancelar');
    expect(yes.textContent).to.equal('Aceptar');
    expect(document.activeElement, 'danger focuses Cancel').to.equal(no);
    yes.click();
    expect(await p).to.equal(true);
    expect(document.querySelector('dialog')).to.equal(null);
    document.documentElement.removeAttribute('lang');
    p = ui.confirm({title: 'Sure?', confirm: 'Go', cancel: tr => tr('Cancel')});
    await until(() => document.querySelector('dialog[open]')); // confirm loads on first use
    await frames();
    const d2 = document.querySelector('dialog[open]');
    expect(d2.querySelectorAll('button')[1].textContent).to.equal('Go');
    expect(document.activeElement).to.equal(d2.querySelectorAll('button')[1]);
    d2.querySelector('button').click();
    expect(await p).to.equal(false);
  });

  it('Escape cancels', async () => {
    const p = ui.confirm({title: 'Sure?'});
    await until(() => document.querySelector('dialog[open]')); // confirm loads on first use
    await frames();
    await sendKeys({press: 'Escape'});
    expect(await p).to.equal(false);
  });

  it('opens inside an already open modal, so it is operable (B4)', async () => {
    const d = mk('<dialog><p>outer</p></dialog>');
    ui.dialog(d).show();
    await frames();
    const p = ui.confirm({title: 'Inner?'});
    await until(() => d.querySelector('dialog[open]')); // confirm loads on first use
    await frames();
    const inner = d.querySelector('dialog');
    expect(inner, 'mounted inside the topmost modal').to.be.ok;
    const yes = inner.querySelectorAll('button')[1];
    const r = yes.getBoundingClientRect();
    expect(document.elementFromPoint(r.left + 3, r.top + 3)).to.equal(yes);
    yes.click();
    expect(await p).to.equal(true);
    expect(d.open, 'the outer dialog stays open').to.equal(true);
    expect(ui.layers.depth).to.equal(1);
  });
});

describe('tooltips', () => {
  const setup = () => {
    const b = mk('<button aria-label="Save" aria-keyshortcuts="Control+S" style="position:absolute;left:200px;top:200px;width:40px;height:40px"><i aria-hidden="true"></i></button>');
    return {b, r: b.getBoundingClientRect()};
  };
  const tip = () => document.querySelector('x3-tooltip');
  const visible = () => tip()?.matches(':popover-open') ?? false;

  it('shows the label and formatted shortcut on mouse hover (after a delay), above the button', async () => {
    const {b, r} = setup();
    await mouse('move', r.left + 20, r.top + 20);
    expect(visible(), 'not immediately').to.equal(false);
    await until(visible);
    expect(visible()).to.equal(true);
    const root = tip().shadowRoot;
    expect(root.querySelector('.l').textContent).to.equal('Save');
    expect(root.querySelector('.k').textContent).to.not.equal('');
    expect(root.querySelector('.k').textContent).to.equal(ui.tooltips && (await import('../../src/core/keys-display.js')).showAria('Control+S', document.body));
    expect(tip().getAttribute('popover')).to.be.oneOf(['hint', 'manual']);
    expect(tip().getBoundingClientRect().bottom).to.be.at.most(r.top + 1);
    expect(ui.layers.all.some(e => e.el === tip()), 'a tooltip is never a layer').to.equal(false);
    await mouse('move', 600, 450);
    await until(() => !visible());
    expect(visible()).to.equal(false);
    expect(b).to.be.ok;
  });

  it('shows on keyboard focus (focus-visible), not on a pointer press', async () => {
    const {b} = setup();
    await sendKeys({press: 'Tab'});
    expect(document.activeElement).to.equal(b);
    await until(visible);
    expect(visible()).to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(visible(), 'Escape dismisses').to.equal(false);
  });

  it('never on touch: a touch pointerover does nothing', async () => {
    const {b} = setup();
    b.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'touch'}));
    await sleep(800);
    expect(visible()).to.equal(false);
    b.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'pen'}));
    await until(visible);
    expect(visible(), 'pen is a pointer with hover').to.equal(true);
  });

  it('labelled controls with visible text and plain buttons get none; data-tip does', async () => {
    const t = mk('<button aria-label="Has text" style="position:absolute;left:100px;top:100px">Visible</button>');
    t.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
    await sleep(700);
    expect(visible()).to.equal(false);
    const d = mk('<span data-tip="Hello" style="position:absolute;left:100px;top:300px">x</span>');
    d.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
    await until(visible);
    expect(tip().shadowRoot.querySelector('.l').textContent).to.equal('Hello');
  });

  it('works for a button inside a shadow root and does not close an open menu', async () => {
    const sh = mk('<div style="position:absolute;left:300px;top:300px"></div>');
    const root = sh.attachShadow({mode: 'open'});
    root.innerHTML = '<button aria-label="Inner" style="width:40px;height:40px"></button>';
    const m = mk('<x3-menu><button>One</button></x3-menu>');
    m.show({x: 20, y: 20});
    await frames();
    const r = root.querySelector('button').getBoundingClientRect();
    await mouse('move', r.left + 10, r.top + 10);
    await until(visible);
    expect(tip().shadowRoot.querySelector('.l').textContent).to.equal('Inner');
    expect(m.open, 'a hint popover leaves auto popovers open').to.equal(true);
  });

  // A pointer or focus move between two elements of one shadow root never reaches the document
  // (target and relatedTarget retarget to the same host), so tooltips listen in the roots too.
  const label = () => tip()?.shadowRoot.querySelector('.l').textContent;
  const shadowed = (parent, html) => {
    const h = parent === host ? mk('<div style="position:absolute;left:100px;top:100px"></div>') : parent.appendChild(document.createElement('div'));
    const root = h.attachShadow({mode: 'open'});
    root.innerHTML = html;
    return root;
  };
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  it('inside a shadow root: hover a button after clicking a textarea beside it', async () => {
    const root = shadowed(host, '<textarea style="display:block;width:200px;height:60px"></textarea><button aria-label="Bold" aria-keyshortcuts="Control+B" style="width:40px;height:40px"></button>');
    const [ta, b] = root.querySelectorAll('textarea, button');
    const [x, y] = center(ta);
    await mouse('move', x, y);
    await mouse('down', x, y);
    await mouse('up', x, y);
    expect(await until(() => root.activeElement === ta), 'the click focused the textarea').to.equal(true);
    await mouse('move', ...center(b));
    await until(visible);
    expect(visible(), 'the hover inside the root shows the tooltip').to.equal(true);
    expect(label()).to.equal('Bold');
    expect(tip().shadowRoot.querySelector('.k').textContent).to.equal((await import('../../src/core/keys-display.js')).showAria('Control+B', document.body));
  });

  it('inside a shadow root: Tab between two icon buttons moves the tooltip with focus', async () => {
    document.activeElement?.blur?.();
    const root = shadowed(host, '<button aria-label="One" style="width:40px;height:40px"></button><button aria-label="Two" style="width:40px;height:40px"></button>');
    await sendKeys({press: 'Tab'});
    expect(root.activeElement?.getAttribute('aria-label')).to.equal('One');
    await until(() => visible() && label() === 'One');
    expect(label()).to.equal('One');
    await sendKeys({press: 'Tab'});
    expect(root.activeElement?.getAttribute('aria-label')).to.equal('Two');
    await until(() => visible() && label() === 'Two');
    expect(label(), 'the tooltip follows focus inside the root').to.equal('Two');
  });

  it('inside a nested shadow root: hover moves from an outer button to inner ones', async () => {
    const outer = shadowed(host, '<button aria-label="Outer" style="width:40px;height:40px"></button>');
    const inner = shadowed(outer, '<button aria-label="A" style="width:40px;height:40px"></button><button aria-label="B" style="width:40px;height:40px"></button>');
    const [a, b] = inner.querySelectorAll('button');
    for (const [el, want] of [[outer.querySelector('button'), 'Outer'], [a, 'A'], [b, 'B']]) {
      await mouse('move', ...center(el));
      await until(() => visible() && label() === want);
      expect(label(), want).to.equal(want);
    }
  });

  it('inside a shadow root: scrolling a scroller in the root hides the tooltip', async () => {
    const root = shadowed(host, '<div style="width:120px;height:80px;overflow:auto"><div style="height:400px"><button aria-label="Deep" style="width:40px;height:40px"></button></div></div>');
    const b = root.querySelector('button');
    document.activeElement?.blur?.();
    // keyboard focus keeps it open whatever the pointer does, so only the scroll can hide it
    for (let i = 0; i < 3 && root.activeElement !== b; i++) await sendKeys({press: 'Tab'}); // Firefox focuses the scroller first
    expect(root.activeElement).to.equal(b);
    await until(() => visible() && label() === 'Deep');
    expect(label()).to.equal('Deep');
    root.firstElementChild.scrollTop = 100;
    expect(await until(() => !visible()), 'the scroll hides it').to.equal(true);
  });

  // A tooltip is hoverable but never takes a press: the control under it gets the click.
  const pair = () => {
    const a = mk('<button aria-label="Alpha" data-tip-placement="bottom" style="position:absolute;left:200px;top:200px;width:40px;height:40px"><i aria-hidden="true"></i></button>');
    const b = mk('<button style="position:absolute;left:190px;top:252px;width:60px;height:30px">Beta</button>');
    const clicks = [];
    b.addEventListener('click', () => clicks.push('beta'));
    return {a, b, clicks};
  };

  it('a press on an open tooltip reaches the control underneath, and dismisses it', async () => {
    const {a, b, clicks} = pair();
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    await mouse('move', ra.left + 20, ra.top + 20);
    await until(visible);
    expect(tip().getBoundingClientRect().top, 'the tooltip sits over Beta').to.be.below(rb.top + 10);
    expect(getComputedStyle(tip()).pointerEvents).to.equal('none');
    await mouse('click', rb.left + 30, rb.top + 15);
    expect(clicks, 'the first click lands on Beta').to.deep.equal(['beta']);
    expect(await until(() => !visible()), 'the press dismissed the tooltip').to.equal(true);
  });

  it('moving onto the tooltip keeps it open (WCAG 1.4.13), and leaving it closes it', async () => {
    const {a, b} = pair();
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    await mouse('move', ra.left + 20, ra.top + 20);
    await until(visible);
    await mouse('move', ra.left + 20, ra.bottom + 4); // the gap between the target and the tooltip
    await mouse('move', rb.left + 30, rb.top + 15); // onto the tooltip (Beta is under it)
    await sleep(450);
    expect(visible(), 'still open after the close delay').to.equal(true);
    await mouse('move', 600, 500);
    expect(await until(() => !visible()), 'closes once the pointer is away').to.equal(true);
    expect(b).to.be.ok;
  });

  (FIREFOX ? it.skip : it)('a touch never opens a tooltip: not a long-press, not the focus its release causes', async () => {
    const {a, b} = pair();
    a.focus();
    const r = b.getBoundingClientRect();
    b.setAttribute('aria-label', 'Beta name'); b.textContent = ''; b.append(document.createElement('i'));
    await touch('down', r.left + 20, r.top + 10);
    await sleep(900);
    expect(visible(), 'no tooltip on a long-press').to.equal(false);
    await touch('up', r.left + 20, r.top + 10);
    b.focus();
    await sleep(400);
    expect(visible(), 'none after the lift either').to.equal(false);
  });

  it('a tooltip entered from its trigger closes once the pointer leaves its box, even along an element that spans both', async () => {
    const {a} = pair();
    const rail = mk('<div style="position:absolute;left:0;top:240px;width:700px;height:60px"></div>');
    const ra = a.getBoundingClientRect();
    await mouse('move', ra.left + 20, ra.top + 20);
    await until(visible);
    const t = tip().getBoundingClientRect();
    await mouse('move', ra.left + 20, ra.bottom + 4);
    await mouse('move', t.left + t.width / 2, t.top + t.height / 2); // onto the tooltip, over the rail
    await sleep(300);
    expect(visible(), 'hoverable').to.equal(true);
    for (let x = t.right + 5; x < t.right + 120; x += 15) await mouse('move', x, t.top + t.height / 2); // along the rail, away
    expect(await until(() => !visible(), 900), 'closed although no element boundary was crossed').to.equal(true);
    expect(rail).to.be.ok;
  });

  it('moves into an open modal (outside it, the tooltip would be inert)', async () => {
    const d = mk('<dialog><button aria-label="In dialog" style="width:40px;height:40px"></button></dialog>');
    ui.dialog(d).show();
    await frames(6);
    const r = d.querySelector('button').getBoundingClientRect();
    await mouse('move', r.left + 10, r.top + 10);
    await until(visible);
    expect(tip().parentNode).to.equal(d);
  });
});

describe('x3-menu: toolbar trial round 3', () => {
  it('rows built by fillMenu while the menu is open have a role (not only rows present at open)', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk('<x3-menu label="M"></x3-menu>');
    fillMenu(m, [{label: 'One'}, {label: 'Two', checked: false}]);
    m.show(a);
    await frames();
    fillMenu(m, [{label: 'Three'}, {label: 'Four', checked: true}, {label: 'Five', items: [{label: 'Six'}]}]);
    expect([...m.querySelectorAll(':scope > button')].map(b => b.getAttribute('role'))).to.deep.equal(['menuitem', 'menuitemcheckbox', 'menuitem']);
  });

  it('an item that disables itself when it runs still selects and closes the menu', async () => {
    const a = mk('<button style="position:absolute;left:100px;top:100px">m</button>');
    const m = mk('<x3-menu label="M"></x3-menu>');
    let selected = 0;
    m.addEventListener('x3-select', () => selected++);
    fillMenu(m, [{label: 'Undo', run: (e) => { e.currentTarget.setAttribute('aria-disabled', 'true'); }}, {label: 'Other'}]);
    m.show(a);
    await frames();
    m.querySelector('button').click();
    await frames(2);
    expect(selected).to.equal(1);
    expect(m.open, 'closed').to.equal(false);
    // a click on an item that was already unavailable still does nothing
    m.show(a);
    await frames();
    m.querySelector('button').click();
    await frames(2);
    expect(selected, 'an unavailable item never selects').to.equal(1);
    expect(m.open).to.equal(true);
  });
});

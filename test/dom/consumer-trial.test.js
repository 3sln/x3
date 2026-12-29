// The first consumers' shell trials (rounds 1 to 3): each x3 bug the first apps hit, reproduced and kept fixed.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {styleText} from '../../src/core/sheets.js';
import {fillMenu} from '../../src/core/menu.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';
import {phone} from './nook-phone.js';
import * as x3css from '../../src/core/sheets.js';
import {sheet} from '../../src/core/sheet.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const mid = el => { const r = el.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; };

const ui = install(document, {dev: true, app: 'consumer-trial'});
const toaster = installToast(ui);
const actionOf = () => toaster.region?.shadowRoot.querySelector('.t:not(.out) button');
const cleanup = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) { try { await f(); } catch { /* gone */ } } });
const mk = (html, parent = document.body) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild;
  parent.append(el);
  cleanup.push(() => el.remove());
  return el;
};
const frame = async (css = '', opts = {}) => {
  const f = mk('<iframe style="position:fixed;left:0;top:0;width:400px;height:300px;border:0"></iframe>');
  await new Promise(r => { if (f.contentDocument?.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
  const doc = f.contentDocument;
  if (opts.ssr) doc.head.innerHTML = `<style data-x3>${styleText()}</style>`;
  const fui = install(doc, opts.install ?? {});
  cleanup.push(() => fui.dispose());
  const s = doc.createElement('style');
  s.textContent = `@layer app{${css}}`;
  doc.head.append(s);
  return {doc, ui: fui, win: f.contentWindow};
};

describe('consumer trial: [hidden] beats app display rules', () => {
  const APP = '.field{display:flex}.ceremony-status{display:block}';
  const BODY = '<div class="field" hidden>f</div><p class="ceremony-status" hidden>s</p><button class="x3-secondary" hidden>Copy</button>';
  for (const [name, opts] of [['installed', {}], ['installed without norm', {install: {sheets: x3css.SHEETS.filter(s => s !== x3css.norm)}}], ['server-rendered', {ssr: true}]]) {
    it(`${name}: a hidden element with an app or role display stays hidden`, async () => {
      const {doc, win} = await frame(APP, opts);
      doc.body.innerHTML = BODY;
      for (const el of doc.body.children) expect(win.getComputedStyle(el).display, el.className).to.equal('none');
    });
  }
  it('inside a shadow root that adopts the hidden sheet (and the role buttons)', async () => {
    const host = mk('<div></div>'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(ui.doc), x3css.buttons(ui.doc), x3css.hidden(ui.doc), sheet`.field{display:flex}`(ui.doc)];
    root.innerHTML = BODY;
    for (const el of root.children) expect(getComputedStyle(el).display, el.className).to.equal('none');
  });
});

describe('consumer trial: a role class on a link keeps its colour', () => {
  it('an app-layer a{color} rule does not repaint .x3-primary, -secondary, -quiet, -danger or -plain links', async () => {
    const {doc, win} = await frame('a{color:rgb(255, 0, 0)}');
    doc.body.innerHTML = ['primary', 'secondary', 'quiet', 'danger', 'plain'].map(r => `<a href="#" class="x3-${r}">${r}</a><button class="x3-${r}">${r}</button>`).join('');
    const els = [...doc.body.children];
    for (let i = 0; i < els.length; i += 2) {
      const a = win.getComputedStyle(els[i]).color, b = win.getComputedStyle(els[i + 1]).color;
      expect(a, els[i].className).to.not.equal('rgb(255, 0, 0)');
      expect(a, `${els[i].className}: the link looks like the button`).to.equal(b);
    }
    const plain = doc.createElement('a');
    plain.href = '#';
    doc.body.append(plain);
    expect(win.getComputedStyle(plain).color, 'a plain link still takes the app colour').to.equal('rgb(255, 0, 0)');
  });
  it('an app class rule still recolours a role button', async () => {
    const {doc, win} = await frame('.mine{color:rgb(0, 128, 0)}');
    doc.body.innerHTML = '<button class="x3-quiet mine">b</button>';
    expect(win.getComputedStyle(doc.body.firstChild).color).to.equal('rgb(0, 128, 0)');
  });
});

describe('consumer trial: forced colours keep the primary action apart', () => {
  it('the primary button is filled with a system colour, the secondary is not', async function () {
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => matchMedia('(forced-colors:active)').matches, () => false);
    if (!on) this.skip();
    try {
      const p = mk('<button class="x3-primary">Sign in</button>'), s = mk('<button class="x3-secondary">Other</button>');
      const cp = getComputedStyle(p), cs = getComputedStyle(s);
      expect(cp.backgroundColor, 'filled').to.not.equal(cs.backgroundColor);
      expect(cp.color).to.not.equal(cs.color);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });
});

describe('consumer trial: a press outside a menu only closes it', () => {
  it('the link under the press is not followed; a press outside a plain popover still reaches the page', async () => {
    const link = mk('<a href="#inbox" style="position:fixed;left:20px;top:300px;width:200px;height:40px;display:block">Personal inbox</a>');
    let followed = 0;
    link.addEventListener('click', e => { followed++; e.preventDefault(); });
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, [{label: 'Open'}, {label: 'Archive'}]);
    m.show({x: 300, y: 80});
    expect(await until(() => m.open)).to.equal(true);
    await sleep(300);
    await mouse('click', ...mid(link));
    expect(await until(() => !m.open), 'the menu closed').to.equal(true);
    await sleep(60);
    expect(followed, 'the press only closed the menu').to.equal(0);
    await mouse('click', ...mid(link));
    await sleep(60);
    expect(followed, 'with nothing open the link works').to.equal(1);
    const p = mk('<x3-popover presentation="popover"><button>in</button></x3-popover>');
    p.show({x: 300, y: 80});
    expect(await until(() => p.open)).to.equal(true);
    await sleep(300);
    await mouse('click', ...mid(link));
    expect(await until(() => !p.open)).to.equal(true);
    await sleep(60);
    expect(followed, 'a plain popover lets the press through, as a native popover does').to.equal(2);
  });
});

describe('consumer trial: Shift+F10 and the menu key are a general context-menu key', () => {
  it('the focused element gets a contextmenu at its box, so a row\'s own right-click menu opens from the keyboard', async () => {
    const row = mk('<button style="position:fixed;left:40px;top:120px;width:200px;height:40px">Row</button>');
    const got = [];
    row.addEventListener('contextmenu', e => { got.push([e.clientX, e.clientY]); e.preventDefault(); });
    row.focus();
    await sendKeys({press: 'Shift+F10'});
    expect(got.length, 'one contextmenu').to.equal(1);
    const r = row.getBoundingClientRect();
    expect(got[0][0]).to.be.within(r.left, r.right);
    expect(got[0][1]).to.be.closeTo(r.bottom, 1);
  });
  it('ui.contextMenu items open from the keyboard, once', async () => {
    const list = mk('<ul style="position:fixed;left:40px;top:200px;width:200px"><li><button class="it">One</button></li><li><button class="it">Two</button></li></ul>');
    let opened = 0;
    cleanup.push(ui.contextMenu(list, () => { opened++; return [{label: 'Rename'}, {label: 'Delete'}]; }, {for: '.it'}));
    list.querySelectorAll('.it')[1].focus();
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => document.querySelector('x3-menu:popover-open')), 'the item menu opened').to.equal(true);
    expect(opened).to.equal(1);
    document.querySelector('x3-menu:popover-open').hide();
    await sleep(60);
  });
  it('a key nobody answers is not consumed', async () => {
    const b = mk('<button>plain</button>');
    b.focus();
    let ev = null;
    const spy = e => { if (e.key === 'F10') ev = e; };
    window.addEventListener('keydown', spy);
    cleanup.push(() => window.removeEventListener('keydown', spy));
    await sendKeys({press: 'Shift+F10'});
    await sleep(20);
    expect(ev?.defaultPrevented).to.equal(false);
  });
});

describe('consumer trial: toasts have a keyboard route and give focus back', () => {
  afterEach(() => toaster.clear());
  const MOD = /Mac/.test(navigator.platform) ? 'Meta' : 'Control';
  it('Mod+Z runs the newest Undo (outside text fields); F6 moves focus to the action; afterwards focus goes back', async () => {
    const b = mk('<button>Turn the nook off</button>'), field = mk('<input>');
    let undone = 0;
    b.focus();
    toaster.show('Classic navigation is on', {undo: () => { undone++; }});
    expect(await until(() => actionOf())).to.equal(true);
    field.focus();
    await sendKeys({press: `${MOD}+z`});
    await sleep(40);
    expect(undone, 'a text field keeps its own undo').to.equal(0);
    b.focus();
    await sendKeys({press: `${MOD}+z`});
    expect(await until(() => undone === 1), 'Mod+Z ran the Undo').to.equal(true);
    expect(document.activeElement, 'focus did not move').to.equal(b);
    toaster.show('Archived', {undo: () => { undone++; }});
    expect(await until(() => actionOf())).to.equal(true);
    await sendKeys({press: 'F6'});
    expect(await until(() => toaster.region.shadowRoot.activeElement === actionOf()), 'F6: focus on the action').to.equal(true);
    await sendKeys({press: 'Enter'});
    expect(await until(() => undone === 2)).to.equal(true);
    expect(await until(() => document.activeElement === b), 'focus went back where it was, not to <body>').to.equal(true);
    expect(await until(() => !ui.commands.get('toast.undo')), 'no key once no Undo shows').to.equal(true);
  });
  it('a pointer on the action gives focus back too', async () => {
    const b = mk('<button>Here</button>');
    b.focus();
    let ran = 0;
    toaster.show('Offline', {action: {label: 'Retry', run: () => { ran++; }}});
    expect(await until(() => actionOf())).to.equal(true);
    await sleep(350);
    await mouse('click', ...mid(actionOf()));
    expect(await until(() => ran === 1)).to.equal(true);
    expect(await until(() => document.activeElement === b), 'not <body>').to.equal(true);
  });
});

describe('consumer trial: the nook', () => {
  const search = installSearch(ui), nook = installNook(ui, {search, toast: toaster});
  const frames$ = [];
  afterEach(async () => {
    for (const f of frames$.splice(0)) { f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover()); f.remove(); }
    for (const k of Object.keys(localStorage)) if (k.includes(':consumer-trial:')) localStorage.removeItem(k);
    await frames(2);
  });
  const mount = async ({optional = true, list = true} = {}) => {
    cleanup.push(ui.commands.register([
      {name: 'ct.inbox', label: 'Inbox', icon: 'home', group: 'Go to', run() {}},
      {name: 'ct.storage', label: 'Storage', icon: 'search', group: 'Go to', run() {}},
    ]));
    const f = document.createElement('x3-nook-frame');
    f.setAttribute('app', 'consumer-trial');
    f.setAttribute(...(optional ? ['default', 'on'] : ['always', '']));
    f.innerHTML = '<main><a href="#inbox" id="row" style="position:fixed;left:20px;top:420px;width:240px;height:44px;display:block">Personal inbox</a></main>';
    document.body.append(f);
    frames$.push(f);
    await f.setPref({hinted: true, handle: 'large', view: list ? 'list' : 'grid'});
    await frames(2);
    return f;
  };
  const menuOf = f => f.root.querySelector('x3-popover.menu');
  const listed = () => ui.prefs.list().filter(d => d.id.startsWith('nook.')).map(d => d.id);

  it('while the nook is off its own options leave the preferences; only the switch stays', async () => {
    const f = await mount();
    expect(listed()).to.include.members(['nook.enabled', 'nook.handle', 'nook.view', 'nook.quick']);
    await f.setPref({enabled: false});
    expect(await until(() => listed().join() === 'nook.enabled'), `only the switch: ${listed()}`).to.equal(true);
    await f.setPref({enabled: true});
    expect(await until(() => listed().includes('nook.handle'))).to.equal(true);
  });

  it('nook.toggle: no description that contradicts its label, and "classic" finds it', async () => {
    await mount();
    const s = ui.commands.get('nook.toggle');
    expect(s.label).to.equal('Turn the nook off');
    expect(s.description ?? '', 'no "Show the nook" under "Turn the nook off"').to.not.match(/Show the nook/);
    expect(s.aliases.join(' ')).to.match(/classic/i);
    const p = search.pick({commands: true});
    cleanup.push(() => p.dispose());
    p.open('classic');
    expect(await until(() => [...p.list.querySelectorAll('.row .t')].some(t => t.textContent === 'Turn the nook off'))).to.equal(true);
  });

  it('a list row has a hover background (the list layout no longer overrides it)', async () => {
    const f = await mount();
    await f.open('menu');
    const tile = await until(() => menuOf(f).querySelector('.ls .tile')) && menuOf(f).querySelector('.ls .tile');
    await sleep(300);
    const before = getComputedStyle(tile).backgroundColor;
    await mouse('move', ...mid(tile));
    await sleep(120);
    expect(getComputedStyle(tile).backgroundColor, 'hovered').to.not.equal(before);
  });

  it('Escape in nook options goes back to the menu, one level; a second Escape closes', async () => {
    const f = await mount();
    await f.open('menu');
    expect(await until(() => menuOf(f).open)).to.equal(true);
    menuOf(f).querySelector('.pk > div').shadowRoot.querySelector('.opt').click();
    const opts = () => f.root.querySelector('x3-menu.sub');
    expect(await until(() => opts()?.open), 'options open').to.equal(true);
    await sleep(80);
    await sendKeys({press: 'Escape'});
    expect(await until(() => menuOf(f).open && !opts()?.open), 'back on the menu').to.equal(true);
    await sleep(80);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !menuOf(f).open), 'then closed').to.equal(true);
  });

  it('a click outside the open nook closes it and does not follow the link under it', async () => {
    const f = await mount(), row = f.querySelector('#row');
    let followed = 0;
    row.addEventListener('click', e => { followed++; e.preventDefault(); });
    await f.open('menu');
    expect(await until(() => menuOf(f).open)).to.equal(true);
    await sleep(300);
    await mouse('click', ...mid(row));
    expect(await until(() => !menuOf(f).open)).to.equal(true);
    await sleep(60);
    expect(followed).to.equal(0);
  });
});

describe('consumer trial: the preferences screen', () => {
  const box = async (attrs = '', width = 360) => {
    const d = mk(`<div style="inline-size:${width}px"><x3-preferences ${attrs}></x3-preferences></div>`);
    const el = d.firstChild;
    await el.ready;
    return {el, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)]};
  };
  const define = list => cleanup.push(ui.prefs.define(list));
  const three = () => define([
    {id: 'ct.a', label: 'Compact', group: 'Look', type: 'toggle', default: false},
    {id: 'ct.b', label: 'Bold', group: 'Look', type: 'toggle', default: false},
    {id: 'ct.c', label: 'Sounds', group: 'Alerts', type: 'toggle', default: true},
  ]);
  afterEach(() => Promise.all(['ct.a', 'ct.b', 'ct.c'].map(id => ui.prefs.field(id) && ui.prefs.set(id, undefined))));

  it('Reset all asks nothing and offers Undo; reset-all="none" leaves the button out and resetAll() is the app\'s to call', async () => {
    three();
    await ui.prefs.set('ct.a', true);
    const v = await box('group="Look"', 700);
    expect(await until(() => v.$('[data-f=all]'))).to.equal(true);
    v.$('[data-f=all]').click();
    await sleep(60);
    expect(document.querySelector('dialog[open]'), 'no confirmation').to.equal(null);
    expect(ui.prefs.cell('ct.a').getValue()).to.equal(false);
    expect(await until(() => actionOf()?.textContent === 'Undo'), 'Undo, in the toast').to.equal(true);
    actionOf().click();
    expect(await until(() => ui.prefs.cell('ct.a').getValue() === true)).to.equal(true);
    toaster.clear();
    const w = await box('group="Look" reset-all="none"', 700);
    await sleep(40);
    expect(w.$('[data-f=all]'), 'the app places it').to.equal(null);
    await w.el.resetAll();
    expect(ui.prefs.cell('ct.a').getValue()).to.equal(false);
    expect(await until(() => actionOf()?.textContent === 'Undo'), 'Undo still shows').to.equal(true);
    toaster.clear();
  });

  it('x3-preferences-group says which group shows (null: the list), and group = null goes back to the list', async () => {
    three();
    const v = await box('', 360), seen = [];
    v.el.addEventListener('x3-preferences-group', e => seen.push(e.detail.group));
    v.$$('.grp').find(b => b.dataset.g === 'Alerts').click();
    expect(await until(() => seen.length === 1)).to.equal(true);
    expect(seen[0]).to.equal('Alerts');
    v.el.group = null;
    expect(await until(() => seen.length === 2)).to.equal(true);
    expect(seen[1], 'back on the list').to.equal(null);
    expect(v.$('.cols').dataset.view).to.equal('list');
    v.el.group = 'Look';
    expect(await until(() => seen.at(-1) === 'Look')).to.equal(true);
  });

  it('rows carry no live regions of their own: one status and one alert for the screen', async () => {
    three();
    const v = await box('group="Look"', 700);
    await sleep(40);
    expect(v.$$('[role=status],[role=alert],[aria-live]').map(r => r.className)).to.deep.equal(['x3-sr-only live', 'x3-sr-only alert']);
  });
});

// Round 2: the four bugs round 1 left.
describe('consumer trial 2: page shortcuts pause behind an open sheet', () => {
  const deep = d => { let a = d.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const press = (d, key, init = {}, at = deep(d) ?? d.body) => { const ev = new d.defaultView.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, composed: true, ...init}); at.dispatchEvent(ev); return ev; };
  const page = u => {
    const ran = {page: 0, bound: 0, over: 0};
    cleanup.push(u.commands.register([
      {name: 'ct2.next', label: 'Next message', keys: ['j'], run: () => { ran.page++; }},
      {name: 'ct2.over', label: 'Over every layer', keys: ['Shift+F9'], overLayers: true, run: () => { ran.over++; }},
    ]));
    cleanup.push(u.bindings.bind({id: 'ct2.bound', keys: ['k'], run: () => { ran.bound++; }}));
    return ran;
  };

  it('a sheet x3 opens (light or manual): typed keys do not reach the page\'s shortcuts; an over-layer command still runs', async () => {
    const ran = page(ui);
    const b = mk('<button>page</button>');
    b.focus();
    press(document, 'j'); press(document, 'k');
    expect([ran.page, ran.bound], 'with nothing open the page has its keys').to.deep.equal([1, 1]);
    for (const [n, attrs] of [[1, ''], [2, 'popover="manual"']]) {
      const s = mk(`<x3-popover presentation="sheet" label="Sheet" ${attrs}><p>Content</p></x3-popover>`);
      s.show();
      expect(await until(() => s.open && s.presentation === 'sheet'), attrs || 'light').to.equal(true);
      await frames(2);
      press(document, 'j'); press(document, 'k');
      expect([ran.page, ran.bound], `${attrs || 'light'}: nothing ran behind the sheet`).to.deep.equal([1, 1]);
      press(document, 'F9', {shiftKey: true});
      expect(await until(() => ran.over === n), 'the over-layer command ran').to.equal(true);
      s.hide();
      expect(await until(() => !s.open)).to.equal(true);
      await frames(2);
    }
    b.focus();
    press(document, 'j');
    expect(ran.page, 'closed: the page has its keys again').to.equal(2);
  });

  it('the nook\'s phone sheet: a key that reaches the page runs no page shortcut; an over-layer command does; Escape closes the sheet', async () => {
    const r = await phone(390, 760, {app: 'ct2-sheet'});
    cleanup.push(r.dispose);
    const ran = page(r.ui), page$ = r.doc.body;
    await r.f.open('menu');
    const pop = r.f.root.querySelector('x3-popover.menu');
    expect(await until(() => pop.open && pop.presentation === 'sheet'), 'a sheet on a phone').to.equal(true);
    await sleep(120);
    // a sheet opened by a tap can leave focus on the page (no keyboard comes up), so a hardware key goes to the page
    press(r.doc, 'j', {}, page$); press(r.doc, 'k', {}, page$);
    expect([ran.page, ran.bound], 'no page shortcut behind the nook sheet').to.deep.equal([0, 0]);
    press(r.doc, 'F9', {shiftKey: true}, page$);
    expect(await until(() => ran.over === 1), 'an over-layer command runs').to.equal(true);
    press(r.doc, 'Escape');
    expect(await until(() => !pop.open), 'Escape still closes the sheet').to.equal(true);
  });
});

describe('consumer trial 2: a grid menu (an emoji reaction picker)', () => {
  const EMOJI = ['👍', '❤️', '😂', '🎉', '😮', '😢', '👀', '🙏', '🔥', '✅'];
  const check = m => {
    const items = [...m.querySelectorAll(':scope > button')], boxes = items.map(b => b.getBoundingClientRect());
    for (const [i, r] of boxes.entries()) {
      expect(r.width, `${EMOJI[i]} is at least 44 px wide`).to.be.at.least(44);
      expect(r.height, `${EMOJI[i]} is at least 44 px tall`).to.be.at.least(44);
      expect(r.width, `${EMOJI[i]} is a cell, not a row`).to.be.below(80);
    }
    expect(new Set(boxes.map(r => Math.round(r.top))).size, 'cells share rows').to.be.below(items.length);
    expect(new Set(boxes.map(r => Math.round(r.width))).size, 'cells are one size').to.equal(1);
    const surface = m.shadowRoot.querySelector('[part=surface]').getBoundingClientRect();
    for (const r of boxes) expect(r.right, 'inside the surface: it wraps').to.be.at.most(surface.right + 0.5);
    return items;
  };
  const picker = async doc => {
    const b = doc.createElement('button'), m = doc.createElement('x3-menu');
    b.textContent = 'React';
    m.setAttribute('grid', '');
    m.setAttribute('label', 'React');
    doc.body.append(b, m);
    cleanup.push(() => { m.remove(); b.remove(); });
    fillMenu(m, EMOJI.map(e => ({label: e, value: e})));
    m.show(b);
    expect(await until(() => m.open)).to.equal(true);
    await sleep(350);
    return m;
  };

  it('at 390 px: a sheet of fixed cells in rows, each at least 44 px', async () => {
    const f = mk('<iframe style="position:fixed;left:0;top:0;width:390px;height:700px;border:0"></iframe>');
    await new Promise(r => { if (f.contentDocument?.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const fui = install(f.contentDocument, {app: 'ct2-grid'});
    cleanup.push(() => fui.dispose());
    const m = await picker(f.contentDocument);
    expect(m.presentation).to.equal('sheet');
    check(m);
  });

  it('on a desktop: a popover of the same cells, wrapping; the arrow keys move along the cells', async () => {
    const m = await picker(document);
    expect(m.presentation).to.equal('popover');
    const items = check(m);
    items[0].focus();
    await sendKeys({press: 'ArrowRight'});
    expect(document.activeElement, 'ArrowRight: the next cell').to.equal(items[1]);
    await sendKeys({press: 'ArrowLeft'});
    expect(document.activeElement, 'ArrowLeft: back').to.equal(items[0]);
    m.hide();
  });

  it('forced colours: the chosen cell keeps a mark (a Highlight border); the others have none', async function () {
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => matchMedia('(forced-colors:active)').matches, () => false);
    if (!on) this.skip();
    try {
      const m = mk('<x3-menu grid label="React"></x3-menu>');
      fillMenu(m, [{label: '👍', checked: true}, {label: '❤️', checked: false}]);
      m.show({x: 40, y: 40});
      expect(await until(() => m.open)).to.equal(true);
      const [chosen, other] = [...m.querySelectorAll(':scope > button')].map(b => getComputedStyle(b));
      expect(chosen.borderTopStyle, 'the chosen cell is outlined').to.equal('solid');
      expect(parseFloat(chosen.borderTopWidth)).to.be.at.least(2);
      expect(other.borderTopStyle === 'none' || parseFloat(other.borderTopWidth) === 0, 'an unchosen cell is not').to.equal(true);
      m.hide();
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });
});

describe('consumer trial 2: Escape leaves a field a shortcut focused', () => {
  it('/ → type → Escape clears → Escape leaves the field, focus goes back, and a letter shortcut runs', async () => {
    const field = mk('<input type="search" aria-label="Search">'), b = mk('<button>Inbox</button>');
    let next = 0, typed = 0;
    field.addEventListener('input', () => { typed++; });
    cleanup.push(ui.commands.register([
      {name: 'ct2.search', label: 'Search', keys: ['/'], run: () => field.focus()},
      {name: 'ct2.letter', label: 'Next', keys: ['j'], run: () => { next++; }},
    ]));
    b.focus();
    await sendKeys({press: '/'});
    expect(document.activeElement, '/ focused the field').to.equal(field);
    await sendKeys({type: 'abc'});
    expect(field.value).to.equal('abc');
    typed = 0;
    await sendKeys({press: 'Escape'});
    expect(field.value, 'the first Escape clears').to.equal('');
    expect(typed, 'and says so (input)').to.be.at.least(1);
    expect(document.activeElement, 'and stays').to.equal(field);
    await sendKeys({press: 'Escape'});
    expect(document.activeElement, 'the next one leaves, back where / was pressed').to.equal(b);
    await sendKeys({press: 'j'});
    expect(next, 'the letter shortcut runs').to.equal(1);
    expect(field.value, 'and types nothing').to.equal('');
  });

  it('once focus has left the field, coming back by a click or Tab is an ordinary visit: Escape is the field\'s own', async () => {
    const field = mk('<input aria-label="Search">'), b = mk('<button>Inbox</button>'), other = mk('<button>Other</button>');
    cleanup.push(ui.commands.register({name: 'ct2.search', label: 'Search', keys: ['/'], run: () => field.focus()}));
    b.focus();
    await sendKeys({press: '/'});
    expect(document.activeElement).to.equal(field);
    await mouse('click', ...mid(other)); // leaves by a click
    other.focus();
    await mouse('click', ...mid(field)); // back by a click
    expect(document.activeElement).to.equal(field);
    await sendKeys({type: 'q'});
    await sendKeys({press: 'Escape'});
    expect(field.value, 'not cleared by the shortcut rule').to.equal('q');
    expect(document.activeElement, 'and not sent to the old origin').to.equal(field);
    b.focus();
    await sendKeys({press: '/'});
    await sendKeys({press: 'Tab'}); // leaves by Tab
    await sendKeys({press: 'Shift+Tab'}); // and back
    expect(document.activeElement).to.equal(field);
    await sendKeys({press: 'Escape'});
    expect(field.value, 'Tab back in: not cleared').to.equal('q');
    expect(document.activeElement, 'and Escape stays with the field').to.equal(field);
  });

  it('an empty field leaves on the first Escape; a field focused some other way keeps Escape to itself', async () => {
    const field = mk('<input type="search" aria-label="Search">'), b = mk('<button>Inbox</button>'), other = mk('<input aria-label="Name">');
    cleanup.push(ui.commands.register({name: 'ct2.search', label: 'Search', keys: ['/'], run: () => field.focus()}));
    b.focus();
    await sendKeys({press: '/'});
    await sendKeys({press: 'Escape'});
    expect(document.activeElement, 'empty: back at once').to.equal(b);
    other.focus();
    await sendKeys({type: 'x'});
    await sendKeys({press: 'Escape'});
    await sendKeys({press: 'Escape'});
    expect(document.activeElement).to.equal(other);
    expect(other.value).to.equal('x');
  });
});

// ---- round 3: the small gaps and three rule changes ----

describe('consumer trial 3: registrations replace by name', () => {
  it('a second register of a name replaces the first; disposing the replaced one is a no-op', async () => {
    const warn = console.warn, said = [];
    console.warn = (...a) => said.push(a.join(' '));
    try {
      const a = ui.commands.register({name: 'ct3.dup', label: 'First', run() {}});
      const b = ui.commands.register({name: 'ct3.dup', label: 'Second', run() {}});
      cleanup.push(a, b);
      expect(ui.commands.get('ct3.dup').label).to.equal('Second');
      expect(ui.commands.list({all: true}).filter(s => s.name === 'ct3.dup').length, 'listed once').to.equal(1);
      a();
      expect(ui.commands.has('ct3.dup'), 'disposing the replaced handle leaves the newer one').to.equal(true);
      expect(ui.commands.get('ct3.dup').label).to.equal('Second');
      b();
      expect(ui.commands.has('ct3.dup'), 'disposing the live one removes the name').to.equal(false);
      // the other order: the replaced registration is gone, so it does not come back when the newer one goes
      const c = ui.commands.register({name: 'ct3.dup', label: 'Third', run() {}});
      const d = ui.commands.register({name: 'ct3.dup', label: 'Fourth', run() {}});
      cleanup.push(c, d);
      d();
      expect(ui.commands.has('ct3.dup'), 'the replaced one does not come back').to.equal(false);
      c();
      expect(ui.commands.has('ct3.dup')).to.equal(false);
      await sleep(0);
      expect(said.filter(s => s.includes('ct3.dup')), 'nothing said with dev on').to.deep.equal([]);
    } finally { console.warn = warn; }
  });

  it('the replaced registration\'s keys go with it: only the newer record runs', async () => {
    const ran = [];
    const a = ui.commands.register({name: 'ct3.key', label: 'A', keys: ['Alt+Shift+9'], run: () => ran.push('a')});
    const b = ui.commands.register({name: 'ct3.key', label: 'B', keys: ['Alt+Shift+8'], run: () => ran.push('b')});
    cleanup.push(a, b);
    expect(ui.bindings.keysOf('ct3.key')).to.deep.equal(['Alt+Shift+8']);
    await ui.commands.invoke('ct3.key');
    expect(ran).to.deep.equal(['b']);
    b();
    expect(ui.bindings.keysOf('ct3.key'), 'the replaced keys do not come back').to.deep.equal([]);
    a();
  });

  it('a preference defined again replaces the earlier definition; disposing the replaced one is a no-op', () => {
    const a = ui.prefs.define({id: 'ct3.size', label: 'Size A', type: 'toggle', default: false});
    const b = ui.prefs.define({id: 'ct3.size', label: 'Size B', type: 'toggle', default: true});
    cleanup.push(a, b);
    expect(ui.prefs.field('ct3.size').label).to.equal('Size B');
    expect(ui.prefs.cell('ct3.size').getValue()).to.equal(true);
    expect(ui.prefs.list({all: true}).filter(d => d.id === 'ct3.size').length).to.equal(1);
    a();
    expect(ui.prefs.field('ct3.size')?.label, 'the newer one stays').to.equal('Size B');
    b();
    expect(ui.prefs.field('ct3.size')).to.equal(null);
    const c = ui.prefs.define({id: 'ct3.size', label: 'Size C', type: 'toggle', default: false});
    const d = ui.prefs.define({id: 'ct3.size', label: 'Size D', type: 'toggle', default: true});
    cleanup.push(c, d);
    d();
    expect(ui.prefs.field('ct3.size'), 'the replaced definition does not come back').to.equal(null);
    c();
  });
});

describe('consumer trial 3: the feedback composition is explicit', () => {
  it('core install and the nook register no feedback.open', async () => {
    const {ui: fui} = await frame();
    const n = installNook(fui);
    cleanup.push(() => n.dispose());
    expect(fui.commands.has('feedback.open')).to.equal(false);
  });
  it('installed, it registers feedback.open with its keys; `shortcuts: false` keeps the command without keys; `command: false` registers none', async () => {
    for (const [opts, has, keys] of [[{}, true, ['Alt+Shift+F']], [{shortcuts: false}, true, []], [{command: false}, false, null]]) {
      const {ui: fui} = await frame();
      const d = installFeedback(fui, {submit: async () => {}, capture: false, share: false, ...opts});
      cleanup.push(() => d.dispose());
      expect(fui.commands.has('feedback.open'), JSON.stringify(opts)).to.equal(has);
      if (keys) expect(fui.bindings.keysOf('feedback.open'), JSON.stringify(opts)).to.deep.equal(keys);
      expect(typeof d.open).to.equal('function');
    }
  });
});

describe('consumer trial 3: a view can take Escape first', () => {
  it('Escape is not reserved: binding it says nothing with dev on and validates clean', async () => {
    const warn = console.warn, said = [];
    console.warn = (...a) => said.push(a.join(' '));
    try {
      cleanup.push(ui.bindings.bind({id: 'ct3.clear', keys: 'Escape', run() {}}));
      await ui.bindings.loadReserved();
      await sleep(0); // the bind-time check runs once the tables are in
      expect(said.filter(s => s.includes('ct3.clear')), 'no reserved warning').to.deep.equal([]);
      expect(ui.bindings.validate('ct3.other', 'Escape').problems.map(p => p.reason)).to.not.include('reserved');
    } finally { console.warn = warn; }
  });

  it('a view binding on Escape runs with nothing open, and never while an overlay is open (the overlay gets it)', async () => {
    let cleared = 0;
    const b = mk('<button>Row</button>');
    cleanup.push(ui.commands.register({name: 'ct3.deselect', label: 'Clear selection', keys: ['Escape'], overLayers: true, run: () => { cleared++; }}));
    b.focus();
    await sendKeys({press: 'Escape'});
    expect(cleared, 'nothing open: the view clears its selection').to.equal(1);
    const d = mk('<dialog><button>OK</button></dialog>');
    d.showModal(); // a plain modal x3 never saw
    await sendKeys({press: 'Escape'});
    expect(d.open, 'the modal closes').to.equal(false);
    expect(cleared, 'and the page binding did not run').to.equal(1);
    const p = mk('<x3-popover label="P"><button>In</button></x3-popover>');
    p.show(b);
    expect(await until(() => p.open)).to.equal(true);
    b.focus();
    await sendKeys({press: 'Escape'});
    expect(await until(() => !p.open), 'the popover closes').to.equal(true);
    expect(cleared).to.equal(1);
  });

  it('a plain keydown handler that calls preventDefault() keeps Escape from the shell (the field return)', async () => {
    const view = mk('<div><input type="search" aria-label="Search"></div>'), field = view.firstChild, b = mk('<button>Inbox</button>');
    view.addEventListener('keydown', e => { if (e.key === 'Escape') e.preventDefault(); });
    cleanup.push(ui.commands.register({name: 'ct3.search', label: 'Search', keys: ['/'], run: () => field.focus()}));
    b.focus();
    await sendKeys({press: '/'});
    await sendKeys({type: 'ab'});
    await sendKeys({press: 'Escape'});
    expect(field.value, 'the view took it').to.equal('ab');
    expect(document.activeElement).to.equal(field);
  });
});

describe('consumer trial 3: flags declare a default', () => {
  it('a declared default reads before the app sets the flag, with no warning', async () => {
    const warn = console.warn, said = [];
    console.warn = (...a) => said.push(a.join(' '));
    try {
      ui.flags.define('ct3.ready', {label: 'Ready', default: true});
      const c = ui.flags.cell('ct3.ready');
      expect(c.getValue(), 'the default').to.equal(true);
      expect(ui.flags.has('ct3.ready')).to.equal(true);
      ui.flags.set('ct3.ready', false);
      expect(c.getValue(), 'set wins').to.equal(false);
      await sleep(10);
      expect(said.filter(s => s.includes('ct3.ready'))).to.deep.equal([]);
    } finally { console.warn = warn; ui.flags.set('ct3.ready', false); }
  });
});

describe('consumer trial 3: data-command works without bindAll', () => {
  it('a [data-command] control mounted after install runs its command, in the document and in a shadow root', async () => {
    let ran = 0;
    cleanup.push(ui.commands.register({name: 'ct3.go', label: 'Go', keys: ['Alt+Shift+G'], run: () => { ran++; }}));
    const b = mk('<button data-command="ct3.go">Go</button>');
    b.click();
    expect(ran, 'a click runs it').to.equal(1);
    const host = mk('<div></div>'), root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<button data-command="ct3.go">Go</button>';
    root.firstChild.click();
    expect(ran, 'inside a shadow root too').to.equal(2);
    b.focus();
    expect(await until(() => b.getAttribute('aria-keyshortcuts') === 'Alt+Shift+G'), 'focused, it shows its shortcut').to.equal(true);
  });
  it('an unavailable command is refused, not run', async () => {
    let ran = 0;
    cleanup.push(ui.commands.register({name: 'ct3.no', label: 'No', disabled: 'Not now', run: () => { ran++; }}));
    const b = mk('<button data-command="ct3.no">No</button>');
    b.click();
    expect(ran).to.equal(0);
    expect(b.getAttribute('aria-disabled')).to.equal('true');
  });
});

describe('consumer trial 3: menus', () => {
  it('fillMenu items take a description (a second line) and `danger`; the name stays the label', async () => {
    const m = mk('<x3-menu label="Create"></x3-menu>');
    fillMenu(m, [{label: 'Create with Stripe', description: 'Opens their site', value: 's'}, {label: 'Remove passkey', danger: true}]);
    m.show({x: 40, y: 40});
    expect(await until(() => m.open)).to.equal(true);
    const [two, bad] = m.querySelectorAll(':scope > button');
    const desc = two.querySelector('small'), name = m.querySelector(`#${CSS.escape(two.getAttribute('aria-labelledby') ?? 'none')}`);
    expect(desc?.textContent).to.equal('Opens their site');
    expect(name?.textContent, 'the name is the label').to.equal('Create with Stripe');
    expect(desc.getBoundingClientRect().top, 'on its own line').to.be.at.least(name.getBoundingClientRect().bottom - 1);
    expect(m.querySelector(`#${CSS.escape(two.getAttribute('aria-describedby'))}`)).to.equal(desc);
    const probe = mk('<span style="color:var(--x3-danger-text)"></span>');
    expect(getComputedStyle(bad).color, 'danger: the danger text colour').to.equal(getComputedStyle(probe).color);
    expect(getComputedStyle(two).color).to.not.equal(getComputedStyle(probe).color);
    m.hide();
  });

  it('ui.openMenu opens a menu from code, anchored to an element, and removes a built one when it closes', async () => {
    const row = mk('<button>Row 3</button>');
    let picked = null;
    const m = ui.openMenu([{label: 'Rename', run: () => { picked = 'rename'; }}, {label: 'Delete', danger: true}], {anchor: row, label: 'Row 3'});
    expect(m.localName).to.equal('x3-menu');
    expect(await until(() => m.open)).to.equal(true);
    expect(m.anchor).to.equal(row);
    expect(m.getAttribute('label')).to.equal('Row 3');
    expect(await until(() => m.contains(document.activeElement))).to.equal(true);
    m.querySelector('button').click();
    expect(picked).to.equal('rename');
    expect(await until(() => !m.isConnected), 'removed once closed').to.equal(true);
  });

  it('a menu sheet\'s grip is a "Close" item from the moment it opens, and initial focus is unchanged', async () => {
    const f = mk('<iframe style="position:fixed;left:0;top:0;width:390px;height:700px;border:0"></iframe>');
    await new Promise(r => { if (f.contentDocument?.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const fui = install(f.contentDocument, {app: 'ct3-grip'});
    cleanup.push(() => fui.dispose());
    const m = f.contentDocument.createElement('x3-menu');
    m.setAttribute('label', 'Actions');
    f.contentDocument.body.append(m);
    fillMenu(m, [{label: 'One'}, {label: 'Two'}]);
    m.show({x: 10, y: 10});
    const g = m.shadowRoot.querySelector('.grip');
    expect(m.presentation).to.equal('sheet');
    expect(g.getAttribute('aria-label'), 'named at once, before the drag code loads').to.equal('Close');
    expect(g.getAttribute('role'), 'an item the menu may own').to.equal('menuitem');
    await frames(4);
    expect(m.shadowRoot.activeElement, 'the grip does not take the initial focus').to.not.equal(g);
    m.hide();
  });
});

describe('consumer trial 3: buttons, switch, confirm', () => {
  const forced = async (win, fn) => {
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => win.matchMedia('(forced-colors:active)').matches, () => false);
    try { if (on) fn(); } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  };
  it('.x3-ghost: borderless, no ground, accent text; borderless in forced colours too', async () => {
    const {doc, win} = await frame();
    doc.body.innerHTML = '<button class="x3-ghost">Add another</button><span style="color:var(--x3-accent-text)"></span>';
    const [g, probe] = doc.body.children, cs = win.getComputedStyle(g);
    expect(cs.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(parseFloat(cs.borderTopWidth)).to.equal(0);
    expect(cs.color).to.equal(win.getComputedStyle(probe).color);
    expect(g.getBoundingClientRect().height, 'a control-height target').to.be.at.least(32);
    await forced(win, () => expect(parseFloat(win.getComputedStyle(g).borderTopWidth), 'forced colours: still borderless').to.equal(0));
  });

  it('role=switch: a track that is filled when checked, in forced colours too', async () => {
    const {doc, win} = await frame();
    doc.body.innerHTML = '<button role="switch" aria-checked="false" aria-label="Wi-Fi"></button><button role="switch" aria-checked="true" aria-label="Sync"></button><span style="color:var(--x3-accent)"></span>';
    const [off, on, probe] = doc.body.children, r = off.getBoundingClientRect();
    expect(r.width, 'a track').to.be.at.least(40);
    expect(r.width).to.be.above(r.height * 1.4);
    expect(parseFloat(win.getComputedStyle(off).borderTopLeftRadius)).to.be.at.least(r.height / 2 - 1);
    expect(win.getComputedStyle(on).backgroundColor, 'checked: the accent').to.equal(win.getComputedStyle(probe).color);
    expect(win.getComputedStyle(off).backgroundColor).to.not.equal(win.getComputedStyle(on).backgroundColor);
    await forced(win, () => expect(win.getComputedStyle(off).backgroundColor, 'forced colours: checked and unchecked differ').to.not.equal(win.getComputedStyle(on).backgroundColor));
  });

  it('ui.confirm `focus`: Cancel first on a plain confirm, or Confirm first on a danger one', async () => {
    for (const [opts, want] of [[{focus: 'cancel'}, 'cancel'], [{danger: true, focus: 'confirm'}, 'ok'], [{danger: true}, 'cancel'], [{}, 'ok']]) {
      const answer = ui.confirm({title: 'Remove?', ...opts});
      expect(await until(() => !!document.activeElement?.closest?.('dialog[open]')), JSON.stringify(opts)).to.equal(true);
      expect(document.activeElement.value, JSON.stringify(opts)).to.equal(want);
      document.querySelector('dialog[open] button[value=cancel]').click();
      expect(await answer).to.equal(false);
    }
  });
});

describe('consumer trial 3: .x3-file-drop has a choose control', () => {
  it('the whole zone is the file input: a drop or a press lands on it, Tab reaches it and the zone shows focus', async () => {
    const {doc, win} = await frame();
    doc.body.innerHTML = '<button>before</button><label class="x3-file-drop">Drop files here or <span class="x3-secondary">Choose files</span><input type="file" multiple></label>';
    const zone = doc.querySelector('.x3-file-drop'), input = zone.querySelector('input'), z = zone.getBoundingClientRect(), i = input.getBoundingClientRect();
    expect(z.height, 'a real zone').to.be.at.least(44);
    for (const k of ['left', 'top', 'right', 'bottom']) expect(Math.abs(i[k] - z[k]), `the input covers it (${k})`).to.be.below(1.5);
    expect(win.getComputedStyle(input).opacity).to.equal('0');
    expect(doc.elementFromPoint(z.left + z.width / 2, z.top + z.height / 2), 'a press lands on the input').to.equal(input);
    expect(win.getComputedStyle(zone.querySelector('.x3-secondary')).display, 'the choose control shows').to.not.equal('none');
    expect(win.getComputedStyle(zone).borderTopStyle, 'drawn as a zone').to.equal('dashed');
    doc.querySelector('button').focus();
    await sendKeys({press: 'Tab'});
    expect(doc.activeElement).to.equal(input);
    expect(win.getComputedStyle(zone).outlineStyle, 'the zone shows focus').to.not.equal('none');
  });
});

describe('consumer trial 3: an icon\'s box is reserved before its glyph', () => {
  it('in a server-rendered page, an undefined <x3-icon> already takes its final box', async () => {
    const f = mk('<iframe style="position:fixed;left:0;top:0;width:300px;height:200px;border:0"></iframe>');
    await new Promise(r => { if (f.contentDocument?.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const doc = f.contentDocument;
    doc.head.innerHTML = `<style data-x3>${styleText()}</style>`;
    doc.body.innerHTML = '<p style="font-size:16px"><span>Back</span><x3-icon key="back"></x3-icon><span>Next</span></p>';
    const i = doc.querySelector('x3-icon').getBoundingClientRect();
    expect(f.contentWindow.customElements.get('x3-icon'), 'not defined in this page').to.equal(undefined);
    expect(i.width, '1.25em').to.be.closeTo(20, 0.5);
    expect(i.height).to.be.closeTo(20, 0.5);
  });
});

describe('consumer trial 3: the nook handle and its focus flag', () => {
  let p = null;
  afterEach(async () => { await p?.dispose(); p = null; });
  it('the small handle is a 44 px target; only the dot\'s pixels take a press directly (the tap zone arbitrates the rest)', async () => {
    p = await phone(390, 700, {app: 'ct3-handle', handle: 'small'});
    const h = p.handle(), r = h.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    expect(r.width, 'its box').to.be.at.least(44);
    expect(r.height).to.be.at.least(44);
    expect(p.f.root.elementFromPoint(cx, cy), 'the dot takes a press').to.equal(h);
    const inside = p.f.root.elementFromPoint(Math.min(cx, p.win.innerWidth - 1) - 14, Math.min(cy, p.win.innerHeight - 1) - 14);
    expect(inside, 'the box around the dot does not').to.not.equal(h);
  });
  it('`nook.focused` holds while focus is inside the nook', async () => {
    p = await phone(800, 600, {app: 'ct3-focus', handle: 'small'});
    expect(p.ui.flags.has('nook.focused')).to.equal(false);
    expect(p.ui.flags.labelled().some(f => f.id === 'nook.focused'), 'a condition people can pick').to.equal(true);
    p.win.focus();
    p.handle().focus();
    expect(await until(() => p.ui.flags.has('nook.focused')), 'focus is on the handle').to.equal(true);
    p.doc.getElementById('field').focus();
    expect(await until(() => !p.ui.flags.has('nook.focused')), 'and left with it').to.equal(true);
  });
});

describe('consumer trial 3: frame.mode is a cell', () => {
  it('frame.mode is a Cell of on/off that tells when it moves', async () => {
    const p = await phone(390, 700, {app: 'ct3-mode', on: false});
    try {
      const m = p.f.mode;
      expect(typeof m?.onDirty, 'a cell').to.equal('function');
      expect(m.getValue()).to.equal('off');
      let told = 0;
      const off = m.onDirty(() => { told++; });
      await p.f.setPref({enabled: true});
      expect(await until(() => m.getValue() === 'on')).to.equal(true);
      expect(told).to.be.at.least(1);
      off();
    } finally { await p.dispose(); }
  });
});

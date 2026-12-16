// The first consumers' shell trials (bindle and 3sln.me, round 1): each x3 bug they hit, reproduced and kept fixed.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {styleText} from '../../src/core/sheets.js';
import {fillMenu} from '../../src/core/menu.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const mid = el => { const r = el.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; };

const ui = install(document, {app: 'consumer-trial'});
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
  for (const [name, opts] of [['installed', {}], ['installed without norm', {install: {norm: false}}], ['server-rendered', {ssr: true}]]) {
    it(`${name}: a hidden element with an app or role display stays hidden`, async () => {
      const {doc, win} = await frame(APP, opts);
      doc.body.innerHTML = BODY;
      for (const el of doc.body.children) expect(win.getComputedStyle(el).display, el.className).to.equal('none');
    });
  }
  it('inside a shadow root that adopts ui.css.shadow', async () => {
    const host = mk('<div></div>'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [...ui.css.shadow, ui.sheet`.field{display:flex}`];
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
    if (optional) f.setAttribute('optional', '');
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

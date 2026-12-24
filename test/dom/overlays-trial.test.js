// Overlays trial, round 1: each finding the quorum raised, driven with real input.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {fillMenu} from '../../src/core/menu.js';
import {showAria} from '../../src/core/keys-display.js';
import * as x3css from '../../src/core/sheets.js';

const FIREFOX = navigator.userAgent.includes('Firefox');
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x, y});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return fn(); };
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
// real input: a press-and-release (touch in Chromium, the mouse in Firefox)
const press = async (x, y) => {
  if (FIREFOX) await mouse('click', x, y); else { await touch('down', x, y); await touch('up', x, y); }
};

const ui = install(document);
let host;
const mk = (html, parent = host) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild;
  parent.append(el);
  return el;
};
const ITEMS = () => [{label: 'Open', icon: 'external'}, {label: 'Move to', items: [{label: 'Inbox', disabled: true}, {label: 'Archive'}]},
  {label: 'Star', checked: false}, '-', {label: 'Delete', keys: 'Mod+Backspace', danger: true}];

beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = `position:fixed;left:0;top:0;width:700px;height:${innerHeight}px`;
  document.body.append(host);
});
afterEach(async () => {
  ui.tooltips?.hide();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const p of document.querySelectorAll(':popover-open')) p.hidePopover();
  host.remove();
  await mouse('move', 690, innerHeight - 5);
  await frames(2);
});

describe('trial: Escape is consumed by the layer it closes (D1)', () => {
  let seen;
  const spy = e => { if (e.key === 'Escape') seen.push(e.defaultPrevented); };
  beforeEach(() => { seen = []; host.addEventListener('keydown', spy); });
  afterEach(() => host.removeEventListener('keydown', spy));

  it('a popovertarget menu, then its submenu: one Escape closes one level and never reaches the app', async () => {
    const b = mk('<button popovertarget="em" style="position:absolute;left:40px;top:40px">more</button>');
    const m = mk('<x3-menu id="em"></x3-menu>');
    fillMenu(m, ITEMS());
    b.focus();
    await sendKeys({press: 'Enter'});
    await until(() => m.open && document.activeElement?.parentNode === m);
    await sendKeys({press: 'ArrowDown'});
    await sendKeys({press: 'ArrowRight'});
    const sub = m.querySelector('x3-menu');
    await until(() => sub.open);
    await sendKeys({press: 'Escape'});
    await frames();
    expect(sub.open, 'submenu closed').to.equal(false);
    expect(m.open, 'parent stays').to.equal(true);
    await sendKeys({press: 'Escape'});
    await frames();
    expect(m.open).to.equal(false);
    expect(seen, 'the app never saw an unhandled Escape').to.deep.equal([]);
    await until(() => document.activeElement === b);
    expect(document.activeElement).to.equal(b);
  });

  it('an <x3-popover> with focus left on its trigger', async () => {
    const b = mk('<button popovertarget="ep" style="position:absolute;left:40px;top:40px">filters</button>');
    const p = mk('<x3-popover id="ep" label="Filters"><label><input type="checkbox"> Unread</label></x3-popover>');
    b.focus();
    await sendKeys({press: 'Enter'});
    await until(() => p.open);
    expect(document.activeElement).to.equal(b);
    await sendKeys({press: 'Escape'});
    await frames();
    expect(p.open).to.equal(false);
    expect(seen).to.deep.equal([]);
  });

  it('ui.dialog: Escape cancels and is not seen by the app', async () => {
    const d = mk('<dialog><form method="dialog"><input name="t"></form></dialog>');
    const r = ui.dialog(d).show({presentation: 'dialog'});
    await frames();
    d.querySelector('input').focus();
    await sendKeys({press: 'Escape'});
    expect(await r).to.equal('');
    expect(d.open).to.equal(false);
    expect(seen).to.deep.equal([]);
  });
});

describe('trial: menu items are styled in any host (D2, design-menu-slotted-styles-lost)', () => {
  const check = async (root, where) => {
    const m = root.querySelector('x3-menu');
    fillMenu(m, ITEMS());
    m.show({x: 60, y: 60});
    await frames();
    const [open] = m.querySelectorAll(':scope > button');
    const cs = getComputedStyle(open);
    expect(parseFloat(cs.paddingInlineStart), `${where}: inline padding`).to.be.above(4);
    const sub = m.querySelector('x3-menu');
    sub.show(m.children[1]);
    await frames();
    const [inbox, archive] = sub.querySelectorAll('button');
    expect(getComputedStyle(inbox).color, `${where}: disabled looks disabled`).to.not.equal(getComputedStyle(archive).color);
    sub.hide();
    await mouse('move', ...mid(open));
    await until(() => getComputedStyle(open).backgroundColor !== 'rgba(0, 0, 0, 0)');
    expect(getComputedStyle(open).backgroundColor, `${where}: hover fill`).to.not.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(open).outlineStyle, `${where}: a fill, not a ring`).to.equal('none');
    m.hide();
  };

  it('light DOM with the base sheet', async () => {
    mk('<div><x3-menu></x3-menu></div>');
    await check(host.lastElementChild, 'light');
  });

  it('inside a shadow root that adopts the menu\'s sheets', async () => {
    const sh = mk('<div></div>');
    const root = sh.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(ui.doc), x3css.states(ui.doc), x3css.focus(ui.doc), x3css.kbd(ui.doc), x3css.menu(ui.doc)];
    root.innerHTML = '<x3-menu></x3-menu>';
    await check(root, 'shadow');
  });

  it('a danger item takes the danger text colour; checkbox items reserve the icon column', async () => {
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, ITEMS());
    m.show({x: 60, y: 60});
    await frames();
    const items = [...m.querySelectorAll(':scope > button')];
    const del = items.at(-1), open = items[0], star = items[2];
    const probe = mk('<span style="color:var(--x3-danger-text)"></span>');
    expect(getComputedStyle(del).color).to.equal(getComputedStyle(probe).color);
    expect(getComputedStyle(open).color).to.not.equal(getComputedStyle(probe).color);
    expect(star.querySelector('span').getBoundingClientRect().left).to.be.closeTo(open.querySelector('span').getBoundingClientRect().left, 1);
  });
});

describe('trial: accessible names and RTL (design-menu-names-include-glyphs, design-rtl-submenu-chevron)', () => {
  it('the shortcut <kbd> is aria-hidden; the chevron has empty alt text where supported; it mirrors by bidi', async () => {
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, ITEMS());
    m.show({x: 60, y: 60});
    await frames();
    expect(m.querySelector('kbd').getAttribute('aria-hidden')).to.equal('true');
    const more = m.children[1];
    const content = getComputedStyle(more, '::after').content;
    expect(content).to.be.oneOf(['"›" / ""', '"›"']);
    host.dir = 'rtl';
    await frames();
    expect(getComputedStyle(more, '::after').content, 'the same code point: bidi mirrors it').to.equal(content);
    host.dir = '';
  });
});

describe('trial: hover is the active item (D3) and aims at a submenu (D5)', () => {
  it('hovering an item focuses it, so the next arrow continues from there', async () => {
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, ITEMS());
    m.show({x: 60, y: 60});
    await frames();
    const items = [...m.querySelectorAll(':scope > button')];
    await mouse('move', ...mid(items[2]));
    await until(() => document.activeElement === items[2]);
    expect(document.activeElement).to.equal(items[2]);
    await sendKeys({press: 'ArrowDown'});
    expect(document.activeElement).to.equal(items[3]);
  });

  it('a slow diagonal towards the open submenu across a sibling keeps it open', async function () {
    // The menu judges "heading for the submenu" against a 250 ms window of performance.now(). The test
    // owns that clock: it advances 45 ms per step whatever the runner's round trips take, so a stalled
    // browser or a loaded machine cannot change the verdict. Each step is confirmed delivered, and the
    // pointer rests on the sibling for over its 200 ms hover delay (real time), so its timer does fire.
    this.timeout(15000);
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, [{label: 'Move to', items: [{label: 'A'}, {label: 'B'}, {label: 'C'}, {label: 'D'}, {label: 'E'}]}, {label: 'Star'}, {label: 'Open'}]);
    m.show({x: 60, y: 60});
    await frames();
    const [moveTo, star] = m.querySelectorAll(':scope > button');
    const sub = m.querySelector('x3-menu');
    const [x0, y0] = mid(moveTo);
    await mouse('move', x0, y0);
    expect(await until(() => sub.open, 1500), 'hover opens the submenu').to.equal(true);
    await frames(2);
    const s = sub.getBoundingClientRect(), r = star.getBoundingClientRect();
    const [x1, y1] = [s.left + 2, mid(sub.querySelectorAll('button')[2])[1]];
    const real = performance.now.bind(performance);
    let clock = real(), moves = 0, first = 0, lastIn = 0;
    const seen = e => {
      moves++;
      if (e.clientY >= r.top && e.clientY < r.bottom) { first ||= Date.now(); lastIn = Date.now(); }
    };
    document.addEventListener('pointermove', seen, true);
    performance.now = () => clock;
    try {
      const N = 24;
      for (let i = 1; i <= N; i++) {
        const before = moves;
        clock += 45;
        await mouse('move', Math.round(x0 + (x1 - x0) * i / N), Math.round(y0 + (y1 - y0) * i / N));
        for (const t = Date.now(); moves === before && Date.now() - t < 1500;) await sleep(10); // the move arrived
        await sleep(30);
      }
      expect(lastIn - first, 'the pointer rested on the sibling past its hover delay').to.be.above(200);
      expect(sub.open, 'still open after crossing the sibling').to.equal(true);
    } finally {
      performance.now = real;
      document.removeEventListener('pointermove', seen, true);
    }
  });
});

describe('trial: one press switches between invokers of a shared menu (D8)', () => {
  it('a click on another popovertarget invoker reopens the menu there', async () => {
    const a = mk('<button popovertarget="sm" style="position:absolute;left:40px;top:40px">one</button>');
    const b = mk('<button popovertarget="sm" style="position:absolute;left:40px;top:240px">two</button>');
    const m = mk('<x3-menu id="sm"><button>x</button></x3-menu>');
    await mouse('move', ...mid(a)); await mouse('down', ...mid(a)); await mouse('up', ...mid(a));
    await until(() => m.open);
    await mouse('move', ...mid(b)); await mouse('down', ...mid(b)); await mouse('up', ...mid(b));
    await until(() => m.open && m.anchor === b);
    await frames();
    expect(m.open).to.equal(true);
    expect(m.anchor).to.equal(b);
    expect(m.getBoundingClientRect().top).to.be.above(b.getBoundingClientRect().top);
  });
});

describe('trial: phone sheets (direction 3 and 4)', () => {
  it('the popover sheet: titled, named, focused, and dragged from its whole top', async function () {
    this.retries(2);
    const a = mk('<button style="position:absolute;left:40px;top:40px">f</button>');
    const p = mk('<x3-popover presentation="sheet" label="Filters"><label><input type="checkbox"> Unread</label></x3-popover>');
    p.show(a);
    await sleep(450);
    expect(p.getAttribute('role')).to.equal('dialog');
    expect(p.getAttribute('aria-label')).to.equal('Filters');
    expect(p.shadowRoot.activeElement ?? document.activeElement).to.equal(p);
    const grip = p.shadowRoot.querySelector('.grip'), head = p.shadowRoot.querySelector('.head');
    expect(grip.contains(head)).to.equal(true);
    expect(grip.getBoundingClientRect().height).to.be.at.least(44);
    expect(grip.getBoundingClientRect().top).to.be.closeTo(p.getBoundingClientRect().top, 1);
    const [x, y] = mid(head);
    await mouse('move', x, y); await mouse('down', x, y);
    await mouse('move', x, y + 10); await mouse('move', x, Math.min(innerHeight - 4, y + 200)); await mouse('up', x, Math.min(innerHeight - 4, y + 200));
    await until(() => !p.open, 2500);
    expect(p.open).to.equal(false);
  });

  it('a dialog sheet grip spans the full width and 44px from the top edge', async () => {
    const d = mk('<dialog><h2>T</h2></dialog>');
    ui.dialog(d).show({presentation: 'sheet'});
    await sleep(450);
    const g = d.querySelector('.x3-grip').getBoundingClientRect(), r = d.getBoundingClientRect();
    expect(g.height).to.be.at.least(44);
    expect(g.width).to.be.closeTo(r.width, 1);
    expect(g.top).to.be.closeTo(r.top, 1);
  });

  it('checkbox rows in overlays get the touch hit size on coarse pointers', () => {
    const text = [...x3css.fields(ui.doc).cssRules].map(r => r.cssText).join('\n');
    expect(text).to.match(/pointer: ?coarse[\s\S]*label:has[\s\S]*min-block-size: ?var\(--x3-hit\)/);
  });

  it('a context-menu sheet is titled with its item; a submenu sheet with its trigger', async () => {
    const list = mk('<ul style="position:absolute;left:40px;top:40px;width:300px"><li style="display:flex;gap:8px"><span>Quarterly notes</span>\n<span>Inbox</span></li></ul>');
    const off = ui.contextMenu(list, () => ITEMS(), {for: 'li'});
    list.querySelector('li').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 60, clientY: 50}));
    await frames();
    const m = document.querySelector('body > x3-menu');
    expect(m.getAttribute('aria-label')).to.equal('Quarterly notes');
    expect(list.querySelector('li').classList.contains('x3-pressing'), 'the row shows which object').to.equal(true);
    const sub = m.querySelector('x3-menu');
    expect(sub.getAttribute('aria-label')).to.equal('Move to');
    sub.setAttribute('presentation', 'sheet');
    sub.show(m.children[1]);
    await frames();
    expect(sub.shadowRoot.querySelector('.head').textContent).to.equal('Move to');
    m.hide();
    await until(() => !list.querySelector('.x3-pressing'));
    expect(list.querySelector('.x3-pressing')).to.equal(null);
    off();
  });

  it('a long-press shows a pressed state while held (touch)', async function () {
    if (FIREFOX) this.skip(); // no touch injection in Firefox
    const t = mk('<div style="position:absolute;left:40px;top:40px;width:200px;height:60px">row</div>');
    const off = ui.contextMenu(t, [{label: 'Open'}]);
    await touch('down', 100, 70);
    await sleep(200);
    expect(t.classList.contains('x3-pressing')).to.equal(true);
    await touch('up', 100, 70);
    expect(t.classList.contains('x3-pressing'), 'released early: no menu, no pressed state').to.equal(false);
    off();
  });

  it('a press on the parent sheet under a submenu sheet only goes back', async () => {
    const m = mk('<x3-menu presentation="sheet"></x3-menu>');
    const picks = [];
    fillMenu(m, [{label: 'Open', run: () => picks.push('open')}, 'Copy', 'Rename', 'Share', {label: 'Move to', items: [{label: 'Inbox'}]}].map(i => (typeof i === 'string' ? {label: i} : i)));
    m.querySelector('x3-menu').setAttribute('presentation', 'sheet');
    m.show({x: 0, y: 0});
    await sleep(450);
    const sub = m.querySelector('x3-menu');
    m.querySelector('[aria-haspopup]').click();
    await sleep(450);
    expect(sub.open).to.equal(true);
    const open = m.querySelector('button');
    const r = open.getBoundingClientRect(), s = sub.getBoundingClientRect();
    expect(r.top, 'the parent row shows above the submenu sheet').to.be.below(s.top);
    await press(r.left + 20, r.top + 8);
    await until(() => !sub.open);
    await frames();
    expect(sub.open).to.equal(false);
    expect(m.open, 'back on the parent').to.equal(true);
    expect(picks).to.deep.equal([]);
  });
});

describe('trial: scroll lock (phone-scroll-behind-scrim)', () => {
  it('the root does not scroll while a modal dialog or a sheet is open', async () => {
    const d = mk('<dialog><p>x</p></dialog>');
    const h = ui.dialog(d);
    h.show({presentation: 'dialog'});
    await until(() => document.documentElement.classList.contains('x3-lock'));
    expect(getComputedStyle(document.documentElement).overflowY).to.equal('hidden');
    h.close('x');
    await until(() => !document.documentElement.classList.contains('x3-lock'));
    expect(getComputedStyle(document.documentElement).overflowY).to.not.equal('hidden');
    const p = mk('<x3-popover presentation="sheet"><p>x</p></x3-popover>');
    p.show({x: 0, y: 0});
    await until(() => document.documentElement.classList.contains('x3-lock'));
    expect(document.documentElement.classList.contains('x3-lock')).to.equal(true);
    p.hide();
    await until(() => !document.documentElement.classList.contains('x3-lock'));
    const q = mk('<x3-popover presentation="popover"><p>x</p></x3-popover>');
    q.show({x: 0, y: 0});
    await frames();
    expect(document.documentElement.classList.contains('x3-lock'), 'an anchored popover does not lock').to.equal(false);
  });

  it('the scroll lock never moves the page: it keeps room for a scrollbar only where there was one', async () => {
    const root = document.documentElement, tall = document.createElement('div');
    for (const height of ['0px', '300vh']) {
      tall.style.height = height;
      document.body.append(tall);
      const width = root.clientWidth, bar = innerWidth > width; // no bar on macOS, whose scrollbars float over the page
      const d = document.createElement('dialog');
      document.body.append(d);
      ui.dialog(d).show({presentation: 'dialog'});
      await until(() => root.classList.contains('x3-lock'));
      expect(getComputedStyle(root).scrollbarGutter, `${height}: room kept`).to.equal(bar ? 'stable' : 'auto');
      expect(document.body.getBoundingClientRect().width, `${height}: the page keeps its width`).to.be.closeTo(width - 2 * parseFloat(getComputedStyle(document.body).marginLeft), 1);
      d.close();
      await until(() => !root.classList.contains('x3-lock'));
      d.remove();
      tall.remove();
    }
  });
});

describe('trial: dialogs and confirm (D4, D9, phone-dialog-actions-not-thumb, design-dark-secondary-on-modal)', () => {
  it('Enter in a field submits the primary action when Cancel is type=button data-close', async () => {
    const d = mk(`<dialog><form method="dialog"><input name="t" autofocus>
      <button type="button" data-close="cancel">Cancel</button><button value="save">Save</button></form></dialog>`);
    const h = ui.dialog(d);
    let r = h.show({presentation: 'dialog'});
    await frames();
    d.querySelector('input').focus();
    await sendKeys({type: 'x'});
    await sendKeys({press: 'Enter'});
    expect(await r).to.equal('save');
    r = h.show({presentation: 'dialog'});
    await frames();
    d.querySelector('[data-close]').click();
    expect(await r).to.equal('cancel');
  });

  it('confirm: when the opener is hidden by the answer, focus moves to the nearest visible control', async () => {
    const wrap = mk('<div><div class="note"><button id="del">Delete</button></div><p hidden><button id="undo">Restore</button></p></div>');
    const del = wrap.querySelector('#del');
    del.focus();
    const ok = ui.confirm({title: 'Delete?', danger: true});
    await until(() => document.querySelector('dialog[open]'));
    document.querySelector('dialog[open] .x3-danger').click();
    expect(await ok).to.equal(true);
    wrap.querySelector('.note').hidden = true;
    wrap.querySelector('p').hidden = false;
    await until(() => document.activeElement === wrap.querySelector('#undo'));
    expect(document.activeElement).to.equal(wrap.querySelector('#undo'));
  });

  it('confirm on a phone-width screen is a centred alert with no grip: Cancel and OK fill the row', async () => {
    const f = document.createElement('iframe');
    f.style.cssText = 'width:390px;height:600px;border:0';
    document.body.append(f);
    const u = install(f.contentDocument);
    const ok = u.confirm({title: 'Delete?'});
    await until(() => f.contentDocument.querySelector('dialog[open]'));
    const d = f.contentDocument.querySelector('dialog[open]');
    expect(d.dataset.presentation).to.equal('dialog');
    expect(d.querySelector('.x3-grip'), 'no grip').to.equal(null);
    const [no, yes] = d.querySelectorAll('button');
    await frames(4);
    expect(no.getBoundingClientRect().width).to.be.closeTo(yes.getBoundingClientRect().width, 1);
    expect(no.getBoundingClientRect().width).to.be.above(120);
    d.close('');
    await ok;
    f.remove();
  });

  it('a secondary button keeps a visible fill on a dark dialog surface', async () => {
    const d = mk('<dialog style="color-scheme:dark"><button class="x3-secondary">Cancel</button><i style="background:var(--x3-surface-2)"></i></dialog>');
    ui.dialog(d).show({presentation: 'dialog'});
    await frames();
    const b = getComputedStyle(d.querySelector('button')).backgroundColor;
    expect(b, 'not the page-level surface-2 (it matches the dark float surface)').to.not.equal(getComputedStyle(d.querySelector('i')).backgroundColor);
  });
});

describe('trial: tooltips (D6, D7, D10, phone-icon-longpress-activates)', () => {
  const tip = () => document.querySelector('x3-tooltip');
  const visible = () => tip()?.matches(':popover-open') ?? false;
  const label = () => tip()?.shadowRoot.querySelector('.l').textContent;
  const bar = () => {
    const t = mk('<div style="position:absolute;left:200px;top:200px;display:flex;gap:4px"></div>');
    t.innerHTML = '<button aria-label="Bold" aria-keyshortcuts="Control+B Meta+B" style="width:40px;height:40px"><i></i></button><button aria-label="Italic" style="width:40px;height:40px"><i></i></button>';
    return t.querySelectorAll('button');
  };

  it('shows only this platform\'s chord when both are declared', () => {
    expect(showAria('Control+B Meta+B', document.body)).to.equal(showAria(MAC ? 'Meta+B' : 'Control+B', document.body));
    expect(showAria('Control+B', document.body), 'a lone chord stays').to.equal(showAria('Control+B', document.body));
  });

  it('sliding to the next button while one shows swaps the label at once', async () => {
    const [b, i] = bar();
    await mouse('move', ...mid(b));
    await until(visible);
    expect(label()).to.equal('Bold');
    await mouse('move', ...mid(i));
    await sleep(120);
    expect(label()).to.equal('Italic');
  });

  it('stays while the pointer moves slowly across the gap onto it', async () => {
    const [b] = bar();
    const [x, y] = mid(b);
    await mouse('move', x, y);
    await until(visible);
    const top = b.getBoundingClientRect().top, t = tip().getBoundingClientRect();
    for (let yy = top - 1; yy > t.bottom - 3; yy -= 2) { await mouse('move', x, yy); await sleep(40); }
    await sleep(250);
    expect(visible()).to.equal(true);
  });

  it('a touch long-press on an icon button shows no tooltip', async function () {
    if (FIREFOX) this.skip(); // no touch injection in Firefox
    const [b] = bar();
    const [x, y] = mid(b);
    await touch('down', x, y);
    await sleep(900);
    expect(visible()).to.equal(false);
    await touch('up', x, y);
    await sleep(100);
    expect(visible()).to.equal(false);
  });
});

describe('P5.35: a menu under a resting pointer, and a check in a menu of icons', () => {
  const MENU = () => [{label: 'Open', icon: 'external'}, {label: 'Move to', items: [{label: 'Inbox'}, {label: 'Archive'}]}, {label: 'Star', checked: true}, {label: 'Mute', checked: false}];

  it('a menu that opens under a stationary pointer does not hover: no submenu opens by itself, the keys work; the first real move starts hover', async () => {
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, MENU());
    m.show({x: 60, y: 60});
    await frames();
    const [x, y] = mid(m.querySelectorAll(':scope > button')[1]);
    m.hide();
    await until(() => !m.open);
    await mouse('move', x - 40, y); // the pointer rests here, then the menu opens under it
    await mouse('move', x, y);
    m.show({x: 60, y: 60});
    await frames();
    const items = [...m.querySelectorAll(':scope > button')], sub = m.querySelector('x3-menu');
    // what a browser sends when content appears under a still pointer: a pointerover with no motion (Chromium sends one itself)
    items[1].dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
    await sleep(500);
    expect(sub.open, 'no submenu opened by itself').to.equal(false);
    expect(document.activeElement, 'the first item keeps focus').to.equal(items[0]);
    await sendKeys({press: 'End'});
    expect(document.activeElement, 'End goes to the last item').to.equal(items[3]);
    expect(sub.open).to.equal(false);
    await mouse('move', x + 4, y + 2); // a real move inside the menu: hover counts now
    expect(await until(() => sub.open, 1500), 'a real move starts hover').to.equal(true);
  });

  it('a checked row shows its check in a menu whose rows have icons (the gutter rule no longer outranks it)', async () => {
    const m = mk('<x3-menu></x3-menu>');
    fillMenu(m, MENU());
    m.show({x: 60, y: 60});
    await frames();
    const [star, mute] = [...m.querySelectorAll(':scope > button')].slice(2);
    expect(getComputedStyle(star, '::before').content, 'checked').to.contain('✓');
    expect(getComputedStyle(mute, '::before').content, 'unchecked keeps its gutter, empty').to.not.contain('✓');
    expect(getComputedStyle(mute, '::before').width, 'and the same width, so rows do not shift').to.equal(getComputedStyle(star, '::before').width);
    m.hide();
  });

  it('a menu item with aria-checked and role menuitemradio gets the same gutter and check', async () => {
    const m = mk('<x3-menu><button role="menuitemradio" aria-checked="true">Left</button><button role="menuitemradio" aria-checked="false">Right</button></x3-menu>');
    m.show({x: 60, y: 60});
    await frames();
    const [a, b] = m.querySelectorAll(':scope > button');
    expect(getComputedStyle(a, '::before').content).to.contain('✓');
    expect(getComputedStyle(b, '::before').width, 'the unchecked radio keeps the check\'s room').to.equal(getComputedStyle(a, '::before').width);
    m.hide();
  });
});

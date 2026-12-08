// Overlays trial, round 2: each finding the quorum raised against build e84b207, driven with real input.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {fillMenu} from '../../src/core/menu.js';

const FIREFOX = navigator.userAgent.includes('Firefox');
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x, y});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return fn(); };
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
// press, drag down (inside the viewport: Firefox drops pointers that leave it) and lift
const drag = async (x, y, dy = 200) => {
  const to = Math.min(innerHeight - 4, y + dy);
  await mouse('move', x, y); await mouse('down', x, y);
  await mouse('move', x, y + 10); await mouse('move', x, to); await mouse('up', x, to);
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
  {label: 'Star', checked: false}, '-', {label: 'Delete', keys: 'Mod+Backspace'}];

beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = `position:fixed;left:0;top:0;width:${Math.min(700, innerWidth)}px;height:${innerHeight}px`;
  document.body.append(host);
});
afterEach(async () => {
  ui.tooltips?.hide();
  document.documentElement.removeAttribute('dir');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const p of document.querySelectorAll(':popover-open')) p.hidePopover();
  host.remove();
  await mouse('move', Math.min(690, innerWidth - 5), innerHeight - 5);
  await frames(2);
});

const tip = () => document.querySelector('x3ui-tooltip');
const visible = () => tip()?.matches(':popover-open') ?? false;
const bar = () => {
  const t = mk('<div style="position:absolute;left:200px;top:200px;display:flex;gap:4px"></div>');
  t.innerHTML = '<button aria-label="Bold" aria-keyshortcuts="Control+B Meta+B" style="width:40px;height:40px"><i></i></button><button aria-label="Italic" style="width:40px;height:40px"><i></i></button>';
  return [...t.querySelectorAll('button')];
};

describe('trial r2: a keyboard tooltip consumes Escape (desktop-r2-tooltip-escape-leaks)', () => {
  it('the first Escape closes only the tooltip and leaves focus; the next goes to the app', async () => {
    const seen = [];
    const spy = e => { if (e.key === 'Escape') seen.push(e.key); };
    host.addEventListener('keydown', spy);
    const pre = mk('<button style="position:absolute;left:100px;top:200px">pre</button>');
    const [bold] = bar();
    pre.focus();
    await sendKeys({press: 'Tab'});
    expect(document.activeElement).to.equal(bold);
    await until(visible, 1500);
    expect(visible(), 'keyboard focus shows the tooltip').to.equal(true);
    await sendKeys({press: 'Escape'});
    await frames();
    expect(visible(), 'tooltip closed').to.equal(false);
    expect(document.activeElement, 'focus stays on the trigger').to.equal(bold);
    expect(seen, 'the app never saw that Escape').to.deep.equal([]);
    await sendKeys({press: 'Escape'});
    expect(seen, 'the next Escape reaches the app').to.deep.equal(['Escape']);
    host.removeEventListener('keydown', spy);
  });
});

describe('trial r2: Tab leaves a menu stack from the invoker (desktop-r2-menu-tab-skips-rows)', () => {
  // rows like the deck's file list: focusable rows holding the invoker, and one menu shared after the list
  const setup = async () => {
    const root = mk('<div></div>').attachShadow({mode: 'open'}); // the deck's demos live in shadow roots
    root.adoptedStyleSheets = [ui.css.norm, ui.css.base];
    root.innerHTML = '<ul style="list-style:none"><li tabindex="0" id="r1"><button id="b1" popovertarget="tm">more</button></li><li tabindex="0" id="r2"><button id="b2" popovertarget="tm">more</button></li></ul><x3ui-menu id="tm"></x3ui-menu><pre tabindex="0" id="code">code</pre>';
    const [b1, b2] = root.querySelectorAll('button'), [r1, r2] = root.querySelectorAll('li'), m = root.querySelector('x3ui-menu'), code = root.querySelector('#code');
    root.addEventListener('click', e => { if (e.target.closest('[popovertarget]')) fillMenu(m, ITEMS()); });
    b1.focus();
    await sendKeys({press: 'Enter'});
    await until(() => m.open && root.activeElement?.parentNode === m);
    await sendKeys({press: 'ArrowDown'});
    await sendKeys({press: 'ArrowRight'});
    const sub = m.querySelector('x3ui-menu');
    await until(() => sub.open && root.activeElement?.parentNode === sub);
    return {b1, b2, r1, r2, code, m, sub, root};
  };

  it('Tab from an open submenu closes both and lands on the next control after the invoker', async () => {
    const {r2, m, sub, root} = await setup();
    await sendKeys({press: 'Tab'});
    await until(() => !m.open);
    expect(m.open || sub.open).to.equal(false);
    expect(root.activeElement, 'the next row, not past the list').to.equal(r2);
  });

  it('Shift+Tab goes to the control before the invoker, not onto it', async () => {
    const {r1, m, root} = await setup();
    await sendKeys({press: 'Shift+Tab'});
    await until(() => !m.open);
    expect(m.open).to.equal(false);
    expect(root.activeElement, 'the row holding the invoker').to.equal(r1);
  });

  it('Tab from the root menu does the same', async () => {
    const {r2, m, root} = await setup();
    await sendKeys({press: 'ArrowLeft'}); // back to the root menu
    await until(() => root.activeElement?.parentNode === m);
    await sendKeys({press: 'Tab'});
    await until(() => !m.open);
    expect(root.activeElement).to.equal(r2);
  });
});

describe('trial r2: confirm never drops focus to the body (D9)', () => {
  const answer = async () => {
    const ok = ui.confirm({title: 'Delete?', danger: true});
    await until(() => document.querySelector('dialog[open]'));
    document.querySelector('dialog[open] .x3-danger').click();
    expect(await ok).to.equal(true);
  };

  it('the opener is removed with a display:contents wrapper: focus climbs to a control further up', async () => {
    const wrap = mk('<section><div style="display:contents"><button id="del">Delete</button></div><p><a href="#keep" id="keep">Keep</a></p></section>');
    wrap.querySelector('#del').focus();
    const done = answer();
    await done;
    wrap.querySelector('div').remove();
    await until(() => document.activeElement === wrap.querySelector('#keep'));
    expect(document.activeElement).to.equal(wrap.querySelector('#keep'));
  });

  it('keeps climbing past ancestors that hold no control, up to one that does', async () => {
    const wrap = mk('<div><nav><a href="#top" id="top">Top</a></nav><section><div><span><button id="del">Delete</button></span></div></section></div>');
    wrap.querySelector('#del').focus();
    await answer();
    wrap.querySelector('section').hidden = true;
    await until(() => document.activeElement === wrap.querySelector('#top'));
    expect(document.activeElement).to.equal(wrap.querySelector('#top'));
    expect(document.activeElement).to.not.equal(document.body);
  });

  it('works inside a shadow root', async () => {
    const h = mk('<div></div>');
    const root = h.attachShadow({mode: 'open'});
    root.innerHTML = '<div style="display:contents"><button id="del">Delete</button></div><button id="keep">Keep</button>';
    root.querySelector('#del').focus();
    await answer();
    root.querySelector('div').remove();
    await until(() => root.activeElement === root.querySelector('#keep'));
    expect(root.activeElement).to.equal(root.querySelector('#keep'));
  });
});

describe('trial r2: a touch tooltip names the control only (phone-touch-tooltip-shows-shortcut)', () => {
  it('hover shows the shortcut; a touch long-press on the same button does not', async function () {
    if (FIREFOX) this.skip(); // no touch injection in Firefox
    const [b, i] = bar();
    const [x, y] = mid(b);
    await mouse('move', 5, 5); await mouse('down', 5, 5); await mouse('up', 5, 5); // a mouse is in use
    await mouse('move', x, y);
    await until(visible);
    expect(tip().shadowRoot.querySelector('.k').textContent, 'hover: the shortcut').to.not.equal('');
    await mouse('move', 5, 5);
    await until(() => !visible());
    await touch('down', x, y);
    await until(visible, 1200);
    expect(tip().shadowRoot.querySelector('.l').textContent).to.equal('Bold');
    expect(tip().shadowRoot.querySelector('.k').textContent, 'touch: the label only').to.equal('');
    await touch('up', x, y);
    void i;
  });
});

describe('trial r2: shortcuts keep their chord order in RTL (desktop-r2-rtl-shortcut-order)', () => {
  it('a kbd is left-to-right; in an RTL menu it still sits at the inline end', async () => {
    const wrap = mk('<div dir="rtl"><x3ui-menu></x3ui-menu></div>');
    const m = wrap.firstElementChild;
    fillMenu(m, ITEMS());
    m.show({x: 300, y: 100});
    await frames();
    const kbd = m.querySelector('kbd'), item = kbd.parentElement;
    expect(getComputedStyle(kbd).direction).to.equal('ltr');
    if (getComputedStyle(kbd).display === 'none') return; // no fine pointer: hints are hidden
    const label = item.querySelector('span').getBoundingClientRect(), k = kbd.getBoundingClientRect();
    expect(k.right, 'the hint is at the end (left) of an RTL row').to.be.below(label.left + 1);
  });

  it('the tooltip shortcut is left-to-right on an RTL page', async () => {
    document.documentElement.dir = 'rtl';
    const [b] = bar();
    await mouse('move', 5, 5); await mouse('down', 5, 5); await mouse('up', 5, 5);
    await mouse('move', ...mid(b));
    await until(visible);
    expect(getComputedStyle(tip().shadowRoot.querySelector('.k')).direction).to.equal('ltr');
  });
});

describe('trial r2: keyboard focus in a menu has a ring (desktop-r2-menu-focus-ring, design-r2-menu-focus-low-contrast)', () => {
  const open = async () => {
    const b = mk('<button popovertarget="fm">more</button>');
    const m = mk('<x3ui-menu id="fm"></x3ui-menu>');
    fillMenu(m, ITEMS());
    b.focus();
    await sendKeys({press: 'Enter'});
    await until(() => m.open && document.activeElement?.parentNode === m);
    return m;
  };
  const probe = () => { const p = mk('<i style="color:var(--x3-focus)"></i>'); return getComputedStyle(p).color; };

  it('the focused item has a 2px --x3-focus outline inside its box; the expanded parent has a fill only', async () => {
    const m = await open();
    const [first, parent] = m.querySelectorAll(':scope > button');
    expect(document.activeElement).to.equal(first);
    const cs = getComputedStyle(first);
    expect(cs.outlineStyle).to.equal('solid');
    expect(cs.outlineWidth).to.equal('2px');
    expect(cs.outlineOffset, 'inside the item, so the menu surface does not clip it').to.equal('-2px');
    expect(cs.outlineColor).to.equal(probe());
    await sendKeys({press: 'ArrowDown'});
    await sendKeys({press: 'ArrowRight'});
    const sub = m.querySelector('x3ui-menu');
    await until(() => sub.open && document.activeElement?.parentNode === sub);
    expect(getComputedStyle(parent).outlineStyle, 'the expanded parent is not the focus').to.equal('none');
    expect(getComputedStyle(parent).backgroundColor).to.not.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(document.activeElement).outlineStyle).to.equal('solid');
  });

  it('forced colours keep the outline', async function () {
    if (FIREFOX) this.skip();
    const m = await open();
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      await frames();
      expect(getComputedStyle(document.activeElement).outlineStyle).to.equal('solid');
      expect(document.activeElement.parentNode).to.equal(m);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });
});

describe('trial r2: the chevron follows the resolved side (desktop-r2-chevron-after-flip)', () => {
  const chevron = async (dir, x) => {
    const wrap = mk(`<div dir="${dir}"><x3ui-menu></x3ui-menu></div>`);
    const m = wrap.firstElementChild;
    fillMenu(m, ITEMS());
    m.show({x, y: 100});
    await frames();
    const sub = m.querySelector('x3ui-menu');
    sub.show(m.children[1]);
    await until(() => sub.open);
    await frames(4);
    const content = getComputedStyle(m.querySelector('[aria-haspopup]'), '::after').content;
    const flipped = sub.matches(':state(flip)');
    m.hide();
    await until(() => !m.open);
    return {content, flipped};
  };
  const BACK = '‹', FORWARD = '›';

  it('LTR: forward when there is room, back when the submenu flips to the left', async () => {
    const roomy = await chevron('ltr', 20);
    expect(roomy.flipped).to.equal(false);
    expect(roomy.content).to.include(FORWARD);
    const edge = await chevron('ltr', innerWidth - 150);
    expect(edge.flipped).to.equal(true);
    expect(edge.content).to.include(BACK);
  });

  it('RTL: the flip swaps the (bidi-mirrored) glyph too', async () => {
    const roomy = await chevron('rtl', innerWidth - 150);
    const edge = await chevron('rtl', 20);
    expect(roomy.flipped).to.equal(false);
    expect(roomy.content).to.include(FORWARD);
    expect(edge.flipped).to.equal(true);
    expect(edge.content).to.include(BACK);
  });
});

describe('trial r2: a sheet menu\'s head is not content of the menu (design-r2-sheet-title-inside-menu, phone-menu-header-bottom-band-dead)', () => {
  const sheet = async () => {
    const m = mk('<x3ui-menu presentation="sheet" label="Quarterly notes"></x3ui-menu>');
    fillMenu(m, ITEMS());
    m.show({x: 0, y: 0});
    await sleep(450);
    return m;
  };

  it('the visible head is aria-hidden; the menu is named by aria-label', async () => {
    const m = await sheet();
    const head = m.shadowRoot.querySelector('.head');
    expect(head.textContent).to.equal('Quarterly notes');
    expect(head.getAttribute('aria-hidden')).to.equal('true');
    expect(m.getAttribute('role')).to.equal('menu');
    expect(m.getAttribute('aria-label')).to.equal('Quarterly notes');
  });

  it('the grab area covers the gap between the head and the first item', async () => {
    const m = await sheet();
    const grip = m.shadowRoot.querySelector('.grip'), head = m.shadowRoot.querySelector('.head');
    const item = m.querySelector(':scope > button').getBoundingClientRect(), h = head.getBoundingClientRect(), g = grip.getBoundingClientRect();
    expect(item.top - h.bottom, 'room under the title').to.be.at.least(7);
    expect(g.bottom, 'the grip reaches the first item (its box overlaps the top of it)').to.be.at.least(item.top - 1);
    const at = m.shadowRoot.elementsFromPoint(g.left + g.width / 2, item.top - 3);
    expect(at.includes(grip), 'a touch just above the first item grabs the grip').to.equal(true);
  });
});

describe('trial r2: a dialog sheet drags from its heading (phone-dialog-title-not-draggable)', () => {
  const open = async html => {
    const d = mk(html);
    const r = ui.dialog(d).show({presentation: 'sheet'});
    await sleep(500); // the slide-in, and the drag handlers that load on first use
    return {d, r};
  };

  it('a drag that starts on the aria-labelledby heading dismisses it', async () => {
    const {d, r} = await open('<dialog aria-labelledby="dt"><p id="lead">Lead</p><h2 id="dt">Edit note</h2><textarea rows="3"></textarea></dialog>');
    const [x, y] = mid(d.querySelector('#dt'));
    await drag(x, y);
    expect(await r).to.equal('');
    expect(d.open).to.equal(false);
  });

  it('without aria-labelledby, the first heading drags', async () => {
    const {d, r} = await open('<dialog><h3>Title</h3><textarea rows="3"></textarea></dialog>');
    await drag(...mid(d.querySelector('h3')));
    expect(await r).to.equal('');
  });

  it('a control in the content never starts a drag', async () => {
    const {d} = await open('<dialog aria-labelledby="dt"><h2 id="dt">Edit note</h2><textarea rows="3" style="width:100%"></textarea><button type="button">Go</button></dialog>');
    await drag(...mid(d.querySelector('textarea')));
    await sleep(350);
    expect(d.open, 'dragging in the textarea selects text').to.equal(true);
    await drag(...mid(d.querySelector('button:not(.x3-grip)'))); // (the grip is a button now, and a drag on it does dismiss)
    await sleep(350);
    expect(d.open).to.equal(true);
  });

  it('the grip still drags', async () => {
    const {d, r} = await open('<dialog aria-labelledby="dt"><h2 id="dt">Edit note</h2></dialog>');
    const g = d.querySelector('.x3-grip').getBoundingClientRect();
    await drag(g.left + g.width / 2, g.top + 8);
    expect(await r).to.equal('');
  });
});

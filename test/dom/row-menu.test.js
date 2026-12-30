// Rows with a menu (`@3sln/x3/row-menu`): "⋯" on hover and focus with a fine pointer and always in touch mode, the menu
// from "⋯", Shift+F10 and a long-press, focus coming back, no primary action after a long-press, the "⋯" name, RTL, and
// the roving-grid case. Pages are iframes at the page's top-left, so a point in one is the same point for real input.
// Chromium: real touch through CDP. Firefox: no touch injection, so its long-press is a held real mouse in touch mode.
import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {rowMenu} from '../../src/core/row-menu.js';
import {rovingGrid} from '../../src/core/roving-grid.js';
import {install as installTable} from '../../src/compositions/table/index.js';
import * as x3css from '../../src/core/sheets.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x: Math.round(x), y: Math.round(y)});
const touch = (type, x, y) => executeServerCommand('touch', {type, id: 1, x: Math.round(x), y: Math.round(y)});

const made = [];
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  await mouse('move', 700, 700);
  for (const f of made.splice(0).reverse()) { try { await f(); } catch { /* gone */ } }
});

const PEOPLE = ['Ada Lovelace', 'Ben Okri', 'Cleo Hart'];
const ROWS = (attrs = '') => `<ul class="people" ${attrs} style="list-style:none;margin:0;padding:0;inline-size:320px">${PEOPLE.map((p, i) =>
  `<li class="x3-row" data-id="p${i}"><a href="#p${i}">${p}</a><button type="button" class="x3-quiet x3-round x3-row-more"><x3-icon key="more"></x3-icon></button></li>`).join('')}</ul>`;
const ITEMS = row => [{label: 'Message', run: () => row.dataset.ran = 'message'}, {label: 'Change role', description: 'Admin or member'}, '-', {label: 'Remove', danger: true}];

/** A list page in an iframe at the top-left corner; `input: 'touch'` installs it in touch mode. */
async function page({input, html = ROWS(), dir} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;left:0;top:0;border:0;inline-size:400px;block-size:500px;z-index:99999;background:#fff';
  fr.srcdoc = `<!doctype html><html${dir ? ` dir="${dir}"` : ''}><body style="margin:0;padding:16px">${html}`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app: 'rm', input});
  win.focus(); // Firefox: a new frame takes no focus after one was removed that had it
  made.push(() => { ui.dispose(); fr.remove(); });
  if (input) { // the pointer rewrite is a lazy module: wait until it is on
    let seen = '';
    doc.addEventListener('pointermove', e => { seen = e.pointerType; });
    expect(await until(() => { doc.dispatchEvent(new win.PointerEvent('pointermove', {pointerType: 'mouse'})); return seen === 'touch'; })).to.equal(true);
  }
  const list = doc.querySelector('.people');
  const rows = list && rowMenu(ui, list, ITEMS);
  await frames(2);
  const clicks = [];
  doc.addEventListener('click', e => { if (e.target.closest?.('a')) { clicks.push(e.target.textContent); e.preventDefault(); } });
  const at = e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
  const open = () => [...doc.querySelectorAll('x3-menu')].filter(m => m.open);
  return {fr, doc, win, ui, list, rows, clicks, at, open, $: s => doc.querySelector(s), $$: s => [...doc.querySelectorAll(s)],
    more: i => doc.querySelectorAll('.x3-row-more')[i], link: i => doc.querySelectorAll('.x3-row a')[i]};
}
const opacity = (p, el) => p.win.getComputedStyle(el).opacity;

it('.x3-row-text keeps long text to one line, or as many as --x3-row-lines says', async () => {
  const {row} = await import('../../src/core/row-menu.js');
  const host = document.createElement('div');
  host.attachShadow({mode: 'open'}).innerHTML = `<div style="inline-size:200px;line-height:20px"><strong class="x3-row-text">${'Household Goods and Garden Furniture '.repeat(9)}</strong></div>`;
  host.shadowRoot.adoptedStyleSheets = [row(host.shadowRoot)];
  document.body.append(host);
  const height = () => host.shadowRoot.querySelector('strong').getBoundingClientRect().height;
  expect(height()).to.be.closeTo(20, 1);
  host.style.setProperty('--x3-row-lines', '2');
  expect(height()).to.be.closeTo(40, 1);
  host.remove();
});

describe('row menu: "⋯"', () => {
  it('is named from its row ("More actions for Ada Lovelace") and says it opens a menu; an own aria-label is kept', async () => {
    const p = await page({html: ROWS().replace('class="x3-quiet x3-round x3-row-more">', 'class="x3-quiet x3-round x3-row-more" aria-label="Options">')});
    expect(p.more(0).getAttribute('aria-label')).to.equal('Options');
    expect(p.more(1).getAttribute('aria-label')).to.equal('More actions for Ben Okri');
    expect(p.more(1).getAttribute('aria-haspopup')).to.equal('menu');
    // a row rendered later is named on refresh()
    const li = p.doc.createElement('li');
    li.className = 'x3-row';
    li.innerHTML = '<a href="#d">Dev Patel</a><button type="button" class="x3-quiet x3-round x3-row-more"></button>';
    p.list.append(li);
    p.rows.refresh();
    expect(li.querySelector('button').getAttribute('aria-label')).to.equal('More actions for Dev Patel');
  });

  it('a label option names the row (the accessible name, and the menu)', async () => {
    const p = await page({html: ROWS()});
    p.rows.dispose();
    rowMenu(p.ui, p.list, ITEMS, {label: row => `${row.querySelector('a').textContent} (${row.dataset.id})`});
    expect(p.more(2).getAttribute('aria-label')).to.equal('More actions for Cleo Hart (p2)');
    p.more(2).click();
    await frames(2);
    expect(p.open()[0]?.getAttribute('label')).to.equal('Cleo Hart (p2)');
  });

  it('with a fine pointer it is hidden at rest and shows on hover and focus within the row', async function () {
    const p = await page();
    if (!p.win.matchMedia('(hover:hover) and (pointer:fine)').matches) this.skip();
    expect(opacity(p, p.more(0)), 'at rest').to.equal('0');
    p.win.focus(); // Firefox matches :focus-within only in the focused frame
    p.link(0).focus();
    expect(opacity(p, p.more(0)), 'focus within the row').to.equal('1');
    expect(opacity(p, p.more(1)), 'another row').to.equal('0');
    p.link(0).blur();
    const c = p.at(p.link(1));
    await mouse('move', c.x, c.y);
    await frames(1);
    expect(opacity(p, p.more(1)), 'hover').to.equal('1');
    expect(opacity(p, p.more(0))).to.equal('0');
  });

  it('in touch mode it is always shown', async () => {
    const p = await page({input: 'touch'});
    expect(p.$$('.x3-row-more').map(b => opacity(p, b))).to.deep.equal(['1', '1', '1']);
  });

  it('opens the row\'s menu (descriptions, a destructive item), sets aria-expanded, and gives focus back on Escape', async () => {
    const p = await page();
    const c = p.at(p.more(1));
    await mouse('click', c.x, c.y);
    await frames(2);
    const [m] = p.open();
    expect(m, 'a menu').to.exist;
    expect(m.getAttribute('label')).to.equal('Ben Okri');
    expect([...m.querySelectorAll('[role=menuitem]')].map(b => b.querySelector('span').firstChild.textContent)).to.deep.equal(['Message', 'Change role', 'Remove']);
    expect(m.querySelector('small').textContent).to.equal('Admin or member');
    expect(m.querySelectorAll('button')[2].classList.contains('x3-tone-danger')).to.equal(true);
    expect(p.more(1).getAttribute('aria-expanded')).to.equal('true');
    expect(p.win.getComputedStyle(p.more(1)).opacity, 'stays shown while its menu is open').to.equal('1');
    await sendKeys({press: 'Escape'});
    expect(await until(() => !m.open)).to.equal(true);
    expect(await until(() => p.doc.activeElement === p.more(1)), 'focus back on "⋯"').to.equal(true);
    expect(p.more(1).getAttribute('aria-expanded')).to.equal('false');
    expect(p.clicks).to.deep.equal([]);
  });

  it('a chosen item runs for its row', async () => {
    const p = await page();
    p.more(2).click();
    await frames(2);
    p.open()[0].querySelector('button').click();
    expect(p.$$('.x3-row')[2].dataset.ran).to.equal('message');
  });
});

describe('row menu: keys', () => {
  it('Shift+F10 on the row\'s link opens its menu; Escape gives focus back to the link', async () => {
    const p = await page();
    p.link(0).focus();
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => p.open().length === 1)).to.equal(true);
    expect(p.open()[0].getAttribute('label')).to.equal('Ada Lovelace');
    expect(p.open()[0].contains(p.doc.activeElement), 'focus in the menu').to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => p.doc.activeElement === p.link(0))).to.equal(true);
    expect(p.clicks, 'the link was not followed').to.deep.equal([]);
  });

  it('in a roving grid the list is one tab stop, the arrows reach "⋯", and Shift+F10 on a row opens its menu', async () => {
    const html = `<button id="before">before</button><div class="people" role="grid" aria-label="People" style="inline-size:320px">${PEOPLE.map((n, i) =>
      `<div class="x3-row" role="row" data-key="p${i}"><span role="gridcell"><a href="#p${i}">${n}</a></span><span role="gridcell"><button type="button" class="x3-quiet x3-round x3-row-more"></button></span></div>`).join('')}</div>`;
    // in this document: Firefox tabs out of a frame the test focused by script
    const box = document.createElement('div');
    box.innerHTML = html;
    document.body.append(box);
    const ui = install(document), list = box.querySelector('.people'), rows = rowMenu(ui, list, ITEMS), grid = rovingGrid(list, {focus: 'row'});
    made.push(() => { rows.dispose(); grid.dispose(); box.remove(); });
    const p = {doc: document, $: s => box.querySelector(s), $$: s => [...box.querySelectorAll(s)], more: i => box.querySelectorAll('.x3-row-more')[i],
      open: () => [...document.querySelectorAll('x3-menu')].filter(m => m.open)};
    const ax = await executeServerCommand('ax', {selector: '.people .x3-row-more'}); // Chromium's accessibility tree; false elsewhere
    if (ax) expect([ax.role, ax.name]).to.deep.equal(['button', 'More actions for Ada Lovelace']);
    p.$('#before').focus();
    expect(p.$$('.people [tabindex="0"]').length, 'one stop').to.equal(1);
    await sendKeys({press: 'Tab'});
    const first = p.$$('[role=row]')[0];
    expect(p.doc.activeElement).to.equal(first);
    await sendKeys({press: 'ArrowRight'});
    await sendKeys({press: 'ArrowRight'});
    expect(p.doc.activeElement, 'the arrows reach "⋯"').to.equal(p.more(0));
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowLeft'});
    await sendKeys({press: 'ArrowDown'});
    const second = p.$$('[role=row]')[1];
    expect(p.doc.activeElement).to.equal(second);
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => p.open().length === 1)).to.equal(true);
    expect(p.open()[0].getAttribute('label')).to.equal('Ben Okri');
    await sendKeys({press: 'Escape'});
    expect(await until(() => p.doc.activeElement === second), 'focus back on the row').to.equal(true);
  });
});

describe('row menu: long-press', () => {
  // Chromium: a real touch on a desktop page; Firefox: a held real mouse in touch mode
  const press = async (p, el, hold) => {
    const c = p.at(el);
    if (TOUCH) { await touch('down', c.x, c.y); await sleep(hold); return () => touch('up', c.x, c.y); }
    await mouse('move', c.x, c.y); await mouse('down', c.x, c.y); await sleep(hold);
    return () => mouse('up', c.x, c.y);
  };
  const longPage = () => page({input: TOUCH ? undefined : 'touch'});

  it('opens the row\'s menu once, never follows the link, and gives focus back to the link', async () => {
    const p = await longPage();
    const row = p.$$('.x3-row')[1];
    const lift = await press(p, p.link(1), 250);
    expect(p.open().length, 'not yet').to.equal(0);
    expect(p.win.getComputedStyle(row).userSelect, 'no text selection while held').to.equal('none');
    await sleep(450);
    expect(p.open().length, 'one menu').to.equal(1);
    expect(p.open()[0].getAttribute('label')).to.equal('Ben Okri');
    await lift();
    await sleep(200);
    expect(p.open().length, 'the lift does not dismiss it, nor open another').to.equal(1);
    expect(p.clicks, 'no primary action').to.deep.equal([]);
    expect(p.doc.location.hash).to.equal('');
    p.open()[0].hide();
    expect(await until(() => p.doc.activeElement === p.link(1)), 'focus on the row\'s link').to.equal(true);
    expect(row.classList.contains('x3-pressing')).to.equal(false);
  });

  it('a short tap follows the link; moving (a scroll) cancels the long-press', async () => {
    const p = await longPage();
    let lift = await press(p, p.link(0), 60);
    await lift();
    expect(await until(() => p.clicks.length === 1), 'a tap is the primary action').to.equal(true);
    const c = p.at(p.link(2));
    if (TOUCH) { await touch('down', c.x, c.y); await touch('move', c.x, c.y - 30); await sleep(650); await touch('up', c.x, c.y - 30); }
    else { await mouse('move', c.x, c.y); await mouse('down', c.x, c.y); await mouse('move', c.x, c.y - 30); await sleep(650); await mouse('up', c.x, c.y - 30); }
    await sleep(100);
    expect(p.open().length, 'no menu').to.equal(0);
    expect(p.$$('.x3-pressing').length).to.equal(0);
  });
});

describe('row menu: layout', () => {
  it('in right-to-left text "⋯" sits at the row\'s left end', async () => {
    const p = await page({dir: 'rtl', input: 'touch'});
    const a = p.link(0).getBoundingClientRect(), b = p.more(0).getBoundingClientRect(), row = p.$('.x3-row').getBoundingClientRect();
    expect(b.right).to.be.at.most(a.left + 1);
    expect(Math.abs(b.left - row.left)).to.be.below(2);
    const q = await page({input: 'touch'});
    expect(q.more(0).getBoundingClientRect().right).to.be.closeTo(q.$('.x3-row').getBoundingClientRect().right, 2);
  });

  it('the sheet goes into the list\'s shadow root once', async () => {
    const p = await page({html: '<div id="host"></div>'});
    const root = p.$('#host').attachShadow({mode: 'open'});
    root.innerHTML = ROWS();
    const own = [x3css.norm(p.ui.doc), x3css.focus(p.ui.doc), x3css.buttons(p.ui.doc), x3css.hidden(p.ui.doc), x3css.menu(p.ui.doc)]; // a list with role buttons and long-press
    root.adoptedStyleSheets = own;
    const list = root.querySelector('.people');
    rowMenu(p.ui, list, ITEMS);
    rowMenu(p.ui, list, ITEMS).dispose();
    expect(root.adoptedStyleSheets.length).to.equal(own.length + 1);
    expect(p.win.getComputedStyle(root.querySelector('.x3-row')).display).to.equal('flex');
    root.querySelector('.x3-row-more').click();
    await frames(2);
    expect(p.open()[0]?.getAttribute('label')).to.equal('Ada Lovelace');
  });
});

describe('row menu: the table shares it', () => {
  it('<x3-table> names each row\'s "⋯" from its row', async () => {
    const p = await page({html: '<x3-table label="People"></x3-table>'});
    installTable(p.ui);
    const el = p.$('x3-table');
    Object.assign(el, {columns: [{id: 'name', label: 'Name'}], actions: [{id: 'rename', label: 'Rename'}], rows: [{id: 'a', name: 'Ada'}, {id: 'b', name: 'Ben'}]});
    expect(await until(() => el.shadowRoot.querySelector('tbody .menu button'))).to.equal(true);
    await frames(1);
    expect([...el.shadowRoot.querySelectorAll('tbody .menu button')].map(b => b.getAttribute('aria-label'))).to.deep.equal(['More actions for Ada', 'More actions for Ben']);
  });
});

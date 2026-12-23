// Every deck demo mounted four ways: light DOM, inside an open shadow root, and both with dir=rtl.
// A generic pass (mount, no errors, teardown) over all demos, then the overlay demos are driven
// (popover, menu with submenu, context menu, dialog and sheet, tooltip) and their placement is checked
// against the direction. Demos import by package name, like the deck does.
import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {showAria} from '../../src/core/keys-display.js';
import {anchors} from '../../src/internal/anchors.js';

import commands from '../../../../deck/demos/commands.js';
import complexViews from '../../../../deck/demos/complex-views.js';
import appContextFlags from '../../../../deck/demos/app-context-flags.js';
import dialog from '../../../../deck/demos/dialog.js';
import gesture from '../../../../deck/demos/gesture.js';
import i18nDemo from '../../../../deck/demos/i18n.js';
import icons from '../../../../deck/demos/icons.js';
import installDemo from '../../../../deck/demos/install.js';
import keymapDemo from '../../../../deck/demos/keymap.js';
import menu from '../../../../deck/demos/menu.js';
import menuGrid from '../../../../deck/demos/menu-grid.js';
import motion from '../../../../deck/demos/motion.js';
import nook from '../../../../deck/demos/nook.js';
import nookTouch from '../../../../deck/demos/nook-touch.js';
import nookDesktop from '../../../../deck/demos/nook-desktop.js';
import nookLab from '../../../../deck/demos/nook-lab.js';
import placeBasic from '../../../../deck/demos/place-basic.js';
import commandPalette from '../../../../deck/demos/command-palette.js';
import pick from '../../../../deck/demos/pick.js';
import appSearch from '../../../../deck/demos/app-search.js';
import feedbackDemo from '../../../../deck/demos/feedback.js';
import adaptiveFields from '../../../../deck/demos/adaptive-fields.js';
import preferencesDemo from '../../../../deck/demos/preferences.js';
import popover from '../../../../deck/demos/popover.js';
import selectDemo from '../../../../deck/demos/select.js';
import themePlayground from '../../../../deck/demos/theme-playground.js';
import tokens from '../../../../deck/demos/tokens.js';
import toast from '../../../../deck/demos/toast.js';
import tourDemo from '../../../../deck/demos/tour.js';
import toolbar from '../../../../deck/demos/toolbar.js';
import tooltip from '../../../../deck/demos/tooltip.js';
import ownedInput from '../../../../deck/demos/owned-input.js';
import serverPage from '../../../../deck/demos/server-page.js';
import tableDemo from '../../../../deck/demos/table.js';
import statusDemo from '../../../../deck/demos/status.js';
import rowMenuDemo from '../../../../deck/demos/row-menu.js';
import connectionDemo from '../../../../deck/demos/connection.js';
import chartDemo from '../../../../deck/demos/chart.js';
import schemaFieldsDemo from '../../../../deck/demos/schema-fields.js';
import shellDemo from '../../../../deck/demos/shell.js';
import * as x3css from '../../src/core/sheets.js';
import {anim} from '../../src/core/motion.js';

const DEMOS = {commands, 'app-context-flags': appContextFlags, 'complex-views': complexViews, dialog, gesture, i18n: i18nDemo, icons, install: installDemo, keymap: keymapDemo, menu, 'menu-grid': menuGrid, motion, nook, 'nook-desktop': nookDesktop, 'nook-touch': nookTouch, 'nook-lab': nookLab, 'place-basic': placeBasic,
  'command-palette': commandPalette, pick, popover, 'theme-playground': themePlayground, toast, tour: tourDemo, tokens, tooltip, toolbar, 'app-search': appSearch, 'adaptive-fields': adaptiveFields, select: selectDemo, preferences: preferencesDemo, feedback: feedbackDemo, 'owned-input': ownedInput, 'server-page': serverPage, table: tableDemo, 'row-menu': rowMenuDemo, status: statusDemo, connection: connectionDemo, chart: chartDemo, 'schema-fields': schemaFieldsDemo, shell: shellDemo};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
// Let enter transitions finish before measuring (getBoundingClientRect includes `translate`).
const settle = async (...els) => {
  await frames(2);
  await Promise.all(els.flatMap(e => e.getAnimations?.({subtree: true}) ?? []).map(a => a.finished.catch(() => {})));
  await frames(1);
};

// A driver double: properties are subscribable constants (`props` overrides a default), panels are collected.
function driverFor(props = {}) {
  const panels = [];
  return {
    panels,
    property: (name, o = {}) => ({subscribe: fn => { fn(name in props ? props[name] : o.defaultValue); return {unsubscribe() {}}; }}),
    panel: (name, fn) => panels.push({name, fn}),
  };
}

const errors = [];
const onError = e => errors.push(e.error?.message ?? e.message ?? String(e));
const onRejection = e => errors.push(`unhandled rejection: ${e.reason?.message ?? e.reason}`);
const realConsoleError = console.error;
before(() => { addEventListener('error', onError); addEventListener('unhandledrejection', onRejection); });
after(() => { removeEventListener('error', onError); removeEventListener('unhandledrejection', onRejection); console.error = realConsoleError; });

const MODES = [
  {name: 'light dom', shadow: false, rtl: false},
  {name: 'shadow root', shadow: true, rtl: false},
  {name: 'light dom, rtl', shadow: false, rtl: true},
  {name: 'shadow root, rtl', shadow: true, rtl: true},
];

/** Mount a demo's panels; returns {container, root, host, stop}. */
async function mount(demo, mode, props) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;overflow:auto;background:Canvas;color:CanvasText';
  if (mode.rtl) { host.dir = 'rtl'; document.documentElement.dir = 'rtl'; }
  document.body.append(host);
  let root = host;
  if (mode.shadow) {
    root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [...x3css.SHEETS.map(s => s(ui.doc)), anim(ui.doc)]; // a demo panel: every core sheet
  }
  const d = driverFor(props);
  demo(d);
  const ac = new AbortController();
  const containers = d.panels.map(p => {
    const c = document.createElement('div');
    root.append(c);
    p.fn(c, ac.signal);
    return c;
  });
  await frames(4);
  return {
    host, root, container: containers[0], containers,
    $: sel => containers[0].querySelector(sel),
    stop() { ac.abort(); host.remove(); },
  };
}

const inViewport = (r, slack = 1) => r.left >= -slack && r.top >= -slack && r.right <= innerWidth + slack && r.bottom <= innerHeight + slack;

for (const mode of MODES) {
  describe(`deck demos: ${mode.name}`, () => {
    let m;
    beforeEach(() => { errors.length = 0; });
    afterEach(async () => {
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
      m?.stop(); m = null;
      document.documentElement.removeAttribute('dir');
      await frames(2);
    });

    for (const [name, demo] of Object.entries(DEMOS)) {
      it(`${name}: mounts, renders and tears down without errors`, async () => {
        m = await mount(demo, mode);
        expect(m.containers.length, 'registers a panel').to.be.greaterThan(0);
        expect(m.container.children.length, 'renders something').to.be.greaterThan(0);
        expect(getComputedStyle(m.host).direction).to.equal(mode.rtl ? 'rtl' : 'ltr');
        m.stop();
        m = null;
        await frames(2);
        expect(errors, 'no uncaught errors').to.deep.equal([]);
      });
    }

    it('popover: opens anchored, direction-aware, inside the viewport; the sheet docks at the bottom', async () => {
      m = await mount(popover, mode);
      const btn = m.$('#filter'), p = m.$('x3-popover');
      btn.click();
      expect(await until(() => p.open), 'opens from popovertarget').to.equal(true);
      await frames(3);
      const pr = p.getBoundingClientRect(), ar = btn.getBoundingClientRect();
      expect(inViewport(pr), 'inside the viewport').to.equal(true);
      expect(pr.top).to.be.at.least(ar.bottom - 1); // bottom-start: below the anchor
      if (mode.rtl) expect(pr.right, 'start edge is the right edge in rtl').to.be.closeTo(ar.right, 2);
      else expect(pr.left, 'start edge is the left edge').to.be.closeTo(ar.left, 2);
      p.hide();
      await frames(2);
      p.setAttribute('presentation', 'sheet');
      p.show(btn);
      await settle(p);
      expect(p.presentation).to.equal('sheet');
      const sr = p.getBoundingClientRect();
      expect(sr.bottom, 'docked to the bottom').to.be.closeTo(innerHeight, 2);
      expect(sr.width).to.be.closeTo(innerWidth, 2);
      const grip = p.shadowRoot.querySelector('.grip');
      expect(getComputedStyle(grip).display).to.not.equal('none');
      expect(errors).to.deep.equal([]);
    });

    it('complex-views: the header column shrinks over the first part of the scroll; a clip opens its detail on Enter', async () => {
      m = await mount(complexViews, mode);
      const scroll = m.$('#scroll'), head = m.$('.cv-row:not(.cv-ruler) .cv-head');
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      expect(head.getBoundingClientRect().width).to.be.closeTo(10 * rem, 1);
      const side = mode.rtl ? -1 : 1;
      m.$('#zoom').value = '1'; // zoomed in, the timeline is wider than the view and scrolls
      m.$('#zoom').dispatchEvent(new Event('input', {bubbles: true}));
      await frames(2);
      scroll.scrollLeft = 0;
      await frames(2);
      scroll.scrollLeft = side * 2 * rem;
      await until(() => Math.abs(head.getBoundingClientRect().width - 8 * rem) < 1);
      expect(head.getBoundingClientRect().width, 'shrinks as far as it scrolled').to.be.closeTo(8 * rem, 1);
      const hr = head.getBoundingClientRect(), lr = m.$('.cv-row:not(.cv-ruler) .cv-lane').getBoundingClientRect();
      if (mode.rtl) expect(lr.right, 'lanes stay glued to the header').to.be.closeTo(hr.left, 1);
      else expect(lr.left, 'lanes stay glued to the header').to.be.closeTo(hr.right, 1);
      scroll.scrollLeft = side * 20 * rem;
      await until(() => Math.abs(head.getBoundingClientRect().width - 6 * rem) < 1);
      expect(head.getBoundingClientRect().width, 'stops at --head-min').to.be.closeTo(6 * rem, 1);
      scroll.scrollLeft = 0;
      await until(() => Math.abs(head.getBoundingClientRect().width - 10 * rem) < 1);
      expect(head.getBoundingClientRect().width, 'restores at the start').to.be.closeTo(10 * rem, 1);
      const clip = m.$('.cv-clip[data-state=error]'), p = m.$('#detail');
      expect(clip.getAttribute('aria-label')).to.match(/error/);
      clip.focus();
      await sendKeys({press: 'Enter'});
      expect(await until(() => p.open), 'opens the detail').to.equal(true);
      expect(clip.getAttribute('aria-expanded')).to.equal('true');
      expect(m.$('#body').textContent).to.match(/provider timed out/);
      p.hide();
      expect(await until(() => clip.getAttribute('aria-expanded') === 'false')).to.equal(true);
      expect(errors).to.deep.equal([]);
    });

    it('place-basic: the tracked popover opens beside its anchor', async () => {
      m = await mount(placeBasic, mode);
      m.$('#a').click();
      const p = m.$('#p');
      expect(await until(() => p.matches(':popover-open'))).to.equal(true);
      await frames(3);
      expect(inViewport(p.getBoundingClientRect())).to.equal(true);
      const ar = m.$('#a').getBoundingClientRect(), pr = p.getBoundingClientRect();
      if (mode.rtl) expect(pr.right).to.be.closeTo(ar.right, 2); else expect(pr.left).to.be.closeTo(ar.left, 2);
    });

    it('menu: keys open and navigate, the submenu opens toward the end side', async () => {
      m = await mount(menu, mode);
      const btn = m.$('#list button'), mn = m.$('#m'); // a row's ⋯ button
      btn.click();
      expect(await until(() => mn.open), 'menu opens').to.equal(true);
      await frames(2);
      const items = mn.items;
      expect(items.length).to.be.greaterThan(2);
      expect(m.root.activeElement ?? document.activeElement, 'first item has focus').to.equal(items[0]);
      await sendKeys({press: 'ArrowDown'});
      await sendKeys({press: 'ArrowDown'});
      const parent = items[2];
      expect(parent.getAttribute('aria-haspopup')).to.equal('menu');
      expect(m.root.activeElement ?? document.activeElement).to.equal(parent);
      const mr = mn.getBoundingClientRect();
      expect(inViewport(mr)).to.equal(true);
      await sendKeys({press: mode.rtl ? 'ArrowLeft' : 'ArrowRight'});
      const sub = parent.nextElementSibling;
      expect(await until(() => sub.open), 'the forward arrow opens the submenu').to.equal(true);
      await frames(3);
      const sr = sub.getBoundingClientRect();
      expect(inViewport(sr)).to.equal(true);
      if (mode.rtl) expect(sr.right, 'to the left of its parent').to.be.at.most(mr.left + 4);
      else expect(sr.left, 'to the right of its parent').to.be.at.least(mr.right - 4);
      await sendKeys({press: mode.rtl ? 'ArrowRight' : 'ArrowLeft'}); // back closes only the submenu
      expect(await until(() => !sub.open)).to.equal(true);
      expect(mn.open).to.equal(true);
      expect(errors).to.deep.equal([]);
    });

    it('context menu: right-click opens at the pointer, inside the viewport, and picks run', async () => {
      m = await mount(menu, mode);
      const li = m.$('#list li');
      const r = li.getBoundingClientRect();
      li.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, composed: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10}));
      const find = () => [...document.querySelectorAll('x3-menu'), ...(m.root.querySelectorAll?.('x3-menu') ?? [])].find(x => x.open && x.id !== 'm');
      expect(await until(find), 'the context menu mounts in the document body (inert-safe), whatever the demo root').to.be.ok;
      const open = find();
      expect(open, 'the context menu is open').to.be.ok;
      await frames(3);
      expect(inViewport(open.getBoundingClientRect())).to.equal(true);
      const first = open.items[0];
      first.click();
      await frames(2);
      expect(m.$('.demo-say').textContent).to.match(/^Opened /);
      expect(errors).to.deep.equal([]);
    });

    it('pick: opens as a centred modal surface, rows lay out in the writing direction, the sheet docks bottom', async () => {
      m = await mount(pick, mode);
      m.$('#open').click();
      const find = () => [...document.querySelectorAll('body > div[data-x3-surface]')].find(h => h.shadowRoot.querySelector('dialog[open]'));
      expect(await until(find), 'opens').to.be.ok;
      const dlg = find().shadowRoot.querySelector('dialog');
      await settle(dlg);
      const r = dlg.getBoundingClientRect();
      if (innerWidth >= 640) expect(r.left + r.width / 2, 'centred').to.be.closeTo(innerWidth / 2, 3);
      expect(inViewport(r)).to.equal(true);
      expect(dlg.matches(':modal')).to.equal(true);
      const row = dlg.querySelector('.row'), icon = row.querySelector('x3-icon'), end = row.querySelector('.end').getBoundingClientRect();
      if (mode.rtl) expect(icon.getBoundingClientRect().left, 'icon at the start (right)').to.be.above(end.left);
      else expect(icon.getBoundingClientRect().left).to.be.below(end.left);
      dlg.close();
      await frames(2);
      m.stop();
      m = await mount(pick, mode, {'Bottom sheet': true});
      m.$('#open').click();
      expect(await until(() => find())).to.be.ok;
      const sheet = find().shadowRoot.querySelector('dialog');
      await settle(sheet);
      expect(sheet.dataset.presentation).to.equal('sheet');
      expect(sheet.getBoundingClientRect().bottom).to.be.closeTo(innerHeight, 2);
      sheet.close();
      await frames(2);
      expect(errors).to.deep.equal([]);
    });

    it('command-palette: opens as a centred modal surface with the demo commands; a command runs once it closes, and its label follows the app', async () => {
      m = await mount(commandPalette, mode);
      m.$('#open').click();
      const find = () => [...document.querySelectorAll('body > div[data-x3-surface]')].find(h => h.shadowRoot.querySelector('dialog[open]'));
      expect(await until(find), 'opens').to.be.ok;
      const dlg = find().shadowRoot.querySelector('dialog');
      await settle(dlg);
      expect(inViewport(dlg.getBoundingClientRect())).to.equal(true);
      expect(await until(() => dlg.querySelectorAll('.row').length >= 4)).to.equal(true);
      const previews = [...dlg.querySelectorAll('.row')].find(r => r.textContent.includes('Show previews'));
      expect(previews.hasAttribute('aria-checked'), 'a command holds no state').to.equal(false);
      previews.click();
      expect(await until(() => !dlg.open), 'it closes').to.equal(true);
      // the command runs once focus is back (a task after the close); the app's own state then shows on the page
      expect(await until(() => !!m.root.querySelector('li small')), 'it ran: previews show').to.equal(true);
      m.$('#open').click();
      try {
        expect(await until(find), 'opens again').to.be.ok;
        const d2 = find().shadowRoot.querySelector('dialog');
        expect(await until(() => [...d2.querySelectorAll('.row')].some(r => r.textContent.includes('Hide previews'))), 'the label now reads Hide previews').to.equal(true);
      } finally { find()?.shadowRoot.querySelector('dialog[open]')?.close(); } // never leave a modal open for the next test
      await frames(2);
      expect(errors).to.deep.equal([]);
    });

    it('dialog: opens centred, the sheet docks bottom, Delete offers Undo; confirm lays out in the writing direction', async () => {
      m = await mount(dialog, mode);
      const d = m.$('#d');
      m.$('#edit').click(); // presentation auto: a centred dialog from 40rem up
      expect(await until(() => d.open)).to.equal(true);
      await settle(d);
      const r = d.getBoundingClientRect();
      expect(d.dataset.presentation).to.equal(innerWidth >= 640 ? 'dialog' : 'sheet');
      if (innerWidth >= 640) expect(r.left + r.width / 2, 'centred').to.be.closeTo(innerWidth / 2, 3);
      expect(inViewport(r)).to.equal(true);
      d.close('cancel');
      expect(await until(() => /"cancel"/.test(m.$('.demo-say').textContent)), 'the demo reads the result').to.equal(true);
      ui.dialog(d).show({presentation: 'sheet'}); // what the demo's Presentation property does
      expect(await until(() => d.open)).to.equal(true);
      await settle(d);
      expect(d.dataset.presentation).to.equal('sheet');
      expect(d.getBoundingClientRect().bottom).to.be.closeTo(innerHeight, 2);
      expect(d.querySelector('.x3-grip'), 'grip is inserted').to.be.ok;
      d.close('cancel');
      await frames(2);
      m.$('#delete').click(); // undo over confirm: it acts at once
      expect(m.$('.note').hidden && !m.$('#gone').hidden, 'deleted, with Undo').to.equal(true);
      m.$('#restore').click();
      expect(m.$('.note').hidden, 'Undo brings it back').to.equal(false);
      m.$('#edit').focus();
      const asked = ui.confirm({title: 'Send the invoice?', confirm: 'Send'});
      expect(await until(() => document.querySelector('dialog[open]:not(#d)') || m.root.querySelector?.('dialog[open]:not(#d)'))).to.be.ok;
      const c = document.querySelector('dialog[open]:not(#d)') ?? m.root.querySelector('dialog[open]:not(#d)');
      expect(inViewport(c.getBoundingClientRect())).to.equal(true);
      const [no, yes] = c.querySelectorAll('button');
      const nr = no.getBoundingClientRect(), yr = yes.getBoundingClientRect();
      // flex-end: the confirm button sits at the end, i.e. the right in ltr and the left in rtl
      if (mode.rtl) expect(yr.left).to.be.below(nr.left); else expect(yr.left).to.be.above(nr.left);
      yes.click();
      expect(await asked).to.equal(true);
      expect(errors).to.deep.equal([]);
    });

    it('commands: after clicking into the note, hovering Bold shows its tooltip with the shortcut', async () => {
      m = await mount(commands, mode);
      const tip = () => document.querySelector('x3-tooltip');
      const ta = m.$('textarea'), bold = m.$('[data-command="note.bold"]');
      const mouse = (type, [x, y]) => executeServerCommand('mouse', {type, x, y});
      const at = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      for (const t of ['move', 'down', 'up']) await mouse(t, at(ta));
      expect(await until(() => (m.root.activeElement ?? document.activeElement) === ta), 'the click focused the note').to.equal(true);
      await mouse('move', at(bold));
      expect(await until(() => tip()?.matches(':popover-open')), 'the tooltip opens').to.equal(true);
      const text = tip().shadowRoot.textContent;
      expect(text).to.contain('Bold');
      expect(text).to.contain(showAria(bold.getAttribute('aria-keyshortcuts'), bold));
      ui.tooltips.hide();
      expect(errors).to.deep.equal([]);
    });

    it('feedback: the form opens from the app, asks for its notice once, sends the report to submit, and keeps the draft when sending fails', async () => {
      for (const k of Object.keys(localStorage)) if (k.endsWith(':preferences:ack.feedback.notice')) localStorage.removeItem(k);
      m = await mount(feedbackDemo, mode);
      m.$('#open').click();
      const dlg = await (async () => { await until(() => document.querySelector('x3-popover.x3fb:popover-open')); return document.querySelector('x3-popover.x3fb'); })();
      expect(dlg.matches(':popover-open'), 'opens').to.equal(true);
      expect(inViewport(dlg.getBoundingClientRect()), 'inside the viewport').to.equal(true);
      expect(dlg.querySelectorAll('.x3fb-kinds button'), 'the demo\'s kinds').to.have.length(3);
      m.$('#down').checked = true;
      dlg.querySelector('textarea').value = 'It broke';
      dlg.querySelector('textarea').dispatchEvent(new Event('input'));
      dlg.querySelector('.x3fb-send').click();
      expect(await until(() => document.querySelector('dialog[open]')), 'the first send asks for the notice').to.be.ok;
      const notice = document.querySelector('dialog[open]');
      [...notice.querySelectorAll('button')].find(b => b.textContent === 'Agree').click();
      expect(await until(() => dlg.querySelector('[id$="-fe"]')?.textContent)).to.be.ok;
      expect(dlg.querySelector('textarea').value).to.equal('It broke');
      m.$('#down').checked = false;
      dlg.querySelector('.x3fb-send').click();
      expect(await until(() => !m.$('#report').hidden, 3000)).to.equal(true);
      expect(document.querySelector('dialog[open]'), 'never asks again').to.equal(null);
      const report = JSON.parse(m.$('#report').textContent);
      expect(report.message).to.equal('It broke');
      expect(report.context.notice).to.include({id: 'feedback.notice', version: 1});
      [...dlg.querySelectorAll('.x3fb-ok button')].at(-1).click();
      expect(errors).to.deep.equal([]);
    });

    it('toast: Delete shows an Undo toast bottom-centre inside the viewport and Undo restores the note; with a status provider it sits beside it', async () => {
      m = await mount(toast, mode);
      const titles = () => [...m.container.querySelectorAll('#notes li span')].map(s => s.textContent);
      const before = titles();
      m.$('#notes li button').click();
      expect(titles(), 'deleted at once').to.deep.equal(before.slice(1));
      const region = () => installToast(ui).region; // the demo's toaster: one per package
      expect(await until(() => region()?.shadowRoot.querySelector('.t:not(.out)')), 'the toast renders').to.be.ok; // not one still leaving from an earlier demo (the feedback demo's)
      await frames(4);
      const t = region().shadowRoot.querySelector('.t:not(.out)');
      expect(inViewport(t.getBoundingClientRect())).to.equal(true);
      expect(region().dataset.anchoredBy).to.equal('viewport');
      const cx = region().getBoundingClientRect();
      expect(Math.abs(cx.left + cx.width / 2 - innerWidth / 2)).to.be.below(2);
      t.querySelector('button').click();
      expect(titles(), 'Undo puts the note back in its place').to.deep.equal(before);
      // app chrome that answers `status` (as nook does) moves the toasts beside it, in the writing direction
      const el = m.$('#save'), off = anchors(ui).provide('status', {id: 'demo', element: el, placement: {column: 'top-start'}, offset: 8});
      try {
        m.$('#notes li button').click();
        expect(await until(() => region().dataset.anchoredBy === 'demo' && region().shadowRoot.querySelector('.t:not(.out)'))).to.be.ok;
        await frames(4);
        const spot = el.getBoundingClientRect(), rr = region().getBoundingClientRect();
        expect(rr.bottom <= spot.top + 1 || rr.top >= spot.bottom - 1, 'beside the anchor, flipped below when there is no room above').to.equal(true);
        if (mode.rtl) expect(rr.right, 'top-start is the right edge in rtl').to.be.closeTo(spot.right, 10); // 8px viewport margin
        else expect(rr.left).to.be.closeTo(spot.left, 10);
      } finally { off(); }
      installToast(ui).clear();
      expect(errors).to.deep.equal([]);
    });

    it('toolbar: narrow folds the low priorities into the menu; the menu opens inside the viewport; arrows follow the direction', async () => {
      m = await mount(toolbar, mode);
      const bar = m.$('x3-toolbar'), w = m.$('#w');
      w.value = '35'; w.dispatchEvent(new Event('input')); // narrow, with buttons left on the bar to arrow along (the slider goes lower, to the select's fold)
      expect(await until(() => bar.folded.length > 0), 'something folds').to.equal(true);
      const more = bar.shadowRoot.querySelector('.more');
      expect(more.hidden).to.equal(false);
      more.click();
      const menu = bar.shadowRoot.querySelector('x3-menu');
      expect(await until(() => menu.open), 'the menu opens').to.equal(true);
      await frames(3);
      expect(inViewport(menu.getBoundingClientRect())).to.equal(true);
      menu.hide();
      await frames(2);
      const first = bar.querySelector('button:not([hidden])');
      first.focus();
      await sendKeys({press: mode.rtl ? 'ArrowLeft' : 'ArrowRight'});
      const order = [...bar.querySelectorAll('button:not([hidden])')];
      expect(m.root.activeElement ?? document.activeElement, 'next control in reading direction').to.equal(order[1]);
      if (order.length > 1) expect(order[1].getBoundingClientRect().left > first.getBoundingClientRect().left).to.equal(!mode.rtl);
      expect(errors).to.deep.equal([]);
    });

    it('nook: on by default; nook.toggle turns it off and on without remounting; the handle overlays the tab bar, which makes no room for it, and opens the menu inside the viewport; More opens the same menu; it keeps the physical side', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nook, mode);
      // the demo is its own page (an iframe): its own window, package, app id and nook
      const page = m.$('iframe'), w = page.contentWindow, d = page.contentDocument, $ = s => d.querySelector(s);
      const f = $('x3-nook-frame'), field = $('input[type=search]');
      page.scrollIntoView({block: 'center'});
      expect(await until(() => f.matches(':state(on)') && !!f.handle), 'on, at the corner').to.equal(true);
      field.value = 'kept';
      await install(d).commands.invoke('nook.toggle');
      expect(await until(() => f.matches(':state(off)')), 'off').to.equal(true);
      await install(d).commands.invoke('nook.toggle');
      expect(await until(() => f.matches(':state(on)') && !!f.handle), 'on again').to.equal(true);
      expect($('input[type=search]')).to.equal(field);
      expect(field.value).to.equal('kept');
      expect(localStorage.getItem('x3:v1:app:nook-reading-demo:preferences:nook.enabled'), 'its own app id').to.equal('true');
      f.handle.click();
      const menu = () => f.root.querySelector('x3-popover.menu');
      expect(await until(() => menu()?.open)).to.equal(true);
      await settle(menu());
      const off = page.getBoundingClientRect(), r = menu().getBoundingClientRect(), k = off.width / page.offsetWidth; // the device is scaled to fit the pane
      expect(inViewport({left: off.left + r.left * k, top: off.top + r.top * k, right: off.left + r.right * k, bottom: off.top + r.bottom * k}), 'inside the viewport').to.equal(true);
      expect(r.left >= -1 && r.right <= w.innerWidth + 1 && r.top >= -1 && r.bottom <= w.innerHeight + 1, 'and inside its own page').to.equal(true);
      menu().hide();
      const mark = f.handle.firstChild.getBoundingClientRect(), bar = $('.tabbar'), more = $('#more').getBoundingClientRect();
      expect(mark.left + mark.width / 2 > w.innerWidth / 2, 'the default corner is the physical right, in rtl too').to.equal(true);
      expect(w.getComputedStyle(bar).paddingRight, 'the bar makes no room: the nook overlays it').to.equal(w.getComputedStyle(bar).paddingLeft);
      expect(more.right, 'the last tab runs under the dot').to.be.above(f.handle.getBoundingClientRect().left);
      expect(w.getComputedStyle(bar).display, 'nothing is hidden: the bar stays').to.not.equal('none');
      $('#more').click(); // the app's own control opens the same menu
      expect(await until(() => menu()?.open)).to.equal(true);
      menu().hide();
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('nook-touch: a swipe in from the nook crosses the seek bar without moving it, and runs the slot', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookTouch, mode);
      const phone = m.$('iframe'), w = phone.contentWindow, d = phone.contentDocument;
      const f = d.querySelector('x3-nook-frame');
      expect(await until(() => f.matches(':state(on)') && !!f.handle), 'the nook is up in the phone').to.equal(true);
      phone.scrollIntoView({block: 'center'});
      await frames(2);
      const off = phone.getBoundingClientRect(), r = f.handle.firstChild.getBoundingClientRect(), k = off.width / phone.offsetWidth; // scaled to fit the pane
      expect(off.bottom, 'the phone fits the test viewport').to.be.at.most(innerHeight);
      const x0 = off.left + (r.left + r.width / 2) * k, y0 = off.top + (r.top + r.height / 2) * k;
      const time = () => d.querySelector('#time').textContent, before = time();
      const TOUCH = !navigator.userAgent.includes('Firefox');
      const go = async (type, x, y) => { await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)}); await frames(2); };
      // slot 2 (Back 15 s) is ~2.5 slots inward; the path rises over the seek bar
      await go('down', x0, y0);
      for (const dx of [12, 24, 40, 60, 90]) await go('move', x0 - dx * k, y0 - dx * 0.2 * k);
      expect(f.root.querySelectorAll('.ml .s > *').length, 'the strip').to.be.greaterThan(3);
      const s1 = f.root.querySelectorAll('.ml .s > *')[1].getBoundingClientRect();
      await go('move', off.left + (s1.left + s1.width / 2) * k, y0 - 30 * k);
      await go('up', off.left + (s1.left + s1.width / 2) * k, y0 - 30 * k);
      expect(await until(() => time() !== before), 'Back 15 seconds ran').to.equal(true);
      expect(d.querySelector('.seek').dataset.touches ?? '0', 'the seek bar never saw it').to.equal('0');
      expect(time()).to.not.equal(before); // only the command moved the position (back 15 s)
      expect(w.document.querySelector('x3-popover.menu')).to.equal(null);
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('nook-touch: the tabs switch views inside the phone and nothing navigates the frame; the size presets change the quick slots', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookTouch, mode);
      const phone = m.$('iframe'), d = phone.contentDocument, w = phone.contentWindow;
      const f = d.querySelector('x3-nook-frame');
      expect(await until(() => !!f.handle)).to.equal(true);
      d.body.insertAdjacentHTML('beforeend', '<a id="stray" href="#stray">x</a>');
      d.querySelector('#stray').click();
      d.querySelector('[data-view=search]').click();
      await frames(2);
      expect(w.location.href, 'the phone never navigates').to.equal('about:blank');
      expect(d.querySelector('x3-nook-frame'), 'the app is still there').to.equal(f);
      expect(d.querySelector('header').textContent).to.equal('Search');
      expect(d.querySelector('.tabs [aria-current]').dataset.view).to.equal('search');
      expect(d.querySelector('.find').hidden).to.equal(false);
      for (const px of [320, 390, 430]) {
        [...m.container.querySelectorAll('button')].find(b => b.textContent === String(px)).click();
        await frames(3);
        expect(w.innerWidth, `the page inside sees ${px} px`).to.equal(px);
      }
      expect(errors).to.deep.equal([]);
    });

    it('nook-touch: the nook overlays the tab bar, which makes no room for it; a press on the handle opens the menu and never reaches the seek bar', async function () {
      if (navigator.userAgent.includes('Firefox')) this.skip(); // needs real touch (Playwright injects none in Firefox)
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookTouch, mode);
      const phone = m.$('iframe'), d = phone.contentDocument;
      const f = d.querySelector('x3-nook-frame');
      expect(await until(() => !!f.handle)).to.equal(true);
      await f.setPref({hinted: true});
      phone.scrollIntoView({block: 'center'});
      await frames(3);
      const tabs = d.querySelector('.tabs').getBoundingClientRect(), more = d.querySelector('#more').getBoundingClientRect();
      const r = f.handle.firstChild.getBoundingClientRect();
      expect(r.top + r.height / 2, 'the mark is over the tab bar').to.be.within(tabs.top, tabs.bottom);
      expect(more.right, 'More runs under the dot').to.be.above(f.handle.getBoundingClientRect().left);
      const off = phone.getBoundingClientRect(), b = 0, k = off.width / phone.offsetWidth;
      const TOUCH = !navigator.userAgent.includes('Firefox');
      const go = async (type, x, y) => { await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)}); await frames(2); };
      const x = off.left + (r.left + r.width / 2) * k, y = off.top + (r.top + r.height / 2) * k;
      await go('down', off.left + b + 6, off.top + b + 40); // warm up real input inside the phone (not the page: a page touch would flip the page's tooltips to touch)
      await go('up', off.left + b + 6, off.top + b + 40);
      await sleep(300);
      await go('down', x, y);
      await go('up', x, y);
      await sleep(80);
      expect(d.querySelector('.seek').dataset.touches ?? '0', 'the seek bar never saw it').to.equal('0');
      expect(await until(() => !!f.root.querySelector('x3-popover.menu')?.open, 4000), 'the nook took the press').to.equal(true);
      f.close();
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
    });

    it('nook-lab: every knob shows its value and unit and edits FAST; the readout prints measured values against thresholds', async () => {
      m = await mount(nookLab, mode);
      const {FAST} = await import('../../src/compositions/adaptive-fields/schema.js');
      const {TH} = await import('../../src/compositions/nook/mobile.js');
      const was = {...FAST}, wasTH = {...TH};
      try {
        const outs = [...m.container.querySelectorAll('.knobs .knob output')];
        expect(outs.length).to.equal(18); // the 17 thresholds and the swipe zone's radius
        expect(outs[0].textContent).to.equal('30 °');
        expect(outs[1].textContent).to.equal('40 px');
        // the readout starts as a line of help and becomes the trace once the handle is laid out (a timer in the lab):
        // wait for the trace rather than race it
        const readout = m.container.querySelector('.readout');
        expect(await until(() => readout.textContent.includes(' to lock')), 'the trace readout').to.equal(true);
        expect(readout.textContent).to.contain('within 30° of inward');
        expect(readout.textContent).to.contain(`hold ${TH.hold} ms`);
        const slider = m.container.querySelector('.knobs .knob input');
        slider.value = '20';
        slider.dispatchEvent(new Event('input', {bubbles: true}));
        expect(TH.band).to.equal(20);
        expect(outs[0].textContent).to.equal('20 °');
      } finally { Object.assign(FAST, was); Object.assign(TH, wasTH); }
    });

    it('nook-desktop: real keys: Alt+1 starts a session, Space reveals, Alt+3 grades from the takeover strip; held Alt shows the badges by the nook', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookDesktop, mode);
      // the demo is its own page (an iframe): its own window, package, registry and nook
      const page = m.$('iframe'), w = page.contentWindow, doc = page.contentDocument, ui = install(doc);
      m.$ = sel => doc.querySelector(sel);
      const f = m.$('x3-nook-frame');
      expect(await until(() => install(doc).commands.get('quick.1') && f.root.querySelector('x3-key-hints'), 3000), 'keyboard layer attached').to.equal(true);
      page.scrollIntoView({block: 'center'});
      w.focus();
      doc.activeElement?.blur?.();
      await sendKeys({press: 'Alt+1'});
      expect(await until(() => m.$('#status').textContent.startsWith('Studying'))).to.equal(true);
      expect(f.quick().map(s => s.name)).to.deep.equal(['study.again', 'study.hard', 'study.good', 'study.easy'], 'the session took the strip over');
      await sendKeys({press: 'Space'});
      expect(await until(() => install(doc).commands.get('study.good')?.enabled)).to.equal(true);
      await sendKeys({press: 'Alt+3'});
      expect(await until(() => m.$('.card small').textContent === 'Card 2 of 3'), 'graded: on to the next card').to.equal(true);
      f.drivers.keymap.configure({holdDelay: {Alt: 60, Mod: 900}});
      await sendKeys({down: 'Alt'});
      const card = () => f.root.querySelector('.qh:popover-open');
      expect(await until(card), 'held Alt shows the strip').to.be.ok;
      await settle(card());
      const xs = [...card().querySelectorAll('.q')].map(q => q.getBoundingClientRect().left);
      expect(xs[0]).to.be.below(xs[3], '1 is leftmost in rtl too');
      const box = page.getBoundingClientRect(), r = card().getBoundingClientRect();
      expect(r.left >= -1 && r.top >= -1 && r.right <= box.width + 1 && r.bottom <= box.height + 1, 'inside the page').to.equal(true);
      await sendKeys({up: 'Alt'});
      expect(await until(() => !card())).to.equal(true);
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('nook-touch: resizing the outer page mid-gesture cancels the phone\'s gesture; the width toggle is a set of pressed-state buttons, 44 px each', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookTouch, mode);
      const phone = m.$('iframe'), d = phone.contentDocument, f = d.querySelector('x3-nook-frame');
      expect(await until(() => f.matches(':state(on)') && !!f.handle)).to.equal(true);
      // the width toggle: system buttons, the current width pressed, every target 44 px
      const bs = [...m.container.querySelectorAll('[aria-label="Device size"] button')];
      expect(bs.map(b => b.textContent)).to.deep.equal(['320', '390', '430']);
      expect(bs.map(b => b.getAttribute('aria-pressed'))).to.deep.equal(['false', 'true', 'false']);
      for (const b of bs) {
        const r = b.getBoundingClientRect();
        expect(r.width >= 43.5 && r.height >= 43.5, `${b.textContent}: ${r.width}x${r.height}`).to.equal(true);
        expect(getComputedStyle(b).borderTopStyle, 'not the UA button').to.not.equal('outset');
      }
      bs[0].click();
      await frames(3);
      expect(bs.map(b => b.getAttribute('aria-pressed'))).to.deep.equal(['true', 'false', 'false']);
      bs[1].click();
      await frames(3);
      // a strip is up under a finger; the outer window resizes; letting go runs nothing
      phone.scrollIntoView({block: 'center'});
      await frames(2);
      const off = phone.getBoundingClientRect(), b = phone.clientLeft, r = f.handle.firstChild.getBoundingClientRect(), k = off.width / phone.offsetWidth || 1;
      const x0 = off.left + (b + r.left + r.width / 2) * k, y0 = off.top + (b + r.top + r.height / 2) * k;
      const time = () => d.querySelector('#time').textContent, before = time();
      const TOUCH = !navigator.userAgent.includes('Firefox');
      const go = async (type, x, y) => { await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)}); await frames(2); };
      // this test is about the resize, not the hold: on a busy machine the round trips between the press and the first
      // move can outlast the 450 ms hold, which makes the press a hold (nook options) instead of a swipe
      const {TH} = await import('../../src/compositions/nook/mobile.js'), hold = TH.hold;
      TH.hold = 1e9;
      try {
        await go('down', x0, y0);
        for (const dx of [12, 24, 40, 60, 90]) await go('move', x0 - dx * k, y0 - dx * 0.2 * k);
      } finally { TH.hold = hold; }
      expect(f.root.querySelectorAll('.ml .s > *').length, 'the strip is up').to.be.greaterThan(3);
      window.dispatchEvent(new Event('resize')); // the outer page changed size
      expect(await until(() => f.root.querySelectorAll('.ml .s > *').length === 0), 'the gesture was cancelled').to.equal(true);
      await go('up', x0 - 90 * k, y0 - 18 * k);
      await sleep(100);
      expect(time(), 'letting go ran nothing').to.equal(before);
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('nook-lab: the readout numbers slots from 1; the knobs sit beside the phone in a narrow pane and its column stays in view', async () => {
      m = await mount(nookLab, mode);
      m.host.style.cssText += ';right:auto;width:414px'; // the deck's pane at an 820 px window
      await frames(4);
      const phone = m.$('iframe'), f = phone.contentDocument.querySelector('x3-nook-frame');
      const col = m.$('.lab > .phone'), knobs = m.$('.knobs'), readout = m.$('.readout');
      const kr = knobs.getBoundingClientRect(), pr = col.getBoundingClientRect();
      expect(mode.rtl ? kr.right <= pr.left + 1 : kr.left >= pr.right - 1, 'beside the phone, not wrapped below').to.equal(true);
      expect(getComputedStyle(col).position, 'the phone and readout stay in view while the knobs scroll').to.equal('sticky');
      f.dispatchEvent(new CustomEvent('x3-nook-trace', {detail: {x: 10, y: 10, x0: 100, y0: 100, phase: 'strip', mode: 'strip', slot: 0}}));
      expect(readout.textContent, 'slot 1 is the one nearest the thumb').to.contain('slot 1');
      f.dispatchEvent(new CustomEvent('x3-nook-trace', {detail: {x: 10, y: 10, x0: 100, y0: 100, phase: 'strip', mode: 'strip', slot: -1}}));
      expect(readout.textContent).to.contain('slot –');
      expect(errors).to.deep.equal([]);
    });

    it('nook-desktop: an app id of its own, and a Show answer button in a session', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookDesktop, mode);
      const page = m.$('iframe'), doc = page.contentDocument, w = page.contentWindow, f = doc.querySelector('x3-nook-frame');
      expect(await until(() => install(doc).commands.get('quick.1') && f.root.querySelector('x3-key-hints'), 3000)).to.equal(true);
      expect(w[Symbol.for('@3sln/x3')].packages.get(doc).app, 'its own app id').to.equal('nook-desktop-demo');
      const reveal = doc.querySelector('#reveal');
      expect(reveal.hidden, 'nothing to reveal outside a session').to.equal(true);
      await install(doc).commands.invoke('deck.study');
      expect(await until(() => !reveal.hidden)).to.equal(true);
      reveal.click();
      expect(await until(() => reveal.hidden && /^to |^taberu|thigh|forearm/.test(doc.querySelector('.card small').textContent)), 'the answer shows').to.equal(true);
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('nook-desktop: the menu\'s search lists the app\'s preferences with live controls (Card size changes the card, Show card count flips, Cards per session is a range)', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nookDesktop, mode);
      const page = m.$('iframe'), doc = page.contentDocument, f = doc.querySelector('x3-nook-frame');
      expect(await until(() => install(doc).commands.get('quick.1') && f.root.querySelector('x3-key-hints'), 3000)).to.equal(true);
      f.setPref({hinted: true});
      await f.open('menu');
      const menu = f.root.querySelector('x3-popover.menu');
      expect(await until(() => menu.open)).to.equal(true);
      expect(await until(() => menu.querySelector('.pk > div')?.shadowRoot?.querySelector('input'))).to.be.ok;
      const pk = menu.querySelector('.pk > div'), input = pk.shadowRoot.querySelector('input');
      const type = text => { input.value = text; input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
      const rows = () => [...pk.shadowRoot.querySelectorAll('.row')];
      type('size');
      expect(await until(() => rows().some(r => r.textContent.includes('Card size'))), 'the preference is found').to.equal(true);
      const line = rows().find(r => r.textContent.includes('Card size')).closest('.line'), sel = line.querySelector('.ctl x3-select');
      expect(sel, 'a live control beside it').to.be.ok;
      await until(() => sel.shadowRoot);
      sel.choose('l');
      expect(await until(() => doc.querySelector('.card').style.fontSize === '1.9rem'), 'the card follows').to.equal(true);
      type('count');
      expect(await until(() => rows().some(r => r.textContent.includes('Show card count')))).to.equal(true);
      const sw = rows().find(r => r.textContent.includes('Show card count')).closest('.line').querySelector('.ctl [role=switch]');
      expect(sw, 'a switch').to.be.ok;
      sw.click();
      expect(await until(() => doc.querySelector('.card small').hidden), 'the count is hidden').to.equal(true);
      type('session');
      expect(await until(() => rows().some(r => r.textContent.includes('Cards per session')))).to.equal(true);
      expect(rows().find(r => r.textContent.includes('Cards per session')).closest('.line').querySelector('.ctl'), 'a control for the range').to.be.ok;
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });

    it('tooltip: focus shows the tip next to the control, inside the viewport', async () => {
      m = await mount(tooltip, mode);
      const b = m.$('button[aria-label="Bold"]');
      b.focus();
      await sendKeys({press: 'Shift'}); // a keyboard modality, so focus-visible tooltips show
      await sendKeys({press: 'Tab'});
      await sendKeys({press: 'Shift+Tab'});
      const tip = await (async () => {
        await until(() => [document, m.root].some(r => r.querySelector?.('x3-tooltip:popover-open')), 3000);
        return [document, m.root].map(r => r.querySelector?.('x3-tooltip:popover-open')).find(Boolean);
      })();
      expect(tip, 'the tooltip is shown').to.be.ok;
      await frames(3);
      const tr = tip.getBoundingClientRect(), br = b.getBoundingClientRect();
      expect(inViewport(tr)).to.equal(true);
      expect(Math.abs((tr.left + tr.right) / 2 - (br.left + br.right) / 2), 'centred on the control').to.be.below(br.width);
      expect(errors).to.deep.equal([]);
    });

    it('nook-lab: every slider is named by its visible label, reads its unit, is 44 px high; the readout never changes height; a scaled phone says so and opens at full size', async () => {
      m = await mount(nookLab, mode);
      m.host.style.cssText += ';right:auto;width:300px'; // a pane too small for the phone at full size
      await frames(4);
      const sliders = [...m.container.querySelectorAll('.knobs input[type=range]')];
      expect(sliders).to.have.length(18);
      for (const s of sliders) {
        const name = s.labels?.[0]?.textContent;
        expect(name, 'a label that names the slider').to.not.equal(undefined);
        expect(name.length).to.be.greaterThan(2);
        expect(s.labels[0].tagName).to.equal('LABEL');
        expect(s.getAttribute('aria-valuetext'), name).to.match(/\d/);
        expect(s.getBoundingClientRect().height, `${name}: touch height`).to.be.at.least(43.5);
      }
      expect(sliders[0].labels[0].textContent).to.equal('Entry cone (from inward)');
      expect(sliders[0].getAttribute('aria-valuetext')).to.equal('30 °');
      // the readout keeps one height from the first touch (the phone must not resize under a finger)
      const readout = m.$('.readout'), phone = m.$('iframe'), f = phone.contentDocument.querySelector('x3-nook-frame');
      const h0 = readout.getBoundingClientRect().height, p0 = phone.getBoundingClientRect().height;
      f.dispatchEvent(new CustomEvent('x3-nook-trace', {detail: {x: 10, y: 10, x0: 100, y0: 100, phase: 'level', level: 'control', slot: 0, dist: 80, angle: 3, ms: 120, lift: 4, open: 'control', end: 'commit'}}));
      await frames(3);
      expect(readout.getBoundingClientRect().height, 'the readout').to.equal(h0);
      expect(phone.getBoundingClientRect().height, 'the phone').to.equal(p0);
      // scaled: it says so, and Open full size shows it at 1:1
      expect(phone.parentElement.style.transform, 'scaled to fit').to.contain('scale');
      expect(m.container.textContent).to.contain('% of real size');
      const open = [...m.container.querySelectorAll('button')].find(b => b.textContent === 'Open full size');
      expect(open, 'an Open full size button').to.not.equal(undefined);
      const inPane = phone.getBoundingClientRect().width;
      open.click();
      await frames(3);
      const big = phone.getBoundingClientRect();
      expect(big.width, 'bigger than in its pane').to.be.above(inPane);
      expect(big.right <= innerWidth + 0.5 && big.bottom <= innerHeight + 0.5 && big.left >= -0.5 && big.top >= -0.5, 'whole in the window: real size, or scaled down to fit it').to.equal(true);
      await sendKeys({press: 'Escape'});
      await frames(3);
      expect(phone.parentElement.style.transform, 'scaled again').to.contain('scale');
      expect(errors).to.deep.equal([]);
    });

    it('nook: the reader is a modal, so the nook sits under its scrim until it closes; and the nook is back after a reload', async () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      m = await mount(nook, mode);
      let page = m.$('iframe'), d = page.contentDocument, f = d.querySelector('x3-nook-frame');
      page.scrollIntoView({block: 'center'});
      expect(await until(() => f.matches(':state(on)')), 'on').to.equal(true);
      f.setPref({hinted: true});
      d.querySelector('li button').click(); // Read
      expect(await until(() => f.suspended)).to.equal(true);
      expect(f.root.host.inert, 'inert under the scrim').to.equal(true);
      d.querySelector('dialog').close();
      expect(await until(() => !f.suspended)).to.equal(true);
      // a reload: a fresh page, the same stored preferences
      m.stop();
      m = await mount(nook, mode);
      page = m.$('iframe'); d = page.contentDocument; f = d.querySelector('x3-nook-frame');
      expect(await until(() => f.matches(':state(on)') && !!f.handle, 3000), 'on after the reload').to.equal(true);
      expect(d.querySelector('.tabbar').checkVisibility(), 'the tab bar is shown, the handle overlays it').to.equal(true);
      for (const k of Object.keys(localStorage)) if (k.startsWith('x3:')) localStorage.removeItem(k);
      expect(errors).to.deep.equal([]);
    });
  });
}

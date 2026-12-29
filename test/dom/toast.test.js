import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {i18n} from '../../src/core/i18n.js';
import {anchors} from '../../src/internal/anchors.js';
import {install as installToast} from '../../src/compositions/toast/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const toaster = installToast(ui);
const A = anchors(ui);
const items = () => [...(toaster.region?.shadowRoot.querySelectorAll('.t:not(.out)') ?? [])];
const texts = () => items().map(t => t.querySelector('.msg').textContent);
const made = [];
const cleanups = [];

afterEach(async () => {
  toaster.clear();
  await sleep(200);
  while (cleanups.length) cleanups.pop()();
  for (const el of made.splice(0)) { try { el.close?.(); } catch {} el.remove(); }
  document.documentElement.lang = '';
});

function modal() {
  const d = document.createElement('dialog');
  d.innerHTML = '<p>Modal</p><button id="in">in</button>';
  document.body.append(d);
  made.push(d);
  d.showModal();
  return d;
}
function box(left, top, w = 60, h = 40) {
  const b = document.createElement('div');
  b.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
  document.body.append(b);
  made.push(b);
  return b;
}
const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

describe('@3sln/x3/toast', () => {
  it('install(ui) returns one toaster per package, defines x3-toasts, and adds nothing to ui', () => {
    expect(toaster.show).to.be.a('function');
    expect(installToast(ui)).to.equal(toaster);
    expect(customElements.get('x3-toasts')).to.be.a('function');
    expect(toaster).to.not.have.property('css');
    expect('toast' in ui).to.equal(false);
  });

  it('shows the message in a polite, labelled live region that is not a layer', async () => {
    toaster.show('Saved');
    const region = toaster.region;
    expect(region.matches(':popover-open')).to.equal(true);
    expect(region.getAttribute('popover')).to.equal('manual');
    const list = region.shadowRoot.querySelector('.list');
    expect(list.getAttribute('role')).to.equal('status');
    expect(list.getAttribute('aria-live')).to.equal('polite');
    expect(list.getAttribute('aria-label')).to.equal('Notifications');
    expect(await until(() => texts().length === 1)).to.equal(true);
    expect(texts()).to.deep.equal(['Saved']);
    expect(ui.layers.depth).to.equal(0);
    expect(ui.layers.blocking).to.equal(false);
  });

  it('is placed at the bottom centre of the visible viewport by default, above the reserved inset', async () => {
    document.documentElement.style.setProperty('--x3-app-inset-bottom', '40px');
    cleanups.push(() => document.documentElement.style.removeProperty('--x3-app-inset-bottom'));
    toaster.show('Hello');
    await until(() => texts().length === 1);
    await frames(4);
    const region = toaster.region;
    expect(region.dataset.anchoredBy).to.equal('viewport');
    const r = region.getBoundingClientRect();
    expect(Math.abs(r.left + r.width / 2 - innerWidth / 2)).to.be.below(2);
    const t = items()[0].getBoundingClientRect();
    expect(t.bottom).to.be.at.most(innerHeight - 40 - 8 + 1);
    expect(t.bottom).to.be.above(innerHeight - 40 - 8 - 24);
  });

  it('stays inside the viewport on a narrow screen', async () => {
    toaster.show('A long message that wraps. '.repeat(12));
    await until(() => texts().length === 1);
    await frames(4);
    const r = items()[0].getBoundingClientRect();
    expect(r.left).to.be.at.least(0);
    expect(r.right).to.be.at.most(innerWidth);
  });

  it('runs the action once and dismisses; undo is a translated Undo action', async () => {
    let ran = 0;
    toaster.show('Deleted', {undo: () => ran++});
    await until(() => texts().length === 1);
    const b = items()[0].querySelector('button');
    expect(b.textContent).to.equal('Undo');
    b.click();
    b.click();
    expect(ran).to.equal(1);
    expect(await until(() => items().length === 0)).to.equal(true);
    await until(() => !toaster.region.matches(':popover-open'));
    expect(toaster.region.matches(':popover-open')).to.equal(false);
  });

  it('a custom action and tr-function messages are translated through the x3 scope', async () => {
    document.documentElement.lang = 'es';
    toaster.show(tr => tr('Undo'), {action: {label: tr => tr('Dismiss'), run() {}}});
    await until(() => texts().length === 1);
    // the Spanish catalogue loads on first use; the toast re-renders when it arrives
    expect(await until(() => texts()[0] === 'Deshacer')).to.equal(true);
    expect(items()[0].querySelector('button').textContent).to.equal('Descartar');
    expect(toaster.region.shadowRoot.querySelector('.list').getAttribute('aria-label')).to.equal('Notificaciones');
  });

  it('every toast of several ends in an ✕ that dismisses it at once: plain, with an action (which does not run), with Undo', async () => {
    let ran = 0, closed = 0;
    const onClose = () => closed++;
    toaster.show('Plain', {onClose});
    toaster.show('Action', {action: {label: 'View', run: () => ran++}, onClose});
    toaster.show('Undo', {undo: () => ran++, onClose});
    await until(() => texts().length === 3);
    for (const el of items()) {
      const x = [...el.querySelectorAll('button')].at(-1);
      expect(x, 'last in the toast').to.equal(el.lastElementChild);
      expect(x.getAttribute('aria-label')).to.equal('Dismiss');
      x.click();
    }
    expect(await until(() => items().length === 0)).to.equal(true);
    expect(closed).to.equal(3);
    expect(ran, 'dismissing is not the action').to.equal(0);
  });

  describe('a toast that just passes', () => {
    const x = el => el.querySelector('button:last-child'), shown = el => x(el).getBoundingClientRect().width > 0;
    const one = async (m, o) => { const h = toaster.show(m, o); await until(() => texts().length === 1); await frames(3); return [items()[0], h]; };

    it('alone, short and with nothing to press: no ✕, and a real click goes to what is under it', async () => {
      const [el] = await one('Copied');
      expect(shown(el)).to.equal(false);
      const [cx, cy] = center(el), b = document.createElement('button');
      b.style.cssText = `position:fixed;left:${cx - 60}px;top:${cy - 15}px;inline-size:120px;block-size:30px`;
      let hits = 0;
      b.onclick = () => hits++;
      document.body.append(b);
      made.push(b);
      await executeServerCommand('mouse', {type: 'click', x: cx, y: cy});
      await executeServerCommand('mouse', {type: 'move', x: 1, y: 1});
      expect(hits).to.equal(1);
    });

    it('one that stays, has an action or is long has its ✕ and takes the pointer', async () => {
      for (const [m, o] of [['Offline', {timeout: 0}], ['Reading time', {timeout: 8000}], ['Deleted', {undo() {}}], ['many words '.repeat(40), {}]]) {
        const [el] = await one(m, o);
        expect(shown(el), m.slice(0, 20)).to.equal(true);
        expect(getComputedStyle(el).pointerEvents).to.equal('auto');
        toaster.clear();
        await until(() => items().length === 0);
        await sleep(200);
      }
    });

    it('a second toast gives both an ✕, and the one left keeps it; so does an update of one that had it', async () => {
      const [el] = await one('First');
      const h = toaster.show('Second');
      await until(() => texts().length === 2);
      expect(shown(items()[1])).to.equal(true);
      h();
      await until(() => items().length === 1);
      await frames(2);
      expect([items()[0] === el, shown(el)]).to.deep.equal([true, true]);
      toaster.clear();
      await sleep(200);
      const [saving, s] = await one('Saving…', {timeout: 0});
      s.update('Saved');
      await frames(2);
      expect(shown(saving)).to.equal(true);
    });
  });

  it('Alt+X dismisses the newest and Alt+Shift+X all, from anywhere outside a text field; the keys go with the toasts', async () => {
    const press = (shiftKey, on = document.body) => on.dispatchEvent(new KeyboardEvent('keydown', {key: shiftKey ? 'X' : 'x', code: 'KeyX', altKey: true, shiftKey, bubbles: true, cancelable: true, composed: true}));
    for (const m of ['a', 'b', 'c']) toaster.show(m, {timeout: 0});
    await until(() => texts().length === 3);
    const field = document.createElement('input');
    document.body.append(field);
    made.push(field);
    press(false, field);
    expect(texts(), 'in a field it types').to.deep.equal(['a', 'b', 'c']);
    press(false);
    expect(texts()).to.deep.equal(['a', 'b']);
    press(true);
    expect(texts()).to.deep.equal([]);
    expect(press(false), 'nothing to dismiss: the key is the page\'s').to.equal(true);
  });

  describe('update', () => {
    const buttons = el => [...el.querySelectorAll('button')].map(b => b.textContent || b.getAttribute('aria-label'));

    it('changes the toast in place while it shows: words, kind, action and its own time', async () => {
      let ran = 0, closed = 0;
      const h = toaster.show('Saving…', {timeout: 0, onClose: () => closed++});
      await until(() => texts().length === 1);
      const el = items()[0];
      h.update('Could not save', {kind: 'error', timeout: 0, action: {label: 'Retry', run: () => ran++}});
      expect(items()).to.deep.equal([el]);
      expect(texts()).to.deep.equal(['Could not save']);
      expect(el.dataset.kind).to.equal('error');
      expect(buttons(el)).to.deep.equal(['Retry', 'Dismiss']);
      h.update('Saved', {timeout: 60});
      expect(items()).to.deep.equal([el]);
      expect(buttons(el), 'the action was the old state’s').to.deep.equal(['Dismiss']);
      expect(closed, 'the same toast all along').to.equal(0);
      expect(await until(() => items().length === 0), 'the new state times out').to.equal(true);
      expect(closed).to.equal(1);
      expect(ran).to.equal(0);
    });

    it('once dismissed, the next state is a new toast, and later ones change that one', async () => {
      const h = toaster.show('Saving…', {timeout: 0});
      await until(() => texts().length === 1);
      const first = items()[0];
      first.querySelector('button').click();
      expect(await until(() => !first.isConnected)).to.equal(true);
      h.update('Almost there', {timeout: 0});
      expect(await until(() => texts().length === 1)).to.equal(true);
      const second = items()[0];
      expect(second).to.not.equal(first);
      h.update('Saved', {timeout: 0});
      expect(items()).to.deep.equal([second]);
      expect(texts()).to.deep.equal(['Saved']);
      h();
      expect(items().length, 'the handle dismisses the one that shows').to.equal(0);
    });

    it('a toast that timed out comes back too, also while it is still fading', async () => {
      const h = toaster.show('Saving…', {timeout: 0});
      await until(() => texts().length === 1);
      h();
      h.update('Saved', {timeout: 0});
      expect(await until(() => texts().length === 1)).to.equal(true);
      await sleep(300);
      expect(texts(), 'the fading one does not take it along').to.deep.equal(['Saved']);
      expect(toaster.region.matches(':popover-open')).to.equal(true);
    });

    it('focus on an action the new state lacks moves to the ✕; Undo comes and goes with Mod+Z', async () => {
      let undone = 0;
      const h = toaster.show('Deleted', {timeout: 0, undo: () => undone++});
      await until(() => texts().length === 1);
      const [undo, x] = items()[0].querySelectorAll('button');
      undo.focus();
      h.update('Deleted for good', {timeout: 0});
      expect(toaster.region.shadowRoot.activeElement).to.equal(x);
      await sendKeys({press: 'Control+z'});
      await sendKeys({press: 'Meta+z'});
      expect(undone, 'nothing left to undo').to.equal(0);
      h.update('Moved', {timeout: 0, undo: () => undone++});
      items()[0].querySelector('button').click();
      expect(undone).to.equal(1);
    });
  });

  describe('long text', () => {
    const long = 'The connection dropped while the note was on its way. '.repeat(6);
    const rects = el => { const [msg, ...bs] = el.children; return [el, msg, ...bs].map(e => e.getBoundingClientRect()); };

    it('becomes a box: the text at full width, the action and the ✕ in a row beneath; short text stays one row', async () => {
      for (const dir of ['ltr', 'rtl']) {
        document.documentElement.dir = dir;
        cleanups.push(() => document.documentElement.removeAttribute('dir'));
        toaster.show(long, {timeout: 0, action: {label: 'Retry', run() {}}});
        toaster.show('Short', {timeout: 0, action: {label: 'Retry', run() {}}});
        await until(() => texts().length === 2);
        await frames(4);
        const [box, row] = items();
        const [t, msg, act, x] = rects(box);
        const start = r => dir === 'rtl' ? t.right - r.right : r.left - t.left, end = r => dir === 'rtl' ? r.left - t.left : t.right - r.right;
        expect(x.top, `${dir}: the ✕ beneath the text`).to.be.at.least(msg.bottom - 1);
        expect(end(x), `${dir}: the ✕ last, at the end`).to.be.below(12);
        expect(end(act), `${dir}: the action before it`).to.be.at.least(end(x) + x.width);
        expect(act.top + act.height / 2, `${dir}: in one row`).to.be.closeTo(x.top + x.height / 2, 2);
        expect(end(msg), `${dir}: no margin beside the text`).to.be.below(12);
        expect(act.top, `${dir}: the action beneath the text`).to.be.at.least(msg.bottom - 1);
        expect(start(msg), `${dir}: the text's room at the start`).to.be.closeTo(16, 1);
        const [, m2, a2, x2] = rects(row);
        const mid = r => r.top + r.height / 2;
        expect(mid(a2)).to.be.closeTo(mid(m2), 2);
        expect(mid(x2)).to.be.closeTo(mid(m2), 2);
        toaster.clear();
        await until(() => items().length === 0);
        await sleep(200);
      }
    });

    it('follows an update both ways', async () => {
      const h = toaster.show('Saving…', {timeout: 0});
      await until(() => texts().length === 1);
      await frames(4);
      const height = () => items()[0].getBoundingClientRect().height, one = height();
      h.update(long, {timeout: 0});
      await frames(4);
      const [t, msg, x] = rects(items()[0]);
      expect(t.height).to.be.greaterThan(one * 1.5);
      expect(x.top).to.be.at.least(msg.bottom - 1);
      h.update('Saved', {timeout: 0});
      await frames(4);
      expect(height()).to.be.closeTo(one, 1);
    });

    it('even an endless message keeps its ✕ and action on screen', async () => {
      toaster.show(long.repeat(20), {timeout: 0, action: {label: 'Retry', run() {}}});
      await until(() => texts().length === 1);
      await frames(4);
      for (const b of items()[0].querySelectorAll('button')) {
        const r = b.getBoundingClientRect();
        expect(r.top).to.be.at.least(0);
        expect(r.bottom).to.be.at.most(innerHeight);
      }
    });
  });

  it('F6 reaches the ✕ of a toast with no action, and focus goes back when it is dismissed', async () => {
    const b = document.createElement('button');
    document.body.append(b);
    made.push(b);
    b.focus();
    toaster.show('Plain');
    await until(() => texts().length === 1);
    await sendKeys({press: 'F6'});
    const x = items()[0].querySelector('button');
    expect(await until(() => toaster.region.shadowRoot.activeElement === x), 'the ✕ has focus').to.equal(true);
    await sendKeys({press: 'Enter'});
    expect(await until(() => items().length === 0)).to.equal(true);
    expect(document.activeElement).to.equal(b);
  });

  it('times out by default (longer with an action), 0 persists until dismissed', async () => {
    toaster.show('Sticky', {timeout: 0});
    toaster.show('Quick', {timeout: 60});
    await until(() => texts().length === 2);
    expect(await until(() => texts().length === 1)).to.equal(true);
    expect(texts()).to.deep.equal(['Sticky']);
    const x = items()[0].querySelector('button');
    expect(x.getAttribute('aria-label')).to.equal('Dismiss');
    expect(x.textContent.trim(), 'an icon, not a glyph').to.equal('');
    expect(x.querySelector('x3-icon').getAttribute('key')).to.equal('close');
    x.click();
    expect(await until(() => items().length === 0)).to.equal(true);
  });

  it('an error toast has no coloured leading bar', async () => {
    toaster.show('Could not save', {kind: 'error', timeout: 0});
    await until(() => items().length === 1);
    expect(getComputedStyle(items()[0]).borderInlineStartWidth).to.equal('0px');
  });

  it('hover and focus pause the timer', async () => {
    toaster.show('Pausable', {timeout: 80, action: {label: 'View', run() {}}});
    await until(() => texts().length === 1);
    const el = items()[0];
    el.dispatchEvent(new PointerEvent('pointerenter'));
    await sleep(250);
    expect(items().length).to.equal(1);
    el.dispatchEvent(new PointerEvent('pointerleave'));
    expect(await until(() => items().length === 0, 3500)).to.equal(true);
  });

  it('a real mouse on a toast, or on the control of a pile, pauses it', async () => {
    toaster.show('Pausable', {timeout: 500, action: {label: 'View', run() {}}});
    await until(() => texts().length === 1);
    await frames(3);
    const over = async el => { const [x, y] = center(el); await executeServerCommand('mouse', {type: 'move', x, y}); };
    await over(items()[0].querySelector('.msg'));
    await sleep(900);
    expect(items().length).to.equal(1);
    toaster.show('Second', {timeout: 500});
    await until(() => items().length === 2);
    await over(toaster.region.shadowRoot.querySelector('.more span'));
    await sleep(900);
    expect(items().length).to.equal(2);
    await executeServerCommand('mouse', {type: 'move', x: 1, y: 1});
    expect(await until(() => items().length === 0, 3000)).to.equal(true);
  });

  it('Escape inside a toast dismisses it; the returned function dismisses too', async () => {
    const off = toaster.show('One', {timeout: 0});
    toaster.show('Two', {timeout: 0});
    await until(() => texts().length === 2);
    off();
    expect(await until(() => texts().length === 1)).to.equal(true);
    items()[0].dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(await until(() => items().length === 0)).to.equal(true);
  });

  it('kind is exposed for styling, and many are all kept', async () => {
    toaster.show('Bad', {kind: 'error', timeout: 0});
    await until(() => texts().length === 1);
    expect(items()[0].dataset.kind).to.equal('error');
    for (let i = 0; i < 8; i++) toaster.show(`n${i}`, {timeout: 0});
    await frames(3);
    await sleep(250);
    expect(items().length).to.equal(9);
    expect(texts().at(-1)).to.equal('n7');
  });

  describe('under a modal', () => {
    it('mounts inside the topmost modal so the action is clickable, and returns to <body> after', async () => {
      let ran = 0;
      const d = modal();
      toaster.show('Changed', {undo: () => ran++});
      const region = toaster.region;
      expect(region.parentNode).to.equal(d);
      await until(() => texts().length === 1);
      await frames(4);
      const [x, y] = center(items()[0].querySelector('button'));
      expect(document.elementFromPoint(x, y), 'the Undo button is hit-testable inside the modal').to.equal(region);
      d.close();
      expect(await until(() => region.parentNode === document.body)).to.equal(true);
      expect(region.matches(':popover-open')).to.equal(true);
      const [x2, y2] = center(items()[0].querySelector('button'));
      expect(document.elementFromPoint(x2, y2)).to.equal(region);
      expect(ran).to.equal(0);
    });

    it('a modal opening while a toast shows takes the region with it', async () => {
      toaster.show('Showing', {timeout: 0});
      await until(() => texts().length === 1);
      const region = toaster.region;
      expect(region.parentNode).to.equal(document.body);
      const d = modal();
      expect(await until(() => region.parentNode === d)).to.equal(true);
      expect(texts()).to.deep.equal(['Showing']);
      expect(region.matches(':popover-open')).to.equal(true);
    });
  });

  describe('anchors', () => {
    it('a provider for status places the region beside it; off, it falls back to the viewport', async () => {
      const spot = box(40, 300);
      let on = true;
      const off = A.provide('status', {id: 'test', element: spot, when: () => on, placement: {column: 'top-start'}, offset: 10});
      cleanups.push(off);
      toaster.show('Beside', {timeout: 0});
      await until(() => texts().length === 1);
      await frames(4);
      const region = toaster.region;
      expect(region.dataset.anchoredBy).to.equal('test');
      const r = region.getBoundingClientRect();
      expect(Math.abs(r.left - 40)).to.be.below(2);
      expect(Math.abs(r.bottom - (300 - 10))).to.be.below(2);
      on = false;
      A.changed();
      expect(await until(() => region.dataset.anchoredBy === 'viewport')).to.equal(true);
    });

    it('regression: a rect() provider whose element is inert under a plain modal is skipped', async () => {
      const spot = box(40, 300);
      cleanups.push(A.provide('status', {id: 'nook', element: spot, rect: () => ({x: 40, y: 300, width: 60, height: 40}), placement: 'top-start'}));
      expect(A.resolve('status').id).to.equal('nook');
      const d = modal();
      expect(ui.layers.topModal.container).to.equal(d);
      expect(A.resolve('status').id).to.equal('viewport');
      toaster.show('Under a modal', {timeout: 0});
      await until(() => texts().length === 1);
      await frames(4);
      expect(toaster.region.dataset.anchoredBy).to.equal('viewport');
      d.close();
      expect(await until(() => toaster.region.dataset.anchoredBy === 'nook')).to.equal(true);
    });
  });

  describe('reduced motion', () => {
    afterEach(() => executeServerCommand('media', {reducedMotion: 'no-preference'}));

    it('zeroes the motion scale and removes a dismissed toast without waiting for an exit', async () => {
      await executeServerCommand('media', {reducedMotion: 'reduce'});
      await frames(2);
      expect(ui.env().reducedMotion).to.equal(true);
      toaster.show('Calm', {timeout: 0});
      await until(() => texts().length === 1);
      const el = items()[0];
      expect(getComputedStyle(el).getPropertyValue('--x3-motion-scale').trim()).to.equal('0');
      const t0 = performance.now();
      toaster.clear();
      expect(await until(() => !el.isConnected, 120)).to.equal(true);
      expect(performance.now() - t0).to.be.below(120);
    });
  });

  describe('several at once', () => {
    const more = () => toaster.region.shadowRoot.querySelector('.more');
    const list = () => toaster.region.shadowRoot.querySelector('.list');
    const open = () => list().classList.contains('open');
    const show = async (n, o = {timeout: 0}) => {
      const hs = Array.from({length: n}, (_, i) => toaster.show(`n${i + 1}`, o));
      await until(() => items().length === n);
      await settle();
      return hs;
    };
    const settle = async () => { await frames(3); await Promise.all(toaster.region.shadowRoot.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await frames(2); };
    const rect = el => el.getBoundingClientRect();
    const front = () => items().filter(el => !el.classList.contains('off'));
    const outside = () => document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true}));

    it('one toast has no control; more are a pile with the newest in front and the edges of two behind it', async () => {
      await show(1);
      expect(more().hidden).to.equal(true);
      toaster.show('n2', {timeout: 0});
      toaster.show('n3', {timeout: 0});
      toaster.show('n4', {timeout: 0});
      await until(() => items().length === 4);
      await settle();
      expect(front().map(el => el.querySelector('.msg').textContent)).to.deep.equal(['n4']);
      const [d, c, b, a] = items().map(rect);
      expect(b.top).to.be.closeTo(a.top - 8, 1);
      expect(c.top).to.be.closeTo(a.top - 16, 1);
      expect(b.width).to.be.below(a.width);
      expect(c.width).to.be.below(b.width);
      expect(b.bottom, 'nothing sticks out below').to.be.at.most(a.bottom + 1);
      expect(getComputedStyle(items()[0]).opacity, 'the fourth is not drawn').to.equal('0');
      expect(d.top).to.be.at.least(c.top - 9);
      expect(getComputedStyle(items()[2].querySelector('button')).visibility, 'nothing behind can be focused').to.equal('hidden');
      expect(more().getAttribute('aria-label')).to.equal('Show 3 more');
      expect(rect(more()).bottom).to.be.at.most(c.top + 1);
    });

    it('the button opens the full list and closes it; so do Escape on it and a press outside', async () => {
      await show(3);
      more().click();
      await settle();
      expect(open()).to.equal(true);
      expect(more().textContent).to.equal('Show less');
      const rs = items().map(rect);
      expect(rs[1].top).to.be.at.least(rs[0].bottom);
      expect(rs[2].top).to.be.at.least(rs[1].bottom);
      for (const r of rs) { expect(r.top).to.be.at.least(0); expect(r.bottom).to.be.at.most(innerHeight); }
      more().click();
      expect(open()).to.equal(false);
      more().click();
      outside();
      expect(open()).to.equal(false);
      more().focus();
      await sendKeys({press: 'Enter'});
      expect(open()).to.equal(true);
      await sendKeys({press: 'Escape'});
      expect(open()).to.equal(false);
      expect(items().length, 'Escape there dismisses nothing').to.equal(3);
    });

    it('Clear all shows in the open list only, dismisses everything and gives focus back', async () => {
      const b = document.createElement('button');
      document.body.append(b);
      made.push(b);
      b.focus();
      let closed = 0;
      await show(3, {timeout: 0, onClose: () => closed++});
      const all = toaster.region.shadowRoot.querySelector('.clear');
      expect(all.hidden).to.equal(true);
      more().focus();
      more().click();
      await settle();
      expect([all.hidden, all.textContent]).to.deep.equal([false, 'Clear all']);
      const r = rect(all), m = rect(more()), l = rect(list());
      expect(r.left).to.be.at.least(m.right);
      expect(r.right).to.be.closeTo(l.right, 1);
      expect(m.left + m.width / 2, 'the control stays in the middle').to.be.closeTo(l.left + l.width / 2, 1);
      all.focus();
      all.click();
      expect(await until(() => items().length === 0)).to.equal(true);
      expect(closed).to.equal(3);
      expect(document.activeElement).to.equal(b);
      toaster.show('next', {timeout: 0});
      await until(() => items().length === 1);
      expect(all.hidden).to.equal(true);
    });

    describe('a finger\'s swipe', () => {
      let phone, T;
      beforeEach(async function () {
        if (!/Chrome/.test(navigator.userAgent)) this.skip(); // no touch injection elsewhere
        const fr = document.createElement('iframe');
        fr.style.cssText = 'position:fixed;left:0;top:0;border:0;inline-size:390px;block-size:560px;z-index:99999;background:#fff';
        fr.srcdoc = '<!doctype html><body></body>';
        const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
        document.body.append(fr);
        await loaded;
        const u = install(fr.contentDocument, {input: 'touch', app: 'swipe'});
        T = installToast(u);
        phone = {fr, doc: fr.contentDocument, its: () => [...T.region.shadowRoot.querySelectorAll('.t:not(.out)')], txt: () => phone.its().map(e => e.querySelector('.msg').textContent)};
        for (const m of ['a', 'b', 'c']) T.show(m, {timeout: 0});
        await until(() => phone.its().length === 3);
        await sleep(400); // the entrance, and the lazy swipe module
      });
      afterEach(async () => { T?.dispose(); T = null; await sleep(50); phone?.fr.remove(); phone = null; });
      const swipe = async (el, dx, {hold = 0, seen, dy = 0} = {}) => {
        const [x, y] = center(el), t = (type, d = 0) => executeServerCommand('touch', {type, id: 1, x: x + d, y: y + (d ? dy : 0)});
        await t('down');
        for (const k of [.25, .5, .75, 1]) await t('move', dx * k);
        await sleep(hold || 40); // the last move is delivered with a frame
        seen?.();
        await executeServerCommand('touch', {type: 'up', id: 1});
        await sleep(60);
      };

      it('right takes the front one, left takes them all with the whole pile following the finger', async () => {
        const list = T.region.shadowRoot.querySelector('.list');
        await swipe(phone.its().at(-1), 150, {seen: () => {
          expect(phone.its().at(-1).style.translate).to.equal('150px');
          expect(list.style.translate, 'only the front one moves').to.equal('');
        }});
        expect(phone.txt()).to.deep.equal(['a', 'b']);
        await sleep(300);
        await swipe(phone.its().at(-1), -150, {seen: () => expect(list.style.translate).to.equal('-150px')});
        expect(phone.txt()).to.deep.equal([]);
        await sleep(300);
        T.show('new', {timeout: 0});
        await until(() => phone.its().length === 1);
        expect(list.style.translate, 'nothing is left over').to.equal('');
      });

      it('a short slow one springs back, and a tap on the ✕ is still a tap', async () => {
        await swipe(phone.its().at(-1), -40, {hold: 300});
        expect(phone.txt()).to.deep.equal(['a', 'b', 'c']);
        await sleep(300);
        const [x, y] = center(phone.its().at(-1).lastElementChild);
        await executeServerCommand('touch', {type: 'down', id: 1, x, y});
        await executeServerCommand('touch', {type: 'up', id: 1});
        expect(await until(() => phone.its().length === 2)).to.equal(true);
      });

      it('in the open list it takes the one under the finger; in right-to-left text the sides swap', async () => {
        T.region.shadowRoot.querySelector('.more').click();
        await sleep(400);
        await swipe(phone.its()[0], 150);
        expect(phone.txt()).to.deep.equal(['b', 'c']);
        phone.doc.documentElement.dir = 'rtl';
        await sleep(300);
        await swipe(phone.its()[1], -150);
        expect(phone.txt()).to.deep.equal(['b']);
      });
    });

    it('dragging the grip up opens the list, down closes it, and the click after the drag does nothing', async () => {
      await show(3);
      const drag = async dy => {
        const r = rect(more()), x = r.left + r.width / 2, y = r.top + r.height / 2;
        await executeServerCommand('mouse', {type: 'move', x, y});
        await executeServerCommand('mouse', {type: 'down', x, y});
        await executeServerCommand('mouse', {type: 'move', x, y: y + dy / 2});
        await executeServerCommand('mouse', {type: 'move', x, y: y + dy});
        await executeServerCommand('mouse', {type: 'up', x, y: y + dy});
        await settle();
      };
      await drag(-60);
      expect(open()).to.equal(true);
      await drag(60);
      expect(open()).to.equal(false);
      await executeServerCommand('mouse', {type: 'move', x: 1, y: 1});
    });

    it('a finger on the grip: a tap and a drag', async function () {
      if (!/Chrome/.test(navigator.userAgent)) this.skip(); // no touch injection elsewhere
      await show(3);
      const touch = async (...ys) => {
        const r = rect(more()), x = r.left + r.width / 2, y = r.top + r.height / 2;
        await executeServerCommand('touch', {type: 'down', id: 1, x, y});
        for (const dy of ys) await executeServerCommand('touch', {type: 'move', id: 1, x, y: y + dy});
        await executeServerCommand('touch', {type: 'up', id: 1});
        await settle();
      };
      await touch();
      expect(open(), 'tap').to.equal(true);
      await touch(20, 50);
      expect(open(), 'drag down').to.equal(false);
      await touch(-20, -50);
      expect(open(), 'drag up').to.equal(true);
    });

    it('each gets its whole time in front: the clock of a covered one waits', async () => {
      const log = [], t0 = performance.now();
      for (const n of ['a', 'b', 'c']) toaster.show(n, {timeout: 400, onClose: () => log.push([n, performance.now() - t0])});
      expect(await until(() => log.length === 3, 3000)).to.equal(true);
      expect(log.map(l => l[0]), 'the front one first').to.deep.equal(['c', 'b', 'a']);
      expect(log[0][1]).to.be.at.least(390);
      expect(log[1][1] - log[0][1]).to.be.at.least(390);
      expect(log[2][1] - log[1][1]).to.be.at.least(390);
    });

    it('one that was already running keeps its time while covered', async () => {
      let closed = false;
      toaster.show('under', {timeout: 1000, onClose: () => { closed = true; }});
      await until(() => items().length === 1);
      const off = toaster.show('over', {timeout: 0});
      await sleep(1300);
      expect(closed).to.equal(false);
      off();
      await sleep(600);
      expect(closed, 'back in front with a short grace').to.equal(false);
      expect(await until(() => closed, 2500)).to.equal(true);
    });

    it('nothing times out while the list is open', async () => {
      await show(2, {timeout: 300});
      more().click();
      await sleep(700);
      expect(items().length).to.equal(2);
    });

    it('an update to one behind comes to the front; in the open list it stays in its place', async () => {
      const [first] = await show(3);
      first.update('Could not save', {timeout: 0});
      expect(texts()).to.deep.equal(['n2', 'n3', 'Could not save']);
      expect(front()).to.deep.equal([items()[2]]);
      more().click();
      first.update('Saved', {timeout: 0});
      expect(texts()).to.deep.equal(['n2', 'n3', 'Saved']);
      const [a] = items();
      a.querySelector('button').click();
      await until(() => items().length === 2);
      expect(open(), 'dismissing one leaves the list open').to.equal(true);
    });

    it('a new toast never covers the one with focus, and the keyboard dismisses through the list, then goes back', async () => {
      const b = document.createElement('button');
      document.body.append(b);
      made.push(b);
      b.focus();
      await show(1);
      await sendKeys({press: 'F6'});
      toaster.show('n2', {timeout: 0});
      await until(() => items().length === 2);
      expect(open()).to.equal(true);
      await sendKeys({press: 'Enter'});
      expect(texts()).to.deep.equal(['n2']);
      expect(toaster.region.shadowRoot.activeElement).to.equal(items()[0].querySelector('button'));
      expect(more().hidden).to.equal(true);
      await sendKeys({press: 'Enter'});
      expect(await until(() => items().length === 0)).to.equal(true);
      expect(document.activeElement).to.equal(b);
    });

    it('a long list scrolls inside the window, from the newest', async () => {
      await show(18);
      more().click();
      await settle();
      expect(rect(more()).top).to.be.at.least(0);
      expect(list().scrollHeight).to.be.above(list().clientHeight);
      expect(rect(items().at(-1)).bottom).to.be.at.most(innerHeight);
      expect(list().scrollTop).to.be.above(0);
      expect(rect(list()).height, 'a few at a time').to.be.at.most(320);
      expect(list().offsetWidth, 'no scrollbar').to.equal(list().clientWidth);
      const fades = () => ['up', 'down'].map(c => list().classList.contains(c));
      expect(fades(), 'more above only').to.deep.equal([true, false]);
      list().scrollTop = 100;
      expect(await until(() => fades().join() === 'true,true'), 'more both ways').to.equal(true);
      list().scrollTop = 0;
      expect(await until(() => fades().join() === 'false,true'), 'more below only').to.equal(true);
      more().click();
      await settle();
      expect(fades()).to.deep.equal([false, false]);
    });

    it('a list that fits has no fade', async () => {
      await show(3);
      more().click();
      await settle();
      expect(list().className).to.equal('list open');
    });
  });

  it('clear() dismisses everything', async () => {
    toaster.show('a', {timeout: 0});
    toaster.show('b', {timeout: 0});
    await until(() => texts().length === 2);
    toaster.clear();
    expect(await until(() => items().length === 0)).to.equal(true);
  });
});

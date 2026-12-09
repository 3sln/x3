import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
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
    expect(toaster.css.toast).to.be.instanceOf(CSSStyleSheet);
    expect(toaster.css.toast.cssRules[0].cssText).to.match(/^@layer x3\.norm/);
    expect('toast' in ui).to.equal(false);
    expect('toast' in ui.css).to.equal(false);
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

  it('times out by default (longer with an action), 0 persists with a labelled dismiss button', async () => {
    toaster.show('Quick', {timeout: 60});
    toaster.show('Sticky', {timeout: 0});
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
    toaster.show('Pausable', {timeout: 80});
    await until(() => texts().length === 1);
    const el = items()[0];
    el.dispatchEvent(new PointerEvent('pointerenter'));
    await sleep(250);
    expect(items().length).to.equal(1);
    el.dispatchEvent(new PointerEvent('pointerleave'));
    expect(await until(() => items().length === 0, 3500)).to.equal(true);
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

  it('kind is exposed for styling, and the number shown at once is capped', async () => {
    toaster.show('Bad', {kind: 'error', timeout: 0});
    await until(() => texts().length === 1);
    expect(items()[0].dataset.kind).to.equal('error');
    for (let i = 0; i < 8; i++) toaster.show(`n${i}`, {timeout: 0});
    await frames(3);
    await sleep(250);
    expect(items().length).to.be.at.most(4);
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

  it('clear() dismisses everything', async () => {
    toaster.show('a', {timeout: 0});
    toaster.show('b', {timeout: 0});
    await until(() => texts().length === 2);
    toaster.clear();
    expect(await until(() => items().length === 0)).to.equal(true);
  });
});

// @3sln/x3/toast: the `anchor` install option (toasts sit below an element the app names, at its inline end) and
// `onClose`. Its own file: the driver is one per document, so a toaster installed with an option needs a page of its own.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installToast} from '../../src/compositions/toast/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
let anchor = null;
const toaster = installToast(ui, {anchor: () => anchor});
const box = () => {
  const b = document.createElement('div');
  b.style.cssText = 'position:fixed;left:100px;top:100px;width:400px;height:200px';
  document.body.append(b);
  return b;
};
const toastEl = () => toaster.region?.shadowRoot.querySelector('.t:not(.out)');

afterEach(async () => {
  toaster.clear();
  await sleep(200);
  anchor?.remove();
  anchor = null;
});

describe('@3sln/x3/toast anchor and onClose', () => {
  it('a press on it leaves the text focused, and closing it does not scroll the page', async () => {
    const pad = document.createElement('div');
    pad.style.height = '3000px';
    const t = document.createElement('textarea');
    document.body.append(pad, t);
    t.focus();
    toaster.show('Moved', {timeout: 0, action: {label: 'Undo', run() {}}});
    await until(() => toastEl());
    scrollTo(0, 0);
    const b = [...toastEl().querySelectorAll('button')].at(-1);
    const down = new MouseEvent('mousedown', {bubbles: true, cancelable: true, composed: true});
    b.dispatchEvent(down);
    expect(down.defaultPrevented).to.equal(true);
    b.focus({preventScroll: true});
    b.click();
    await until(() => document.activeElement === t);
    await frames();
    expect(document.activeElement).to.equal(t);
    expect(scrollY).to.equal(0);
    pad.remove(); t.remove();
  });

  it('places toasts just below the anchor element, at its inline end', async () => {
    anchor = box();
    toaster.show('Deleted');
    expect(await until(() => toastEl())).to.equal(true);
    await frames(4);
    const t = toastEl().getBoundingClientRect(), a = anchor.getBoundingClientRect();
    expect(t.top, 'below the anchor').to.be.at.least(a.bottom - 1);
    expect(t.top, 'right below it').to.be.at.most(a.bottom + 12);
    expect(t.right, 'at its inline end').to.be.closeTo(a.right, 2);
    expect(toaster.region.dataset.anchoredBy).to.equal('toast-anchor');
  });

  it('follows the viewport bottom again when the anchor answers nothing', async () => {
    anchor = null;
    toaster.show('Saved');
    expect(await until(() => toastEl())).to.equal(true);
    await frames(4);
    expect(toaster.region.dataset.anchoredBy).to.equal('viewport');
    const t = toastEl().getBoundingClientRect();
    expect(t.left + t.width / 2, 'centred').to.be.closeTo(innerWidth / 2, 3);
  });

  it('calls onClose once, however the toast goes', async () => {
    const log = [];
    const a = toaster.show('One', {timeout: 60, onClose: () => log.push('timeout')});
    await until(() => log.length === 1, 1000);
    a();
    const b = toaster.show('Two', {onClose: () => log.push('dismissed')});
    b();
    b();
    toaster.show('Three', {undo() {}, onClose: () => log.push('undo')});
    await frames(3);
    toaster.region.shadowRoot.querySelector('.t:not(.out) button').click();
    await sleep(50);
    expect(log).to.deep.equal(['timeout', 'dismissed', 'undo']);
  });

  it('makes the toast buttons 44px targets for a coarse pointer', () => {
    toaster.show('Hi', {undo() {}});
    const sheet = toaster.region.shadowRoot.adoptedStyleSheets.at(-1); // the region's own
    const text = [...sheet.cssRules].map(r => r.cssText).join('\n');
    expect(text).to.match(/pointer: coarse[\s\S]*min-block-size:\s*2\.75rem/);
  });
});

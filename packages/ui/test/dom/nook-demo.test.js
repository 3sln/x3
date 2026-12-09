// The deck's nook demos, driven as a person would (P5.70): the reading app's reader (a book picked) closes every usual
// way, and the bars pad themselves at least as far as the handle reaches, never their own padding plus it.
// Real mouse and keys, Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import nookDemo from '../../../../deck/demos/nook.js';
import nookTouch from '../../../../deck/demos/nook-touch.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const click = (x, y) => executeServerCommand('mouse', {type: 'click', x: Math.round(x), y: Math.round(y)});
install(document);

/** Mount a demo's first panel in a full-window host; `at(el)` is an element's centre on the page (the device is scaled). */
async function mount(demo) {
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:')) localStorage.removeItem(k);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;overflow:auto;background:Canvas';
  document.body.append(host);
  const panels = [];
  demo({property: (n, o = {}) => ({subscribe: fn => { fn(o.defaultValue); return {unsubscribe() {}}; }}), panel: (name, fn) => panels.push(fn)});
  const ac = new AbortController(), c = document.createElement('div');
  host.append(c);
  panels[0](c, ac.signal);
  await frames(4);
  const page = c.querySelector('iframe'), doc = page.contentDocument, win = page.contentWindow;
  page.scrollIntoView({block: 'start'});
  await frames(2);
  const at = (el, dx = 0, dy = 0) => {
    const o = page.getBoundingClientRect(), k = o.width / page.offsetWidth, r = el.getBoundingClientRect();
    return [o.left + (r.left + r.width / 2 + dx) * k, o.top + (r.top + r.height / 2 + dy) * k];
  };
  return {doc, win, at, $: s => doc.querySelector(s), stop() { ac.abort(); host.remove(); }};
}

describe('nook demo: the reader a book opens', function () {
  this.timeout(20000);
  let m;
  afterEach(() => m?.stop());

  it('is a sheet with a grip on the phone, and closes on Escape, a press on the scrim and the grip', async () => {
    m = await mount(nookDemo);
    const reader = m.$('dialog'), read = () => m.$('.rd li button');
    await click(...m.at(read()));
    expect(await until(() => reader.open), 'Read opens the reader').to.equal(true);
    expect(reader.dataset.presentation, 'a bottom sheet on a phone').to.equal('sheet');
    expect(reader.getAttribute('closedby'), 'light dismiss').to.equal('any');
    await sendKeys({press: 'Escape'});
    expect(await until(() => !reader.open), 'Escape').to.equal(true);
    await click(...m.at(read()));
    expect(await until(() => reader.open)).to.equal(true);
    await sleep(400);
    const top = reader.getBoundingClientRect().top;
    await click(...m.at(m.doc.body, 0, -m.win.innerHeight / 2 + Math.max(10, top / 2))); // the scrim above the sheet
    expect(await until(() => !reader.open), 'a press on the scrim').to.equal(true);
    await click(...m.at(read()));
    expect(await until(() => reader.open)).to.equal(true);
    const grip = reader.querySelector('.x3-grip');
    expect(await until(() => grip?.getAttribute('aria-label')), 'a named grip').to.equal(true);
    await sleep(400);
    await click(...m.at(grip));
    expect(await until(() => !reader.open), 'the grip').to.equal(true);
  });
});

describe('nook demo: the bars pad at least as far as the handle reaches', function () {
  this.timeout(20000);
  let m;
  afterEach(() => m?.stop());
  const pad = (el, side) => parseFloat(m.win.getComputedStyle(el)[`padding${side}`]);
  /** The handle's visible circle: centre and radius, in the page's own px. */
  const circle = f => { const r = f.handle.getBoundingClientRect(), s = parseFloat(m.win.getComputedStyle(f.handle, '::before').width); return {x: r.left + r.width / 2, y: r.top + r.height / 2, r: s / 2}; };
  /** Does a box overlap the circle? */
  const under = (b, c) => { const x = Math.max(b.left, Math.min(c.x, b.right)), y = Math.max(b.top, Math.min(c.y, b.bottom)); return Math.hypot(x - c.x, y - c.y) < c.r; };

  it('the inset is the visible radius plus 8 px of air; a roomy bar keeps its padding, a tight one clears the handle', async () => {
    m = await mount(nookTouch);
    const f = m.$('x3ui-nook-frame');
    expect(await until(() => f.handle)).to.equal(true);
    const header = m.$('header'), list = m.$('.list');
    for (const spot of ['top-right', 'right-center', 'top-left']) {
      await f.setPosition(spot);
      await frames(2);
      const c = circle(f), probe = m.doc.createElement('i');
      probe.style.cssText = `position:absolute;inline-size:var(--x3-nook-inset-${spot})`;
      f.append(probe);
      const inset = probe.getBoundingClientRect().width;
      probe.remove();
      expect(inset, `${spot}: the visible radius + 8 px of air`).to.be.closeTo(c.r + 8, 0.5);
      const bar = spot === 'right-center' ? list : header, side = spot.endsWith('left') ? 'Left' : 'Right', other = side === 'Left' ? 'Right' : 'Left';
      expect(pad(bar, side), `${spot}: at least the inset, not the bar's padding plus it`).to.be.closeTo(Math.max(16, inset), 0.5);
      // a roomy bar: its own padding (48px) covers the reach, so nothing changes and it stays symmetric
      const was = bar.style.cssText;
      bar.style.paddingLeft = `max(48px, var(--x3-nook-inset-${spot}, 0px))`;
      bar.style.paddingRight = `max(48px, var(--x3-nook-inset-${spot}, 0px))`;
      expect(pad(bar, side), `${spot}: roomy bar unchanged`).to.equal(48);
      expect(pad(bar, other), `${spot}: and symmetric`).to.equal(48);
      bar.style.cssText = was;
    }
    // the tab bar at the default corner: no tab sits under the visible circle, and a press on each reaches it
    await f.setPosition('bottom-right');
    await frames(2);
    const c = circle(f);
    for (const t of m.doc.querySelectorAll('.tabs > *')) {
      const b = t.getBoundingClientRect();
      expect(under(b, c), `${t.textContent} clear of the handle`).to.equal(false);
      expect(m.doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), `${t.textContent} reachable`).to.equal(t);
    }
  });
});

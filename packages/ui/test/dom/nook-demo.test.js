// The deck's nook demos, driven as a person would (P5.70): the reading app's reader (a book picked) closes every usual
// way, and the bars pad themselves at least as far as the handle reaches, never their own padding plus it.
// Real mouse and keys, Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import nookDemo from '../../../../deck/demos/nook.js';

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

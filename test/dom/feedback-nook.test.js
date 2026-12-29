// The feedback composer opened from the nook is anchored to the nook's handle (P5.79). Chromium and Firefox.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document, {app: 'fbnook'});
installNook(ui);
const made = [];
let fb = null;
afterEach(async () => {
  fb?.dispose(); fb = null;
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3:v1:')) localStorage.removeItem(k);
  await frames(2);
});
function mount() {
  localStorage.setItem('x3:v1:app:fbnook:preferences:nook.hinted', 'true');
  localStorage.setItem('x3:v1:app:fbnook:preferences:nook.view', '"grid"');
  const f = document.createElement('x3-nook-frame');
  f.setAttribute('app', 'fbnook');
  f.setAttribute('always', '');
  f.innerHTML = '<main><p>app</p></main>';
  document.body.append(f);
  made.push(f);
  fb = installFeedback(ui, {submit: async () => {}, capture: false});
  return f;
}
const near = (d, handle) => {
  const r = d.getBoundingClientRect(), h = handle.getBoundingClientRect();
  const gapY = Math.max(h.top - r.bottom, r.top - h.bottom), gapX = Math.max(h.left - r.right, r.left - h.right);
  return Math.max(gapY, gapX) < 24 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
};

describe('@3sln/x3/feedback from the nook', () => {
  it('a quick run from the nook places the composer at its handle, and focus goes back to the handle', async () => {
    const f = mount();
    await frames(2);
    expect(await until(() => f.handle)).to.equal(true);
    await f.runState({name: 'feedback.open'});
    expect(await until(() => fb.surface?.matches(':popover-open'))).to.equal(true);
    const d = fb.surface;
    await until(() => d.style.top);
    await frames(2);
    expect(d.presentation).to.equal('popover');
    expect(near(d, f.handle), `next to the handle: ${JSON.stringify([d.getBoundingClientRect(), f.handle.getBoundingClientRect()])}`).to.equal(true);
    await until(() => document.activeElement === d.querySelector('textarea'));
    await sendKeys({press: 'Escape'});
    expect(await until(() => !d.matches(':popover-open'))).to.equal(true);
    let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    expect(a === f.handle || f.handle.contains(a), 'focus is back on the handle').to.equal(true);
  });

  it('chosen from the nook menu, it opens at the handle', async () => {
    const f = mount();
    await frames(2);
    await f.open('menu');
    const tile = () => f.root.querySelector('x3-popover.menu .groups .tile[data-name="feedback.open"]');
    expect(await until(() => tile())).to.equal(true);
    tile().click();
    expect(await until(() => fb.surface?.matches(':popover-open'))).to.equal(true);
    const d = fb.surface;
    await until(() => d.style.top);
    await frames(2);
    expect(near(d, f.handle)).to.equal(true);
  });

  it('a key with no visible invoker opens it at the top centre', async () => {
    mount();
    await frames(2);
    await ui.commands.invoke('feedback.open', undefined, {source: 'key'});
    expect(await until(() => fb.surface?.matches(':popover-open'))).to.equal(true);
    const r = fb.surface.getBoundingClientRect();
    expect(Math.abs((r.left + r.right) / 2 - innerWidth / 2)).to.be.below(2);
  });
});

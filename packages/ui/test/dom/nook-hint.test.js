// The nook's first-run hint (P5.71): opt-in (`hint` on the frame or install), neutral words, and a tail that points at
// the handle from the side the placement resolved to, at every spot, after a flip, in RTL and in forced colours.
// Chromium and Firefox; nothing here needs real input.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {commandSystem} from './command-system.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const made = [];
afterEach(async () => { for (const d of made.splice(0)) await d(); });

/** A page in an iframe (its own viewport) with a nook frame; `hint` is the install option, `attr` the frame's attribute. */
async function page({w = 390, h = 560, hint, attr, dir = 'ltr', touch = false, app = `h${Math.random().toString(36).slice(2, 7)}`} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${w}px;block-size:${h}px;z-index:99999;background:#fff`;
  fr.srcdoc = `<!doctype html><html dir="${dir}"><body style="margin:0"><main style="block-size:100vh"></main></body></html>`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app, ...(touch ? {input: 'touch'} : {})}), sp = commandSystem(ui);
  const nook = installNook(ui, {commands: sp.commands, preferences: sp.preferences, ...(hint !== undefined ? {hint} : {})});
  const f = doc.createElement('x3ui-nook-frame');
  f.setAttribute('app', app);
  if (attr) f.setAttribute('hint', attr);
  doc.body.append(f);
  made.push(async () => {
    f.remove(); nook.dispose(); fr.remove();
    for (const k of Object.keys(localStorage)) if (k.startsWith(`x3ui:v1:app:${app}:`)) localStorage.removeItem(k);
    await frames(2);
  });
  await frames(3);
  return {fr, doc, win, ui, f, hint: () => f.root.querySelector('.hint')};
}
/** Where the tail's tip is (the outer corner of the turned square) and the side it is on. */
function tail(p) {
  const e = p.hint(), r = e.getBoundingClientRect(), cs = p.win.getComputedStyle(e, '::before'), side = e.dataset.side;
  const x = r.left + (parseFloat(cs.left) || 0), y = r.top + (parseFloat(cs.top) || 0), half = 12 * Math.SQRT2 / 2;
  const tip = {top: {x, y: y + half}, bottom: {x, y: y - half}, left: {x: x + half, y}, right: {x: x - half, y}}[side];
  return {side, tip, r, radius: parseFloat(p.win.getComputedStyle(e).borderTopLeftRadius) || 0};
}
const markOf = p => { const m = p.f.handle.firstChild.getBoundingClientRect(); return {x: m.left + m.width / 2, y: m.top + m.height / 2}; };
/** The tail faces the handle and points at its centre along that edge (clamped clear of the corner radius). */
function aimed(p, label) {
  const {side, tip, r, radius} = tail(p), m = markOf(p), lo = radius + 9;
  const facing = {top: m.y > r.bottom, bottom: m.y < r.top, left: m.x > r.right, right: m.x < r.left}[side];
  expect(facing, `${label}: the tail is on the side facing the handle (${side})`).to.equal(true);
  if (side === 'top' || side === 'bottom') {
    expect(Math.abs(tip.x - Math.max(r.left + lo, Math.min(r.right - lo, m.x))), `${label}: at the handle's centre`).to.be.below(3);
    expect(Math.abs(tip.x - m.x), `${label}: near it`).to.be.below(16);
  } else {
    expect(Math.abs(tip.y - Math.max(r.top + lo, Math.min(r.bottom - lo, m.y))), `${label}: at the handle's centre`).to.be.below(3);
    expect(Math.abs(tip.y - m.y), `${label}: near it`).to.be.below(16);
  }
}

describe('nook first-run hint', () => {
  it('is off by default: no hint appears', async () => {
    const p = await page();
    await sleep(300);
    expect(p.hint()).to.equal(null);
  });

  it('`hint: \'auto\'` shows neutral words; touch adds a side switch named by where it moves to', async () => {
    let p = await page({hint: 'auto'});
    expect(await until(() => p.hint())).to.equal(true);
    expect(p.hint().querySelector('p').textContent).to.equal('Click for the menu and search. Hold Alt for shortcuts.');
    p = await page({hint: 'auto', touch: true});
    expect(await until(() => p.hint())).to.equal(true);
    expect(p.hint().querySelector('p').textContent).to.equal('Tap for the menu and search. Swipe inward for shortcuts.');
    const side = [...p.hint().querySelectorAll('button')].find(b => b.textContent === 'Move to left side');
    expect(side, 'at the bottom right').to.be.ok;
    side.click();
    expect(await until(() => p.f.position === 'bottom-left')).to.equal(true);
    expect(await until(() => side.textContent === 'Move to right side')).to.equal(true);
  });

  it('`{text}` is the app\'s own words; the frame\'s attribute turns it on or off', async () => {
    let p = await page({hint: {text: 'Everything lives in the corner.'}});
    expect(await until(() => p.hint())).to.equal(true);
    expect(p.hint().querySelector('p').textContent).to.equal('Everything lives in the corner.');
    p = await page({attr: 'auto'});
    expect(await until(() => p.hint()), 'the attribute alone').to.equal(true);
    p = await page({hint: 'auto', attr: 'off'});
    await sleep(300);
    expect(p.hint(), 'the attribute wins').to.equal(null);
  });

  for (const dir of ['ltr', 'rtl']) {
    it(`the tail points at the handle at each of the six spots (${dir})`, async () => {
      const p = await page({hint: 'auto', dir, w: 390, h: 560});
      expect(await until(() => p.hint())).to.equal(true);
      for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left-center', 'right-center']) {
        await p.f.setPosition(spot);
        await frames(4);
        expect(await until(() => p.hint()?.dataset.side), spot).to.equal(true);
        aimed(p, `${dir} ${spot}`);
      }
    });
  }

  it('after a flip the tail moves to the side that now faces the handle', async () => {
    const p = await page({hint: 'auto', w: 390, h: 560});
    expect(await until(() => p.hint()?.dataset.side)).to.equal(true);
    await p.f.setPosition('top-right');
    await frames(4);
    expect(p.hint().dataset.side, 'below the handle at the top').to.equal('bottom');
    aimed(p, 'top');
    // a tall card with no room below the handle: placed above, flipped
    p.hint().querySelector('p').style.blockSize = '700px';
    p.fr.style.blockSize = '760px';
    await p.f.setPosition('left-center');
    await frames(6);
    aimed(p, 'side');
  });

  it('in forced colours the tail has the box\'s 1px border on its outer sides, and no shadow filter', async () => {
    const p = await page({hint: 'auto'});
    expect(await until(() => p.hint()?.dataset.side)).to.equal(true);
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await frames(3);
      const box = p.win.getComputedStyle(p.hint()), t = p.win.getComputedStyle(p.hint(), '::before');
      expect(box.borderTopWidth).to.equal('1px');
      expect(p.hint().dataset.side).to.equal('top');
      expect([t.borderTopWidth, t.borderRightWidth, t.borderBottomWidth, t.borderLeftWidth], 'the two outer sides of the turned square').to.deep.equal(['0px', '1px', '1px', '0px']);
      expect(t.borderRightColor).to.equal(box.borderTopColor);
      aimed(p, 'forced colours');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  it('outside forced colours the tail has no border and the shadow is a drop-shadow (so it covers the tail)', async () => {
    const p = await page({hint: 'auto'});
    expect(await until(() => p.hint()?.dataset.side)).to.equal(true);
    const box = p.win.getComputedStyle(p.hint()), t = p.win.getComputedStyle(p.hint(), '::before');
    expect(t.borderRightWidth).to.equal('0px');
    expect(box.boxShadow).to.equal('none');
    expect(box.filter).to.contain('drop-shadow');
    expect(t.backgroundColor).to.equal(box.backgroundColor);
  });
});

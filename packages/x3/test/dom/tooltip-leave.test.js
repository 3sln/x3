// A hover tooltip goes when the pointer does (P5.70): leaving the window (a control at the screen's edge, like the nook's
// handle), a captured pointer (a drag) and a press all hide it. Real mouse in an iframe, Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x: Math.round(x), y: Math.round(y)});

const made = [];
afterEach(async () => { await mouse('move', 600, 500); for (const f of made.splice(0)) f(); });

/** An iframe at the page's top-left with an icon button in its bottom-right corner, half of it outside the frame. */
async function page() {
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;left:0;top:0;border:0;inline-size:300px;block-size:240px;z-index:99999;background:#fff';
  fr.srcdoc = '<!doctype html><body style="margin:0"><button id="b" aria-label="Nook" style="position:fixed;right:-30px;bottom:-30px;width:60px;height:60px"></button>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, ui = install(doc, {app: 'tl'});
  made.push(() => { ui.dispose(); fr.remove(); });
  const tip = () => [...doc.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open'));
  const hover = async () => { await mouse('move', 100, 100); await mouse('move', 290, 230); return until(tip); };
  return {fr, doc, ui, tip, hover, b: doc.getElementById('b')};
}

describe('tooltip: it goes when the pointer does', function () {
  this.timeout(15000);

  it('hides when the pointer leaves the window past the control at its edge', async () => {
    const p = await page();
    expect(await p.hover(), 'hovered').to.equal(true);
    await mouse('move', 340, 290); // out of the frame, beyond its corner: nothing in the frame is under the pointer any more
    expect(await until(() => !p.tip()), 'gone once the pointer left').to.equal(true);
  });

  it('hides when the pointer is captured (a drag) and when the control is pressed', async () => {
    const p = await page();
    expect(await p.hover()).to.equal(true);
    p.b.addEventListener('pointerdown', e => p.b.setPointerCapture(e.pointerId), {once: true});
    await mouse('down', 290, 230);
    expect(await until(() => !p.tip()), 'pressed and captured').to.equal(true);
    await sleep(800);
    expect(p.tip(), 'nothing reopens it while held').to.equal(false);
    await mouse('up', 290, 230);
    // capture alone, without the press that started it
    await mouse('move', 100, 100);
    await sleep(500);
    expect(await p.hover()).to.equal(true);
    p.b.dispatchEvent(new PointerEvent('gotpointercapture', {bubbles: true, composed: true, pointerType: 'mouse'}));
    expect(p.tip(), 'captured').to.equal(false);
  });

  it('an iframe removed while its tooltip is pending: nothing fires, no error', async () => {
    const p = await page(), errors = [];
    const onError = e => errors.push(e.message ?? String(e));
    addEventListener('error', onError);
    try {
      await mouse('move', 100, 100);
      await mouse('move', 290, 230); // the hover timer (550 ms) is pending
      await sleep(100);
      p.fr.remove(); // not disposed: the page is simply gone
      await sleep(900);
      expect(errors, 'no error from the pending show').to.deep.equal([]);
      expect(p.doc.querySelector('x3ui-tooltip'), 'nothing was made').to.equal(null);
    } finally { removeEventListener('error', onError); }
  });

  it('a target removed while its tooltip is pending names nothing', async () => {
    const p = await page();
    await mouse('move', 100, 100);
    await mouse('move', 290, 230);
    await sleep(100);
    p.b.remove();
    await sleep(900);
    expect(p.tip()).to.equal(false);
  });
});

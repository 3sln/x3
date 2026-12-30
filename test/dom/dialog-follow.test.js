// An open dialog follows its window and its content: `auto` turns from a sheet into a dialog and back, the height glides to
// the content's, and a toast keeps off a sheet's buttons. Each page is an iframe, so its window can be resized.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installToast} from '../../src/compositions/toast/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const made = [];
afterEach(() => { for (const f of made.splice(0).reverse()) f(); });

async function page(width, height = 560) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${width}px;block-size:${height}px;z-index:9999;background:#fff`;
  fr.srcdoc = '<!doctype html><body><button id="open">open</button><dialog aria-labelledby="t"><h2 id="t">Entry</h2><div id="body"><input id="f"><div id="fill" style="block-size:100px"></div></div></dialog>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, ui = install(doc), dlg = doc.querySelector('dialog');
  made.push(() => { ui.dispose(); fr.remove(); });
  return {fr, doc, ui, dlg, $: s => doc.querySelector(s), box: () => dlg.getBoundingClientRect(), size: px => { fr.style.inlineSize = `${px}px`; }};
}
/** Open and let the entrance end and the lazy part load. */
const show = async (p, o) => { p.ui.dialog(p.dlg).show(o); await sleep(700); };
const gliding = d => d.getAnimations().filter(a => a.effect.getKeyframes().some(k => 'blockSize' in k));

describe('an open dialog follows its window', () => {
  it('auto: a sheet becomes a centred dialog and back, keeping focus, scroll and text', async () => {
    const p = await page(390);
    await show(p);
    expect(p.dlg.dataset.presentation).to.equal('sheet');
    p.$('#fill').style.blockSize = '2000px';
    await sleep(400);
    p.$('#f').value = 'typed';
    p.$('#f').focus();
    p.dlg.scrollTop = 40;
    p.size(1000);
    expect(await until(() => p.dlg.dataset.presentation === 'dialog')).to.equal(true);
    await sleep(50);
    expect(p.box().width).to.be.at.most(513);
    expect(p.box().left + p.box().width / 2).to.be.closeTo(500, 12);
    expect(p.doc.activeElement).to.equal(p.$('#f'));
    expect(p.$('#f').value).to.equal('typed');
    expect(p.dlg.scrollTop).to.be.closeTo(40, 1);
    expect(p.dlg.ownerDocument.defaultView.getComputedStyle(p.$('.x3-grip')).display).to.equal('none');
    p.size(390);
    expect(await until(() => p.dlg.dataset.presentation === 'sheet')).to.equal(true);
    expect(p.box().bottom).to.be.closeTo(560, 1);
    expect(p.doc.querySelectorAll('.x3-grip').length).to.equal(1);
  });

  it('one that opened as a centred dialog gets a grip that closes it; a fixed presentation does not follow', async () => {
    const p = await page(1000);
    await show(p);
    p.size(390);
    expect(await until(() => p.$('.x3-grip'))).to.equal(true);
    await new Promise(r => setTimeout(r, 150)); // its code is loaded
    p.$('.x3-grip').click();
    expect(p.dlg.open).to.equal(false);
    await sleep(300);
    p.size(1000);
    await show(p, {presentation: 'dialog'});
    p.size(390);
    await sleep(100);
    expect(p.dlg.dataset.presentation).to.equal('dialog');
  });
});

describe('a dialog glides to its content’s height', () => {
  it('a sheet keeps its bottom edge, a dialog its centre; a change on the way goes on from where it is', async () => {
    for (const [w, presentation] of [[390, 'sheet'], [1000, 'dialog']]) {
      const p = await page(w);
      await show(p);
      expect(p.dlg.dataset.presentation).to.equal(presentation);
      const a = p.box(), mid = a.top + a.height / 2;
      p.$('#fill').style.blockSize = '300px';
      expect(await until(() => gliding(p.dlg).length), 'it glides').to.equal(true);
      const [m] = gliding(p.dlg);
      m.pause();
      m.currentTime = m.effect.getTiming().duration * 0.3;
      const b = p.box();
      expect(b.height).to.be.within(a.height + 1, a.height + 199);
      if (presentation === 'sheet') expect(b.bottom).to.be.closeTo(a.bottom, 1); else expect(b.top + b.height / 2).to.be.closeTo(mid, 1);
      p.$('#fill').style.blockSize = '20px';
      expect(await until(() => gliding(p.dlg)[0] && gliding(p.dlg)[0] !== m)).to.equal(true);
      expect(parseFloat(gliding(p.dlg)[0].effect.getKeyframes()[0].blockSize), 'from the height on screen').to.be.closeTo(b.height, 1);
      expect(await until(() => !gliding(p.dlg).length)).to.equal(true);
      expect(p.box().height).to.be.closeTo(a.height - 80, 1);
    }
  });

  it('a narrower window or a flex dialog changes at once', async () => {
    const p = await page(390);
    p.$('#fill').textContent = 'words that wrap '.repeat(30);
    p.$('#fill').style.blockSize = 'auto';
    await show(p);
    p.size(320);
    await sleep(60);
    expect(gliding(p.dlg).length).to.equal(0);
    p.dlg.style.display = 'flex';
    p.dlg.style.flexDirection = 'column';
    await sleep(60);
    p.$('#fill').textContent = 'short';
    await sleep(60);
    expect(gliding(p.dlg).length).to.equal(0);
  });
});

it('a toast over a sheet is at the top, clear of its buttons; over a centred dialog and after it, at the bottom', async () => {
  const p = await page(390), t = installToast(p.ui);
  made.push(() => t.dispose());
  await show(p);
  t.show('Deleted', {timeout: 0, undo() {}});
  const el = () => t.region?.shadowRoot.querySelector('.t');
  expect(await until(el)).to.equal(true);
  await sleep(300);
  expect(el().getBoundingClientRect().top).to.be.within(8, 24);
  p.dlg.close();
  expect(await until(() => el().getBoundingClientRect().bottom > 500)).to.equal(true);
});

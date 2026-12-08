// The deck's device frame (deck/demos/device.js): a page at a real device size, whole and never cropped, scaled
// uniformly to its pane, with presets, rotate and a full-size overlay.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {deviceFrame} from '../../../../deck/demos/device.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

describe('device frame', () => {
  let host, ac;
  const mount = async (width, opts = {}) => {
    host = document.body.appendChild(document.createElement('div'));
    host.style.cssText = `width:${width}px;margin:0`;
    ac = new AbortController();
    const parts = deviceFrame(host, ac.signal, {title: 'A test device', ...opts});
    host.append(parts.bar, parts.stage);
    parts.stage.layout();
    await frames(3);
    return parts;
  };
  afterEach(() => { ac?.abort(); host?.remove(); });
  const button = (text) => [...host.querySelectorAll('button')].find(b => b.textContent === text || b.textContent.startsWith(text));

  it('shows the whole device at its real size, 390 x 844, with the page seeing true CSS pixels', async () => {
    const {frame, stage} = await mount(600);
    expect([frame.contentWindow.innerWidth, frame.contentWindow.innerHeight]).to.deep.equal([390, 844]);
    expect(stage.scale()).to.be.at.most(1);
    expect(frame.style.transform).to.equal('');
  });

  it('keeps the aspect ratio and crops nothing when the pane is narrower than the device', async () => {
    const {frame, stage} = await mount(250);
    const r = frame.getBoundingClientRect(), s = stage.getBoundingClientRect();
    expect(r.width / r.height, 'aspect ratio').to.be.closeTo(390 / 844, 0.01);
    expect(r.width, 'scaled to the pane').to.be.below(250);
    expect(r.left >= s.left - 0.5 && r.right <= s.right + 0.5 && r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5, 'inside the stage: not cropped').to.equal(true);
    expect(s.right, 'inside the pane').to.be.at.most(host.getBoundingClientRect().right + 0.5);
    expect([frame.contentWindow.innerWidth, frame.contentWindow.innerHeight], 'the page still sees the whole device').to.deep.equal([390, 844]);
    expect(host.textContent).to.contain('% of real size');
  });

  it('hit-tests through the scale: a click on the scaled device reaches the page where the pixels are', async () => {
    const {frame} = await mount(250);
    const d = frame.contentDocument;
    d.body.innerHTML = '<button id="b" style="position:absolute;left:100px;top:300px;width:100px;height:60px">x</button>';
    const r = frame.getBoundingClientRect(), k = r.width / frame.offsetWidth;
    const b = d.getElementById('b').getBoundingClientRect();
    expect(b.left, 'the page measures in its own pixels').to.equal(100);
    const x = r.left + (b.left + b.width / 2) * k, y = r.top + (b.top + b.height / 2) * k;
    expect(document.elementFromPoint(x, y), 'the outer hit is the frame').to.equal(frame);
    expect(d.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)).to.equal(d.getElementById('b'));
  });

  it('has presets, rotate and Open full size; a preset or rotate changes the page\'s size without reloading it', async () => {
    const {frame} = await mount(600);
    const doc = frame.contentDocument;
    doc.body.dataset.kept = 'yes';
    const [a, b, c] = ['320', '390', '430'].map(button);
    expect([a, b, c].map(x => x.getAttribute('aria-pressed'))).to.deep.equal(['false', 'true', 'false']);
    a.click();
    await frames(3);
    expect([frame.contentWindow.innerWidth, frame.contentWindow.innerHeight]).to.deep.equal([320, 640]);
    c.click();
    await frames(3);
    expect([frame.contentWindow.innerWidth, frame.contentWindow.innerHeight]).to.deep.equal([430, 932]);
    b.click();
    button('Rotate').click();
    await frames(3);
    expect([frame.contentWindow.innerWidth, frame.contentWindow.innerHeight], 'landscape').to.deep.equal([844, 390]);
    const r = frame.getBoundingClientRect();
    expect(r.width / r.height).to.be.closeTo(844 / 390, 0.01);
    expect(frame.contentDocument.body.dataset.kept, 'the same document').to.equal('yes');
    for (const x of [a, b, c, button('Rotate'), button('Open full size')]) expect(x.getBoundingClientRect().height, x.textContent).to.be.at.least(43.5);
  });

  it('Open full size shows the device at 1:1 over the window without reloading it; Escape (or Close) returns', async () => {
    const {frame, stage} = await mount(250);
    const doc = frame.contentDocument;
    doc.body.dataset.kept = 'yes';
    const small = frame.getBoundingClientRect().width;
    button('Open full size').click();
    await frames(3);
    expect(stage.isFull()).to.equal(true);
    const r = frame.getBoundingClientRect(), veil = frame.parentElement.parentElement.getBoundingClientRect();
    expect(r.width, 'real scale').to.be.closeTo(390, 0.5);
    expect(veil.width, 'the overlay is as wide as the window').to.be.closeTo(document.documentElement.clientWidth, 1);
    expect(veil.height).to.be.closeTo(innerHeight, 1);
    expect(frame.contentDocument.body.dataset.kept, 'the page keeps its state').to.equal('yes');
    expect(button('Close').hidden).to.equal(false);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !stage.isFull()), 'Escape closes it').to.equal(true);
    await frames(3);
    expect(frame.getBoundingClientRect().width).to.be.closeTo(small, 0.5);
    expect(frame.contentDocument.body.dataset.kept).to.equal('yes');
    button('Open full size').click();
    await frames(2);
    button('Close').click();
    await frames(2);
    expect(stage.isFull(), 'the Close button closes it').to.equal(false);
  });
});

// The deck's phone demo apps (P5.89) pad their edge bars with the emulated safe area (core's `--x3-inset-*`, set by the
// device frame): the top bar's content sits below the top inset, the tab bar's content above the bottom inset, the
// content clear of the side insets in landscape, and each bar's background still runs to its edge.
import {expect} from 'chai';
import reading from '../../../../deck/demos/nook.js';
import audiobook from '../../../../deck/demos/nook-touch.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

// [demo, the top bar, its content, the bottom bar, its content]
const APPS = [
  ['reading app', reading, '.appbar', '.appbar', '.tabbar', '.tabbar > *'],
  ['audiobook app', audiobook, 'header', 'header', '.tabs', '.tabs > *'],
];

describe('phone demos respect the emulated safe area', () => {
  let host, ac;
  afterEach(() => { ac?.abort(); host?.remove(); });
  for (const [name, demo, top, topContent, bottom, bottomContent] of APPS) {
    it(`${name}: bars pad with the insets in portrait and landscape, backgrounds to the edge`, async () => {
      host = document.body.appendChild(document.createElement('div'));
      host.style.cssText = 'width:600px';
      ac = new AbortController();
      let panel;
      demo({panel: (_title, fn) => { panel = fn; }});
      panel(host, ac.signal);
      const frame = host.querySelector('iframe'), doc = frame.contentDocument, win = frame.contentWindow;
      const rect = s => doc.querySelector(s).getBoundingClientRect();
      const bar = (sel, contentSel) => { // the content's own box: text of the top bar, the tabs' buttons
        const els = [...doc.querySelectorAll(contentSel)], b = doc.querySelector(sel).getBoundingClientRect();
        const box = els.map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
        return {b, top: Math.min(...box.map(r => r.top)), bottom: Math.max(...box.map(r => r.bottom)), left: Math.min(...box.map(r => r.left)), right: Math.max(...box.map(r => r.right))};
      };
      const read = prop => parseFloat(win.getComputedStyle(doc.documentElement).getPropertyValue(prop));
      await until(() => doc.querySelector(top) && read('--x3-inset-top') === 47);
      await frames(2);
      const [W, H] = [win.innerWidth, win.innerHeight];

      // portrait: top 47, bottom 34
      let t = bar(top, topContent), b = bar(bottom, bottomContent);
      expect(read('--x3-inset-top'), 'the emulated top inset').to.equal(47);
      expect(read('--x3-inset-bottom'), 'the emulated bottom inset').to.equal(34);
      expect(t.b.top, 'the top bar runs to the top edge').to.equal(0);
      expect(t.top, 'the top bar content sits below the top inset').to.be.at.least(47);
      expect(b.b.bottom, 'the tab bar runs to the bottom edge').to.be.closeTo(H, 0.5);
      expect(b.bottom, 'the tab bar content sits above the bottom inset').to.be.at.most(H - 34 + 0.5);
      expect(b.b.height, 'the tab bar grew by the inset').to.be.above(34 + 40);

      // landscape: sides 47, bottom 21
      host.querySelectorAll('button').forEach(x => { if (x.textContent === 'Rotate') x.click(); });
      await until(() => read('--x3-inset-left') === 47);
      await frames(3);
      expect([win.innerWidth, win.innerHeight], 'rotated').to.deep.equal([H, W]);
      t = bar(top, topContent); b = bar(bottom, bottomContent);
      expect(read('--x3-inset-bottom')).to.equal(21);
      expect(b.bottom, 'landscape: the tab bar content above the bottom inset').to.be.at.most(win.innerHeight - 21 + 0.5);
      expect(b.left, 'landscape: the tab bar content clear of the left inset').to.be.at.least(47);
      expect(b.right, 'landscape: and the right').to.be.at.most(win.innerWidth - 47 + 0.5);
      expect(t.left, 'landscape: the top bar content clear of the left inset').to.be.at.least(47);
      expect(t.b.left, 'its background still runs to the edge').to.equal(0);
      expect(rect(bottom).right, 'the tab bar background runs to the right edge').to.be.closeTo(win.innerWidth, 0.5);
    });
  }
});

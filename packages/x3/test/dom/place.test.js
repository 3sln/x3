import {expect} from 'chai';
import {place} from '../../src/core/place.js';

const frames = (n = 4) => new Promise(res => { let i = 0; const f = () => (++i >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
const cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); });
const mount = (el, parent = document.body) => { parent.append(el); cleanups.push(() => el.remove()); return el; };

function box(css, parent) {
  const el = document.createElement('div');
  el.style.cssText = css;
  return mount(el, parent);
}
const anchorAt = (left, top, w = 80, h = 30, parent) => box(`position:fixed;left:${left}px;top:${top}px;width:${w}px;height:${h}px`, parent);
function pop({w = 150, h = 200, css = '', parent} = {}) {
  const el = document.createElement('div');
  el.setAttribute('popover', 'manual');
  el.style.cssText = `width:${w}px;height:${h}px;padding:0;border:0;${css}`;
  mount(el, parent);
  el.showPopover();
  cleanups.push(() => { try { el.hidePopover(); } catch {} });
  return el;
}
const rect = el => el.getBoundingClientRect();

describe('ui.place', () => {
  it('overrides the UA popover centring and lands below the anchor', () => {
    const a = anchorAt(100, 100), p = pop();
    const r = place(p, a);
    expect(r.side).to.equal('bottom');
    expect(rect(p).left).to.be.closeTo(100, 1);
    expect(rect(p).top).to.be.closeTo(136, 1);
  });

  it('flips above near the bottom edge and shifts in near the right edge', () => {
    const a = anchorAt(innerWidth - 20, innerHeight - 40, 20, 30), p = pop();
    const r = place(p, a);
    expect(r.side).to.equal('top');
    expect(r.flipped).to.equal(true);
    expect(rect(p).bottom).to.be.at.most(rect(a).top);
    expect(rect(p).right).to.be.at.most(innerWidth - 8 + 1);
  });

  it('never overlaps the anchor and stays inside the viewport at every edge (15 spots)', () => {
    const spots = [0, 0.5, 1].flatMap(fx => [0, 0.25, 0.5, 0.75, 1].map(fy => [fx, fy]));
    for (const [fx, fy] of spots) {
      const a = anchorAt((innerWidth - 40) * fx, (innerHeight - 30) * fy, 40, 30), p = pop({w: 180, h: 160});
      place(p, a);
      const pr = rect(p), ar = rect(a);
      expect(pr.left, `${fx},${fy} left`).to.be.at.least(7);
      expect(pr.top, `${fx},${fy} top`).to.be.at.least(7);
      expect(pr.right, `${fx},${fy} right`).to.be.at.most(innerWidth - 7);
      expect(pr.bottom, `${fx},${fy} bottom`).to.be.at.most(innerHeight - 7);
      const overlap = pr.left < ar.right && pr.right > ar.left && pr.top < ar.bottom && pr.bottom > ar.top;
      expect(overlap, `${fx},${fy} overlaps anchor`).to.equal(false);
      p.hidePopover(); p.remove(); a.remove();
    }
  });

  it('caps size with custom properties and never writes inline max-size, so a CSS max still applies (B6)', () => {
    const css = document.createElement('style');
    css.textContent = '.capped{max-inline-size:min(20rem,var(--x3-place-max-inline,100vw))}';
    mount(css, document.head);
    const a = anchorAt(20, 40), p = pop({w: 900, h: 40});
    p.className = 'capped';
    place(p, a);
    expect(p.style.maxInlineSize).to.equal('');
    expect(p.style.maxWidth).to.equal('');
    expect(p.style.getPropertyValue('--x3-place-max-inline')).to.match(/^\d/);
    expect(rect(p).width).to.be.at.most(320 + 1);
  });

  it('caps block size and publishes it when there is no room either side', () => {
    const a = anchorAt(100, 100), p = pop({h: innerHeight * 2, css: 'max-block-size:var(--x3-place-max-block,none);overflow:auto'});
    place(p, a);
    expect(rect(p).bottom).to.be.at.most(innerHeight - 7);
    expect(rect(p).top).to.be.at.least(7);
  });

  it('measures after capping, so wrapped text does not push it off-screen', () => {
    const a = anchorAt(innerWidth - 120, 100, 100, 30);
    const p = pop({w: 600, h: 1, css: 'height:auto;max-inline-size:var(--x3-place-max-inline,100vw);overflow-wrap:anywhere;'});
    p.textContent = 'x'.repeat(2000);
    place(p, a, {placement: 'left-start'});
    const pr = rect(p);
    expect(pr.left).to.be.at.least(7);
    expect(pr.right).to.be.at.most(innerWidth - 7);
    expect(pr.bottom).to.be.at.most(innerHeight + 1);
  });

  it('returns null and does not throw for a missing, detached or non-finite anchor (B8)', () => {
    const p = pop();
    expect(place(p, null)).to.equal(null);
    const detached = document.createElement('div');
    expect(place(p, detached)).to.equal(null);
    expect(place(p, {x: NaN, y: 4})).to.equal(null);
    p.hidePopover(); p.remove();
    expect(place(p, anchorAt(1, 1))).to.equal(null);
  });

  it('places against a point (context menu), flipping at the corner', () => {
    const p = pop({w: 160, h: 120});
    const r = place(p, {x: innerWidth - 4, y: innerHeight - 4}, {placement: 'bottom-start', offset: 0});
    expect(r.side).to.equal('top');
    expect(rect(p).right).to.be.at.most(innerWidth - 7);
    expect(rect(p).bottom).to.be.at.most(innerHeight - 4 + 1);
  });

  it('aligns logically in RTL: bottom-start hugs the anchor right edge', () => {
    const host = box('position:fixed;inset:0;direction:rtl');
    const a = anchorAt(300, 100, 80, 30, host);
    a.style.position = 'absolute';
    const p = pop({w: 150, h: 50, parent: host});
    p.style.direction = 'ltr'; // the anchor decides direction, not the popover
    place(p, a, {placement: 'bottom-start'});
    expect(rect(p).right).to.be.closeTo(rect(a).right, 1);
    place(p, a, {placement: 'bottom-end'});
    expect(rect(p).left).to.be.closeTo(rect(a).left, 1);
  });

  it('logical sides: end opens to the left in RTL, right in LTR', () => {
    const ltr = anchorAt(300, 200), p = pop({w: 100, h: 50});
    expect(place(p, ltr, {placement: 'end-start'}).side).to.equal('right');
    const host = box('position:fixed;inset:0;direction:rtl');
    const rtl = anchorAt(300, 200, 80, 30, host);
    rtl.style.position = 'absolute';
    expect(place(p, rtl, {placement: 'end-start'}).side).to.equal('left');
  });

  describe('visual viewport', () => {
    function fakeVV(init) {
      const vv = Object.assign(new EventTarget(), {offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight, scale: 1}, init);
      const own = Object.getOwnPropertyDescriptor(window, 'visualViewport');
      Object.defineProperty(window, 'visualViewport', {value: vv, configurable: true});
      cleanups.push(() => (own ? Object.defineProperty(window, 'visualViewport', own) : delete window.visualViewport));
      return vv;
    }

    it('places inside the visible rect when pinch-zoomed (offset origin)', () => {
      fakeVV({offsetLeft: 300, offsetTop: 200, width: 300, height: 250, scale: 2});
      const a = anchorAt(310, 210, 40, 20), p = pop({w: 200, h: 100});
      place(p, a);
      const pr = rect(p);
      expect(pr.left).to.be.at.least(300 + 7);
      expect(pr.right).to.be.at.most(600 - 7);
      expect(pr.top).to.be.at.least(200 + 7);
    });

    it('flips when the on-screen keyboard shrinks the visual viewport, and again when it closes', async () => {
      const vv = fakeVV({});
      const a = anchorAt(100, 200, 80, 30), p = pop({w: 150, h: 180});
      const stop = place.track(p, a);
      cleanups.push(stop);
      expect(rect(p).top).to.be.at.least(rect(a).bottom);
      vv.height = innerHeight - 300; // keyboard up
      vv.dispatchEvent(new Event('resize'));
      await frames();
      expect(rect(p).bottom).to.be.at.most(rect(a).top + 1);
      expect(rect(p).bottom).to.be.at.most(vv.height);
      vv.height = innerHeight;
      vv.dispatchEvent(new Event('resize'));
      await frames();
      expect(rect(p).top).to.be.at.least(rect(a).bottom);
    });
  });

  describe('track', () => {
    it('repositions when a scrolling ancestor scrolls, and closes once the anchor is clipped out (B7)', async () => {
      const sc = box('position:fixed;left:50px;top:50px;width:300px;height:200px;overflow:auto');
      const a = box('margin-top:20px;width:80px;height:30px;', sc);
      box('height:1000px', sc);
      const p = pop({w: 100, h: 60});
      const stop = place.track(p, a);
      cleanups.push(stop);
      const y0 = rect(p).top;
      sc.scrollTop = 10;
      await frames();
      expect(rect(p).top).to.be.closeTo(y0 - 10, 1);
      expect(p.matches(':popover-open')).to.equal(true);
      sc.scrollTop = 600; // anchor scrolled far out of the container
      await frames();
      expect(p.matches(':popover-open')).to.equal(false);
    });

    it('a position:fixed anchor is not clipped by an overflow:hidden ancestor it escapes', async () => {
      const wrap = box('position:absolute;left:0;top:0;width:100px;height:40px;overflow:hidden');
      const a = anchorAt(300, 200, 80, 30, wrap); // fixed: outside the wrapper's box, still visible
      expect(place.anchorVisible(window, a), 'fixed escapes overflow').to.equal(true);
      const p = pop({w: 100, h: 60});
      cleanups.push(place.track(p, a));
      await frames();
      expect(p.matches(':popover-open'), 'stays open').to.equal(true);
    });

    it('a transformed ancestor is the fixed anchor\'s containing block, so it clips again', () => {
      const wrap = box('position:absolute;left:0;top:0;width:100px;height:40px;overflow:hidden;transform:translateX(0)');
      const a = anchorAt(300, 200, 80, 30, wrap);
      expect(place.anchorVisible(window, a)).to.equal(false);
    });

    it('an absolute anchor escapes overflow below its positioned ancestor, not above it', () => {
      const clip = box('position:absolute;left:0;top:0;width:100px;height:40px;overflow:hidden'); // not its containing block
      const cb = box('position:fixed;left:200px;top:200px;width:200px;height:200px', document.body);
      clip.append(cb); // clip > cb(fixed) > a(absolute inside cb)
      const a = box('position:absolute;left:20px;top:20px;width:40px;height:20px', cb);
      expect(place.anchorVisible(window, a)).to.equal(true);
      const inner = box('position:relative;width:20px;height:20px;overflow:hidden', cb);
      const a2 = box('position:absolute;left:50px;top:0;width:40px;height:20px', inner);
      expect(place.anchorVisible(window, a2), 'its containing block clips it').to.equal(false);
    });

    it('also tracks scrolling inside a shadow root', async () => {
      const host = box('position:fixed;left:50px;top:50px;width:300px;height:200px;');
      const root = host.attachShadow({mode: 'open'});
      root.innerHTML = '<div id="sc" style="width:300px;height:200px;overflow:auto"><div id="a" style="margin-top:20px;width:80px;height:30px"></div><div style="height:1000px"></div></div>';
      const sc = root.getElementById('sc'), a = root.getElementById('a');
      const p = pop({w: 100, h: 60});
      cleanups.push(place.track(p, a));
      const y0 = rect(p).top;
      sc.scrollTop = 10;
      await frames();
      expect(rect(p).top).to.be.closeTo(y0 - 10, 1);
      sc.scrollTop = 600;
      await frames();
      expect(p.matches(':popover-open')).to.equal(false);
    });

    it('closes when the anchor is removed, hidden, or collapses', async () => {
      for (const kill of [a => a.remove(), a => (a.style.display = 'none')]) {
        const a = anchorAt(100, 100), p = pop();
        cleanups.push(place.track(p, a));
        kill(a);
        window.dispatchEvent(new Event('resize'));
        await frames();
        expect(p.matches(':popover-open')).to.equal(false);
      }
    });

    it('uses onClose instead of hiding when given', async () => {
      const a = anchorAt(100, 100), p = pop();
      let closed = 0;
      cleanups.push(place.track(p, a, {onClose: () => closed++}));
      a.remove();
      window.dispatchEvent(new Event('resize'));
      await frames();
      expect(closed).to.be.greaterThan(0);
      expect(p.matches(':popover-open')).to.equal(true);
    });

    it('a reposition pending when the disposer runs never fires and never throws (B8 rAF race)', async () => {
      const a = anchorAt(100, 100), p = pop();
      const seen = [];
      const errors = [];
      const onerror = e => errors.push(e);
      window.addEventListener('error', onerror);
      const stop = place.track(p, a, {onPlace: r => seen.push(r)});
      const before = seen.length;
      window.dispatchEvent(new Event('resize')); // schedules a frame
      stop();
      p.hidePopover();
      a.remove();
      await frames(5);
      window.removeEventListener('error', onerror);
      expect(seen.length).to.equal(before);
      expect(errors).to.have.length(0);
    });

    it('stops listening after the disposer: no more calls on scroll, resize or visual viewport events', async () => {
      const a = anchorAt(100, 100), p = pop();
      let n = 0;
      const stop = place.track(p, a, {onPlace: () => n++});
      stop();
      const n0 = n;
      window.dispatchEvent(new Event('resize'));
      a.style.width = '200px';
      document.dispatchEvent(new Event('scroll'));
      await frames();
      expect(n).to.equal(n0);
    });

    it('follows the anchor when it resizes (ResizeObserver), without any scroll or resize event', async () => {
      const a = anchorAt(100, 100, 80, 30), p = pop({w: 150, h: 50});
      cleanups.push(place.track(p, a, {placement: 'bottom-end'}));
      const x0 = rect(p).left;
      a.style.width = '200px';
      await frames();
      expect(rect(p).left).to.be.closeTo(x0 + 120, 1);
    });

    it('flips when its own content grows past the room below', async () => {
      const a = anchorAt(100, innerHeight - 200, 80, 30);
      const p = pop({w: 150, h: 50});
      cleanups.push(place.track(p, a));
      expect(rect(p).top).to.be.at.least(rect(a).bottom);
      p.style.height = '260px';
      await frames();
      expect(rect(p).bottom).to.be.at.most(rect(a).top + 1);
    });

    it('accepts an anchor getter and a point anchor', async () => {
      const p = pop({w: 100, h: 40});
      let pt = {x: 200, y: 200};
      cleanups.push(place.track(p, () => pt, {offset: 0}));
      expect(rect(p).left).to.be.closeTo(200, 1);
      pt = {x: 300, y: 250};
      window.dispatchEvent(new Event('resize'));
      await frames();
      expect(rect(p).left).to.be.closeTo(300, 1);
      expect(rect(p).top).to.be.closeTo(250, 1);
    });

    it('does nothing after the element itself is removed', async () => {
      const a = anchorAt(100, 100), p = pop();
      let n = 0;
      cleanups.push(place.track(p, a, {onPlace: () => n++}));
      p.hidePopover(); p.remove();
      const n0 = n;
      window.dispatchEvent(new Event('resize'));
      await frames();
      expect(n).to.equal(n0);
    });
  });
});

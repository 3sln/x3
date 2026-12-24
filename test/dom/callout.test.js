// Callouts (`ui.place` with `arrow`, core/callout.js): one SVG surface draws the box and its arrow; the arrow's tip lands on the
// aim less the gap; it follows its target; RTL, 200% text, zoom and forced colours; the arrowed tooltip. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {place} from '../../src/core/place.js';
import '../../src/core/callout.js';
import {expectAimed, shapeOf} from './callout-helpers.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 4) => new Promise(res => { let i = 0; const f = () => (++i >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const cleanups = [];
afterEach(async () => {
  while (cleanups.length) cleanups.pop()();
  document.documentElement.removeAttribute('dir');
  try { await executeServerCommand('media', {forcedColors: 'none'}); } catch { /* not available */ }
});
const mount = el => { document.body.append(el); cleanups.push(() => el.remove()); return el; };
const target = (left, top, w = 24, h = 24) => {
  const el = document.createElement('button');
  el.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${w}px;height:${h}px;padding:0;border:0`;
  return mount(el);
};
function callout(text = 'A callout with a short line.', css = '') {
  const el = document.createElement('div');
  el.setAttribute('popover', 'manual');
  el.style.cssText = `padding:8px 12px;border:0;border-radius:12px;max-inline-size:14rem;overflow:visible;background:none;font:16px/1.4 sans-serif;--x3-arrow-bg:#222;color:#fff;${css}`;
  el.append(Object.assign(document.createElement('p'), {textContent: text, style: 'margin:0'}));
  mount(el);
  el.showPopover();
  cleanups.push(() => { try { el.hidePopover(); } catch { /* gone */ } });
  return el;
}
const mid = el => { const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };

describe('callout: ui.place with arrow', () => {
  it('at every side and alignment the arrow lands on the target (tip on the aim less the gap) and its base is on the edge, clear of the corners', () => {
    const t = target(innerWidth / 2 - 12, innerHeight / 2 - 12);
    for (const side of ['top', 'bottom', 'left', 'right']) for (const align of ['start', 'center', 'end']) {
      const c = callout();
      const r = place(c, t, {placement: `${side}-${align}`, arrow: {size: 8, gap: 4}});
      expect(r.side, `${side}-${align}`).to.equal(side);
      expect(r.arrow.lean, `${side}-${align}: straight`).to.be.below(0.01);
      expectAimed(c, t.getBoundingClientRect(), mid(t), 4, `${side}-${align}`);
      c.hidePopover(); c.remove();
    }
  });

  it('the surface is the first child, aria-hidden, takes no presses, one path; the box draws nothing itself', () => {
    const t = target(200, 200), c = callout();
    place(c, t, {placement: 'bottom', arrow: true});
    const s = shapeOf(c);
    expect(c.firstChild).to.equal(s.svg);
    expect(s.svg.getAttribute('aria-hidden')).to.equal('true');
    expect(getComputedStyle(s.svg).pointerEvents).to.equal('none');
    expect(s.d.match(/M/g).length).to.equal(1);
    expect(c.dataset.x3Arrow).to.equal('bottom');
    expect(getComputedStyle(s.svg.firstChild).fill).to.equal('rgb(34, 34, 34)');
    // a press in the arrow's area goes to what is under it, never to the callout
    const [a, b] = s.base, x = (a.x + b.x + s.tip.x) / 3, y = (a.y + b.y + s.tip.y) / 3, hit = document.elementFromPoint(x, y);
    expect(hit === c || c.contains(hit), 'the arrow takes no press').to.equal(false);
  });

  it('near each viewport edge and corner the box stays on screen and the arrow leans to reach the aim', () => {
    const W = innerWidth, H = innerHeight;
    for (const [label, l, tp, placement] of [['top-left', 0, 0, 'bottom-start'], ['top-right', W - 22, 0, 'bottom-end'], ['bottom-left', 0, H - 22, 'top-start'],
      ['bottom-right', W - 22, H - 22, 'top-end'], ['left', 0, H / 2, 'right'], ['right', W - 22, H / 2, 'left']]) {
      const t = target(l, tp, 22, 22), c = callout();
      place(c, t, {placement, arrow: true});
      const r = c.getBoundingClientRect();
      expect(r.left >= 7.5 && r.top >= 7.5 && r.right <= W - 7.5 && r.bottom <= H - 7.5, `${label}: on screen`).to.equal(true);
      expectAimed(c, t.getBoundingClientRect(), mid(t), 4, label);
      c.hidePopover(); c.remove(); t.remove();
    }
  });

  it('keeps inside an emulated safe area (--x3-inset-*) and still aims', () => {
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries({left: 12, right: 20, top: 47, bottom: 34})) root.setProperty(`--x3-inset-${k}`, `${v}px`);
    cleanups.push(() => { for (const k of ['left', 'right', 'top', 'bottom']) root.removeProperty(`--x3-inset-${k}`); });
    const ui = install(document, {app: 'callout-safe', tooltips: false});
    cleanups.push(() => ui.dispose());
    const t = target(12, 47, 22, 22), c = callout();
    place(c, t, {placement: 'bottom-start', arrow: true});
    const r = c.getBoundingClientRect();
    expect(r.left, 'clear of the left inset').to.be.at.least(12 + 8 - 0.5);
    expect(r.top, 'below the top inset').to.be.at.least(47 + 8 - 0.5);
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'safe');
  });

  it('a custom aim inside the target', () => {
    const t = target(100, 200, 300, 40), c = callout(), aim = {x: 350, y: 220};
    place(c, t, {placement: 'bottom-start', arrow: {aim}});
    expectAimed(c, t.getBoundingClientRect(), aim, 4, 'aim');
    expect(shapeOf(c).tip.x).to.be.closeTo(350, 1);
  });

  it('logical sides in right-to-left text', () => {
    document.documentElement.dir = 'rtl';
    const t = target(300, 200), c = callout();
    expect(place(c, t, {placement: 'inline-end', arrow: true}).side).to.equal('left');
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'rtl inline-end');
    expect(place(c, t, {placement: 'inline-start', arrow: true}).side).to.equal('right');
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'rtl inline-start');
  });

  it('200% text: the bigger box still aims true', () => {
    const t = target(300, 300), c = callout('A callout whose text is twice the size, so it wraps.', 'font-size:32px');
    place(c, t, {placement: 'top', arrow: true});
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, '200%');
  });

  it('zoomed content (CSS zoom on the page) still aims true', () => {
    const wrap = mount(Object.assign(document.createElement('div'), {style: 'zoom:1.5'}));
    const t = document.createElement('button');
    t.style.cssText = 'position:fixed;left:200px;top:150px;width:24px;height:24px;padding:0;border:0';
    wrap.append(t);
    const c = callout();
    place(c, t, {placement: 'bottom', arrow: true});
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'zoom');
  });

  it('follows its target on scroll and resize (track)', async () => {
    const sc = mount(Object.assign(document.createElement('div'), {style: 'position:fixed;left:0;top:0;width:400px;height:300px;overflow:auto'}));
    sc.innerHTML = '<div style="height:1200px;padding-top:200px"><button style="margin-left:150px;width:30px;height:30px;padding:0;border:0"></button></div>';
    const t = sc.querySelector('button'), c = callout();
    const stop = place.track(c, t, {placement: 'bottom', arrow: true});
    cleanups.push(stop);
    await frames();
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'start');
    sc.scrollTop = 80;
    await frames();
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'scrolled');
    t.style.width = '90px';
    await frames();
    expectAimed(c, t.getBoundingClientRect(), mid(t), 4, 'resized');
  });

  it('in forced colours one CanvasText outline runs round the box and the arrow, with no shadow', async () => {
    const t = target(200, 200), c = callout();
    place(c, t, {placement: 'bottom', arrow: true});
    await executeServerCommand('media', {forcedColors: 'active'});
    await frames(2);
    const {svg, d} = shapeOf(c), path = getComputedStyle(svg.firstChild);
    expect(d.match(/M/g).length, 'one closed outline').to.equal(1);
    expect(d.trim().endsWith('Z')).to.equal(true);
    expect(path.stroke, 'CanvasText').to.not.equal('none');
    expect(path.stroke).to.equal(getComputedStyle(document.body).color);
    expect(getComputedStyle(svg).filter).to.equal('none');
  });

  it('placed without arrow, the surface goes and the box is its own again', () => {
    const t = target(200, 200), c = callout();
    place(c, t, {placement: 'bottom', arrow: true});
    expect(shapeOf(c)).to.not.equal(null);
    place(c, t, {placement: 'bottom'});
    expect(shapeOf(c)).to.equal(null);
    expect(c.hasAttribute('data-x3-arrow')).to.equal(false);
  });
});

describe('callout: the arrowed tooltip (data-tip-arrow)', function () {
  this.timeout(10000);
  it('points at a small icon in a dense row; a plain tooltip stays plain', async () => {
    const ui = install(document, {app: 'callout-tip'});
    cleanups.push(() => ui.dispose());
    const row = mount(Object.assign(document.createElement('div'), {style: 'position:fixed;left:200px;top:200px;display:flex;gap:2px'}));
    row.innerHTML = '<button aria-label="Bold" data-tip-arrow style="width:24px;height:24px;padding:0;border:0"></button><button aria-label="Italic" style="width:24px;height:24px;padding:0;border:0"></button>';
    const [b, i] = row.children;
    b.focus({focusVisible: true});
    // keyboard focus shows it; a programmatic focus that is :focus-visible stands in for Tab
    b.dispatchEvent(new FocusEvent('focusin', {bubbles: true, composed: true}));
    const tip = () => document.querySelector('x3-tooltip');
    expect(await until(() => tip()?.matches(':popover-open') && tip().dataset.x3Arrow), 'shown with an arrow').to.equal(true);
    const s = expectAimed(tip(), b.getBoundingClientRect(), mid(b), 2, 'tooltip');
    expect(s.side).to.equal('top');
    expect(getComputedStyle(tip().shadowRoot.querySelector('.b')).backgroundColor, 'the surface draws its ground').to.equal('rgba(0, 0, 0, 0)');
    ui.tooltips.hide();
    i.focus({focusVisible: true});
    i.dispatchEvent(new FocusEvent('focusin', {bubbles: true, composed: true}));
    expect(await until(() => tip()?.matches(':popover-open') && !tip().hasAttribute('data-x3-arrow')), 'plain').to.equal(true);
    expect(shapeOf(tip())).to.equal(null);
  });
});

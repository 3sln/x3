import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {gesture} from '../../src/core/index.js';
import {claim} from '../../src/core/gesture.js';

// Chromium: real touch pointers via CDP (see web-test-runner.config.mjs).
// Firefox: Playwright cannot inject touch, so the same scenarios use a real mouse.
const TOUCH = !navigator.userAgent.includes('Firefox');
const input = TOUCH
  ? (type, {id = 1, x, y}) => executeServerCommand('touch', {type, id, x, y})
  : (type, {x, y}) => executeServerCommand('mouse', {type, x, y});
const nextTask = () => new Promise(r => setTimeout(r, 30));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let root;
function box(parent, name, left, top, w = 100, h = 100) {
  const el = document.createElement('div');
  el.id = name;
  el.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;background:#ccc`;
  parent.append(el);
  return el;
}
const disposers = [];
const track = off => (disposers.push(off), off);

beforeEach(() => {
  root = document.createElement('div');
  root.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:400px';
  document.body.append(root);
});
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 0, y: 0}).catch(() => {});
  while (disposers.length) disposers.pop()();
  root.remove();
  await nextTask();
  expect(gesture.active, 'every test leaves no claim behind').to.have.length(0);
});

describe('gesture.active', () => {
  it('is a live getter, not a frozen copy', async () => {
    const desc = Object.getOwnPropertyDescriptor(gesture, 'active');
    expect(desc.get, 'accessor survives (Object.assign would turn it into a value)').to.be.a('function');
    expect(gesture.active).to.not.equal(gesture.active);
    const a = box(root, 'a', 10, 10);
    const seen = [];
    track(gesture.drag(a, {onMove: () => seen.push(gesture.active.map(c => c.owner))}));
    await input('down', {x: 50, y: 50});
    expect(gesture.active, 'no claim before the threshold').to.have.length(0);
    await input('move', {x: 80, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active).to.have.length(1);
    expect(gesture.active[0].owner).to.equal(a);
    expect(seen.at(-1)).to.deep.equal([a]);
    await input('up', {x: 90, y: 50});
    await nextTask();
    expect(gesture.active, 'released on pointer up').to.have.length(0);
  });

  it('emits claim and release events', async () => {
    const a = box(root, 'a', 10, 10);
    const log = [];
    const onC = e => log.push(['claim', e.detail.owner]);
    const onR = e => log.push(['release', e.detail.owner]);
    gesture.addEventListener('claim', onC);
    gesture.addEventListener('release', onR);
    track(() => { gesture.removeEventListener('claim', onC); gesture.removeEventListener('release', onR); });
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('up', {x: 90, y: 50});
    await nextTask();
    expect(log).to.deep.equal([['claim', a], ['release', a]]);
  });
});

describe('ownership (Rule A)', () => {
  it('a gesture that starts on A is never seen by B it sweeps across', async () => {
    const a = box(root, 'a', 10, 10), b = box(root, 'b', 150, 10);
    const A = [], B = [];
    track(gesture.drag(a, {onDown: () => A.push('down'), onMove: () => A.push('move'), onEnd: () => A.push('end')}));
    track(gesture.drag(b, {onDown: () => B.push('down'), onMove: () => B.push('move'), onEnd: () => B.push('end'), onTap: () => B.push('tap')}));
    await input('down', {x: 50, y: 50});
    for (const x of [90, 140, 190, 220]) await input('move', {x, y: 50});
    await input('up', {x: 220, y: 50});
    await nextTask();
    expect(A).to.include('move');
    expect(A.at(-1)).to.equal('end');
    expect(B, 'B saw nothing').to.deep.equal([]);
  });

  it('a gesture that starts outside any control and crosses one does not trigger it', async () => {
    const a = box(root, 'a', 150, 10);
    const A = [];
    track(gesture.drag(a, {onDown: () => A.push('down'), onMove: () => A.push('move'), onEnd: () => A.push('end'), onTap: () => A.push('tap')}));
    await input('down', {x: 20, y: 200});
    await input('move', {x: 100, y: 120});
    await input('move', {x: 190, y: 50});
    await input('move', {x: 260, y: 50});
    await input('up', {x: 260, y: 50});
    await nextTask();
    expect(A).to.deep.equal([]);
    expect(gesture.active).to.have.length(0);
  });

  it('with two fingers, each control reacts only to its own touch', async function () {
    if (!TOUCH) this.skip(); // multi-touch needs CDP touch (Chromium only)
    const a = box(root, 'a', 10, 10), b = box(root, 'b', 150, 10);
    const A = [], B = [];
    track(gesture.drag(a, {onDown: () => A.push('down'), onMove: () => A.push('move')}));
    track(gesture.drag(b, {onDown: () => B.push('down'), onMove: () => B.push('move')}));
    await input('down', {id: 1, x: 50, y: 50});
    await input('move', {id: 1, x: 90, y: 50});
    await input('move', {id: 1, x: 100, y: 50});
    // second finger lands on A while finger 1 owns it, then crosses B
    await input('down', {id: 2, x: 60, y: 90});
    await input('move', {id: 2, x: 120, y: 90});
    await input('move', {id: 2, x: 200, y: 50});
    await input('move', {id: 2, x: 230, y: 50});
    expect(A.filter(e => e === 'down'), 'A took only the first finger').to.have.length(1);
    expect(B, 'B never saw finger 1 or 2').to.deep.equal([]);
    expect(gesture.active).to.have.length(1);
    await input('up', {id: 2, x: 230, y: 50});
    await input('up', {id: 1, x: 100, y: 50});
    await nextTask();
  });

  it('works inside a shadow root', async () => {
    const host = box(root, 'host', 10, 10);
    const sr = host.attachShadow({mode: 'open'});
    const inner = document.createElement('div');
    inner.style.cssText = 'width:100px;height:100px';
    sr.append(inner);
    let ended = 0;
    track(gesture.drag(inner, {onEnd: () => ended++}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active[0]?.owner).to.equal(inner);
    await input('up', {x: 90, y: 50});
    await nextTask();
    expect(ended).to.equal(1);
  });
});

describe('claims (Rule B)', () => {
  it('are exclusive: the first claim wins, later claims on that pointer get null', async () => {
    const a = box(root, 'a', 10, 10), b = box(root, 'b', 150, 10);
    let second, again, c1;
    track(gesture.drag(a, {onMove: e => {
      c1 = gesture.active[0];
      second = claim(e, {owner: b});
      again = claim(e, {owner: a});
    }}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('move', {x: 95, y: 50});
    expect(c1.owner).to.equal(a);
    expect(second).to.equal(null);
    expect(again, 'same owner re-claiming gets its own claim back').to.equal(c1);
    expect(gesture.active).to.have.length(1);
    await input('up', {x: 95, y: 50});
    await nextTask();
  });

  it('release automatically on pointer up (nobody calls release)', async () => {
    const a = box(root, 'a', 10, 10);
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active).to.have.length(1);
    await input('up', {x: 300, y: 300}); // lifted far from the owner
    await nextTask();
    expect(gesture.active).to.have.length(0);
  });

  it('a bare internal claim() also auto-releases on pointer up', async () => {
    const a = box(root, 'a', 10, 10);
    let c;
    a.addEventListener('pointerdown', e => { c = claim(e, {owner: a}); });
    await input('down', {x: 50, y: 50});
    expect(c).to.not.equal(null);
    expect(gesture.active).to.deep.equal([c]);
    await input('up', {x: 50, y: 50});
    await nextTask();
    expect(gesture.active).to.have.length(0);
  });

  it('release on pointercancel', async function () {
    if (!TOUCH) this.skip(); // Firefox: no way to inject a real cancel
    const a = box(root, 'a', 10, 10);
    let cancelled = 0, ended = 0;
    track(gesture.drag(a, {onCancel: () => cancelled++, onEnd: () => ended++}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active).to.have.length(1);
    await input('cancel', {x: 90, y: 50});
    await nextTask();
    expect(gesture.active).to.have.length(0);
    expect(cancelled).to.equal(1);
    expect(ended).to.equal(0);
  });

  it('abort() ends an in-flight gesture: onCancel(null), no onEnd, claim gone', async () => {
    const a = box(root, 'a', 10, 10);
    const log = [];
    const off = track(gesture.drag(a, {onMove: () => log.push('move'), onEnd: () => log.push('end'), onCancel: e => log.push(['cancel', e])}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active).to.have.length(1);
    off.abort();
    expect(gesture.active).to.have.length(0);
    const n = log.length;
    await input('move', {x: 120, y: 50});
    await input('up', {x: 120, y: 50});
    await nextTask();
    expect(log.length, 'nothing after abort').to.equal(n);
    expect(log).to.deep.include(['cancel', null]);
    expect(log).to.not.include('end');
  });

  it('onStart returning false declines: no claim, no moves', async () => {
    const a = box(root, 'a', 10, 10);
    let moves = 0;
    track(gesture.drag(a, {onStart: () => false, onMove: () => moves++}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('move', {x: 100, y: 50});
    expect(gesture.active).to.have.length(0);
    expect(moves).to.equal(0);
    await input('up', {x: 100, y: 50});
  });

  it('respects the threshold and axis', async () => {
    const a = box(root, 'a', 10, 10);
    track(gesture.drag(a, {threshold: 20, axis: 'x'}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 55, y: 50});
    await input('move', {x: 65, y: 50}); // 15 px < 20 px threshold
    expect(gesture.active).to.have.length(0);
    await input('move', {x: 80, y: 50});
    expect(gesture.active).to.have.length(1);
    await input('up', {x: 80, y: 50});
    await nextTask();
  });
});

describe('click suppression', () => {
  it('swallows the click that trails a claimed drag, then lets clicks through again', async () => {
    const a = box(root, 'a', 10, 10);
    let clicks = 0, docClicks = 0;
    a.addEventListener('click', () => clicks++);
    const doc = () => docClicks++;
    document.addEventListener('click', doc);
    track(() => document.removeEventListener('click', doc));
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('up', {x: 90, y: 50});
    await sleep(100);
    expect(clicks).to.equal(0);
    expect(docClicks).to.equal(0);
    await sleep(400); // suppression window over
    a.click();
    expect(clicks, 'a later click is not eaten').to.equal(1);
  });

  it('a tap on another element right after a swipe is delivered', async () => {
    const a = box(root, 'a', 10, 10), b = box(root, 'b', 300, 10);
    let aClicks = 0, bClicks = 0;
    a.addEventListener('click', () => aClicks++);
    b.addEventListener('click', () => bClicks++);
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('up', {x: 90, y: 50});
    await sleep(60); // the swipe's own click (if any) has been and gone
    await input('down', {x: 350, y: 50});
    await input('up', {x: 350, y: 50});
    await sleep(60);
    expect(bClicks, 'the follow-up tap is not eaten').to.equal(1);
    expect(aClicks).to.equal(0);
  });

  it('an owner inside an iframe has its trailing click suppressed', async () => {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:200px;border:0';
    frame.srcdoc = '<body style="margin:0"></body>';
    root.append(frame);
    await new Promise(r => frame.addEventListener('load', r, {once: true}));
    const fd = frame.contentDocument;
    const a = fd.createElement('div');
    a.style.cssText = 'position:absolute;left:10px;top:10px;width:100px;height:100px;background:#ccc';
    fd.body.append(a);
    let clicks = 0;
    a.addEventListener('click', () => clicks++);
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    await input('up', {x: 90, y: 50});
    await sleep(100);
    expect(clicks).to.equal(0);
    expect(gesture.active, 'released although pointerup fired in the frame').to.have.length(0);
  });

  it('a plain tap is not suppressed and reports onTap', async () => {
    const a = box(root, 'a', 10, 10);
    let clicks = 0, taps = 0;
    a.addEventListener('click', () => clicks++);
    track(gesture.drag(a, {onTap: () => taps++}));
    await input('down', {x: 50, y: 50});
    await input('up', {x: 50, y: 50});
    await sleep(100);
    expect(taps).to.equal(1);
    expect(clicks).to.equal(1);
  });
});

describe('touch-action', () => {
  it('is declared per axis and restored on dispose', () => {
    const els = ['x', 'y', 'both'].map((_, i) => box(root, 't' + i, 10, 10));
    els[0].style.touchAction = 'manipulation';
    const offs = ['x', 'y', 'both'].map((axis, i) => gesture.drag(els[i], {axis}));
    expect(getComputedStyle(els[0]).touchAction).to.equal('pan-y');
    expect(getComputedStyle(els[1]).touchAction).to.equal('pan-x');
    expect(getComputedStyle(els[2]).touchAction).to.equal('none');
    offs.forEach(o => o());
    expect(els[0].style.touchAction).to.equal('manipulation');
    expect(els[1].style.touchAction).to.equal('');
  });

  it('axis x leaves vertical scrolling to the browser: a vertical touch drag never claims', async function () {
    if (!TOUCH) this.skip(); // Firefox mouse input has no scroll takeover
    const a = box(root, 'a', 10, 10, 200, 200);
    let moves = 0;
    track(gesture.drag(a, {axis: 'x', threshold: 8, onMove: () => moves++}));
    await input('down', {x: 50, y: 150});
    for (const y of [130, 100, 60, 20]) await input('move', {x: 50, y}); // pan-y: browser takes it
    await input('up', {x: 50, y: 20});
    await nextTask();
    expect(moves).to.equal(0);
    expect(gesture.active).to.have.length(0);
  });
});

describe('underlay (opt-in)', () => {
  it('is absent by default', async () => {
    const a = box(root, 'a', 10, 10);
    track(gesture.drag(a, {}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    expect(gesture.active).to.have.length(1);
    expect(document.querySelector('[data-x3-underlay]')).to.equal(null);
    await input('up', {x: 90, y: 50});
    await nextTask();
  });

  it('opens in the top layer only for the claim when underlay: true', async () => {
    const a = box(root, 'a', 10, 10);
    track(gesture.drag(a, {underlay: true}));
    await input('down', {x: 50, y: 50});
    await input('move', {x: 90, y: 50});
    const u = document.querySelector('[data-x3-underlay]');
    expect(u).to.exist;
    expect(u.matches(':popover-open')).to.equal(true);
    await input('up', {x: 90, y: 50});
    await nextTask();
    expect(u.matches(':popover-open')).to.equal(false);
  });
});

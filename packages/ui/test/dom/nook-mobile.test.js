// Nook's touch layer (P3.2): tap, hold, the strip above the finger, the menu swipe, rest-then-slide-up on
// choices and ranges, cancel, blind flicks, gesture ownership, the interaction guard, and the review's
// mobile bugs as regressions (M1 accidental seek, M2 stale highlight, M3 hesitate-then-swipe, M5 count,
// M6 the menu field survives composition, M9 no dead gesture). Chromium: real touch (CDP); Firefox: a real
// mouse (Playwright has no touch injection there), so the same scenarios run on both.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import attach, {classify, perpLift, slotAt, TH, LOCK} from '../../src/compositions/nook/mobile.js';
import {FAST} from '../../src/compositions/fields/schema.js';
import {spine} from './spine.js';
import {cell} from '../../src/internal/cells.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
// Chromium delivers touch moves aligned to animation frames: wait one before looking.
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const sp = spine(ui);
const toaster = installToast(ui);
installNook(ui, {commands: sp.commands, settings: sp.settings, toast: toaster});
const made = [], offs = [];
const ran = [];
let seek = 600, speed = 1, sub = 'off', bold = false;
// the commands read cells; the plain variables above are what the assertions read
const cells = {seek: cell(600), speed: cell(1), sub: cell('off')};
const put = (k, v) => { ({seek: () => { seek = v; }, speed: () => { speed = v; }, sub: () => { sub = v; }})[k](); cells[k].setValue(v); };

function mount({hand = 'right', quick = true} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'm');
  f.setAttribute('default', 'on');
  f.setAttribute('hand', hand);
  f.innerHTML = '<main style="block-size:100vh"><input id="field"></main>';
  document.body.append(f);
  made.push(f);
  if (quick) {
    offs.push(sp.commands.register([
      {name: 't.seek', kind: 'range', label: 'Seek', icon: 'forward', quick: 99, min: 0, max: 3600, step: 1, value: cells.seek, format: v => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`, run: v => { put('seek', v); ran.push(['seek', v]); }},
      {name: 't.back', label: 'Back 10 s', icon: 'back', quick: 90, run: () => ran.push(['back'])},
      {name: 't.play', label: 'Play', icon: 'play', quick: 80, run: () => ran.push(['play'])},
      {name: 't.speed', kind: 'choice', label: 'Speed', icon: 'speed', quick: 70, value: cells.speed,
        options: [{value: 0.75, label: '0.75×'}, {value: 1, label: '1×'}, {value: 1.5, label: '1.5×'}, {value: 2, label: '2×'}], run: v => { put('speed', v); ran.push(['speed', v]); }},
      {name: 't.sub', kind: 'choice', label: 'Subtitles', icon: 'text', quick: 60, value: cells.sub,
        options: [{value: 'off', label: 'Off'}, {value: 'on', label: 'On'}], run: v => { put('sub', v); ran.push(['sub', v]); }},
    ]));
  }
  return f;
}
async function ready(f) {
  await frames(2);
  const layer = f.use(attach);
  offs.push(() => layer.dispose());
  await frames(1);
  return f;
}
const centre = f => { const r = f.handle.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
const strip = f => f.root.querySelector('.ml .s');
const slots = f => [...(strip(f)?.children ?? [])];
const hot = f => slots(f).findIndex(e => e.hasAttribute('data-hot'));
const menuOpen = f => !!f.root.querySelector('x3ui-popover.menu')?.matches(':popover-open');
const optionsOpen = f => !!f.root.querySelector('x3ui-menu')?.open;
/** The centre x of slot i: inward from the handle centre (geometry the layer uses). */
const slotX = (f, i, c = centre(f)) => { const s = slots(f)[i]?.getBoundingClientRect(); return s ? s.left + s.width / 2 : c.x + (c.x > innerWidth / 2 ? -1 : 1) * (TH.originR + TH.slotW * (i + 0.5)); };

/** Press on the handle, move through `points` (relative to the press), optionally rest, release. */
async function swipe(f, points, {wait = 0, between = 0, release = true} = {}) {
  const c = centre(f);
  await input('down', c.x, c.y);
  if (wait) await sleep(wait);
  for (const [dx, dy] of points) { await input('move', c.x + dx, c.y + dy); if (between) await sleep(between); }
  if (release) { const [dx, dy] = points.at(-1) ?? [0, 0]; await input('up', c.x + dx, c.y + dy); await sleep(40); }
  return c;
}
const left = (n, step = 12) => Array.from({length: n}, (_, i) => [-(i + 1) * step, 0]);

afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  toaster.clear();
  ran.length = 0; put('seek', 600); put('speed', 1); put('sub', 'off'); bold = false;
  await sleep(30);
  expect(ui.gesture.active, 'no claim left behind').to.have.length(0);
});

// Warm up real input once per page: in a loaded full run Chromium has dropped the click of the very first touch
// tap on a freshly loaded page (cause not pinned down; the test passes alone and after this warm-up).
before(async () => {
  await input('down', 5, 5);
  await input('up', 5, 5);
  await sleep(400);
});

describe('nook mobile: geometry (pure)', () => {
  it('classifies by angle and direction: inward sideways = strip, up or diagonal = menu, outward or down = void', () => {
    expect(classify(-40, -10, -1)).to.equal('strip'); // 14° rising, inward for a right hand
    expect(classify(-40, -30, -1)).to.equal('menu'); // 37°: over the 35° line
    expect(classify(0, -40, -1)).to.equal('menu');
    expect(classify(40, 0, -1)).to.equal('void'); // outward
    expect(classify(-10, 40, -1)).to.equal('void'); // down
    expect(classify(40, -5, 1)).to.equal('strip'); // left hand
  });
  it('measures slide-up perpendicular to the swipe line: a straight rising arc lifts ~0', () => {
    const a = 20 * Math.PI / 180, u = {x: -Math.cos(a), y: -Math.sin(a)};
    expect(Math.abs(perpLift(-222 * Math.cos(a), -222 * Math.sin(a), u))).to.be.below(1); // review M1: 222 px at 20°
    expect(perpLift(0, -70, {x: -1, y: 0})).to.be.closeTo(70, 0.01);
    expect(perpLift(0, 70, {x: -1, y: 0})).to.be.closeTo(-70, 0.01);
  });
  it('picks slots by distance with hysteresis; the origin and far past the end cancel', () => {
    expect(slotAt(10, 5)).to.equal(-1);
    expect(slotAt(TH.originR + 1, 5)).to.equal(0);
    expect(slotAt(TH.originR + TH.slotW * 2.5, 5)).to.equal(2);
    expect(slotAt(TH.originR + TH.slotW * 2 + 3, 5, 1)).to.equal(1); // within 6 px of the border: stay
    expect(slotAt(TH.originR + TH.slotW * 5 + 10, 5)).to.equal(4);
    expect(slotAt(TH.originR + TH.slotW * 5 + TH.past + 1, 5)).to.equal(-1);
    expect(LOCK.normal).to.equal(16);
  });
});

describe('nook mobile: tap, hold and the menu swipe', () => {
  it('a tap opens the menu (the frame\'s click)', async () => {
    const f = await ready(mount());
    await swipe(f, []);
    expect(await until(() => menuOpen(f))).to.equal(true);
    expect(optionsOpen(f)).to.equal(false);
  });

  it('hold until the ring fills, then let go: nook options, not the menu', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await input('down', c.x, c.y);
    await sleep(TH.hold);
    expect(await until(() => !!f.root.querySelector('.ml .rg[data-held]')), 'the ring is full').to.equal(true);
    expect(optionsOpen(f), 'nothing opens on the timer').to.equal(false);
    await input('up', c.x, c.y);
    expect(await until(() => optionsOpen(f))).to.equal(true);
    await sleep(80);
    expect(menuOpen(f), 'the click after the hold is swallowed').to.equal(false);
  });

  it('M3: hesitate past the hold, then swipe sideways: the strip, not options', async () => {
    const f = await ready(mount());
    await swipe(f, left(4, 20), {wait: TH.hold + 100, release: false});
    expect(slots(f)).to.have.length(5);
    const c = centre(f), x = slotX(f, 1);
    await input('move', x, c.y);
    await input('up', x, c.y);
    await sleep(60);
    expect(optionsOpen(f)).to.equal(false);
    expect(ran.at(-1)).to.deep.equal(['back']);
  });

  it('a swipe up (or diagonal) past 80 px opens the menu; a short slow one does not', async () => {
    const f = await ready(mount());
    await swipe(f, [[0, -10], [0, -20], [0, -30], [0, -40]], {between: 60});
    await sleep(80);
    expect(menuOpen(f), 'short and slow: nothing').to.equal(false);
    await swipe(f, [[-10, -20], [-30, -50], [-50, -90]]);
    expect(await until(() => menuOpen(f)), 'diagonal past 80 px').to.equal(true);
  });

  it('sliding back onto the origin cancels a menu swipe', async () => {
    const f = await ready(mount());
    await swipe(f, [[0, -40], [0, -100], [0, -40], [0, -4]]);
    await sleep(80);
    expect(menuOpen(f)).to.equal(false);
  });
});

describe('nook mobile: the quick strip', () => {
  it('renders above the finger, slot 1 nearest the thumb, as many slots as the menu row (M5), and the highlight follows', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    expect(slots(f)).to.have.length(f.quick().length);
    const r = strip(f).getBoundingClientRect();
    expect(c.y - r.bottom, 'clear of the fingertip and thumb pad').to.be.at.least(34);
    const xs = slots(f).map(e => e.getBoundingClientRect().left);
    expect(xs[0], 'right hand: slot 1 is the rightmost (nearest the thumb)').to.be.above(xs[1]);
    expect(r.right).to.be.below(c.x);
    for (const i of [0, 2, 4]) {
      await input('move', slotX(f, i), c.y - 4);
      expect(hot(f), `slot ${i}`).to.equal(i);
    }
    expect(f.root.querySelector('.ml .c').textContent).to.contain('Subtitles');
    await input('up', slotX(f, 4), c.y);
  });

  it('release runs the highlighted item and swallows the click (no menu)', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    await input('move', slotX(f, 2), c.y - 6);
    await input('up', slotX(f, 2), c.y - 6);
    expect(await until(() => ran.length > 0)).to.equal(true);
    expect(ran).to.deep.equal([['play']]);
    await sleep(80);
    expect(menuOpen(f), 'the claim swallowed the click').to.equal(false);
    expect(f.root.querySelector('.ml:popover-open'), 'the strip is gone').to.equal(null);
  });

  it('a blind flick (one coalesced move) picks by geometry', async () => {
    const f = await ready(mount());
    await swipe(f, [[-(TH.originR + TH.slotW * 2.5), -8]]);
    expect(await until(() => ran.length > 0)).to.equal(true);
    expect(ran).to.deep.equal([['play']]);
  });

  it('sliding back to the origin cancels: nothing runs', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(8, 15), {release: false});
    expect(hot(f)).to.be.at.least(0);
    await input('move', c.x - 6, c.y);
    expect(hot(f)).to.equal(-1);
    expect(f.root.querySelector('.ml .c').textContent).to.equal('Let go to cancel');
    await input('up', c.x - 6, c.y);
    await sleep(80);
    expect(ran).to.deep.equal([]);
    expect(menuOpen(f)).to.equal(false);
  });

  it('a left hand mirrors it: the strip runs rightward from the handle', async () => {
    const f = await ready(mount({hand: 'left'}));
    const c = await swipe(f, [[12, 0], [24, 0], [36, 0]], {release: false});
    const xs = slots(f).map(e => e.getBoundingClientRect().left);
    expect(xs[0]).to.be.below(xs[1]);
    expect(strip(f).getBoundingClientRect().left).to.be.above(c.x);
    await input('up', c.x + 36, c.y);
  });

  it('a 2-option choice flips on release; a 3+ option choice replaces the strip with its options (tap one)', async () => {
    const f = await ready(mount());
    let c = await swipe(f, left(3), {release: false});
    await input('move', slotX(f, 4), c.y);
    await input('up', slotX(f, 4), c.y);
    expect(await until(() => sub === 'on')).to.equal(true);

    c = await swipe(f, left(3), {release: false});
    await input('move', slotX(f, 3), c.y);
    await input('up', slotX(f, 3), c.y);
    expect(await until(() => !!f.root.querySelector('.nf:popover-open'))).to.equal(true);
    const opts = () => [...f.root.querySelectorAll('.nf .x3f-strip button:not([aria-label])')];
    expect(opts().map(b => b.textContent)).to.deep.equal(['0.75×', '1×', '1.5×', '2×']);
    expect(f.root.querySelector('.nf .x3f-strip').getAttribute('aria-label')).to.equal('Speed');
    expect(opts()[1].getAttribute('aria-pressed')).to.equal('true', 'the current value is marked');
    expect(speed, 'no hidden cycling').to.equal(1);
    const b = opts()[2].getBoundingClientRect();
    await input('down', b.left + b.width / 2, b.top + b.height / 2);
    await input('up', b.left + b.width / 2, b.top + b.height / 2);
    expect(await until(() => speed === 1.5)).to.equal(true);
    expect(await until(() => !f.root.querySelector('.nf')), 'the options are gone').to.equal(true);
  });

  it('rest on a choice, then slide up: options above the finger and away from the thumb, picked by travel (M2: that slot stays lit)', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 3);
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    const y0 = c.y - (FAST.lift + 10);
    await input('move', x, y0);
    const drag = f.root.querySelector('.ml .x3f-drag');
    expect(drag, 'the drag presentation').to.not.equal(null);
    expect(hot(f), 'M2').to.equal(3);
    const os = [...drag.querySelectorAll('.x3f-o')];
    expect(os.map(o => o.textContent)).to.deep.equal(['0.75×', '1×', '1.5×', '2×']);
    for (const o of os) {
      const r = o.getBoundingClientRect();
      expect(r.bottom, 'above the fingertip').to.be.below(y0 - 20);
      expect(r.right, 'beside it, away from a right thumb').to.be.below(x + 4);
    }
    await input('move', x, y0 - (FAST.dead + FAST.travel * 2 + 6));
    expect(os[2].hasAttribute('data-hot')).to.equal(true);
    expect(drag.querySelector('.x3f-call').textContent, 'the magnified callout names it').to.equal('1.5×');
    await input('up', x, y0 - (FAST.dead + FAST.travel * 2 + 6));
    expect(await until(() => speed === 1.5)).to.equal(true);
  });

  it('a disabled slot stays in place, dimmed, and says why when picked', async () => {
    const f = mount();
    offs.push(sp.commands.register({name: 't.dl', label: 'Download', icon: 'download', quick: 100, disabled: 'offline', run: () => ran.push(['dl'])}));
    await ready(f);
    const c = await swipe(f, left(3), {release: false});
    expect(slots(f)[0].hasAttribute('data-off')).to.equal(true);
    await input('move', slotX(f, 0), c.y);
    expect(f.root.querySelector('.ml .c').textContent).to.contain('offline');
    await input('up', slotX(f, 0), c.y);
    expect(await until(() => !!document.querySelector('x3ui-toasts')?.shadowRoot?.textContent.includes('offline'))).to.equal(true);
    expect(ran).to.deep.equal([]);
  });

  it('M9: with no quick items a sideways swipe opens the menu (no dead gesture)', async () => {
    const f = mount({quick: false});
    offs.push(sp.commands.register({name: 't.about', label: 'About', run() {}}));
    await ready(f);
    await swipe(f, left(4));
    expect(await until(() => menuOpen(f))).to.equal(true);
  });
});

describe('nook mobile: ranges (D018 safeguards)', () => {
  it('M1: a rising 20° arc across Seek to another slot never seeks; that slot runs', async () => {
    const f = await ready(mount());
    const a = 20 * Math.PI / 180, pts = [];
    for (let d = 12; d <= TH.originR + TH.slotW * 2.5; d += 14) pts.push([-d * Math.cos(a), -d * Math.sin(a)]);
    await swipe(f, pts);
    expect(await until(() => ran.length > 0)).to.equal(true);
    expect(seek).to.equal(600);
    expect(ran).to.deep.equal([['play']]);
  });

  it('rest, slide up, release where the drag began: nothing changes', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 0);
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    await input('move', x, c.y - 90);
    expect(!!f.root.querySelector('.ml .x3f-drag .x3f-g'), 'the range gauge').to.equal(true);
    await input('up', x, c.y - 90);
    await sleep(80);
    expect(seek).to.equal(600);
    expect(ran).to.deep.equal([]);
  });

  it('a slide up before the dwell does not expand', async () => {
    // Each real input is a server round trip; on a loaded machine two of them outlast the 150 ms dwell, so the
    // dwell is made long here: the test is about the order (slide up before resting), not the clock.
    const dwell = FAST.dwell;
    FAST.dwell = 60_000;
    try {
      const f = await ready(mount());
      const c = centre(f);
      await input('down', c.x, c.y);
      await input('move', c.x - 30, c.y);
      await input('move', slotX(f, 0), c.y);
      await input('move', slotX(f, 0), c.y - 100);
      expect(!!f.root.querySelector('.ml .x3f-drag'), 'no drag presentation').to.equal(false);
      await input('up', slotX(f, 0), c.y - 100);
    } finally { FAST.dwell = dwell; }
  });

  it('rest, slide up, travel up: the value bubble follows, release commits once, with Undo when nook has a toast driver', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 0), y0 = c.y - 80;
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    await input('move', x, y0);
    await input('move', x, y0 - 30);
    await input('move', x, y0 - 60);
    expect(ran, 'nothing until release').to.deep.equal([]);
    const bubble = f.root.querySelector('.ml .x3f-call');
    expect(bubble.getBoundingClientRect().bottom, 'the bubble sits above the finger').to.be.below(y0 - 60);
    expect(bubble.textContent).to.not.contain('10:00');
    await input('up', x, y0 - 60);
    expect(await until(() => ran.length > 0)).to.equal(true);
    expect(ran.length).to.equal(1);
    expect(seek).to.be.above(600); // up = more
    const toasts = () => document.querySelector('x3ui-toasts')?.shadowRoot;
    expect(await until(() => !!toasts()?.textContent.includes('Seek'))).to.equal(true);
    await Promise.all(toasts().getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); // measure after the enter motion
    await frames(2);
    const u = [...toasts().querySelectorAll('button')].find(b => b.textContent === 'Undo').getBoundingClientRect();
    await input('down', u.left + u.width / 2, u.top + u.height / 2); // a real tap (a fresh pointerdown disarms core's click guard)
    await input('up', u.left + u.width / 2, u.top + u.height / 2);
    expect(await until(() => seek === 600)).to.equal(true);
  });
});

describe('nook mobile: ownership and guards', () => {
  it('owns the pointer: a seek bar under the swipe path never reacts, and the claim belongs to the handle', async () => {
    const f = await ready(mount());
    const c = centre(f);
    const bar = document.createElement('div');
    bar.style.cssText = `position:fixed;left:0;right:0;top:${c.y - 140}px;height:150px;z-index:0`;
    let barMoves = 0, barTaps = 0;
    offs.push(ui.gesture.drag(bar, {threshold: 2, onMove: () => barMoves++, onTap: () => barTaps++}), () => bar.remove());
    const range = document.createElement('input');
    range.type = 'range'; range.max = '100'; range.value = '50';
    range.style.cssText = `position:fixed;left:0;width:${innerWidth}px;top:${c.y - 60}px`;
    document.body.append(bar, range);
    offs.push(() => range.remove());
    await swipe(f, [...left(4), [-60, -60], [-120, -60], [-200, -60]], {release: false});
    expect(ui.gesture.active.map(g => g.owner)).to.deep.equal([f.handle]);
    await input('up', c.x - 200, c.y - 60);
    await sleep(60);
    expect(barMoves + barTaps).to.equal(0);
    expect(range.value).to.equal('50');
  });

  it('turning the nook off mid-swipe runs nothing and clears the strip', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 2);
    await input('move', x, c.y);
    f.setPref({enabled: false});
    await frames(2);
    expect(f.root.querySelector('.ml:popover-open')).to.equal(null);
    await input('up', x, c.y);
    await sleep(80);
    expect(ran).to.deep.equal([]);
  });

  it('swipe sensitivity: gentle needs 26 px before a swipe counts; it is nook\'s own choice command, stored for this app', async () => {
    const f = await ready(mount());
    expect(sp.commands.get('nook.sensitivity').value).to.equal('normal');
    await sp.commands.invoke('nook.sensitivity', 'gentle');
    expect(localStorage.getItem('x3ui:v1:app:app:settings:nook.sensitivity')).to.equal('"gentle"', 'a setting of this app');
    const c = await swipe(f, [[-10, 0], [-20, 0]], {release: false});
    expect(strip(f), '20 px: not yet').to.equal(null);
    await input('move', c.x - 30, c.y);
    expect(strip(f), '30 px: the strip').to.not.equal(null);
    await input('up', c.x - 4, c.y);
    expect(f.quick().map(s => s.name)).to.not.include('nook.sensitivity');
  });

  it('M6: the menu opened by a swipe keeps its find field through composition (no rebuild)', async () => {
    const f = await ready(mount());
    await swipe(f, [[0, -20], [0, -60], [0, -100]]);
    expect(await until(() => menuOpen(f))).to.equal(true);
    const field = () => f.root.querySelector('x3ui-popover.menu .pk > div')?.shadowRoot?.querySelector('input');
    expect(await until(() => !!field())).to.equal(true);
    const inp = field();
    inp.focus();
    inp.dispatchEvent(new CompositionEvent('compositionstart', {data: ''}));
    for (const v of ['た', 'たべ']) {
      inp.value = v;
      inp.dispatchEvent(new InputEvent('input', {data: v, isComposing: true, inputType: 'insertCompositionText', composed: true}));
      await sleep(40);
    }
    inp.value = '食べ';
    inp.dispatchEvent(new CompositionEvent('compositionend', {data: '食べ'}));
    inp.dispatchEvent(new InputEvent('input', {data: '食べ', inputType: 'insertText', composed: true}));
    await sleep(60);
    expect(field(), 'the same element').to.equal(inp);
    expect(inp.value).to.equal('食べ');
  });

  it('dispose removes the strip layer, the sheet and the sensitivity command', async () => {
    const f = mount();
    await frames(2);
    const layer = f.use(attach);
    await swipe(f, left(3));
    layer.dispose();
    expect(sp.commands.get('nook.sensitivity')).to.equal(null);
    expect(f.root.querySelector('.ml')).to.equal(null);
  });
});

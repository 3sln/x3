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
import attach, {swipeAt, perpLift, slotAt, TH, LOCK} from '../../src/compositions/nook/mobile.js';
import {basisOf} from '../../src/compositions/nook/position.js';
import {FAST} from '../../src/compositions/adaptive-fields/schema.js';
import {commandSystem} from './command-system.js';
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
const sp = commandSystem(ui);
const toaster = installToast(ui);
installNook(ui, {commands: sp.commands, preferences: sp.preferences, toast: toaster});
const made = [], offs = [];
const ran = [];
let seek = 600, speed = 1, sub = 'off', bold = false;
// the commands read cells; the plain variables above are what the assertions read
const cells = {seek: cell(600), speed: cell(1), sub: cell('off')};
const put = (k, v) => { ({seek: () => { seek = v; }, speed: () => { speed = v; }, sub: () => { sub = v; }})[k](); cells[k].setValue(v); };

function mount({hand = 'right', quick = true} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'm');
  f.setAttribute('optional', '');
  f.setAttribute('hand', hand);
  f.innerHTML = '<main style="block-size:100vh"><input id="field"></main>';
  document.body.append(f);
  made.push(f);
  if (quick) {
    // seek and speed are dispatches with one param (the fast path fills it, starting at the param's default, a cell);
    // subtitles is a preference with `quick` (a 2-option choice: it switches on release)
    offs.push(sp.commands.register([
      {name: 't.seek', label: 'Seek', icon: 'forward', quick: 99, run: p => { put('seek', p.time); ran.push(['seek', p.time]); },
        params: [{id: 'time', label: 'Seek', type: 'range', min: 0, max: 3600, step: 1, default: cells.seek, format: v => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`}]},
      {name: 't.back', label: 'Back 10 s', icon: 'back', quick: 90, run: () => ran.push(['back'])},
      {name: 't.play', label: 'Play', icon: 'play', quick: 80, run: () => ran.push(['play'])},
      {name: 't.speed', label: 'Speed', icon: 'speed', quick: 70, run: p => { put('speed', p.speed); ran.push(['speed', p.speed]); },
        params: [{id: 'speed', label: 'Speed', type: 'choice', default: cells.speed, options: [{value: 0.75, label: '0.75×'}, {value: 1, label: '1×'}, {value: 1.5, label: '1.5×'}, {value: 2, label: '2×'}]}]},
    ]));
    offs.push(sp.preferences.define([{id: 't.sub', type: 'choice', label: 'Subtitles', icon: 'text', quick: 60, default: 'off',
      options: [{value: 'off', label: 'Off'}, {value: 'on', label: 'On'}]}]));
    const c = sp.preferences.cell('t.sub');
    offs.push(c.onDirty(() => { const v = c.getValue(); if (v !== undefined && v !== sub) { put('sub', v); ran.push(['sub', v]); } }));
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
// the mark's centre: the handle's own box is centred on the viewport's corner, mostly off screen
const centre = f => { const r = f.handle.firstChild.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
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
  it('classifies a swipe the same way at every spot: horizontal = quick items, vertical = groups, diagonal = menu, outward = void', () => {
    const at = (spot, dx, dy) => { const r = swipeAt(spot, dx, dy); return r.kind === 'strip' ? r.strip : r.kind; };
    expect(at('bottom-right', -40, -10), '14 degrees: quick').to.equal('quick');
    expect(at('bottom-right', -40, -30), '37 degrees: the diagonal').to.equal('menu');
    expect(at('bottom-right', -10, -40), 'near vertical: groups').to.equal('groups');
    expect(at('bottom-right', 40, 0), 'outward').to.equal('void');
    expect(at('bottom-right', -10, 40), 'down').to.equal('void');
    expect(at('top-left', 40, 10)).to.equal('quick');
    expect(at('top-left', 10, 40)).to.equal('groups');
    expect(at('top-left', 30, 30)).to.equal('menu');
    expect(at('top-left', 0, -40), 'out of the screen').to.equal('void');
    // a left or right edge middle: inward is horizontal; along the edge (vertical) either way
    expect(at('left-center', 40, 5), 'inward').to.equal('quick');
    expect(at('left-center', -40, 5), 'outward').to.equal('void');
    expect(at('left-center', 5, -40), 'up the edge').to.equal('groups');
    expect(at('left-center', -5, 40), 'down the edge (either side of vertical)').to.equal('groups');
    expect(at('left-center', 30, -30)).to.equal('menu');
    expect(at('right-center', -40, 5)).to.equal('quick');
    // a top or bottom middle: inward is vertical; along the edge (horizontal) either way
    expect(at('bottom-center', -40, -5), 'along, either way').to.equal('quick');
    expect(at('bottom-center', 40, -5)).to.equal('quick');
    expect(at('bottom-center', 5, -40), 'inward').to.equal('groups');
    expect(at('bottom-center', 5, 40), 'out').to.equal('void');
    expect(at('top-center', 30, 30)).to.equal('menu');
    expect(swipeAt('bottom-center', -40, -5).basis, 'the strip runs the way the swipe went').to.deep.include({axis: 'x', dir: -1});
    expect(swipeAt('bottom-center', 40, -5).basis).to.deep.include({dir: 1});
    expect(swipeAt('left-center', 5, -40).basis, 'groups run up').to.deep.equal({axis: 'y', dir: -1, away: {x: 1, y: 0}});
    expect(swipeAt('left-center', 5, 40).basis.dir).to.equal(1);
    expect(swipeAt('bottom-right', -40, -10).basis).to.deep.equal({axis: 'x', dir: -1, away: {x: 0, y: -1}});
    expect(swipeAt('top-right', -10, 40).basis).to.deep.equal({axis: 'y', dir: 1, away: {x: -1, y: 0}});
    expect(swipeAt('top-left', 30, 30).basis.away.x).to.be.closeTo(Math.SQRT1_2, 1e-9);
    expect(at('bottom-right', ...[-Math.cos(0.7) * 50, -Math.sin(0.7) * 50], 45), 'a wider band is tunable').to.equal('menu'); // 40 degrees is the diagonal with the 30 band
  });
  it('measures slide-up perpendicular to the swipe line: a straight rising arc lifts ~0', () => {
    const a = 20 * Math.PI / 180, u = {x: -Math.cos(a), y: -Math.sin(a)};
    expect(Math.abs(perpLift(-222 * Math.cos(a), -222 * Math.sin(a), u))).to.be.below(1); // review M1: 222 px at 20°
    expect(perpLift(0, -70, {x: -1, y: 0})).to.be.closeTo(70, 0.01);
    expect(perpLift(0, 70, {x: -1, y: 0})).to.be.closeTo(-70, 0.01);
    expect(perpLift(0, 70, {x: 1, y: 0}, {x: 0, y: 1})).to.be.closeTo(70, 0.01); // away is down at a top edge
  });
  it('picks slots by distance with hysteresis; the origin and far past the end cancel', () => {
    expect(slotAt(10, 5)).to.equal(-1);
    expect(slotAt(TH.originR + 1, 5)).to.equal(0);
    expect(slotAt(TH.originR + TH.slotW * 2.5, 5)).to.equal(2);
    expect(slotAt(TH.originR + TH.slotW * 2 + 3, 5, 1)).to.equal(1); // within 6 px of the border: stay
    expect(slotAt(TH.originR + TH.slotW * 5 + 10, 5)).to.equal(4);
    expect(slotAt(TH.originR + TH.slotW * 5 + TH.slotW / 2 + 1, 5)).to.equal(-1);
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

  it('the panel a hold opens has the grid\'s glyphs: Move nook is `move`, Swipe sensitivity is `speed` (real touch in Chromium, a real mouse in Firefox)', async () => {
    const real = window.matchMedia;
    window.matchMedia = q => (/any-pointer:\s*coarse/.test(q) ? {matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}} : real.call(window, q));
    try {
      const f = await ready(mount());
      const c = centre(f);
      await input('down', c.x, c.y);
      await sleep(TH.hold);
      expect(await until(() => !!f.root.querySelector('.ml .rg[data-held]')), 'the ring is full').to.equal(true);
      await input('up', c.x, c.y);
      expect(await until(() => optionsOpen(f)), 'the hold opened the options').to.equal(true);
      const m = f.root.querySelector('x3ui-menu'), glyph = el => el.querySelector(':scope > x3ui-icon, :scope > button > x3ui-icon')?.getAttribute('key');
      const moveRow = [...m.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Move nook'));
      const speedRow = [...m.querySelectorAll('x3ui-menu')].find(x => x.getAttribute('label') === 'Swipe sensitivity');
      expect(moveRow?.querySelector('x3ui-icon')?.getAttribute('key'), 'Move nook').to.equal('move');
      expect(speedRow, 'Swipe sensitivity is offered on touch').to.not.equal(undefined);
      const trigger = [...m.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Swipe sensitivity'));
      expect((trigger ?? speedRow).querySelector('x3ui-icon')?.getAttribute('key'), 'Swipe sensitivity').to.equal('speed');
    } finally { window.matchMedia = real; }
  });

  it('hold, then drag: every spot is outlined, the nearest lit, a preview shows the destination and the live handle stays; release places it', async () => {
    const f = await ready(mount());
    const c = centre(f), before = f.handle.getBoundingClientRect().top, zones = () => [...f.root.querySelectorAll('.mv .z')];
    await input('down', c.x, c.y);
    await sleep(TH.hold + 60);
    await input('move', c.x - 30, c.y - 30);
    await input('move', 6, 6);
    expect(await until(() => zones().length === f.spots.length), 'every allowed spot is outlined').to.equal(true);
    expect(zones().map(z => z.dataset.pos)).to.have.members(f.spots);
    expect(f.root.querySelector('.mv .z[data-near]').dataset.pos, 'the nearest to the finger').to.equal('top-left');
    expect(f.root.querySelector('.mv .pv').dataset.pos).to.equal('top-left');
    expect(f.root.querySelector('.mv .cp').textContent, 'the toast names the spot (no raw template)').to.equal('Let go to move to Top left');
    expect(f.handle.getBoundingClientRect().top, 'the live handle stays put').to.equal(before);
    expect(f.root.querySelector('.ml .s'), 'no strip: this is a move, not a swipe').to.equal(null);
    await input('move', innerWidth - 6, 6);
    expect(f.root.querySelector('.mv .z[data-near]').dataset.pos, 'it follows the finger').to.equal('top-right');
    await input('up', innerWidth - 6, 6);
    expect(await until(() => f.position === 'top-right')).to.equal(true);
    expect(f.root.querySelector('.mv')).to.equal(null);
    expect(await until(() => f.handle.getBoundingClientRect().top < 0), 'the circle is now clipped at the top edge').to.equal(true);
    expect(optionsOpen(f) || menuOpen(f), 'neither options nor the menu').to.equal(false);
    expect(JSON.parse(localStorage.getItem(`x3ui:v1:app:app:preferences:nook.${f.orientation}`))).to.equal('top-right');
  });

  it('hold, then drag, then cancel (a touch cancel): the nook stays where it was and nothing opens', async () => {
    const f = await ready(mount());
    const c = centre(f), where = f.position;
    await input('down', c.x, c.y);
    await sleep(TH.hold + 60);
    await input('move', 6, 6);
    expect(await until(() => f.root.querySelector('.mv .z'))).to.not.equal(null);
    if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0}); else await executeServerCommand('mouse', {type: 'up', x: 6, y: 6});
    await sleep(80);
    if (!TOUCH) { await sleep(0); } // the mouse release on a spot places it: Firefox has no touch cancel
    if (TOUCH) expect(f.position).to.equal(where);
    expect(await until(() => !f.root.querySelector('.mv'))).to.equal(true);
  });

  it('an interrupted move (the nook turns off mid-drag) places nothing', async () => {
    const f = await ready(mount());
    const c = centre(f), where = f.position;
    await input('down', c.x, c.y);
    await sleep(TH.hold + 60);
    await input('move', 6, 6);
    await until(() => f.root.querySelector('.mv .z'));
    f.setPref({enabled: false});
    await input('up', 6, 6);
    expect(await until(() => !f.root.querySelector('.mv'))).to.equal(true);
    f.setPref({enabled: true});
    await frames(2);
    expect(f.position).to.equal(where);
  });

  it('a diagonal swipe (P5.51: at a corner, up is a strip along the vertical edge) past 80 px opens the menu; a short slow one does not', async () => {
    const f = await ready(mount());
    await swipe(f, [[-8, -8], [-16, -16], [-24, -24], [-30, -30]], {between: 60});
    await sleep(80);
    expect(menuOpen(f), 'short and slow: nothing').to.equal(false);
    await swipe(f, [[-20, -20], [-45, -45], [-70, -70]]);
    expect(await until(() => menuOpen(f)), 'diagonal past 80 px').to.equal(true);
  });

  it('sliding back onto the origin cancels a menu swipe', async () => {
    const f = await ready(mount());
    await swipe(f, [[-30, -30], [-70, -70], [-30, -30], [-3, -3]]);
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
      expect(r.right, 'beside it, away from a right thumb').to.be.below(x + 4);
    }
    const cur = os[1].getBoundingClientRect();
    expect(Math.abs(cur.top + cur.height / 2 - y0), 'the current option is level with the finger when the options appear').to.be.below(8);
    await input('move', x, y0 - (FAST.dead + 2));
    expect(os[2].hasAttribute('data-hot'), 'one row up is the next option: no jump').to.equal(true);
    expect(drag.querySelector('.x3f-call').textContent, 'the magnified callout names it').to.equal('1.5×');
    await input('up', x, y0 - (FAST.dead + 2));
    expect(await until(() => speed === 1.5)).to.equal(true);
  });

  it('a range\'s gauge opens with its thumb, at the current value, level with the finger; the first move changes nothing until it travels', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 0);
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    const y0 = c.y - (FAST.lift + 10);
    await input('move', x, y0);
    const g = f.root.querySelector('.ml .x3f-drag .x3f-g');
    expect(g, 'the range gauge').to.be.ok;
    const r = g.getBoundingClientRect(), v = parseFloat(g.style.getPropertyValue('--v')) / 100;
    expect(Math.abs(r.bottom - v * r.height - y0), 'thumb level with the finger').to.be.below(6);
    expect(r.left + r.width / 2, 'beside it, clear of the fingertip').to.be.below(x - 20);
    await input('move', x, y0 - 3); // inside the dead zone: the value has not moved
    expect(parseFloat(g.style.getPropertyValue('--v')) / 100, 'no jump').to.equal(v);
    await input('move', x, y0 + 1);
    await input('up', x, y0 + 1);
    await sleep(60);
    expect(seek).to.equal(600);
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
    for (let d = 12; d <= 26 + TH.originR + TH.slotW * 2.5; d += 14) pts.push // slots count from where the strip appeared (the lock, 26 px out here)
    ([-d * Math.cos(a), -d * Math.sin(a)]);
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

  it('rest, slide up, travel up on a command\'s range param: the value bubble follows, release dispatches once with the payload; a command holds no value, so no Undo', async () => {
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
    await input('up', x, y0 - 60);
    expect(await until(() => ran.length > 0)).to.equal(true);
    expect(ran.length).to.equal(1);
    expect(ran[0][0]).to.equal('seek');
    expect(seek, 'up = more, from the default (the position)').to.be.above(600);
    await sleep(120);
    const toasts = document.querySelector('x3ui-toasts')?.shadowRoot;
    expect([...(toasts?.querySelectorAll('button') ?? [])].some(b => b.textContent === 'Undo')).to.equal(false);
  });

  it('rest, slide up, travel up on a range preference: release sets it once, with Undo when nook has a toast driver', async () => {
    offs.push(sp.preferences.define([{id: 't.vol', type: 'range', label: 'Volume', icon: 'volume', quick: 100, min: 0, max: 100, step: 1, default: 40}]));
    const vol = () => sp.preferences.cell('t.vol').getValue();
    const f = await ready(mount());
    expect(f.quick()[0].name).to.equal('t.vol');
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
    expect(bubble.textContent).to.not.contain('40');
    await input('up', x, y0 - 60);
    expect(await until(() => vol() > 40)).to.equal(true); // up = more
    expect(ran, 'no command ran').to.deep.equal([]);
    const toasts = () => document.querySelector('x3ui-toasts')?.shadowRoot;
    expect(await until(() => !!toasts()?.textContent.includes('Volume'))).to.equal(true);
    await Promise.all(toasts().getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); // measure after the enter motion
    await frames(2);
    const u = [...toasts().querySelectorAll('button')].find(b => b.textContent === 'Undo').getBoundingClientRect();
    await input('down', u.left + u.width / 2, u.top + u.height / 2); // a real tap (a fresh pointerdown disarms core's click guard)
    await input('up', u.left + u.width / 2, u.top + u.height / 2);
    expect(await until(() => vol() === 40)).to.equal(true);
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

  it('swipe sensitivity: gentle needs 26 px before a swipe counts; it is nook\'s own preference (not a command), stored for this app', async () => {
    const f = await ready(mount());
    expect(sp.preferences.cell('nook.sensitivity').getValue()).to.equal('normal');
    expect(sp.commands.get('nook.sensitivity')).to.equal(null);
    await sp.preferences.set('nook.sensitivity', 'gentle');
    expect(localStorage.getItem('x3ui:v1:app:app:preferences:nook.sensitivity')).to.equal('"gentle"', 'a preference of this app');
    const c = await swipe(f, [[-10, 0], [-20, 0]], {release: false});
    expect(strip(f), '20 px: not yet').to.equal(null);
    await input('move', c.x - 30, c.y);
    expect(strip(f), '30 px: the strip').to.not.equal(null);
    await input('up', c.x - 4, c.y);
    expect(f.quick().map(s => s.name)).to.not.include('nook.sensitivity');
  });

  it('M6: the menu opened by a swipe keeps its find field through composition (no rebuild)', async () => {
    const f = await ready(mount());
    await swipe(f, [[-15, -15], [-45, -45], [-75, -75]]);
    expect(await until(() => menuOpen(f))).to.equal(true);
    f.root.querySelector('x3ui-popover.menu .find').dispatchEvent(new MouseEvent('click', {bubbles: true})); // the search field is there once the search icon is pressed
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

  it('dispose removes the strip layer and the sheet', async () => {
    const f = mount();
    await frames(2);
    const layer = f.use(attach);
    await swipe(f, left(3));
    layer.dispose();
    expect(f.root.querySelector('.ml')).to.equal(null);
  });
});

/* ---- touch trial round 1 ---- */
const status = f => f.root.querySelector('.sr[role=status]');
const walk = (rules, fn) => [...rules].some(r => fn(r) || (r.cssRules && walk(r.cssRules, fn)));
const rule = (f, media, needle) => [...f.root.adoptedStyleSheets].some(s => walk(s.cssRules, r => r.conditionText?.includes(media) && r.cssText.toLowerCase().includes(needle.toLowerCase())));
const rgb = css => { const c = document.createElement('canvas').getContext('2d', {willReadFrequently: true}); c.fillStyle = '#000'; c.fillStyle = css; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
const lum = ([r, g, b]) => { const k = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * k(r) + 0.7152 * k(g) + 0.0722 * k(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('nook mobile: touch trial round 1', () => {
  it('the magnified value stays inside the viewport and off the finger, even at the top of the screen', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 0);
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    await input('move', x, c.y - 80);
    const fy = 30;
    await input('move', x, fy);
    const r = f.root.querySelector('.ml .x3f-call').getBoundingClientRect();
    expect(r.top, 'not above the screen').to.be.at.least(0);
    expect(r.left).to.be.at.least(0);
    expect(r.right).to.be.at.most(innerWidth);
    expect(r.bottom > fy - 12 && r.top < fy + 12 && r.left < x + 12 && r.right > x - 12, 'not under the finger').to.equal(false);
    await input('up', x, fy);
  });

  it('the strip keeps its clearance above the finger as the finger rises', async () => {
    const f = await ready(mount());
    const c = await swipe(f, [[-24, -10], [-48, -20]], {release: false});
    await sleep(60);
    const top = strip(f).getBoundingClientRect().top, gap = (c.y - 10) - strip(f).getBoundingClientRect().bottom;
    expect(gap, 'at least the 64 px of a level swipe, from where the finger is when it appears').to.be.at.least(60);
    await input('move', c.x - 66, c.y - 28);
    await sleep(60);
    expect(strip(f).getBoundingClientRect().top, 'the strip is settled: it does not move with the finger').to.equal(top);
    await input('up', c.x - 66, c.y - 28);
  });

  it('options too wide for the screen wrap to a second row, too many rows fall back to the menu, and Back is on the thumb side', async () => {
    const mk = n => ({name: 't.wide', label: 'Wide', icon: 'text', quick: 100, params: [{id: 'n', label: 'Wide', type: 'choice', default: 1, options: Array.from({length: n}, (_, i) => ({value: i + 1, label: `Long option label ${i + 1}`}))}], run() {}});
    const old = FAST.stripMax;
    try {
      FAST.stripMax = 12;
      let off = sp.commands.register([mk(6)]);
      let f = await ready(mount());
      let c = await swipe(f, left(3), {release: false});
      await input('move', slotX(f, 0), c.y);
      await input('up', slotX(f, 0), c.y);
      expect(await until(() => !!f.root.querySelector('.nf:popover-open'))).to.equal(true);
      const box = f.root.querySelector('.nf .x3f-strip'), r = box.getBoundingClientRect();
      expect(box.scrollWidth, 'no hidden scroll').to.be.at.most(box.clientWidth + 1);
      expect(r.left).to.be.at.least(0);
      expect(r.right).to.be.at.most(innerWidth);
      expect(r.height, 'two rows').to.be.above(80);
      const back = box.querySelector('[aria-label=Back]').getBoundingClientRect(), opts = [...box.querySelectorAll('button:not([aria-label=Back])')].map(b => b.getBoundingClientRect());
      expect(back.right, 'right hand: Back at the right end').to.be.at.least(Math.max(...opts.map(o => o.right)) - 1);
      f.root.querySelector('.nf').hidePopover();
      off();
      f.remove();

      off = sp.commands.register([mk(12)]);
      f = await ready(mount());
      c = await swipe(f, left(3), {release: false});
      await input('move', slotX(f, 0), c.y);
      await input('up', slotX(f, 0), c.y);
      expect(await until(() => menuOpen(f)), 'too many rows: the menu asks').to.equal(true);
      expect(f.root.querySelector('.nf:popover-open')).to.equal(null);
      off();
    } finally { FAST.stripMax = old; }
  });

  it('Back sits at the left end of the options for a left hand', async () => {
    const f = await ready(mount({hand: 'left'}));
    const c = await swipe(f, [[12, 0], [24, 0], [36, 0]], {release: false});
    await input('move', slotX(f, 3), c.y);
    await input('up', slotX(f, 3), c.y);
    expect(await until(() => !!f.root.querySelector('.nf:popover-open'))).to.equal(true);
    const bs = [...f.root.querySelectorAll('.nf .x3f-strip button')].map(b => [b.getAttribute('aria-label'), b.getBoundingClientRect().left]);
    expect(bs[0][0]).to.equal('Back');
    expect(bs[0][1]).to.equal(Math.min(...bs.map(b => b[1])));
  });

  it('a screen reader hears the lit slot and the cancel, and nothing once the gesture ends', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    expect(status(f).closest('[aria-hidden=true]'), 'outside the drawing layer').to.equal(null);
    expect(status(f).getAttribute('role')).to.equal('status');
    await input('move', slotX(f, 1), c.y);
    expect(await until(() => status(f).textContent === 'Let go to run Back 10 s')).to.equal(true);
    await input('move', slotX(f, 1) + 4, c.y);
    await sleep(300);
    expect(status(f).textContent, 'no repeat while it is the same slot').to.equal('Let go to run Back 10 s');
    await input('move', c.x, c.y);
    expect(await until(() => status(f).textContent === 'Let go to cancel')).to.equal(true);
    await input('up', c.x, c.y);
    expect(await until(() => status(f).textContent === '')).to.equal(true);
  });

  it('a screen reader hears the value while ranging', async () => {
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    const x = slotX(f, 0);
    await input('move', x, c.y);
    await sleep(FAST.dwell + 80);
    await input('move', x, c.y - 80);
    await input('move', x, c.y - 80 - FAST.dead - 60);
    expect(await until(() => /^Seek: \d+:\d\d$/.test(status(f).textContent), 1500), status(f).textContent).to.equal(true);
    await input('up', x, c.y - 80 - FAST.dead - 60);
  });

  it('a resize mid-swipe runs nothing', async () => {
    const f = await ready(mount());
    f.trace = true;
    const ends = [];
    f.addEventListener('x3ui-nook-trace', e => e.detail.end && ends.push(e.detail.end));
    const c = await swipe(f, left(3), {release: false});
    await input('move', slotX(f, 1), c.y);
    window.dispatchEvent(new Event('resize'));
    await frames(2);
    await input('up', slotX(f, 1), c.y);
    await sleep(80);
    expect(ends).to.deep.equal(['cancel']);
    expect(ran).to.deep.equal([]);
    expect(strip(f)).to.equal(null);
  });

  it('a drag that moved but never locked opens nothing; a tap does', async () => {
    const f = await ready(mount());
    await swipe(f, [[0, 14]]);
    await sleep(100);
    expect(menuOpen(f), 'down').to.equal(false);
    await swipe(f, [[14, 0]]);
    await sleep(100);
    expect(menuOpen(f), 'outward').to.equal(false);
    await swipe(f, [[-14, 0], [0, 0]]);
    await sleep(100);
    expect(menuOpen(f), 'back to the start').to.equal(false);
    await swipe(f, []);
    expect(await until(() => menuOpen(f)), 'a tap').to.equal(true);
  });

  it('a drift up before a clearly sideways swipe still becomes the strip; a diagonal stays the menu', async () => {
    const f = await ready(mount());
    const c = await swipe(f, [[-3, -12], [-50, -14], [-100, -14]], {release: false});
    expect(slots(f).length, 'the strip').to.be.greaterThan(0);
    await input('move', slotX(f, 1), c.y - 14);
    await input('up', slotX(f, 1), c.y - 14);
    expect(await until(() => ran.at(-1)?.[0] === 'back')).to.equal(true);
    await swipe(f, [[-30, -30], [-60, -60], [-90, -90]]);
    expect(await until(() => menuOpen(f)), 'diagonal 45 degrees').to.equal(true);
  });

  it('forced colours keep the strip boundary and selection, and reduced motion stops the scale (emulated)', async () => {
    const f = await ready(mount());
    expect(rule(f, 'forced-colors', 'Highlight'), 'selection').to.equal(true);
    expect(rule(f, 'forced-colors', '.x3f-g::after'), 'range fill').to.equal(true);
    try {
      await executeServerCommand('media', {forcedColors: 'active', reducedMotion: 'reduce'});
      const c = await swipe(f, left(3), {release: false});
      await input('move', slotX(f, 1), c.y);
      const s = strip(f), hotSlot = slots(f)[hot(f)];
      expect(getComputedStyle(s).borderTopWidth, 'forced colours: a system-colour boundary').to.equal('1px');
      expect(getComputedStyle(hotSlot).transitionDuration, 'reduced motion: no scale animation').to.equal('0s');
      expect(getComputedStyle(hotSlot).transform).to.equal('none');
      await input('up', slotX(f, 1), c.y);
    } finally { await executeServerCommand('media', {forcedColors: 'none', reducedMotion: 'no-preference'}).catch(() => {}); }
  });

  it('the hold ring is fully opaque while it grows and meets 3:1', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await input('down', c.x, c.y);
    await sleep(250);
    const cs = getComputedStyle(f.root.querySelector('.ml .rg'));
    expect(cs.opacity).to.equal('1');
    expect(contrast(rgb(cs.borderTopColor), rgb(getComputedStyle(f.handle).backgroundColor))).to.be.at.least(3);
    await input('up', c.x, c.y);
  });

  it('no tooltip names the nook during or after a touch gesture', async function () {
    if (!TOUCH) this.skip(); // a mouse gets its hover tooltip
    const f = await ready(mount());
    const c = await swipe(f, left(3), {release: false});
    await sleep(900);
    const open = () => [...document.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open'));
    expect(open(), 'during').to.equal(false);
    await input('up', c.x - 36, c.y);
    await sleep(200);
    expect(open(), 'after').to.equal(false);
  });

  it('the quick row exposes an unavailable command as aria-disabled with its reason; a sheet has no close icon (its grip closes it)', async () => {
    const off = sp.commands.register([{name: 't.off', label: 'Sync', icon: 'refresh', quick: 50, disabled: 'You are offline', run() {}}]);
    try {
      const f = await ready(mount());
      await f.open('menu');
      const m = f.root.querySelector('x3ui-popover.menu'), b = m.querySelector('.qr [data-name="t.off"]');
      expect(b.getAttribute('aria-disabled')).to.equal('true');
      expect(b.getAttribute('aria-description')).to.equal('You are offline');
      expect(m.querySelector('.qr [data-name="t.back"]').hasAttribute('aria-disabled')).to.equal(false);
      f.close();
      await sleep(150);
      m.setAttribute('presentation', 'sheet');
      await f.open('menu');
      expect(await until(() => m.matches(':state(sheet)'))).to.equal(true);
      expect(m.querySelector('.cl').checkVisibility(), 'no ✕ on a phone sheet').to.equal(false);
      expect(m.querySelector('.find').getBoundingClientRect().width, 'the header icons are 44 px').to.be.at.least(44);
    } finally { off(); }
  });

  it('nook options use the menu row styles and show a switch\'s state', async () => {
    const f = await ready(mount());
    await f.setPref({haptics: true});
    await frames(2);
    await f.open('options');
    const m = f.root.querySelector('x3ui-menu'), items = [...m.querySelectorAll('[role^=menuitem]')];
    const cs = getComputedStyle(items.find(b => b.textContent.includes('Quick items')));
    expect(cs.borderTopWidth, 'no UA button border').to.equal('0px');
    expect(cs.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    const vib = items.find(b => b.textContent.includes('Vibration'));
    if (vib) {
      expect(vib.getAttribute('aria-checked')).to.equal('true');
      expect(getComputedStyle(vib, '::before').content).to.contain('✓');
    }
  });

  it('range and panel controls in the tap presentations are 44 px high', async () => {
    const f = await ready(mount());
    const {present} = await import('../../src/compositions/nook/present.js');
    const u = ui;
    await present(f, sp.commands.get('t.seek'), {ui: u, input: 'touch-tap', at: {x: 300, y: 400}});
    const slider = f.root.querySelector('.nf input[type=range]');
    expect(slider, 'the range strip').to.not.equal(null);
    expect(slider.getBoundingClientRect().height).to.be.at.least(44);
    f.root.querySelector('.nf').hidePopover();
    await present(f, {name: 't.panel', label: 'Panel', enabled: true, params: [{id: 'a', label: 'Amount', type: 'range', min: 0, max: 10, default: 3}, {id: 'b', label: 'On', type: 'toggle', default: true}], run() {}}, {ui: u, input: 'touch-tap', at: {x: 300, y: 400}});
    const rows = [...f.root.querySelectorAll('.nfp label')];
    expect(rows.length).to.equal(2);
    for (const r of rows) expect(r.getBoundingClientRect().height).to.be.at.least(44);
    f.root.querySelector('.nf').hidePopover();
  });
});

/* ---- touch trial round 2 (P5.35): a phone-sized page of its own (an iframe: its own width, height and package) ---- */
const rigs = [];
async function phoneRig({width = 390, height = 700, hand = 'right', touch = true, six = false, groups = false} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;width:${Math.min(width, innerWidth)}px;height:${Math.min(height, innerHeight)}px;border:0;background:white`; // inside the test page: real input reaches only what is on screen
  fr.srcdoc = '<!doctype html><html><head></head><body style="margin:0"></body></html>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, u = install(doc), s = commandSystem(u), t = installToast(u), n = installNook(u, {commands: s.commands, preferences: s.preferences, toast: t});
  if (touch) { const env = u.env; u.env = () => ({...env(), touch: true}); } // the quick slots by room, as on a phone
  const log = [], seekV = cell(600), speedV = cell(1), darkV = cell(false);
  s.commands.register([
    {name: 'r.play', label: 'Play', icon: 'play', quick: 99, ...(groups && {group: 'Playback'}), run: () => log.push(['play'])},
    {name: 'r.back', label: 'Back 15 seconds', icon: 'back', quick: 90, ...(groups && {group: 'Playback'}), run: () => log.push(['back'])},
    {name: 'r.seek', label: 'Seek', icon: 'forward', quick: 85, ...(groups && {group: 'Listening'}), run: p => { seekV.setValue(p.time); log.push(['seek', p.time]); },
      params: [{id: 'time', label: 'Seek', type: 'range', min: 0, max: 3600, step: 5, default: seekV}]},
    {name: 'r.speed', label: 'Speed', icon: 'speed', quick: 70, ...(groups && {group: 'Listening'}), run: p => { speedV.setValue(p.speed); log.push(['speed', p.speed]); },
      params: [{id: 'speed', label: 'Speed', type: 'choice', default: speedV, options: [0.8, 1, 1.25, 1.5, 2].map(v => ({value: v, label: `${v}×`}))}]},
    ...(six ? [{name: 'r.mark', label: 'Bookmark', icon: 'bookmark', quick: 30, run: () => log.push(['mark'])}] : []),
  ]);
  // Dark reading is a preference with `quick`: a toggle that flips on release
  s.preferences.define([{id: 'r.dark', type: 'toggle', label: 'Dark reading', icon: 'dark', quick: 40, ...(groups && {group: 'Display'}), default: false}]);
  const dc = s.preferences.cell('r.dark');
  dc.onDirty(() => { const v = dc.getValue(); if (v !== darkV.getValue()) { darkV.setValue(v); log.push(['dark', v]); } });
  localStorage.setItem('x3ui:v1:app:app:preferences:nook.hinted', 'true');
  doc.body.innerHTML = `<x3ui-nook-frame app="p" optional hand="${hand}"><main style="block-size:100vh"></main></x3ui-nook-frame>`;
  const f = doc.querySelector('x3ui-nook-frame');
  expect(await until(() => !!f.handle), 'the nook is up').to.equal(true);
  const layer = f.use(attach);
  await frames(2);
  const rig = {fr, win: fr.contentWindow, doc, f, ui: u, log, sp: s, tidy() {
    t.clear(); // a toast still showing would time out after its window is gone
    layer.dispose(); f.remove();
    for (const d of [n, t, s.commands, s.bindings, s.flags]) d.dispose();
    install(doc).dispose();
    fr.remove();
  }};
  rigs.push(rig);
  return rig;
}
afterEach(() => { for (const r of rigs.splice(0)) r.tidy(); });

describe('nook mobile: touch trial round 2 (P5.35)', () => {
  it('slotAt: past the strip by more than half a slot cancels, and a strip that ends near the screen edge cancels from halfway to the edge', () => {
    const w = 56, end = TH.originR + 5 * w;
    expect(slotAt(end + 10, 5, -1, w), 'over the last slot').to.equal(4);
    expect(slotAt(end + w / 2 - 1, 5, -1, w), 'not yet half a slot past').to.equal(4);
    expect(slotAt(end + w / 2 + 1, 5, -1, w), 'past half a slot').to.equal(-1);
    expect(slotAt(end + 10, 5, -1, w, end + 20), 'the edge is 20 px beyond the strip: 10 px past is halfway').to.equal(4);
    expect(slotAt(end + 11, 5, -1, w, end + 20), 'past halfway to the edge').to.equal(-1);
    expect(slotAt(end + 8, 5, -1, w, end + 100), 'far from the edge: still half a slot').to.equal(4);
  });

  it('phone-r2-1: dragging on to the far screen edge, past a strip clamped against it, cancels and runs nothing', async () => {
    for (const [width, hand] of [[390, 'right'], [390, 'left'], [320, 'right']]) {
      const r = await phoneRig({width, hand}), f = r.f, c = centre(f), dir = hand === 'right' ? -1 : 1;
      await input('down', c.x, c.y);
      for (const dx of [12, 24, 40, 70, 110]) await input('move', c.x + dir * dx, c.y - 6);
      const last = slots(f).length - 1;
      await input('move', slotX(f, last), c.y - 6);
      expect(hot(f), `${width} ${hand}: over the last slot it is lit`).to.equal(last);
      const edge = hand === 'right' ? 4 : width - 4;
      await input('move', edge, c.y - 6);
      expect(hot(f), `${width} ${hand}: at the screen edge nothing is lit`).to.equal(-1);
      expect(f.root.querySelector('.ml .c')?.textContent, `${width} ${hand}`).to.equal('Let go to cancel');
      await input('up', edge, c.y - 6);
      await sleep(80);
      expect(r.log, `${width} ${hand}: nothing ran`).to.deep.equal([]);
      r.tidy(); rigs.length = 0;
    }
  });

  it('phone-r2-2: slide-up options near the top of a short screen keep 36 px apart, and the raised slot stays on screen', async () => {
    const r = await phoneRig({height: 408}), f = r.f, c = centre(f);
    await input('down', c.x, c.y);
    for (const dx of [12, 24, 40, 70]) await input('move', c.x - dx, c.y - 6);
    const x = slotX(f, 3); // Speed
    await input('move', x, c.y - 6);
    expect(f.root.querySelector('.ml .c').textContent).to.contain('Speed');
    await sleep(FAST.dwell + 80);
    for (const dy of [50, 90, 130, 143]) await input('move', x, c.y - 6 - dy);
    const os = [...f.root.querySelectorAll('.ml .x3f-o')];
    expect(os, 'the five speeds').to.have.length(5);
    const ys = os.map(e => parseFloat(e.style.top)).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1], `gap ${i}`).to.be.at.least(35.9);
    expect(ys[0], 'the top one on screen').to.be.at.least(8 + 16);
    const tops = os.map(e => e.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    for (let i = 1; i < tops.length; i++) expect(tops[i].top, `option ${i} starts below option ${i - 1}`).to.be.at.least(tops[i - 1].bottom - 1);
    const hotSlot = slots(f).find(e => e.hasAttribute('data-hot'));
    expect(hotSlot.getBoundingClientRect().top, 'the raised slot is not cut off').to.be.at.least(8);
    await input('up', x, c.y - 6 - 143);
  });

  it('nt2-tab-1: the menu\'s quick row shows every quick item, none cut off or hidden behind a scroll, slot 1 first in reading order (popover and sheet)', async () => {
    for (const [width, hand] of [[820, 'right'], [820, 'left'], [430, 'right']]) {
      const r = await phoneRig({width, hand, height: width > 600 ? 900 : 800, six: true}), f = r.f;
      await f.open('menu');
      const q = f.root.querySelector('x3ui-popover.menu .qr');
      expect(await until(() => q.getBoundingClientRect().width > 0 && f.root.querySelector('x3ui-popover.menu').open)).to.equal(true);
      await sleep(250);
      const box = q.getBoundingClientRect(), bs = [...q.children], rects = bs.map(b => b.getBoundingClientRect());
      expect(bs.length, `${width}: six items`).to.equal(6);
      expect(q.scrollWidth, `${width}: nothing to scroll`).to.be.at.most(q.clientWidth);
      for (const [i, b] of rects.entries()) {
        expect(b.left, `${width} ${hand}: item ${i} inside the row (left)`).to.be.at.least(box.left - 0.5);
        expect(b.right, `${width} ${hand}: item ${i} inside the row (right)`).to.be.at.most(box.right + 0.5);
        expect(b.width, `${width}: item ${i} at least 44 px`).to.be.at.least(44);
      }
      const first = rects[0], second = rects[1];
      expect(first.left < second.left, `${width} ${hand}: slot 1 first, in reading order like the groups below`).to.equal(true);
      r.tidy(); rigs.length = 0;
    }
  });

  it('nt2-a11y-2: on a wide screen tapping the nook opens the popover with focus in it (the sheet already took it)', async () => {
    const r = await phoneRig({width: 820, height: 900}), f = r.f;
    await f.open('menu');
    const pop = f.root.querySelector('x3ui-popover.menu');
    expect(await until(() => pop.open)).to.equal(true);
    expect(pop.presentation).to.equal('popover');
    expect(await until(() => f.root.activeElement === pop), 'focus is in the menu, not left on the nook').to.equal(true);
  });

  it('the parameter panel and the option strip use the system\'s buttons and one outline (the nook root adopts the reset)', async () => {
    const r = await phoneRig(), f = r.f;
    const {present} = await import('../../src/compositions/nook/present.js');
    await present(f, {name: 't.panel', label: 'Panel', enabled: true, params: [{id: 'a', label: 'Amount', type: 'range', min: 0, max: 10, default: 3}, {id: 'b', label: 'On', type: 'toggle', default: true}], run() {}}, {ui: r.ui, input: 'touch-tap', at: {x: 300, y: 400}});
    for (const b of f.root.querySelectorAll('.nfp footer button')) expect(getComputedStyle(b).borderTopWidth, b.textContent).to.equal('0px');
    f.root.querySelector('.nfp').hidePopover();
    await present(f, r.sp.commands.get('r.speed'), {ui: r.ui, input: 'touch-tap', at: {x: 300, y: 400}});
    const nf = [...f.root.querySelectorAll('.nf')].find(x => !x.classList.contains('nfp'));
    expect(getComputedStyle(nf).boxShadow).to.equal('none');
    expect(getComputedStyle(nf).borderRadius).to.equal('0px');
  });
});

describe('nook mobile: touch trial round 3 (P5.37)', () => {
  it('nt3-a11y-1 / nt3-tab-2: Vibration is a checkbox item that flips; Swipe sensitivity is a radio group', async () => {
    const r = await phoneRig(), f = r.f;
    r.win.matchMedia = q => ({matches: /any-pointer:\s*coarse/.test(q), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}});
    Object.defineProperty(r.win.navigator, 'vibrate', {value: () => true, configurable: true});
    await f.open('options');
    const m = f.root.querySelector('x3ui-menu');
    expect(await until(() => m.open)).to.equal(true);
    const top = [...m.querySelectorAll(':scope > button')], vib = top.find(b => b.textContent.includes('Vibration'));
    expect(vib.getAttribute('role'), 'an on/off option').to.equal('menuitemcheckbox');
    expect(vib.getAttribute('aria-checked')).to.equal('true');
    const groups = [...m.querySelectorAll(':scope > x3ui-menu')].filter(sub => sub.querySelector(':scope > [aria-checked]'));
    expect(groups.map(g => g.getAttribute('label')).sort()).to.deep.equal(['Swipe sensitivity']);
    for (const g of groups) for (const b of g.querySelectorAll(':scope > [aria-checked]')) expect(b.getAttribute('role'), `${g.getAttribute('label')}: ${b.textContent}`).to.equal('menuitemradio');
    vib.click();
    expect(await until(() => f.prefs.haptics === false), 'it flips').to.equal(true);
  });

  it('nt3-phone-2: a range strip left open closes when the next swipe starts on the nook', async () => {
    const r = await phoneRig(), f = r.f, c = centre(f);
    await input('down', c.x, c.y);
    for (const dx of [12, 24, 40, 70, 110]) await input('move', c.x - dx, c.y - 6);
    await input('move', slotX(f, 2), c.y - 6); // Seek
    await input('up', slotX(f, 2), c.y - 6);
    expect(await until(() => !!f.root.querySelector('.nf:popover-open')), 'the range strip is open').to.equal(true);
    await input('down', c.x, c.y);
    expect(f.root.querySelector('.nf:popover-open'), 'the new gesture replaced it').to.equal(null);
    await input('up', c.x, c.y);
  });

  it('nt3-a11y-4: the touch popover on a wide screen has a named Close that closes it and puts focus back', async () => {
    const r = await phoneRig({width: 820, height: 900}), f = r.f;
    await f.open('menu');
    const pop = f.root.querySelector('x3ui-popover.menu');
    expect(await until(() => pop.open)).to.equal(true);
    expect(pop.presentation).to.equal('popover');
    const close = pop.querySelector('.cl');
    expect(close.checkVisibility(), 'shown on touch').to.equal(true);
    expect(close.getAttribute('aria-label')).to.equal('Close');
    expect(close.getBoundingClientRect().height).to.be.at.least(44);
    close.click();
    expect(await until(() => !pop.open)).to.equal(true);
  });

  it('a menu on a screen with a keyboard and mouse has a close icon in its header', async () => {
    const r = await phoneRig({width: 820, height: 900, touch: false}), f = r.f;
    await f.open('menu');
    const pop = f.root.querySelector('x3ui-popover.menu');
    expect(await until(() => pop.open)).to.equal(true);
    expect(pop.querySelector('.cl').checkVisibility()).to.equal(true);
  });
});

describe('nook mobile: quick items across, groups down (P5.51)', () => {
  const pop = f => f.root.querySelector('x3ui-popover.menu');
  const strips = f => [...f.root.querySelectorAll('.ml .s')];
  const mid = e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
  const CORNERS = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
  const sign = spot => ({ix: spot.endsWith('left') ? 1 : -1, iy: spot.startsWith('top') ? 1 : -1});
  const nOf = f => f.root.querySelector('.ml').dataset.n;
  const chips = f => [...strip(f).children];

  it('swipeAt: the cones from the axes, the diagonal between them, the same at every spot', () => {
    expect(TH.band, 'the default cone').to.equal(30);
    const dir = deg => [-Math.cos(deg * Math.PI / 180) * 50, -Math.sin(deg * Math.PI / 180) * 50]; // bottom-right: up and to the left
    expect(swipeAt('bottom-right', ...dir(0)).strip).to.equal('quick');
    expect(swipeAt('bottom-right', ...dir(25)).strip).to.equal('quick');
    expect(swipeAt('bottom-right', ...dir(35)).kind, 'between: the diagonal').to.equal('menu');
    expect(swipeAt('bottom-right', ...dir(55)).kind).to.equal('menu');
    expect(swipeAt('bottom-right', ...dir(65)).strip).to.equal('groups');
    expect(swipeAt('bottom-right', ...dir(90)).strip).to.equal('groups');
    expect(swipeAt('bottom-right', ...dir(40), 45).strip, 'a wider cone is tunable').to.equal('quick');
  });

  for (const spot of CORNERS) {
    it(`${spot}: across is the quick items, down the edge is the groups, a group expands into its items, the diagonal is the menu`, async () => {
      const r = await phoneRig({groups: true}), f = r.f, {ix, iy} = sign(spot);
      await f.setPosition(spot);
      await frames(2);
      const c = centre(f);
      // horizontally: the quick items, slot 1 nearest the corner
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x + ix * d, c.y + iy * 3);
      let sl = slots(f);
      expect(sl, 'quick strip').to.have.length(f.quick().length);
      expect(strip(f).hasAttribute('data-v') || strip(f).hasAttribute('data-g'), 'it runs across').to.equal(false);
      expect(Math.abs(mid(sl[0]).x - c.x) < Math.abs(mid(sl[1]).x - c.x), 'slot 1 nearest the corner').to.equal(true);
      expect(nOf(f)).to.equal(iy > 0 ? 'd' : 'u');
      await input('move', c.x, c.y); // back to the origin cancels
      await input('up', c.x, c.y);
      await sleep(40);
      expect(r.log).to.have.length(0);
      // vertically: the groups, one chip each, in the menu's order, nearest the corner first
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y + iy * d);
      sl = chips(f);
      expect(strip(f).hasAttribute('data-g'), 'the groups strip').to.equal(true);
      expect(sl.map(e => e.textContent)).to.deep.equal(['Playback', 'Listening', 'Display']);
      expect(Math.sign(mid(sl[1]).y - mid(sl[0]).y), 'running inward').to.equal(iy);
      expect(Math.abs(mid(sl[0]).y - c.y) < Math.abs(mid(sl[1]).y - c.y), 'the first group nearest the corner').to.equal(true);
      expect(nOf(f)).to.equal(ix > 0 ? 'r' : 'l');
      expect((strip(f).getBoundingClientRect()[ix > 0 ? 'left' : 'right'] - c.x) * ix, 'beside the finger, clear of the thumb pad').to.be.at.least(34);
      expect(strip(f).getBoundingClientRect().left).to.be.at.least(0);
      expect(strip(f).getBoundingClientRect().right).to.be.at.most(r.win.innerWidth + 1);
      await input('move', c.x, mid(sl[1]).y);
      expect(hot(f)).to.equal(1);
      expect(f.root.querySelector('.ml .c').hidden, 'the chip already shows its name: no callout repeating it').to.equal(true);
      expect(await until(() => (status(f)?.textContent ?? '').includes('Listening')), 'the live region still says it').to.equal(true);
      await input('move', c.x, c.y);
      await input('up', c.x, c.y);
      await sleep(40);
      expect(r.log, 'cancelled').to.have.length(0);
      // rest on Playback, slide inward: its items open level with it; release on Back runs it
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y + iy * d);
      const g0 = mid(chips(f)[0]);
      await input('move', c.x, g0.y);
      await sleep(FAST.dwell + 80);
      expect(chips(f)[0].hasAttribute('data-armed'), 'armed').to.equal(true);
      const caret = e => r.win.getComputedStyle(e, '::after');
      expect([caret(chips(f)[0]).transform, caret(chips(f)[0]).insetInlineStart, caret(chips(f)[0]).insetInlineEnd], 'the armed chip\'s caret sits like the others\'')
        .to.deep.equal([caret(chips(f)[1]).transform, caret(chips(f)[1]).insetInlineStart, caret(chips(f)[1]).insetInlineEnd]);
      expect(await until(() => status(f).textContent.startsWith('Let go to open Playback')), status(f).textContent).to.equal(true);
      const x0 = c.x + ix * (FAST.lift + 10);
      await input('move', x0, g0.y);
      expect(strips(f), 'the items strip beside the groups').to.have.length(2);
      expect([...f.root.querySelectorAll('.ml .c')].at(-1).textContent, 'the group is named, not a cancel, until the finger moves on').to.equal('Playback');
      expect([...f.root.querySelectorAll('.ml .o')].at(-1).hasAttribute('data-hot'), 'no red cancel ring while expanding').to.equal(false);
      const it = [...strips(f)[1].children];
      expect(it).to.have.length(2); // Play, Back
      const ib = strips(f)[1].getBoundingClientRect(), fy = g0.y;
      expect(x0 >= ib.left && x0 <= ib.right && fy >= ib.top && fy <= ib.bottom, 'the items do not run under the fingertip').to.equal(false);
      expect((ib[ix > 0 ? 'left' : 'right'] - x0) * ix, 'starts inward of the fingertip').to.be.at.least(18);
      expect(Math.abs((ib.top + ib.bottom) / 2 - g0.y), 'level with the rested chip').to.be.at.most(4);
      const mark = [...f.root.querySelectorAll('.ml .o')].at(-1);
      expect(r.win.getComputedStyle(mark).display, 'no cancel mark where letting go opens the group').to.equal('none');
      expect(status(f).textContent, 'the status keeps saying what letting go does').to.match(/^Let go to open Playback/);
      expect(Math.sign(mid(it[0]).x - x0), 'running inward from the finger').to.equal(ix);
      expect(strips(f)[0].hasAttribute('data-dim'), 'the groups dim').to.equal(true);
      const b = mid(it[1]);
      await input('move', b.x, g0.y);
      expect(it[1].hasAttribute('data-hot')).to.equal(true);
      await input('up', b.x, g0.y);
      await sleep(60);
      expect(r.log.at(-1)).to.deep.equal(['back']);
      // diagonally: the menu
      await input('down', c.x, c.y);
      for (const d of [20, 50, 90, 130]) await input('move', c.x + ix * d, c.y + iy * d);
      expect(strips(f), 'no strip on a diagonal').to.have.length(0);
      await input('up', c.x + ix * 130, c.y + iy * 130);
      expect(await until(() => pop(f)?.open)).to.equal(true);
      f.close();
    });
  }

  it('strip radii nest: the active item at the end of a strip has the container\'s radius minus its padding, and no scale', async () => {
    const r = await phoneRig({groups: true}), f = r.f, c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    const sl = chips(f);
    await input('move', c.x, mid(sl.at(-1)).y);
    const el = sl.at(-1), cs = getComputedStyle(strip(f)), is = getComputedStyle(el);
    expect(el.hasAttribute('data-hot')).to.equal(true);
    expect(parseFloat(is.borderTopLeftRadius)).to.equal(parseFloat(cs.borderTopLeftRadius) - parseFloat(cs.paddingTop));
    expect(is.transform, 'the highlight stays inside the container').to.equal('none');
    await input('move', c.x, c.y);
    await input('up', c.x, c.y);
  });

  for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left-center', 'right-center']) {
    for (const kind of ['quick', 'groups']) {
      it(`${spot}: the ${kind} strip appears by the finger, whole on screen, and the fingertip never covers it`, async () => {
        const r = await phoneRig({groups: true}), f = r.f, W = r.win.innerWidth, H = r.win.innerHeight;
        await f.setPosition(spot);
        await frames(2);
        const c = centre(f);
        const ix = spot.includes('left') ? 1 : spot.includes('right') ? -1 : c.x < W / 2 ? 1 : -1, iy = spot.startsWith('top') ? 1 : spot.startsWith('bottom') ? -1 : 1;
        await input('down', c.x, c.y);
        let last = c;
        for (const d of [12, 24, 40, 70]) { last = kind === 'quick' ? {x: c.x + ix * d, y: c.y + (spot.endsWith('center') && !spot.startsWith('top') && !spot.startsWith('bottom') ? 0 : iy * 3)} : {x: c.x + ix * 3, y: c.y + iy * d}; await input('move', last.x, last.y); }
        expect(strip(f), 'a strip').to.be.ok;
        expect(strip(f).hasAttribute('data-g'), kind).to.equal(kind === 'groups');
        const R = strip(f).getBoundingClientRect();
        expect(R.left, 'inside on the left').to.be.at.least(-1);
        expect(R.right, 'inside on the right').to.be.at.most(W + 1);
        expect(R.top, 'inside at the top').to.be.at.least(-1);
        expect(R.bottom, 'inside at the bottom').to.be.at.most(H + 1);
        const dx = Math.max(R.left - last.x, 0, last.x - R.right), dy = Math.max(R.top - last.y, 0, last.y - R.bottom);
        expect(Math.hypot(dx, dy), 'the fingertip is not on or at the strip').to.be.at.least(30);
        const a = f.root.querySelector('.ml .o').getBoundingClientRect(); // where it was anchored: the finger when it appeared, not the handle
        expect(Math.hypot(a.left + a.width / 2 - c.x, a.top + a.height / 2 - c.y), 'anchored on the finger').to.be.above(5);
        await input('move', c.x, c.y);
        await input('up', c.x, c.y);
        await sleep(30);
      });
    }
  }

  it('sliding back out of an expanded group returns to the groups; release there cancels', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    const c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    const g0 = mid(chips(f)[0]);
    await input('move', c.x, g0.y);
    await sleep(FAST.dwell + 80);
    await input('move', c.x - FAST.lift - 10, g0.y);
    expect(strips(f)).to.have.length(2);
    await input('move', c.x - FAST.lift + 40, g0.y); // back past where the items began
    expect(strips(f), 'the items are gone').to.have.length(1);
    expect(strip(f).hasAttribute('data-dim')).to.equal(false);
    await input('move', c.x, c.y);
    await input('up', c.x, c.y);
    await sleep(40);
    expect(r.log).to.have.length(0);
  });

  it('the phone menu\'s Nook group: Swipe sensitivity is a preference (in the options, not a tile), and there is no Nook options tile repeating the header button', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    await f.open('menu');
    expect(await until(() => pop(f)?.open)).to.equal(true);
    const t = name => [...pop(f).querySelectorAll('.groups .tile')].find(x => x.dataset.name === name);
    expect(await until(() => t('nook.move'))).to.be.ok;
    expect(t('nook.sensitivity'), 'a preference without `quick`: not in the grid').to.equal(undefined);
    expect(t('r.dark').getAttribute('aria-pressed'), 'a toggle preference tile, in its group').to.equal('false');
    expect(t('nook.options'), 'no tile for what the header button does').to.equal(undefined);
    expect(t('nook.move').firstChild.getAttribute('key')).to.equal('move');
    f.close();
  });

  it('rest on a group, slide inward, and let go before choosing an item: the group opens (the cancel mark shows only where letting go cancels)', async () => {
    const r = await phoneRig({groups: true}), f = r.f, c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    const g0 = mid(chips(f)[0]);
    await input('move', c.x, g0.y);
    await sleep(FAST.dwell + 80);
    await input('move', c.x - FAST.lift - 10, g0.y);
    expect(strips(f)).to.have.length(2);
    const mark = [...f.root.querySelectorAll('.ml .o')].at(-1), say = () => status(f).textContent;
    expect(r.win.getComputedStyle(mark).display, 'no mark at the origin').to.equal('none');
    expect(await until(() => say().startsWith('Let go to open Playback')), say()).to.equal(true);
    const it = [...strips(f)[1].children];
    await input('move', c.x - FAST.lift - 10 - 190, g0.y); // far past the items
    expect(r.win.getComputedStyle(mark).display, 'the mark is back where it would cancel').to.not.equal('none');
    expect(it).to.have.length(2);
    await input('move', c.x - FAST.lift - 10, g0.y);
    await input('up', c.x - FAST.lift - 10, g0.y);
    expect(await until(() => pop(f)?.open), 'let go on the origin: the group\'s menu').to.equal(true);
    f.close();
  });

  it('release on a group opens the menu; release on a dimmed item says why', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    const c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    const g1 = mid(chips(f)[1]);
    await input('move', c.x, g1.y);
    await input('up', c.x, g1.y);
    expect(await until(() => pop(f)?.open), 'a group chip: the menu').to.equal(true);
    f.close();
    r.sp.commands.register([{name: 'r.nope', label: 'Nope', icon: 'close', group: 'Playback', quick: 1, disabled: true, unavailable: 'Not now', run: () => r.log.push(['nope'])}]);
    await frames(2);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    const g0 = mid(chips(f)[0]);
    await input('move', c.x, g0.y);
    await sleep(FAST.dwell + 80);
    await input('move', c.x - FAST.lift - 10, g0.y);
    const it = [...strips(f)[1].children], i = it.findIndex(e => e.hasAttribute('data-off'));
    expect(i, 'the unavailable item is dimmed in place').to.be.above(-1);
    await input('move', mid(it[i]).x, g0.y);
    expect([...f.root.querySelectorAll('.ml .c')].at(-1).textContent, 'its reason is the caption').to.contain('Not now');
    await input('up', mid(it[i]).x, g0.y);
    await sleep(60);
    expect(r.log).to.have.length(0);
  });

  it('rest on a choice in an expanded group, then slide inward: its options open across the items strip (above at the bottom, below at the top)', async () => {
    for (const spot of ['bottom-right', 'top-left']) {
      const r = await phoneRig({groups: true}), f = r.f, {ix, iy} = sign(spot);
      await f.setPosition(spot);
      await frames(2);
      const c = centre(f);
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y + iy * d);
      const g1 = mid(chips(f)[1]); // Listening: Seek, Speed
      await input('move', c.x, g1.y);
      await sleep(FAST.dwell + 80);
      const x0 = c.x + ix * (FAST.lift + 10);
      await input('move', x0, g1.y);
      const it = [...strips(f)[1].children];
      const sp = mid(it[1]); // Speed
      await input('move', sp.x, g1.y);
      await sleep(FAST.dwell + 80);
      expect(it[1].hasAttribute('data-armed'), `${spot}: the choice is armed`).to.equal(true);
      const y1 = g1.y + iy * (FAST.lift + 10);
      await input('move', sp.x, y1);
      const os = [...f.root.querySelectorAll('.ml .x3f-o')];
      expect(os, `${spot}: the options`).to.have.length(5);
      expect(Math.min(...os.map(o => Math.abs(o.getBoundingClientRect().top + o.getBoundingClientRect().height / 2 - y1))), `${spot}: the current option is level with the finger`).to.be.below(10);
      const r2 = os[2].getBoundingClientRect(), oy = r2.top + r2.height / 2; // travel by rows: the option the finger reaches
      await input('move', sp.x, oy);
      expect(os[2].hasAttribute('data-hot')).to.equal(true);
      await input('up', sp.x, oy);
      await sleep(60);
      expect(r.log.at(-1), spot).to.deep.equal(['speed', 1.25]);
      r.tidy(); rigs.splice(rigs.indexOf(r), 1);
    }
  });

  it('a left edge middle: across (inward) is the quick items; up or down the edge is the groups, whichever way; the diagonal is the menu', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    await f.setPosition('left-center');
    await frames(2);
    const c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x + d, c.y + 3);
    expect(slots(f), 'quick items inward').to.have.length(f.quick().length);
    expect(strip(f).hasAttribute('data-g')).to.equal(false);
    await input('move', c.x, c.y); await input('up', c.x, c.y); await sleep(40);
    for (const dir of [-1, 1]) {
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x + 3, c.y + dir * d);
      expect(strip(f).hasAttribute('data-g'), `dir ${dir}: groups`).to.equal(true);
      const sl = chips(f);
      expect(Math.sign(mid(sl[1]).y - mid(sl[0]).y), `dir ${dir}: slot 1 nearest the handle`).to.equal(dir);
      const g0 = mid(sl[0]);
      await input('move', c.x + 3, g0.y);
      await sleep(FAST.dwell + 80);
      await input('move', c.x + FAST.lift + 30, g0.y); // the swipe line now runs through the finger where the strip appeared
      expect(strips(f), `dir ${dir}: expanded`).to.have.length(2);
      await input('move', mid([...strips(f)[1].children][0]).x, g0.y);
      await input('up', mid([...strips(f)[1].children][0]).x, g0.y);
      await sleep(60);
      expect(r.log.at(-1), `dir ${dir}: Play ran`).to.deep.equal(['play']);
    }
    await input('down', c.x, c.y);
    for (const d of [20, 50, 90, 130]) await input('move', c.x + d, c.y - d);
    await input('up', c.x + 130, c.y - 130);
    expect(await until(() => pop(f)?.open)).to.equal(true);
    expect(pop(f).getAttribute('placement')).to.equal('right');
  });

  it('a bottom edge middle (landscape): along the bottom either way is the quick items; inward (up) is the groups, expanding to the right', async () => {
    const r = await phoneRig({width: 700, height: 390, groups: true}), f = r.f;
    expect(f.orientation).to.equal('landscape');
    await f.setPosition('bottom-center');
    await frames(2);
    const c = centre(f);
    for (const dir of [-1, 1]) {
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x + dir * d, c.y - 3);
      const sl = slots(f);
      expect(sl.length, `dir ${dir}: quick`).to.be.above(0);
      expect(Math.sign(mid(sl[1]).x - mid(sl[0]).x), `dir ${dir}: slot 1 nearest the origin`).to.equal(dir);
      await input('move', c.x, c.y); await input('up', c.x, c.y); await sleep(40);
    }
    await input('down', c.x, c.y);
    for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
    expect(strip(f).hasAttribute('data-g'), 'groups').to.equal(true);
    expect(strip(f).getBoundingClientRect().left, 'to the right of the finger').to.be.above(c.x);
    const g0 = mid(chips(f)[0]);
    await input('move', c.x, g0.y);
    await sleep(FAST.dwell + 80);
    await input('move', c.x + FAST.lift + 10, g0.y);
    const it = [...strips(f)[1].children];
    expect(Math.sign(mid(it[1]).x - mid(it[0]).x), 'items run to the right').to.equal(1);
    await input('move', mid(it[0]).x, g0.y);
    await input('up', mid(it[0]).x, g0.y);
    await sleep(60);
    expect(r.log.at(-1)).to.deep.equal(['play']);
    await input('down', c.x, c.y);
    for (const d of [20, 50, 90, 130]) await input('move', c.x + d * 0.7, c.y - d);
    await input('up', c.x + 91, c.y - 130);
    expect(await until(() => pop(f)?.open), 'the diagonal: the menu').to.equal(true);
  });

  it('the cones: 25 degrees is the quick items, 40 the menu, 65 the groups', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    const c = centre(f), at = (deg, d) => [-Math.cos(deg * Math.PI / 180) * d, -Math.sin(deg * Math.PI / 180) * d]; // bottom-right
    const go = async deg => { await input('down', c.x, c.y); for (const d of [20, 40, 70]) await input('move', c.x + at(deg, d)[0], c.y + at(deg, d)[1]); };
    const done = async () => { await input('move', c.x, c.y); await input('up', c.x, c.y); await sleep(40); };
    await go(25);
    expect(strips(f).length && !strip(f).hasAttribute('data-g'), '25 degrees: quick').to.equal(true);
    await done();
    await go(65);
    expect(strip(f).hasAttribute('data-g'), '65 degrees: groups').to.equal(true);
    await done();
    await go(40);
    expect(strips(f), '40 degrees').to.have.length(0);
    expect(f.root.querySelector('.ml .p'), 'the menu pill').to.not.equal(null);
    await done();
    expect(r.log).to.have.length(0);
  });
});
const slotY = (sl, i) => { const b = sl[i].getBoundingClientRect(); return b.top + b.height / 2; };

describe('nook mobile: hold then drag in a demo-like page of its own (P5.52)', () => {
  it('the ring fills, the outlines show, and release places the nook (the layer attached with use(), as the deck demos do)', async () => {
    const {phone} = await import('./nook-phone.js');
    const p = await phone(Math.min(390, innerWidth), Math.min(844, innerHeight), {hand: 'right'}); // the touch must land inside the page
    try {
      p.f.use(attach);
      await frames(3);
      const r = p.handle().firstChild.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      await input('down', x, y);
      await sleep(TH.hold + 80);
      expect(await until(() => !!p.f.root.querySelector('.ml .rg[data-held]')), 'the ring filled').to.equal(true);
      await input('move', x - 30, y - 30);
      await input('move', 8, 8);
      expect(await until(() => p.f.root.querySelectorAll('.mv .z').length === p.f.spots.length), 'every allowed spot is outlined').to.equal(true);
      await input('up', 8, 8);
      expect(await until(() => p.f.position === 'top-left'), 'placed').to.equal(true);
      expect(p.f.root.querySelector('x3ui-popover.menu'), 'no menu').to.equal(null);
    } finally { await p.dispose(); }
  });
});

describe('nook mobile: touch trial round 1', function () {
  this.timeout(30000);
  const mid = e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
  const chipsOf = f => [...strip(f).children];

  it('Move nook from the options on touch says to tap a spot, a tap places it, and nothing else opens', async () => {
    const r = await phoneRig(), f = r.f;
    await f.open('move');
    expect(await until(() => f.root.querySelector('.mv .cp'))).to.not.equal(null);
    expect(f.root.querySelector('.mv .cp').textContent).to.equal('Tap a spot to place the nook');
    expect(f.root.querySelector('.mv .cp').textContent).to.not.match(/Arrows|Enter|\{/);
    const z = mid(f.root.querySelector('.mv .z[data-pos=top-left]'));
    await input('down', z.x + 3, z.y + 3);
    await input('up', z.x + 3, z.y + 3);
    expect(await until(() => f.position === 'top-left')).to.equal(true);
    await sleep(500);
    expect(f.root.querySelector('x3ui-popover.menu')?.matches(':popover-open'), 'the menu did not open on the placing tap').to.not.equal(true);
    expect(f.root.querySelector('.mv'), 'and the move is over').to.equal(null);
  });

  for (const [label, font] of [['normal text', ''], ['200% text', '200%']]) {
    it(`group chips are never cut to a few letters (${label}), and each points the way a slide inward goes`, async () => {
      const r = await phoneRig({groups: true}), f = r.f;
      r.sp.commands.register({name: 'x.np', label: 'Extra', icon: 'play', group: 'Now playing', run() {}});
      if (font) r.doc.documentElement.style.fontSize = font;
      await frames(2);
      const c = centre(f);
      await input('down', c.x, c.y);
      for (const d of [12, 24, 40, 70]) await input('move', c.x, c.y - d);
      const chips = chipsOf(f);
      expect(chips.map(e => e.textContent)).to.include('Now playing');
      for (const e of chips) {
        const t = e.querySelector('.t');
        expect(t.scrollWidth, `"${t.textContent}" is not clipped`).to.be.at.most(t.clientWidth + 1);
        expect(e.getBoundingClientRect().left, 'and on screen').to.be.at.least(0);
      }
      expect(strip(f).dataset.cx, 'bottom right: inward is left').to.equal('l');
      const cs = r.win.getComputedStyle(chips[0], '::after');
      expect(parseFloat(cs.borderLeftWidth)).to.be.above(0);
      expect(cs.borderTopWidth, 'a chevron pointing left, not the up caret').to.equal('0px');
      await input('up', c.x, c.y - 70);
    });
  }

  it('the menu sheet keeps its top edge while a search narrows the results', async () => {
    const r = await phoneRig({groups: true}), f = r.f;
    await f.open('menu');
    const pop = f.root.querySelector('x3ui-popover.menu');
    expect(await until(() => pop.open && pop.presentation === 'sheet'), 'a sheet on a phone').to.equal(true);
    await sleep(300);
    const surface = () => pop.shadowRoot.querySelector('[part=surface]');
    pop.querySelector('.find').click();
    expect(await until(() => !pop.querySelector('.pk').hidden)).to.equal(true);
    await sleep(300);
    const input = pop.querySelector('.pk > div').shadowRoot.querySelector('input');
    const top0 = surface().getBoundingClientRect().top;
    input.value = 'spe';
    input.dispatchEvent(new r.win.Event('input', {bubbles: true}));
    expect(await until(() => pop.hasAttribute('data-q'))).to.equal(true);
    await sleep(300);
    expect(surface().getBoundingClientRect().top, 'the top edge did not move down as the grid went away').to.be.at.most(top0 + 1);
    input.value = '';
    input.dispatchEvent(new r.win.Event('input', {bubbles: true}));
    await until(() => !pop.hasAttribute('data-q'));
    expect(surface().style.minBlockSize, 'the held height is released with the grid').to.equal('');
  });
});

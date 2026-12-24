// The one-way inward nook gesture (P5.71): a swipe in opens the quick row at the finger, a turn opens the groups column,
// inward again a group's items, and a turn on an item with a control opens that control; each level opens at the finger
// and the one before fades out; moving back outward cancels everything. Scroll always wins in the swipe zone. Chromium:
// real touch (CDP), including real scrolls; Firefox: a real mouse (Playwright has no touch injection there) in a page
// installed in touch mode, so the same gestures run except the scrolls themselves.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {TH} from '../../src/compositions/nook/mobile.js';
import {FAST} from '../../src/compositions/adaptive-fields/schema.js';
import {phone} from './nook-phone.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const H = Math.min(600, innerHeight);
const made = [];
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const d of made.splice(0)) await d();
});
before(async () => { await input('down', 5, 5); await input('up', 5, 5); await sleep(300); });

/** A phone page in touch mode with three groups; `big` adds a group of seven items (first in the menu's order). */
async function rig({w = 390, h = H, spot = 'bottom-right', dir = 'ltr', big = false, zone, fillers = 0, view} = {}) {
  const p = await phone(w, h, {input: 'touch', app: `g${made.length}${Math.random().toString(36).slice(2, 6)}`});
  made.push(() => p.dispose());
  p.doc.documentElement.dir = dir;
  const ran = [];
  p.ran = ran;
  if (fillers) p.ui.commands.register(Array.from({length: fillers * 6}, (_, i) => ({name: `f.${i}`, label: `Filler ${i + 1}`, icon: 'text', group: `Filler group ${Math.floor(i / 6) + 1}`, run() {}})));
  if (view) await p.f.setPref({view});
  p.ui.commands.register([
    ...(big ? Array.from({length: 7}, (_, i) => ({name: `b.${i}`, label: `Big ${i + 1}`, icon: 'play', group: 'Big', run: () => ran.push(`b.${i}`)})) : []),
    {name: 'g.play', label: 'Play', icon: 'play', quick: 99, group: 'Playback', run: () => ran.push('play')},
    {name: 'g.back', label: 'Back', icon: 'back', quick: 90, group: 'Playback', run: () => ran.push('back')},
    {name: 'g.speed', label: 'Speed', icon: 'speed', group: 'Listening', run: x => ran.push(['speed', x.speed]),
      params: [{id: 'speed', label: 'Speed', type: 'choice', default: 1, options: [0.75, 1, 1.5, 2].map(v => ({value: v, label: `${v}×`}))}]},
    {name: 'g.dark', label: 'Dark', icon: 'dark', group: 'Display', run: () => ran.push('dark')},
  ]);
  if (zone != null) p.f.setAttribute('swipe-zone', zone);
  p.f.zoneMouse = true; // Firefox drives the zone with the mouse
  p.f.trace = true;
  p.traces = [];
  p.f.addEventListener('x3-nook-trace', e => p.traces.push(e.detail));
  await p.f.setPosition(spot);
  expect(await until(() => p.f.position === spot && !!p.f.handle?.hasAttribute('data-gestures')), 'the touch layer is on').to.equal(true);
  await sleep(150); // the lazy zone module
  return p;
}
const mark = p => { const r = p.f.handle.firstChild.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
const inward = spot => ({x: spot.includes('left') ? 1 : spot.includes('right') ? -1 : 0, y: spot.startsWith('top') ? 1 : spot.startsWith('bottom') ? -1 : 0});
const lv = (p, k) => p.f.root.querySelector(`.ml .s[data-k=${k}]:not([data-out])`);
const shown = p => [...p.f.root.querySelectorAll('.ml .s:not([data-out])')].map(e => e.dataset.k);
const line = (e, X) => { const r = e.getBoundingClientRect(); return X ? r.top + r.height / 2 : r.left + r.width / 2; };
const menuOpen = p => !!p.f.root.querySelector('x3-popover.menu')?.matches(':popover-open');
/** Move from `a` by `n` steps of `d` ({x, y}), returning where the finger is. */
async function slide(a, d, n) { let q = a; for (let i = 1; i <= n; i++) { q = {x: a.x + d.x * i, y: a.y + d.y * i}; await input('move', q.x, q.y); } return q; }
/** A start point in the zone: inward of the mark by `k` px on each axis it has an inward for. */
const zoneStart = (p, k = 60) => { const c = mark(p), i = inward(p.f.position); return {x: c.x + i.x * k, y: c.y + (i.y ? i.y * k : -40)}; }; // a side middle: a little above (more room below)

describe('nook gesture: levels at the finger', () => {
  for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left-center', 'right-center']) {
    for (const dir of ['ltr', 'rtl']) {
      it(`${spot} (${dir}): the row, the column and the items each open at the finger, the one before fades, letting go runs the item`, async () => {
        const p = await rig({spot, dir});
        const I = {x: inward(spot).x, y: 0}, s = zoneStart(p);
        await input('down', s.x, s.y);
        let f = await slide(s, {x: I.x * 12, y: 0}, 4);
        const row = lv(p, 'quick');
        expect(row, 'the quick row').to.be.ok;
        expect(Math.abs(line(row, true) - f.y), 'at the finger\'s height').to.be.below(4);
        const near = I.x < 0 ? row.getBoundingClientRect().right : row.getBoundingClientRect().left;
        expect(Math.abs(near - f.x), 'running inward from the finger').to.be.below(TH.originR);
        // turn: up from a bottom spot, down from a top one, toward the larger room at a side middle
        const vy = spot.startsWith('top') ? 1 : spot.startsWith('bottom') ? -1 : (f.y < p.win.innerHeight / 2 ? 1 : -1);
        f = await slide(f, {x: 0, y: vy * 15}, 4);
        const col = lv(p, 'groups');
        expect(col, 'the groups column').to.be.ok;
        expect(shown(p), 'the row faded out').to.deep.equal(['groups']);
        const cr = col.getBoundingClientRect(), endY = vy < 0 ? cr.bottom : cr.top;
        expect(Math.abs(endY - (f.y - vy * 60)), 'starting where the finger turned').to.be.below(TH.originR);
        expect(f.x >= cr.left - 2 && f.x <= cr.right + 2, 'under the finger').to.equal(true);
        // inward again: the first group's items, as a row at the finger
        f = await slide(f, {x: I.x * 15, y: 0}, 4);
        const items = lv(p, 'items');
        expect(items, 'the group\'s items').to.be.ok;
        expect(shown(p), 'the column faded out').to.deep.equal(['items']);
        expect(Math.abs(line(items, true) - f.y), 'at the finger\'s height').to.be.below(4);
        const hot = [...items.children].findIndex(e => e.hasAttribute('data-hot'));
        expect(hot, 'the first item is under the finger').to.equal(0);
        await input('up', f.x, f.y);
        expect(await until(() => p.ran.length === 1), 'letting go runs it').to.equal(true);
        expect(p.f.groups()[0].items[0].name).to.include(p.ran[0]);
      });
    }
  }

  it('letting go on a group opens the menu; letting go before the first slot runs nothing', async () => {
    const p = await rig();
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    let f = await slide(s, {x: -12, y: 0}, 4);
    f = await slide(f, {x: 0, y: -15}, 4);
    expect(lv(p, 'groups')).to.be.ok;
    await input('up', f.x, f.y);
    expect(await until(() => menuOpen(p)), 'the group\'s menu').to.equal(true);
    p.f.close();
    await sleep(100);
    await input('down', s.x, s.y);
    f = await slide(s, {x: -10, y: 0}, 3); // past the lock, before the first slot
    expect(p.f.root.querySelector('.ml .c').textContent).to.equal('Let go to cancel');
    await input('up', f.x, f.y);
    await sleep(150);
    expect(p.ran).to.deep.equal([]);
    expect(menuOpen(p)).to.equal(false);
  });

  it('moving back outward past where a level began cancels everything: nothing comes back and nothing runs', async () => {
    const p = await rig();
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    let f = await slide(s, {x: -12, y: 0}, 4);
    f = await slide(f, {x: 0, y: -15}, 5);
    expect(lv(p, 'groups')).to.be.ok;
    f = await slide(f, {x: 0, y: 20}, 5); // back down past the turn
    expect(shown(p), 'everything faded').to.deep.equal([]);
    expect(p.f.root.querySelector('.ml .c').textContent).to.equal('Let go to cancel');
    f = await slide(f, {x: 0, y: -20}, 4);
    expect(shown(p), 'one way: no level comes back').to.deep.equal([]);
    await input('up', f.x, f.y);
    await sleep(150);
    expect(p.ran).to.deep.equal([]);
    expect(menuOpen(p)).to.equal(false);
    expect(p.traces.at(-1).end).to.equal('cancel');
  });

  it('at 320 px wide a group with more items than fit ends in More…, which opens the menu', async () => {
    const p = await rig({w: 320, big: true});
    expect(p.f.groups()[0].label).to.equal('Big');
    const s = zoneStart(p, 40);
    await input('down', s.x, s.y);
    let f = await slide(s, {x: -12, y: 0}, 3);
    f = await slide(f, {x: 0, y: -15}, 4);
    f = await slide(f, {x: -15, y: 0}, 4);
    const items = lv(p, 'items'), chips = [...items.children];
    expect(chips.length, 'fewer slots than items').to.be.below(7);
    expect(chips.at(-1).textContent).to.equal('More…');
    expect(items.getBoundingClientRect().left, 'inside the screen').to.be.at.least(0);
    const r = chips.at(-1).getBoundingClientRect();
    await input('move', r.left + r.width / 2, f.y);
    expect(p.f.root.querySelector('.ml .c').textContent).to.equal('Let go to open the menu');
    await input('up', r.left + r.width / 2, f.y);
    expect(await until(() => menuOpen(p))).to.equal(true);
    expect(p.ran).to.deep.equal([]);
  });

  // the menu opened at a group: the rig, a gesture to Big (the fifth group) and the tile in view inside the menu, not under its header
  const atBig = async view => {
    const p = await rig({w: 320, big: true, fillers: 4, view});
    expect(p.f.groups().map(g => g.label).slice(0, 5)).to.deep.equal(['Filler group 1', 'Filler group 2', 'Filler group 3', 'Filler group 4', 'Big']);
    const tile = name => [...p.f.root.querySelectorAll('x3-popover.menu .tile')].findLast(e => e.dataset.name === name);
    const seen = name => {
      const t = tile(name);
      if (!t) return false;
      const r = t.getBoundingClientRect(), hit = p.f.root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return r.top >= 0 && r.bottom <= p.win.innerHeight && !!hit && t.contains(hit);
    };
    // what a miss looked like: the tile's place, the menu body's scroll, what is under the tile's middle, where focus is
    const why = name => {
      const t = tile(name), r = t?.getBoundingClientRect(), body = p.f.root.querySelector('x3-popover.menu')?.shadowRoot?.querySelector('.body') ?? p.f.root.querySelector('x3-popover.menu .body');
      const hit = r && p.f.root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return JSON.stringify({tile: !!t, top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), vh: p.win.innerHeight, scroll: body?.scrollTop, hit: hit && (hit.dataset?.name ?? hit.className ?? hit.localName), focus: p.f.root.activeElement?.dataset?.name ?? p.f.root.activeElement?.localName});
    };
    const s = zoneStart(p, 40);
    const toBig = async () => { // in, turn, slide to Big
      await input('down', s.x, s.y);
      let f = await slide(s, {x: -12, y: 0}, 3);
      f = await slide(f, {x: 0, y: -15}, 3);
      const big = [...lv(p, 'groups').children][4].getBoundingClientRect();
      f = {x: f.x, y: big.top + big.height / 2};
      await input('move', f.x, f.y);
      return f;
    };
    return {p, seen, why, toBig};
  };
  // budgets: the rig and a gesture (about 1.2 s idle, more under load) plus each wait's own limit
  for (const view of ['list', 'grid']) {
    it(`More… opens the menu at the first item the row did not show, in the ${view} view`, async () => {
      const {p, seen, why, toBig} = await atBig(view);
      expect(seen('b.0'), 'Big is far down the menu when it opens plainly').to.equal(false);
      let f = await toBig();
      f = await slide(f, {x: -15, y: 0}, 4); // in again: the items, ending in More…
      const chips = [...lv(p, 'items').children], more = chips.at(-1).getBoundingClientRect();
      expect(chips.at(-1).textContent).to.equal('More…');
      await input('move', more.left + more.width / 2, f.y);
      await input('up', more.left + more.width / 2, f.y);
      expect(await until(() => menuOpen(p)), 'the menu opens').to.equal(true);
      const first = `b.${chips.length - 1}`;
      const ok = await until(() => seen(first), 3000);
      expect(ok, `${first} is in view: ${ok ? '' : why(first)}`).to.equal(true);
    }).timeout(2000 + 3000 + 4000);

    it(`letting go on a group opens the menu at its first item, in the ${view} view`, async () => {
      const {p, seen, why, toBig} = await atBig(view);
      const f = await toBig();
      await input('up', f.x, f.y);
      expect(await until(() => menuOpen(p)), 'the menu opens').to.equal(true);
      const ok = await until(() => seen('b.0'), 3000);
      expect(ok, `b.0 is in view: ${ok ? '' : why('b.0')}`).to.equal(true);
    }).timeout(2000 + 3000 + 4000);
  }

  it('a turn on a group\'s item with a control opens the control at the finger, and letting go commits', async () => {
    const p = await rig();
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    let f = await slide(s, {x: -12, y: 0}, 4);
    f = await slide(f, {x: 0, y: -15}, 3);
    const col = lv(p, 'groups'), listening = [...col.children].find(e => e.textContent === 'Listening').getBoundingClientRect();
    f = {x: f.x, y: listening.top + listening.height / 2};
    await input('move', f.x, f.y);
    f = await slide(f, {x: -15, y: 0}, 4);
    expect([...lv(p, 'items').children][0].hasAttribute('data-more'), 'Speed is marked as having a control').to.equal(true);
    f = await slide(f, {x: 0, y: -15}, 3); // the turn (45 px) opens it where the finger is
    const drag = p.f.root.querySelector('.ml .x3f-drag');
    expect(drag, 'the control').to.be.ok;
    expect(shown(p), 'the items faded').to.deep.equal([]);
    const cur = [...drag.querySelectorAll('.x3f-o')][1].getBoundingClientRect();
    expect(Math.abs(cur.top + cur.height / 2 - f.y), 'its current option is level with the finger').to.be.below(8);
    await input('move', f.x, f.y - (FAST.dead + 2));
    await input('up', f.x, f.y - (FAST.dead + 2));
    expect(await until(() => p.ran.length === 1)).to.equal(true);
    expect(p.ran[0]).to.deep.equal(['speed', 1.5]);
  });

  it('reduced motion: levels switch with no fade', async () => {
    const p = await rig();
    try {
      await executeServerCommand('media', {reducedMotion: 'reduce'});
      const s = zoneStart(p);
      await input('down', s.x, s.y);
      let f = await slide(s, {x: -12, y: 0}, 4);
      expect(p.win.getComputedStyle(lv(p, 'quick')).animationName).to.equal('none');
      f = await slide(f, {x: 0, y: -15}, 4);
      expect([...p.f.root.querySelectorAll('.ml .s')].map(e => e.dataset.k), 'the row is gone at once').to.deep.equal(['groups']);
      await input('up', f.x, f.y);
    } finally { await executeServerCommand('media', {reducedMotion: 'no-preference'}).catch(() => {}); }
  });
});

describe('nook gesture: the zone and the handle', () => {
  it('the zone is on by default at a corner, with about 45% of the short side as its radius (200 px at most)', async () => {
    const p = await rig({w: 390});
    expect(p.f.handle.hasAttribute('data-zone')).to.equal(true);
    const c = mark(p), r = Math.min(200, 0.45 * Math.min(390, H));
    await input('down', c.x - r + 8, c.y - 4);
    const f = await slide({x: c.x - r + 8, y: c.y - 4}, {x: -12, y: 0}, 4);
    expect(lv(p, 'quick'), 'just inside the radius').to.be.ok;
    await input('up', f.x, f.y);
    await sleep(80);
    await input('down', c.x - r - 12, c.y - 4);
    const g = await slide({x: c.x - r - 12, y: c.y - 4}, {x: -12, y: 0}, 4);
    expect(lv(p, 'quick'), 'just outside it').to.equal(null);
    await input('up', g.x, g.y);
  });

  it('`swipe-zone="off"` leaves only the handle', async () => {
    const p = await rig({zone: 'off'});
    expect(await until(() => !p.f.handle.hasAttribute('data-zone'))).to.equal(true);
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 4);
    expect(lv(p, 'quick')).to.equal(null);
    await input('up', f.x, f.y);
  });

  it('the top and bottom middles start only on the handle, inward (vertically), and turn sideways', async () => {
    const p = await rig({w: 600, h: 390, spot: 'bottom-center'}); // a middle of a long edge: landscape
    expect(p.f.handle.hasAttribute('data-zone'), 'no zone').to.equal(false);
    const c = mark(p);
    await input('down', c.x + 90, c.y - 50);
    let f = await slide({x: c.x + 90, y: c.y - 50}, {x: 0, y: -12}, 4);
    expect(lv(p, 'quick'), 'beside the handle: nothing').to.equal(null);
    await input('up', f.x, f.y);
    await sleep(80);
    await input('down', c.x, c.y);
    f = await slide(c, {x: 0, y: -12}, 4);
    const row = lv(p, 'quick');
    expect(row?.hasAttribute('data-v'), 'the quick row runs up').to.equal(true);
    expect(Math.abs(line(row, false) - f.x), 'at the finger').to.be.below(4);
    f = await slide(f, {x: 15, y: 0}, 4);
    expect(lv(p, 'groups'), 'a turn sideways: the groups').to.be.ok;
    await input('up', f.x, f.y);
  });
});

describe('nook gesture: scroll always wins in the zone', () => {
  const place = (p, html, css) => {
    const c = mark(p), d = p.doc.createElement('div');
    d.style.cssText = `position:fixed;left:${c.x - 180}px;top:${c.y - 110}px;inline-size:170px;block-size:90px;z-index:1;${css}`;
    d.innerHTML = html;
    p.doc.body.append(d);
    return d;
  };
  const yielded = p => p.traces.filter(t => t.zone === 'yield').map(t => t.why);

  it('a swipe over a horizontally scrolling row scrolls it; no nook surface appears', async () => {
    const p = await rig();
    const d = place(p, '<div style="inline-size:900px;block-size:80px">wide</div>', 'overflow-x:auto;overflow-y:hidden');
    d.scrollLeft = 300;
    const r = d.getBoundingClientRect(), s = {x: r.left + 120, y: r.top + 40};
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 8);
    expect(p.f.root.querySelector('.ml .s'), 'no nook surface').to.equal(null);
    expect(yielded(p)).to.deep.equal(['scroll']);
    if (TOUCH) expect(d.scrollLeft, 'the row scrolled').to.be.above(300);
    await input('up', f.x, f.y);
  });

  it('a swipe over a `touch-action: pan-y` carousel is the carousel\'s', async () => {
    const p = await rig();
    let moves = 0;
    const d = place(p, 'carousel', 'touch-action:pan-y;background:#eee');
    d.addEventListener('pointermove', () => moves++);
    const r = d.getBoundingClientRect(), s = {x: r.left + 120, y: r.top + 40};
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 8);
    expect(p.f.root.querySelector('.ml .s')).to.equal(null);
    expect(yielded(p)).to.deep.equal(['touch-action']);
    expect(moves, 'the carousel sees the moves').to.be.above(3);
    await input('up', f.x, f.y);
  });

  it('in a horizontally scrolling page the page scrolls', async () => {
    const p = await rig();
    const wide = p.doc.createElement('div');
    wide.style.cssText = 'inline-size:3000px;block-size:10px';
    p.doc.body.append(wide);
    p.win.scrollTo(400, 0);
    await frames(2);
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 8);
    expect(p.f.root.querySelector('.ml .s')).to.equal(null);
    expect(yielded(p)).to.deep.equal(['page']);
    if (TOUCH) expect(p.win.scrollX, 'the page scrolled').to.be.above(400);
    await input('up', f.x, f.y);
  });

  it('a swipe over non-scrolling content in the zone opens the quick row', async () => {
    const p = await rig();
    place(p, 'still', 'background:#eee');
    const s = zoneStart(p);
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 4);
    expect(lv(p, 'quick')).to.be.ok;
    expect(yielded(p)).to.deep.equal([]);
    await input('up', f.x, f.y);
  });

  it('a swipe that starts on the handle is always the nook\'s, even over a scrolling row', async () => {
    const p = await rig();
    const c = mark(p), d = p.doc.createElement('div');
    d.style.cssText = `position:fixed;left:0;right:0;top:${c.y - 60}px;block-size:120px;overflow-x:auto;z-index:-1`; // under the handle, as an app's bar is
    d.innerHTML = '<div style="inline-size:3000px;block-size:100px"></div>';
    p.doc.body.append(d);
    const s = c; // the visible quarter circle
    expect(p.f.root.elementFromPoint(s.x, s.y), 'the press is on the handle').to.equal(p.f.handle);
    await input('down', s.x, s.y);
    const f = await slide(s, {x: -12, y: 0}, 4);
    expect(lv(p, 'quick')).to.be.ok;
    await input('up', f.x, f.y);
  });
});

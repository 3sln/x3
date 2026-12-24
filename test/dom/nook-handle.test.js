// The minimal nook handle and its tap zone (P5.87, the dot from P5.88): a small whole dot inside the safe area, against the
// safe edge a swipe in starts from (a corner dot where two safe edges meet), a 44 px zone around it that
// opens the nook on a tap or click on plain content and yields to anything of the app's that is interactive, insets sized
// to the dot, and the standard handle through the `nook.handle` preference. Chromium: real touch (CDP); Firefox: a real mouse.
import {expect} from 'chai';
import {executeServerCommand, setViewport} from '@web/test-runner-commands';
import {phone} from './nook-phone.js';
import {claim} from '../../src/core/gesture.js';
import {interactive, tapArea, TAP} from '../../src/compositions/nook/zone.js';
import {DOT} from '../../src/compositions/nook/frame.js';
import attach from '../../src/compositions/nook/mobile.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const tapAt = async (x, y) => { await input('down', x, y); await input('up', x, y); await sleep(60); };

let p;
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  try { p?.f.close(); } catch { /* gone */ }
  await frames(2);
  await p?.dispose();
  p = null;
});
before(async () => { await input('down', 5, 5); await input('up', 5, 5); await sleep(400); });

/** A phone (an iframe at the page's top-left, so its points are the page's) with the nook at `spot`; `dir` the page's direction. */
async function rig({w = 390, h = 580, spot = 'bottom-right', dir = 'ltr', handle} = {}) {
  p = await phone(w, h, {app: `hd${Math.random().toString(36).slice(2, 7)}`, handle: handle ?? 'small'});
  p.doc.getElementById('field').remove();
  p.doc.documentElement.dir = dir;
  await p.f.setPosition(spot);
  await frames(3);
  await until(() => p.f.root.host?.dataset.handle);
  await sleep(80); // the lazy tap zone
  return p;
}
const menuOpen = () => !!p.f.root.querySelector('x3-popover.menu')?.matches(':popover-open');
/** The mark's centre (where the tail, the zone and the swipe measure from): the dot's centre. */
const onDot = () => { const m = p.f.handle.firstChild.getBoundingClientRect(); return {x: m.left + m.width / 2, y: m.top + m.height / 2}; };
/** A point in the tap zone off the dot: the zone corner 5 px in that is farthest from it. */
const zoneCentre = () => {
  const a = tapArea(p.f, p.win), c = onDot(), pts = [[a.l + 5, a.t + 5], [a.r - 5, a.t + 5], [a.l + 5, a.b - 5], [a.r - 5, a.b - 5]];
  const [x, y] = pts.reduce((b, q) => (Math.hypot(q[0] - c.x, q[1] - c.y) > Math.hypot(b[0] - c.x, b[1] - c.y) ? q : b));
  return {x, y};
};
/** The dot as a circle {x, y, r} (client px): what the surfaces are placed against (the small handle's mark is the dot; the large handle is its box). */
const circle = () => { const r = p.f.anchor.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2, box: r}; };
/** Emulate the safe area as a page can: core's `--x3-inset-*` on the root (null: the platform's again). */
const safe = ins => { for (const k of ['left', 'right', 'top', 'bottom']) ins ? p.doc.documentElement.style.setProperty(`--x3-inset-${k}`, `${ins[k]}px`) : p.doc.documentElement.style.removeProperty(`--x3-inset-${k}`); };
/** The edge a swipe in starts from at `spot`: the side edge at the corners and side middles, the top or bottom at those middles. */
const edgeAt = spot => (spot === 'top-center' ? 'top' : spot === 'bottom-center' ? 'bottom' : spot.includes('left') ? 'left' : 'right');
/** An app element filling the zone (fixed, under the nook), made from `html`; counts its clicks. */
function under(html) {
  const a = tapArea(p.f, p.win), box = p.doc.createElement('div');
  box.innerHTML = html;
  const e = box.firstElementChild;
  e.style.cssText += `;position:fixed;left:${a.l - 20}px;top:${a.t - 20}px;inline-size:${a.r - a.l + 40}px;block-size:${a.b - a.t + 40}px;margin:0;box-sizing:border-box`;
  e.clicks = 0;
  e.addEventListener('click', ev => { e.clicks++; if (e.localName === 'a') ev.preventDefault(); }); // a link goes nowhere (the test page would load in the phone)
  p.doc.body.append(e);
  return e;
}
const px = v => { const e = p.doc.createElement('i'); e.style.cssText = `position:absolute;inline-size:${v}`; p.f.append(e); const n = e.getBoundingClientRect().width; e.remove(); return n; };

describe('nook handle: the dot', () => {
  it('is the default: a whole dot in the corner of the safe area, the mark at its centre, and only its pixels take a press', async () => {
    await rig();
    const h = p.f.handle, c = circle(), W = p.win.innerWidth, H = p.win.innerHeight;
    expect(p.f.prefs.handle).to.equal('small');
    await p.ui.prefs.set('nook.handle', undefined);
    expect(p.f.prefs.handle, 'the default: nothing stored, no app option').to.equal('small');
    expect(DOT, 'small').to.equal(16);
    expect(h.getBoundingClientRect().width, 'its box is a 44 px target around the dot').to.be.closeTo(44, 0.5);
    expect(c.box.width, 'a circle DOT px across').to.be.closeTo(DOT, 0.5);
    expect(c.box.height).to.be.closeTo(DOT, 0.5);
    expect(c.box.right, 'against the side edge (no inset)').to.be.closeTo(W, 1);
    expect(c.box.bottom, 'and the bottom edge: the corner is the real corner').to.be.closeTo(H, 1);
    const m = onDot();
    expect(m.x, 'the mark is at its centre').to.be.closeTo(c.x, 0.5);
    expect(m.y).to.be.closeTo(c.y, 0.5);
    expect(p.win.getComputedStyle(h.firstChild).visibility, 'the mark is not drawn').to.equal('hidden');
    expect(p.f.root.elementFromPoint(c.x, c.y), 'the dot takes a press').to.equal(h);
    expect(p.f.root.elementFromPoint(c.box.left + 1, c.box.top + 1), 'the corner of its box does not').to.not.equal(h);
  });

  it('a tap on the dot opens the nook', async () => {
    await rig();
    const s = onDot();
    await tapAt(s.x, s.y);
    expect(await until(menuOpen)).to.equal(true);
  });

  for (const dir of ['ltr', 'rtl']) {
    it(`at every spot (${dir}), with no insets and with insets, it is whole, inside the safe area and touches its safe edge`, async () => {
      for (const [w, h] of [[390, 580], [700, 390]]) {
        await rig({w, h, dir});
        for (const ins of [{left: 0, right: 0, top: 0, bottom: 0}, {left: 12, right: 20, top: 47, bottom: 34}]) {
          safe(ins);
          for (const spot of p.f.spots) {
            await p.f.setPosition(spot);
            await frames(2);
            const c = circle(), W = p.win.innerWidth, H = p.win.innerHeight, at = `${dir} ${w}x${h} insets ${Object.values(ins).join('/')} ${spot}`;
            const gap = {left: c.box.left - ins.left, right: W - ins.right - c.box.right, top: c.box.top - ins.top, bottom: H - ins.bottom - c.box.bottom};
            expect(c.box.width, `${at}: whole`).to.be.closeTo(DOT, 0.5);
            expect(Object.values(gap).every(g => g >= -0.5), `${at}: inside the safe area`).to.equal(true);
            expect(gap[edgeAt(spot)], `${at}: touches its safe edge`).to.be.within(-0.5, 1);
            if (!spot.includes('-c')) expect(gap[spot.split('-')[0]], `${at}: and the end safe edge (where they meet)`).to.be.within(-0.5, 1);
            else if (edgeAt(spot) === 'left' || edgeAt(spot) === 'right') expect(gap.top - gap.bottom, `${at}: centred in the safe area`).to.be.closeTo(0, 1);
            else expect(gap.left - gap.right, `${at}: centred in the safe area`).to.be.closeTo(0, 1);
            const o = onDot();
            expect(Math.hypot(o.x - c.x, o.y - c.y), `${at}: the mark at the centre`).to.be.below(0.6);
          }
        }
        await p.dispose(); p = null;
      }
    });
  }

  it('is a target in the accent: ring and centre in --x3-accent-graphic around a core in --x3-bg, ringed in --x3-bg; --x3-nook-bg overrides the accent', async () => {
    await rig();
    const cs = () => p.win.getComputedStyle(p.f.handle, '::before');
    /** the colour of `prop` (a custom property's value) as the page resolves it */
    const col = v => { const e = p.doc.createElement('i'); e.style.color = v; p.doc.body.append(e); const c = p.win.getComputedStyle(e).color; e.remove(); return c; };
    const stops = () => cs().backgroundImage.match(/(rgba?|oklch|oklab|lch|lab|color)\([^)]*\)/g).filter((c, i, a) => c !== a[i - 1]); // each stop's colour, repeats folded
    const [accent, bg] = [col('var(--x3-accent-graphic)'), col('var(--x3-bg)')];
    expect(stops(), 'centre, core, ring').to.deep.equal([accent, bg, accent]);
    expect(cs().boxShadow.startsWith(bg), 'an outer ring in the background').to.equal(true);
    p.doc.documentElement.style.setProperty('--x3-nook-bg', 'rgb(1, 2, 3)');
    await frames(2);
    expect(stops(), 'the override').to.deep.equal(['rgb(1, 2, 3)', bg, 'rgb(1, 2, 3)']);
    p.doc.documentElement.style.removeProperty('--x3-nook-bg');
  });

  it('in forced colours it keeps a visible outline and its target in system colours', async () => {
    await rig();
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await frames(3);
      const cs = p.win.getComputedStyle(p.f.handle, '::before');
      expect(cs.borderTopWidth).to.equal('1px');
      expect(cs.forcedColorAdjust, 'drawn as authored, in system colours').to.equal('none');
      expect(cs.backgroundImage, 'the target is still drawn').to.include('radial-gradient');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  it('the insets are the dot\'s reach at its spot, 0 elsewhere, and it reserves no overlay inset', async () => {
    await rig();
    for (const spot of ['bottom-right', 'left-center', 'top-left']) {
      await p.f.setPosition(spot);
      await frames(2);
      expect(px(`var(--x3-nook-inset-${spot})`), spot).to.equal(DOT);
      expect(px('var(--x3-nook-inset-bottom-center)'), `${spot}: another spot`).to.equal(0);
    }
    await p.f.setPosition('bottom-left');
    await frames(2);
    expect(p.win.getComputedStyle(p.doc.documentElement).getPropertyValue('--x3-overlay-inset-bottom').trim() || '0px', 'nothing to lift toasts over').to.equal('0px');
  });
});

describe('nook handle: the tap zone', () => {
  it('is at least 44 px each way, grown inward from the edge and clipped to the screen, around the dot at every spot', async () => {
    for (const [w, h] of [[390, 580], [700, 390]]) {
      await rig({w, h});
      for (const spot of p.f.spots) {
        await p.f.setPosition(spot);
        await frames(2);
        const a = tapArea(p.f, p.win);
        expect(a.r - a.l, `${spot}: wide`).to.be.at.least(TAP.min - 0.5);
        expect(a.b - a.t, `${spot}: tall`).to.be.at.least(TAP.min - 0.5);
        expect(a.l >= 0 && a.t >= 0 && a.r <= w && a.b <= h, `${spot}: on screen`).to.equal(true);
        const r = circle().box;
        expect(r.left >= a.l - 0.5 && r.right <= a.r + 0.5 && r.top >= a.t - 0.5 && r.bottom <= a.b + 0.5, `${spot}: holds the dot`).to.equal(true);
      }
      await p.dispose(); p = null;
    }
  });

  it('keeps inside an emulated safe area and still holds the dot', async () => {
    await rig();
    const ins = {left: 12, right: 20, top: 47, bottom: 34};
    safe(ins);
    for (const spot of p.f.spots) {
      await p.f.setPosition(spot);
      await frames(2);
      const a = tapArea(p.f, p.win), r = circle().box, W = p.win.innerWidth, H = p.win.innerHeight;
      expect(a.l >= ins.left - 0.5 && a.r <= W - ins.right + 0.5 && a.t >= ins.top - 0.5 && a.b <= H - ins.bottom + 0.5, `${spot}: in the safe area`).to.equal(true);
      expect(r.left >= a.l - 0.5 && r.right <= a.r + 0.5 && r.top >= a.t - 0.5 && r.bottom <= a.b + 0.5, `${spot}: holds the dot`).to.equal(true);
    }
  });

  it('a tap on plain content in the zone opens the nook, and its click goes nowhere', async () => {
    await rig();
    const plain = under('<div style="background:#eee"></div>'), c = zoneCentre();
    expect(p.f.root.elementFromPoint(c.x, c.y), 'off the dot').to.not.equal(p.f.handle);
    await tapAt(c.x, c.y);
    expect(await until(menuOpen), 'opened').to.equal(true);
    await sleep(80);
    expect(plain.clicks, 'the click was swallowed').to.equal(0);
  });

  it('a press just outside the zone does nothing', async () => {
    await rig();
    under('<div style="background:#eee"></div>');
    const a = tapArea(p.f, p.win);
    await tapAt(a.l - 6, a.t + 10);
    await sleep(200);
    expect(menuOpen()).to.equal(false);
  });

  const kinds = {
    button: '<button type="button">B</button>',
    link: '<a href="#x">L</a>',
    input: '<input aria-label="I">',
    'role=button': '<div role="button">R</div>',
    'cursor:pointer with a script handler': '<div style="cursor:pointer">D</div>',
    label: '<label>Lbl</label>',
    'tabindex=0': '<div tabindex="0">T</div>',
  };
  for (const [kind, html] of Object.entries(kinds)) {
    it(`a tap in the zone on a ${kind} goes to the app; the nook stays shut`, async () => {
      await rig();
      const e = under(html), c = zoneCentre();
      await tapAt(c.x, c.y);
      if (kind !== 'input' && kind !== 'label') expect(await until(() => e.clicks === 1), 'the app got its click').to.equal(true);
      await sleep(200);
      expect(menuOpen(), 'the nook stayed shut').to.equal(false);
    });
  }

  // the shell trials (390 x 844): a tap 10-16 px off the dot opened the row under it. The press goes to whichever it was
  // aimed at, the control's middle or the dot's, each measured by its own size
  describe('near the dot, over the app\'s controls (390 x 844)', () => {
    before(() => setViewport({width: 390, height: 844})); // the whole phone on screen, so real touch reaches its bottom
    after(() => setViewport({width: 800, height: 600}));
    /** An app control at (x, y, w, h) in client px, counting its clicks. */
    const control = (html, x, y, w, h) => {
      const b = p.doc.createElement('div');
      b.innerHTML = html;
      const e = b.firstElementChild;
      e.style.cssText += `;position:fixed;left:${x}px;top:${y}px;inline-size:${w}px;block-size:${h}px;margin:0;box-sizing:border-box`;
      e.clicks = 0;
      e.addEventListener('click', ev => { e.clicks++; ev.preventDefault(); });
      p.doc.body.append(e);
      return e;
    };
    for (const [dx, dy] of [[-10, -10], [-16, 0], [0, -16], [-6, -4]]) {
      it(`a tap ${dx},${dy} px off the dot over a full-width row opens the nook; the row gets nothing`, async () => {
        await rig({w: 390, h: 844});
        const c = onDot(), row = control('<a href="#row">Agents</a>', 0, c.y - 28, p.win.innerWidth, 56);
        const a = tapArea(p.f, p.win);
        expect(c.x + dx >= a.l && c.y + dy >= a.t, 'in the tap zone').to.equal(true);
        await tapAt(c.x + dx, c.y + dy);
        expect(await until(menuOpen), 'the nook opened').to.equal(true);
        await sleep(120);
        expect(row.clicks, 'the row was not followed').to.equal(0);
      });
    }
    it('a tap squarely on a small control beside the dot is the control\'s', async () => {
      await rig({w: 390, h: 844});
      const d = circle().box, b = control('<button type="button">More</button>', d.left - 46, d.top + d.height / 2 - 20, 40, 40);
      const r = b.getBoundingClientRect(), a = tapArea(p.f, p.win), x = r.left + r.width / 2, y = r.top + r.height / 2;
      expect(x >= a.l, 'its middle is in the tap zone').to.equal(true);
      await tapAt(x, y);
      expect(await until(() => b.clicks === 1), 'the control ran').to.equal(true);
      await sleep(150);
      expect(menuOpen(), 'the nook stayed shut').to.equal(false);
    });
    it('a tap at the edge of that small control, nearer the dot\'s middle than its own, opens the nook', async () => {
      await rig({w: 390, h: 844});
      const d = circle().box, b = control('<button type="button">More</button>', d.left - 46, d.top + d.height / 2 - 20, 40, 40);
      await tapAt(d.left - 8, d.top + d.height / 2);
      expect(await until(menuOpen), 'the nook opened').to.equal(true);
      await sleep(120);
      expect(b.clicks).to.equal(0);
    });
    it('a tap on a small tab that runs under the dot, on the tab\'s side of it, is the tab\'s', async () => {
      await rig({w: 390, h: 844});
      const d = circle().box, W = p.win.innerWidth, tab = control('<a href="#more">More</a>', W - 78, d.top - 20, 78, 56);
      await tapAt(W - 64, d.top + d.height / 2 - 4);
      expect(await until(() => tab.clicks === 1), 'the tab ran').to.equal(true);
      await sleep(150);
      expect(menuOpen()).to.equal(false);
    });
  });

  it('a press another gesture has claimed is that gesture\'s', async () => {
    await rig();
    const e = under('<div style="background:#eee"></div>');
    e.addEventListener('pointerdown', ev => claim(ev, {owner: e}));
    const c = zoneCentre();
    await tapAt(c.x, c.y);
    await sleep(200);
    expect(menuOpen()).to.equal(false);
  });

  it('a drag, a long press or a scroll that starts in the zone is not a tap', async () => {
    await rig();
    const e = under('<div style="background:#eee;overflow:auto"><div style="block-size:900px"></div></div>'), c = zoneCentre();
    await input('down', c.x, c.y);
    for (let i = 1; i <= 4; i++) await input('move', c.x - i * 8, c.y - i * 3);
    await input('up', c.x - 32, c.y - 12);
    await sleep(200);
    expect(menuOpen(), 'a drag').to.equal(false);
    await input('down', c.x, c.y);
    await sleep(TAP.hold + 150);
    await input('up', c.x, c.y);
    await sleep(200);
    expect(menuOpen(), 'a long press').to.equal(false);
    await input('down', c.x, c.y);
    e.scrollTop = 40; // something scrolled between the press and the release
    await frames(3);
    await input('up', c.x, c.y);
    await sleep(200);
    expect(menuOpen(), 'a scroll').to.equal(false);
  });

  for (const dir of ['ltr', 'rtl']) {
    it(`a tap in the zone opens the nook at every spot (${dir}), and a blocked spot is never a zone`, async () => {
      for (const [w, h] of [[390, 580], [700, 390]]) {
        await rig({w, h, dir});
        for (const spot of p.f.spots) {
          await p.f.setPosition(spot);
          await frames(2);
          const c = zoneCentre();
          await tapAt(c.x, c.y);
          expect(await until(menuOpen), `${dir} ${w}x${h} ${spot}`).to.equal(true);
          p.f.close();
          await until(() => !menuOpen());
          await sleep(60);
        }
        await p.dispose(); p = null;
      }
    });
  }

  it('under an app modal the nook is inert and the zone does nothing', async () => {
    await rig();
    const c = zoneCentre(), d = p.doc.createElement('dialog');
    d.textContent = 'Modal';
    p.doc.body.append(d);
    p.ui.dialog(d).show();
    await until(() => p.f.suspended);
    await tapAt(c.x, c.y);
    await sleep(200);
    expect(menuOpen()).to.equal(false);
    d.close();
  });

  it('the interactive rule, element by element', async () => {
    await rig();
    // the press is on the inner span (its own cursor is the inherited one, as in a page)
    const t = html => { const b = p.doc.createElement('div'); b.innerHTML = html; p.doc.body.append(b); const e = b.firstElementChild, r = interactive([e.firstElementChild ?? e, e, b, p.doc.body], p.win); b.remove(); return !!r; };
    for (const html of ['<a href="#"><span>x</span></a>', '<button><span>x</span></button>', '<label><span>x</span></label>', '<summary><span>x</span></summary>',
      '<div contenteditable><span>x</span></div>', '<div role="tab"><span>x</span></div>', '<div role="menuitemradio"><span>x</span></div>', '<div role="switch"><span>x</span></div>',
      '<div tabindex="0"><span>x</span></div>', '<div onclick="void 0"><span>x</span></div>', '<div style="cursor:pointer"><span>x</span></div>']) expect(t(html), html).to.equal(true);
    for (const html of ['<a><span>no href</span></a>', '<div contenteditable="false"><span>x</span></div>', '<div role="tablist"><span>x</span></div>',
      '<div tabindex="-1"><span>x</span></div>', '<div><span>x</span></div>', '<p style="cursor:text"><span>x</span></p>']) expect(t(html), html).to.equal(false);
  });
});

describe('nook handle: large, through the preference', () => {
  it('the person can choose the round button; it has no tap zone, its own inset and overlay reserve', async () => {
    await rig();
    expect(p.ui.prefs.field('nook.handle'), 'a nook preference').to.be.ok;
    await p.f.setPref({handle: 'large'});
    await frames(3);
    const h = p.f.handle, r = h.getBoundingClientRect();
    expect(p.f.root.host.dataset.handle).to.equal('large');
    expect(r.width, 'the 96 px box').to.be.closeTo(96, 0.5);
    expect(p.win.getComputedStyle(h.firstChild).visibility, 'the mark shows').to.equal('visible');
    expect(px('var(--x3-nook-inset-bottom-right)'), 'radius + 8').to.be.closeTo(40, 0.5);
    expect(p.win.getComputedStyle(p.doc.documentElement).getPropertyValue('--x3-overlay-inset-bottom').trim()).to.equal('40px');
    // a press beside the circle's box (its hit area), on plain content: nothing
    const W = p.win.innerWidth, H = p.win.innerHeight, plain = p.doc.createElement('div');
    plain.style.cssText = `position:fixed;right:0;bottom:0;inline-size:120px;block-size:120px;background:#eee`;
    p.doc.body.append(plain);
    await tapAt(W - 90, H - 90); // well clear: Chromium's touch adjustment snaps a touch near a button onto it
    await sleep(200);
    expect(menuOpen(), 'no tap zone').to.equal(false);
    await tapAt(W - 12, H - 12);
    expect(await until(menuOpen), 'the circle opens it').to.equal(true);
    p.f.close();
    await until(() => !menuOpen());
    await p.f.setPref({handle: 'small'});
    await frames(3);
    await sleep(80);
    const c = zoneCentre();
    await tapAt(c.x, c.y);
    expect(await until(menuOpen), 'back to the dot and its zone').to.equal(true);
  });

  it('the large circle is centred on the safe area\'s corner point', async () => {
    await rig({handle: 'large'});
    safe({left: 12, right: 20, top: 47, bottom: 34});
    const W = p.win.innerWidth, H = p.win.innerHeight;
    for (const [spot, ex, ey] of [['bottom-right', W - 20, H - 34], ['top-left', 12, 47]]) {
      await p.f.setPosition(spot);
      await frames(2);
      const r = p.f.handle.getBoundingClientRect();
      expect(r.left + r.width / 2, spot).to.be.closeTo(ex, 0.6);
      expect(r.top + r.height / 2, spot).to.be.closeTo(ey, 0.6);
    }
  });

  it('the nook options list Small, Large and Hidden', async () => {
    await rig();
    const o = await p.f.open('options');
    await frames(4);
    const menu = p.f.root.querySelector('x3-menu');
    const text = [...menu.querySelectorAll('*')].map(e => e.textContent.trim());
    expect(text.some(t => t.startsWith('Handle')), 'Handle in the nook options').to.equal(true);
    o.close();
    expect(p.ui.prefs.field('nook.handle').options.getValue().map(o => o.value)).to.deep.equal(['small', 'large', 'hidden']);
  });
});

describe('nook handle: hidden, through the preference', () => {
  it('draws nothing, has no tap zone, no inset, and its description says how to open the nook with the live keys', async () => {
    await rig();
    const c = zoneCentre(), plain = under('<div style="background:#eee"></div>');
    await p.f.setPref({handle: 'hidden'});
    await frames(3);
    await sleep(80);
    const h = p.f.handle, r = h.getBoundingClientRect();
    expect(p.f.root.host.dataset.handle).to.equal('hidden');
    expect(p.win.getComputedStyle(h).visibility, 'not drawn').to.equal('hidden');
    expect(p.f.root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), 'nothing to press').to.not.equal(h);
    expect(px('var(--x3-nook-inset-bottom-right)'), 'no inset').to.equal(0);
    await tapAt(c.x, c.y);
    await tapAt(r.left + r.width / 2, r.top + r.height / 2);
    await sleep(200);
    expect(menuOpen(), 'no tap zone, nothing on the spot').to.equal(false);
    expect(plain.clicks, 'the app keeps its taps').to.equal(2);
    const d = () => String(p.ui.prefs.field('nook.handle').description.getValue());
    const keys = p.ui.commands.get('nook.menu')?.display?.[0];
    expect(keys, 'nook.menu has keys').to.be.ok;
    expect(d(), 'the live keys').to.include(keys);
    expect(d(), 'and the swipe').to.include('swipe in from the edge');
  });

  it('the keys and the app\'s menu button still open the nook', async () => {
    await rig();
    await p.f.setPref({handle: 'hidden'});
    await frames(3);
    await p.ui.commands.invoke('nook.menu');
    expect(await until(menuOpen), 'nook.menu').to.equal(true);
    p.f.close();
    await until(() => !menuOpen());
    const more = p.doc.createElement('button');
    more.textContent = 'More';
    p.doc.body.append(more);
    await p.f.openMenu({anchor: more});
    expect(await until(menuOpen), 'openMenu').to.equal(true);
  });

  it('a swipe in from where it sits still opens the quick items', async () => {
    await rig();
    p.ui.commands.register({name: 'h.play', label: 'Play', icon: 'play', quick: 9, run() {}});
    await p.f.setPref({handle: 'hidden'});
    const l = p.f.use(attach);
    p.f.zoneMouse = true;
    await frames(3);
    await sleep(700); // the touch layer swallows a click in the first 600 ms of a window's life
    const m = onDot();
    await input('down', m.x - 4, m.y);
    for (let i = 1; i <= 8; i++) await input('move', m.x - 4 - i * 10, m.y);
    expect(await until(() => p.f.root.querySelector('.ml .s')), 'the quick row').to.equal(true);
    await input('up', m.x - 84, m.y);
    l.dispose();
  });
});

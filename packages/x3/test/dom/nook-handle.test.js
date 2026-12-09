// The minimal nook handle and its tap zone (P5.87): a sliver at the edge, a 44 px zone around it that opens the nook on a
// tap or click on plain content and yields to anything of the app's that is interactive, insets sized to the sliver,
// and the standard handle through the `nook.handle` preference. Chromium: real touch (CDP); Firefox: a real mouse.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {phone} from './nook-phone.js';
import {claim} from '../../src/core/gesture.js';
import {interactive, tapArea, TAP} from '../../src/compositions/nook/zone.js';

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
  p = await phone(w, h, {app: `hd${Math.random().toString(36).slice(2, 7)}`, handle: handle ?? 'minimal'});
  p.doc.getElementById('field').remove();
  p.doc.documentElement.dir = dir;
  await p.f.setPosition(spot);
  await frames(3);
  await until(() => p.f.root.host?.dataset.handle);
  await sleep(80); // the lazy tap zone
  return p;
}
const menuOpen = () => !!p.f.root.querySelector('x3-popover.menu')?.matches(':popover-open');
/** The centre of the tap zone: off the sliver (it is 7 px deep, the zone 44). */
const zoneCentre = () => { const a = tapArea(p.f, p.win); return {x: (a.l + a.r) / 2, y: (a.t + a.b) / 2}; };
/** A point on the sliver's visible part. */
const onSliver = () => { const m = p.f.handle.firstChild.getBoundingClientRect(); return {x: m.left + m.width / 2, y: m.top + m.height / 2}; };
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

describe('nook handle: the sliver', () => {
  it('is the default: a sliver 7 px deep along the side edge, the mark hidden, and only its pixels take a press', async () => {
    await rig();
    const h = p.f.handle, r = h.getBoundingClientRect(), W = p.win.innerWidth, H = p.win.innerHeight;
    expect(p.f.prefs.handle).to.equal('minimal');
    expect(r.width, 'the box is the ellipse: twice the depth across').to.be.closeTo(14, 0.5);
    expect(r.height, 'and --x3-nook-size along the edge').to.be.closeTo(64, 0.5);
    expect(Math.min(r.right, W) - Math.max(r.left, 0), 'what shows is 7 px deep').to.be.closeTo(7, 0.5);
    expect(p.win.getComputedStyle(h.firstChild).visibility, 'no mark').to.equal('hidden');
    const s = onSliver();
    expect(s.x, 'the mark (where the tail and the zone measure from) is on the visible part').to.be.within(W - 7, W);
    expect(s.y).to.be.within(H - 32, H);
    expect(p.f.root.elementFromPoint(W - 3, H - 10), 'the sliver takes a press').to.equal(h);
    expect(p.f.root.elementFromPoint(W - 12, H - 10), 'beside it, the box does not').to.not.equal(h);
  });

  it('a tap on the sliver opens the nook', async () => {
    await rig();
    const s = onSliver();
    await tapAt(s.x, s.y);
    expect(await until(menuOpen)).to.equal(true);
  });

  it('in forced colours it keeps a visible outline', async () => {
    await rig();
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await frames(3);
      expect(p.win.getComputedStyle(p.f.handle, '::before').borderTopWidth).to.equal('1px');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  it('the insets are the sliver\'s depth at its spot, 0 elsewhere, and it reserves no overlay inset', async () => {
    await rig();
    for (const spot of ['bottom-right', 'left-center', 'top-left']) {
      await p.f.setPosition(spot);
      await frames(2);
      const r = p.f.handle.getBoundingClientRect(), W = p.win.innerWidth;
      const depth = spot.includes('left') ? Math.min(r.right, W) - Math.max(r.left, 0) : Math.min(r.right, W) - Math.max(r.left, 0);
      expect(px(`var(--x3-nook-inset-${spot})`), spot).to.be.closeTo(depth, 0.5);
      expect(px(`var(--x3-nook-inset-${spot})`), spot).to.equal(7);
      expect(px('var(--x3-nook-inset-bottom-center)'), `${spot}: another spot`).to.equal(0);
    }
    await p.f.setPosition('bottom-left');
    await frames(2);
    expect(p.win.getComputedStyle(p.doc.documentElement).getPropertyValue('--x3-overlay-inset-bottom').trim() || '0px', 'nothing to lift toasts over').to.equal('0px');
  });
});

describe('nook handle: the tap zone', () => {
  it('is at least 44 px each way, grown inward from the edge and clipped to the screen, at every spot', async () => {
    for (const [w, h] of [[390, 580], [700, 390]]) {
      await rig({w, h});
      for (const spot of p.f.spots) {
        await p.f.setPosition(spot);
        await frames(2);
        const a = tapArea(p.f, p.win);
        expect(a.r - a.l, `${spot}: wide`).to.be.at.least(TAP.min - 0.5);
        expect(a.b - a.t, `${spot}: tall`).to.be.at.least(TAP.min - 0.5);
        expect(a.l >= 0 && a.t >= 0 && a.r <= w && a.b <= h, `${spot}: on screen`).to.equal(true);
        const r = p.f.handle.getBoundingClientRect();
        expect(Math.max(r.left, 0) >= a.l - 0.5 && Math.min(r.right, w) <= a.r + 0.5, `${spot}: holds the sliver`).to.equal(true);
      }
      await p.dispose(); p = null;
    }
  });

  it('a tap on plain content in the zone opens the nook, and its click goes nowhere', async () => {
    await rig();
    const plain = under('<div style="background:#eee"></div>'), c = zoneCentre();
    expect(p.f.root.elementFromPoint(c.x, c.y), 'off the sliver').to.not.equal(p.f.handle);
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

describe('nook handle: standard, through the preference', () => {
  it('the person can choose the round button; it has no tap zone, its own inset and overlay reserve', async () => {
    await rig();
    expect(p.ui.prefs.field('nook.handle'), 'a nook preference').to.be.ok;
    await p.f.setPref({handle: 'standard'});
    await frames(3);
    const h = p.f.handle, r = h.getBoundingClientRect();
    expect(p.f.root.host.dataset.handle).to.equal('standard');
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
    await p.f.setPref({handle: 'minimal'});
    await frames(3);
    await sleep(80);
    const c = zoneCentre();
    await tapAt(c.x, c.y);
    expect(await until(menuOpen), 'back to the sliver and its zone').to.equal(true);
  });

  it('the app\'s `handle` option is the default; the nook options list the choice', async () => {
    await rig();
    const o = await p.f.open('options');
    await frames(4);
    const menu = p.f.root.querySelector('x3-menu');
    const item = [...menu.querySelectorAll('*')].find(e => e.textContent.trim().startsWith('Handle'));
    expect(item, 'Handle in the nook options').to.be.ok;
    o.close();
  });
});

// A press held at the nook (P5.121): in the touch area, or the radius `swipe-zone` sets, it opens the quick row; anything that moves
// first is the page's, whose scroll is never held up; a control of the app's beside the nook keeps the presses aimed at it, as it
// keeps its taps. Chromium: real touch (CDP), including real scrolls; Firefox: a real mouse (accepted through `nook.zoneMouse`,
// which only tests set), so the same scenarios run on both except the scrolls.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import attach, {TH} from '../../src/compositions/nook/mobile.js';
import {enter} from './nook-swipe.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
installNook(ui);
const made = [], offs = [];
const ran = [];

function mount({zone = '', quick = true, handle = 'small'} = {}) {
  const f = document.createElement('x3-nook-frame');
  f.setAttribute('app', 'z');
  f.setAttribute('default', 'on');
  f.setAttribute('hand', 'right');
  if (zone !== null) f.setAttribute('swipe-zone', zone);
  f.zoneMouse = true;
  f.innerHTML = '<main style="block-size:100vh"><button id="app" type="button" style="position:fixed;inline-size:60px;block-size:44px;margin:0;padding:0">App</button></main>';
  document.body.append(f);
  made.push(f);
  f.setPref({handle});
  if (quick) {
    offs.push(ui.commands.register([
      {name: 'z.play', label: 'Play', icon: 'play', quick: 99, group: 'Playback', run: () => ran.push('play')},
      {name: 'z.back', label: 'Back 10 s', icon: 'back', quick: 90, group: 'Playback', run: () => ran.push('back')},
      {name: 'z.dark', label: 'Dark', icon: 'dark', quick: 80, group: 'Display', run: () => ran.push('dark')},
    ]));
  }
  return f;
}
async function ready(f) {
  await f.setPref({hinted: true}); // no first-run hint card over the zone
  await frames(2);
  const layer = f.use(attach);
  offs.push(() => layer.dispose());
  await until(() => f.handle?.hasAttribute('data-zone') || f.getAttribute('swipe-zone') === 'off');
  await sleep(60); // the lazy zone module
  return f;
}
const centre = f => { const r = f.handle.firstChild.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
const strip = f => f.root.querySelector('.ml .s');
const menuOpen = f => !!f.root.querySelector('x3-popover.menu')?.matches(':popover-open');
/** The app's button, centred `dx`, `dy` from the handle's mark. */
const button = (f, dx, dy) => {
  const c = centre(f), b = document.getElementById('app') ?? f.querySelector('#app');
  b.style.left = `${c.x + dx - 30}px`; b.style.top = `${c.y + dy - 22}px`;
  b.clicks = 0; b.onclick = () => b.clicks++;
  return b;
};
/** Press at (dx, dy) from the mark and hold: resolves where the finger is (still down). */
const holdAt = (f, dx, dy) => enter(input, centre(f), {x: 1, y: 1}, {x: dx, y: dy});
/** Hold there and let go: whether the quick row opened. */
async function opens(f, dx, dy) {
  const at = await holdAt(f, dx, dy), got = !!strip(f);
  await input('up', at.x, at.y);
  await sleep(60);
  return got;
}

afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  document.querySelectorAll('.zz').forEach(e => e.remove());
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3:v1:')) localStorage.removeItem(k);
  ran.length = 0;
  await sleep(30);
  expect(ui.gesture.active, 'no claim left behind').to.have.length(0);
});
before(async () => { await input('down', 5, 5); await input('up', 5, 5); await sleep(400); });

describe('nook hold: whose press it is', () => {
  it('held beside the dot it opens the quick row, running inward from the finger; letting go on a slot runs it', async () => {
    const f = await ready(mount());
    const at = await holdAt(f, -20, -20);
    expect(strip(f)?.dataset.k).to.equal('quick');
    expect(strip(f).getBoundingClientRect().right, 'its first slot begins 26 px in from the finger').to.be.closeTo(at.x - 26 + 4, 6);
    const r = [...strip(f).children][1].getBoundingClientRect(); // after Groups
    await input('move', r.left + r.width / 2, at.y);
    await input('up', r.left + r.width / 2, at.y);
    expect(await until(() => ran.length === 1)).to.equal(true);
    expect(ran).to.deep.equal(['play']);
  });

  it('a small control beside the dot keeps a press held on it, and its click', async () => {
    const f = await ready(mount());
    const b = button(f, -40, 0), c = centre(f);
    b.style.inlineSize = '40px'; b.style.left = `${c.x - 58}px`; // its middle is 38 px from the dot's
    const at = await holdAt(f, -30, 0);
    expect(strip(f), 'aimed at the button').to.equal(null);
    expect(ui.gesture.active).to.have.length(0);
    await input('up', at.x, at.y);
    if (!TOUCH) expect(await until(() => b.clicks === 1), 'a click after a long mouse press').to.equal(true);
    await sleep(100);
    expect(menuOpen(f)).to.equal(false);
    expect(await opens(f, -12, 0), 'at its edge, nearer the dot').to.equal(true);
    await sleep(100);
    expect(menuOpen(f)).to.equal(false);
  });

  it('over a control much bigger than the dot, a hold beside the dot is the nook\'s and the control gets no click', async () => {
    const f = await ready(mount());
    const b = button(f, 0, 0), c = centre(f);
    Object.assign(b.style, {left: '0px', top: `${c.y - 28}px`, inlineSize: '100vw', blockSize: '56px'});
    expect(await opens(f, -14, -6)).to.equal(true);
    await sleep(120);
    expect(b.clicks).to.equal(0);
    expect(await opens(f, -120, 0), 'far along the row it is the row\'s').to.equal(false);
  });

  it('a tap on an app control beside the dot, even one that slips, activates it, not the nook', async () => {
    const f = await ready(mount());
    const c = centre(f), b = button(f, -50, -20);
    for (const slip of [0, 3]) {
      await input('down', c.x - 50, c.y - 20);
      if (slip) await input('move', c.x - 50, c.y - 20 + slip);
      await input('up', c.x - 50, c.y - 20 + slip);
      expect(await until(() => b.clicks === (slip ? 2 : 1)), 'the app button got its click').to.equal(true);
    }
    await sleep(120);
    expect(menuOpen(f), 'the nook stays shut').to.equal(false);
  });

  it('a press held anywhere else does nothing to the nook', async () => {
    const f = await ready(mount());
    expect(await opens(f, -60, 0)).to.equal(false);
    expect(await opens(f, -10, -60)).to.equal(false);
    expect(menuOpen(f)).to.equal(false);
  });

  it('the large handle is its own area: held on it, not beside it; a tap still opens the menu', async () => {
    const f = await ready(mount({handle: 'large'}));
    expect(await opens(f, 0, 0)).to.equal(true);
    expect(await opens(f, -70, -40)).to.equal(false);
    const c = centre(f), hold = TH.hold;
    TH.hold = 60_000; // a tap, however slow the machine
    try { await input('down', c.x, c.y); await input('up', c.x, c.y); } finally { TH.hold = hold; }
    expect(await until(() => menuOpen(f))).to.equal(true);
  });

  it('a number in `swipe-zone` is a radius around the mark; `off` leaves the handle alone, live', async () => {
    const f = await ready(mount({zone: '70'}));
    expect(await opens(f, -45, -45), 'within 70 px').to.equal(true);
    expect(await opens(f, -55, -55), 'beyond it').to.equal(false);
    f.setAttribute('swipe-zone', 'off');
    expect(await until(() => !f.handle.hasAttribute('data-zone'))).to.equal(true);
    expect(await opens(f, -45, -45)).to.equal(false);
    expect(await opens(f, 0, 0), 'held on the handle').to.equal(true);
    f.removeAttribute('swipe-zone');
    expect(await until(() => f.handle.hasAttribute('data-zone'))).to.equal(true);
    await sleep(60);
    expect(await opens(f, -20, -20)).to.equal(true);
  });

  it('nothing while the nook is off, and a hold on a nook surface is that surface\'s', async () => {
    const f = await ready(mount({zone: '200'}));
    await f.open('menu');
    await until(() => menuOpen(f));
    expect(await opens(f, -90, -100)).to.equal(false);
    f.close();
    const c = centre(f);
    await f.setPref({enabled: false});
    await until(() => !f.handle);
    const at = await enter(input, c);
    expect(strip(f)).to.equal(null);
    await input('up', at.x, at.y);
  });

  it('the platform\'s own long press, when it comes first, starts it; its menu and text selection wait for the finger', async function () {
    if (!TOUCH) this.skip();
    const f = await ready(mount()), c = centre(f), hold = TH.hold;
    TH.hold = 60_000;
    try {
      await input('down', c.x - 16, c.y - 16);
      const fire = type => { const e = new Event(type, {bubbles: true, cancelable: true, composed: true}); document.body.dispatchEvent(e); return e.defaultPrevented; };
      expect(fire('selectstart'), 'not ours yet').to.equal(false);
      expect(fire('contextmenu')).to.equal(true);
      expect(strip(f)).to.not.equal(null);
      expect(fire('selectstart')).to.equal(true);
      await input('up', c.x - 16, c.y - 16);
      expect(fire('contextmenu'), 'and is the page\'s again').to.equal(false);
    } finally { TH.hold = hold; }
  });
});

(TOUCH ? describe : describe.skip)('nook hold: the page keeps its scroll (Chromium touch)', () => {
  const scroller = f => {
    const s = document.createElement('div');
    s.className = 'zz';
    s.style.cssText = 'position:fixed;right:0;bottom:0;inline-size:260px;block-size:260px;overflow:auto;background:#eee;z-index:1';
    s.innerHTML = '<div style="block-size:4000px;inline-size:2000px">tall</div>';
    f.append(s);
    s.scrollTop = 800; s.scrollLeft = 400;
    return s;
  };
  for (const [way, dx, dy] of [['up', 0, -1], ['down', 0, 0.9], ['in from the edge', -1, 0], ['diagonally', -1, -1]]) {
    it(`a swipe ${way} from beside the dot scrolls the page at once`, async () => {
      const f = await ready(mount());
      const s = scroller(f), c = centre(f), x = c.x - 18, y = c.y - 28;
      await frames(2);
      await input('down', x, y);
      for (let i = 1; i <= 10; i++) await input('move', x + dx * i * 8, y + dy * i * 4);
      await sleep(TH.hold);
      expect(Math.hypot(s.scrollTop - 800, s.scrollLeft - 400), 'it scrolled').to.be.above(5);
      expect(strip(f)).to.equal(null);
      expect(ui.gesture.active).to.have.length(0);
      await input('up', x + dx * 80, y + dy * 40);
    });
  }

  it('held, then dragged up through Groups: the page behind does not scroll', async () => {
    const f = await ready(mount());
    const s = scroller(f);
    await frames(2);
    const at = await holdAt(f, -18, -18);
    for (const [dx, dy] of [[-20, 0], [-48, 0], [-48, -15], [-48, -30], [-48, -50], [-48, -70]]) await input('move', at.x + dx, at.y + dy);
    expect(await until(() => !!f.root.querySelector('.ml .s[data-k=groups]'))).to.equal(true);
    expect([s.scrollLeft, s.scrollTop], 'the scroll was held').to.deep.equal([400, 800]);
    await input('up', at.x - 48, at.y - 70);
  });

  it('it goes on when the element pressed leaves the page', async () => {
    const f = await ready(mount());
    const s = scroller(f), at = await holdAt(f, -18, -18);
    s.remove();
    for (const dx of [-20, -48, -60]) await input('move', at.x + dx, at.y);
    expect(strip(f)).to.not.equal(null);
    await input('up', at.x, at.y);
  });
});

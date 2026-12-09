// The nook's swipe zone (P5.61, P5.71): a swipe in that starts near the handle, not on it, runs the nook's gesture; a tap beside the
// handle reaches the app; the handle's hit area shrinks to what it shows. Chromium: real touch (CDP), including a real
// scroll that must go to the page when the swipe is not the nook's; Firefox: a real mouse (the zone accepts it through
// `nook.zoneMouse`, which only tests and the lab set), so the same scenarios run on both except the scroll.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import attach from '../../src/compositions/nook/mobile.js';
import {inZone, radiusFor, yieldsFor} from '../../src/compositions/nook/zone.js';
import {commandSystem} from './command-system.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const sp = commandSystem(ui);
installNook(ui, {commands: sp.commands, preferences: sp.preferences});
const made = [], offs = [];
const ran = [];

function mount({zone = '', quick = true} = {}) {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'z');
  f.setAttribute('optional', '');
  f.setAttribute('hand', 'right');
  if (zone !== null) f.setAttribute('swipe-zone', zone);
  f.zoneMouse = true;
  f.innerHTML = '<main style="block-size:100vh"><button id="app" type="button" style="position:fixed;inline-size:60px;block-size:44px;margin:0;padding:0">App</button></main>';
  document.body.append(f);
  made.push(f);
  if (quick) {
    offs.push(sp.commands.register([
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
const menuOpen = f => !!f.root.querySelector('x3ui-popover.menu')?.matches(':popover-open');
/** The app's button, centred `dx`, `dy` from the handle's mark. */
const button = (f, dx, dy) => {
  const c = centre(f), b = document.getElementById('app') ?? f.querySelector('#app');
  b.style.left = `${c.x + dx - 30}px`; b.style.top = `${c.y + dy - 22}px`;
  b.clicks = 0; b.onclick = () => b.clicks++;
  return b;
};
/** A swipe from (x, y) by `points` (relative), then release. */
async function swipe(x, y, points, {release = true} = {}) {
  await input('down', x, y);
  for (const [dx, dy] of points) await input('move', x + dx, y + dy);
  if (release) { const [dx, dy] = points.at(-1) ?? [0, 0]; await input('up', x + dx, y + dy); await sleep(40); }
}
const left = (n, step = 12) => Array.from({length: n}, (_, i) => [-(i + 1) * step, 0]);
const up = (n, step = 12) => Array.from({length: n}, (_, i) => [0, -(i + 1) * step]);

afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  document.querySelectorAll('.zz').forEach(e => e.remove());
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  ran.length = 0;
  await sleep(30);
  expect(ui.gesture.active, 'no claim left behind').to.have.length(0);
});
before(async () => { await input('down', 5, 5); await input('up', 5, 5); await sleep(400); });

describe('nook swipe zone: geometry (pure)', () => {
  it('is a circle around the mark, inside the visual viewport and clear of the side insets', () => {
    const vv = {l: 0, t: 0, w: 400, h: 800};
    expect(inZone(340, 740, 380, 780, 72, vv)).to.equal(true);
    expect(inZone(340, 740, 380, 780, 50, vv), 'outside a smaller radius').to.equal(false);
    expect(inZone(401, 790, 380, 780, 72, vv), 'off the viewport').to.equal(false);
    expect(inZone(10, 790, 20, 780, 72, vv, [16, 0]), 'inside the left inset').to.equal(false);
    expect(inZone(395, 790, 380, 780, 72, vv, [0, 16]), 'inside the right inset').to.equal(false);
    expect(inZone(300, 790, 380, 780, 72, {...vv, l: 320, w: 80}), 'left of a zoomed viewport').to.equal(false);
  });
  it('the default radius is 45% of the short side, at most 200 px', () => {
    expect(radiusFor({w: 320, h: 640})).to.equal(144);
    expect(radiusFor({w: 390, h: 844})).to.be.closeTo(175.5, 1e-9);
    expect(radiusFor({w: 1024, h: 768}), 'a tablet: capped').to.equal(200);
  });
  it('yields to anything that scrolls sideways or handles horizontal panning itself', () => {
    const mk = css => { const d = document.createElement('div'); d.className = 'zz'; d.style.cssText = `position:fixed;left:0;top:0;${css}`; d.innerHTML = '<div style="inline-size:900px;block-size:20px"></div>'; document.body.append(d); return [d.firstChild, d]; };
    expect(yieldsFor(mk('inline-size:100px;overflow-x:auto'), window)).to.equal('scroll');
    expect(yieldsFor(mk('inline-size:100px;overflow-x:hidden'), window), 'clipped, not scrolling').to.equal('');
    expect(yieldsFor(mk('inline-size:1000px;overflow-x:auto'), window), 'nothing to scroll').to.equal('');
    expect(yieldsFor(mk('touch-action:pan-y'), window)).to.equal('touch-action');
    expect(yieldsFor(mk('touch-action:none'), window)).to.equal('touch-action');
    expect(yieldsFor(mk('touch-action:manipulation'), window)).to.equal('');
    expect(yieldsFor(mk('touch-action:pan-x pan-y'), window)).to.equal('');
    document.querySelectorAll('.zz').forEach(e => e.remove());
  });
});

describe('nook swipe zone: taps, swipes and the handle', () => {
  it('a tap on an app control in the zone activates it, not the nook', async () => {
    const f = await ready(mount());
    const c = centre(f), b = button(f, -50, -20);
    expect(document.elementFromPoint(c.x - 50, c.y - 20), 'the handle has no hit area there').to.equal(b);
    await input('down', c.x - 50, c.y - 20);
    await input('up', c.x - 50, c.y - 20);
    expect(await until(() => b.clicks === 1), 'the app button got its click').to.equal(true);
    await sleep(120);
    expect(menuOpen(f), 'the nook stays shut').to.equal(false);
  });

  it('a tap that slips a few pixels still reaches the app control', async () => {
    const f = await ready(mount());
    const c = centre(f), b = button(f, -50, -20);
    await input('down', c.x - 50, c.y - 20);
    await input('move', c.x - 50, c.y - 17);
    await input('up', c.x - 50, c.y - 17);
    expect(await until(() => b.clicks === 1)).to.equal(true);
    expect(menuOpen(f)).to.equal(false);
  });

  it('a horizontal swipe from the zone (not on the handle) opens the quick items, running inward from the finger', async () => {
    const f = await ready(mount());
    const c = centre(f), x = c.x - 60, y = c.y - 20;
    await swipe(x, y, left(8), {release: false});
    expect(await until(() => !!strip(f)), 'the strip shows').to.equal(true);
    expect(strip(f).dataset.k).to.equal('quick');
    expect(strip(f).getBoundingClientRect().right, 'its first slot begins 26 px in from where the finger was at the lock (24 px in), not at the handle').to.be.closeTo(x - 24 - 26 + 4, 6);
    await input('up', x - 96, y);
    await sleep(60);
  });

  it('releasing on a slot runs it, though the swipe began outside the handle', async () => {
    const f = await ready(mount());
    const c = centre(f), x = c.x - 60, y = c.y - 20;
    await input('down', x, y);
    for (const [dx, dy] of left(8)) await input('move', x + dx, y + dy);
    await until(() => !!strip(f));
    const r = [...strip(f).children][0].getBoundingClientRect();
    await input('move', r.left + r.width / 2, r.top + r.height / 2);
    await input('up', r.left + r.width / 2, r.top + r.height / 2);
    expect(await until(() => ran.length === 1)).to.equal(true);
    expect(ran).to.deep.equal(['play']);
  });

  it('a vertical or diagonal swipe from the zone is not the nook\'s (only a swipe in is; the diagonal menu swipe is the handle\'s)', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await swipe(c.x - 20, c.y - 60, up(8), {release: false});
    await sleep(60);
    expect(strip(f), 'up').to.equal(null);
    expect(ui.gesture.active).to.have.length(0);
    await input('up', c.x - 20, c.y - 60 - 96);
    await swipe(c.x - 40, c.y - 40, Array.from({length: 12}, (_, i) => [-(i + 1) * 10, -(i + 1) * 10]));
    await sleep(100);
    expect(menuOpen(f), 'diagonal').to.equal(false);
  });

  it('a swipe that starts outside the zone does nothing to the nook', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await swipe(c.x - 200 - 60, c.y, left(8), {release: false});
    await sleep(80);
    expect(strip(f), 'no strip').to.equal(null);
    expect(ui.gesture.active, 'nothing claimed').to.have.length(0);
    await input('up', c.x - 200 - 60 - 96, c.y);
    expect(menuOpen(f)).to.equal(false);
  });

  it('a swipe the other way (outward, or down) is not claimed', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await swipe(c.x - 50, c.y - 30, Array.from({length: 6}, (_, i) => [0, (i + 1) * 4 + 8]), {release: false});
    await sleep(60);
    expect(strip(f)).to.equal(null);
    expect(ui.gesture.active).to.have.length(0);
    await input('up', c.x - 50, c.y + 30);
  });

  it('the visible handle still opens the menu on a tap, and swipes from it still work', async () => {
    const f = await ready(mount());
    const c = centre(f);
    expect(f.root.elementFromPoint(c.x, c.y), 'the visible quarter takes the press').to.equal(f.handle);
    await input('down', c.x, c.y);
    await input('up', c.x, c.y);
    expect(await until(() => menuOpen(f))).to.equal(true);
    f.close();
    await sleep(80);
    await swipe(c.x, c.y, left(8), {release: false});
    expect(await until(() => !!strip(f))).to.equal(true);
    await input('up', c.x - 96, c.y);
  });

  it('with the option off the handle keeps its whole box and only swipes from it count', async () => {
    const f = await ready(mount({zone: 'off'}));
    const c = centre(f);
    expect(f.handle.hasAttribute('data-zone')).to.equal(false);
    expect(f.root.elementFromPoint(c.x - 30, c.y - 30), 'the box takes it').to.equal(f.handle);
    await swipe(c.x - 60, c.y - 20, left(8), {release: false});
    await sleep(80);
    expect(strip(f), 'no strip from outside the handle').to.equal(null);
    await input('up', c.x - 156, c.y - 20);
    await swipe(c.x, c.y, left(8), {release: false});
    expect(await until(() => !!strip(f)), 'from the handle').to.equal(true);
    await input('up', c.x - 96, c.y);
  });

  it('it is on without the attribute, and `off` turns it off live', async () => {
    const f = await ready(mount({zone: 'off'}));
    f.removeAttribute('swipe-zone');
    expect(await until(() => f.handle.hasAttribute('data-zone'))).to.equal(true);
    await sleep(60);
    const c = centre(f);
    await swipe(c.x - 60, c.y - 20, left(8), {release: false});
    expect(await until(() => !!strip(f))).to.equal(true);
    await input('up', c.x - 156, c.y - 20);
    await sleep(60);
    f.setAttribute('swipe-zone', 'off');
    expect(await until(() => !f.handle.hasAttribute('data-zone'))).to.equal(true);
    await swipe(c.x - 60, c.y - 20, left(8), {release: false});
    await sleep(80);
    expect(strip(f)).to.equal(null);
    await input('up', c.x - 156, c.y - 20);
  });

  it('the attribute\'s value is the radius', async () => {
    const f = await ready(mount({zone: '40'}));
    const c = centre(f);
    await swipe(c.x - 60, c.y, left(8), {release: false});
    await sleep(80);
    expect(strip(f), 'beyond 40 px').to.equal(null);
    await input('up', c.x - 156, c.y);
    await swipe(c.x - 30, c.y, left(8), {release: false});
    expect(await until(() => !!strip(f)), 'within it').to.equal(true);
    await input('up', c.x - 126, c.y);
  });

  it('no zone while the nook is off', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await f.setPref({enabled: false});
    await until(() => !f.handle);
    await swipe(c.x - 60, c.y - 20, left(8), {release: false});
    await sleep(80);
    expect(strip(f)).to.equal(null);
    await input('up', c.x - 156, c.y - 20);
  });

  it('the zone leaves a press on a nook surface alone', async () => {
    const f = await ready(mount());
    await f.open('menu');
    await until(() => menuOpen(f));
    const m = f.root.querySelector('x3ui-popover.menu').getBoundingClientRect();
    await swipe(m.left + 20, m.top + 40, left(8), {release: false});
    await sleep(60);
    expect(strip(f)).to.equal(null);
    await input('up', m.left + 20 - 96, m.top + 40);
  });
});

(TOUCH ? describe : describe.skip)('nook swipe zone: the page keeps its scroll (Chromium touch)', () => {
  const scroller = f => {
    const s = document.createElement('div');
    s.className = 'zz';
    s.style.cssText = 'position:fixed;right:0;bottom:0;inline-size:260px;block-size:260px;overflow:auto;background:#eee;z-index:1';
    s.innerHTML = '<div style="block-size:4000px">tall</div>';
    f.append(s);
    s.scrollTop = 800;
    return s;
  };
  it('a swipe down from the zone over a scrolling area scrolls it and is not claimed', async () => {
    const f = await ready(mount());
    const s = scroller(f), c = centre(f);
    await frames(2);
    await swipe(c.x - 40, c.y - 50, Array.from({length: 10}, (_, i) => [0, (i + 1) * 12]), {release: false});
    await sleep(60);
    expect(s.scrollTop, 'the page scrolled').to.be.below(780);
    expect(strip(f), 'the nook did not claim it').to.equal(null);
    expect(ui.gesture.active).to.have.length(0);
    await input('up', c.x - 40, c.y + 40);
  });

  it('a slow start that turns out to be a scroll still scrolls: the hold on the first few pixels lets go', async () => {
    const f = await ready(mount());
    const s = scroller(f), c = centre(f);
    await frames(2);
    await swipe(c.x - 40, c.y - 50, Array.from({length: 24}, (_, i) => [0, (i + 1) * 4]), {release: false});
    await sleep(60);
    expect(s.scrollTop, 'the page scrolled').to.be.below(790);
    expect(strip(f)).to.equal(null);
    await input('up', c.x - 40, c.y + 46);
  });

  it('a swipe in, then up, from the zone is the nook\'s: the page behind does not scroll', async () => {
    const f = await ready(mount());
    const s = scroller(f), c = centre(f);
    await frames(2);
    await swipe(c.x - 50, c.y - 20, [...left(4), ...up(8).map(([, dy]) => [-48, dy])], {release: false});
    expect(await until(() => !!f.root.querySelector('.ml .s[data-k=groups]'))).to.equal(true);
    expect(s.scrollTop, 'the scroll was held').to.equal(800);
    await input('up', c.x - 98, c.y - 116);
  });

  it('a swipe across from the zone over a scrolling area: the nook\'s, the page does not scroll sideways or up', async () => {
    const f = await ready(mount());
    const s = scroller(f), c = centre(f);
    await frames(2);
    await swipe(c.x - 50, c.y - 20, [...left(4), [-48, -3], [-60, -5], [-72, -6], [-84, -8]], {release: false});
    expect(await until(() => !!strip(f))).to.equal(true);
    expect(s.scrollTop).to.equal(800);
    await input('up', c.x - 134, c.y - 28);
  });
});

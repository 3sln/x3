// An anchored surface keeps its last placed position through its exit transition (P5.80): no frame of the exit
// draws it anywhere else (the files demo's ⋯ menu flashed at the top-left corner as it closed).
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {fillMenu} from '../../src/core/menu.js';

const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const settle = async el => { await frames(2); await Promise.all(el.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await frames(1); };
const mid = el => { const r = el.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; };

const EXIT = CSS.supports('overlay', 'auto');
const ui = install(document, {app: 'exit-place'});
let host;
beforeEach(() => {
  host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:240px;top:160px;width:360px';
  document.body.append(host);
});
afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) p.hidePopover();
  host.remove();
  await mouse('move', 5, 5);
  await frames(2);
});

// Every frame from the close until the surface stops rendering (display:none once its exit transition ends).
// The exit slides by a few px (`translate`), so x must hold exactly and y within the rise.
async function exitFrames(el, close) {
  const r0 = el.getBoundingClientRect(), seen = [];
  let on = true;
  const tick = () => {
    if (!on) return;
    const shown = getComputedStyle(el).display !== 'none';
    if (shown) { const r = el.getBoundingClientRect(); seen.push({x: r.left - r0.left, y: r.top - r0.top, open: el.matches(':popover-open')}); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  await close();
  expect(await until(() => !el.matches(':popover-open')), 'it closed').to.equal(true);
  await until(() => getComputedStyle(el).display === 'none', 1500);
  await frames(2);
  on = false;
  const closing = seen.filter(f => !f.open);
  // Firefox has no `overlay` transition: a closed popover leaves the top layer at once, with no exit frames to check
  if (EXIT) expect(closing.length, 'the exit transition rendered frames').to.be.greaterThan(1);
  const off = closing.filter(f => Math.abs(f.x) > 1 || Math.abs(f.y) > 8);
  expect(off, `frames away from the placed position: ${JSON.stringify(off.slice(0, 3))}`).to.deep.equal([]);
}

// The files demo's row: its ⋯ shows only while the row is hovered or holds focus.
function files() {
  host.innerHTML = `<style>
      .fl{margin:0;padding:0;list-style:none}.fl li{display:flex;align-items:center;gap:8px;height:40px;padding-inline:8px}
      .fl li:not(:hover,:focus-within) button{opacity:0}
    </style>
    <ul class="fl">${['a', 'b', 'c'].map(n => `<li tabindex="0"><span style="flex:1">${n}</span><button aria-label="More" popovertarget="em">⋯</button></li>`).join('')}</ul>
    <x3ui-menu id="em" placement="bottom-end" presentation="popover"></x3ui-menu>
    <p id="away" style="margin-top:220px">away</p>`;
  const menu = host.querySelector('#em');
  fillMenu(menu, [{label: 'Open'}, {label: 'Rename'}, {label: 'Delete'}]);
  return {menu, btn: host.querySelector('li button'), away: host.querySelector('#away')};
}
async function openWithMouse(menu, btn) {
  const [x, y] = mid(btn.closest('li'));
  await mouse('move', x, y); await frames(2); // hover the row: the ⋯ appears
  await mouse('click', ...mid(btn));
  expect(await until(() => menu.matches(':popover-open')), 'opened').to.equal(true);
  await settle(menu);
  expect(menu.getBoundingClientRect().top, 'placed under the row, not at the corner').to.be.greaterThan(150);
}

describe('anchored surfaces keep their place while closing', () => {
  describe('a menu on a hover-only ⋯', () => {
    it('picking an item', async () => {
      const {menu, btn} = files();
      await openWithMouse(menu, btn);
      await exitFrames(menu, () => mouse('click', ...mid(menu.querySelector('[role=menuitem]'))));
    });
    it('Escape', async () => {
      const {menu, btn} = files();
      await openWithMouse(menu, btn);
      await exitFrames(menu, () => sendKeys({press: 'Escape'}));
    });
    it('a press outside', async () => {
      const {menu, btn, away} = files();
      await openWithMouse(menu, btn);
      await exitFrames(menu, () => mouse('click', ...mid(away)));
    });
    it('moving away from the row, then a press outside', async () => {
      const {menu, btn} = files();
      await openWithMouse(menu, btn);
      const r0 = menu.getBoundingClientRect();
      await mouse('move', 40, 40); await frames(4); // the row loses :hover; its ⋯ fades out
      expect(menu.matches(':popover-open'), 'leaving the row does not close it').to.equal(true);
      expect(menu.getBoundingClientRect().left).to.be.closeTo(r0.left, 1);
      await exitFrames(menu, () => mouse('click', 40, 40));
    });
    it('the anchor going away', async () => {
      const {menu, btn} = files();
      await openWithMouse(menu, btn);
      await exitFrames(menu, async () => { btn.closest('li').remove(); });
    });
  });

  describe('a popover on an ordinary button', () => {
    const pop = () => {
      host.innerHTML = '<button id="pb" popovertarget="ep" style="margin-left:120px">Filters</button><x3ui-popover id="ep" presentation="popover"><button>Inside</button></x3ui-popover><p id="away" style="margin-top:220px">away</p>';
      return {p: host.querySelector('#ep'), btn: host.querySelector('#pb'), away: host.querySelector('#away')};
    };
    const open = async (p, btn) => {
      await mouse('click', ...mid(btn));
      expect(await until(() => p.matches(':popover-open'))).to.equal(true);
      await settle(p);
    };
    it('Escape', async () => {
      const {p, btn} = pop();
      await open(p, btn);
      await exitFrames(p, () => sendKeys({press: 'Escape'}));
    });
    it('a press outside', async () => {
      const {p, btn, away} = pop();
      await open(p, btn);
      await exitFrames(p, () => mouse('click', ...mid(away)));
    });
    it('its button again', async () => {
      const {p, btn} = pop();
      await open(p, btn);
      await exitFrames(p, () => mouse('click', ...mid(btn)));
    });
    it('hide()', async () => {
      const {p, btn} = pop();
      await open(p, btn);
      await exitFrames(p, async () => p.hide());
    });
    it('reopens placed, with no stale position', async () => {
      const {p, btn} = pop();
      await open(p, btn);
      const r0 = p.getBoundingClientRect();
      p.hide(); await until(() => getComputedStyle(p).display === 'none');
      p.show({x: 420, y: 420}); await settle(p);
      const r1 = p.getBoundingClientRect();
      expect(Math.round(r1.left), 'placed at the new point').to.not.equal(Math.round(r0.left));
      p.hide(); await until(() => getComputedStyle(p).display === 'none');
      p.anchor = null; p.removeAttribute('popovertarget'); btn.removeAttribute('popovertarget');
      p.show(); await settle(p);
      const r2 = p.getBoundingClientRect(), cx = (r2.left + r2.right) / 2, cy = (r2.top + r2.bottom) / 2;
      expect(cx, 'no anchor: centred, not left at the last place').to.be.closeTo(innerWidth / 2, 2);
      expect(cy).to.be.closeTo(innerHeight / 2, 8);
    });
  });
  void ui;
});

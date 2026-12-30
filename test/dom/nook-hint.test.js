// The nook's first-run banner (P5.87, the tail from P5.71): on by default, one line ("This is nook. …") with the live keys,
// an ✕ named Dismiss, gone for good once the nook is opened by any route or the banner dismissed; a tail that points at the
// handle from the side the placement resolved to, at every spot, after a flip, in RTL and in forced colours; it waits
// under strips and the tour. Chromium (real touch for the swipe) and Firefox (a real mouse).
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {tutorial} from '../../src/compositions/nook/tutorial.js';
import attach from '../../src/compositions/nook/mobile.js';
import {enter} from './nook-swipe.js';
import {tapArea} from '../../src/compositions/nook/zone.js';
import {expectAimed, shapeOf} from './callout-helpers.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};

const made = [];
afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const d of made.splice(0)) await d();
});

/** A page in an iframe at the page's top-left (its own viewport) with a nook frame; `hint` is the install option, `attr` the frame's attribute. */
async function page({w = 390, h = 560, hint, attr, dir = 'ltr', touch = false, tour = false, app = `h${Math.random().toString(36).slice(2, 7)}`} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${w}px;block-size:${h}px;z-index:99999;background:#fff`;
  fr.srcdoc = `<!doctype html><html dir="${dir}"><body style="margin:0"><main style="block-size:100vh"></main></body></html>`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app, ...(touch ? {input: 'touch'} : {})});
  const nook = installNook(ui, {...(hint !== undefined ? {hint} : {}), ...(tour ? {tutorial: tutorial({medium: () => 'desktop'})} : {})});
  const mk = () => {
    const f = doc.createElement('x3-nook-frame');
    f.setAttribute('app', app);
    f.setAttribute('always', '');
    if (attr) f.setAttribute('hint', attr);
    doc.body.append(f);
    return f;
  };
  const f = mk();
  made.push(async () => {
    for (const x of doc.querySelectorAll('x3-nook-frame')) x.remove();
    nook.dispose(); fr.remove();
    for (const k of Object.keys(localStorage)) if (k.startsWith(`x3:v1:app:${app}:`)) localStorage.removeItem(k);
    await frames(2);
  });
  await frames(3);
  const p = {fr, doc, win, ui, nook, f, hint: () => p.f.root.querySelector('.hint')};
  /** The page again: this frame goes, a new one for the same app comes (a reload). */
  p.again = async () => { p.f.remove(); p.f = mk(); await until(() => p.f.handle); await sleep(250); };
  return p;
}
const markOf = p => { const m = p.f.handle.firstChild.getBoundingClientRect(); return {x: m.left + m.width / 2, y: m.top + m.height / 2}; };
/** The arrow faces the handle and its tip lands on the handle's centre less the gap (4 px off the handle's box); the banner is on screen. */
function aimed(p, label) {
  const s = expectAimed(p.hint(), p.f.anchor.getBoundingClientRect(), markOf(p), 4, label), a = tapArea(p.f, p.win), m = markOf(p);
  expect(Math.hypot(s.tip.x - m.x, s.tip.y - m.y), `${label}: the tip is by the dot`).to.be.below(24);
  expect(s.tip.x, `${label}: toward the tap zone`).to.be.within(a.l - 6, a.r + 6);
  expect(s.tip.y, `${label}: toward the tap zone`).to.be.within(a.t - 6, a.b + 6);
  const r = p.hint().getBoundingClientRect();
  expect(r.left >= 0 && r.top >= 0 && r.right <= p.win.innerWidth && r.bottom <= p.win.innerHeight, `${label}: on screen`).to.equal(true);
  return s;
}
const gone = p => p.hint() === null;
const found = async (p, label) => {
  expect(await until(() => gone(p)), `${label}: gone`).to.equal(true);
  expect(await until(() => p.f.prefs.hinted), `${label}: stored`).to.equal(true);
  p.f.close();
  await p.again();
  expect(p.hint(), `${label}: never again`).to.equal(null);
};

describe('nook first-run banner: what it says', () => {
  it('shows by default: one line with the menu\'s live keys and an ✕ named Dismiss (44 px), no other button', async () => {
    const p = await page();
    expect(await until(() => p.hint()?.matches(':popover-open'))).to.equal(true);
    expect(await until(() => p.ui.commands.get('nook.menu')?.display?.length > 0), 'the keyboard layer bound the menu').to.equal(true);
    const keys = p.ui.commands.get('nook.menu').display[0];
    expect(await until(() => p.hint().querySelector('p').textContent === `This is nook. Click or press ${keys} to open.`), p.hint().querySelector('p').textContent).to.equal(true);
    expect(p.hint().getAttribute('role')).to.equal('note');
    const bs = p.hint().querySelectorAll('button');
    expect(bs.length, 'only the ✕').to.equal(1);
    expect(bs[0].getAttribute('aria-label')).to.equal('Dismiss');
    expect(bs[0].querySelector('x3-icon').getAttribute('key')).to.equal('close');
    const b = bs[0].getBoundingClientRect(), r = p.hint().getBoundingClientRect();
    expect(b.width).to.be.at.least(44);
    expect(b.height).to.be.at.least(44);
    expect(b.right, 'at the banner\'s end').to.be.closeTo(r.right - 4, 4);
    expect(r.height, 'one slim line').to.be.below(44);
    expect(p.f.prefs.hinted, 'shown is not found').to.equal(false);
  });

  it('on touch it says tap', async () => {
    const p = await page({touch: true});
    expect(await until(() => p.hint())).to.equal(true);
    expect(p.hint().querySelector('p').textContent).to.equal('This is nook. Tap to open.');
  });

  it('the {keys} follow a remap, and nothing else rewrites the line', async () => {
    const p = await page();
    expect(await until(() => /press .+ to open/.test(p.hint()?.querySelector('p').textContent ?? ''))).to.equal(true);
    let writes = 0;
    const mo = new p.win.MutationObserver(m => { writes += m.length; });
    mo.observe(p.hint().querySelector('p'), {childList: true, characterData: true, subtree: true});
    p.ui.commands.register({name: 'x.other', label: 'Other', run() {}});
    await frames(3);
    expect(writes, 'a registry change that changes nothing writes nothing (read once)').to.equal(0);
    p.ui.bindings.remap('nook.menu', 'Alt+J');
    const keys = () => p.ui.commands.get('nook.menu').display[0];
    expect(await until(() => /J$/.test(keys()))).to.equal(true);
    expect(await until(() => p.hint().querySelector('p').textContent === `This is nook. Click or press ${keys()} to open.`), p.hint().querySelector('p').textContent).to.equal(true);
    mo.disconnect();
  });

  it('`{text}` is the app\'s own words; `hint: \'off\'` and the frame\'s attribute turn it off, the attribute wins', async () => {
    let p = await page({hint: {text: 'This is the shortcut corner.'}});
    expect(await until(() => p.hint())).to.equal(true);
    expect(p.hint().querySelector('p').textContent).to.equal('This is the shortcut corner.');
    p = await page({hint: 'off'});
    await sleep(300);
    expect(p.hint(), 'off').to.equal(null);
    p = await page({hint: 'off', attr: 'auto'});
    expect(await until(() => p.hint()), 'the attribute turns it on').to.equal(true);
    p = await page({attr: 'off'});
    await sleep(300);
    expect(p.hint(), 'the attribute turns it off').to.equal(null);
  });
});

describe('nook first-run banner: gone for good', () => {
  it('Dismiss', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    p.hint().querySelector('button').click();
    await found(p, 'Dismiss');
  });

  it('opened by a click on the handle', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    p.f.handle.click();
    await found(p, 'the handle');
  });

  it('opened by a tap in the tap zone', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    await sleep(100);
    const a = tapArea(p.f, p.win), x = (a.l + a.r) / 2, y = (a.t + a.b) / 2;
    await input('down', x, y);
    await input('up', x, y);
    await found(p, 'the tap zone');
  });

  it('opened by the key', async () => {
    const p = await page();
    expect(await until(() => p.hint() && p.ui.commands.get('nook.menu')?.display?.length > 0)).to.equal(true);
    const mac = !!p.ui.bindings.isMac;
    p.doc.body.dispatchEvent(new p.win.KeyboardEvent('keydown', {key: mac ? 'µ' : 'm', code: 'KeyM', altKey: true, bubbles: true, cancelable: true, composed: true}));
    await found(p, 'Alt+M');
  });

  it('opened by the app\'s own menu button', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    const more = p.doc.createElement('button');
    more.textContent = 'More';
    p.doc.querySelector('main').append(more);
    await p.nook.openMenu({anchor: more});
    await found(p, 'the menu button');
  });

  it('never shows while the person has hidden the handle, and is back if they bring it back', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    await p.f.setPref({handle: 'hidden'});
    expect(await until(() => gone(p)), 'gone when hidden').to.equal(true);
    expect(p.f.prefs.hinted, 'not marked found').to.equal(false);
    await p.again();
    await sleep(200);
    expect(p.hint(), 'not on a new page either').to.equal(null);
    await p.f.setPref({handle: 'small'});
    expect(await until(() => p.hint()), 'back with the dot').to.equal(true);
  });

  it('opened by a hold', async () => {
    const p = await page({touch: true});
    p.ui.commands.register({name: 'h.play', label: 'Play', icon: 'play', quick: 9, run() {}});
    expect(await until(() => p.hint())).to.equal(true);
    const l = p.f.use(attach);
    made.push(async () => l.dispose());
    await sleep(700); // the touch layer swallows a click in the first 600 ms of a window's life
    const m = markOf(p);
    p.f.zoneMouse = true;
    const at = await enter(input, m);
    expect(await until(() => p.f.root.querySelector('.ml .s')), 'the quick row').to.equal(true);
    await input('up', at.x, at.y);
    await found(p, 'a hold');
  });
});

describe('nook first-run banner: where it is', () => {
  for (const dir of ['ltr', 'rtl']) {
    it(`the tail points at the dot at each of the six spots (${dir})`, async () => {
      const p = await page({dir, w: 390, h: 560});
      expect(await until(() => p.hint())).to.equal(true);
      for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left-center', 'right-center']) {
        await p.f.setPosition(spot);
        await frames(4);
        expect(await until(() => p.hint()?.dataset.x3Arrow), spot).to.equal(true);
        aimed(p, `${dir} ${spot}`);
      }
    });
  }

  it('with a safe area the dot moves in to its corner and the tail follows it', async () => {
    const p = await page({w: 390, h: 560});
    expect(await until(() => p.hint())).to.equal(true);
    for (const [k, v] of Object.entries({left: 12, right: 20, top: 47, bottom: 34})) p.doc.documentElement.style.setProperty(`--x3-inset-${k}`, `${v}px`);
    for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right']) {
      await p.f.setPosition(spot);
      await frames(4);
      const r = p.f.anchor.getBoundingClientRect();
      expect(spot.startsWith('top') ? r.top : p.win.innerHeight - r.bottom, `${spot}: on the end safe edge`).to.be.closeTo(spot.startsWith('top') ? 47 : 34, 1);
      aimed(p, `safe ${spot}`);
    }
  });

  it('the arrow points at the dot at every spot, LTR and RTL, portrait and landscape, with emulated safe areas', async () => {
    for (const dir of ['ltr', 'rtl']) for (const [w, h, ins] of [[390, 560, {left: 0, right: 0, top: 47, bottom: 34}], [640, 360, {left: 47, right: 47, top: 0, bottom: 21}]]) {
      const p = await page({dir, w, h});
      expect(await until(() => p.hint())).to.equal(true);
      for (const [k, v] of Object.entries(ins)) p.doc.documentElement.style.setProperty(`--x3-inset-${k}`, `${v}px`);
      for (const spot of ['bottom-right', 'bottom-left', 'top-left', 'top-right', 'left-center', 'right-center', 'top-center', 'bottom-center']) {
        try { await p.f.setPosition(spot); } catch { continue; } // a spot this orientation does not offer
        await frames(4);
        const r = p.hint().getBoundingClientRect();
        expect(r.left >= ins.left && r.top >= ins.top && r.right <= w - ins.right && r.bottom <= h - ins.bottom, `${dir} ${w}x${h} ${spot}: inside the safe area`).to.equal(true);
        aimed(p, `${dir} ${w}x${h} ${spot}`);
      }
    }
  });

  it('the tail points at it at the top and bottom middles too (landscape)', async () => {
    const p = await page({w: 640, h: 360});
    expect(await until(() => p.hint())).to.equal(true);
    for (const spot of ['bottom-center', 'top-center']) {
      await p.f.setPosition(spot);
      await frames(4);
      aimed(p, spot);
    }
  });

  it('after a flip the tail moves to the side that now faces the handle', async () => {
    const p = await page({w: 390, h: 560});
    expect(await until(() => p.hint()?.dataset.x3Arrow)).to.equal(true);
    await p.f.setPosition('top-right');
    await frames(4);
    expect(p.hint().dataset.x3Arrow, 'below the handle at the top').to.equal('bottom');
    aimed(p, 'top');
    p.hint().querySelector('p').style.blockSize = '700px';
    p.fr.style.blockSize = '760px';
    await p.f.setPosition('left-center');
    await frames(6);
    aimed(p, 'side');
  });

  it('it keeps clear of the app\'s bars', async () => {
    const p = await page({w: 390, h: 560});
    p.doc.documentElement.style.setProperty('--x3-app-inset-bottom', '120px');
    expect(await until(() => p.hint()?.dataset.x3Arrow)).to.equal(true);
    await p.f.setPosition('bottom-left');
    await frames(4);
    expect(p.hint().getBoundingClientRect().bottom).to.be.at.most(560 - 120);
  });

  it('it waits, hidden, under a strip the nook draws, and returns', async () => {
    const p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    const strip = p.doc.createElement('div');
    strip.className = 'ml';
    strip.setAttribute('popover', 'manual');
    p.f.root.append(strip);
    strip.showPopover();
    expect(await until(() => p.win.getComputedStyle(p.hint()).visibility === 'hidden')).to.equal(true);
    strip.hidePopover();
    expect(await until(() => p.win.getComputedStyle(p.hint()).visibility !== 'hidden')).to.equal(true);
    strip.remove();
  });

  it('it is gone under a nook surface, and waits under the tour until the tour marks the nook found', async () => {
    let p = await page();
    expect(await until(() => p.hint())).to.equal(true);
    await p.f.open('options');
    expect(await until(() => gone(p)), 'a surface').to.equal(true);
    p = await page({tour: true});
    expect(await until(() => p.hint())).to.equal(true);
    const done = p.f.tour();
    expect(await until(() => p.win.getComputedStyle(p.hint()).visibility === 'hidden'), 'under the tour').to.equal(true);
    expect(p.f.prefs.hinted, 'the tour is not the person opening it').to.equal(false);
    p.win.dispatchEvent(new p.win.KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, cancelable: true}));
    await done;
    expect(await until(() => gone(p) && p.f.prefs.hinted), 'the tour ended: found').to.equal(true);
  });

  it('in forced colours one CanvasText outline runs round the banner and its arrow, and no shadow', async () => {
    const p = await page();
    expect(await until(() => p.hint()?.dataset.x3Arrow)).to.equal(true);
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await frames(3);
      const {svg} = shapeOf(p.hint()), box = p.win.getComputedStyle(p.hint()), path = p.win.getComputedStyle(svg.firstChild);
      expect(box.borderTopWidth, 'the box\'s own border steps aside').to.equal('0px');
      expect(path.stroke, 'the outline is CanvasText (the forced text colour)').to.equal(box.color);
      expect(p.win.getComputedStyle(svg).filter).to.equal('none');
      expect(p.hint().dataset.x3Arrow).to.equal('top');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  it('outside forced colours the surface is one SVG shape with the drop shadow; the box draws nothing itself', async () => {
    const p = await page();
    expect(await until(() => p.hint()?.dataset.x3Arrow)).to.equal(true);
    const {svg, d} = shapeOf(p.hint()), box = p.win.getComputedStyle(p.hint()), path = p.win.getComputedStyle(svg.firstChild);
    expect(p.hint().firstChild, 'the surface is the first child').to.equal(svg);
    expect(svg.getAttribute('aria-hidden')).to.equal('true');
    expect(p.win.getComputedStyle(svg).pointerEvents).to.equal('none');
    expect(d.match(/M/g).length, 'one path: box and arrow together').to.equal(1);
    expect(box.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(box.boxShadow).to.equal('none');
    expect(box.filter).to.equal('none');
    expect(p.win.getComputedStyle(svg).filter).to.contain('drop-shadow');
    expect(path.stroke).to.equal('none');
    expect(path.fill).to.not.equal('none');
  });
});

describe('nook turned on: the note', () => {
  const NOTE = 'Navigation and page actions are in here now. To get them back, turn the nook off in its options.';
  it('says where things went and the way back, to a person who found the nook before too; not for a nook that starts on', async () => {
    const p = await page();
    p.f.remove();
    p.f = p.doc.createElement('x3-nook-frame');
    p.f.setAttribute('app', 'turn');
    p.doc.body.append(p.f);
    await frames(3);
    p.f.setPref({hinted: true});
    await executeServerCommand('mouse', {type: 'click', x: 60, y: 60}); // someone is using the page
    p.ui.prefs.set('nook.enabled', true);
    expect(await until(() => p.hint()?.querySelector('p').textContent === NOTE)).to.equal(true);
    p.f.open('menu');
    expect(await until(() => gone(p)), 'opened: it goes').to.equal(true);
    p.f.close();
    p.f.remove();
    p.doc.body.append(p.f);
    await sleep(250);
    expect(p.hint(), 'on from the start').to.equal(null);
    p.ui.prefs.set('nook.enabled', undefined);
  });
});

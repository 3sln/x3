// Where the nook sits (P5.47): a full circle at the viewport's edge that the edge clips (a quarter in a corner, half on an
// edge), one spot per orientation, the spots on offer, a keyboard resize that never flips the orientation, moving it by
// keyboard and mouse, and the menu opened from an app's own control. Each case is a page of its own (an iframe), so
// its viewport can be portrait or landscape. Chromium and Firefox.
import {expect} from 'chai';
import {phone} from './nook-phone.js';
import {pointOf, SPOTS} from '../../src/compositions/nook/position.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const centre = r => [r.left + r.width / 2, r.top + r.height / 2];

let p;
afterEach(async () => { await p?.dispose(); p = null; });

describe('nook position: the handle is a full circle at the edge', () => {
  for (const [name, w, h] of [['portrait', 390, 800], ['landscape', 800, 390]]) {
    it(`${name}: at each spot its centre is on the corner point or the edge line, the mark is in the visible part, and the visible part takes the touch`, async () => {
      p = await phone(w, h);
      expect(p.f.orientation).to.equal(name);
      expect(p.f.spots).to.have.members(SPOTS[name]);
      for (const spot of SPOTS[name]) {
        await p.f.setPosition(spot);
        await frames(2);
        const hd = p.handle(), [cx, cy] = centre(hd.getBoundingClientRect()), [px, py] = pointOf(spot, w, h);
        expect(hd.dataset.pos).to.equal(spot);
        expect(Math.abs(cx - px) < 1.5 && Math.abs(cy - py) < 1.5, `${spot}: centre ${cx},${cy} on ${px},${py}`).to.equal(true);
        const cs = getComputedStyle(hd, '::before'), mark = hd.firstChild.getBoundingClientRect();
        expect(cs.borderTopLeftRadius, 'a circle').to.equal('50%');
        expect(parseFloat(cs.width), 'the default size').to.equal(64);
        expect(mark.left >= -0.5 && mark.top >= -0.5 && mark.right <= w + 0.5 && mark.bottom <= h + 0.5, `${spot}: the mark is on screen`).to.equal(true);
        // the visible hit area is 48 px or more each way, measured on screen
        const into = [px < w / 2 ? 1 : px > w / 2 ? -1 : 0, py < h / 2 ? 1 : py > h / 2 ? -1 : 0];
        const probe = (dx, dy) => p.f.root.elementFromPoint(px + into[0] * dx + (into[0] ? 0 : dx), py + into[1] * dy + (into[1] ? 0 : dy));
        expect(probe(40, 40) === hd || probe(40, 40)?.closest?.('.handle') === hd, `${spot}: 40 px in from the edge still takes the touch`).to.equal(true);
      }
    });
  }

  it('the mark is symmetric: the same drawing at every spot (nothing is rotated)', async () => {
    p = await phone(390, 800);
    for (const spot of SPOTS.portrait) {
      await p.f.setPosition(spot);
      expect(getComputedStyle(p.handle().firstChild).rotate, spot).to.be.oneOf(['none', '0deg']);
    }
  });

  it('safe-area insets move the point the circle is centred on; `--x3-nook-size` sets the diameter', async () => {
    p = await phone(390, 800);
    p.doc.documentElement.style.setProperty('--x3-inset-bottom', '20px');
    p.doc.documentElement.style.setProperty('--x3-inset-right', '10px');
    p.doc.documentElement.style.setProperty('--x3-nook-size', '80px');
    await frames(2);
    const hd = p.handle(), [cx, cy] = centre(hd.getBoundingClientRect());
    expect(cx).to.be.closeTo(390 - 10, 1.5);
    expect(cy).to.be.closeTo(800 - 20, 1.5);
    expect(parseFloat(getComputedStyle(hd, '::before').width)).to.equal(80);
  });

  it('it overlays the app\'s bars: --x3-app-inset-bottom does not lift it, and the frame publishes its footprint for the bar to pad itself with', async () => {
    p = await phone(390, 800);
    p.doc.documentElement.style.setProperty('--x3-app-inset-bottom', '60px');
    await frames(2);
    expect(centre(p.handle().getBoundingClientRect())[1]).to.be.closeTo(800, 1.5);
    const get = spot => p.f.style.getPropertyValue(`--x3-nook-inset-${spot}`), foot = 'calc(var(--x3-nook-size, 64px) / 2 + 8px)';
    expect(get('bottom-right')).to.equal(foot);
    expect(['bottom-left', 'top-right', 'top-left', 'left-center', 'right-center'].map(get)).to.deep.equal(Array(5).fill('0px'));
    await p.f.setPosition('top-left');
    expect([get('top-left'), get('bottom-right')]).to.deep.equal([foot, '0px']);
    await p.f.setPosition('left-center');
    expect(get('left-center')).to.equal(foot);
    p.f.always = false;
    p.f.setPref({enabled: false});
    expect(get('left-center'), 'off: nothing to make room for').to.equal('0px');
  });
});

describe('nook position: orientation and the remembered spot', () => {
  it('a height-only resize while a text field has focus (the on-screen keyboard) does not flip the orientation', async () => {
    p = await phone(390, 800);
    await p.f.setPosition('left-center');
    p.doc.getElementById('field').focus();
    await p.size(390, 300); // the keyboard took the room: now wider than tall
    expect(p.win.innerHeight).to.equal(300);
    expect(p.f.orientation, 'still portrait').to.equal('portrait');
    expect(p.f.position).to.equal('left-center');
    expect(p.f.spots).to.have.members(SPOTS.portrait);
    p.doc.getElementById('field').blur();
    await p.size(390, 800);
    await p.size(390, 300);
    expect(await until(() => p.f.orientation === 'landscape'), 'without a field in focus a short window is landscape').to.equal(true);
  });

  it('a width change while a field has focus (a rotation) does flip it', async () => {
    p = await phone(390, 800);
    p.doc.getElementById('field').focus();
    await p.size(800, 390);
    expect(p.f.orientation).to.equal('landscape');
  });

  it('one spot per orientation: a corner carries over, an edge middle maps to the nearest corner, and each orientation keeps its own', async () => {
    p = await phone(390, 800);
    expect(p.f.position, 'default: the bottom corner on the person\'s side').to.equal('bottom-right');
    await p.f.setPosition('top-left');
    await p.size(800, 390);
    expect(p.f.position, 'a corner carries over').to.equal('top-left');
    await p.f.setPosition('top-center');
    expect(JSON.parse(localStorage.getItem('x3:v1:app:ph:preferences:nook.landscape'))).to.equal('top-center');
    expect(JSON.parse(localStorage.getItem('x3:v1:app:ph:preferences:nook.portrait'))).to.equal('top-left');
    await p.size(390, 800);
    expect(p.f.position, 'portrait kept its own').to.equal('top-left');
    await p.f.setPosition('left-center');
    await p.f.setPref({landscape: 'auto', portrait: 'right-center'});
    await p.size(800, 390);
    expect(p.f.position, 'an edge middle maps to its nearest corner until the person places it here').to.equal('bottom-right');
    let threw = false;
    try { await p.f.setPosition('left-center'); } catch { threw = true; }
    expect(threw, 'a spot that is not on offer in this orientation').to.equal(true);
  });

  it('the hand attribute is the side of the default spot', async () => {
    p = await phone(390, 800, {hand: 'left'});
    expect(p.f.position).to.equal('bottom-left');
  });
});

describe('nook position: moving it by keyboard and mouse', () => {
  const zones = () => [...p.f.root.querySelectorAll('.mv .z')];
  const near = () => p.f.root.querySelector('.mv .z[data-near]')?.dataset.pos;

  it('Move nook: every spot is outlined and the live handle stays put; arrows move to the spot that way, Enter places it', async () => {
    p = await phone(390, 800);
    await p.f.open('move');
    expect(zones().map(z => z.dataset.pos)).to.have.members(SPOTS.portrait);
    expect(near()).to.equal('bottom-right');
    const stays = p.handle().getBoundingClientRect().top;
    p.key('ArrowLeft');
    expect(near()).to.equal('bottom-left');
    expect(p.f.root.querySelector('.mv .pv').dataset.pos, 'a preview shows the destination').to.equal('bottom-left');
    expect(p.handle().getBoundingClientRect().top, 'the live handle has not moved').to.equal(stays);
    expect(p.handle().hasAttribute('data-moving')).to.equal(true);
    p.key('ArrowUp');
    expect(near()).to.equal('left-center');
    p.key('Tab');
    expect(near()).to.equal('right-center');
    p.key('Enter');
    expect(await until(() => p.f.position === 'right-center')).to.equal(true);
    expect(p.f.root.querySelector('.mv')).to.equal(null);
    expect(p.handle().hasAttribute('data-moving')).to.equal(false);
  });

  it('Escape cancels: the spot is as it was', async () => {
    p = await phone(390, 800);
    await p.f.open('move');
    p.key('ArrowLeft');
    p.key('Escape');
    expect(p.f.root.querySelector('.mv')).to.equal(null);
    await sleep(50);
    expect(p.f.position).to.equal('bottom-right');
  });

  it('a click on an outline places the nook there; a click anywhere else cancels', async () => {
    p = await phone(390, 800);
    await p.f.open('move');
    const z = zones().find(x => x.dataset.pos === 'top-right');
    z.dispatchEvent(new p.win.PointerEvent('pointerdown', {bubbles: true, composed: true, cancelable: true}));
    expect(await until(() => p.f.position === 'top-right')).to.equal(true);
    await p.f.open('move');
    p.doc.body.dispatchEvent(new p.win.PointerEvent('pointerdown', {bubbles: true, composed: true}));
    expect(p.f.root.querySelector('.mv')).to.equal(null);
    expect(p.f.position).to.equal('top-right');
  });

  it('Move nook is an item of nook options, and the command is listed', async () => {
    p = await phone(390, 800);
    await p.f.open('options');
    const m = p.f.root.querySelector('x3-menu');
    await until(() => m.open);
    [...m.querySelectorAll(':scope > button')].find(b => b.textContent.trim() === 'Move nook').click();
    expect(await until(() => p.f.root.querySelector('.mv .z'))).to.not.equal(null);
    p.key('Escape');
    expect(p.ui.commands.get('nook.move').label).to.equal('Move nook');
  });

  it('opening another surface, or turning the nook off, ends the move', async () => {
    p = await phone(390, 800);
    await p.f.open('move');
    p.f.always = false;
    p.f.setPref({enabled: false});
    expect(await until(() => !p.f.root.querySelector('.mv'))).to.equal(true);
  });
});

describe('nook position: openMenu({anchor}) reuses the menu from an app\'s own control', () => {
  it('opens the nook\'s menu against the anchor, works while the nook is off, and gives focus back to the anchor', async () => {
    p = await phone(390, 800, {on: false});
    p.ui.commands.register([{name: 'go.home', label: 'Home', icon: 'home', group: 'Go to', quick: 5, run() { p.ran = true; }}]);
    const more = p.doc.createElement('button');
    more.textContent = 'More';
    more.style.cssText = 'position:fixed;left:300px;bottom:0;inline-size:80px;block-size:48px';
    p.doc.body.append(more);
    expect(p.f.mode.getValue()).to.equal('off');
    p.win.focus();
    more.focus();
    expect(p.doc.activeElement, 'the control has focus').to.equal(more);
    const m = await p.f.openMenu({anchor: more});
    expect(m, 'the menu, though the handle is off').to.not.equal(null);
    const pop = p.f.root.querySelector('x3-popover.menu');
    expect(await until(() => pop.open)).to.equal(true);
    expect(pop.getAttribute('placement'), 'toward the room: above a control at the bottom').to.equal('top');
    expect(more.getAttribute('aria-expanded')).to.equal('true');
    await frames(3);
    const r = pop.getBoundingClientRect();
    if (pop.presentation === 'popover') expect(r.bottom, 'above the control').to.be.at.most(more.getBoundingClientRect().top + 1);
    else expect(pop.presentation, 'a phone-width screen gets the bottom sheet, as from the handle').to.equal('sheet');
    await until(() => pop.querySelector('.groups .tile'));
    pop.querySelector('.groups .tile').click(); // an item runs from the menu
    expect(await until(() => p.ran)).to.equal(true);
    pop.hide();
    expect(await until(() => p.doc.activeElement === more), 'focus is back on the control').to.equal(true);
    expect(await until(() => more.getAttribute('aria-expanded') === 'false')).to.equal(true);
    expect(p.f.root.querySelector('.handle').hidden, 'the nook itself stays off').to.equal(true);
    // the driver has the same call
    expect(await p.nook.openMenu({anchor: more})).to.not.equal(null);
  });

  it('is refused under an app modal, and without an anchor', async () => {
    p = await phone(390, 800);
    expect(await p.f.openMenu({})).to.equal(null);
    const d = p.doc.createElement('dialog');
    p.doc.body.append(d);
    d.showModal();
    await frames(2);
    expect(await p.f.openMenu({anchor: d})).to.equal(null);
    d.close();
  });
});

describe('nook position: the keyboard layer follows the edge', () => {
  it('the tooltip goes toward the page, away from the nook\'s edge', async () => {
    p = await phone(800, 390);
    for (const [spot, tip] of [['top-left', 'right'], ['bottom-right', 'left'], ['top-center', 'right']]) {
      await p.f.setPosition(spot);
      await frames(2);
      const h = p.handle();
      h.dispatchEvent(new p.win.PointerEvent('pointerenter', {pointerType: 'mouse'}));
      expect(await until(() => h.dataset.tipPlacement === tip), `${spot}: tooltip`).to.equal(true);
    }
  });
});

describe('nook position: spots the app blocks (P5.52)', () => {
  const stored = o => JSON.parse(localStorage.getItem(`x3:v1:app:ph:preferences:nook.${o}`));
  const zones = () => [...p.f.root.querySelectorAll('.mv .z')].map(z => z.dataset.pos);

  it('a blocked spot is never offered: not in `spots`, not outlined by Move nook, not reached by its arrows; each orientation has its own list', async () => {
    p = await phone(800, 390);
    p.f.blockedPositions = {landscape: ['bottom-center', 'top-right'], portrait: ['left-center']};
    expect(p.f.spots).to.have.members(SPOTS.landscape.filter(s => s !== 'bottom-center' && s !== 'top-right'));
    await p.f.open('move');
    expect(zones()).to.have.members(p.f.spots);
    expect(zones()).to.not.include('bottom-center');
    p.f.close();
    await p.size(390, 800);
    expect(p.f.spots, 'portrait has its own list').to.not.include('left-center');
    expect(p.f.spots).to.include('right-center');
    let threw = false;
    try { await p.f.setPosition('left-center'); } catch { threw = true; }
    expect(threw, 'moving to a blocked spot is refused').to.equal(true);
  });

  it('the attributes blocked-portrait and blocked-landscape are the same list, and the default skips a blocked spot', async () => {
    p = await phone(800, 390);
    expect(p.f.position).to.equal('bottom-right');
    p.f.setAttribute('blocked-landscape', 'bottom-right bottom-center');
    expect(await until(() => p.f.position === 'top-right'), 'the next spot on the same side').to.equal(true);
    expect(p.f.blockedPositions).to.deep.equal({portrait: [], landscape: ['bottom-right', 'bottom-center']});
  });

  it('a remembered spot that becomes blocked moves to the nearest allowed one on its edge, and the stored value follows', async () => {
    p = await phone(800, 390);
    await p.f.setPosition('bottom-center');
    p.f.blockedPositions = {landscape: ['bottom-center']};
    expect(await until(() => p.f.position === 'bottom-right' || p.f.position === 'bottom-left'), 'same edge').to.equal(true);
    expect(await until(() => stored('landscape') === p.f.position), 'stored, so it does not keep resolving against a stale value').to.equal(true);
    p.f.blockedPositions = null;
    await sleep(60);
    expect(p.f.position, 'lifting the block does not undo it').to.not.equal('bottom-center');
  });

  it('an unknown stored value (an older version) is treated the same way', async () => {
    localStorage.setItem('x3:v1:app:ph:preferences:nook.landscape', JSON.stringify('top-center-ish'));
    p = await phone(800, 390);
    expect(SPOTS.landscape.includes(p.f.position), 'a real spot').to.equal(true);
    expect(['auto', ...SPOTS.landscape], 'the preferences layer drops a value that is not an option').to.include(p.f.prefs.landscape);
  });

  it('every spot blocked: the nook stays where the rules put it and cannot be moved', async () => {
    p = await phone(800, 390);
    p.f.blockedPositions = {landscape: [...SPOTS.landscape]};
    await sleep(60);
    expect(p.f.spots).to.deep.equal([]);
    expect(p.f.movable).to.equal(false);
    expect(p.f.position, 'it keeps the spot it had').to.equal('bottom-right');
    expect(await p.f.open('move'), 'there is nothing to choose').to.equal(null);
  });
});

describe('nook: people turn it on, unless it is always on (D669)', () => {
  const key = 'x3:v1:app:ph:preferences:nook.enabled';
  const optionsText = async () => { await p.f.open('options'); await until(() => p.f.root.querySelector('x3-menu')); return p.f.root.querySelector('x3-menu').textContent; };

  it('a plain frame starts off, with the switch in the preferences and a command, and stays on once turned on', async () => {
    p = await phone(390, 800, {on: false});
    localStorage.removeItem(key);
    await p.ui.prefs.set('nook.enabled', undefined);
    expect(p.f.always).to.equal(false);
    expect(await until(() => p.f.mode.getValue() === 'off')).to.equal(true);
    expect(p.f.handle).to.equal(null);
    expect(p.ui.prefs.list().map(f => f.id)).to.include('nook.enabled');
    expect(await until(() => p.ui.commands.has('nook.toggle'))).to.equal(true);
    await p.ui.commands.invoke('nook.toggle');
    expect(await until(() => p.f.mode.getValue() === 'on' && !!p.f.handle)).to.equal(true);
    expect(JSON.parse(localStorage.getItem(key))).to.equal(true);
    await p.f.setPref({handle: 'hidden'});
    await p.f.reset();
    expect(p.f.prefs.handle, 'reset puts its options back').to.equal('small');
    expect(p.f.mode.getValue(), 'and leaves it on').to.equal('on');
  });

  it('always: no off item in nook options or the preferences, and a stored off is ignored and cleared', async () => {
    localStorage.setItem(key, 'false');
    p = await phone(390, 800);
    expect(p.f.always).to.equal(true);
    expect(p.f.mode.getValue(), 'a remembered off is ignored').to.equal('on');
    expect(await until(() => localStorage.getItem(key) === null || JSON.parse(localStorage.getItem(key)) !== false), 'and cleared').to.equal(true);
    expect(await optionsText()).to.not.contain('Turn the nook off');
    expect(p.ui.prefs.list().map(f => f.id), 'not in the preferences screen').to.not.include('nook.enabled');
    expect(p.ui.prefs.list().map(f => f.id), 'its other options are').to.include('nook.handle');
    expect(p.ui.commands.has('nook.toggle'), 'no on/off command where the nook cannot be turned off').to.equal(false);
  });

  it('always: disposing the driver while the frame is in the page ends quietly', async () => {
    p = await phone(390, 800);
    let sets = 0;
    const {set} = p.ui.prefs;
    p.ui.prefs.set = (...a) => { if (++sets > 50) throw new Error('it keeps setting'); return set.apply(p.ui.prefs, a); };
    p.nook.dispose();
    await new Promise(r => setTimeout(r, 100));
    expect(sets).to.be.below(5);
  });

  it('default="on": it starts on, the off item is there, works, and persists', async () => {
    p = await phone(390, 800);
    p.f.setAttribute('default', 'on');
    p.f.always = false;
    expect(p.f.mode.getValue()).to.equal('on');
    expect(await optionsText()).to.contain('Turn the nook off');
    expect(p.ui.prefs.list().map(f => f.id), 'in the preferences screen').to.include('nook.enabled');
    expect(await until(() => p.ui.commands.has('nook.toggle')), 'the nook registers its on/off command').to.equal(true);
    expect(p.ui.commands.has('nook.enabled'), 'nook.enabled is a preference only').to.equal(false);
    await p.f.setPref({enabled: false});
    expect(await until(() => p.f.mode.getValue() === 'off')).to.equal(true);
    expect(JSON.parse(localStorage.getItem(key))).to.equal(false);
    p.f.always = true;
    expect(await until(() => p.f.mode.getValue() === 'on'), 'the app took the choice away').to.equal(true);
  });
});

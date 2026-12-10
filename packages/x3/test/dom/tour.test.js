import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {overlay} from '../../src/internal/overlay.js';
import {tour} from '../../src/compositions/tour/index.js';
import {expectAimed, shapeOf} from './callout-helpers.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const frames = async n => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
const ui = install(document, {app: 'tour-test'});

const cleanup = [];
let n = 0;
const fresh = () => `t${Date.now()}${n++}`;
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) { try { await f(); } catch { /* gone */ } }
  document.documentElement.removeAttribute('dir');
  try { await executeServerCommand('media', {forcedColors: 'none', reducedMotion: 'no-preference'}); } catch { /* not available */ }
});
const mk = html => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; document.body.append(e); cleanup.push(() => e.remove()); return e; };
const at = (id, x, y, w = 120, h = 44, tag = 'button') => {
  const e = mk(`<${tag} id="${id}" style="position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;margin:0;box-sizing:border-box">${id}</${tag}>`);
  e.clicks = 0; e.addEventListener('click', () => e.clicks++);
  return e;
};
const centre = e => { const r = e.getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; };
const click = e => { const c = centre(e); return executeServerCommand('mouse', {type: 'click', ...c}); };
const host = () => overlay(ui).element;
const sr = () => host()?.querySelector('[data-x3-tour]')?.shadowRoot;
const q = sel => sr()?.querySelector(sel);
const qa = sel => [...sr().querySelectorAll(sel)];
const topAt = (x, y) => { let e = document.elementFromPoint(x, y); while (e?.shadowRoot) { const i = e.shadowRoot.elementFromPoint(x, y); if (!i || i === e) break; e = i; } return e; };
const active = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const callout = () => q('.x3tour-callout');
/** The callout's entry animation (a short rise) has finished: its box is where it was placed. */
const settled = () => Promise.all(callout().getAnimations().map(x => x.finished.catch(() => {})));
const shown = () => { const c = callout(); return !!c && !c.hidden; };
const begin = async (opts, at0) => {
  const t = tour(ui, {id: fresh(), ...opts});
  const done = t.start(at0);
  cleanup.push(() => t.stop());
  expect(await until(shown), 'the callout shows').to.equal(true);
  return {t, done};
};
const button = part => q(`[part=${part}]`);

describe('@3sln/x3/tour: spotlight and blocking', () => {
  it('lets presses into a hole reach the target and blocks everything else', async () => {
    const a = at('a', 60, 140), b = at('b', 60, 320);
    await begin({steps: [{id: 'one', title: 'The A button', text: 'Press it.', target: a, advance: {event: 'click'}}]});
    await frames(2);
    expect(topAt(centre(a).x, centre(a).y), 'a hit test in the hole reaches the target').to.equal(a);
    expect(topAt(centre(b).x, centre(b).y)).to.equal(q('.x3tour-dim'));
    await click(b);
    expect(b.clicks, 'outside the hole is blocked').to.equal(0);
    await click(a);
    expect(a.clicks, 'inside the hole reaches the app').to.equal(1);
  });

  it('is topmost over an open popover and a modal dialog, and a step with no target blocks the page', async () => {
    const a = at('a', 60, 140);
    const pop = mk('<div popover="auto" style="inset:0;margin:0;inline-size:100vw;block-size:100vh;border:0">popover</div>');
    pop.showPopover();
    cleanup.push(() => { try { pop.hidePopover(); } catch { /* closed */ } });
    const {t} = await begin({steps: [{id: 'one', title: 'Hello', text: 'No target.'}, {id: 'two', target: a}]});
    const next = button('next'), r = next.getBoundingClientRect();
    expect(topAt(r.left + r.width / 2, r.top + r.height / 2)).to.equal(next);
    expect(topAt(centre(a).x, centre(a).y), 'no hole: the page is blocked').to.equal(q('.x3tour-dim'));
    const dlg = mk('<dialog><p>app dialog</p><button id="inmodal">x</button></dialog>');
    dlg.showModal();
    cleanup.push(() => dlg.close());
    expect(await until(() => { const rr = button('next').getBoundingClientRect(); return topAt(rr.left + rr.width / 2, rr.top + rr.height / 2) === button('next'); })).to.equal(true);
    await t.stop();
  });

  it('draws the hole from live rects: it follows a target that moves, resizes and scrolls away', async () => {
    const a = at('a', 60, 140);
    await begin({steps: [{id: 'one', target: a, padding: 4}]});
    const ring = () => q('.x3tour-hole').getBoundingClientRect();
    await until(() => Math.abs(ring().left - 56) < 1.5);
    expect(ring().left).to.be.closeTo(56, 1.5);
    expect(ring().width).to.be.closeTo(128, 1.5);
    a.style.left = '240px'; a.style.top = '260px'; a.style.width = '200px';
    await until(() => Math.abs(ring().left - 236) < 1.5);
    expect(ring().left).to.be.closeTo(236, 1.5);
    expect(ring().top).to.be.closeTo(256, 1.5);
    expect(ring().width).to.be.closeTo(208, 1.5);
    expect(topAt(centre(a).x, centre(a).y)).to.equal(a);
    expect(topAt(70, 150), 'the old spot is blocked now').to.equal(q('.x3tour-dim'));
  });

  it('uses four panes around one rectangular hole when path() clipping is not available', async () => {
    const a = at('a', 100, 160), b = at('b', 60, 360);
    await begin({backdrop: 'panes', steps: [{id: 'one', target: a, padding: 0}]});
    await frames(2);
    expect(qa('.x3tour-dim:not([hidden])').length).to.equal(4);
    expect(topAt(centre(a).x, centre(a).y)).to.equal(a);
    expect(topAt(centre(b).x, centre(b).y).className).to.equal('x3tour-dim');
    await click(b);
    expect(b.clicks).to.equal(0);
    await click(a);
    expect(a.clicks).to.equal(1);
  });
});

describe('@3sln/x3/tour: inert spotlight', () => {
  it('an inert hole shows the target but passes nothing through, and takes it out of the Tab cycle', async () => {
    const a = at('a', 60, 140);
    await begin({steps: [{id: 'one', title: 'Look', target: a, inert: true}]});
    await frames(2);
    const c = centre(a);
    expect(topAt(c.x, c.y).getAttribute('part'), 'the hole is covered by its own ring').to.equal('hole');
    await click(a);
    expect(a.clicks, 'a press on a spotlit target does nothing').to.equal(0);
    const r = q('.x3tour-hole').getBoundingClientRect(), ar = a.getBoundingClientRect();
    expect(r.left <= ar.left && r.right >= ar.right, 'the target is inside the spotlight').to.equal(true);
    expect(q('.x3tour-dim').style.clipPath, 'the dim still has the hole').to.contain('evenodd');
  });
});

describe('@3sln/x3/tour: steps', () => {
  it('waits for its target, then shows; skips a step whose target never appears', async () => {
    const t = tour(ui, {id: fresh(), wait: 300, steps: [
      {id: 'late', title: 'Late', target: '#late-target'},
      {id: 'gone', title: 'Gone', target: '#never-here'},
      {id: 'end', title: 'End'},
    ]});
    const done = t.start();
    cleanup.push(() => t.stop());
    await until(() => !!host());
    expect(callout().hidden, 'hidden while it waits').to.equal(true);
    expect(q('.x3tour-dim'), 'the page is blocked meanwhile').to.not.equal(null);
    at('late-target', 100, 100);
    expect(await until(shown)).to.equal(true);
    expect(t.step).to.equal('late');
    await t.next();
    expect(await until(() => t.step === 'end', 1500), 'the missing step was skipped').to.equal(true);
    await t.next();
    expect(await done).to.equal('done');
  });

  it('can end the tour when a target is missing', async () => {
    const t = tour(ui, {id: fresh(), wait: 150, missing: 'end', steps: [{id: 'x', target: '#nope'}, {id: 'y'}]});
    expect(await t.start()).to.equal('missing');
    expect(t.seen, 'not seen: nothing was shown').to.equal(false);
  });

  it('runs before and after hooks around a step, and honours when()', async () => {
    const log = [];
    const {t} = await begin({steps: [
      {id: 'a', title: 'A', before: () => log.push('before a'), after: () => log.push('after a')},
      {id: 'skipped', when: () => false},
      {id: 'c', title: 'C', before: async () => { await sleep(30); log.push('before c'); }},
    ]});
    expect(log).to.deep.equal(['before a']);
    await t.next();
    expect(await until(() => t.step === 'c')).to.equal(true);
    expect(log).to.deep.equal(['before a', 'after a', 'before c']);
    expect(button('next').textContent, 'the last shown step says Done').to.equal('Done');
    expect(button('back'), 'there is no Back button').to.equal(null);
    await t.back();
    expect(await until(() => t.step === 'a')).to.equal(true);
    await t.goTo('c');
    expect(await until(() => t.step === 'c')).to.equal(true);
  });

  it('names the callout by its title (bold, on the line), describes it and announces the position; there are no dots', async () => {
    const a = at('a', 60, 140);
    a.setAttribute('aria-label', 'Add item');
    await begin({steps: [{id: 'one', title: 'Add things', text: 'Use this.', target: a}, {id: 'two', title: 'Then', text: 'More.'}]});
    const c = callout();
    expect(c.getAttribute('role')).to.equal('dialog');
    expect(sr().getElementById(c.getAttribute('aria-labelledby')).textContent).to.equal('Add things');
    expect(q('[part=title]').tagName, 'the title is bold text on the line, not a heading').to.equal('B');
    expect(q('[part=title]').parentElement).to.equal(q('[part=text]').parentElement);
    expect(c.getAttribute('aria-describedby').split(' ').map(i => sr().getElementById(i).textContent).join('|')).to.equal('Use this.|Pointing at: Add item');
    expect(q('[part=dots]'), 'no progress dots').to.equal(null);
    expect(c.querySelector('i'), 'nothing dot-like in the callout').to.equal(null);
    expect(q('[role=status]').textContent).to.equal('1 of 2. Add things');
    expect(c.textContent, 'no "Step x of y" text').to.not.match(/Step/);
    expect(active(), 'focus moves to the callout').to.equal(c);
  });

  it('a step with only text has no heading: one line, named "Guided tour"', async () => {
    await begin({steps: [{id: 'one', text: 'Just a line.'}, {id: 'two', text: 'Another.'}]});
    const c = callout();
    expect(c.querySelector('h1,h2,h3,[role=heading]'), 'no heading').to.equal(null);
    expect(q('[part=title]').hidden).to.equal(true);
    expect(c.getAttribute('aria-label')).to.equal('Guided tour');
    expect(c.hasAttribute('aria-labelledby')).to.equal(false);
    expect(q('[part=text]').textContent).to.equal('Just a line.');
    expect(q('[role=status]').textContent).to.equal('1 of 2. Just a line.');
    const line = q('.x3tour-line').getBoundingClientRect();
    expect(line.height, 'one line of text').to.be.lessThan(parseFloat(getComputedStyle(q('.x3tour-line')).lineHeight) * 1.6 + 12);
    expect(c.getBoundingClientRect().width, 'about 18rem at most').to.be.at.most(18 * 16 + 1);
  });

  it('points at its target with an arrow on whichever side faces it (below, above, left, right, logical sides), and not when it is centred', async () => {
    const a = at('a', 360, 220);
    const {t} = await begin({steps: [{id: 'b', text: 'Below.', target: a, placement: 'bottom'}, {id: 't', text: 'Above.', target: a, placement: 'top'},
      {id: 'l', text: 'Left.', target: a, placement: 'left'}, {id: 'r', text: 'Right.', target: a, placement: 'right'},
      {id: 'ie', text: 'Inline end.', target: a, placement: 'inline-end'}, {id: 'bs', text: 'Block start.', target: a, placement: 'block-start'}, {id: 'none', text: 'Nowhere.'}]});
    const grown = () => { const r = a.getBoundingClientRect(); return {left: r.left - 6, top: r.top - 6, right: r.right + 6, bottom: r.bottom + 6}; };
    for (const [id, side] of [['b', 'bottom'], ['t', 'top'], ['l', 'left'], ['r', 'right'], ['ie', 'right'], ['bs', 'top']]) {
      if (t.step !== id) { await t.goTo(id); await until(() => t.step === id); }
      await frames(3);
      await settled();
      expect(callout().dataset.x3Arrow, `${id}: the arrow's side`).to.equal(side);
      const s = expectAimed(callout(), grown(), centre(a), 4, id);
      expect(s.tip && Math.abs((side === 'top' || side === 'bottom' ? s.tip.x - centre(a).x : s.tip.y - centre(a).y)), `${id}: straight across from the target's middle`).to.be.below(1);
    }
    await t.goTo('none'); await until(() => t.step === 'none'); await frames(3);
    expect(callout().dataset.x3Arrow, 'no target: no arrow').to.equal('');
    expect(shapeOf(callout()).tip, 'the box alone').to.equal(null);
  });

  it('keeps the arrow at the target as the text wraps and the callout grows', async () => {
    const a = at('a', 300, 160);
    const text = {v: 'Short.'};
    await begin({steps: [{id: 'one', text: () => text.v, target: a, placement: 'top'}]});
    await frames(3);
    q('[part=text]').textContent = 'A much longer line that wraps onto two or three rows inside the callout, so it grows.';
    await frames(4);
    await settled();
    const c = callout(), r = c.getBoundingClientRect(), ar = a.getBoundingClientRect();
    expect(r.height, 'wrapped').to.be.above(50);
    expect(c.dataset.x3Arrow).to.equal('top');
    expectAimed(c, {left: ar.left - 6, top: ar.top - 6, right: ar.right + 6, bottom: ar.bottom + 6}, centre(a), 4, 'grown');
    expect(ar.top - r.bottom, 'and the box still sits just above the target').to.be.within(0, 24);
  });

  it('at a target by the screen\'s edge its arrow leans to reach it (45° at most here), and the card stays on screen', async () => {
    const a = at('a', 2, 200, 24, 24);
    const {t} = await begin({steps: [{id: 'one', text: 'A target at the very edge, with a card wider than the room beside it.', target: a, placement: 'bottom'}]});
    await frames(3);
    await settled();
    const ar = a.getBoundingClientRect(), g = {left: ar.left - 6, top: ar.top - 6, right: ar.right + 6, bottom: ar.bottom + 6};
    const s = expectAimed(callout(), g, centre(a), 4, 'edge');
    // the card is held 8 px in from the edge, and its base clear of the corner radius: the arrow leans toward the target
    const mid = {x: (s.base[0].x + s.base[1].x) / 2, y: (s.base[0].y + s.base[1].y) / 2}, n = Math.abs(s.side === 'bottom' || s.side === 'top' ? s.tip.y - mid.y : s.tip.x - mid.x);
    const lean = Math.atan2(Math.abs(s.side === 'bottom' || s.side === 'top' ? s.tip.x - mid.x : s.tip.y - mid.y), n) * 180 / Math.PI;
    expect(lean, 'it leans').to.be.above(5);
    expect(lean, 'not too sharply').to.be.at.most(45.5);
    const r = callout().getBoundingClientRect();
    expect(r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8, 'inside the viewport').to.equal(true);
    expect(t.step).to.equal('one');
  });

  it('places the callout beside its target inside the viewport, and centres it with no target', async () => {
    const a = at('a', 60, 140);
    const {t} = await begin({steps: [{id: 'one', title: 'One', target: a, placement: 'bottom-start'}, {id: 'two', title: 'Two'}]});
    await until(() => callout().getBoundingClientRect().top > 100);
    await settled();
    const r = callout().getBoundingClientRect(), ar = a.getBoundingClientRect();
    expect(r.top).to.be.at.least(ar.bottom);
    // bottom-start, slid along only as far as its arrow needs to sit straight across from the target's middle
    expect(r.left).to.be.within(ar.left - 6 - 1, centre(a).x - 20 + 1);
    expectAimed(callout(), {left: ar.left - 6, top: ar.top - 6, right: ar.right + 6, bottom: ar.bottom + 6}, centre(a), 4, 'bottom-start');
    await t.next();
    await until(() => t.step === 'two');
    await frames(3);
    const m = callout().getBoundingClientRect();
    expect(m.left + m.width / 2).to.be.closeTo(innerWidth / 2, 3);
    expect(m.top + m.height / 2).to.be.closeTo(innerHeight / 2, 3);
  });
});

describe('@3sln/x3/tour: advance', () => {
  it('waits for a real click on its target, then moves on', async () => {
    const a = at('a', 60, 140);
    const {t} = await begin({steps: [{id: 'one', title: 'Click it', target: a}, {id: 'two', title: 'Done'}]});
    expect(button('next').hidden, 'a button target: no Got it, the press moves it on').to.equal(true);
    await click(a);
    expect(a.clicks, 'the app still got its click').to.equal(1);
    expect(await until(() => t.step === 'two')).to.equal(true);
  });

  it('advances on a custom event on a named target, and when a promise settles', async () => {
    const a = at('a', 60, 140);
    const {t} = await begin({steps: [
      {id: 'one', target: a, advance: {event: 'x:done', on: '#a'}},
      {id: 'two', advance: signal => new Promise(r => { window.__resolveTour = r; signal.addEventListener('abort', () => { window.__aborted = true; }); })},
      {id: 'three'},
    ]});
    a.dispatchEvent(new CustomEvent('x:done', {bubbles: true}));
    expect(await until(() => t.step === 'two')).to.equal(true);
    window.__resolveTour();
    expect(await until(() => t.step === 'three')).to.equal(true);
    expect(window.__aborted, 'the step\'s signal aborts when it ends').to.equal(true);
    delete window.__resolveTour; delete window.__aborted;
  });
});

describe('@3sln/x3/tour: moving on by doing', () => {
  it('advances when a command runs, here from its key', async () => {
    let ran = 0;
    const off = ui.commands.register({name: 'tt.go', label: 'Go', keys: ['Alt+Shift+Q'], run: () => ran++});
    cleanup.push(off);
    const {t} = await begin({steps: [{id: 'one', text: 'Press Alt+Shift+Q.', advance: {command: 'tt.go'}}, {id: 'two', text: 'Done.'}]});
    expect(button('next').hidden).to.equal(true);
    await sendKeys({press: 'Alt+Shift+KeyQ'});
    expect(await until(() => t.step === 'two'), 'the command ran from its key and the tour moved on').to.equal(true);
    expect(ran).to.equal(1);
  });

  it('advances when a cell becomes true', async () => {
    let v = false;
    const fns = new Set(), flag = {onDirty: f => { fns.add(f); return () => fns.delete(f); }, getValue: () => v};
    const {t} = await begin({steps: [{id: 'one', text: 'Turn it on.', advance: {when: flag}}, {id: 'two', text: 'Done.'}]});
    expect(button('next').hidden).to.equal(true);
    await sleep(50);
    expect(t.step).to.equal('one');
    v = true; fns.forEach(f => f());
    expect(await until(() => t.step === 'two')).to.equal(true);
    expect(fns.size, 'the step lets go of the cell').to.equal(0);
  });

  it('an informational step shows Got it (Done on the last); Enter on the callout advances it', async () => {
    const a = at('a', 60, 140, 200, 60, 'div');
    const {t, done} = await begin({steps: [{id: 'one', text: 'Look.', target: a}, {id: 'two', text: 'Last.'}]});
    expect(button('next').hidden, 'a target that is not a control: Got it').to.equal(false);
    expect(button('next').textContent).to.equal('Got it');
    expect(active()).to.equal(callout());
    await sendKeys({press: 'Enter'});
    expect(await until(() => t.step === 'two')).to.equal(true);
    expect(button('next').textContent).to.equal('Done');
    await sendKeys({press: 'Enter'});
    expect(await done).to.equal('done');
  });

  it('Enter does not skip an action step; Alt+← and Backspace on the callout go back', async () => {
    const a = at('a', 60, 140);
    const {t} = await begin({steps: [{id: 'one', text: 'Read.'}, {id: 'two', text: 'Press A.', target: a}]});
    await t.next();
    await until(() => t.step === 'two');
    await sendKeys({press: 'Enter'});
    await sleep(50);
    expect(t.step, 'Enter is Got it only on a step that only explains').to.equal('two');
    await sendKeys({press: 'Alt+ArrowLeft'});
    expect(await until(() => t.step === 'one'), 'Alt+← goes back').to.equal(true);
    await t.next();
    await until(() => t.step === 'two' && active() === callout());
    await sendKeys({press: 'Backspace'});
    expect(await until(() => t.step === 'one'), 'Backspace goes back').to.equal(true);
  });

  it('the callout holds only its line (and Got it on a step that explains); there is no Skip and no Back button', async () => {
    const a = at('a', 60, 140);
    const {t} = await begin({steps: [{id: 'one', text: 'Read.'}, {id: 'two', text: 'Press A.', target: a}]});
    expect([...callout().querySelectorAll('button')].filter(b => !b.hidden && b.offsetWidth).map(b => b.textContent)).to.deep.equal(['Got it']);
    expect(q('[part=skip]'), 'no Skip').to.equal(null);
    expect(q('[part=back]'), 'no Back button').to.equal(null);
    await t.next(); await until(() => t.step === 'two'); await frames(2);
    expect([...callout().querySelectorAll('button')].filter(b => !b.hidden && b.offsetWidth), 'a step to do: just the text').to.deep.equal([]);
    expect(q('[part=actions]').hidden).to.equal(true);
  });

  it('the ✕ (End tour) is on the overlay, not the callout, and ends the tour as Escape does', async () => {
    const ends = [];
    const {done} = await begin({steps: [{id: 'one', text: 'A.'}, {id: 'two', text: 'B.'}], onEnd: r => ends.push(r)});
    const x = button('end');
    expect(x.getAttribute('aria-label')).to.equal('End tour');
    expect(callout().contains(x), 'not in the callout').to.equal(false);
    expect(x.getRootNode(), 'in the tour\'s overlay').to.equal(sr());
    const r = x.getBoundingClientRect();
    expect(r.width >= 44 && r.height >= 44, 'a 44 px hit area').to.equal(true);
    expect(sr().elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[part=end]'), 'it takes presses over the backdrop').to.equal(x);
    await click(x);
    expect(await done).to.equal('skipped');
    const ends2 = [];
    const {done: d2} = await begin({steps: [{id: 'one', text: 'A.'}], onEnd: r => ends2.push(r)});
    await sendKeys({press: 'Escape'});
    expect(await d2).to.equal('skipped');
    expect([ends, ends2], 'the same reason both ways').to.deep.equal([['skipped'], ['skipped']]);
  });

  it('the ✕ sits in the top-end corner inside the app insets, mirrors in RTL, and moves off a target or hole: other top corner, then the bottom', async () => {
    const x = () => button('end').getBoundingClientRect();
    const corner = () => { const r = x(); return `${r.top < innerHeight / 2 ? 'top' : 'bottom'}-${r.left < innerWidth / 2 ? 'left' : 'right'}`; };
    let run = await begin({steps: [{id: 'one', text: 'A.'}]});
    await frames(3);
    expect(corner()).to.equal('top-right');
    expect(innerWidth - x().right, 'at the edge').to.be.closeTo(4, 2);
    expect(x().top).to.be.closeTo(4, 2);
    document.documentElement.style.setProperty('--x3-app-inset-top', '50px');
    document.documentElement.style.setProperty('--x3-app-inset-right', '30px');
    cleanup.push(() => { document.documentElement.style.removeProperty('--x3-app-inset-top'); document.documentElement.style.removeProperty('--x3-app-inset-right'); });
    await frames(3);
    expect(x().top, 'below the app\'s top bar').to.be.closeTo(54, 2);
    expect(innerWidth - x().right, 'inside the app\'s side bar').to.be.closeTo(34, 2);
    await run.t.stop();
    document.documentElement.style.removeProperty('--x3-app-inset-top'); document.documentElement.style.removeProperty('--x3-app-inset-right');
    document.documentElement.setAttribute('dir', 'rtl');
    run = await begin({steps: [{id: 'one', text: 'A.'}]});
    await frames(3);
    expect(corner(), 'RTL: the top-end corner is on the left').to.equal('top-left');
    await run.t.stop();
    document.documentElement.removeAttribute('dir');
    const tr = at('tr', innerWidth - 80, 4, 76, 40);
    run = await begin({steps: [{id: 'one', text: 'A.', target: tr}]});
    await frames(3);
    expect(corner(), 'a target in the top-end corner: the other top corner').to.equal('top-left');
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    expect(hit(x(), q('.x3tour-hole').getBoundingClientRect()), 'clear of the hole').to.equal(false);
    await run.t.stop();
    const tl = at('tl', 4, 4, 76, 40);
    run = await begin({steps: [{id: 'one', text: 'A.', target: tr, holes: [tr, tl]}]});
    await frames(3);
    expect(corner(), 'both top corners taken: the bottom-end corner').to.equal('bottom-right');
    for (const h of qa('.x3tour-hole').filter(h => !h.hidden)) expect(hit(x(), h.getBoundingClientRect())).to.equal(false);
    expect(hit(x(), callout().getBoundingClientRect()), 'and the callout keeps off it').to.equal(false);
  });

  it('the ✕ is in the Tab cycle after the callout\'s own controls, and Enter on it ends the tour', async () => {
    const inside = at('inside', 60, 140, 200, 36, 'input');
    const {done} = await begin({steps: [{id: 'one', text: 'Read this.', target: inside, advance: 'next'}]});
    expect(active()).to.equal(callout());
    const order = [];
    for (let i = 0; i < 3; i++) { await sendKeys({press: 'Tab'}); order.push(active()); }
    expect(order.map(e => e.getAttribute('part') ?? e.id)).to.deep.equal(['next', 'end', 'inside']);
    await sendKeys({press: 'Shift+Tab'});
    expect(active()).to.equal(button('end'));
    await sendKeys({press: 'Enter'});
    expect(await done).to.equal('skipped');
  });

  it('stepping through with the mouse shows no focus ring on any button', async () => {
    const a = at('a', 60, 140);
    await sendKeys({press: 'Shift'}); // a key pressed earlier in the page
    const {t, done} = await begin({steps: [{id: 'one', text: 'Read.'}, {id: 'two', text: 'Press A.', target: a}, {id: 'three', text: 'Last.'}]});
    const ringed = () => qa('button').filter(b => b.matches(':focus-visible'));
    await click(button('next'));
    expect(await until(() => t.step === 'two')).to.equal(true);
    expect(ringed()).to.deep.equal([]);
    await click(a);
    expect(await until(() => t.step === 'three')).to.equal(true);
    expect(ringed()).to.deep.equal([]);
    await click(button('next'));
    expect(await done).to.equal('done');
  });
});

describe('@3sln/x3/tour: keys and focus', () => {
  it('keeps keys away from the page outside the holes, lets them into a hole, and cycles Tab', async () => {
    const field = at('outside', 60, 320, 200, 36, 'input'), inside = at('inside', 60, 140, 200, 36, 'input');
    const {t} = await begin({steps: [{id: 'one', title: 'Type here', target: inside}, {id: 'two'}]});
    const keys = [];
    field.addEventListener('keydown', e => keys.push(e.key));
    field.focus();
    await sendKeys({press: 'a'});
    expect(field.value, 'a key meant for the page outside never arrives').to.equal('');
    expect(keys).to.deep.equal([]);
    inside.focus();
    await sendKeys({type: 'hi'});
    expect(inside.value, 'a hole takes keys').to.equal('hi');
    // Tab goes around: hole widget, then the ✕ (this step has no Got it), then back
    const order = [];
    inside.focus();
    for (let i = 0; i < 6; i++) { await sendKeys({press: 'Tab'}); order.push(active()); }
    expect(order.includes(button('end')), 'Tab reaches the ✕').to.equal(true);
    expect(order.every(e => e === button('end') || e === inside), 'and never leaves the tour and the hole').to.equal(true);
    await t.stop();
  });

  it('Escape skips the tour (marking it seen), or steps back when configured', async () => {
    const id = fresh();
    const ends = [];
    const t = tour(ui, {id, persist: true, steps: [{id: 'a', title: 'A'}, {id: 'b', title: 'B'}], onEnd: r => ends.push(r)});
    cleanup.push(() => t.reset());
    const done = t.start();
    await until(shown);
    await sendKeys({press: 'Escape'});
    expect(await done).to.equal('skipped');
    expect(ends).to.deep.equal(['skipped']);
    expect(t.seen).to.equal(true);
    expect(host(), 'the overlay is gone').to.equal(null);

    const t2 = tour(ui, {id: fresh(), escape: 'back', steps: [{id: 'a'}, {id: 'b'}]});
    const d2 = t2.start();
    cleanup.push(() => t2.stop());
    await until(shown);
    await t2.next();
    await until(() => t2.step === 'b');
    await sendKeys({press: 'Escape'});
    expect(await until(() => t2.step === 'a')).to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await d2).to.equal('skipped');
  });

  it('puts focus back where it was when the tour ends', async () => {
    const a = at('a', 60, 140);
    a.focus();
    const {t, done} = await begin({steps: [{id: 'one', title: 'One'}]});
    expect(active()).to.not.equal(a);
    await t.stop();
    expect(await done).to.equal('stopped');
    expect(active()).to.equal(a);
  });
});

describe('@3sln/x3/tour: persistence', () => {
  it('remembers finishing and skipping per tour id, not stopping; reset forgets', async () => {
    const id = fresh();
    const make = () => tour(ui, {id, persist: true, steps: [{id: 'a', title: 'A'}]});
    cleanup.push(() => make().reset());
    const t = make();
    expect(t.seen).to.equal(false);
    t.start(); await until(shown);
    await t.stop();
    expect(t.seen, 'stopping does not count').to.equal(false);
    const done = t.start(); await until(shown);
    button('next').click();
    expect(await done).to.equal('done');
    expect(t.seen).to.equal(true);
    expect(make().seen, 'another instance of the same tour sees it').to.equal(true);
    expect(localStorage.getItem(`x3:v1:app:tour-test:tour:${id}`)).to.equal('1');
    expect(tour(ui, {id: fresh(), persist: true, steps: []}).seen, 'other tours are unaffected').to.equal(false);
    t.reset();
    expect(make().seen).to.equal(false);
  });

  it('keeps seen in memory when persist is off, and can use the app\'s own store', async () => {
    const t = tour(ui, {id: fresh(), steps: [{id: 'a'}]});
    const done = t.start(); await until(shown);
    button('next').click();
    await done;
    expect(t.seen).to.equal(true);
    let stored = false;
    const t2 = tour(ui, {id: fresh(), persist: {read: () => stored, write: v => { stored = v; }}, steps: [{id: 'a'}]});
    const d2 = t2.start(); await until(shown);
    button('next').click();
    await d2;
    expect(stored).to.equal(true);
    t2.reset();
    expect(stored).to.equal(false);
  });
});

describe('@3sln/x3/tour: annotations', () => {
  const pathBox = d => { const nums = d.match(/-?\d+(\.\d+)?/g).map(Number); return {from: {x: nums[0], y: nums[1]}, c: {x: nums[2], y: nums[3]}, to: {x: nums[4], y: nums[5]}}; };

  it('draws an arrow between two elements that stays on them as they move', async () => {
    const a = at('a', 60, 400), b = at('b', 400, 140);
    await begin({steps: [{id: 'one', title: 'Arrow', annotations: [{from: a, to: b, draw: false}]}]});
    const line = () => q('.x3tour-arrow path:first-child');
    await until(() => line().getAttribute('d'));
    const p = pathBox(line().getAttribute('d'));
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const onEdge = (pt, r) => pt.x >= r.left - 9 && pt.x <= r.right + 9 && pt.y >= r.top - 9 && pt.y <= r.bottom + 9;
    expect(onEdge(p.from, ra) && onEdge(p.to, rb), 'both ends sit just outside their elements').to.equal(true);
    expect(p.from.x > ra.left && p.from.x < ra.right + 9 || p.from.y < ra.top).to.equal(true);
    b.style.left = '200px'; b.style.top = '40px';
    await until(() => pathBox(line().getAttribute('d')).to.x < p.to.x - 50);
    const p2 = pathBox(line().getAttribute('d')), rb2 = b.getBoundingClientRect();
    expect(onEdge(p2.to, rb2), 'the end follows the moved target').to.equal(true);
    expect(q('.x3tour-arrow path:last-child').getAttribute('d'), 'the head is drawn').to.match(/^M/);
  });

  it('a label with an arrow: the arrow starts on the label\'s edge and ends just outside the target\'s hole outline, also after a resize', async () => {
    const b = at('b', 300, 120, 200, 80, 'div');
    await begin({steps: [{id: 'one', text: 'Look.', holes: [b], annotations: [{text: 'Opens here', target: b, placement: 'bottom', arrow: true, draw: false}]}]});
    const line = () => q('.x3tour-arrow path:first-child');
    // the distance from a point to a rect's outline (0 on it)
    const off = (p, r) => { const dx = Math.max(r.left - p.x, 0, p.x - r.right), dy = Math.max(r.top - p.y, 0, p.y - r.bottom); return dx || dy ? Math.hypot(dx, dy) : Math.min(p.x - r.left, r.right - p.x, p.y - r.top, r.bottom - p.y); };
    const check = async say => {
      await frames(3);
      const p = pathBox(line().getAttribute('d')), lab = q('.x3tour-label').getBoundingClientRect(), hole = q('.x3tour-hole').getBoundingClientRect();
      expect(q('.x3tour-arrow').hidden, say).to.equal(false);
      expect(off(p.from, lab), `${say}: starts on the label's edge`).to.be.below(3);
      expect(off(p.to, hole), `${say}: ends just outside the hole's outline`).to.be.within(2, 6);
      expect(p.to.y > hole.bottom, `${say}: outside, not on or inside the stroke`).to.equal(true);
      expect(Math.hypot(p.to.x - p.from.x, p.to.y - p.from.y), `${say}: a real arrow, not a stub`).to.be.at.least(24);
      const tip = pathBox(q('.x3tour-arrow path:last-child').getAttribute('d'));
      expect(Math.hypot(tip.c.x - p.to.x, tip.c.y - p.to.y), `${say}: the head's point is the end`).to.be.below(1);
      const hit = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      expect(hit(lab, callout().getBoundingClientRect()), `${say}: the callout keeps off the label`).to.equal(false);
    };
    await check('first');
    b.style.width = '320px'; b.style.height = '140px';
    await check('after the target grows');
    b.style.top = '60px';
    await check('after it moves');
  });

  it('draws no arrow when the label has no room to stand off its target', async () => {
    const b = at('b', 20, innerHeight - 60, 200, 56, 'div');
    await begin({steps: [{id: 'one', text: 'Look.', holes: [b], annotations: [{text: 'Here', target: b, placement: 'bottom', arrow: true, draw: false}]}]});
    await frames(3);
    expect(q('.x3tour-label').hidden, 'the label stays').to.equal(false);
    expect(q('.x3tour-arrow').hidden, 'no stub').to.equal(true);
  });

  it('mirrors the curve in a right-to-left page: the same bulge side on screen when the layout flips', async () => {
    const side = async dir => {
      document.documentElement.setAttribute('dir', dir);
      const ltr = dir === 'ltr';
      const a = at('a', ltr ? 60 : 500, 300), b = at('b', ltr ? 500 : 60, 300);
      const {t} = await begin({steps: [{id: 'one', annotations: [{from: a, to: b, draw: false}]}]});
      await until(() => q('.x3tour-arrow path').getAttribute('d'));
      const p = pathBox(q('.x3tour-arrow path').getAttribute('d'));
      await t.stop();
      a.remove(); b.remove();
      return p.c.y - p.from.y;
    };
    const l = await side('ltr'), r = await side('rtl');
    expect(l, 'bulges up in ltr').to.be.lessThan(-20);
    expect(r, 'a mirrored layout bulges the same way on screen, so the sign of the bend flips').to.be.lessThan(-20);
  });

  it('draws a ring, a free label and a finger gesture, and keeps them off when their target is missing', async () => {
    const a = at('a', 60, 140), b = at('b', 300, 240);
    const {t} = await begin({steps: [{id: 'one', annotations: [
      {type: 'ring', target: a}, {text: 'Look here', target: b, placement: 'bottom'}, {gesture: {from: a, to: b}}, {from: '#nowhere', to: b},
    ]}]});
    await frames(3);
    const ring = q('.x3tour-ring').getBoundingClientRect();
    expect(ring.left).to.be.closeTo(a.getBoundingClientRect().left - 6, 2);
    const lab = [...qa('.x3tour-label')].find(e => e.textContent === 'Look here').getBoundingClientRect();
    expect(lab.top, 'below its target').to.be.at.least(b.getBoundingClientRect().bottom);
    expect(q('.x3tour-finger').hidden).to.equal(false);
    expect(q('.x3tour-finger').getAnimations().length, 'the finger moves').to.equal(1);
    expect(qa('.x3tour-arrow')[0].hidden, 'an arrow to nothing stays hidden').to.equal(true);
    await t.stop();
  });

  it('holds the finger still under reduced motion', async () => {
    await executeServerCommand('media', {reducedMotion: 'reduce'});
    const a = at('a', 60, 140), b = at('b', 300, 240);
    await begin({steps: [{id: 'one', annotations: [{gesture: {from: a, to: b}}]}]});
    await frames(3);
    expect(q('.x3tour-finger').getAnimations().length).to.equal(0);
    const f = q('.x3tour-finger').getBoundingClientRect();
    expect(f.left + f.width / 2).to.be.closeTo(centre(b).x, 3);
  });

  it('draws in system colours under forced colours', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    const a = at('a', 60, 140);
    await begin({steps: [{id: 'one', title: 'One', target: a, annotations: [{type: 'ring', target: a}]}]});
    await frames(2);
    expect(getComputedStyle(q('.x3tour-dim')).opacity, 'the dim is CanvasText at half strength').to.equal('0.5');
    expect(getComputedStyle(q('.x3tour-callout')).boxShadow).to.equal('none');
  });
});

describe('@3sln/x3/tour: layering above ui overlays', () => {
  it('spotlights a ui popover that is open and stays above it', async () => {
    const trigger = mk('<button id="open" popovertarget="pp" style="position:fixed;left:60px;top:100px">Open</button>');
    const pp = mk('<x3-popover id="pp" label="Panel"><div style="padding:1rem"><button id="in">Inside</button></div></x3-popover>');
    pp.show(trigger);
    await until(() => pp.open);
    const inner = pp.querySelector('#in');
    inner.style.display = 'block';
    const {t} = await begin({steps: [{id: 'one', title: 'The panel', target: () => pp.querySelector('#in')}]});
    await frames(3);
    const r = callout().getBoundingClientRect();
    expect(topAt(r.left + 10, r.top + 10).closest('.x3tour-callout'), 'the callout is above the popover').to.equal(callout());
    expect(q('.x3tour-hole').getBoundingClientRect().width, 'a hole is cut over the popover content').to.be.greaterThan(10);
    expect(pp.open, 'the tour leaves the popover open').to.equal(true);
    await t.stop();
    expect(pp.open).to.equal(true);
  });
});

describe('the onboarding demo (mounted in a shadow root)', () => {
  it('runs end to end: Got it, a press on New note, Got it, a press on Filter, ticking a box, Done', async () => {
    const {default: demo} = await import('../../../../deck/demos/tour.js');
    localStorage.removeItem('x3:v1:app:app:tour:notes-demo');
    const hostEl = mk('<div></div>'), root = hostEl.attachShadow({mode: 'open'}), ac = new AbortController();
    let panel;
    demo({panel: (name, f) => { panel = f; }});
    panel(root, ac.signal);
    cleanup.push(() => { ac.abort(); });
    const $ = s => root.querySelector(s);
    $('#start').click();
    expect(await until(shown)).to.equal(true);
    const step = () => q('[part=text]').textContent;
    expect(step()).to.match(/^A short tour/);
    button('next').click();
    expect(await until(() => step().startsWith('Press New note'))).to.equal(true);
    expect(button('next').hidden).to.equal(true);
    await click($('#new'));
    expect(await until(() => step().startsWith('Your list'))).to.equal(true);
    expect($('#preview').textContent, 'the app got its click').to.equal('Untitled note');
    expect(qa('.x3tour-hole').filter(h => !h.hidden).length, 'two holes').to.equal(2);
    expect(q('.x3tour-arrow:not([hidden])'), 'an arrow from its label to the panel').to.not.equal(null);
    await click($('#list button'));
    expect($('#preview').textContent, 'a note in the spotlit list opens on a press').to.equal('Trip plan');
    button('next').click();
    expect(await until(() => step().startsWith('narrows'))).to.equal(true);
    await click($('#filter'));
    expect(await until(() => step() === 'Tick Pinned only.')).to.equal(true);
    expect($('#fp').open, 'the popover is open under the tour').to.equal(true);
    await frames(3);
    const r = callout().getBoundingClientRect();
    expect(callout().contains(topAt(r.left + r.width / 2, r.top + 4)), 'the callout is above the popover').to.equal(true);
    await click($('#pinned'));
    expect(await until(() => step().startsWith('That is it'))).to.equal(true);
    expect(button('next').textContent).to.equal('Done');
    button('next').click();
    expect(await until(() => !host())).to.equal(true);
    expect($('#forget').disabled, 'remembered as seen').to.equal(false);
    $('#forget').click();
    expect($('#forget').disabled).to.equal(true);
    const rows = [...root.querySelectorAll('#list button')];
    await click(rows[1]);
    expect($('#preview').textContent, 'after the tour every note opens').to.equal('Reading list');
    expect(rows[1].hasAttribute('aria-current')).to.equal(true);
  });

  it('every note row and filter option takes a real press before the tour', async () => {
    const {default: demo} = await import('../../../../deck/demos/tour.js');
    const hostEl = mk('<div></div>'), root = hostEl.attachShadow({mode: 'open'}), ac = new AbortController();
    let panel;
    demo({panel: (name, f) => { panel = f; }});
    panel(root, ac.signal);
    cleanup.push(() => { ac.abort(); });
    const $ = s => root.querySelector(s);
    for (const row of root.querySelectorAll('#list button')) { await click(row); expect($('#preview').textContent).to.equal(row.textContent); }
    await click($('#filter'));
    expect(await until(() => $('#fp').open)).to.equal(true);
    await frames(2);
    await click($('#pinned'));
    expect($('#pinned').checked, 'a filter option ticks').to.equal(true);
  });
});

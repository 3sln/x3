// @3sln/x3/views and @3sln/x3/zoom: <x3-views> (which view shows, focus, scroll, swiping), the navigator and its dialog, and the
// zoomable box. Each case has a page of its own in an iframe. Chromium and Firefox; the pinch and the wheel are synthetic events.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installViews} from '../../src/compositions/views/index.js';
import {install as installZoom} from '../../src/compositions/zoom/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const made = [];
afterEach(() => { for (const f of made.splice(0).reverse()) f(); });

async function page(body = '', {width = 390, dir = 'ltr'} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${width}px;block-size:600px;z-index:99999;background:#fff`;
  fr.srcdoc = `<!doctype html><html lang="en" dir="${dir}"><head><title>t</title></head><body style="margin:0">${body}</body>`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app: 'views-test'}), v = installViews(ui);
  installZoom(ui);
  win.focus();
  made.push(() => { v.dispose(); win.localStorage.clear(); ui.dispose(); fr.remove(); });
  await sleep(30);
  return {doc, win, ui, v, $: s => doc.querySelector(s), key: (el, key, o = {}) => { const e = new win.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, composed: true, ...o}); el.dispatchEvent(e); return e; }};
}
const seen = (p, s) => p.$(s).checkVisibility();
const TWO = '<x3-views selected="a"><section slot="a"><h2>One</h2><button id="deeper">Category</button></section><section slot="b"><h2>Two</h2><button id="in">In</button></section></x3-views>';

describe('<x3-views>', () => {
  it('shows the selected view and changes both ways; focus goes to the heading and comes back; the views are left alone', async () => {
    const p = await page(TWO), el = p.$('x3-views'), ends = [];
    el.addEventListener('x3-settled', e => ends.push(e.detail));
    expect([seen(p, '[slot=a]'), seen(p, '[slot=b]')]).to.deep.equal([true, false]);
    p.$('#deeper').focus();
    el.selected = 'b';
    await sleep(0);
    expect(p.doc.activeElement.textContent, 'at once').to.equal('Two');
    expect(seen(p, '[slot=a]'), 'both are there while it runs').to.equal(true);
    p.$('#deeper').focus();
    expect(p.doc.activeElement.id, 'the old one is inert').to.not.equal('deeper');
    expect(await until(() => ends.length === 1)).to.equal(true);
    expect([seen(p, '[slot=a]'), seen(p, '[slot=b]'), el.hasAttribute('data-moving')]).to.deep.equal([false, true, false]);
    p.$('#in').focus();
    el.setAttribute('selected', 'a');
    await sleep(0);
    expect(p.doc.activeElement.id).to.equal('deeper');
    expect(await until(() => ends.length === 2)).to.equal(true);
    expect(ends).to.deep.equal([{selected: 'b', from: 'a'}, {selected: 'a', from: 'b'}]);
    expect(p.$('[slot=a]').outerHTML).to.equal('<section slot="a"><h2>One</h2><button id="deeper">Category</button></section>');
  });

  it('the order of the views is the direction, mirrored in right-to-left text; wide surfaces and `fade` only fade', async () => {
    const xs = async (o, motion) => {
      const p = await page(TWO, o), el = p.$('x3-views');
      if (motion) el.setAttribute('motion', motion);
      const go = async name => { el.selected = name; await sleep(0); const a = [...el.shadowRoot.querySelectorAll('.view')].find(b => !b.hasAttribute('data-out') && !b.hidden).getAnimations()[0]; const t = a.effect.getKeyframes()[0].translate; a.finish(); await until(() => !el.hasAttribute('data-moving')); return t; };
      return [await go('b'), await go('a')].map(t => (/-/.test(t) ? '-' : /3rem|48px/.test(t) ? '+' : '0'));
    };
    expect(await xs({})).to.deep.equal(['+', '-']);
    expect(await xs({dir: 'rtl'})).to.deep.equal(['-', '+']);
    expect(await xs({width: 900})).to.deep.equal(['0', '0']);
    expect(await xs({}, 'fade')).to.deep.equal(['0', '0']);
  });

  it('a second change goes on from the first; each view keeps its scroll position; focus outside is left there', async () => {
    const p = await page(`<button id="out">Out</button>${TWO}`), el = p.$('x3-views');
    for (const s of ['a', 'b']) p.$(`[slot=${s}]`).style.blockSize = '2000px';
    p.$('#out').focus();
    p.win.scrollTo(0, 500);
    el.selected = 'b';
    await sleep(40);
    expect(p.win.scrollY).to.equal(0);
    el.selected = 'a';
    await sleep(0);
    expect(p.win.scrollY).to.equal(500);
    expect(await until(() => !el.hasAttribute('data-moving'))).to.equal(true);
    expect([seen(p, '[slot=a]'), seen(p, '[slot=b]'), p.doc.activeElement.id]).to.deep.equal([true, false, 'out']);
  });

  it('a name with no view yet waits for it, and a view taken out with the change leaves nothing behind', async () => {
    const p = await page(TWO), el = p.$('x3-views');
    el.selected = 'c';
    await sleep(20);
    expect(seen(p, '[slot=a]')).to.equal(true);
    el.insertAdjacentHTML('beforeend', '<p slot="c">Three</p>');
    p.$('[slot=a]').remove();
    expect(await until(() => seen(p, '[slot=c]') && !el.hasAttribute('data-moving'))).to.equal(true);
    expect([el.views, el.shadowRoot.querySelectorAll('.view').length]).to.deep.equal([['b', 'c'], 2]);
  });

  it('a view is as high as the element, and a page can fill it, also while it leaves', async () => {
    const p = await page('<div style="display:grid;grid-template-rows:auto minmax(0,1fr);min-block-size:600px"><header style="block-size:50px"></header><x3-views selected="a"><section slot="a" style="min-block-size:100%"><p>a</p></section><section slot="b" style="min-block-size:100%"><p>b</p></section></x3-views></div>');
    const h = s => p.$(s).getBoundingClientRect().height, el = p.$('x3-views');
    expect(h('[slot=a]')).to.equal(550);
    el.selected = 'b';
    await sleep(20);
    expect([h('[slot=a]'), h('[slot=b]')]).to.deep.equal([550, 550]);
    expect(await until(() => !seen(p, '[slot=a]'))).to.equal(true);
    expect(el.shadowRoot.querySelector('[part=view]').getAttribute('style') ?? '').to.equal('');
  });

  it('one inside another: changed together, in either order, each keeps its own scroll position', async () => {
    for (const innerFirst of [true, false]) {
      const tall = 'style="block-size:3000px"';
      const p = await page(`<x3-views id="o" motion="none" selected="x"><div slot="x" ${tall}>x</div><div slot="y"><x3-views id="i" motion="none" selected="1"><div slot="1" ${tall}>1</div><div slot="2" ${tall}>2</div></x3-views></div></x3-views>`);
      const o = p.$('#o'), i = p.$('#i'), box = p.doc.scrollingElement, set = async (a, b) => { const f = [() => { o.selected = a; }, () => { i.selected = b; }]; if (innerFirst) f.reverse(); f.forEach(g => g()); await sleep(30); };
      await set('y', '1');
      box.scrollTop = 700;
      await set('x', '1');
      box.scrollTop = 300;
      await set('y', '2');
      expect(box.scrollTop, 'a page not seen before').to.equal(0);
      await set('y', '1');
      expect(box.scrollTop, 'its own place').to.equal(700);
      await set('x', '1');
      expect(box.scrollTop).to.equal(300);
    }
  });

  it('swipe: the view a swipe rests on is selected and reported; the others are inert; a change by the app is not reported', async () => {
    const p = await page('<x3-views swipe selected="1"><p slot="1">1</p><p slot="2"><button id="b2">2</button></p><p slot="3">3</p></x3-views>'), el = p.$('x3-views'), track = el.shadowRoot.querySelector('.track'), got = [];
    el.addEventListener('x3-select', e => got.push(e.detail.selected));
    expect(track.scrollWidth).to.equal(390 * 3);
    p.$('#b2').focus();
    expect(p.doc.activeElement.id).to.not.equal('b2');
    track.scrollTo({left: 390, behavior: 'instant'});
    expect(await until(() => got.length)).to.equal(true);
    expect([got, el.getAttribute('selected')]).to.deep.equal([['2'], '2']);
    p.$('#b2').focus();
    expect(p.doc.activeElement.id).to.equal('b2');
    el.selected = '3';
    expect(await until(() => Math.abs(track.scrollLeft - 780) < 1)).to.equal(true);
    await sleep(200);
    expect(got).to.deep.equal(['2']);
    p.win.frameElement.style.inlineSize = '300px';
    expect(await until(() => Math.abs(track.scrollLeft - 600) < 1), 'the same view at another width').to.equal(true);
  });
});

describe('views.navigator', () => {
  const view = (title, id) => el => { el.innerHTML = `<h2>${title}</h2><button id="${id}">${title}</button>`; };

  it('push resolves with what pop is given; the views under it keep their state and the focus; cleanups run', async () => {
    const p = await page('<div id="at"></div>'), log = [], n = p.v.navigator(p.$('#at'), {onChange: e => log.push([e.key, e.depth, e.direction])});
    n.push(view('Entry', 'e'), {key: 'entry'});
    p.$('#e').focus();
    let cleaned = 0;
    const picked = n.push(el => { view('Category', 'c')(el); return () => { cleaned++; }; }, {key: 'category'});
    expect([n.depth, n.current, p.doc.activeElement.textContent]).to.deep.equal([2, 'category', 'Category']);
    expect(await until(() => !seen(p, '#e'))).to.equal(true);
    expect(n.pop('food')).to.equal(true);
    expect(await picked).to.equal('food');
    expect(p.doc.activeElement.id).to.equal('e');
    expect(await until(() => cleaned === 1 && !p.$('#c'))).to.equal(true);
    expect([n.pop(), await n.maybePop()]).to.deep.equal([false, false]);
    expect(log).to.deep.equal([['entry', 1, 'none'], ['category', 2, 'forward'], ['entry', 1, 'back']]);
  });

  it('canPop holds a view; popTo and replace answer the ones they take away', async () => {
    const p = await page('<div id="at"></div>'), n = p.v.navigator(p.$('#at'));
    n.push(view('A', 'a'), {key: 'a'});
    let ok = false;
    const b = n.push(view('B', 'b'), {key: 'b', canPop: async () => ok});
    expect([await n.maybePop(), n.current]).to.deep.equal([true, 'b']);
    ok = true;
    await n.maybePop('x');
    expect([await b, n.current]).to.deep.equal(['x', 'a']);
    const c = n.push(view('C', 'c'), {key: 'c'}), d = n.push(view('D', 'd'), {key: 'd'});
    const e = n.replace(view('E', 'e'), {key: 'e'});
    expect([await d, n.depth]).to.deep.equal([undefined, 3]);
    expect([n.popTo('nowhere'), n.popTo()]).to.deep.equal([false, true]);
    expect([await e, await c, n.current]).to.deep.equal([undefined, undefined, 'a']);
    expect(await until(() => p.$('#at').childElementCount === 1)).to.equal(true);
  });

  it('ui.layers.back(): one view back, then the dialog closes; false with nothing open; a dialog may refuse', async () => {
    const p = await page();
    expect(p.ui.layers.back()).to.equal(false);
    let nav;
    const result = p.v.dialog({title: 'One', render(el, api) { nav = api.nav; el.textContent = 'one'; }});
    await until(() => p.$('dialog[open]'));
    nav.push(el => { el.textContent = 'two'; }, {title: 'Two'});
    await sleep(30);
    expect(p.ui.layers.back()).to.equal(true);
    expect(await until(() => nav.depth === 1)).to.equal(true);
    const no = e => e.preventDefault(), d = p.$('dialog');
    d.addEventListener('cancel', no);
    expect(p.ui.layers.back()).to.equal(true);
    expect(d.open).to.equal(true);
    d.removeEventListener('cancel', no);
    p.ui.layers.back();
    expect(await result).to.equal('');
  });

  it('dialog: named by the view, Back and Escape step back before they close, and it resolves with close(value)', async () => {
    const p = await page('<button id="open">Open</button>');
    p.$('#open').focus();
    let nav, close, gone = 0;
    const done = p.v.dialog({title: 'Entry', render: (el, o) => { ({nav, close} = o); view('Rows', 'r')(el); return () => { gone++; }; }});
    await sleep(20);
    const dlg = p.$('dialog'), h = dlg.querySelector('h2'), back = dlg.querySelector('.x3-nav-back');
    expect([dlg.open, h.textContent, back.checkVisibility()]).to.deep.equal([true, 'Entry', false]);
    p.$('#r').focus();
    const tool = Object.assign(p.doc.createElement('button'), {id: 'tool', textContent: 'New'});
    nav.push(view('Pick', 'k'), {title: 'Category', tools: tool});
    expect([h.textContent, back.checkVisibility(), back.getAttribute('aria-label'), !!p.$('#tool'), p.doc.activeElement === h]).to.deep.equal(['Category', true, 'Back', true, true]);
    back.focus();
    back.click();
    expect(await until(() => p.doc.activeElement.id === 'r'), 'the way back returns to what opened it').to.equal(true);
    expect([h.textContent, !!p.$('#tool')]).to.deep.equal(['Entry', false]);
    nav.push(view('Pick', 'k'), {title: 'Category'});
    p.key(p.doc.activeElement, 'Escape');
    expect(await until(() => nav.depth === 1)).to.equal(true);
    expect(dlg.open).to.equal(true);
    close({id: 7});
    expect(await done).to.deep.equal({id: 7});
    expect(await until(() => !p.$('dialog') && gone === 1)).to.equal(true);
    const again = p.v.dialog({title: 'Entry', render: view('Rows', 'r')});
    await sleep(20);
    p.key(p.$('#r'), 'Escape');
    expect(await again).to.equal('');
  });
});

describe('<x3-zoom>', () => {
  const SVG = '<svg viewBox="0 0 200 400"><rect width="200" height="400"/></svg><div id="over"><button id="mark">m</button></div>';
  const zoomed = async () => {
    const p = await page(`<x3-zoom label="Receipt" style="inline-size:300px;block-size:400px">${SVG}</x3-zoom>`), z = p.$('x3-zoom');
    await until(() => p.$('svg').getBoundingClientRect().height > 390);
    return {...p, z, frame: z.shadowRoot.querySelector('.frame'), size: () => { const r = p.$('svg').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }};
  };
  it('shows all of it, centred, with what lies over it at the same size; keys and `zoom` go in and out', async () => {
    const p = await zoomed(), got = [];
    p.z.addEventListener('x3-zoom', e => got.push(e.detail.zoom));
    expect([p.size(), Math.round(p.$('svg').getBoundingClientRect().x), Math.round(p.$('#over').getBoundingClientRect().width)]).to.deep.equal([[200, 400], 50, 200]);
    p.key(p.frame, '+');
    expect(await until(() => p.size()[0] === 300)).to.equal(true);
    p.key(p.frame, '0');
    expect(await until(() => p.size()[0] === 200)).to.equal(true);
    p.z.zoom = 99;
    expect([p.z.zoom, p.z.max, p.z.zoomed]).to.deep.equal([4, 4, true]);
    expect(await until(() => p.size()[0] === 800)).to.equal(true);
    p.z.reset();
    expect([p.size(), got]).to.deep.equal([[200, 400], [1.5, 1, 4, 1]]);
  });
  it('the wheel with Ctrl and two fingers keep the point under them; a double click goes in and out, not on a control', async () => {
    const p = await zoomed(), at = {clientX: 100, clientY: 100}, share = () => { const r = p.$('svg').getBoundingClientRect(); return [(100 - r.x) / r.width, (100 - r.y) / r.height].map(n => Math.round(n * 20) / 20); };
    const was = share(), e = new p.win.WheelEvent('wheel', {...at, deltaY: -110, ctrlKey: true, bubbles: true, cancelable: true});
    p.frame.dispatchEvent(e);
    expect([e.defaultPrevented, p.z.zoom > 2.9]).to.deep.equal([true, true]);
    expect(share()).to.deep.equal(was);
    p.z.reset();
    const touch = (type, ...pts) => { const t = new p.win.Event(type, {bubbles: true, cancelable: true}); t.touches = pts.map(([clientX, clientY]) => ({clientX, clientY})); p.frame.dispatchEvent(t); return t; };
    expect(touch('touchstart', [80, 100], [120, 100]).defaultPrevented).to.equal(true);
    touch('touchmove', [40, 100], [160, 100]);
    touch('touchend', [40, 100]);
    expect(Math.round(p.z.zoom * 100)).to.equal(300);
    expect(share()).to.deep.equal(was);
    p.z.reset();
    const click = el => el.dispatchEvent(new p.win.MouseEvent('click', {...at, bubbles: true, composed: true}));
    click(p.$('svg')); click(p.$('svg'));
    expect(p.z.zoom).to.equal(2.5);
    click(p.$('svg')); click(p.$('svg'));
    expect(p.z.zoom).to.equal(1);
    click(p.$('#mark')); click(p.$('#mark'));
    expect(p.z.zoom).to.equal(1);
  });
  it('a drag with the mouse moves it once it is larger', async () => {
    const p = await zoomed();
    p.z.zoom = 4;
    await until(() => p.size()[0] === 800);
    const x0 = p.frame.scrollLeft, ev = (t, clientX) => p.frame.dispatchEvent(new p.win.PointerEvent(t, {pointerId: 1, pointerType: 'mouse', button: 0, clientX, clientY: 100, bubbles: true, composed: true}));
    p.frame.setPointerCapture = () => {};
    ev('pointerdown', 150); ev('pointermove', 110); ev('pointerup', 110);
    expect(p.frame.scrollLeft - x0).to.equal(40);
  });
});

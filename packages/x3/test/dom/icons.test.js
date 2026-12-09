import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {registerIconSet, defineIcon} from '../../src/core/index.js';
import '../../src/icons/material/index.js';

// Every test installs into a fresh iframe document (its own realm, window and package).
const frames = [];
async function frame({body = ''} = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:700px;border:0';
  f.srcdoc = `<!doctype html><html><head></head><body>${body}</body></html>`;
  const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
  document.body.append(f);
  frames.push(f);
  await loaded;
  const doc = f.contentDocument, win = f.contentWindow;
  const ui = install(doc);
  return {f, doc, win, ui};
}
afterEach(() => { while (frames.length) frames.pop().remove(); });

const raf = win => new Promise(r => win.requestAnimationFrame(() => r()));
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Let the per-frame batch run, and any shard it started finish and re-render. */
async function settle(win, ms = 60) { await raf(win); await wait(ms); await raf(win); await raf(win); }
/** Poll until `fn()` is truthy (real network-ish loads: dev-server module fetches). */
async function until(win, fn, ms = 3000) {
  for (let t = 0; t < ms; t += 25) { if (fn()) return; await wait(25); await raf(win); }
}
const icon = (doc, attrs = '', parent = doc.body) => {
  const el = doc.createElement('x3ui-icon');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent.append(el);
  return el;
};
const shapes = el => [...el.shadowRoot.querySelectorAll('svg > *')];
const has = (el, state) => el.matches(`:state(${state})`);
const cs = (el, p) => el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(p);
const spyWarn = () => {
  const orig = console.warn, calls = [];
  console.warn = (...a) => calls.push(a.join(' '));
  return {calls, restore: () => { console.warn = orig; }};
};
let n = 0;
const uid = p => `${p}-${++n}-${Math.random().toString(36).slice(2, 6)}`;

describe('icons: wiring', () => {
  it('install() provides ui.icons, the icon sheet and the element', async () => {
    const {ui, win} = await frame();
    expect(ui.icons).to.be.an('object');
    for (const m of ['registerSet', 'define', 'preload', 'refresh', 'status', 'registerShard']) expect(ui.icons[m], m).to.be.a('function');
    expect(ui.css.icon).to.be.instanceOf(win.CSSStyleSheet);
    expect(win.customElements.get('x3ui-icon')).to.be.a('function');
    expect(ui.icons.names.length).to.be.at.least(94);
  });

  it('elements:false skips the element but keeps the service', async () => {
    const f = document.createElement('iframe');
    document.body.append(f); frames.push(f);
    const ui = install(f.contentDocument, {elements: false});
    expect(ui.icons).to.be.an('object');
    expect(f.contentWindow.customElements.get('x3ui-icon')).to.equal(undefined);
  });

  it('dispose() stops the service', async () => {
    const {ui, doc, win} = await frame();
    const el = icon(doc, {key: 'close'});
    ui.dispose();
    await settle(win);
    expect(shapes(el).length).to.equal(0); // queued but never resolved after dispose
  });
});

describe('icons: rendering', () => {
  it('a core glyph renders on the next frame, not synchronously', async () => {
    const {doc, win} = await frame();
    const el = icon(doc, {key: 'close'});
    expect(shapes(el).length).to.equal(0);
    await raf(win);
    expect(shapes(el).length).to.equal(2);
    expect(el.iconSet).to.equal('lucide');
    expect(has(el, 'pending')).to.equal(false);
    expect(has(el, 'error')).to.equal(false);
  });

  it('label gives role=img and aria-label; no label is aria-hidden', async () => {
    const {doc, win} = await frame();
    const a = icon(doc, {key: 'close', label: 'Close'}), b = icon(doc, {key: 'close'});
    await settle(win);
    expect(a.getAttribute('role')).to.equal('img');
    expect(a.getAttribute('aria-label')).to.equal('Close');
    expect(a.hasAttribute('aria-hidden')).to.equal(false);
    expect(b.getAttribute('aria-hidden')).to.equal('true');
    a.removeAttribute('label');
    expect(a.getAttribute('aria-hidden')).to.equal('true');
  });

  it('is an inline box sized by --x3-icon-size, aligned to the cap height, with sm/md/lg', async () => {
    const {doc, win} = await frame({body: '<p style="font-size:20px">Text </p>'});
    const p = doc.querySelector('p');
    const el = icon(doc, {key: 'close'}, p);
    await settle(win);
    expect(cs(el, 'display')).to.equal('inline-block');
    expect(cs(el, 'width')).to.equal('25px'); // 1.25em at 20px
    expect(cs(el, 'vertical-align')).to.not.equal('baseline');
    el.setAttribute('size', 'sm'); expect(cs(el, 'width')).to.equal('16px');
    el.setAttribute('size', 'md'); expect(cs(el, 'width')).to.equal('20px');
    el.setAttribute('size', 'lg'); expect(cs(el, 'width')).to.equal('24px');
    el.style.setProperty('--x3-icon-size', '40px'); el.removeAttribute('size');
    expect(cs(el, 'height')).to.equal('40px');
  });

  it('keeps one visual stroke at every size (non-scaling, from --x3-icon-stroke)', async () => {
    const {doc, win} = await frame();
    const small = icon(doc, {key: 'close', size: 'sm'}), big = icon(doc, {key: 'close', size: 'lg'});
    await settle(win);
    for (const el of [small, big]) {
      const svg = el.shadowRoot.querySelector('svg');
      expect(cs(svg, 'stroke-width')).to.equal('1.5px');
      expect(cs(shapes(el)[0], 'vector-effect')).to.equal('non-scaling-stroke');
    }
    big.style.setProperty('--x3-icon-stroke', '2px');
    expect(cs(big.shadowRoot.querySelector('svg'), 'stroke-width')).to.equal('2px');
  });

  it('colour layers: base, accent and solid through custom properties', async () => {
    const {doc, win, ui} = await frame();
    await ui.icons.preload(['bell-dot']);
    const el = icon(doc, {key: 'bell-dot'});
    el.style.color = 'rgb(10, 20, 30)';
    await settle(win);
    const [shaft, body, dot] = shapes(el);
    expect(cs(shaft, 'stroke')).to.equal('rgb(10, 20, 30)');
    expect(dot.classList.contains('accent') && dot.classList.contains('solid')).to.equal(true);
    expect(cs(dot, 'stroke')).to.equal('rgb(10, 20, 30)'); // accent defaults to the base colour
    el.style.setProperty('--x3-icon-color-2', 'rgb(200, 0, 0)');
    expect(cs(dot, 'stroke')).to.equal('rgb(200, 0, 0)');
    expect(cs(body, 'stroke')).to.equal('rgb(10, 20, 30)');
    expect(cs(dot, 'fill')).to.equal('none');
    el.style.setProperty('--x3-icon-fill', 'currentColor');
    expect(cs(dot, 'fill')).to.equal('rgb(10, 20, 30)');
    el.style.setProperty('--x3-icon-fill-2', 'rgb(0, 0, 200)');
    await wait(250); // fills transition
    expect(cs(dot, 'fill')).to.equal('rgb(0, 0, 200)');
  });

  it('aria-pressed on a button gives the free outline-to-solid toggle', async () => {
    const {doc, win, ui} = await frame();
    await ui.icons.preload(['heart']);
    doc.body.innerHTML = '<button class="x3-quiet" aria-label="Like" aria-pressed="false"><x3ui-icon key="heart"></x3ui-icon></button>';
    const btn = doc.querySelector('button'), el = btn.firstElementChild;
    await settle(win);
    expect(cs(shapes(el)[0], 'fill')).to.equal('none');
    btn.setAttribute('aria-pressed', 'true');
    expect(cs(shapes(el)[0], 'fill')).to.not.equal('none');
  });

  it('works at any shadow depth, and the chain inherits through shadow roots', async () => {
    const {doc, win, ui} = await frame();
    const name = uid('deep');
    ui.icons.registerSet(name, {glyphs: {close: 'M1 1 L5 5'}});
    const host = doc.createElement('div');
    host.style.setProperty('--x3-icons', name);
    doc.body.append(host);
    const inner = host.attachShadow({mode: 'open'}).appendChild(doc.createElement('div'));
    const inner2 = inner.attachShadow({mode: 'open'}).appendChild(doc.createElement('span'));
    const el = icon(doc, {key: 'close'}, inner2);
    await settle(win);
    expect(el.iconSet).to.equal(name);
    expect(shapes(el)[0].getAttribute('d')).to.equal('M1 1 L5 5');
  });
});

describe('icons: lazy shards, pending, error, retry', () => {
  const slowSet = (name, ms, glyphs = {}) => registerIconSet(name, {
    shards: {s: {keys: Object.keys(glyphs), load: () => new Promise(r => setTimeout(() => r(glyphs), ms))}},
  });

  it('a real Lucide shard loads on demand: pending is invisible, then the glyph arrives', async () => {
    const {doc, win, ui} = await frame();
    expect(ui.icons.status('forward')).to.equal('pending');
    const el = icon(doc, {key: 'forward'});
    await raf(win);
    expect(shapes(el).length).to.equal(0); // an empty box while the shard loads
    await until(win, () => el.iconSet);
    expect(el.iconSet).to.equal('lucide');
    expect(shapes(el).length).to.be.greaterThan(0);
    expect(ui.icons.status('forward')).to.equal('ready');
  });

  it(':state(pending) appears only after 100 ms; a fast load never shows it', async () => {
    const {doc, win} = await frame();
    const fast = uid('fast'), slow = uid('slow');
    slowSet(fast, 20, {[fast]: 'M1 1'});
    slowSet(slow, 400, {[slow]: 'M2 2'});
    doc.body.style.setProperty('--x3-icons', `${fast}, ${slow}`);
    const a = icon(doc, {key: fast}), b = icon(doc, {key: slow});
    const seenFast = [];
    const t0 = performance.now();
    await raf(win);
    const sample = setInterval(() => seenFast.push(has(a, 'pending')), 5);
    await wait(60);
    expect(has(b, 'pending'), 'not yet at ~80ms').to.equal(false);
    await wait(100);
    expect(has(b, 'pending'), 'pending after 100ms').to.equal(true);
    expect(shapes(b).length).to.equal(0);
    await wait(400);
    clearInterval(sample);
    expect(seenFast.some(Boolean), 'the fast icon never showed pending').to.equal(false);
    expect(has(b, 'pending')).to.equal(false);
    expect(shapes(b).length).to.equal(1);
    expect(performance.now() - t0).to.be.greaterThan(300);
  });

  it('an unknown key shows the missing glyph, :state(error), one warning and a composed event', async () => {
    const {doc, win} = await frame();
    const spy = spyWarn();
    const key = uid('nope'), events = [];
    doc.addEventListener('x3ui-icon-error', e => events.push(e));
    const host = doc.createElement('div');
    doc.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    const a = icon(doc, {key}, root), b = icon(doc, {key});
    try { await settle(win); } finally { spy.restore(); }
    for (const el of [a, b]) {
      expect(has(el, 'error')).to.equal(true);
      expect(has(el, 'pending')).to.equal(false);
      expect(shapes(el).length).to.equal(2); // the dashed-box missing glyph
    }
    expect(spy.calls.filter(c => c.includes(key)).length).to.equal(1);
    expect(events.length).to.equal(2);
    expect(events.every(e => e.detail.key === key && e.detail.reason === 'unknown' && e.composed && e.bubbles)).to.equal(true);
  });

  it('a failed shard sets error (reason load), warns once, and retry() recovers', async () => {
    const {doc, win} = await frame();
    const name = uid('flaky'), key = uid('k');
    let fail = true;
    registerIconSet(name, {shards: {s: {keys: [key], load: async () => { if (fail) throw new Error('offline'); return {[key]: 'M3 3'}; }}}});
    doc.body.style.setProperty('--x3-icons', name);
    const spy = spyWarn(), events = [];
    doc.addEventListener('x3ui-icon-error', e => events.push(e.detail));
    const el = icon(doc, {key});
    try { await settle(win); } finally { spy.restore(); }
    expect(has(el, 'error')).to.equal(true);
    expect(events).to.deep.equal([{key, reason: 'load'}]);
    expect(spy.calls.filter(c => c.includes('failed to load')).length).to.equal(1);
    fail = false;
    el.retry();
    await settle(win);
    expect(has(el, 'error')).to.equal(false);
    expect(el.iconSet).to.equal(name);
    expect(shapes(el)[0].getAttribute('d')).to.equal('M3 3');
  });

  it('a failed icon retries on its next connect', async () => {
    const {doc, win} = await frame();
    const name = uid('flaky2'), key = uid('k');
    let fail = true;
    registerIconSet(name, {shards: {s: {keys: [key], load: async () => { if (fail) throw new Error('offline'); return {[key]: 'M4 4'}; }}}});
    doc.body.style.setProperty('--x3-icons', name);
    const spy = spyWarn();
    const el = icon(doc, {key});
    try { await settle(win); } finally { spy.restore(); }
    expect(has(el, 'error')).to.equal(true);
    fail = false;
    el.remove(); doc.body.append(el);
    await settle(win);
    expect(has(el, 'error')).to.equal(false);
    expect(shapes(el).length).to.equal(1);
  });

  it('preload resolves {loaded, failed}, never rejects, and makes keys ready', async () => {
    const {ui} = await frame();
    const r = await ui.icons.preload(['volume', 'mic']);
    expect(r.loaded).to.deep.equal(['media']);
    expect(r.failed).to.deep.equal([]);
    expect(ui.icons.status('volume')).to.equal('ready');
    const bad = await ui.icons.preload(['not-a-real-key']);
    expect(bad).to.deep.equal({loaded: [], failed: []});
  });
});

describe('icons: the --x3-icons chain', () => {
  it('selects a set per scope, falls back to Lucide per key, and refresh() applies a change', async () => {
    const {doc, win, ui} = await frame();
    const name = uid('brand');
    ui.icons.registerSet(name, {glyphs: {close: 'M9 9 L3 3'}});
    doc.body.innerHTML = `<div id="a" style="--x3-icons:${name}"><x3ui-icon key="close"></x3ui-icon><x3ui-icon key="check"></x3ui-icon></div>
      <div id="b"><x3ui-icon key="close"></x3ui-icon></div>`;
    await settle(win);
    const [aClose, aCheck] = doc.querySelectorAll('#a x3ui-icon'), bClose = doc.querySelector('#b x3ui-icon');
    expect(aClose.iconSet).to.equal(name);
    expect(aCheck.iconSet).to.equal('lucide'); // per-key fallback
    expect(bClose.iconSet).to.equal('lucide');
    // No CSS change event exists: the icon keeps its glyph until refresh().
    doc.getElementById('b').style.setProperty('--x3-icons', name);
    await settle(win);
    expect(bClose.iconSet).to.equal('lucide');
    ui.icons.refresh(doc.getElementById('b'));
    await settle(win);
    expect(bClose.iconSet).to.equal(name);
    expect(aClose.iconSet).to.equal(name);
  });

  it('a set that has the key but has not loaded wins: pending, not the fallback', async () => {
    const {doc, win, ui} = await frame();
    const name = uid('slowbrand');
    ui.icons.registerSet(name, {shards: {s: {keys: ['search'], load: () => new Promise(r => setTimeout(() => r({search: 'M7 7'}), 250))}}});
    doc.body.style.setProperty('--x3-icons', name);
    const el = icon(doc, {key: 'search'}); // a Lucide core glyph exists, but the chain prefers the set
    await settle(win, 30);
    expect(shapes(el).length).to.equal(0);
    expect(el.iconSet).to.equal(null);
    await settle(win, 300);
    expect(el.iconSet).to.equal(name);
  });

  it('an unregistered set in the chain is skipped (one warning) and Lucide answers', async () => {
    const {doc, win} = await frame();
    const ghost = uid('ghost'), spy = spyWarn();
    doc.body.style.setProperty('--x3-icons', ghost);
    const el = icon(doc, {key: 'close'});
    try { await settle(win); } finally { spy.restore(); }
    expect(el.iconSet).to.equal('lucide');
    expect(spy.calls.filter(c => c.includes(ghost)).length).to.equal(1);
  });

  it('registering a set or shard later re-resolves live icons by itself', async () => {
    const {doc, win, ui} = await frame();
    const key = uid('late'), name = uid('lateset');
    const spy = spyWarn();
    doc.body.style.setProperty('--x3-icons', name);
    const el = icon(doc, {key});
    try { await settle(win); } finally { spy.restore(); }
    expect(has(el, 'error')).to.equal(true);
    ui.icons.registerSet(name, {glyphs: {[key]: 'M6 6'}});
    await settle(win);
    expect(has(el, 'error')).to.equal(false);
    expect(el.iconSet).to.equal(name);
  });

  it('Material Symbols Rounded: a fill set with its own metrics, scaled for one cap height', async () => {
    const {doc, win, ui} = await frame();
    expect(ui.icons.sets.material.metrics.paint).to.equal('fill');
    doc.body.style.setProperty('--x3-icons', 'material');
    doc.body.style.color = 'rgb(1, 2, 3)';
    const el = icon(doc, {key: 'bell'});
    await until(win, () => el.iconSet);
    expect(el.iconSet).to.equal('material');
    const svg = el.shadowRoot.querySelector('svg');
    expect(svg.getAttribute('viewBox')).to.equal('0 -960 960 960');
    expect(svg.dataset.paint).to.equal('fill');
    expect(svg.style.transform).to.contain('scale(0.92)');
    expect(cs(svg, 'fill')).to.equal('rgb(1, 2, 3)');
    expect(cs(svg, 'stroke')).to.equal('none');
  });

  it('define() wins over every set, live', async () => {
    const {doc, win, ui} = await frame();
    const name = uid('over'), key = uid('ok');
    ui.icons.registerSet(name, {glyphs: {[key]: 'M1 1'}});
    doc.body.style.setProperty('--x3-icons', name);
    const el = icon(doc, {key});
    await settle(win);
    expect(el.iconSet).to.equal(name);
    ui.icons.define(key, '<circle cx="12" cy="12" r="5"/>');
    await settle(win);
    expect(el.iconSet).to.equal('override');
    expect(shapes(el)[0].localName).to.equal('circle');
    defineIcon(key, [['rect', {x: '1', y: '1', width: '4', height: '4'}]]);
    await settle(win);
    expect(shapes(el)[0].localName).to.equal('rect');
  });
});

describe('icons: pins', () => {
  // The real Lucide catalogue index (2,490 specifiers) takes the wtr dev server about 7 s to resolve,
  // which is flaky under load; its pins are covered in test/node/icons.test.mjs. Here a small set
  // with a lazy index exercises the same path in a browser, next to a real Material pin.
  it('<set>:<name> selects one exact glyph, bypassing chain and overrides', async () => {
    const {doc, win, ui} = await frame();
    const name = uid('pinset');
    ui.icons.registerSet(name, {catalogue: () => Promise.resolve({'wave': () => Promise.resolve({nodes: [['path', {d: 'M1 1'}]]})}), glyphs: {close: 'M0 0'}});
    ui.icons.define('close', '<circle r="3"/>');
    doc.body.style.setProperty('--x3-icons', 'material');
    const a = icon(doc, {key: `${name}:wave`}), b = icon(doc, {key: 'material:notifications'}), c = icon(doc, {key: `${name}:close`});
    await until(win, () => a.iconSet && b.iconSet);
    expect(a.iconSet).to.equal(name);
    expect(shapes(a)[0].getAttribute('d')).to.equal('M1 1');
    expect(b.iconSet).to.equal('material');
    expect(b.shadowRoot.querySelector('svg').dataset.paint).to.equal('fill');
    expect(has(c, 'error')).to.equal(true); // "close" is a semantic key of that set, not in its catalogue
  });

  it('an unknown vendor name or an unregistered set is an error with its reason', async () => {
    const {doc, win} = await frame();
    const reasons = [], spy = spyWarn();
    doc.addEventListener('x3ui-icon-error', e => reasons.push(e.detail.reason));
    const a = icon(doc, {key: 'material:definitely-not-an-icon'}), b = icon(doc, {key: 'ghostset:x'});
    try { await until(win, () => has(a, 'error') && has(b, 'error')); } finally { spy.restore(); }
    expect(has(a, 'error') && has(b, 'error')).to.equal(true);
    expect(reasons.sort()).to.deep.equal(['unknown', 'unknown-set']);
  });
});

describe('icons: batching', () => {
  it('500 icons resolve in a single frame batch (timing recorded)', async () => {
    const {doc, win, ui} = await frame();
    const frag = doc.createDocumentFragment();
    const keys = ['close', 'check', 'add', 'search', 'menu', 'info', 'warning', 'error'];
    for (let i = 0; i < 500; i++) { const el = doc.createElement('x3ui-icon'); el.setAttribute('key', keys[i % keys.length]); frag.append(el); }
    const before = ui.icons.stats.flushes;
    doc.body.append(frag);
    await raf(win); await raf(win);
    expect(ui.icons.stats.flushes - before).to.equal(1);
    expect(ui.icons.stats.last.count).to.equal(500);
    expect([...doc.querySelectorAll('x3ui-icon')].every(e => e.shadowRoot.querySelector('svg').childElementCount > 0)).to.equal(true);
    console.log(`[icons] 500 icons, one flush: ${ui.icons.stats.last.ms} ms (${navigator.userAgent.includes('Firefox') ? 'Firefox' : 'Chromium'})`);
    expect(ui.icons.stats.last.ms).to.be.lessThan(250);
  });
});

describe('icons: forced colours', () => {
  it('the glyph follows the text colour (currentColor), not CanvasText', async function () {
    if (navigator.userAgent.includes('Firefox')) this.skip();
    const {doc, win} = await frame({body: '<div style="color:Highlight"></div>'});
    const el = icon(doc, {key: 'close'}, doc.querySelector('div'));
    await settle(win);
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      await settle(win);
      const c = win.getComputedStyle(el.shadowRoot.querySelector('svg'));
      expect(c.stroke).to.equal(c.color);
      expect(c.color).to.not.equal('rgb(0, 0, 0)');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });
});

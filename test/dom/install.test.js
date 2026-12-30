import {expect} from 'chai';
import {install, KEY as REGISTRY_KEY} from '../../src/core/install.js';
import * as core from '../../src/core/index.js';
import {registerElements as re, registerService as rv} from '../../src/core/registry.js';
import {ssr} from '../../src/ssr/index.js';
import {LAYERS} from '../../src/core/tokens.js';
import * as x3css from '../../src/core/sheets.js';
import {anim} from '../../src/core/motion.js';
import {sheet} from '../../src/core/sheet.js';

// Every test installs into a fresh iframe document (its own realm, window and registry).
const frames = [];
async function frame({head = '', body = ''} = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:700px;border:0';
  f.srcdoc = `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
  const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
  document.body.append(f);
  frames.push(f);
  await loaded;
  return {f, doc: f.contentDocument, win: f.contentWindow};
}
afterEach(() => { while (frames.length) frames.pop().remove(); });

const cs = (el, p) => el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(p);
const text = sheet => [...sheet.cssRules].map(r => r.cssText).join('');
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));

describe('install: one instance', () => {
  it('is idempotent per document and the first options win', async () => {
    const {doc, win} = await frame();
    const a = install(doc, {sheets: [x3css.buttons]});
    const b = install(doc);
    expect(b).to.equal(a);
    expect(a.options.sheets).to.deep.equal([x3css.buttons]);
    expect(win[REGISTRY_KEY].packages.get(doc)).to.equal(a);
    expect(win[Symbol.for('@3sln/x3')]).to.equal(win[REGISTRY_KEY]);
    expect(doc.querySelectorAll('style[data-x3-order]').length).to.equal(1);
  });

  it('a second copy of the module delegates to the first', async () => {
    const {doc} = await frame();
    const copy2 = await import('../../src/core/install.js?copy=2');
    expect(copy2.install).to.not.equal(install);
    const a = install(doc);
    const b = copy2.install(doc);
    expect(b).to.equal(a);
    const {doc: doc2} = await frame();
    const c = copy2.install(doc2); // the other copy first, then this one
    expect(install(doc2)).to.equal(c);
    expect(doc.adoptedStyleSheets.length, 'tokens, SHEETS, anim: once').to.equal(core.SHEETS.length + 2);
  });

  it('throws for a document without a window', () => {
    expect(() => install(document.implementation.createHTMLDocument(''))).to.throw(/no window/);
  });

  it('each iframe gets its own package built in its own realm', async () => {
    const one = await frame();
    const two = await frame();
    const a = install(one.doc);
    const b = install(two.doc);
    expect(a).to.not.equal(b);
    expect(x3css.buttons(one.doc)).to.be.instanceOf(one.win.CSSStyleSheet);
    expect(x3css.buttons(one.doc)).to.not.be.instanceOf(window.CSSStyleSheet);
    expect(() => { two.doc.adoptedStyleSheets = [x3css.buttons(one.doc)]; }).to.throw();
    two.doc.adoptedStyleSheets = [x3css.buttons(two.doc)]; // its own is fine
  });

  it('dispose removes the adopted sheets and the package', async () => {
    const {doc, win} = await frame();
    const ui = install(doc);
    ui.dispose();
    expect(doc.adoptedStyleSheets.length).to.equal(0);
    expect(win[REGISTRY_KEY].packages.get(doc)).to.equal(undefined);
    expect(install(doc)).to.not.equal(ui);
  });
});

describe('install: layer order and sheets', () => {
  it('pins the order style first in <head>, with the nonce', async () => {
    const {doc} = await frame({head: '<meta charset=utf-8><title>t</title>'});
    install(doc, {nonce: 'abc'});
    const first = doc.head.firstElementChild;
    expect(first.matches('style[data-x3-order]')).to.equal(true);
    expect(first.textContent).to.equal(LAYERS);
    expect(first.nonce || first.getAttribute('nonce')).to.equal('abc');
  });

  it('leaves a server-sent order style alone', async () => {
    const {doc} = await frame({head: ssr.orderStyle()});
    install(doc);
    expect(doc.querySelectorAll('style[data-x3-order]').length).to.equal(1);
  });

  it('core exports its sheets in cascade order; ui has none; the document gets tokens, SHEETS and anim, first', async () => {
    const {doc} = await frame();
    const ui = install(doc);
    expect(core.SHEETS).to.deep.equal([core.norm, core.density, core.page, core.states, core.focus, core.kbd, core.prose, core.buttons, core.switches,
      core.fileDrop, core.fields, core.details, core.surfaces, core.grip, core.icons, core.hidden, core.menu]);
    expect(Object.isFrozen(core.SHEETS)).to.equal(true);
    for (const k of ['css', 'sheet', 'componentSheet']) expect(ui, k).to.not.have.property(k);
    for (const s of [...core.SHEETS, anim]) expect([...s(doc).cssRules][0].cssText).to.match(/^@layer x3\.norm, x3\.tokens, x3\.base;/);
    expect(doc.adoptedStyleSheets.length).to.equal(core.SHEETS.length + 2);
    expect(doc.adoptedStyleSheets.slice(1, -1)).to.deep.equal(core.SHEETS.map(s => s(doc)));
    expect(doc.adoptedStyleSheets.at(-1)).to.equal(anim(doc));
    expect(cs(doc.documentElement, '--x3-accent'), 'the tokens sheet, first').to.not.equal('');
    expect(core).to.not.have.property('tokens');
  });

  it('`sheets` (sheet functions) chooses the page\'s sheets, in the order given; tokens and anim always', async () => {
    const {doc} = await frame();
    install(doc, {sheets: [x3css.buttons, x3css.hidden, x3css.menu]});
    expect(doc.adoptedStyleSheets.length).to.equal(5);
    expect(doc.adoptedStyleSheets.slice(1, 4)).to.deep.equal([x3css.buttons(doc), x3css.hidden(doc), x3css.menu(doc)]);
    expect(doc.adoptedStyleSheets.at(-1)).to.equal(anim(doc));
    expect(doc.adoptedStyleSheets).to.not.include(x3css.norm(doc));
    expect(doc.adoptedStyleSheets).to.not.include(x3css.fields(doc));
    expect(cs(doc.documentElement, '--x3-accent'), 'the tokens sheet').to.not.equal('');
  });

  it('`sheets` without norm skips the reset only; an app sheet can be among them', async () => {
    const {doc} = await frame();
    const mine = sheet`.mine{color:red}`;
    install(doc, {sheets: [...x3css.SHEETS.filter(s => s !== x3css.norm), mine]});
    expect(doc.adoptedStyleSheets).to.not.include(x3css.norm(doc));
    expect(doc.adoptedStyleSheets).to.include(mine(doc));
    expect(doc.adoptedStyleSheets.length).to.equal(core.SHEETS.length + 2);
  });

  it('`sheets` takes sheet functions only', async () => {
    const {doc} = await frame();
    expect(() => install(doc, {sheets: ['buttons']})).to.throw(TypeError, /sheet functions/);
  });

  it('a shadow root needs no tokens sheet: tokens inherit into it, the typed properties are registered for the document', async () => {
    const {doc, win} = await frame({body: '<div id=h></div>'});
    install(doc);
    const root = doc.getElementById('h').attachShadow({mode: 'open'});
    root.innerHTML = '<i></i>';
    const i = root.querySelector('i');
    expect(cs(i, '--x3-accent')).to.equal(cs(doc.documentElement, '--x3-accent'));
    expect(cs(i, '--x3-space-4').trim()).to.equal('1rem');
    expect(cs(i, '--x3-roundness').trim(), 'an @property initial value, with no sheet in the root').to.equal('1');
    expect(() => win.CSS.registerProperty({name: '--x3-roundness', syntax: '<number>', inherits: true, initialValue: '1'}), 'already registered').to.throw();
  });

  it('registers the typed properties (and tolerates a second window install)', async () => {
    const {doc, win} = await frame();
    install(doc);
    const el = doc.body;
    el.style.setProperty('--x3-roundness', 'banana'); // invalid for <number>: falls back to the initial value
    expect(win.getComputedStyle(el).getPropertyValue('--x3-roundness')).to.equal('1');
    el.style.setProperty('--x3-hit', '1rem');
    expect(win.getComputedStyle(el).getPropertyValue('--x3-hit')).to.equal('16px');
  });

  it('layered app CSS declared BEFORE install still beats x3', async () => {
    const {doc} = await frame({head: '<style>@layer app{html{background-color:rgb(1,2,3)}}</style>'});
    install(doc);
    expect(cs(doc.documentElement, 'background-color')).to.equal('rgb(1, 2, 3)');
  });

  it('unlayered app CSS beats x3 without !important, and app sheets adopted later win', async () => {
    const {doc} = await frame({body: '<button class="x3-primary">go</button>'});
    const ui = install(doc);
    const b = doc.querySelector('button');
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet`button{margin-left:13px}`(ui.doc)];
    expect(cs(b, 'margin-left')).to.equal('13px');
  });
});

describe('sheet', () => {
  it('builds in the document realm, keeps CSS escapes, interpolates; opens with the layer order', async () => {
    const {doc, win} = await frame();
    const color = 'rgb(1, 2, 3)';
    const s = sheet`.q::before{content:"\201C";color:${color}}`(doc);
    expect(s).to.be.instanceOf(win.CSSStyleSheet);
    expect(s.cssRules[0].cssText).to.match(/^@layer x3\.norm, x3\.tokens, x3\.base;/);
    expect(s.cssRules[1].cssText).to.match(/content: "“"/);
    expect(s.cssRules[1].cssText).to.include(color);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, s];
    expect(sheet('a{color:red}')(doc).cssRules.length).to.equal(2);
  });

  it('the same document gets the identical sheet, from itself, a shadow root or an element in it', async () => {
    const {doc} = await frame({body: '<div id=h></div>'});
    const card = sheet`.a{}`, host = doc.getElementById('h'), root = host.attachShadow({mode: 'open'});
    expect(card(doc)).to.equal(card(doc));
    expect(card(root)).to.equal(card(doc));
    expect(card(host)).to.equal(card(doc));
    root.adoptedStyleSheets = [card(root)];
  });

  it('a second document gets a different sheet that it can adopt (an iframe, a shadow root inside it, a second document in this window)', async () => {
    const one = await frame({body: '<div id=h></div>'}), two = await frame();
    const card = sheet`.a{color:red}`;
    expect(card(one.doc)).to.not.equal(card(two.doc));
    two.doc.adoptedStyleSheets = [card(two.doc)];
    const root = one.doc.getElementById('h').attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [card(root)];
    const other = document.implementation.createHTMLDocument(''); // no window of its own: nothing to build with
    expect(() => card(other)).to.throw(TypeError);
    const own = new Document(); // a second document in this window
    expect(() => card(own)).to.throw(TypeError);
    expect(card(document)).to.not.equal(card(one.doc));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, card(document)];
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== card(document));
  });

  it('replace() reaches every live copy; card.css is the adopted text', async () => {
    const one = await frame(), two = await frame();
    const card = sheet`.a{color:rgb(1, 2, 3)}`;
    const a = card(one.doc), b = card(two.doc);
    const rules = s => [...s.cssRules].map(r => r.cssText).join('');
    expect(card.css).to.equal(LAYERS + '.a{color:rgb(1, 2, 3)}');
    card.replace('.a{color:rgb(4, 5, 6)}');
    for (const s of [a, b]) expect(rules(s)).to.include('rgb(4, 5, 6)');
    expect(card.css).to.equal(LAYERS + '.a{color:rgb(4, 5, 6)}');
    const fresh = new CSSStyleSheet();
    fresh.replaceSync(card.css);
    expect(rules(card(one.doc))).to.equal(rules(fresh));
    expect(card(one.doc)).to.equal(a, 'the same object after replace');
    for (const s of x3css.SHEETS) { const f = new one.win.CSSStyleSheet(); f.replaceSync(s.css); expect(rules(s(one.doc))).to.equal(rules(f)); }
  });

  it('takes a Document, ShadowRoot or Element only: no argument or anything else throws', () => {
    const card = sheet`.a{}`;
    expect(() => card()).to.throw(TypeError);
    for (const x of [null, {}, window, 'doc', document.createTextNode('t')]) expect(() => card(x), String(x)).to.throw(TypeError);
  });

  it('writes nothing onto the document', async () => {
    const {doc} = await frame({body: '<div id=h></div>'});
    const keys = () => [...Object.getOwnPropertyNames(doc), ...Object.getOwnPropertySymbols(doc).map(String)];
    const before = keys();
    const card = sheet`.a{}`;
    card(doc); card(doc.getElementById('h')); x3css.buttons(doc);
    expect(keys()).to.deep.equal(before);
  });

  it('the arrow callout\'s sheet is per document: two documents in one window each adopt their own', async () => {
    const {drawArrow} = await import('../../src/core/callout.js');
    // an iframe's initial about:blank document, then the document it loads: the window is reused (same origin), the document is new
    const f = document.createElement('iframe');
    frames.push(f);
    document.body.append(f);
    const w = f.contentWindow, first = f.contentDocument;
    first.body.innerHTML = '<div id=a style="position:fixed;left:10px;top:10px;width:80px;height:40px"></div>';
    drawArrow(first.getElementById('a'), null);
    const s1 = first.adoptedStyleSheets.at(-1);
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    f.srcdoc = '<!doctype html><body><div id=b style="position:fixed;left:10px;top:10px;width:80px;height:40px"></div></body>';
    await loaded;
    const second = f.contentDocument;
    expect(f.contentWindow, 'the same window').to.equal(w);
    expect(second).to.not.equal(first);
    drawArrow(second.getElementById('b'), null); // a per-window sheet was built for the first document: adopting it here threw
    const s2 = second.adoptedStyleSheets.at(-1);
    expect(s2).to.not.equal(s1);
    expect([...s2.cssRules].some(r => /x3-arrow/.test(r.cssText))).to.equal(true);
  });

  it('works in a shadow root next to the x3 sheets', async () => {
    const {doc} = await frame({body: '<div id=h></div>'});
    const ui = install(doc);
    const root = doc.getElementById('h').attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(root), x3css.buttons(root), sheet`.card{padding-left:7px}`(root)];
    root.innerHTML = '<div class="card">x</div><button class="x3-primary">b</button>';
    expect(cs(root.querySelector('.card'), 'padding-left')).to.equal('7px');
    expect(parseFloat(cs(root.querySelector('button'), 'min-block-size'))).to.be.greaterThan(20);
  });
});

describe('install: wiring of the merged modules', () => {
  it('motion: anim sheet follows defineMotion live; motion is bound to the window', async () => {
    const {doc} = await frame();
    const ui = install(doc);
    expect(ui.motion.names).to.include('enter');
    expect(text(anim(ui.doc))).to.include('x3-enter');
    ui.motion.define('p14-wiggle', [{translate: '0'}, {translate: '4px'}]);
    expect(text(anim(ui.doc))).to.include('x3-p14-wiggle');
    expect(doc.defaultView[REGISTRY_KEY].defineMotion).to.be.a('function');
  });

  it('layers: computed from this document, sees a plain showModal()', async () => {
    const {doc} = await frame({body: '<dialog id=d><p>hi</p></dialog>'});
    const ui = install(doc);
    expect(ui.layers.depth).to.equal(0);
    doc.getElementById('d').showModal();
    expect(ui.layers.depth).to.equal(1);
    expect(ui.layers.modal).to.equal(true);
  });

  it('viewport: provides --x3-keyboard-inset on the root, overlayInset writes its property', async () => {
    const {doc} = await frame();
    const ui = install(doc);
    expect(doc.documentElement.style.getPropertyValue('--x3-keyboard-inset')).to.match(/^\d+px$/);
    ui.overlayInset(33.4);
    expect(doc.documentElement.style.getPropertyValue('--x3-overlay-inset-bottom')).to.equal('33px');
    ui.overlayInset(null);
    expect(doc.documentElement.style.getPropertyValue('--x3-overlay-inset-bottom')).to.equal('');
  });

  it('place, i18n, gesture, env and breakpoints are on the package, and the four registries', async () => {
    const {doc} = await frame();
    const ui = install(doc), win = doc.defaultView;
    expect(ui.place).to.be.a('function');
    expect(ui.flags.cell).to.be.a('function');
    expect(ui.bindings.bind).to.be.a('function');
    expect(ui.commands.register).to.be.a('function');
    expect(ui.prefs.define).to.be.a('function');
    for (const t of ['x3-command', 'x3-command-keybinding', 'x3-preferences']) expect(win.customElements.get(t), t).to.be.a('function');
    expect(ui.i18n.t || ui.i18n.translator || ui.i18n).to.exist;
    expect(ui.gesture.drag).to.be.a('function');
    expect(ui.breakpoints).to.deep.equal({compact: 640, expanded: 1024});
    expect(ui.env()).to.have.all.keys('touch', 'hover', 'compact', 'expanded', 'reducedMotion');
    expect(ui.env()).to.include({compact: false, expanded: false}); // 900px frame
  });

  it('fonts are added to the document', async () => {
    const {doc} = await frame();
    install(doc, {fonts: [{family: 'P14Face', src: 'local("Arial")'}]});
    expect([...doc.fonts].some(f => f.family.replace(/"/g, '') === 'P14Face')).to.equal(true);
  });
});

describe('install: core registration seams (internal)', () => {
  it('core exports no registration seams: compositions install themselves', () => {
    for (const n of ['registerSheet', 'registerElements', 'registerService', 'componentCss', 'animSheet', 'normCss', 'baseCss']) expect(core[n], n).to.equal(undefined);
  });

  it('core exports no flags, keys or commands (opt-in drivers)', () => {
    for (const n of ['context', 'createFlags', 'keys', 'createKeys', 'commands', 'createCommands', 'defineCommand']) expect(core[n], n).to.equal(undefined);
  });

  it('element definers run per install with the window, and not when elements:false', async () => {
    const seen = [];
    re((ui, win) => seen.push(win));
    const a = await frame();
    install(a.doc);
    const b = await frame();
    install(b.doc, {elements: false});
    expect(seen).to.include(a.win);
    expect(seen).to.not.include(b.win);
  });

  it('definers can define custom elements from the window HTMLElement', async () => {
    re((ui, win) => {
      if (!win.customElements.get('p14-el')) win.customElements.define('p14-el', class extends win.HTMLElement {});
    });
    const {doc, win} = await frame({body: '<p14-el></p14-el>'});
    install(doc);
    expect(doc.querySelector('p14-el')).to.be.instanceOf(win.customElements.get('p14-el'));
  });

  it('services attach to the package and are disposed with it', async () => {
    let disposed = 0;
    rv('p14svc', ui => ({hello: () => ui.doc.title, dispose() { disposed++; }}));
    const {doc} = await frame();
    const ui = install(doc);
    expect(ui.p14svc.hello()).to.equal('');
    ui.dispose();
    expect(disposed).to.equal(1);
  });
});

describe('install: base styling hooks', () => {
  const mk = async body => { const f = await frame({body}); const ui = install(f.doc); f.doc.documentElement.style.setProperty('--x3-density', '0'); return {...f, ui}; };

  it('role classes style native buttons and anchors; plain ones stay reset', async () => {
    const {doc} = await mk('<button class="x3-primary">a</button><a class="x3-quiet" href="#">b</a><button id=plain>p</button><a id=pa href="#">l</a>');
    const [primary, quiet] = doc.querySelectorAll('.x3-primary,.x3-quiet');
    expect(cs(primary, 'min-block-size')).to.equal('40px');
    expect(cs(primary, 'background-color')).to.not.equal('rgba(0, 0, 0, 0)');
    expect(cs(quiet, 'display')).to.equal('inline-flex');
    expect(doc.getElementById('plain').getBoundingClientRect().height).to.be.lessThan(40);
    expect(cs(doc.getElementById('pa'), 'text-decoration-line')).to.equal('none');
  });

  it('role-classed buttons in a shadow root that adopts only x3css.buttons(ui.doc) have no UA border, padding or font', async () => {
    const {doc, ui} = await mk('<div id=h style="font:16px Georgia,serif"></div>');
    const root = doc.getElementById('h').attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.buttons(ui.doc)];
    root.innerHTML = ['primary', 'secondary', 'quiet', 'danger', 'plain'].map(r => `<button class="x3-${r}">${r}</button>`).join('');
    for (const b of root.querySelectorAll('button')) {
      for (const side of ['top', 'right', 'bottom', 'left']) expect(cs(b, `border-${side}-width`), `${b.className} border-${side}`).to.equal('0px');
      expect(cs(b, 'padding-top'), `${b.className} padding: x3's own`).to.equal(b.className === 'x3-plain' ? '0px' : `${parseFloat(cs(b, 'font-size')) / 4}px`);
      expect(cs(b, 'font-family'), `${b.className} font`).to.match(/Georgia|var|ui|sans/i);
    }
    const plain = root.querySelector('.x3-plain');
    expect(cs(plain, 'background-color'), 'plain: no ground').to.equal('rgba(0, 0, 0, 0)');
    expect(cs(plain, 'font-weight'), 'plain: regular weight').to.equal('400');
    expect(cs(plain, 'font-size'), 'plain: the current size').to.equal('16px');
    expect(cs(plain, 'text-decoration-line'), 'plain: no underline at rest').to.equal('none');
    const hit = plain.ownerDocument.defaultView.getComputedStyle(plain, '::after');
    expect(hit.content, 'plain keeps the hit area').to.not.equal('none');
  });

  it('links are styled in prose and with .x3-link only', async () => {
    const {doc} = await mk('<div class="x3-prose"><a id=p href="#">p</a></div><a id=l class="x3-link" href="#">l</a><a id=n href="#">n</a>');
    expect(cs(doc.getElementById('p'), 'text-decoration-line')).to.equal('underline');
    expect(cs(doc.getElementById('l'), 'text-decoration-line')).to.equal('underline');
    expect(cs(doc.getElementById('n'), 'text-decoration-line')).to.equal('none');
  });

  it('.x3-sr-only is visually hidden; density sizes follow --x3-density on any element', async () => {
    const {doc, win} = await mk('<span class="x3-sr-only" id=s>hidden</span><div id=d style="--x3-density:-1"><button class="x3-secondary" id=b>x</button></div>');
    const r = doc.getElementById('s').getBoundingClientRect();
    expect(r.width).to.be.at.most(1);
    expect(r.height).to.be.at.most(1);
    expect(win.getComputedStyle(doc.getElementById('b')).minBlockSize).to.equal('32px');
  });

  it('native dialogs and popovers stay centred without JS help (the no-JS rule)', async () => {
    const {doc} = await mk('<dialog id=d>hi</dialog><div popover id=p>p</div>');
    const d = doc.getElementById('d');
    d.showModal();
    const r = d.getBoundingClientRect();
    expect(Math.abs((r.left + r.right) / 2 - doc.documentElement.clientWidth / 2)).to.be.lessThan(2);
    expect(cs(d, 'margin-left')).to.not.equal('0px');
  });

  it('keeps the UA hidden attribute working under the reset', async () => {
    const {doc} = await mk('<p id=h hidden style="display:block">x</p><p id=h2 hidden>y</p>');
    expect(cs(doc.getElementById('h2'), 'display')).to.equal('none');
  });
});

describe('ssr hydration', () => {
  const body = '<button class="x3-primary" id=b>go</button><div class="x3-prose" id=pr><p id=pp>t</p><a href="#" id=a>l</a></div><input id=i>';
  const probes = [['b', '--x3-accent'], ['b', 'border-top-left-radius'], ['b', 'padding-left'], ['b', 'min-block-size'], ['b', 'font-size'], ['pr', 'line-height'],
    ['a', 'text-decoration-line'], ['i', 'border-top-width'], ['i', 'min-block-size']];
  const read = doc => probes.map(([id, p]) => cs(doc.getElementById(id), p));
  const root = doc => cs(doc.documentElement, 'background-color');

  it('server-sent styles stay; install adopts only anim; nothing changes on hydration', async () => {
    const {doc} = await frame({head: ssr.head(), body});
    doc.documentElement.style.setProperty('--x3-density', '0');
    const before = [...read(doc), root(doc)];
    expect(before[1]).to.not.equal('0px');
    expect(doc.adoptedStyleSheets.length).to.equal(0);
    const ui = install(doc);
    expect(doc.adoptedStyleSheets).to.deep.equal([anim(ui.doc)]);
    expect(doc.querySelectorAll('style[data-x3]').length).to.equal(1);
    expect([...read(doc), root(doc)]).to.deep.equal(before);
  });

  it('server-rendered and client-installed documents compute the same styles', async () => {
    const served = await frame({head: ssr.head(), body});
    const client = await frame({body});
    install(client.doc);
    for (const d of [served.doc, client.doc]) d.documentElement.style.setProperty('--x3-density', '0');
    expect(read(served.doc)).to.deep.equal(read(client.doc));
    expect(root(served.doc)).to.equal(root(client.doc));
  });

  it('layered app CSS after ssr.head() beats x3 before and after hydration', async () => {
    const {doc} = await frame({head: ssr.head() + '<style>@layer app{html{background-color:rgb(4,5,6)}}</style>'});
    expect(root(doc)).to.equal('rgb(4, 5, 6)');
    install(doc);
    expect(root(doc)).to.equal('rgb(4, 5, 6)');
  });

  it('runtime defineMotion still reaches a served document through anim(ui.doc)', async () => {
    const {doc} = await frame({head: ssr.head()});
    const ui = install(doc);
    ui.motion.define('p14-served', [{opacity: 0}, {opacity: 1}]);
    expect(text(doc.adoptedStyleSheets[0])).to.include('x3-p14-served');
  });

  it('the prepaint script applies a stored scheme before first paint', async () => {
    const f = document.createElement('iframe');
    frames.push(f);
    f.srcdoc = `<!doctype html><head><script>localStorage.setItem('x3:v1:app:k:scheme','dark')</script>${ssr.head({app: 'k'})}</head><body></body>`;
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    document.body.append(f);
    await loaded;
    expect(f.contentDocument.documentElement.style.colorScheme).to.equal('dark');
    await tick(0);
  });
});

import {expect} from 'chai';
import {install, KEY as REGISTRY_KEY} from '../../src/core/install.js';
import * as core from '../../src/core/index.js';
import {registerSheet as rs, registerElements as re, registerService as rv} from '../../src/core/registry.js';
import {ssr} from '../../src/ssr/index.js';
import {LAYERS} from '../../src/core/tokens.js';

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
    const a = install(doc, {norm: false});
    const b = install(doc, {norm: true});
    expect(b).to.equal(a);
    expect(a.options.norm).to.equal(false);
    expect(win[REGISTRY_KEY].packages.get(doc)).to.equal(a);
    expect(win[Symbol.for('@3sln/ui')]).to.equal(win[REGISTRY_KEY]);
    expect(doc.querySelectorAll('style[data-x3ui-order]').length).to.equal(1);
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
    expect(doc.adoptedStyleSheets.length).to.equal(4);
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
    expect(a.css.base).to.be.instanceOf(one.win.CSSStyleSheet);
    expect(a.css.base).to.not.be.instanceOf(window.CSSStyleSheet);
    expect(() => { two.doc.adoptedStyleSheets = [a.css.base]; }).to.throw();
    two.doc.adoptedStyleSheets = [b.css.base]; // its own is fine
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
    expect(first.matches('style[data-x3ui-order]')).to.equal(true);
    expect(first.textContent).to.equal(LAYERS);
    expect(first.nonce || first.getAttribute('nonce')).to.equal('abc');
  });

  it('leaves a server-sent order style alone', async () => {
    const {doc} = await frame({head: ssr.orderStyle()});
    install(doc);
    expect(doc.querySelectorAll('style[data-x3ui-order]').length).to.equal(1);
  });

  it('exposes norm, base, anim (not tokens), each opening with the full layer statement', async () => {
    const {doc} = await frame();
    const ui = install(doc);
    expect(Object.keys(ui.css)).to.include.members(['norm', 'base', 'anim']);
    expect(ui.css).to.not.have.property('tokens');
    for (const name of ['norm', 'base', 'anim']) {
      const rules = [...ui.css[name].cssRules];
      expect(rules[0].cssText, name).to.match(/^@layer x3\.norm, x3\.tokens, x3\.base;/);
    }
    // x3 sheets come first in the document, in order, and the tokens sheet is among them
    expect(doc.adoptedStyleSheets.length).to.equal(4);
    expect(doc.adoptedStyleSheets[0]).to.equal(ui.css.norm);
    expect(doc.adoptedStyleSheets[2]).to.equal(ui.css.base);
    expect(doc.adoptedStyleSheets[3]).to.equal(ui.css.anim);
    expect(cs(doc.documentElement, '--x3-accent')).to.not.equal('');
  });

  it('norm:false does not adopt the normalise sheet but still exposes it', async () => {
    const {doc} = await frame();
    const ui = install(doc, {norm: false});
    expect(doc.adoptedStyleSheets).to.not.include(ui.css.norm);
    expect(doc.adoptedStyleSheets.length).to.equal(3);
    expect(ui.css.norm).to.be.instanceOf(doc.defaultView.CSSStyleSheet);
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
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, ui.sheet`button{margin-left:13px}`];
    expect(cs(b, 'margin-left')).to.equal('13px');
  });
});

describe('install: ui.sheet', () => {
  it('builds in the document realm, keeps CSS escapes, interpolates', async () => {
    const {doc, win} = await frame();
    const ui = install(doc);
    const color = 'rgb(1, 2, 3)';
    const s = ui.sheet`.q::before{content:"\201C";color:${color}}`;
    expect(s).to.be.instanceOf(win.CSSStyleSheet);
    expect(s.cssRules[0].cssText).to.match(/content: "“"/);
    expect(s.cssRules[0].cssText).to.include(color);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, s];
    expect(ui.sheet('a{color:red}').cssRules.length).to.equal(1);
  });

  it('works in a shadow root next to the x3 sheets', async () => {
    const {doc} = await frame({body: '<div id=h></div>'});
    const ui = install(doc);
    const root = doc.getElementById('h').attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.sheet`.card{padding-left:7px}`];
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
    expect(text(ui.css.anim)).to.include('x3-enter');
    ui.motion.define('p14-wiggle', [{translate: '0'}, {translate: '4px'}]);
    expect(text(ui.css.anim)).to.include('x3-p14-wiggle');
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
    for (const t of ['x3ui-command', 'x3ui-command-keybinding', 'x3ui-preferences']) expect(win.customElements.get(t), t).to.be.a('function');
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
    for (const n of ['registerSheet', 'registerElements', 'registerService']) expect(core[n], n).to.equal(undefined);
  });

  it('core exports no flags, keys or commands (opt-in drivers)', () => {
    for (const n of ['context', 'createFlags', 'keys', 'createKeys', 'commands', 'createCommands', 'defineCommand']) expect(core[n], n).to.equal(undefined);
  });

  it('registered sheets become ui.css.<name>, opening with the layer order', async () => {
    rs('p14-early', '.p14-a{color:red}');
    const {doc} = await frame();
    const ui = install(doc);
    expect(ui.css['p14-early'], 'p14-early').to.exist;
    expect([...ui.css['p14-early'].cssRules][0].cssText).to.match(/^@layer x3\.norm, x3\.tokens, x3\.base;/);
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

  it('role-classed buttons in a shadow root that adopts only ui.css.base have no UA border, block padding or font', async () => {
    const {doc, ui} = await mk('<div id=h style="font:16px Georgia,serif"></div>');
    const root = doc.getElementById('h').attachShadow({mode: 'open'});
    expect(ui.css.shadow, 'what every library shadow root adopts first').to.deep.equal([ui.css.norm, ui.css.base]);
    root.adoptedStyleSheets = [ui.css.base];
    root.innerHTML = ['primary', 'secondary', 'quiet', 'danger', 'plain'].map(r => `<button class="x3-${r}">${r}</button>`).join('');
    for (const b of root.querySelectorAll('button')) {
      for (const side of ['top', 'right', 'bottom', 'left']) expect(cs(b, `border-${side}-width`), `${b.className} border-${side}`).to.equal('0px');
      expect(cs(b, 'padding-top'), `${b.className} padding`).to.equal('0px');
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
    expect(doc.adoptedStyleSheets).to.deep.equal([ui.css.anim]);
    expect(doc.querySelectorAll('style[data-x3ui]').length).to.equal(1);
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

  it('runtime defineMotion still reaches a served document through ui.css.anim', async () => {
    const {doc} = await frame({head: ssr.head()});
    const ui = install(doc);
    ui.motion.define('p14-served', [{opacity: 0}, {opacity: 1}]);
    expect(text(doc.adoptedStyleSheets[0])).to.include('x3-p14-served');
  });

  it('the prepaint script applies a stored scheme before first paint', async () => {
    const f = document.createElement('iframe');
    frames.push(f);
    f.srcdoc = `<!doctype html><head><script>localStorage.setItem('x3ui:v1:app:k:scheme','dark')</script>${ssr.head({app: 'k'})}</head><body></body>`;
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    document.body.append(f);
    await loaded;
    expect(f.contentDocument.documentElement.style.colorScheme).to.equal('dark');
    await tick(0);
  });
});

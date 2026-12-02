// Composition drivers: importing a composition does nothing; `install(ui, options)` returns one driver
// per package (the same on every call, a development warning when the options differ), adds nothing to
// `ui`, and the composition's elements (defined once per window) use the driver of their own document.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as pick from '../../src/compositions/pick/index.js';
import * as palette from '../../src/compositions/palette/index.js';
import * as search from '../../src/compositions/search/index.js';
import * as keymap from '../../src/compositions/keymap/index.js';
import * as toast from '../../src/compositions/toast/index.js';
import * as toolbar from '../../src/compositions/toolbar/index.js';
import * as media from '../../src/compositions/media/index.js';
import * as nook from '../../src/compositions/nook/index.js';

const TAGS = ['x3ui-command-palette', 'x3ui-search', 'x3ui-key-hints', 'x3ui-keymap-editor', 'x3ui-toasts', 'x3ui-toolbar', 'x3ui-media-scrubber', 'x3ui-nook-frame', 'x3ui-nook-dock'];
const ALL = {pick, palette, search, keymap, toast, toolbar, media, nook};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = [];
afterEach(() => { for (const f of frames.splice(0)) f.remove(); });
const frame = () => { const f = document.body.appendChild(document.createElement('iframe')); frames.push(f); return f; };

describe('composition drivers', () => {
  it('importing a composition defines no element and adds no sheet', () => {
    const ui = install(document);
    for (const t of TAGS) expect(customElements.get(t), t).to.equal(undefined);
    const keys = Object.keys(ui.css).sort();
    expect(keys).to.deep.equal(['anim', 'base', 'icon', 'menu', 'norm', 'popover', 'tooltip']);
  });

  it('install(ui) returns one driver per package with css and dispose; ui gains nothing', () => {
    const ui = install(document), before = Object.keys(ui).sort(), css = Object.keys(ui.css).sort();
    for (const [name, mod] of Object.entries(ALL)) {
      const d = mod.install(ui);
      expect(mod.install(ui) === d, `${name}: the same driver`).to.equal(true);
      expect(typeof d.dispose, `${name}: dispose`).to.equal('function');
      expect(typeof d.css, `${name}: css`).to.equal('object');
      for (const s of Object.values(d.css)) expect(s instanceof CSSStyleSheet && /^@layer x3\.norm/.test(s.cssRules[0].cssText), `${name}: a layered sheet`).to.equal(true);
    }
    expect(Object.keys(ui).sort()).to.deep.equal(before);
    expect(Object.keys(ui.css).sort()).to.deep.equal(css);
    for (const t of TAGS) expect(typeof customElements.get(t), t).to.equal('function');
  });

  it('warns in development when installed again with different options, and returns the first driver', () => {
    const ui = install(frame().contentDocument), warn = console.warn, seen = [];
    console.warn = (...a) => seen.push(a.join(' '));
    try {
      const t = toast.install(ui);
      const k = keymap.install(ui, {tabDigits: true});
      expect(keymap.install(ui, {tabDigits: true})).to.equal(k);
      expect(seen).to.deep.equal([]);
      expect(keymap.install(ui, {tabDigits: false})).to.equal(k);
      expect(nook.install(ui, {toast: t})).to.equal(nook.install(ui, {toast: t}));
      expect(seen.length).to.equal(1);
      expect(seen[0]).to.include('@3sln/ui/keymap');
    } finally { console.warn = warn; }
  });

  it('elements use the driver of their own document (an iframe has its own)', async () => {
    const top = toolbar.install(install(document));
    const f = frame(), doc = f.contentDocument, inner = toolbar.install(install(doc));
    expect(inner).to.not.equal(top);
    doc.body.innerHTML = '<x3ui-toolbar aria-label="T"><button>a</button></x3ui-toolbar>';
    const bar = doc.querySelector('x3ui-toolbar');
    expect(bar instanceof f.contentWindow.customElements.get('x3ui-toolbar')).to.equal(true);
    expect(bar.shadowRoot.adoptedStyleSheets.includes(inner.css.toolbar)).to.equal(true);
    expect(bar.shadowRoot.adoptedStyleSheets.includes(top.css.toolbar)).to.equal(false);
  });

  it('elements already in the page upgrade with the driver on install', () => {
    const f = frame(), doc = f.contentDocument;
    doc.body.innerHTML = '<x3ui-search></x3ui-search>';
    const s = search.install(install(doc));
    const el = doc.querySelector('x3ui-search');
    expect(el.pick, 'the element found its driver at upgrade').to.be.ok;
    expect(s.sources()).to.deep.equal([]);
  });

  it('dispose() forgets the driver: the next install makes a new one, and new elements use it', async () => {
    const f = frame(), doc = f.contentDocument, ui = install(doc);
    const a = nook.install(ui);
    doc.body.innerHTML = '<x3ui-nook-frame app="drv"></x3ui-nook-frame>';
    const el = doc.querySelector('x3ui-nook-frame');
    expect(a.frame).to.equal(el);
    expect(ui.commands.has('nook.enabled')).to.equal(true);
    a.dispose();
    expect(a.frame).to.equal(null);
    expect(ui.commands.has('nook.enabled'), 'a disposed driver stops its frames').to.equal(false);
    const b = nook.install(ui);
    expect(b).to.not.equal(a);
    el.remove();
    doc.body.append(el);
    await sleep(0);
    expect(b.frame).to.equal(el);
    expect(ui.commands.has('nook.enabled')).to.equal(true);
    b.dispose();
  });

  it('ui.dispose() leaves drivers to their owner', () => {
    const f = frame(), ui = install(f.contentDocument), t = toast.install(ui);
    ui.dispose();
    expect(typeof t.show).to.equal('function');
    t.dispose();
  });
});

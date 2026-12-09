// Composition drivers: importing a composition does nothing; `install(ui, options)` returns one driver
// per package (the same on every call, a development warning when the options differ), adds nothing to
// `ui`, and the composition's elements (defined once per window) use the driver of their own document.
// The registries (ui.flags, ui.bindings, ui.commands, ui.prefs) are core: every composition works on a plain
// `install(document)` with no options.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as pick from '../../src/compositions/pick/index.js';
import * as palette from '../../src/compositions/command-palette/index.js';
import * as search from '../../src/compositions/app-search/index.js';
import * as keymap from '../../src/compositions/keymap/index.js';
import * as toast from '../../src/compositions/toast/index.js';
import * as toolbar from '../../src/compositions/toolbar/index.js';
import * as media from '../../src/compositions/player-controls/index.js';
import * as nook from '../../src/compositions/nook/index.js';
import * as fields from '../../src/compositions/adaptive-fields/index.js';
import * as select from '../../src/compositions/select/index.js';
import * as feedback from '../../src/compositions/feedback/index.js';

const TAGS = ['x3ui-command-palette', 'x3ui-app-search', 'x3ui-key-hints', 'x3ui-keymap-editor', 'x3ui-toasts', 'x3ui-toolbar', 'x3ui-player-scrubber', 'x3ui-nook-frame'];
const ALL = {pick, 'command-palette': palette, 'app-search': search, keymap, toast, toolbar, 'player-controls': media, 'adaptive-fields': fields, nook};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = [];
afterEach(() => { for (const f of frames.splice(0)) f.remove(); });
const frame = () => { const f = document.body.appendChild(document.createElement('iframe')); frames.push(f); return f; };
// a transport the player controls can attach: cells and verbs
const cellOf = v => { const fns = new Set(); return {onDirty: f => { fns.add(f); return () => fns.delete(f); }, getValue: () => v, hasValue: () => true, setValue(x) { v = x; fns.forEach(f => f()); }}; };
const transport = () => ({playing: cellOf(false), position: cellOf(0), duration: cellOf(60), rate: cellOf(1), title: cellOf('T'), play() {}, pause() {}, seek() {}, setRate() {}});

describe('composition drivers', () => {
  it('importing a composition defines none of its elements and adds no sheet', () => {
    const ui = install(document);
    for (const t of TAGS) expect(customElements.get(t), t).to.equal(undefined);
    const keys = Object.keys(ui.css).sort();
    expect(keys).to.deep.equal(['anim', 'base', 'icon', 'norm', 'popover', 'shadow', 'tooltip']); // shadow: [norm, base], what every library shadow root adopts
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
      expect(seen[0]).to.include('@3sln/x3/keymap');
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
    doc.body.innerHTML = '<x3ui-app-search></x3ui-app-search>';
    const s = search.install(install(doc));
    const el = doc.querySelector('x3ui-app-search');
    expect(el.pick, 'the element found its driver at upgrade').to.be.ok;
    expect(s.sources().map(x => x.id), 'the preferences are a source from the start').to.deep.equal(['preferences']);
  });

  it('dispose() forgets the driver: the next install makes a new one, and new elements use it', async () => {
    const f = frame(), doc = f.contentDocument, ui = install(doc), {commands} = ui;
    const a = nook.install(ui);
    doc.body.innerHTML = '<x3ui-nook-frame app="drv"></x3ui-nook-frame>';
    const el = doc.querySelector('x3ui-nook-frame');
    expect(a.frame).to.equal(el);
    expect(commands.has('nook.options')).to.equal(true);
    expect(commands.has('nook.toggle'), 'no on/off command where the nook cannot be turned off').to.equal(false);
    a.dispose();
    expect(a.frame).to.equal(null);
    expect(commands.has('nook.options'), 'a disposed driver stops its frames').to.equal(false);
    const b = nook.install(ui);
    expect(b).to.not.equal(a);
    el.remove();
    doc.body.append(el);
    await sleep(0);
    expect(b.frame).to.equal(el);
    expect(commands.has('nook.options')).to.equal(true);
    b.dispose();
  });

  it('ui.dispose() leaves drivers to their owner', () => {
    const f = frame(), ui = install(f.contentDocument), t = toast.install(ui);
    ui.dispose();
    expect(typeof t.show).to.equal('function');
    t.dispose();
  });
});

describe('the registries are core', () => {
  it('a plain install(document) has all four, one set per document', () => {
    const a = install(frame().contentDocument), b = install(frame().contentDocument);
    for (const [n, m] of [['flags', 'track'], ['bindings', 'bind'], ['commands', 'register'], ['prefs', 'define']]) {
      expect(a[n][m], `ui.${n}`).to.be.a('function');
      expect(a[n], `ui.${n} is per document`).to.not.equal(b[n]);
    }
    expect(a.prefs.scope, 'one default store: the local one').to.equal('local');
  });

  it('the registries are wired: a command binds its keys and reads its when-flags; a preference has its cell', async () => {
    const f = frame(), doc = f.contentDocument, ui = install(doc), ran = [];
    ui.flags.set('editing', true);
    ui.commands.register({name: 't.go', label: 'Go', keys: ['Alt+G'], when: ui.flags.cell('editing'), run: () => ran.push('go')});
    expect(ui.bindings.keysOf('t.go')).to.deep.equal(['Alt+G']);
    doc.body.dispatchEvent(new f.contentWindow.KeyboardEvent('keydown', {key: 'g', code: 'KeyG', altKey: true, bubbles: true, cancelable: true}));
    await sleep(0);
    expect(ran).to.deep.equal(['go']);
    ui.flags.set('editing', false);
    expect(ui.commands.get('t.go').enabled).to.equal(false);
    ui.prefs.define({id: 't.size', label: 'Size', type: 'range', min: 1, max: 9, default: 3});
    expect(ui.prefs.cell('t.size').getValue()).to.equal(3);
    await ui.prefs.set('t.size', 5);
    expect(ui.prefs.cell('t.size').getValue()).to.equal(5);
    expect(f.contentWindow.localStorage.getItem('x3ui:v1:app:app:preferences:t.size')).to.equal('5');
    f.contentWindow.localStorage.removeItem('x3ui:v1:app:app:preferences:t.size');
  });

  it('every composition works with no options', async () => {
    const f = frame(), doc = f.contentDocument, win = f.contentWindow, ui = install(doc, {app: 'bare'});
    const fl = fields.install(ui), p = palette.install(ui), s = search.install(ui), k = keymap.install(ui), t = toast.install(ui);
    toolbar.install(ui); select.install(ui); pick.install(ui);
    const n = nook.install(ui), m = media.install(ui), fb = feedback.install(ui, {submit: async () => {}});
    ui.commands.register({name: 'bare.hello', label: 'Hello', group: 'Bare', icon: 'check', quick: true, run() {}});
    // the palette lists ui.commands and registers its opener
    expect(ui.commands.has('palette.open')).to.equal(true);
    expect(palette.commandsSource(ui).run('hello').map(r => r.title)).to.deep.equal(['Hello']);
    // search finds commands and preferences
    ui.prefs.define({id: 'bare.dense', label: 'Dense rows', type: 'toggle', default: false});
    expect(s.sources().map(x => x.id)).to.include('preferences');
    expect((s.sources().find(x => x.id === 'preferences').search('dense')).map(r => r.title)).to.deep.equal(['Dense rows']);
    // the keymap edits ui.bindings
    k.change('bare.hello', {keys: ['Alt+H']});
    expect(ui.bindings.keysOf('bare.hello')).to.deep.equal(['Alt+H']);
    // the toolbar binds data-command children to ui.commands
    doc.body.innerHTML = '<x3ui-toolbar aria-label="T"><button data-command="bare.hello">Hi</button></x3ui-toolbar><x3ui-nook-frame app="bare"></x3ui-nook-frame>';
    await sleep(0);
    expect(doc.querySelector('[data-command]').getAttribute('aria-keyshortcuts')).to.equal('Alt+H');
    // the nook shows ui.commands and keeps its options in ui.prefs
    expect(n.frame.items().some(x => x.name === 'bare.hello')).to.equal(true);
    expect(ui.prefs.field('nook.portrait')).to.be.ok;
    // the player controls register their verbs while a transport is attached
    const tr = transport(), off = m.attach(tr);
    expect(ui.commands.has('player.toggle')).to.equal(true);
    off();
    expect(ui.commands.has('player.toggle')).to.equal(false);
    // feedback registers its opener; fields render a control for a preference
    expect(ui.commands.has('feedback.open')).to.equal(true);
    expect(fl.control(ui.prefs.field('bare.dense'), {cell: ui.prefs.cell('bare.dense'), set: v => ui.prefs.set('bare.dense', v), surface: 'row'})).to.be.instanceOf(win.HTMLElement);
    for (const d of [n, fb, t, k, s, p]) d.dispose();
    win.localStorage.clear();
  });

  it('ui.dispose() disposes the registries', async () => {
    const f = frame(), ui = install(f.contentDocument), ran = [];
    ui.commands.register({name: 'd.x', keys: ['Alt+X'], run: () => ran.push(1)});
    ui.dispose();
    expect(ui.commands.has('d.x')).to.equal(false);
    expect(ui.bindings.list()).to.deep.equal([]);
  });
});

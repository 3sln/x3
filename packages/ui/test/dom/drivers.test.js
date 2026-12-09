// Composition drivers: importing a composition does nothing; `install(ui, options)` returns one driver
// per package (the same on every call, a development warning when the options differ), adds nothing to
// `ui`, and the composition's elements (defined once per window) use the driver of their own document.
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
import * as preferences from '../../src/compositions/preferences/index.js';
import * as flagsMod from '../../src/command-system/app-context-flags.js';
import * as keysMod from '../../src/command-system/key-bindings.js';
import * as commandsMod from '../../src/command-system/commands.js';
import {commandSystem} from './command-system.js';

const TAGS = ['x3ui-command-palette', 'x3ui-app-search', 'x3ui-key-hints', 'x3ui-keymap-editor', 'x3ui-toasts', 'x3ui-toolbar', 'x3ui-player-scrubber', 'x3ui-nook-frame', 'x3ui-preferences'];
const ALL = {pick, 'command-palette': palette, 'app-search': search, keymap, toast, toolbar, 'player-controls': media, 'adaptive-fields': fields, preferences, nook};
// each composition's driver options: the command-system drivers it takes
const OPTS = d => ({'command-palette': {commands: d.commands}, 'app-search': {commands: d.commands}, keymap: {bindings: d.bindings}, toolbar: {commands: d.commands}, 'player-controls': {commands: d.commands}, preferences: {fields: d.fields, commands: d.commands}, nook: {commands: d.commands, preferences: d.preferences}});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = [];
afterEach(() => { for (const f of frames.splice(0)) f.remove(); });
const frame = () => { const f = document.body.appendChild(document.createElement('iframe')); frames.push(f); return f; };

describe('composition drivers', () => {
  it('importing a composition or the command system defines no element and adds no sheet', () => {
    const ui = install(document);
    for (const t of [...TAGS, 'x3ui-command']) expect(customElements.get(t), t).to.equal(undefined);
    const keys = Object.keys(ui.css).sort();
    expect(keys).to.deep.equal(['anim', 'base', 'icon', 'norm', 'popover', 'tooltip']);
  });

  it('install(ui) returns one driver per package with css and dispose; ui gains nothing', () => {
    const ui = install(document), before = Object.keys(ui).sort(), css = Object.keys(ui.css).sort();
    const sp = commandSystem(ui), opts = OPTS(sp);
    for (const [name, mod] of Object.entries(ALL)) {
      const d = mod.install(ui, opts[name]);
      expect(mod.install(ui, opts[name]) === d, `${name}: the same driver`).to.equal(true);
      expect(typeof d.dispose, `${name}: dispose`).to.equal('function');
      expect(typeof d.css, `${name}: css`).to.equal('object');
      for (const s of Object.values(d.css)) expect(s instanceof CSSStyleSheet && /^@layer x3\.norm/.test(s.cssRules[0].cssText), `${name}: a layered sheet`).to.equal(true);
    }
    expect(Object.keys(ui).sort()).to.deep.equal(before);
    expect(Object.keys(ui.css).sort()).to.deep.equal(css);
    for (const t of [...TAGS, 'x3ui-command']) expect(typeof customElements.get(t), t).to.equal('function');
  });

  it('warns in development when installed again with different options, and returns the first driver', () => {
    const ui = install(frame().contentDocument), warn = console.warn, seen = [];
    console.warn = (...a) => seen.push(a.join(' '));
    try {
      const t = toast.install(ui), {bindings: keys, commands, preferences} = commandSystem(ui);
      const k = keymap.install(ui, {bindings: keys, tabDigits: true});
      expect(keymap.install(ui, {bindings: keys, tabDigits: true})).to.equal(k);
      expect(seen).to.deep.equal([]);
      expect(keymap.install(ui, {bindings: keys, tabDigits: false})).to.equal(k);
      expect(nook.install(ui, {commands, preferences, toast: t})).to.equal(nook.install(ui, {commands, preferences, toast: t}));
      expect(seen.length).to.equal(1);
      expect(seen[0]).to.include('@3sln/ui/keymap');
    } finally { console.warn = warn; }
  });

  it('elements use the driver of their own document (an iframe has its own)', async () => {
    const top = toolbar.install(install(document), {commands: commandSystem(install(document)).commands});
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
    expect(s.sources()).to.deep.equal([]);
  });

  it('dispose() forgets the driver: the next install makes a new one, and new elements use it', async () => {
    const f = frame(), doc = f.contentDocument, ui = install(doc), {commands, preferences} = commandSystem(ui);
    const a = nook.install(ui, {commands, preferences});
    doc.body.innerHTML = '<x3ui-nook-frame app="drv"></x3ui-nook-frame>';
    const el = doc.querySelector('x3ui-nook-frame');
    expect(a.frame).to.equal(el);
    expect(commands.has('nook.options')).to.equal(true);
    expect(commands.has('nook.toggle'), 'no on/off command where the nook cannot be turned off').to.equal(false);
    a.dispose();
    expect(a.frame).to.equal(null);
    expect(commands.has('nook.options'), 'a disposed driver stops its frames').to.equal(false);
    const b = nook.install(ui, {commands, preferences});
    expect(b).to.not.equal(a);
    el.remove();
    doc.body.append(el);
    await sleep(0);
    expect(b.frame).to.equal(el);
    expect(commands.has('nook.options')).to.equal(true);
    b.dispose();
  });

  it('context, keys and commands are drivers too: one per ui, dispose forgets them; no css when they have no sheets', () => {
    const ui = install(frame().contentDocument);
    const c = flagsMod.install(ui), k = keysMod.install(ui), m = commandsMod.install(ui, {bindings: k, flags: c});
    for (const [mod, d, o] of [[flagsMod, c, {}], [keysMod, k, {}], [commandsMod, m, {bindings: k, flags: c}]]) {
      expect(mod.install(ui, o)).to.equal(d);
      expect(typeof d.dispose).to.equal('function');
    }
    for (const n of ['context', 'keys', 'commands']) expect(ui[n], n).to.equal(undefined);
    m.dispose();
    expect(commandsMod.install(ui, {bindings: k, flags: c})).to.not.equal(m);
  });

  it('ui.dispose() leaves drivers to their owner', () => {
    const f = frame(), ui = install(f.contentDocument), t = toast.install(ui);
    ui.dispose();
    expect(typeof t.show).to.equal('function');
    t.dispose();
  });
});

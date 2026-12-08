// Nook's keyboard layer (P3.3, nook/desktop.js): default keys for every nook surface, quick.1..9 on
// Alt+digit, the Alt-hold badged strip over the keymap driver's hold controller, the sequence overlay beside the
// nook, the handle's keyboard affordances, and the nook review's desktop bugs D1-D10 as regressions.
// Every test runs on a spoofed PC and a spoofed Mac: a fresh iframe whose navigator says the platform
// (and a fixed keyboard layout map), so its own keys driver detects it. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {spine} from './spine.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const US = {KeyM: 'm', KeyG: 'g', KeyD: 'd', KeyJ: 'j', KeyK: 'k', Comma: ',', Semicolon: ';', Slash: '/', Space: ' '};
const AZERTY = {...US, KeyM: ',', Semicolon: 'm'}; // the key labelled "," is KeyM; "m" is Semicolon

const iframes = [];
const drivers = new Map(); // iframe -> drivers to dispose (ui.dispose() leaves them to their owner)
afterEach(async () => {
  for (const fr of iframes.splice(0)) {
    const doc = fr.contentDocument;
    for (const d of doc?.querySelectorAll('dialog[open]') ?? []) d.close();
    doc?.querySelector('x3ui-nook-frame')?.remove();
    for (const d of drivers.get(fr) ?? []) d.dispose();
    drivers.delete(fr);
    doc && install(doc).dispose();
    await sleep(20);
    fr.remove();
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('nook:') || k.startsWith('x3ui:')) localStorage.removeItem(k);
});

/** A spoofed-platform document with a nook frame (on) and `cmds` registered; resolves once the keyboard layer is attached. */
async function rig({mac = false, layout = US, cmds = [], hand, body = ''} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:700px;border:0;background:white';
  fr.srcdoc = '<!doctype html><html><head></head><body></body></html>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  iframes.push(fr);
  await loaded;
  const win = fr.contentWindow, doc = fr.contentDocument;
  Object.defineProperty(win.navigator, 'platform', {get: () => (mac ? 'MacIntel' : 'Win32'), configurable: true});
  Object.defineProperty(win.navigator, 'keyboard', {value: {getLayoutMap: async () => new Map(Object.entries(layout))}, configurable: true});
  const ui = install(doc), sp = spine(ui), keymap = installKeymap(ui, {keys: sp.keys}), nook = installNook(ui, {commands: sp.commands, settings: sp.settings, keymap});
  drivers.set(fr, [nook, keymap, sp.commands, sp.keys, sp.flags]);
  sp.commands.register(cmds);
  doc.body.innerHTML = `<x3ui-nook-frame app="d" default="on"${hand ? ` hand="${hand}"` : ''}><main><button id="btn">A button</button>
    <input id="field"><div id="host"></div>${body}</main></x3ui-nook-frame>`;
  const f = doc.querySelector('x3ui-nook-frame');
  expect(await until(() => f.root.querySelector('x3ui-key-hints') && sp.commands.get('quick.1')), 'keyboard layer attached').to.equal(true);
  keymap.configure({holdDelay: {Alt: 40, Mod: 900}});
  await sleep(20); // the layout map resolves
  const ev = (C, type) => (init, target = doc.activeElement ?? doc.body) => {
    const e = new C(type, {bubbles: true, cancelable: true, composed: true, ...init});
    target.dispatchEvent(e);
    return e;
  };
  const down = ev(win.KeyboardEvent, 'keydown'), up = ev(win.KeyboardEvent, 'keyup');
  const ALT = {key: 'Alt', code: 'AltLeft', altKey: true};
  return {
    win, doc, ui, sp, keymap, nook, f, mac, down, up,
    pointer: type => doc.dispatchEvent(new win.PointerEvent(type, {bubbles: true, composed: true, clientX: 10, clientY: 10})),
    /** Alt + a key, the way the platform reports it (Option mangles e.key on Mac). */
    alt: (code, pc, macKey, target) => down({key: mac ? macKey : pc, code, altKey: true}, target),
    altDown: target => down(ALT, target), altUp: () => up({...ALT, altKey: false}),
    card: () => f.root.querySelector('.qh'),
    shown: () => !!f.root.querySelector('.qh:popover-open'),
    hints: () => f.root.querySelector('x3ui-key-hints'),
    menu: () => f.root.querySelector('x3ui-popover.menu'),
    options: () => f.root.querySelector('x3ui-menu'),
    handle: () => f.root.querySelector('.handle'),
  };
}
const digit = n => ({code: `Digit${n}`, pc: String(n), mac: '¡™£¢∞§¶•ª'[n - 1]});
const runs = [];
const item = (name, quick, more = {}) => ({name, label: `Item ${name}`, icon: 'home', group: 'App', quick, run: v => runs.push([name, v]), ...more});
const three = () => [item('a.one', 90), item('a.two', 80), item('a.three', 70)];
beforeEach(() => { runs.length = 0; });

for (const [name, mac] of [['PC', false], ['Mac', true]]) {
  describe(`nook desktop on ${name}: default keys`, () => {
    it('is on the platform it says it is on (the spoof reached the keys driver)', async () => {
      const r = await rig({mac});
      expect(r.sp.keys.isMac).to.equal(mac);
    });

    it('registers a remappable key for every nook surface and quick.1..9, displayed for the platform', async () => {
      const r = await rig({mac});
      const ids = r.sp.keys.list().map(e => e.id);
      for (const id of ['nook.menu', 'nook.options', 'nook.find', 'nook.guide', 'nook.keys', ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `quick.${n}`)]) expect(ids, id).to.include(id);
      const disp = n => r.sp.commands.get(n).display[0];
      expect(disp('nook.menu')).to.equal(mac ? '⌥M' : 'Alt+M');
      expect(disp('nook.options')).to.equal(mac ? '⌥,' : 'Alt+,');
      expect(disp('nook.find')).to.equal(mac ? '⌘K' : 'Ctrl+K');
      expect(disp('quick.3')).to.equal(mac ? '⌥3' : 'Alt+3');
      expect(r.sp.commands.get('quick.1').listed).to.equal(false, 'quick.N stay out of the palette');
      expect(r.keymap.app).to.equal('d', 'the user\'s remaps for this app are loaded');
    });

    it('Alt+M opens the menu, Alt+, the options, ? the shortcuts editor, Mod+K the menu\'s field (no search or palette)', async () => {
      const r = await rig({mac});
      expect(r.alt('KeyM', 'm', 'µ').defaultPrevented).to.equal(true);
      expect(await until(() => r.menu()?.open)).to.equal(true);
      r.f.close();
      await until(() => !r.menu().open);
      r.alt('Comma', ',', '≤', r.doc.body);
      expect(await until(() => r.options()?.open)).to.equal(true);
      r.f.close();
      await until(() => !r.options()?.open);
      r.down({key: '?', code: 'Slash', shiftKey: true}, r.doc.body);
      expect(await until(() => r.doc.querySelector('dialog[open] x3ui-keymap-editor'))).to.not.equal(null);
      r.doc.querySelector('dialog[open]').close();
      await until(() => !r.f.suspended);
      r.down({key: 'k', code: 'KeyK', [mac ? 'metaKey' : 'ctrlKey']: true}, r.doc.body);
      expect(await until(() => r.menu()?.open)).to.equal(true);
      expect(await until(() => r.menu().contains(r.f.root.activeElement) || r.menu().querySelector('.pk').contains(r.f.root.activeElement))).to.equal(true, 'focus in the field');
    });

    it('a remap applies at once, persists, and renames the handle\'s aria-keyshortcuts', async () => {
      const r = await rig({mac});
      expect(r.handle().getAttribute('aria-keyshortcuts')).to.equal('Alt+M');
      r.keymap.remap('nook.menu', 'Alt+J');
      expect(r.handle().getAttribute('aria-keyshortcuts')).to.equal('Alt+J');
      expect(r.alt('KeyM', 'm', 'µ').defaultPrevented).to.equal(false);
      r.alt('KeyJ', 'j', '∆');
      expect(await until(() => r.menu()?.open)).to.equal(true);
      expect(localStorage.getItem('x3ui:v1:app:d:keys')).to.include('Alt+J');
    });

    it('Alt+digit runs slot N directly (no hold); an empty slot leaves the key to the browser', async () => {
      const r = await rig({mac, cmds: three()});
      const d = digit(2);
      expect(r.alt(d.code, d.pc, d.mac).defaultPrevented).to.equal(true);
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('a.two');
      const e = digit(5);
      expect(r.alt(e.code, e.pc, e.mac).defaultPrevented).to.equal(false);
    });

    it('Alt+digit on a 3+ option choice turns the row into its options, numbered; a digit picks, letting go of Alt picks nothing', async () => {
      const speed = cell(1);
      const r = await rig({mac, cmds: [
        item('p.speed', 90, {kind: 'choice', label: 'Speed', options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), value: speed, run: v => speed.setValue(v)}),
      ]});
      const one = digit(1), three_ = digit(3);
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      const opts = [...r.card().querySelectorAll('.x3f-hint span')];
      expect(opts.map(o => o.textContent)).to.deep.equal(['11x', '21.5x', '32x'], 'numbered 1..n');
      expect(opts[0].hasAttribute('data-cur')).to.equal(true, 'the current value is marked');
      expect(r.f.root.querySelector('.sr').textContent).to.include('Speed: 1 1x (current), 2 1.5x, 3 2x');
      expect(speed.getValue()).to.equal(1, 'nothing guessed');
      expect(r.alt(three_.code, three_.pc, three_.mac).defaultPrevented).to.equal(true);
      expect(await until(() => speed.getValue() === 2)).to.equal(true);
      expect(r.shown()).to.equal(false);
      expect(r.menu(), 'no menu: answered in the row').to.equal(null);
      // again, and let go of Alt without a digit: nothing changes
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.altUp().defaultPrevented).to.equal(true);
      expect(r.shown()).to.equal(false);
      await sleep(20);
      expect(speed.getValue()).to.equal(2);
    });

    it('Alt+digit on a range: a readout the arrows step (Shift ×10, Home/End); letting go of Alt sets it, Escape reverts', async () => {
      const vol = cell(50);
      const r = await rig({mac, cmds: [item('p.vol', 90, {kind: 'range', label: 'Volume', min: 0, max: 100, step: 1, value: vol, run: v => vol.setValue(v)})]});
      const one = digit(1);
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      const out = () => r.card().querySelector('.x3f-hint output').textContent;
      expect(out()).to.equal('50');
      const key = (k, more = {}) => r.down({key: k, code: k, altKey: true, ...more});
      expect(key('ArrowRight').defaultPrevented).to.equal(true);
      key('ArrowRight');
      expect(out()).to.equal('52');
      key('ArrowLeft', {shiftKey: true});
      expect(out()).to.equal('42', 'Shift: ×10');
      expect(r.f.root.querySelector('.sr').textContent).to.equal('Volume: 42');
      key('End');
      expect(out()).to.equal('100');
      key('Home');
      expect(out()).to.equal('0');
      key('ArrowRight');
      expect(vol.getValue()).to.equal(50, 'nothing set while Alt is held');
      r.altUp();
      expect(await until(() => vol.getValue() === 1)).to.equal(true);
      expect(r.shown()).to.equal(false);
      // Escape reverts
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      key('ArrowRight'); key('ArrowRight');
      key('Escape');
      expect(r.shown()).to.equal(false);
      r.altUp();
      await sleep(20);
      expect(vol.getValue()).to.equal(1);
    });

    it('keyboard only: the focused nook button, a digit, then the arrows and Enter (no Alt held)', async () => {
      const vol = cell(5);
      const r = await rig({mac, cmds: [item('p.vol', 90, {kind: 'range', label: 'Volume', min: 0, max: 10, step: 1, value: vol, run: v => vol.setValue(v)})]});
      const h = r.handle();
      h.focus();
      r.down({key: '1', code: 'Digit1'}, h);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.card().querySelector('.hd').textContent).to.include('Enter sets');
      r.down({key: 'ArrowUp', code: 'ArrowUp'}, h);
      expect(r.menu(), 'the arrow belongs to the readout, not the menu').to.equal(null);
      r.down({key: 'Enter', code: 'Enter'}, h);
      expect(await until(() => vol.getValue() === 6)).to.equal(true);
      expect(r.f.root.querySelector('.sr').textContent).to.equal('Volume: 6');
      expect(await until(() => r.card()?.dataset.kind === 'focus' && r.shown()), 'the nook still has focus: its numbered strip stays').to.equal(true);
    });

    it('a choice with more options than fit (hintMax) asks in the menu instead', async () => {
      const ch = cell(1);
      const r = await rig({mac, cmds: [item('p.ch', 90, {kind: 'choice', label: 'Chapter', options: Array.from({length: 12}, (_, i) => ({value: i + 1, label: `Chapter ${i + 1}`})), value: ch, run: v => ch.setValue(v)})]});
      const one = digit(1);
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.menu()?.open && r.menu().querySelector('.pk > div')?.shadowRoot.textContent.includes('Chapter 12'))).to.equal(true);
      expect(ch.getValue()).to.equal(1);
    });
  });

  describe(`nook desktop on ${name}: holding Alt`, () => {
    it('shows the quick items badged 1..N left to right, dimmed in place, plus the other Alt chords; release hides and prevents that keyup', async () => {
      const r = await rig({mac, cmds: [...three(), item('a.dim', 60, {disabled: 'not now'}), {name: 'app.rec', label: 'Record', keys: ['Alt+R'], run() {}}]});
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const qs = [...r.card().querySelectorAll('.q')];
      expect(qs.map(q => q.querySelector('i').textContent)).to.deep.equal(['1', '2', '3', '4']);
      const xs = qs.map(q => q.getBoundingClientRect().left);
      expect([...xs].sort((a, b) => a - b)).to.deep.equal(xs, '1 is leftmost');
      expect(qs[3].hasAttribute('data-off')).to.equal(true);
      expect(r.card().textContent).to.include('Record');
      expect(r.card().querySelector('.hd kbd').textContent).to.equal(mac ? '⌥' : 'Alt');
      expect(r.card().getAttribute('aria-hidden')).to.equal('true');
      expect(r.card().dataset.anchoredBy).to.equal('nook');
      expect(r.hints().matches(':popover-open')).to.equal(false, 'the generic list stays hidden for Alt');
      expect(r.f.root.activeElement).to.equal(null, 'no focus taken');
      expect(r.altUp().defaultPrevented).to.equal(true);
      expect(r.shown()).to.equal(false);
    });

    it('1 stays leftmost in a right-to-left page and with the handle on the left', async () => {
      const r = await rig({mac, cmds: three(), hand: 'left'});
      r.doc.documentElement.dir = 'rtl';
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const xs = [...r.card().querySelectorAll('.q')].map(q => q.getBoundingClientRect().left);
      expect(xs[0]).to.be.below(xs[2]);
      r.altUp();
    });

    it('a digit while held runs that slot and the strip closes', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const d = digit(3);
      r.alt(d.code, d.pc, d.mac);
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('a.three');
      expect(r.shown()).to.equal(false);
    });

    it('with no quick items the keymap\'s generic list shows the Alt chords instead', async () => {
      const r = await rig({mac, cmds: [{name: 'app.rec', label: 'Record', keys: ['Alt+R'], run() {}}]});
      r.altDown();
      expect(await until(() => r.hints().matches(':popover-open'))).to.equal(true);
      expect(r.shown()).to.equal(false);
      r.altUp();
    });

    it('turning the nook off mid-hold hides the strip, and the release runs nothing', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      r.f.setPref({enabled: false});
      expect(r.shown()).to.equal(false);
      const d = digit(1);
      expect(r.alt(d.code, d.pc, d.mac).defaultPrevented).to.equal(false, 'quick.N are off with the nook');
      r.altUp();
      await sleep(20);
      expect(runs).to.deep.equal([]);
    });
  });

  describe(`nook desktop on ${name}: sequences, handle, modals, lifecycle`, () => {
    it('a pending sequence shows its candidates beside the nook and waits for the next key (review D9)', async () => {
      const r = await rig({mac, cmds: [{name: 'go.deck', label: 'Go to deck', keys: ['G D'], run: () => runs.push(['go.deck'])}]});
      expect(r.sp.keys.configure().sequenceTimeout).to.equal(Infinity);
      r.down({key: 'g', code: 'KeyG'}, r.doc.body);
      expect(await until(() => r.hints().matches(':popover-open'))).to.equal(true);
      expect(r.hints().dataset.anchoredBy).to.equal('nook');
      expect(r.hints().shadowRoot.textContent).to.include('Go to deck');
      await sleep(1700); // longer than the 1.5 s default timeout: a slow typist
      r.down({key: 'd', code: 'KeyD'}, r.doc.body);
      expect(runs).to.deep.equal([['go.deck']]);
      expect(await until(() => !r.hints().matches(':popover-open'))).to.equal(true);
    }).timeout(6000);

    it('the handle: keyboard focus shows the badged strip, a digit picks, ArrowUp opens the menu, the tooltip goes beside it', async () => {
      const r = await rig({mac, cmds: three()});
      const h = r.handle();
      r.down({key: 'Tab', code: 'Tab'}, r.doc.body);
      h.focus({focusVisible: true});
      expect(h.matches(':focus-visible')).to.equal(true);
      expect(await until(r.shown)).to.equal(true);
      expect(r.card().dataset.kind).to.equal('focus');
      expect(h.dataset.tipPlacement).to.equal('left', 'right hand: the tooltip goes toward the page');
      expect(r.down({key: '2', code: 'Digit2'}, h).defaultPrevented).to.equal(true);
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('a.two');
      r.down({key: 'ArrowUp', code: 'ArrowUp'}, h);
      expect(await until(() => r.menu()?.open)).to.equal(true);
      expect(r.shown()).to.equal(false, 'focus moved into the menu');
    });

    it('suspended under an app modal: no nook keys, no hold strip; nook.enabled stays reachable', async () => {
      const r = await rig({mac, cmds: three(), body: '<dialog id="dlg"><button>OK</button></dialog>'});
      r.doc.getElementById('dlg').showModal();
      expect(await until(() => r.f.suspended)).to.equal(true);
      expect(r.alt('KeyM', 'm', 'µ').defaultPrevented).to.equal(false);
      const d = digit(1);
      expect(r.alt(d.code, d.pc, d.mac).defaultPrevented).to.equal(false);
      r.altDown();
      await sleep(120);
      expect(r.shown()).to.equal(false);
      r.altUp();
      expect(runs).to.deep.equal([]);
      expect(r.sp.commands.get('nook.enabled').enabled).to.equal(true);
    });

    it('in a modal with a nook scope, Alt+digit and the handle\'s strip work inside it', async () => {
      const r = await rig({mac, cmds: three(), body: '<dialog id="rd"><p>Reader</p></dialog>'});
      const dlg = r.doc.getElementById('rd');
      r.nook.scope('reader', [item('r.close', 1, {label: 'Close reader', run: () => { runs.push(['r.close']); }})], {layer: dlg});
      dlg.showModal();
      expect(await until(() => r.f.scoped)).to.equal(true);
      r.down({key: 'Tab', code: 'Tab'}, r.doc.body);
      r.handle().focus({focusVisible: true});
      expect(await until(r.shown)).to.equal(true);
      expect(dlg.contains(r.card().getRootNode().host)).to.equal(true, 'the strip lives in the modal');
      expect([...r.card().querySelectorAll('.q')].map(q => q.dataset.name)).to.deep.equal(['r.close']);
      r.handle().blur();
      const d = digit(1);
      r.alt(d.code, d.pc, d.mac, r.doc.body);
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('r.close');
    });

    it('in a modal with a nook scope, holding Alt shows that scope\'s quick items (keymap holdOverLayers opt-in); a plain modal still shows nothing', async () => {
      const r = await rig({mac, cmds: three(), body: '<dialog id="rd"><p>Reader</p></dialog>'});
      const dlg = r.doc.getElementById('rd');
      const off = r.nook.scope('reader', [item('r.size', 2), item('r.close', 1)], {layer: dlg});
      dlg.showModal();
      expect(await until(() => r.f.scoped)).to.equal(true);
      r.altDown(dlg);
      expect(await until(r.shown)).to.equal(true);
      expect([...r.card().querySelectorAll('.q')].map(q => q.dataset.name)).to.deep.equal(['r.size', 'r.close']);
      r.altUp();
      off();
      expect(await until(() => r.f.suspended)).to.equal(true, 'no scope: an ordinary modal');
      r.altDown(dlg);
      await sleep(120);
      expect(r.shown()).to.equal(false);
      r.altUp();
    });

    it('the person\'s hold-hints switch (nook options) turns the hold strip off and on', async () => {
      const r = await rig({mac, cmds: three()});
      r.f.setPref({holdHints: false});
      expect(r.keymap.configure().holdHints).to.equal(false);
      r.altDown();
      await sleep(120);
      expect(r.shown()).to.equal(false);
      r.altUp();
      r.f.setPref({holdHints: true});
      expect(r.keymap.configure().holdHints).to.equal(true);
      r.alt('Comma', ',', '≤', r.doc.body);
      expect(await until(() => r.options()?.open)).to.equal(true);
      const sw = [...r.options().querySelectorAll(':scope > button')].find(b => b.textContent.trim() === 'Hints while holding a key');
      expect(sw.getAttribute('aria-checked')).to.equal('true');
      sw.click();
      expect(r.f.prefs.holdHints).to.equal(false);
    });

    it('off: no keys, no hints; disconnect removes every command it added and restores the sequence timeout', async () => {
      const r = await rig({mac, cmds: three()});
      r.f.setPref({enabled: false});
      expect(await until(() => !r.hints())).to.equal(true);
      expect(r.sp.keys.configure().sequenceTimeout).to.equal(1500);
      const d = digit(1);
      expect(r.alt(d.code, d.pc, d.mac).defaultPrevented).to.equal(false);
      r.f.setPref({enabled: true});
      expect(await until(() => r.hints())).to.equal(true);
      r.f.remove();
      for (const n of ['nook.find', 'nook.guide', 'nook.keys', 'quick.1', 'quick.9']) expect(r.sp.commands.has(n), n).to.equal(false);
      expect(r.sp.keys.configure().sequenceTimeout).to.equal(1500);
      expect(r.sp.keys.list().some(e => e.id === 'nook.menu' && e.keys.length)).to.equal(false);
    });
  });

  describe(`nook review regressions on ${name} (D1-D10)`, () => {
    it('D1: Alt+Shift (the Windows layout switch) never shows the strip', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      r.down({key: 'Shift', code: 'ShiftLeft', altKey: true, shiftKey: true});
      await sleep(120);
      expect(r.shown()).to.equal(false);
      expect(r.up({key: 'Shift', code: 'ShiftLeft', altKey: true}).defaultPrevented).to.equal(false);
      expect(r.altUp().defaultPrevented).to.equal(false);
    });

    it('D2: Option-click and Alt-drag preparation never show the strip', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      r.pointer('pointerdown');
      await sleep(120);
      expect(r.shown()).to.equal(false);
      r.pointer('pointerup');
      r.altUp();
    });

    it('D3: VoiceOver keys pressed Option first (then Control) never show the strip', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      r.down({key: 'Control', code: 'ControlLeft', altKey: true, ctrlKey: true});
      await sleep(120);
      expect(r.shown()).to.equal(false);
      r.up({key: 'Control', code: 'ControlLeft', altKey: true});
      r.altUp();
    });

    it(`D4: AZERTY ${mac ? '⌥ + the key labelled "," is ⌥, (options), not the menu' : 'Alt + the key labelled M opens the menu'}`, async () => {
      const r = await rig({mac, layout: AZERTY});
      if (mac) {
        r.down({key: '∞', code: 'KeyM', altKey: true}, r.doc.body);
        expect(await until(() => r.options()?.open)).to.equal(true);
        expect(r.menu()?.open ?? false).to.equal(false);
      } else {
        r.down({key: 'm', code: 'Semicolon', altKey: true}, r.doc.body);
        expect(await until(() => r.menu()?.open)).to.equal(true);
      }
    });

    it('D5: typing in a shadow-DOM field never fires single-key nook shortcuts', async () => {
      const r = await rig({mac});
      const host = r.doc.getElementById('host');
      host.attachShadow({mode: 'open'}).innerHTML = '<textarea></textarea>';
      const ta = host.shadowRoot.querySelector('textarea');
      ta.focus();
      expect(r.down({key: '?', code: 'Slash', shiftKey: true}, ta).defaultPrevented).to.equal(false);
      await sleep(60);
      expect(r.doc.querySelector('dialog[open]')).to.equal(null);
    });

    it('D6: Space on a focused app button belongs to the button, not a nook item bound to Space', async () => {
      const r = await rig({mac, cmds: [item('study.reveal', 99, {keys: ['Space']})]});
      const btn = r.doc.getElementById('btn');
      btn.focus();
      expect(r.down({key: ' ', code: 'Space'}, btn).defaultPrevented).to.equal(false);
      expect(runs).to.deep.equal([]);
      btn.blur();
      r.down({key: ' ', code: 'Space'}, r.doc.body);
      expect(await until(() => runs.length)).to.equal(true);
    });

    it('D7/D8: Find goes to search when loaded (its top-hit and paint rules are tested in search.test.js)', async () => {
      const r = await rig({mac});
      const searchKeys = () => r.sp.keys.list().filter(e => e.keys.includes('Mod+K')).map(e => e.id);
      expect(searchKeys()).to.include('nook.find');
      expect(r.sp.keys.list().find(e => e.id === 'nook.find').priority).to.be.below(-10, 'below the palette and search');
    });

    it('D9: (see the sequence test above) no timeout while the overlay can show', async () => {
      const r = await rig({mac});
      expect(r.sp.keys.configure().sequenceTimeout).to.equal(Infinity);
    });

    it('D10: slot N keeps its meaning while an item\'s `when` flips (dimmed in place, says why)', async () => {
      const selected = cell(false);
      const r = await rig({mac, cmds: [item('app.new', 90), item('card.edit', 80, {when: selected, whenLabel: 'A card is selected', unavailable: 'select a card'}), item('app.study', 70)]});
      const three_ = digit(3), two = digit(2);
      r.alt(three_.code, three_.pc, three_.mac);
      expect(await until(() => runs.length === 1)).to.equal(true);
      selected.setValue(true);
      await sleep(10);
      r.alt(three_.code, three_.pc, three_.mac);
      expect(await until(() => runs.length === 2)).to.equal(true);
      expect(runs.map(x => x[0])).to.deep.equal(['app.study', 'app.study']);
      selected.setValue(false);
      await sleep(10);
      r.alt(two.code, two.pc, two.mac);
      await sleep(60);
      expect(runs.length).to.equal(2, 'the unavailable slot runs nothing');
    });
  });
}

for (const [name, mac] of [['PC', false], ['Mac', true]]) {
  describe(`nook desktop trial round 1 (P5.35) on ${name}`, () => {
    it('ND-03: turning off "Hints while holding a key" turns off the sequence hints too (and on brings them back)', async () => {
      const r = await rig({mac, cmds: [{name: 'go.deck', label: 'Go to deck', keys: ['G D'], run: () => runs.push(['go.deck'])}]});
      expect(r.hints(), 'on: mounted').to.not.equal(null);
      r.f.setPref({holdHints: false});
      expect(await until(() => r.hints() === null)).to.equal(true);
      r.down({key: 'g', code: 'KeyG'}, r.doc.body);
      await sleep(700);
      expect(r.f.root.querySelector('x3ui-key-hints'), 'no sequence hints').to.equal(null);
      expect(r.sp.keys.configure().sequenceTimeout, 'the sequence is back on the ordinary timeout: nothing waits for a hint').to.equal(1500);
      r.down({key: 'Escape', code: 'Escape'}, r.doc.body);
      r.f.setPref({holdHints: true});
      expect(await until(() => r.hints() !== null)).to.equal(true);
      r.down({key: 'g', code: 'KeyG'}, r.doc.body);
      expect(await until(() => r.hints().matches(':popover-open'))).to.equal(true);
    }).timeout(6000);

    it('ND-01: the shortcut editor lists quick.1..N (the occupied slots) and finds them by "quick"', async () => {
      const r = await rig({mac, cmds: three()});
      r.down({key: '?', code: 'Slash', shiftKey: true}, r.doc.body);
      const ed = await (async () => { await until(() => r.doc.querySelector('dialog[open] x3ui-keymap-editor')); return r.doc.querySelector('dialog[open] x3ui-keymap-editor'); })();
      expect(ed).to.not.equal(null);
      const text = () => (ed.shadowRoot ?? ed).textContent;
      expect(await until(() => text().includes('Quick item 1'))).to.equal(true);
      for (const n of [1, 2, 3]) expect(text(), `Quick item ${n}`).to.include(`Quick item ${n}`);
      expect(text(), 'an empty slot has nothing to remap').to.not.include('Quick item 4');
      const find = (ed.shadowRoot ?? ed).querySelector('input[type=search]');
      find.value = 'quick';
      find.dispatchEvent(new r.win.Event('input', {bubbles: true}));
      await sleep(50);
      expect(text()).to.include('Quick item 2');
      r.doc.querySelector('dialog[open]').close();
    });

    it('ND-06: leaving a range readout (Enter or Escape) keeps the focused nook\'s numbered strip', async () => {
      const vol = cell(5);
      const r = await rig({mac, cmds: [item('p.vol', 90, {kind: 'range', label: 'Volume', min: 0, max: 10, step: 1, value: vol, run: v => vol.setValue(v)})]});
      const h = r.handle();
      h.focus();
      r.down({key: '1', code: 'Digit1'}, h);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      r.down({key: 'Escape', code: 'Escape'}, h);
      expect(await until(() => r.card()?.dataset.kind === 'focus' && r.shown()), 'the strip is back after Escape').to.equal(true);
      expect(vol.getValue()).to.equal(5);
      h.blur();
      expect(await until(() => !r.shown()), 'and goes when focus leaves').to.equal(true);
    });

    it('the hold row\'s digits are 12 px in the label colour (not the faintest text)', async () => {
      const r = await rig({mac, cmds: three()});
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const i = r.card().querySelector('.q i'), span = r.card().querySelector('.q span');
      expect(getComputedStyle(i).fontSize).to.equal('12px');
      expect(getComputedStyle(i).color).to.equal(getComputedStyle(span).color);
      r.altUp();
    });

    it('a hold-Alt choice row says which option is current', async () => {
      const speed = cell(1);
      const r = await rig({mac, cmds: [item('p.speed', 90, {kind: 'choice', label: 'Speed', options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), value: speed, run: v => speed.setValue(v)})]});
      const one = digit(1);
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.f.root.querySelector('.sr').textContent).to.include('1 1x (current), 2 1.5x, 3 2x');
      r.down({key: 'Escape', code: 'Escape'});
    });
  });

  describe(`nook desktop trial round 2 (P5.37) on ${name}`, () => {
    it('ND2-K4: "Hints while holding a key" is a checkbox item; only Side and Button hold radio items', async () => {
      const r = await rig({mac, cmds: three()});
      await r.f.open('options');
      const m = r.options();
      expect(await until(() => m.open)).to.equal(true);
      const hints = [...m.querySelectorAll(':scope > button')].find(b => b.textContent.includes('Hints while holding a key'));
      expect(hints.getAttribute('role')).to.equal('menuitemcheckbox');
      expect(hints.getAttribute('aria-checked')).to.equal('true');
      for (const sub of m.querySelectorAll(':scope > x3ui-menu')) {
        for (const b of sub.querySelectorAll(':scope > [aria-checked]')) expect(b.getAttribute('role'), b.textContent).to.equal('menuitemradio');
      }
    });

    it('ND2-K3: a range opened from the focused nook (no Alt) has no Alt badge; opened with Alt held it has one', async () => {
      const vol = cell(5);
      const r = await rig({mac, cmds: [item('p.vol', 90, {kind: 'range', label: 'Volume', min: 0, max: 10, step: 1, value: vol, run: v => vol.setValue(v)})]});
      const h = r.handle();
      h.focus();
      r.down({key: '1', code: 'Digit1'}, h);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.card().querySelector('.hd kbd'), 'no modifier chip').to.equal(null);
      r.down({key: 'Escape', code: 'Escape'}, h);
      await until(() => r.card()?.dataset.kind === 'focus');
      h.blur();
      await until(() => !r.shown());
      const one = digit(1);
      r.alt(one.code, one.pc, one.mac);
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.card().querySelector('.hd kbd'), 'the chip is there when Alt is held').to.not.equal(null);
      r.down({key: 'Escape', code: 'Escape'});
    });

    it('ND2-K2: the nook\'s tooltip does not show over the focused nook\'s strip', async () => {
      const r = await rig({mac, cmds: three()});
      const h = r.handle();
      h.focus();
      expect(await until(() => r.card()?.dataset.kind === 'focus' && r.shown())).to.equal(true);
      await sleep(600); // the tooltip's keyboard-focus delay is 250 ms
      expect([...r.doc.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open')), 'no tooltip on the strip').to.equal(false);
      h.blur();
    });

    it('ND2-K1: after quick.1 is remapped the hold row labels slot 1 with its new key, and its digit label returns with the default', async () => {
      const r = await rig({mac, cmds: three()});
      const labels = () => [...r.card().querySelectorAll('.q i')].map(i => i.textContent);
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      expect(labels()).to.deep.equal(['1', '2', '3']);
      r.altUp();
      await until(() => !r.shown());
      r.sp.keys.remap('quick.1', 'Ctrl+9');
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const [one, two] = labels();
      expect(one, 'the key it has now').to.equal(mac ? '⌃9' : 'Ctrl+9');
      expect(two).to.equal('2');
      r.altUp();
      await until(() => !r.shown());
      r.sp.keys.remap('quick.1', null);
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      expect(labels()[0]).to.equal('1');
      r.altUp();
    });

    it('ND2-P2: in a narrow window (a sheet) hovering Side and Button opens no sub-sheet; a press does', async () => {
      const r = await rig({mac, cmds: three()});
      r.win.frameElement.style.width = '400px';
      await sleep(80);
      await r.f.open('options');
      const m = r.options();
      expect(await until(() => m.open)).to.equal(true);
      expect(m.presentation).to.equal('sheet');
      const row = label => [...m.querySelectorAll(':scope > button')].find(b => b.textContent.trim() === label);
      for (const label of ['Side', 'Button']) {
        const b = row(label);
        b.dispatchEvent(new r.win.PointerEvent('pointermove', {bubbles: true, composed: true, pointerType: 'mouse', movementX: 3, movementY: 3}));
        b.dispatchEvent(new r.win.PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse', movementX: 3, movementY: 3}));
      }
      await sleep(500);
      expect(m.querySelectorAll(':scope > x3ui-menu:popover-open').length, 'nothing opened by the pointer travelling past').to.equal(0);
      row('Button').click();
      expect(await until(() => m.querySelectorAll(':scope > x3ui-menu:popover-open').length === 1), 'a press opens it').to.equal(true);
      m.hide();
    });
  });

  describe(`nook desktop trial round 3 (P5.38) on ${name}`, () => {
    it('ND2-K2: a mouse hover on the focused nook shows no tooltip over its strip', async () => {
      const r = await rig({mac, cmds: three()});
      Object.assign(r.win.frameElement.style, {width: '600px', height: '460px'}); // the handle is within the page's viewport
      await sleep(100);
      const at = () => { const b = r.handle().getBoundingClientRect(), fb = r.win.frameElement.getBoundingClientRect(); return {x: fb.left + b.left + b.width / 2, y: fb.top + b.top + b.height / 2}; };
      const tip = () => [...r.doc.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open'));
      await executeServerCommand('mouse', {type: 'move', ...at()});
      expect(await until(tip), 'control: a hover on the bare nook names it').to.equal(true);
      await executeServerCommand('mouse', {type: 'move', x: 590, y: 5});
      expect(await until(() => !tip())).to.equal(true);
      const h = r.handle();
      h.focus();
      expect(await until(() => r.card()?.dataset.kind === 'focus' && r.shown())).to.equal(true);
      await sleep(0);
      await executeServerCommand('mouse', {type: 'move', ...at()});
      await sleep(900); // the tooltip's hover delay is 550 ms
      expect([...r.doc.querySelectorAll('x3ui-tooltip')].some(t => t.matches(':popover-open')), 'no tooltip on the strip').to.equal(false);
      h.blur();
      await executeServerCommand('mouse', {type: 'move', x: 890, y: 5});
    });
  });
}

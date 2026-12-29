// Nook's keyboard layer (P3.3, nook/desktop.js): default keys for every nook surface, quick.1..9 on
// Alt+digit, the Alt-hold badged strip over the keymap driver's hold controller, the sequence overlay beside the
// nook, the handle's keyboard affordances, and the nook review's desktop bugs D1-D10 as regressions.
// Every test runs on a spoofed PC and a spoofed Mac: a fresh iframe whose navigator says the platform
// (and a fixed keyboard layout map), so its own ui.bindings detects it. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {cell} from '../../src/internal/cells.js';
import {expectAimed} from './callout-helpers.js';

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
    doc?.querySelector('x3-nook-frame')?.remove();
    for (const d of drivers.get(fr) ?? []) d.dispose();
    drivers.delete(fr);
    doc && install(doc).dispose();
    await sleep(20);
    fr.remove();
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('nook:') || k.startsWith('x3:')) localStorage.removeItem(k);
});

/** A spoofed-platform document with a nook frame (on) and `cmds` registered; resolves once the keyboard layer is attached. */
async function rig({mac = false, layout = US, cmds = [], prefs = [], hand, body = '', optional = true} = {}) {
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
  const ui = install(doc), keymap = installKeymap(ui), nook = installNook(ui, {keymap, hint: 'auto'});
  drivers.set(fr, [nook, keymap]);
  ui.commands.register(cmds);
  ui.prefs.define(prefs);
  doc.body.innerHTML = `<x3-nook-frame app="d"${optional ? ' default="on"' : ' always'}${hand ? ` hand="${hand}"` : ''}><main><button id="btn">A button</button>
    <input id="field"><div id="host"></div>${body}</main></x3-nook-frame>`;
  const f = doc.querySelector('x3-nook-frame');
  await f.setPref({handle: 'large'}); // presses on the large circle (nook-handle.test.js: the dot)
  expect(await until(() => f.root.querySelector('x3-key-hints') && ui.commands.get('quick.1')), 'keyboard layer attached').to.equal(true);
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
    win, doc, ui, keymap, nook, f, mac, down, up,
    pointer: type => doc.dispatchEvent(new win.PointerEvent(type, {bubbles: true, composed: true, clientX: 10, clientY: 10})),
    /** Alt + a key, the way the platform reports it (Option mangles e.key on Mac). */
    alt: (code, pc, macKey, target) => down({key: mac ? macKey : pc, code, altKey: true}, target),
    altDown: target => down(ALT, target), altUp: () => up({...ALT, altKey: false}),
    card: () => f.root.querySelector('.qh'),
    shown: () => !!f.root.querySelector('.qh:popover-open'),
    hints: () => f.root.querySelector('x3-key-hints'),
    menu: () => f.root.querySelector('x3-popover.menu'),
    options: () => f.root.querySelector('x3-menu'),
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
    it('is on the platform it says it is on (the spoof reached ui.bindings)', async () => {
      const r = await rig({mac});
      expect(r.ui.bindings.isMac).to.equal(mac);
    });

    it('registers a remappable key for every nook surface and quick.1..9, displayed for the platform', async () => {
      const r = await rig({mac});
      const ids = r.ui.bindings.list().map(e => e.id);
      for (const id of ['nook.menu', 'nook.options', 'nook.find', 'nook.keys', ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `quick.${n}`)]) expect(ids, id).to.include(id);
      const disp = n => r.ui.commands.get(n).display[0];
      expect(disp('nook.menu')).to.equal(mac ? '⌥M' : 'Alt+M');
      expect(disp('nook.options')).to.equal(mac ? '⌥,' : 'Alt+,');
      expect(disp('nook.find')).to.equal(mac ? '⌘K' : 'Ctrl+K');
      expect(disp('quick.3')).to.equal(mac ? '⌥3' : 'Alt+3');
      expect(r.ui.commands.get('quick.1').listed).to.equal(false, 'quick.N stay out of the palette');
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
      expect(await until(() => r.doc.querySelector('dialog[open] x3-keymap-editor'))).to.not.equal(null);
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
      expect(localStorage.getItem('x3:v1:app:d:keys')).to.include('Alt+J');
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

    it('Alt+digit on a command with a 3+ option choice param turns the row into its options, numbered (from the param\'s default); a digit dispatches the payload, letting go of Alt picks nothing', async () => {
      const speed = cell(1), got = [];
      const r = await rig({mac, cmds: [
        item('p.speed', 90, {label: 'Speed', params: [{id: 'rate', label: 'Speed', type: 'choice', options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), default: speed}], run: p => { got.push(p); speed.setValue(p.rate); }}),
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
      expect(got, 'the payload: one value per param').to.deep.equal([{rate: 2}]);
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

    it('Alt+digit on a range preference: a readout the arrows step (Shift ×10, Home/End); letting go of Alt sets it, Escape reverts', async () => {
      const r = await rig({mac, prefs: [{id: 'p.vol', label: 'Volume', icon: 'volume', quick: 90, type: 'range', min: 0, max: 100, step: 1, default: 50}]});
      const vol = r.ui.prefs.cell('p.vol');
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

    it('keyboard only: Alt+arrow opens the row, Enter on a command\'s range param asks in the row from its default (a cell), arrows step it, Enter dispatches (no Alt held)', async () => {
      const vol = cell(5);
      const r = await rig({mac, cmds: [item('p.vol', 90, {label: 'Volume', params: [{id: 'v', label: 'Volume', type: 'range', min: 0, max: 10, step: 1, default: vol}], run: p => vol.setValue(p.v)})]});
      r.down({key: 'ArrowRight', code: 'ArrowRight', altKey: true});
      expect(await until(() => r.f.root.querySelector('.kn [role=menuitem]'))).to.not.equal(null);
      r.down({key: 'Enter', code: 'Enter'});
      expect(await until(() => r.card()?.dataset.kind === 'hint' && r.shown())).to.equal(true);
      expect(r.card().querySelector('.hd').textContent).to.include('Enter sets');
      r.down({key: 'ArrowUp', code: 'ArrowUp'});
      expect(r.menu(), 'the arrow belongs to the readout, not the menu').to.equal(null);
      r.down({key: 'Enter', code: 'Enter'});
      expect(await until(() => vol.getValue() === 6)).to.equal(true);
      expect(r.f.root.querySelector('.sr').textContent).to.equal('Volume: 6');
    });

    it('a choice with more options than fit (hintMax) asks in the menu instead', async () => {
      const ch = cell(1);
      const r = await rig({mac, cmds: [item('p.ch', 90, {label: 'Chapter', params: [{id: 'n', label: 'Chapter', type: 'choice', options: Array.from({length: 12}, (_, i) => ({value: i + 1, label: `Chapter ${i + 1}`})), default: ch}], run: p => ch.setValue(p.n)})]});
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

    it('1 is leftmost in a left-to-right page and rightmost in a right-to-left one (the hold panel mirrors like the menu and the lists), with the handle on either side', async () => {
      for (const hand of ['left', 'right']) {
        const r = await rig({mac, cmds: three(), hand});
        r.doc.documentElement.dir = 'ltr';
        r.altDown();
        expect(await until(r.shown)).to.equal(true);
        const row = () => [...r.card().querySelectorAll('.q')].map(q => q.getBoundingClientRect().left);
        let xs = row();
        expect(xs[0], `${hand}: LTR, slot 1 at the start`).to.be.below(xs[2]);
        r.altUp();
        await until(() => !r.shown());
        r.doc.documentElement.dir = 'rtl';
        r.altDown();
        expect(await until(r.shown)).to.equal(true);
        xs = row();
        expect(xs[0], `${hand}: RTL, slot 1 at the start (the right)`).to.be.above(xs[2]);
        r.altUp();
      }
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
      expect(r.ui.bindings.configure().sequenceTimeout).to.equal(Infinity);
      r.down({key: 'g', code: 'KeyG'}, r.doc.body);
      expect(await until(() => r.hints().matches(':popover-open'))).to.equal(true);
      expect(r.hints().dataset.anchoredBy).to.equal('nook');
      expect(r.hints().shadowRoot.textContent).to.include('Go to deck');
      await sleep(1700); // longer than the 1.5 s default timeout: a slow typist
      r.down({key: 'd', code: 'KeyD'}, r.doc.body);
      expect(runs).to.deep.equal([['go.deck']]);
      expect(await until(() => !r.hints().matches(':popover-open'))).to.equal(true);
    }).timeout(6000);

    it('suspended under an app modal: no nook keys, no hold strip; nook.toggle stays reachable', async () => {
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
      expect(r.ui.commands.get('nook.toggle').enabled).to.equal(true);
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
      expect(r.ui.bindings.configure().sequenceTimeout).to.equal(1500);
      const d = digit(1);
      expect(r.alt(d.code, d.pc, d.mac).defaultPrevented).to.equal(false);
      r.f.setPref({enabled: true});
      expect(await until(() => r.hints())).to.equal(true);
      r.f.remove();
      for (const n of ['nook.find', 'nook.keys', 'quick.1', 'quick.9']) expect(r.ui.commands.has(n), n).to.equal(false);
      expect(r.ui.bindings.configure().sequenceTimeout).to.equal(1500);
      expect(r.ui.bindings.list().some(e => e.id === 'nook.menu' && e.keys.length)).to.equal(false);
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
      const searchKeys = () => r.ui.bindings.list().filter(e => e.keys.includes('Mod+K')).map(e => e.id);
      expect(searchKeys()).to.include('nook.find');
      expect(r.ui.bindings.list().find(e => e.id === 'nook.find').priority).to.be.below(-10, 'below the palette and search');
    });

    it('D9: (see the sequence test above) no timeout while the overlay can show', async () => {
      const r = await rig({mac});
      expect(r.ui.bindings.configure().sequenceTimeout).to.equal(Infinity);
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
      expect(r.f.root.querySelector('x3-key-hints'), 'no sequence hints').to.equal(null);
      expect(r.ui.bindings.configure().sequenceTimeout, 'the sequence is back on the ordinary timeout: nothing waits for a hint').to.equal(1500);
      r.down({key: 'Escape', code: 'Escape'}, r.doc.body);
      r.f.setPref({holdHints: true});
      expect(await until(() => r.hints() !== null)).to.equal(true);
      r.down({key: 'g', code: 'KeyG'}, r.doc.body);
      expect(await until(() => r.hints().matches(':popover-open'))).to.equal(true);
    }).timeout(6000);

    it('ND-01: the shortcut editor lists quick.1..N (the occupied slots) and finds them by "quick"', async () => {
      const r = await rig({mac, cmds: three()});
      r.down({key: '?', code: 'Slash', shiftKey: true}, r.doc.body);
      const ed = await (async () => { await until(() => r.doc.querySelector('dialog[open] x3-keymap-editor')); return r.doc.querySelector('dialog[open] x3-keymap-editor'); })();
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
      const r = await rig({mac, prefs: [{id: 'p.speed', label: 'Speed', icon: 'speed', quick: 90, type: 'choice', options: [1, 1.5, 2].map(v => ({value: v, label: `${v}x`})), default: 1}]});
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
      for (const sub of m.querySelectorAll(':scope > x3-menu')) {
        for (const b of sub.querySelectorAll(':scope > [aria-checked]')) expect(b.getAttribute('role'), b.textContent).to.equal('menuitemradio');
      }
    });


    it('ND2-K1: after quick.1 is remapped the hold row labels slot 1 with its new key, and its digit label returns with the default', async () => {
      const r = await rig({mac, cmds: three()});
      const labels = () => [...r.card().querySelectorAll('.q i')].map(i => i.textContent);
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      expect(labels()).to.deep.equal(['1', '2', '3']);
      r.altUp();
      await until(() => !r.shown());
      r.ui.bindings.remap('quick.1', 'Ctrl+9');
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      const [one, two] = labels();
      expect(one, 'the key it has now').to.equal(mac ? '⌃9' : 'Ctrl+9');
      expect(two).to.equal('2');
      r.altUp();
      await until(() => !r.shown());
      r.ui.bindings.remap('quick.1', null);
      r.altDown();
      expect(await until(r.shown)).to.equal(true);
      expect(labels()[0]).to.equal('1');
      r.altUp();
    });

 });

  describe(`nook desktop trial round 3 (P5.38) on ${name}`, () => {

  });
}

// P5.52: arrows instead of swipes (nook/lists.js), and the mouse drag that moves the nook.
const grouped = () => [
  item('p.play', 90, {label: 'Play', group: 'Playback', icon: 'play'}), item('p.skip', 80, {label: 'Skip', group: 'Playback', icon: 'forward', disabled: 'nothing queued'}),
  item('p.loud', undefined, {label: 'Loud', group: 'Alerts', icon: 'bell'}),
];
// Bell is a toggle preference in the nook (`quick` with a context that does not hold here: a tile, not a slot)
const bell = () => [{id: 'p.bell', label: 'Bell', group: 'Alerts', icon: 'bell', type: 'toggle', default: false, quick: {rank: 1, when: cell(false)}}];
for (const [name, mac] of [['PC', false], ['Mac', true]]) {
  describe(`nook desktop keys on ${name} (P5.52)`, () => {
    const key = (r, k, init = {}) => r.down({key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, ...init});
    const list = r => r.f.root.querySelector('.kn');
    const rows = r => [...r.f.root.querySelectorAll('.kn [role^=menuitem]')];
    const open = async (r, k) => { key(r, k, {altKey: true}); expect(await until(() => list(r)?.matches(':popover-open') && rows(r).length), `${k} opens a list`).to.equal(true); };
    const cur = r => r.f.root.querySelector('.kn [data-cur]')?.textContent;
    const alt2 = r => key(r, '2', {altKey: true, code: 'Digit2'});

    it('Alt+Right / Alt+Left: the quick row, numbered; arrows move, Enter runs, focus returns', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowRight');
      expect(rows(r).map(x => `${x.getAttribute('aria-posinset')}/${x.getAttribute('aria-setsize')}`)).to.deep.equal(['1/3', '2/3', '3/3']); // two items, then Groups
      expect(r.f.root.querySelector('.kn [role=menu]').getAttribute('aria-label')).to.equal('Quick items');
      expect(r.f.root.activeElement?.getAttribute('role'), 'the list has focus').to.equal('menu');
      key(r, 'ArrowRight');
      expect(cur(r)).to.contain('Skip');
      key(r, 'ArrowLeft');
      expect(cur(r)).to.contain('Play');
      key(r, 'Enter');
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('p.play');
      expect(list(r), 'closed').to.equal(null);
    });

    for (const [name, init] of [['Enter', {key: 'Enter', code: 'Enter'}], ['Space', {key: ' ', code: 'Space'}], ['Option+Space on a Mac', {key: '\u00a0', code: 'Space'}]]) {
      it(`with Alt still held from the arrows, ${name} opens the group and runs the item; its repeats do nothing`, async () => {
        const r = await rig({mac, cmds: grouped()});
        await open(r, 'ArrowDown');
        key(r, 'ArrowDown', {altKey: true});
        expect(cur(r)).to.contain('Alerts');
        key(r, init.key, {altKey: true, code: init.code});
        expect(await until(() => rows(r)[0]?.textContent.includes('Loud')), 'the group opened').to.equal(true);
        key(r, init.key, {altKey: true, code: init.code, repeat: true});
        await sleep(60);
        expect(runs, 'the held key does not run its first item').to.have.length(0);
        key(r, 'Backspace', {altKey: true});
        expect(cur(r), 'back on the group').to.contain('Alerts');
        key(r, init.key, {altKey: true, code: init.code});
        key(r, init.key, {altKey: true, code: init.code});
        expect(await until(() => runs.length)).to.equal(true);
        expect(runs[0][0]).to.equal('p.loud');
        expect(list(r), 'closed').to.equal(null);
      });
    }

    it('the quick items end in Groups: Enter, or up or down on it, opens the groups, and Back returns to it', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowRight');
      expect(rows(r).at(-1).textContent).to.contain('Groups');
      key(r, '3', {code: 'Digit3'});
      expect(rows(r)[0].textContent, 'it has no number').to.contain('Play');
      key(r, 'ArrowLeft'); // wraps to the end
      expect(cur(r)).to.contain('Groups');
      for (const k of ['Enter', 'ArrowUp']) {
        key(r, k);
        expect(await until(() => rows(r)[0]?.textContent.includes('Playback')), k).to.equal(true);
        expect(r.f.root.querySelector('.kn .bk').hidden, 'a visible Back').to.equal(false);
        key(r, 'Backspace');
        expect(await until(() => cur(r)?.includes('Groups')), 'back on it').to.equal(true);
      }
      key(r, 'Escape');
      expect(await until(() => !list(r))).to.equal(true);
    });

    it('Alt+Down: the groups with icons; Alt+digit opens one, whose items are numbered again; Alt+digit runs an item', async () => {
      const r = await rig({mac, cmds: grouped(), prefs: bell()});
      r.doc.getElementById('btn').focus();
      await open(r, 'ArrowDown');
      const labels = () => rows(r).map(x => x.querySelector('span').textContent);
      expect(labels()).to.deep.equal(['Playback', 'Alerts']);
      expect(r.f.root.querySelector('.kn x3-icon'), 'rows carry icons').to.not.equal(null);
      expect(r.f.root.activeElement?.getAttribute('role'), 'the list has focus').to.equal('menu');
      alt2(r);
      expect(await until(() => labels().join() === 'Loud,Bell')).to.equal(true);
      expect(rows(r)[1].getAttribute('role'), 'a toggle preference').to.equal('menuitemcheckbox');
      expect(rows(r)[1].getAttribute('aria-checked')).to.equal('false');
      key(r, '1', {altKey: true, code: 'Digit1'});
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('p.loud');
      expect(r.doc.activeElement.id, 'focus is back').to.equal('btn');
    });

    it('the arrow toward the app expands a group; plain arrows never go back; Backspace goes back, then closes; Escape closes', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowUp');
      key(r, 'ArrowDown');
      expect(cur(r)).to.contain('Alerts');
      key(r, 'ArrowLeft', {altKey: true}); // the default spot is bottom-right: inward is left
      expect(await until(() => rows(r).length && rows(r)[0].textContent.includes('Loud'))).to.equal(true);
      key(r, 'ArrowUp');
      key(r, 'ArrowRight');
      key(r, 'ArrowLeft');
      expect(rows(r)[0].textContent, 'arrows stay in the items').to.contain('Loud');
      key(r, 'Backspace');
      expect(await until(() => rows(r)[0]?.textContent.includes('Playback'))).to.equal(true);
      expect(cur(r), 'back on the group it came from').to.contain('Alerts');
      key(r, 'Backspace');
      expect(await until(() => !list(r))).to.equal(true);
      await open(r, 'ArrowUp');
      key(r, 'Escape');
      expect(await until(() => !list(r))).to.equal(true);
    });

    it('a group\'s items have a visible Back (named, at the start of the header) that goes back to the groups; the groups have none', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowUp');
      const bk = () => r.f.root.querySelector('.kn .bk');
      expect(bk().hidden, 'the top level has no Back').to.equal(true);
      key(r, 'ArrowDown');
      key(r, 'ArrowLeft', {altKey: true});
      expect(await until(() => rows(r)[0]?.textContent.includes('Loud'))).to.equal(true);
      expect(bk().hidden).to.equal(false);
      expect(bk().getAttribute('aria-label')).to.equal('Back');
      expect(bk().getBoundingClientRect().left, 'at the start of the header').to.be.below(r.f.root.querySelector('.kn .hd b').getBoundingClientRect().left);
      bk().click();
      expect(await until(() => rows(r)[0]?.textContent.includes('Playback')), 'back to the groups').to.equal(true);
      expect(cur(r), 'on the group it came from').to.contain('Alerts');
      expect(r.f.root.activeElement?.getAttribute('role'), 'the list keeps the keyboard').to.equal('menu');
      key(r, 'Escape');
      expect(await until(() => !list(r))).to.equal(true);
    });

    it('a plain digit picks the row it numbers while nothing is typed: a group opens, an item runs (shell trial)', async () => {
      const r = await rig({mac, cmds: grouped(), prefs: bell()});
      r.doc.getElementById('btn').focus();
      await open(r, 'ArrowUp');
      const labels = () => rows(r).map(x => x.querySelector('span').textContent);
      key(r, '2', {code: 'Digit2'});
      expect(await until(() => labels().join() === 'Loud,Bell'), 'group 2 opened, not a filter').to.equal(true);
      expect(list(r).textContent, 'nothing was typed').to.not.contain('Nothing matches');
      key(r, '1', {code: 'Digit1'});
      expect(await until(() => runs.length)).to.equal(true);
      expect(runs[0][0]).to.equal('p.loud');
    });

    it('typing filters the showing list; Backspace edits the filter before it goes back', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowDown');
      key(r, 'a');
      key(r, 'l');
      expect(await until(() => rows(r).length === 1 && cur(r).includes('Alerts'))).to.equal(true);
      key(r, 'z');
      expect(await until(() => rows(r).length === 0 && /Nothing matches/.test(list(r).textContent))).to.equal(true);
      key(r, 'Backspace'); key(r, 'Backspace'); key(r, 'Backspace');
      expect(await until(() => rows(r).length === 2), 'the filter is empty again, still open').to.equal(true);
      expect(!!list(r)).to.equal(true);
    });

    it('a dimmed item says why instead of running; Tab closes the list and goes on', async () => {
      const r = await rig({mac, cmds: grouped()});
      await open(r, 'ArrowRight');
      alt2(r);
      expect(rows(r).length, 'still open').to.equal(3);
      expect(runs.length).to.equal(0);
      expect(rows(r)[1].getAttribute('aria-label')).to.contain('nothing queued');
      key(r, 'Tab');
      expect(await until(() => !list(r))).to.equal(true);
    });
  });
}

describe('nook desktop: a mouse drags the nook to move it (P5.52)', () => {
  const mouse = (type, x, y) => executeServerCommand('mouse', {type, x: Math.round(x), y: Math.round(y)});
  const at = r => { const b = r.handle().firstChild.getBoundingClientRect(), fb = r.win.frameElement.getBoundingClientRect(); return {x: fb.left + b.left + b.width / 2, y: fb.top + b.top + b.height / 2, fx: fb.left, fy: fb.top}; };
  const small = async () => { const r = await rig({cmds: grouped()}); Object.assign(r.win.frameElement.style, {width: '600px', height: '460px'}); await sleep(120); return r; };

  it('a press and a drag past a few px outlines the spots, the nearest lights, release places it, and no menu opens', async () => {
    const r = await small(), p = at(r);
    await mouse('move', p.x, p.y);
    await mouse('down', p.x, p.y);
    await mouse('move', p.x - 20, p.y - 20);
    await mouse('move', p.fx + 8, p.fy + 8);
    expect(await until(() => r.f.root.querySelectorAll('.mv .z').length === r.f.spots.length), 'outlines').to.equal(true);
    expect(r.f.root.querySelector('.mv .z[data-near]').dataset.pos).to.equal('top-left');
    await mouse('up', p.fx + 8, p.fy + 8);
    expect(await until(() => r.f.position === 'top-left'), 'moved').to.equal(true);
    await sleep(80);
    expect(r.menu(), 'the click after a drag opens nothing').to.equal(null);
    expect(r.f.root.querySelector('.mv')).to.equal(null);
  });

  it('a plain click still opens the menu; Escape cancels a drag', async () => {
    const r = await small(), p = at(r), from = r.f.position;
    await mouse('click', p.x, p.y);
    expect(await until(() => r.menu()), 'a click opens the menu').to.not.equal(null);
    r.f.close();
    await mouse('move', p.x, p.y);
    await mouse('down', p.x, p.y);
    await mouse('move', p.x - 30, p.y - 30);
    expect(await until(() => r.f.root.querySelector('.mv .z'))).to.not.equal(null);
    r.down({key: 'Escape', code: 'Escape'});
    expect(await until(() => !r.f.root.querySelector('.mv'))).to.equal(true);
    await mouse('up', p.fx + 8, p.fy + 8);
    await sleep(80);
    expect(r.f.position, 'unchanged').to.equal(from);
  });
});

describe('nook desktop: Escape in the full menu closes it and nothing else opens (P5.52)', () => {
  const menuOpen = r => !!r.menu()?.matches(':popover-open, [open]');
  const nothing = r => !r.shown() && !r.f.root.querySelector('.kn');
  const escape = async r => { r.down({key: 'Escape', code: 'Escape'}, r.f.root.querySelector('x3-popover.menu input, x3-popover.menu [tabindex="0"], x3-popover.menu button') ?? r.doc.activeElement); await sleep(250); };
  const via = {
    'a click on the nook': async r => { r.handle().click(); },
    'Alt+M': async r => { r.alt('KeyM', 'm', 'µ'); },
    'Alt+M from the groups list': async r => { r.down({key: 'ArrowDown', code: 'ArrowDown', altKey: true}); await until(() => r.f.root.querySelector('.kn')); r.alt('KeyM', 'm', 'µ'); },
  };
  for (const [how, open] of Object.entries(via)) {
    it(`${how}: Escape closes the menu, focus goes back, no quick row or list appears`, async () => {
      const r = await rig({cmds: grouped()});
      const btn = r.doc.getElementById('btn');
      btn.focus();
      await open(r);
      expect(await until(() => r.menu() && menuOpen(r)), 'the menu opened').to.equal(true);
      await sleep(150);
      await escape(r);
      expect(await until(() => !menuOpen(r)), 'closed').to.equal(true);
      await sleep(250);
      expect(nothing(r), 'no quick row, hint or list').to.equal(true);
      expect(r.doc.activeElement === btn || r.doc.activeElement === r.f, 'focus is back where it was').to.equal(true);
    });
  }
});

describe('nook desktop: hovering the nook shows the quick items (P5.52)', () => {
  const mouse = (type, x, y) => executeServerCommand('mouse', {type, x: Math.round(x), y: Math.round(y)});
  const at = r => { const b = r.handle().firstChild.getBoundingClientRect(), fb = r.win.frameElement.getBoundingClientRect(); return {x: fb.left + b.left + b.width / 2, y: fb.top + b.top + b.height / 2}; };
  const small = async () => { const r = await rig({cmds: grouped()}); Object.assign(r.win.frameElement.style, {width: '600px', height: '460px'}); await sleep(120); return r; };
  const hover = r => r.card()?.dataset.kind === 'hover' && r.shown();

  it('a mouse over the handle shows the strip after the intent delay, it is not focused, a click on an item runs it, moving away hides it', async () => {
    const r = await small(), p = at(r);
    await mouse('move', 590, 5);
    await mouse('move', p.x, p.y);
    expect(hover(r), 'not at once').to.equal(false);
    expect(await until(() => hover(r), 1500), 'after the delay').to.equal(true);
    expect(r.f.root.activeElement, 'it takes no focus').to.equal(null);
    expect(r.card().hasAttribute('inert'), 'clickable').to.equal(false);
    r.card().querySelector('.q').click();
    expect(await until(() => runs.length)).to.equal(true);
    expect(runs[0][0]).to.equal('p.play');
    expect(await until(() => !r.shown()), 'running an item closes it').to.equal(true);
    await mouse('move', 590, 5);
    await mouse('move', p.x, p.y);
    expect(await until(() => hover(r), 1500)).to.equal(true);
    await mouse('move', 590, 5);
    expect(await until(() => !r.shown(), 1500), 'moving away hides it after the grace').to.equal(true);
  });

  it('touch never shows it; nothing shows on focus', async () => {
    const r = await small();
    r.handle().dispatchEvent(new r.win.PointerEvent('pointerenter', {pointerType: 'touch'}));
    await sleep(500);
    expect(r.shown()).to.equal(false);
    r.handle().focus();
    await sleep(100);
    expect(r.shown(), 'no focus strip').to.equal(false);
    expect(r.handle().tabIndex, 'out of the Tab order').to.equal(-1);
  });
});

describe('nook desktop: the nook\'s own shortcuts are off while a modal covers it (P5.52)', () => {
  it('Alt+M, Alt+arrows, Alt+1 and Alt+, do nothing under a modal dialog, and work again after it closes', async () => {
    const r = await rig({cmds: grouped(), body: '<dialog id="md"><p>Modal</p></dialog>'});
    const dlg = r.doc.getElementById('md');
    dlg.showModal();
    await sleep(80);
    r.alt('KeyM', 'm', 'µ', dlg);
    r.down({key: 'ArrowRight', code: 'ArrowRight', altKey: true}, dlg);
    r.down({key: 'ArrowDown', code: 'ArrowDown', altKey: true}, dlg);
    r.alt('Digit1', '1', '¡', dlg);
    r.alt('Comma', ',', '≤', dlg);
    await sleep(300);
    expect(r.menu(), 'no menu').to.equal(null);
    expect(r.f.root.querySelector('.kn'), 'no list').to.equal(null);
    expect(r.options(), 'no options').to.equal(null);
    expect(runs.length, 'no quick item ran').to.equal(0);
    dlg.close();
    await sleep(80);
    r.alt('Digit1', '1', '¡');
    expect(await until(() => runs.length), 'Alt+1 works again').to.equal(true);
    r.alt('KeyM', 'm', 'µ');
    expect(await until(() => r.menu()), 'Alt+M works again').to.not.equal(null);
  });
});

describe('nook desktop: trial round 1', function () {
  this.timeout(30000);
  const deep = doc => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const tabs = r => [...r.menu().querySelectorAll('.tile')];

  it('Mod+K, with no search or palette, opens the menu in search mode with the field focused; Alt+M opens the plain grid', async () => {
    const r = await rig({cmds: three()});
    r.down({key: 'k', code: 'KeyK', ctrlKey: true}, r.doc.body);
    expect(await until(() => r.menu()?.open)).to.equal(true);
    expect(await until(() => deep(r.doc)?.localName === 'input'), 'the search field has focus').to.equal(true);
    r.f.close();
    expect(await until(() => !r.menu().open)).to.equal(true);
    await r.f.open('menu');
    expect(await until(() => r.menu().open)).to.equal(true);
    expect(r.menu().hasAttribute('data-q'), 'the plain grid').to.equal(false);
    expect(await until(() => r.f.root.activeElement?.classList.contains('tile')), 'focus on the grid').to.equal(true);
  });

  it('Tab cycles the header and the grid (one Tab stop) and never leaves; focus that goes elsewhere closes the menu', async () => {
    const r = await rig({cmds: three()});
    await r.f.open('menu');
    expect(await until(() => r.menu().open && r.f.root.activeElement?.classList.contains('tile'))).to.equal(true);
    expect(tabs(r).filter(t => t.tabIndex === 0), 'one tab stop in the grid').to.have.length(1);
    const press = shift => r.down({key: 'Tab', code: 'Tab', shiftKey: shift}, deep(r.doc));
    const name = e => (e.localName === 'input' ? 'field' : ['opt', 'tile'].find(c => e.classList.contains(c)));
    const seq = [];
    for (let i = 0; i < 4; i++) { press(false); seq.push(name(deep(r.doc))); }
    expect(seq, 'forward: the search field, options, the items, and round again').to.deep.equal(['field', 'opt', 'tile', 'field']);
    press(true);
    expect(r.f.root.activeElement.classList.contains('tile'), 'Shift+Tab from the first control wraps to the grid').to.equal(true);
    expect(r.menu().open, 'the menu stayed open throughout').to.equal(true);
    r.doc.getElementById('btn').focus();
    expect(await until(() => !r.menu().open), 'focus leaving closes it').to.equal(true);
  });

  it('no on/off tile where the nook cannot be turned off, no glyph in the header, and the quick row reads in the text direction', async () => {
    const r = await rig({cmds: three(), optional: false});
    await r.f.setPref({view: 'grid'}); // the quick row as drawn in the grid
    await r.f.open('menu');
    expect(await until(() => r.menu().open && tabs(r).length > 0)).to.equal(true);
    expect(tabs(r).map(t => t.dataset.name), 'no nook.enabled').to.not.include('nook.enabled');
    expect(tabs(r).filter(t => t.dataset.name === 'nook.options'), 'no Nook options tile: the header has the button').to.have.length(0);
    expect(tabs(r).filter(t => t.dataset.name === 'nook.move'), 'no Move nook tile: the nook\'s own group is not browsed').to.have.length(0);
    const head = r.menu().querySelector('.pk > div').shadowRoot;
    expect(head.querySelector('.opt'), 'the header button opens them').to.not.equal(null);
    expect(head.querySelector('x3-icon[key=nook]'), 'no nook glyph in the header').to.equal(null);
    const q = () => [...r.menu().querySelectorAll('.qr .tile')].map(t => t.getBoundingClientRect().left);
    const ltr = q();
    expect(ltr.length).to.be.above(1);
    expect([...ltr].sort((a, b) => a - b), 'LTR: slot 1 first, DOM order is drawn order').to.deep.equal(ltr);
    r.f.close();
    await until(() => !r.menu().open);
    r.doc.documentElement.dir = 'rtl';
    await r.f.open('menu');
    expect(await until(() => r.menu().open)).to.equal(true);
    await sleep(100);
    const rtl = q();
    expect([...rtl].sort((a, b) => b - a), 'RTL: mirrored like the groups below').to.deep.equal(rtl);
    const g = [...r.menu().querySelectorAll('.groups .gg')][0].firstElementChild.getBoundingClientRect().left;
    expect(rtl[0] > rtl.at(-1) && g > r.menu().getBoundingClientRect().left + r.menu().getBoundingClientRect().width / 2 - 1, 'both start at the right').to.equal(true);
  });

  it('the first-run hint steps aside under a strip (and returns), and goes when a surface opens', async () => {
    const r = await rig({cmds: three()});
    const hint = () => r.f.root.querySelector('.hint');
    expect(await until(hint)).to.not.equal(null);
    // the strips the nook draws (the hover strip, a touch strip) are manual popovers in its root: the hint waits while one is up
    const strip = r.doc.createElement('div');
    strip.className = 'qh';
    strip.setAttribute('popover', 'manual');
    r.f.root.append(strip);
    strip.showPopover();
    expect(await until(() => hint()?.hasAttribute('data-paused'))).to.equal(true);
    expect(r.win.getComputedStyle(hint()).visibility).to.equal('hidden');
    strip.hidePopover();
    expect(await until(() => !hint().hasAttribute('data-paused'))).to.equal(true);
    expect(r.win.getComputedStyle(hint()).visibility).to.not.equal('hidden');
    strip.remove();
    // its ✕ is a 44 px button named Dismiss
    expect(hint().querySelector('button').getAttribute('aria-label')).to.equal('Dismiss');
    expect(hint().querySelector('button').getBoundingClientRect().width).to.be.at.least(44);
    r.altDown();
    expect(await until(r.shown)).to.equal(true);
    expect(await until(() => !hint()), 'the hold strip is a surface: the hint is gone').to.equal(true);
    r.altUp();
  });

  it('the hold panel lists each section once, with both keys, and its digits scale with the text', async () => {
    const r = await rig({cmds: three()});
    r.doc.documentElement.style.fontSize = '32px';
    r.altDown();
    expect(await until(r.shown)).to.equal(true);
    const rows = [...r.card().querySelectorAll('li span')].map(s => s.textContent);
    expect(new Set(rows).size, 'no repeated label').to.equal(rows.length);
    const li = [...r.card().querySelectorAll('li')].find(l => l.textContent.includes('Quick items'));
    if (li) expect(li.querySelector('kbd').textContent).to.match(/\/.+/);
    expect(parseFloat(r.win.getComputedStyle(r.card().querySelector('.q i')).fontSize), 'digits follow the root size').to.be.at.least(20);
    r.altUp();
  });
});

describe('nook desktop: the dot\'s arrowed tooltip lands on the dot', () => {
  it('at corners and a long-edge middle, the arrow aims at the dot\'s centre', async () => {
    const r = await rig();
    await r.f.setPref({handle: 'small', hinted: true});
    for (const spot of ['bottom-right', 'top-left', 'bottom-center']) {
      await r.f.setPosition(spot);
      await sleep(60);
      const h = r.handle();
      h.focus({focusVisible: true});
      h.dispatchEvent(new r.win.FocusEvent('focusin', {bubbles: true, composed: true}));
      const tip = () => r.doc.querySelector('x3-tooltip');
      expect(await until(() => tip()?.matches(':popover-open') && tip().dataset.x3Arrow), `${spot}: shown with an arrow`).to.equal(true);
      await sleep(60);
      const b = h.getBoundingClientRect();
      expect(b.width, `${spot}: the 44 px target around the 16 px dot`).to.be.closeTo(44, 0.5);
      expectAimed(tip(), b, {x: b.left + b.width / 2, y: b.top + b.height / 2}, 2, `${spot} tooltip`);
      h.blur();
      r.ui.tooltips?.hide();
      await until(() => !tip()?.matches(':popover-open'));
    }
  });
});

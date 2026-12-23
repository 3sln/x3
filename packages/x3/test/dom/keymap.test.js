import {expect} from 'chai';
import {sendKeys, setViewport} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {createKeys} from '../../src/core/bindings.js';
import {createFlags, fromAttribute} from '../../src/core/flags.js';
import {createKeymap, install as installKeymap} from '../../src/compositions/keymap/index.js';
import {makeKeyHints} from '../../src/compositions/keymap/hints.js';
import {makeEditor} from '../../src/compositions/keymap/editor.js';
import {anchors} from '../../src/internal/anchors.js';
import {storageKey, parseLayer} from '../../src/compositions/keymap/store.js';
import {createCommands} from '../../src/core/commands.js';
import {createPrefs} from '../../src/core/prefs.js';
import {memoryStore} from '../../src/core/stores.js';
import {cell, derive} from '../../src/internal/cells.js';
import {dodoFor, defaultLoads} from '../../src/internal/dodo.js';
import {dodo as makeDodo} from '@3sln/dodo';

const base = install(document);
const keymap = installKeymap(base);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };
const frames = (n = 2) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });

const memory = () => {
  const data = {};
  return {data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; }};
};
// A clock the test advances by hand: the hold delays and the sequence delay never race a real timer.
function clock() {
  let now = 0, id = 0, q = [];
  return {
    setTimeout: (f, ms) => { q.push({id: ++id, at: now + ms, f}); return id; },
    clearTimeout: i => { q = q.filter(x => x.id !== i); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const next = q.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        q = q.filter(x => x !== next); now = next.at; next.f();
      }
      now = end;
    },
  };
}

let tags = 0, cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); document.activeElement?.blur?.(); });
const later = fn => cleanups.push(fn);

/** A keymap over its own registry for `mac`, plus <x3-key-hints> and <x3-keymap-editor> defined under unique tags. */
function rig({mac = false, storage = memory(), tabDigits = !mac} = {}) {
  const flags = createFlags();
  const keys = createKeys({dev: true, platform: mac});
  keys.configure({layers: base.layers});
  const commands = createCommands({bindings: keys, flags, i18n: null, layers: base.layers});
  const timers = clock();
  // this document's ui with the rig's own registries in place of ui.bindings/ui.flags/ui.commands (the platform is spoofed per rig)
  const ui = Object.create(base, {bindings: {value: keys}, flags: {value: flags}, commands: {value: commands}});
  const km = Object.assign(createKeymap(ui, {storage, timers, tabDigits}), {css: keymap.css});
  const n = ++tags, hintsTag = `x3-key-hints-t${n}`, editorTag = `x3-keymap-editor-t${n}`;
  customElements.define(hintsTag, makeKeyHints(window, () => ({ui, km})));
  customElements.define(editorTag, makeEditor(window, () => ({ui, km})));
  later(() => { km.dispose(); commands.dispose(); keys.dispose(); });
  // when: 'a' is shorthand for the context's flag cell
  const when = w => (typeof w === 'string' ? fromAttribute(flags, w) : w);
  const bind = (id, ks, extra = {}) => { const off = keys.bind({id, keys: ks, run: () => ran.push(id), label: `Label ${id}`, ...extra, when: when(extra.when)}); later(off); return off; };
  const ran = [];
  const mount = tag => { const el = document.createElement(tag); document.body.append(el); later(() => el.remove()); return el; };
  // the editor renders once its screen and dodo have loaded
  return {ui, keys, commands, km, timers, flags, storage, bind, ran, hints: () => mount(hintsTag), editor: async () => { const el = mount(editorTag); await el.ready; return el; }};
}

const fire = (type, init, target = document) => {
  const e = new KeyboardEvent(type, {bubbles: true, cancelable: true, composed: true, ...init});
  target.dispatchEvent(e);
  return e;
};
const down = (key, init = {}, target) => fire('keydown', {key, code: key === 'Alt' ? 'AltLeft' : `Key${key.toUpperCase()}`, ...init}, target);
const up = (key, init = {}, target) => fire('keyup', {key, ...init}, target);
const ALT = {altKey: true};
const pointer = (type, init = {}) => document.dispatchEvent(new PointerEvent(type, {bubbles: true, composed: true, ...init}));

/** Record what the hold controller shows: 'Alt'/'Mod' per show, null per hide. */
function watchHold(km) {
  const seen = [];
  km.addEventListener('hold', e => seen.push(e.detail ? e.detail.fam : null));
  return seen;
}

for (const [name, mac] of [['PC', false], ['Mac', true]]) {
  describe(`hold-modifier controller on ${name}`, () => {
    const MOD = mac ? {key: 'Meta', code: 'MetaLeft', metaKey: true} : {key: 'Control', code: 'ControlLeft', ctrlKey: true};
    let r, seen, stop;
    beforeEach(() => {
      r = rig({mac});
      r.bind('quick.1', 'Alt+1'); r.bind('studio.rec', 'Alt+R'); r.bind('save', 'Mod+S');
      r.km.configure({holdMod: true});
      seen = watchHold(r.km);
      stop = r.km.start();
      later(stop);
    });

    it('is on the platform it says it is on (the spoof reached the module)', () => {
      expect(r.keys.isMac).to.equal(mac);
    });

    it('HOLDING Alt shows its live chords after 450 ms and hides on release; the keyup is prevented only now', () => {
      const d = down('Alt', ALT);
      expect(d.defaultPrevented, 'never on keydown').to.equal(false);
      r.timers.tick(449);
      expect(seen).to.deep.equal([]);
      r.timers.tick(1);
      expect(seen).to.deep.equal(['Alt']);
      expect(r.km.hold.state).to.equal('shown');
      const u = up('Alt');
      expect(u.defaultPrevented, 'keeps Windows/Firefox from opening the menu bar').to.equal(true);
      expect(seen).to.deep.equal(['Alt', null]);
    });

    it('lists only that modifier, and only chords live now', () => {
      let detail;
      r.km.addEventListener('hold', e => { detail = e.detail ?? detail; });
      r.bind('edit.only', 'Alt+E', {when: 'editing'});
      down('Alt', ALT); r.timers.tick(450);
      expect(detail.candidates.map(c => c.id).sort()).to.deep.equal(['quick.1', 'studio.rec']);
      up('Alt');
      r.flags.set('editing', true);
      down('Alt', ALT); r.timers.tick(450);
      expect(detail.candidates.map(c => c.id).sort()).to.deep.equal(['edit.only', 'quick.1', 'studio.rec']);
    });

    it('a TAP keeps the browser default (nothing shown, keyup not prevented)', () => {
      down('Alt', ALT); r.timers.tick(200);
      const u = up('Alt');
      expect(u.defaultPrevented).to.equal(false);
      r.timers.tick(1000);
      expect(seen).to.deep.equal([]);
    });

    it('Alt+Shift (Windows layout switch) never shows and never prevents', () => {
      down('Alt', ALT);
      const s = down('Shift', {...ALT, shiftKey: true});
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      expect(s.defaultPrevented).to.equal(false);
      expect(up('Alt').defaultPrevented).to.equal(false);
    });

    it('VoiceOver Ctrl+Option in either order never shows', () => {
      down('Alt', ALT); down('Control', {...ALT, ctrlKey: true}); r.timers.tick(2000);
      up('Control'); up('Alt');
      down('Control', {ctrlKey: true}); down('Alt', {...ALT, ctrlKey: true}); r.timers.tick(2000);
      expect(up('Alt').defaultPrevented).to.equal(false);
      expect(seen).to.deep.equal([]);
    });

    it('Option-click / Alt-click cancels (pointerdown), and never arms with a button already down', () => {
      down('Alt', ALT);
      pointer('pointerdown', {buttons: 1});
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      up('Alt'); pointer('pointerup');
      pointer('pointerdown', {buttons: 1});
      down('Alt', ALT); r.timers.tick(2000);
      expect(seen, 'Alt pressed while dragging').to.deep.equal([]);
      pointer('pointerup');
    });

    it('Option-drag preparation: more than 8 px of travel cancels, jitter does not', () => {
      down('Alt', ALT);
      pointer('pointermove', {clientX: 10, clientY: 10});
      pointer('pointermove', {clientX: 13, clientY: 12});
      r.timers.tick(450);
      expect(seen, 'a few px of jitter still shows').to.deep.equal(['Alt']);
      up('Alt');
      down('Alt', ALT);
      pointer('pointermove', {clientX: 20, clientY: 20});
      pointer('pointermove', {clientX: 40, clientY: 40});
      r.timers.tick(450);
      expect(seen).to.deep.equal(['Alt', null]);
      up('Alt');
    });

    it('Option-typing: never arms inside a text field (the Option key types characters)', () => {
      const input = document.createElement('input');
      document.body.append(input); later(() => input.remove());
      input.focus();
      down('Alt', ALT, input);
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      expect(up('Alt', {}, input).defaultPrevented).to.equal(false);
    });

    it('Alt+Tab (window blur) cancels, a later keyup is not prevented', () => {
      down('Alt', ALT);
      window.dispatchEvent(new Event('blur'));
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      expect(up('Alt').defaultPrevented).to.equal(false);
    });

    it('blur and a hidden page hide a shown hint', () => {
      down('Alt', ALT); r.timers.tick(450);
      window.dispatchEvent(new Event('blur'));
      expect(seen).to.deep.equal(['Alt', null]);
      up('Alt');
    });

    it('a wheel cancels, armed or shown', () => {
      down('Alt', ALT);
      document.dispatchEvent(new WheelEvent('wheel', {bubbles: true}));
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      up('Alt');
      down('Alt', ALT); r.timers.tick(450);
      document.dispatchEvent(new WheelEvent('wheel', {bubbles: true}));
      expect(seen).to.deep.equal(['Alt', null]);
    });

    it('AltGr (AltGraph key or modifier state) never arms', () => {
      down('AltGraph', {key: 'AltGraph', altKey: true, ctrlKey: true, modifierAltGraph: true});
      down('Alt', {...ALT, ctrlKey: true, modifierAltGraph: true});
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
    });

    it('Cmd/Ctrl+C held a while: the key cancels before the Mod delay', () => {
      down(MOD.key, MOD);
      r.timers.tick(500);
      down('c', {...MOD, key: 'c'});
      r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
      expect(up(MOD.key).defaultPrevented).to.equal(false);
    });

    it('holding Mod shows after 900 ms (when enabled), and lists the Mod chords', () => {
      let detail;
      r.km.addEventListener('hold', e => { detail = e.detail ?? detail; });
      down(MOD.key, MOD);
      r.timers.tick(899);
      expect(seen).to.deep.equal([]);
      r.timers.tick(1);
      expect(seen).to.deep.equal(['Mod']);
      expect(detail.candidates.map(c => c.id)).to.deep.equal(['save']);
      expect(up(MOD.key).defaultPrevented).to.equal(true);
    });

    it('a chord pressed while shown runs, and the hint closes', () => {
      down('Alt', ALT); r.timers.tick(450);
      down('1', {...ALT, key: '1', code: 'Digit1'});
      expect(r.ran).to.deep.equal(['quick.1']);
      expect(seen).to.deep.equal(['Alt', null]);
      expect(up('Alt').defaultPrevented, 'the keyup after a chord is the browser\'s').to.equal(false);
    });

    it('auto-repeat of the held modifier does not restart or cancel it', () => {
      down('Alt', ALT);
      r.timers.tick(300);
      down('Alt', {...ALT, repeat: true});
      r.timers.tick(150);
      expect(seen).to.deep.equal(['Alt']);
    });

    it('shows nothing when no chord would run, and then leaves the keyup alone', () => {
      const e = rig({mac});
      e.km.start();
      const s = watchHold(e.km);
      down('Alt', ALT); e.timers.tick(2000);
      expect(s).to.deep.equal([]);
      expect(up('Alt').defaultPrevented).to.equal(false);
    });

    it('an open modal dialog never arms', () => {
      const dlg = document.createElement('dialog');
      document.body.append(dlg);
      dlg.showModal();
      later(() => { dlg.close(); dlg.remove(); });
      down('Alt', ALT); r.timers.tick(2000);
      expect(seen).to.deep.equal([]);
    });

    it('holdHints:false and stop() turn it off; pause() suspends it', () => {
      r.km.configure({holdHints: false});
      down('Alt', ALT); r.timers.tick(2000); up('Alt');
      expect(seen).to.deep.equal([]);
      r.km.configure({holdHints: true});
      const release = r.km.pause();
      down('Alt', ALT); r.timers.tick(2000); up('Alt');
      expect(seen).to.deep.equal([]);
      release();
      down('Alt', ALT); r.timers.tick(450); up('Alt');
      expect(seen).to.deep.equal(['Alt', null]);
      stop();
      down('Alt', ALT); r.timers.tick(450); up('Alt');
      expect(seen).to.deep.equal(['Alt', null], 'no listeners once stopped');
    });

    it('delays are configurable', () => {
      r.km.configure({holdDelay: {Alt: 100}});
      down('Alt', ALT); r.timers.tick(100);
      expect(seen).to.deep.equal(['Alt']);
    });
  });
}

describe('Mod-hold defaults', () => {
  it('is off on Mac and on elsewhere, and a pref turns it on', () => {
    for (const [mac, expected] of [[true, []], [false, ['Mod']]]) {
      const r = rig({mac});
      r.bind('save', 'Mod+S');
      const seen = watchHold(r.km);
      later(r.km.start());
      const init = mac ? {key: 'Meta', metaKey: true} : {key: 'Control', ctrlKey: true};
      down(init.key, init); r.timers.tick(2000); up(init.key);
      expect(seen.filter(Boolean), `mac=${mac}`).to.deep.equal(expected);
    }
    const r = rig({mac: true});
    r.bind('save', 'Mod+S');
    r.km.configure({holdMod: true});
    const seen = watchHold(r.km);
    later(r.km.start());
    down('Meta', {metaKey: true}); r.timers.tick(900);
    expect(seen).to.deep.equal(['Mod']);
  });
});

describe('<x3-key-hints>', () => {
  it('X1: shortcuts show as plain muted text, not chips', async () => {
    const r = rig();
    r.bind('studio.rec', 'Alt+R', {label: 'Record'});
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450);
    for (const k of el.shadowRoot.querySelectorAll('kbd')) {
      const cs = getComputedStyle(k);
      expect(cs.backgroundColor, 'no ground').to.equal('rgba(0, 0, 0, 0)');
      expect(cs.boxShadow).to.equal('none');
      expect(cs.paddingLeft).to.equal('0px');
      expect(cs.fontVariantNumeric).to.include('tabular-nums');
    }
    expect(el.shadowRoot.querySelectorAll('li kbd').length).to.be.greaterThan(0);
    up('Alt', ALT);
  });

  it('is a passive overlay: readable (not hidden or inert), no focus taken, never a layer', async () => {
    const r = rig();
    r.bind('quick.1', 'Alt+1'); r.bind('studio.rec', 'Alt+R', {when: 'recording'});
    r.flags.set('recording', true);
    const input = document.createElement('input');
    document.body.append(input); later(() => input.remove());
    input.focus();
    const el = r.hints();
    expect(el.hasAttribute('aria-hidden'), 'its list is in the accessibility tree').to.equal(false);
    expect(el.hasAttribute('inert')).to.equal(false);
    expect(getComputedStyle(el).pointerEvents).to.equal('none');
    // Option in a field would never arm, so hold from the body
    input.blur();
    const before = document.activeElement;
    down('Alt', ALT); r.timers.tick(450);
    expect(el.matches(':popover-open')).to.equal(true);
    expect(document.activeElement).to.equal(before);
    expect(el.shadowRoot.activeElement).to.equal(null);
    expect(r.ui.layers.blocking, 'a passive hint blocks nothing').to.equal(false);
    const text = el.shadowRoot.textContent;
    expect(text).to.include('Label quick.1').and.include('Label studio.rec');
    expect(el.shadowRoot.querySelector('.ctx')?.textContent, 'the condition that made it live').to.equal('recording');
    up('Alt');
    expect(el.matches(':popover-open')).to.equal(false);
  });

  it('only lists live chords, and re-reads them when the flags change while it is open', async () => {
    const r = rig();
    r.bind('a', 'Alt+A'); r.bind('b', 'Alt+B', {when: 'on'});
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450);
    expect(el.shadowRoot.querySelectorAll('li')).to.have.length(1);
    r.flags.set('on', true);
    await settle();
    expect(el.shadowRoot.querySelectorAll('li')).to.have.length(2);
    up('Alt');
  });

  it('shows pending-sequence candidates after ~300 ms and hides when the sequence ends', () => {
    const r = rig();
    r.bind('go.home', 'g h'); r.bind('go.docs', 'g d');
    const el = r.hints();
    down('g', {key: 'g', code: 'KeyG'});
    r.timers.tick(299);
    expect(el.matches(':popover-open')).to.equal(false);
    r.timers.tick(1);
    expect(el.matches(':popover-open')).to.equal(true);
    expect(el.shadowRoot.textContent).to.include('Label go.home').and.include('Label go.docs');
    expect(el.shadowRoot.querySelector('.hd kbd').textContent).to.equal('G');
    down('h', {key: 'h', code: 'KeyH'});
    expect(r.ran).to.deep.equal(['go.home']);
    expect(el.matches(':popover-open')).to.equal(false);
  });

  it('a quick sequence never flashes the overlay', () => {
    const r = rig();
    r.bind('go.home', 'g h');
    const el = r.hints();
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(100);
    down('h', {key: 'h', code: 'KeyH'}); r.timers.tick(1000);
    expect(el.matches(':popover-open')).to.equal(false);
  });

  it('cancel() hides it with no key event, and a dead end says so', () => {
    const r = rig();
    r.bind('go.home', 'g h');
    const el = r.hints();
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    r.keys.cancel();
    expect(el.matches(':popover-open')).to.equal(false);
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    down('x', {key: 'x', code: 'KeyX'});
    expect(el.matches(':popover-open')).to.equal(true);
    expect(el.shadowRoot.querySelector('.dead')).to.not.equal(null);
    r.timers.tick(1400);
    expect(el.matches(':popover-open')).to.equal(false);
  });

  it('default anchor: the viewport corner, inside the viewport', () => {
    const r = rig();
    r.bind('a', 'Alt+A');
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450);
    const b = el.getBoundingClientRect();
    expect(b.width).to.be.greaterThan(0);
    expect(b.right).to.be.at.most(innerWidth + 0.5);
    expect(b.bottom).to.be.at.most(innerHeight + 0.5);
    expect(b.left).to.be.at.least(0);
    expect(b.top).to.be.at.least(0);
    expect(b.right, 'near the end edge').to.be.greaterThan(innerWidth - 40);
    up('Alt');
  });

  it('asks the anchors seam for the purpose "hints" (and passes the shape)', () => {
    const r = rig();
    r.bind('a', 'Alt+A');
    const off = anchors(r.ui).provide('hints', {id: 'test', rect: () => ({x: 200, y: 150, width: 0, height: 0}), placement: 'bottom-start', priority: 5});
    later(off);
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450);
    expect(el.dataset.anchoredBy).to.equal('test');
    const b = el.getBoundingClientRect();
    expect(Math.round(b.left)).to.be.within(190, 210);
    expect(b.top).to.be.within(150, 180);
    up('Alt');
  });

  it('connecting starts the controller and disconnecting stops it (no stale listeners)', () => {
    const r = rig();
    r.bind('a', 'Alt+A');
    const seen = watchHold(r.km);
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450); up('Alt');
    expect(seen).to.deep.equal(['Alt', null]);
    el.remove();
    down('Alt', ALT); r.timers.tick(450); up('Alt');
    expect(seen).to.deep.equal(['Alt', null]);
    expect(r.km.hold.state).to.equal('idle');
  });
});

/* ---------------- editor ---------------- */
const rows = el => [...el.shadowRoot.querySelectorAll('li[data-id]')];
const row = (el, id) => el.shadowRoot.querySelector(`li[data-id="${id}"]`);
const $ = (el, f) => el.shadowRoot.querySelector(`[data-f="${f}"]`);
/** The shortcut button of record `id`'s `i`th combo. */
const scBtn = (el, id, i = 0) => $(el, `k:${id}:${i}`);
/** The button that records for `id`: "Change keys" in the shortcut's panel (opened if needed), or Add when it has none. */
const recBtn = (el, id, i = 0) => {
  if ($(el, `rec:${id}:${i}`)) return $(el, `rec:${id}:${i}`);
  const sc = scBtn(el, id, i);
  if (!sc) return $(el, `add:${id}`);
  sc.click();
  return $(el, `rec:${id}:${i}`);
};
const say = el => el.shadowRoot.querySelector('[role=status]').textContent;
const press = p => fire('keydown', {key: p.key, code: p.code ?? '', ctrlKey: !!p.ctrl, altKey: !!p.alt, shiftKey: !!p.shift, metaKey: !!p.meta});
const rec = (el, id, ...presses) => { recBtn(el, id).click(); presses.forEach(press); };
const add = (el, id, ...presses) => { $(el, `add:${id}`).click(); presses.forEach(press); };
async function settle() {
  await sleep(0); await frames(1);
}
/** Answer the Reset all confirmation (ui.confirm): true presses its confirm button, false Cancel. */
async function confirmReset(ok = true) {
  expect(await until(() => document.querySelector('dialog[open] button.x3-danger, dialog[open] button.x3-secondary'), 3000), 'a confirmation opens').to.equal(true);
  const d = document.querySelector('dialog[open]');
  d.querySelector(ok ? 'button[value=ok]' : 'button[value=cancel]').click();
  await until(() => !document.querySelector('dialog[open]'), 3000);
  await settle(); await sleep(30);
}

describe('<x3-keymap-editor> over binding records', () => {
  let r, ed;
  beforeEach(async () => {
    r = rig();
    await r.keys.loadReserved();
    r.km.load('studio');
    r.bind('player.toggle', ['Space', 'k'], {group: 'Playback', label: 'Play / pause'});
    r.bind('player.mute', 'm', {group: 'Playback', label: 'Mute'});
    r.bind('go.home', 'g h', {group: 'Navigation', label: 'Go home'});
    r.bind('edit.bold', 'Mod+B', {group: 'Editing', label: 'Bold', when: 'editing'});
    ed = await r.editor();
    await settle();
  });

  it('lists every record by group, one button per shortcut, with condition chips', () => {
    expect(rows(ed).map(li => li.dataset.id)).to.deep.equal(['player.toggle', 'player.mute', 'go.home', 'edit.bold']);
    expect([...ed.shadowRoot.querySelectorAll('h3')].map(h => h.textContent)).to.deep.equal(['Playback', 'Navigation', 'Editing']);
    expect([...row(ed, 'edit.bold').querySelectorAll('.ctx')].map(c => c.textContent)).to.deep.equal(['editing']);
    expect(row(ed, 'go.home').querySelectorAll('kbd')).to.have.length(2);
    expect([scBtn(ed, 'player.toggle', 0).textContent, scBtn(ed, 'player.toggle', 1).textContent]).to.deep.equal(['Space', 'K']);
    expect(scBtn(ed, 'player.toggle', 0).getAttribute('aria-label')).to.include('Play / pause');
  });

  it('shows no stray text below the list when nothing is changed', () => {
    expect(ed.shadowRoot.textContent).to.not.include('null');
    expect($(ed, 'all')).to.equal(null);
  });

  it('the live chip is highlighted and follows flags without a re-render (focus stays)', async () => {
    const li = row(ed, 'edit.bold');
    expect(li.querySelector('.ctx').hasAttribute('data-live')).to.equal(false);
    scBtn(ed, 'edit.bold').focus();
    r.flags.set('editing', true);
    await settle();
    expect(row(ed, 'edit.bold'), 'the row node is reused').to.equal(li);
    expect(li.querySelector('.ctx').hasAttribute('data-live')).to.equal(true);
    expect(ed.shadowRoot.activeElement).to.equal(scBtn(ed, 'edit.bold'));
  });

  it('filters by label, group or condition chips', () => {
    const f = ed.shadowRoot.querySelector('input');
    f.value = 'editing'; f.dispatchEvent(new Event('input'));
    expect(rows(ed).map(li => li.dataset.id)).to.deep.equal(['edit.bold']);
    f.value = 'MUTE'; f.dispatchEvent(new Event('input'));
    expect(rows(ed).map(li => li.dataset.id)).to.deep.equal(['player.mute']);
    f.value = 'zzz'; f.dispatchEvent(new Event('input'));
    expect(rows(ed)).to.have.length(0);
    expect(ed.shadowRoot.querySelector('.empty')).to.not.equal(null);
  });

  it('a shortcut opens its panel with focus on Change keys; Escape closes it', async () => {
    scBtn(ed, 'player.mute').click();
    expect(scBtn(ed, 'player.mute').getAttribute('aria-expanded')).to.equal('true');
    expect(ed.shadowRoot.activeElement).to.equal($(ed, 'rec:player.mute:0'));
    expect(row(ed, 'player.mute').querySelector('.pan').textContent).to.include('Remove');
    $(ed, 'rec:player.mute:0').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, composed: true}));
    expect(row(ed, 'player.mute').querySelector('.pan')).to.equal(null);
    expect(ed.shadowRoot.activeElement).to.equal(scBtn(ed, 'player.mute'));
  });

  it('changing one shortcut keeps the others, applies and saves at once', async () => {
    rec(ed, 'player.toggle', {key: 'j', code: 'KeyJ', ctrl: true, shift: true});
    await settle();
    expect(r.keys.keysOf('player.toggle').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Mod+Shift+J'), r.keys.normalize('k')]);
    expect(parseLayer(r.storage.data[storageKey('studio')]).layer.change['player.toggle'].keys).to.have.length(2);
    expect(row(ed, 'player.toggle').querySelector('.mine')).to.not.equal(null);
    expect(say(ed)).to.include('Play / pause');
  });

  it('records with the shared identity rule: AZERTY Ctrl + the key labelled A is Mod+A', async () => {
    rec(ed, 'player.mute', {key: 'a', code: 'KeyQ', ctrl: true});
    await settle();
    expect(r.keys.normalize(r.keys.keysOf('player.mute')[0])).to.equal(r.keys.normalize('Mod+A'));
  });

  it('records a two-key sequence', async () => {
    rec(ed, 'player.mute', {key: 'x', code: 'KeyX'}, {key: 'y', code: 'KeyY'});
    await settle();
    expect(r.keys.keysOf('player.mute').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('x y')]);
    expect(scBtn(ed, 'player.mute').querySelectorAll('kbd')).to.have.length(2);
  });

  it('a plain key waits for a second key, then becomes a single key', async () => {
    rec(ed, 'player.mute', {key: 'q', code: 'KeyQ'});
    await sleep(1000);
    expect(r.keys.keysOf('player.mute').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('q')]);
  });

  it('Add appends a shortcut to a record of no command', async () => {
    add(ed, 'player.mute', {key: 'u', code: 'KeyU', alt: true});
    await settle();
    expect(r.keys.keysOf('player.mute').map(r.keys.normalize)).to.deep.equal(['m', r.keys.normalize('Alt+U')]);
    expect(ed.shadowRoot.activeElement).to.equal($(ed, 'add:player.mute'));
  });

  it('refuses a reserved chord with the reason, and changes nothing', async () => {
    rec(ed, 'player.mute', {key: 'w', code: 'KeyW', ctrl: true});
    await settle();
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    const msg = row(ed, 'player.mute').querySelector('.msg').textContent;
    expect(msg).to.include('closes the tab');
    expect(say(ed)).to.include('closes the tab');
    expect(r.storage.data[storageKey('studio')]).to.equal(undefined);
  });

  it('refuses Alt+digit (browser tab switching) and, on Mac, accent dead keys', async () => {
    rec(ed, 'player.mute', {key: '3', code: 'Digit3', alt: true});
    await settle();
    expect(row(ed, 'player.mute').querySelector('.msg').textContent).to.include('tabs');
    ed.remove();
    const m = rig({mac: true});
    await m.keys.loadReserved();
    m.bind('x', 'm', {label: 'X', group: 'G'});
    const ed2 = await m.editor();
    await settle();
    rec(ed2, 'x', {key: 'Dead', code: 'KeyE', alt: true});
    await settle();
    expect(row(ed2, 'x').querySelector('.msg').textContent).to.include('accent');
    expect(m.keys.keysOf('x')).to.deep.equal(['m']);
  });

  it('refuses a key that is the start of a sequence (prefix) and names the clash', async () => {
    rec(ed, 'player.mute', {key: 'g', code: 'KeyG'});
    await sleep(1000);
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    expect(row(ed, 'player.mute').querySelector('.msg').textContent).to.include('Go home');
  });

  it('a duplicate offers Use here (removes it there) or Swap, and Cancel leaves everything', async () => {
    r.bind('a.one', 'Alt+Q', {label: 'One', group: 'Dups'}); r.bind('a.two', 'Alt+W', {label: 'Two', group: 'Dups'});
    await settle();
    rec(ed, 'a.two', {key: 'q', code: 'KeyQ', alt: true});
    await settle();
    const msg = row(ed, 'a.two').querySelector('.msg');
    expect(msg.textContent).to.include('One');
    expect([...msg.querySelectorAll('button')].map(b => b.textContent)).to.deep.equal(['Use here', 'Swap', 'Cancel']);
    expect(r.keys.keysOf('a.two')).to.deep.equal(['Alt+W'], 'nothing changes until chosen');
    msg.querySelectorAll('button')[2].click();
    await settle();
    expect(row(ed, 'a.two').querySelector('.msg')).to.equal(null);
    expect(ed.shadowRoot.activeElement, 'focus returns to the button that recorded').to.equal($(ed, 'rec:a.two:0'));

    rec(ed, 'a.two', {key: 'q', code: 'KeyQ', alt: true});
    await settle();
    row(ed, 'a.two').querySelectorAll('.msg button')[0].click(); // Use here
    await settle();
    expect(r.keys.keysOf('a.two').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+Q')]);
    expect(r.keys.keysOf('a.one')).to.deep.equal([], 'removed there');

    add(ed, 'a.one', {key: 'w', code: 'KeyW', alt: true}); // now free: plain assign
    await settle();
    expect(r.keys.keysOf('a.one').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+W')]);

    rec(ed, 'a.two', {key: 'w', code: 'KeyW', alt: true}); // clash with One again: swap
    await settle();
    row(ed, 'a.two').querySelectorAll('.msg button')[1].click();
    await settle();
    expect(r.keys.keysOf('a.two').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+W')]);
    expect(r.keys.keysOf('a.one').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+Q')]);
    expect(Object.keys(parseLayer(r.storage.data[storageKey('studio')]).layer.change).sort()).to.deep.equal(['a.one', 'a.two']);
  });

  it('a nook quick slot can always record Alt+digit again; Swap is not offered when the other could not keep it', async () => {
    r.bind('quick.1', 'Alt+1', {label: 'Quick item 1', group: 'Nook'});
    r.bind('quick.2', 'Alt+2', {label: 'Quick item 2', group: 'Nook'});
    r.bind('app.find', 'Alt+F', {label: 'Find', group: 'Nook'});
    await settle();
    rec(ed, 'quick.1', {key: 'q', code: 'KeyQ', alt: true});
    await settle();
    rec(ed, 'quick.1', {key: '1', code: 'Digit1', alt: true});
    await settle();
    expect(r.keys.keysOf('quick.1').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+1')], 'back on Alt+1');
    expect(row(ed, 'quick.1').querySelector('.msg')).to.equal(null);
    rec(ed, 'app.find', {key: '2', code: 'Digit2', alt: true}); // refused for an app command here (tabs)
    await settle();
    expect(row(ed, 'app.find').querySelector('.msg').textContent).to.include('tabs');
    rec(ed, 'quick.2', {key: 'f', code: 'KeyF', alt: true}); // Find has Alt+F: a duplicate; Find could not take Alt+2
    await settle();
    expect([...row(ed, 'quick.2').querySelectorAll('.msg button')].map(b => b.textContent)).to.deep.equal(['Use here', 'Cancel']);
  });

  it('the same key in another context is info, not a conflict, and applies', async () => {
    r.bind('ctx.a', 'Alt+Z', {label: 'Zed', group: 'Ctx', when: 'one'});
    r.bind('ctx.b', 'Alt+X', {label: 'Ex', group: 'Ctx', when: 'two'});
    await settle();
    rec(ed, 'ctx.b', {key: 'z', code: 'KeyZ', alt: true});
    await settle();
    expect(r.keys.keysOf('ctx.b').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Alt+Z')]);
    const info = row(ed, 'ctx.b').querySelector('.msg');
    expect(info.hasAttribute('data-info')).to.equal(true);
    expect(info.textContent).to.include('Zed').and.include('another context');
  });

  it('Escape cancels, Backspace and Remove take a shortcut away, Reset and Reset all restore', async () => {
    rec(ed, 'player.mute', {key: 'Escape', code: 'Escape'});
    await settle();
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    expect(r.km.hold.state).to.equal('idle');
    rec(ed, 'player.mute', {key: 'Backspace', code: 'Backspace'});
    await settle();
    expect(r.keys.keysOf('player.mute')).to.deep.equal([]);
    expect(row(ed, 'player.mute').querySelector('.keys'), 'no "none" text').to.equal(null);
    expect(row(ed, 'player.mute').textContent).to.not.match(/none/i);
    const ad = $(ed, 'add:player.mute');
    expect(ed.shadowRoot.getElementById(ad.getAttribute('aria-describedby')).textContent, 'a screen reader hears it has none').to.equal('No shortcut');
    expect($(ed, 'add:player.mute').textContent, 'an unbound row shows the Add shortcut slot').to.equal('Add shortcut');
    $(ed, 'reset:player.mute').click();
    await settle();
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    scBtn(ed, 'player.toggle', 1).click();
    $(ed, 'rm:player.toggle:1').click();
    await settle();
    expect(r.keys.keysOf('player.toggle')).to.deep.equal(['Space'], 'Remove takes only that shortcut');
    rec(ed, 'player.mute', {key: 'u', code: 'KeyU', ctrl: true});
    rec(ed, 'go.home', {key: 'b', code: 'KeyB', ctrl: true, alt: true});
    await settle();
    expect(Object.keys(r.km.user().change)).to.have.length(3);
    $(ed, 'all').click();
    await confirmReset();
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    expect(r.keys.keysOf('go.home')).to.deep.equal(['g h']);
    expect(r.keys.keysOf('player.toggle')).to.deep.equal(['Space', 'k']);
    expect(r.storage.data[storageKey('studio')]).to.equal(undefined);
    expect($(ed, 'all')).to.equal(null);
  });

  it('while recording, the pressed chord does not run its command or show a hint', async () => {
    r.bind('save', 'Mod+S', {group: 'X', label: 'Save'});
    later(r.km.start());
    const seen = watchHold(r.km);
    await settle();
    rec(ed, 'player.mute', {key: 's', code: 'KeyS', ctrl: true});
    await settle();
    expect(r.ran).to.deep.equal([]);
    expect(seen).to.deep.equal([]);
  });

  it('removing the editor mid-recording releases the keyboard', async () => {
    r.bind('save', 'Mod+S', {group: 'X', label: 'Save'});
    recBtn(ed, 'player.mute').click();
    ed.remove();
    fire('keydown', {key: 's', code: 'KeyS', ctrlKey: true});
    expect(r.ran).to.deep.equal(['save']);
  });

  it('survives unknown ids in the store and reflects load() live', async () => {
    r.storage.setItem(storageKey('studio'), JSON.stringify({v: 1, change: {'removed.command': {keys: ['Alt+Y']}, 'player.mute': {keys: ['Alt+M']}}}));
    r.km.load('studio');
    await settle();
    expect(rows(ed)).to.have.length(4);
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['Alt+M']);
    expect(row(ed, 'player.mute').querySelector('.mine')).to.not.equal(null);
  });

  it('real input: focus, an open panel and scroll survive bindings added, remapped and removed elsewhere', async () => {
    const box = document.createElement('div');
    box.style.cssText = 'block-size:160px;overflow:auto';
    document.body.append(box);
    later(() => box.remove());
    box.append(ed);
    await settle();
    ed.shadowRoot.querySelector('input').focus();
    await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); // Space, K, +, Mute's m
    const mute = scBtn(ed, 'player.mute');
    expect(ed.shadowRoot.activeElement).to.equal(mute);
    await sendKeys({press: 'Enter'}); // its panel, Change keys focused
    await sendKeys({press: 'Tab'}); // Remove, the panel's last button
    const done = [...row(ed, 'player.mute').querySelectorAll('.pan button')].find(b => b.textContent === 'Remove');
    expect(ed.shadowRoot.activeElement).to.equal(done);
    mute.scrollIntoView({block: 'start'});
    const at = () => done.getBoundingClientRect().top - box.getBoundingClientRect().top;
    // the scroll may still be animating (smooth scrolling, a loaded machine): measure once it has stopped
    let last = NaN, calm = 0;
    await until(() => { const v = at(); calm = v === last ? calm + 1 : 0; last = v; return calm >= 5; }, 3000);
    const top = at();
    const li = row(ed, 'player.mute');
    const offA = r.bind('a.first', 'Alt+1', {group: 'Playback', label: 'Above'}); // a row added above, in the same group
    r.keys.remap('player.toggle', 'Alt+P'); // a remap on the row above
    r.bind('z.late', 'Alt+L', {group: 'Late', label: 'Late'}); // a new group
    await settle();
    expect(rows(ed).map(x => x.dataset.id).slice(0, 3)).to.deep.equal(['player.toggle', 'player.mute', 'a.first']);
    offA(); // and one goes again
    r.keys.remap('player.mute', ['m', 'Alt+M']); // the row's own record grows a shortcut
    await settle();
    expect(row(ed, 'player.mute'), 'the same row').to.equal(li);
    expect(scBtn(ed, 'player.mute'), 'the same shortcut button').to.equal(mute);
    expect(row(ed, 'player.mute').querySelector('.pan button:last-child'), 'the panel stayed open').to.equal(done);
    expect(ed.shadowRoot.activeElement, 'focus stayed on the panel\'s last button').to.equal(done);
    expect(Math.abs(at() - top)).to.be.below(2, 'it stayed where it was in the scrolled view');
    await sendKeys({press: 'Escape'}); // Escape closes the panel, focus back on the shortcut
    expect(row(ed, 'player.mute').querySelector('.pan')).to.equal(null);
    expect(ed.shadowRoot.activeElement).to.equal(mute);
  });

  it('is fully keyboard operable (real keys): Tab to a shortcut, Enter, Enter, press the new one', async () => {
    ed.shadowRoot.querySelector('input').focus();
    await sendKeys({press: 'Tab'});
    expect(ed.shadowRoot.activeElement).to.equal(scBtn(ed, 'player.toggle', 0));
    await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); // K, +, then Mute's shortcut
    expect(ed.shadowRoot.activeElement).to.equal(scBtn(ed, 'player.mute'));
    await sendKeys({press: 'Enter'});
    expect(ed.shadowRoot.activeElement).to.equal($(ed, 'rec:player.mute:0'));
    await sendKeys({press: 'Enter'});
    expect($(ed, 'rec:player.mute:0').getAttribute('aria-pressed')).to.equal('true');
    await sendKeys({press: 'Control+Shift+Y'});
    await settle();
    expect(r.keys.normalize(r.keys.keysOf('player.mute')[0])).to.equal(r.keys.normalize('Mod+Shift+Y'));
    expect(ed.shadowRoot.activeElement, 'focus stays on the panel').to.equal($(ed, 'rec:player.mute:0'));
    expect($(ed, 'rec:player.mute:0').getAttribute('aria-pressed')).to.equal('false');
    // the key that finished the recording must not re-trigger the button
    await sendKeys({press: 'Space'});
    await sleep(50);
    expect($(ed, 'rec:player.mute:0').getAttribute('aria-pressed')).to.equal('true');
    await sendKeys({press: 'Escape'});
    await settle();
    expect($(ed, 'rec:player.mute:0').getAttribute('aria-pressed')).to.equal('false');
  });
});

describe('<x3-keymap-editor> with commands: user-created bindings, values and conditions', () => {
  let r, ed, km, commands, flags, keys, sort, pos;
  beforeEach(async () => {
    r = rig();
    flags = r.flags; keys = r.keys;
    commands = r.commands;
    km = Object.assign(createKeymap(r.ui, {storage: r.storage, timers: r.timers}), {css: keymap.css});
    later(() => km.dispose());
    await keys.loadReserved();
    km.load('cmds');
    flags.define('player.focused', {label: 'Player is focused'}).define('reading', {label: 'Reading'});
    sort = cell('name'); pos = cell(30);
    later(commands.register([
      {name: 'note.archive', label: 'Archive', group: 'Notes', run() {}},
      {name: 'note.secret', label: 'Secret', group: 'Notes', listed: false, run() {}},
      {name: 'note.sort', label: 'Sort by', group: 'Notes', params: [{id: 'by', type: 'choice', options: [{value: 'name', label: 'Name'}, {value: 'date', label: 'Date'}], default: sort}], run: v => sort.setValue(v.by)},
      {name: 'player.seek', label: 'Seek', group: 'Player', params: [{id: 'time', type: 'range', min: 0, max: 100, step: 5, default: pos}], when: flags.cell('player.focused'), run: v => pos.setValue(v.time)},
      {name: 'app.mystery', label: 'Mystery', group: 'App', keys: ['Alt+Y'], when: derive([], () => true), whenLabel: 'App decides', run() {}},
    ]));
    const n = ++tags;
    customElements.define(`x3-keymap-editor-c${n}`, makeEditor(window, () => ({ui: r.ui, km})));
    ed = document.createElement(`x3-keymap-editor-c${n}`);
    document.body.append(ed);
    later(() => ed.remove());
    await ed.ready;
    await settle();
  });

  it('lists every listed command, unbound ones with an Add shortcut slot; unlisted unbound ones are left out', () => {
    expect(rows(ed).map(li => li.dataset.id)).to.deep.equal(['note.archive', 'note.sort', 'player.seek', 'app.mystery']);
    expect($(ed, 'add:note.archive').textContent).to.equal('Add shortcut');
    expect($(ed, 'add:note.archive').hasAttribute('data-slot')).to.equal(true);
    expect($(ed, 'add:app.mystery').textContent).to.equal('+');
    expect($(ed, 'add:app.mystery').getAttribute('aria-label')).to.include('Mystery');
  });

  it('the Add affordance is quiet: no border on any row', () => {
    for (const b of ed.shadowRoot.querySelectorAll('.add')) expect(getComputedStyle(b).borderTopWidth).to.equal('0px');
  });

  it('adds a shortcut to an unbound command: a user record that runs it', async () => {
    let ran = 0;
    later(commands.register({name: 'note.archive', label: 'Archive', group: 'Notes', run: () => ran++}));
    await settle();
    add(ed, 'note.archive', {key: 'a', code: 'KeyA', alt: true});
    await settle();
    expect(keys.keysOf('note.archive').map(keys.normalize)).to.deep.equal([keys.normalize('Alt+A')]);
    const [u] = km.user().add;
    expect([u.command, u.keys.map(keys.normalize)]).to.deep.equal(['note.archive', [keys.normalize('Alt+A')]]);
    fire('keydown', {key: 'a', code: 'KeyA', altKey: true});
    await settle();
    expect(ran).to.equal(1);
    expect(scBtn(ed, u.id)).to.not.equal(null);
    expect(row(ed, 'note.archive').querySelector('.mine')).to.not.equal(null);
  });

  it('a one-choice-param command offers its value before saving ("Sort by: Date"), carried as the payload', async () => {
    add(ed, 'note.sort', {key: 'd', code: 'KeyD', alt: true});
    await settle();
    expect(km.user().add, 'nothing saved before the value is chosen').to.deep.equal([]);
    const sel = row(ed, 'note.sort').querySelector('.pan select');
    expect([...sel.options].map(o => o.textContent)).to.deep.equal(['Ask each time', 'Name', 'Date']);
    expect(sel.value, 'asking is the starting point').to.equal('');
    sel.value = 'date'; sel.dispatchEvent(new Event('change'));
    $(ed, 'save:note.sort').click();
    await settle();
    expect(km.user().add[0].args).to.deep.equal({by: 'date'});
    expect(keys.list({command: 'note.sort'}).find(e => e.user).label).to.equal('Sort by: Date');
    expect(row(ed, 'note.sort').querySelector('.arg').textContent).to.equal('Date');
    fire('keydown', {key: 'd', code: 'KeyD', altKey: true});
    await settle();
    expect(sort.getValue()).to.equal('date');
  });

  it('"Ask each time" saves no value: pressing the shortcut asks for the param (the commands driver\'s `ask`)', async () => {
    const asked = [];
    later(commands.configure({ask: (name, meta) => asked.push([name, meta.source])}));
    add(ed, 'note.sort', {key: 'd', code: 'KeyD', alt: true});
    await settle();
    expect(row(ed, 'note.sort').querySelector('.pan select').value).to.equal('');
    $(ed, 'save:note.sort').click();
    await settle();
    expect(km.user().add.map(u => [u.command, 'args' in u])).to.deep.equal([['note.sort', false]]);
    expect(row(ed, 'note.sort').querySelector('.arg'), 'no value shown').to.equal(null);
    fire('keydown', {key: 'd', code: 'KeyD', altKey: true});
    await settle();
    expect(asked).to.deep.equal([['note.sort', 'key']]);
    expect(sort.getValue(), 'asked, not run').to.equal('name');
  });

  it('a one-range-param command takes a value (empty asks): a seek pair, each following the command\'s when', async () => {
    flags.set('player.focused', true);
    later(() => flags.set('player.focused', false));
    for (const [k, to] of [['l', 10], ['j', 60]]) {
      add(ed, 'player.seek', {key: k, code: `Key${k.toUpperCase()}`});
      await sleep(1000); // a single key may still start a sequence: the recorder waits out the sequence delay
      const num = row(ed, 'player.seek').querySelector('.pan input[type=number]');
      expect([num.value, num.placeholder], 'empty: asked each time').to.deep.equal(['', 'Ask each time']);
      num.value = String(to); num.dispatchEvent(new Event('change'));
      $(ed, 'save:player.seek').click();
      await settle();
    }
    expect(km.user().add.map(u => u.args)).to.deep.equal([{time: 10}, {time: 60}]);
    expect([...row(ed, 'player.seek').querySelectorAll('.arg')].map(a => a.textContent)).to.deep.equal(['10', '60']);
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue()).to.equal(10);
    fire('keydown', {key: 'j', code: 'KeyJ'}); await settle();
    expect(pos.getValue()).to.equal(60);
    flags.set('player.focused', false);
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue(), 'not while the player is unfocused').to.equal(60);
  });

  it('shortcuts bind commands only: a preference has no row in the editor', async () => {
    const p = createPrefs({fields: {validate: () => null, check: f => f}, stores: {m: memoryStore()}});
    p.define({id: 'note.size', label: 'Note size', group: 'Notes', type: 'choice', options: [{value: 's', label: 'Small'}, {value: 'l', label: 'Large'}], default: 's'});
    later(() => p.dispose());
    await settle();
    expect(rows(ed).map(li => li.dataset.id)).to.not.include('note.size');
    expect(keys.list().some(e => e.command === 'note.size')).to.equal(false);
    expect(commands.has('note.size'), 'a preference is not a command').to.equal(false);
  });

  it('Advanced: pick a condition from the app\'s labelled flags; it is saved as data and works', async () => {
    let ran = 0;
    later(commands.register({name: 'note.archive', label: 'Archive', group: 'Notes', run: () => ran++}));
    await settle();
    add(ed, 'note.archive', {key: 'a', code: 'KeyA', alt: true});
    await settle();
    const id = km.user().add[0].id;
    scBtn(ed, id).click();
    const pan = () => row(ed, 'note.archive').querySelector('.pan');
    expect(pan().querySelector('details').open).to.equal(false, 'behind a disclosure');
    pan().querySelector('summary').click();
    $(ed, 'w:only').click();
    await settle();
    const flag = $(ed, 'wf:reading');
    expect(flag.closest('label').textContent).to.include('Reading');
    flag.value = 'off'; flag.dispatchEvent(new Event('change'));
    await settle();
    expect(km.user().add[0].when).to.deep.equal({all: [{not: 'reading'}]});
    expect([...scBtn(ed, id).querySelectorAll('.ctx')].map(c => c.textContent)).to.deep.equal(['Not: reading']);
    flags.set('reading', true);
    later(() => flags.set('reading', false));
    fire('keydown', {key: 'a', code: 'KeyA', altKey: true}); await settle();
    expect(ran).to.equal(0);
    flags.set('reading', false);
    fire('keydown', {key: 'a', code: 'KeyA', altKey: true}); await settle();
    expect(ran).to.equal(1);
    $(ed, 'w:same').click();
    await settle();
    expect('when' in km.user().add[0]).to.equal(false, 'Default: back to the command\'s condition');
  });

  it('an app cell condition is shown as set by the app, not editable', async () => {
    scBtn(ed, 'app.mystery').click();
    const pan = row(ed, 'app.mystery').querySelector('.pan');
    expect(pan.querySelector('details').textContent).to.include('Set by the app');
    expect(pan.querySelector('input[type=radio]')).to.equal(null);
  });

  it('real input: a recording in progress survives a command registering late and flags changing', async () => {
    scBtn(ed, 'app.mystery').focus();
    await sendKeys({press: 'Enter'}); // the panel
    const change = $(ed, 'rec:app.mystery:0');
    expect(ed.shadowRoot.activeElement).to.equal(change);
    await sendKeys({press: 'Enter'}); // recording
    expect(change.getAttribute('aria-pressed')).to.equal('true');
    later(commands.register({name: 'note.late', label: 'Late', group: 'Notes', keys: ['Alt+K'], run() {}}));
    flags.set('reading', true);
    later(() => flags.set('reading', false));
    await settle();
    expect(rows(ed).map(li => li.dataset.id)).to.include('note.late');
    expect($(ed, 'rec:app.mystery:0'), 'the same button').to.equal(change);
    expect(change.getAttribute('aria-pressed'), 'still recording').to.equal('true');
    expect(change.textContent).to.equal('Press keys…');
    expect(ed.shadowRoot.activeElement).to.equal(change);
    await sendKeys({press: 'Alt+Shift+U'});
    await settle();
    expect(keys.keysOf('app.mystery').map(keys.normalize)).to.deep.equal([keys.normalize('Alt+Shift+U')]);
    expect(change.getAttribute('aria-pressed')).to.equal('false');
    expect(ed.shadowRoot.activeElement, 'focus stays on Change keys').to.equal(change);
  });

  it('reveal(command) scrolls to the row and focuses its Add button', async () => {
    ed.reveal('player.seek');
    expect(ed.shadowRoot.activeElement).to.equal($(ed, 'add:player.seek'));
  });
});

describe('<x3-keymap-editor> on dodo', () => {
  it('shares the default dodo with <x3-preferences>: it is loaded once for both', async () => {
    const ed = document.createElement('x3-keymap-editor'), set = document.createElement('x3-preferences');
    document.body.append(ed, set);
    later(() => { ed.remove(); set.remove(); });
    await Promise.all([ed.ready, set.ready]);
    expect(!!ed.shadowRoot.querySelector('input.f') && !!set.shadowRoot.querySelector('input.filter')).to.equal(true, 'both rendered');
    expect(defaultLoads()).to.equal(1);
  });

  it('renders with the dodo instance the app passes', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    later(() => f.remove());
    await new Promise(res => { if (f.contentDocument.readyState === 'complete') res(); else f.addEventListener('load', res, {once: true}); });
    const mine = makeDodo(), seen = {n: 0};
    const passed = {...mine, reconcile: (...a) => (seen.n++, mine.reconcile(...a))};
    const u = install(f.contentDocument), loads = defaultLoads();
    later(() => u.dispose());
    const k = installKeymap(u, {dodo: passed});
    later(() => k.dispose());
    later(u.commands.register({name: 'x.one', label: 'One', group: 'X', keys: ['Alt+O'], run() {}}));
    f.contentDocument.body.innerHTML = '<x3-keymap-editor></x3-keymap-editor>';
    const el = f.contentDocument.querySelector('x3-keymap-editor');
    await el.ready;
    expect(seen.n).to.be.above(0, 'the passed instance rendered the editor');
    expect(!!el.shadowRoot.querySelector('li[data-id="x.one"] kbd')).to.equal(true);
    expect(defaultLoads()).to.equal(loads, 'the default is not loaded for it');
    expect((await dodoFor(passed)).dodo === passed).to.equal(true);
  });
});

describe('install() wiring and real keys', () => {
  it('install(ui) returns the keymap driver and defines both elements; ui gains nothing', () => {
    // plain typeof checks: a failing chai assertion would try to inspect the whole package object
    expect(typeof keymap.configure).to.equal('function');
    expect(installKeymap(base) === keymap).to.equal(true);
    expect('keymap' in base).to.equal(false);
    expect(typeof customElements.get('x3-key-hints')).to.equal('function');
    expect(typeof customElements.get('x3-keymap-editor')).to.equal('function');
    expect(keymap).to.not.have.property('css');
  });

  it('really holding Alt shows the shared <x3-key-hints>, and releasing hides it', async () => {
    const off = base.bindings.bind({id: 'wire.alt', keys: 'Alt+J', label: 'Wire test', run() {}});
    later(off);
    const prev = keymap.configure({holdDelay: {Alt: 40}}).holdDelay;
    later(() => keymap.configure({holdDelay: prev}));
    const el = document.createElement('x3-key-hints');
    document.body.append(el);
    later(() => el.remove());
    document.body.focus();
    await sendKeys({down: 'Alt'});
    await sleep(120);
    const shown = el.matches(':popover-open');
    const text = el.shadowRoot.textContent;
    await sendKeys({up: 'Alt'});
    await sleep(30);
    expect(shown).to.equal(true);
    expect(text).to.include('Wire test');
    expect(el.matches(':popover-open')).to.equal(false);
  });

  it('a real quick tap of Alt never shows anything', async () => {
    const off = base.bindings.bind({id: 'wire.tap', keys: 'Alt+J', label: 'Wire tap', run() {}});
    later(off);
    const el = document.createElement('x3-key-hints');
    document.body.append(el);
    later(() => el.remove());
    await sendKeys({press: 'Alt'});
    await sleep(600);
    expect(el.matches(':popover-open')).to.equal(false);
  });
});

/* ---------------- trial round 1 ---------------- */
const esc = target => { const e = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true, composed: true}); target.dispatchEvent(e); return e; };
const active = ed => ed.shadowRoot.activeElement;

describe('hints for assistive technology, placement and quiet cancels', () => {
  it('a polite live region announces what can follow, once per prefix; the overlay is readable', async () => {
    const r = rig();
    r.bind('go.home', 'g h', {label: 'Home'}); r.bind('go.docs', 'g d', {label: 'Docs'}); r.bind('go.on', 'g o', {label: 'On', when: 'on'});
    const el = r.hints();
    const live = () => el.shadowRoot.querySelector('[role=status]');
    expect(live(), 'the region exists before anything is announced').to.not.equal(null);
    expect(live().textContent).to.equal('');
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    expect(live().textContent).to.match(/^G: then /).and.include('H Home').and.include('D Docs').and.not.include('On');
    expect(el.shadowRoot.querySelector('ul'), 'a list in the tree').to.not.equal(null);
    live().textContent = '';
    r.flags.set('on', true); // the same prefix, re-read: not announced again
    await settle();
    expect(el.shadowRoot.querySelectorAll('li')).to.have.length(3);
    expect(live().textContent).to.equal('');
    r.keys.cancel();
    expect(el.matches(':popover-open')).to.equal(false);
    expect(live(), 'the region outlives the overlay').to.not.equal(null);
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    expect(live().textContent, 'a new sequence announces again').to.include('Home');
  });

  it('holding a modifier announces its chords too', () => {
    const r = rig();
    r.bind('a', 'Alt+A', {label: 'Apple'});
    const el = r.hints();
    down('Alt', ALT); r.timers.tick(450);
    expect(el.shadowRoot.querySelector('[role=status]').textContent).to.include('Alt+A Apple');
    up('Alt');
  });

  it('Escape, arrows and modified chords end a sequence quietly; only a plain unbound key shows the dead end', () => {
    const r = rig();
    r.bind('go.home', 'g h'); r.bind('save', 'Mod+s');
    const el = r.hints();
    for (const k of [{key: 'Escape', code: 'Escape'}, {key: 'ArrowDown', code: 'ArrowDown'}, {key: 's', code: 'KeyS', ctrlKey: true}]) {
      down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
      expect(el.matches(':popover-open')).to.equal(true);
      fire('keydown', k);
      expect(el.matches(':popover-open'), `${k.key} closes it`).to.equal(false);
      expect(el.shadowRoot.querySelector('.dead'), `${k.key}: no dead end`).to.equal(null);
    }
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    down('x', {key: 'x', code: 'KeyX'});
    expect(el.shadowRoot.querySelector('.dead')).to.not.equal(null);
  });

  it('the sequence overlay moves to the top corner when it would cover what it describes', () => {
    const r = rig();
    r.bind('go.home', 'g h');
    const el = r.hints();
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    const low = el.shadowRoot.querySelector('.card').getBoundingClientRect();
    expect(low.top, 'by default in the bottom corner').to.be.greaterThan(innerHeight / 2);
    r.keys.cancel();
    const off = r.km.avoid(prefix => (prefix === 'g' ? [new DOMRect(innerWidth - 300, innerHeight - 120, 280, 100)] : []));
    later(off);
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    const card = el.shadowRoot.querySelector('.card').getBoundingClientRect();
    expect(card.top, 'at the top corner').to.be.lessThan(innerHeight / 2);
    expect(card.right).to.be.at.most(innerWidth + 0.5);
  });

  it('it also stays clear of the focused element', () => {
    const r = rig();
    r.bind('go.home', 'g h');
    const el = r.hints();
    const b = document.createElement('button');
    b.textContent = 'focused'; b.style.cssText = 'position:fixed;inset-inline-end:8px;inset-block-end:8px;inline-size:200px;block-size:60px';
    document.body.append(b); later(() => b.remove());
    b.focus();
    down('g', {key: 'g', code: 'KeyG'}, b); r.timers.tick(300);
    expect(el.shadowRoot.querySelector('.card').getBoundingClientRect().top).to.be.lessThan(innerHeight / 2);
  });
});

describe('<x3-keymap-editor>: trial round 1', () => {
  let r, ed;
  beforeEach(async () => {
    r = rig();
    await r.keys.loadReserved();
    r.km.load('studio');
    r.bind('player.toggle', ['Space', 'k'], {group: 'Playback', label: 'Play / pause'});
    r.bind('player.mute', 'm', {group: 'Playback', label: 'Mute'});
    r.bind('go.home', 'g h', {group: 'Navigation', label: 'Go home'});
    r.bind('edit.bold', 'Mod+B', {group: 'Editing', label: 'Bold', when: 'editing'});
    ed = await r.editor();
    await settle();
  });

  it('K1/X6: a row stays one line from 22rem; below that it stacks; lines only in the wide layout', async () => {
    const li = () => row(ed, 'player.toggle'), label = () => li().firstElementChild, keys = () => li().querySelector('.keys');
    ed.style.cssText = 'display:block;inline-size:29rem';
    await frames(2);
    expect(keys().getBoundingClientRect().top, 'chips beside the label').to.be.below(label().getBoundingClientRect().bottom);
    expect(getComputedStyle(li()).borderBlockEndWidth, 'wide: a line').to.equal('1px');
    ed.style.inlineSize = '20rem';
    await frames(2);
    expect(keys().getBoundingClientRect().top, 'narrow: chips under the label').to.be.at.least(label().getBoundingClientRect().bottom - 1);
    expect(getComputedStyle(li()).borderBlockEndWidth, 'narrow: spacing, no line').to.equal('0px');
  });

  it('K3: an unbound row shows a muted plain Add shortcut, a bound row the +', async () => {
    r.bind('x.none', [], {group: 'Playback', label: 'Nothing'});
    r.commands.register({name: 'x.cmd', label: 'Cmd', group: 'Playback', run() {}});
    await settle();
    const b = $(ed, 'add:x.cmd');
    expect(b.className).to.include('x3-plain');
    expect(b.textContent).to.equal('Add shortcut');
    expect(getComputedStyle(b).opacity).to.equal('1');
    expect(getComputedStyle(b).color, 'muted, not the accent').to.equal(getComputedStyle($(ed, 'add:player.mute')).color);
    expect($(ed, 'add:player.mute').textContent).to.equal('+');
    expect($(ed, 'add:player.mute').className).to.include('x3-quiet');
  });

  it('K4: the chip panel has no lead-in, no tint, is named by its chip and indented', async () => {
    scBtn(ed, 'player.mute').click();
    await settle();
    const pan = row(ed, 'player.mute').querySelector('.pan'), chip = scBtn(ed, 'player.mute');
    expect(pan.firstElementChild.tagName, 'no "keys for label" line').to.equal('DETAILS');
    expect(pan.textContent).to.not.include('Mute');
    expect(pan.getAttribute('aria-labelledby')).to.equal(chip.id);
    expect(chip.getAttribute('aria-expanded')).to.equal('true');
    expect(getComputedStyle(pan).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(pan.getBoundingClientRect().left).to.be.above(row(ed, 'player.mute').getBoundingClientRect().left + 8);
  });

  it('K5: the inline editor is a named region with no visible heading and a boxed field', async () => {
    const main = ed.shadowRoot.firstElementChild;
    expect(main.getAttribute('role')).to.equal('region');
    expect(main.getAttribute('aria-label')).to.equal('Keyboard shortcuts');
    expect(ed.shadowRoot.querySelector('h1,h2,h4')).to.equal(null);
    const f = ed.shadowRoot.querySelector('.f');
    expect(getComputedStyle(f).borderTopWidth).to.equal('1px');
    expect(getComputedStyle(f).borderTopColor).to.not.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(ed.shadowRoot.querySelector('.ff')).borderBlockEndWidth, 'no rule under it').to.equal('0px');
  });

  it('region="none": no region of its own (the host names it); the field stays boxed and labelled', async () => {
    const parent = ed.parentNode;
    ed.remove();
    ed.setAttribute('region', 'none');
    parent.append(ed);
    await ed.ready;
    const main = ed.shadowRoot.firstElementChild, f = ed.shadowRoot.querySelector('.f');
    expect(main.hasAttribute('role')).to.equal(false);
    expect(main.hasAttribute('aria-label')).to.equal(false);
    expect(f.getAttribute('aria-label')).to.equal('Search keyboard shortcuts');
    expect(getComputedStyle(f).borderTopColor, 'not flat').to.not.equal('rgba(0, 0, 0, 0)');
  });

  it('Reset all asks first (naming the count), Cancel changes nothing, and focus returns to it', async () => {
    rec(ed, 'player.mute', {key: 'u', code: 'KeyU', ctrl: true});
    rec(ed, 'go.home', {key: 'b', code: 'KeyB', ctrl: true, alt: true});
    await settle();
    $(ed, 'all').focus();
    $(ed, 'all').click();
    expect(await until(() => document.querySelector('dialog[open]'), 3000)).to.equal(true);
    expect(document.querySelector('dialog[open]').textContent).to.include('2 saved changes');
    expect(Object.keys(r.km.user().change), 'nothing yet').to.have.length(2);
    await confirmReset(false);
    expect(Object.keys(r.km.user().change)).to.have.length(2);
    expect(active(ed), 'focus back on Reset all').to.equal($(ed, 'all'));
  });

  it('after Reset all: an inline Undo takes focus, restores everything, and goes with the next edit', async () => {
    rec(ed, 'player.mute', {key: 'u', code: 'KeyU', ctrl: true});
    await settle();
    const before = r.km.user();
    $(ed, 'all').click();
    await confirmReset();
    expect(r.km.user().change).to.deep.equal({});
    expect($(ed, 'undo'), 'Undo is offered').to.not.equal(null);
    expect(active(ed), 'focus on Undo, not body').to.equal($(ed, 'undo'));
    expect(say(ed)).to.equal('All shortcuts reset');
    $(ed, 'undo').click();
    await settle();
    expect(r.km.user()).to.deep.equal(before);
    expect(r.keys.keysOf('player.mute').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Ctrl+U')]);
    expect($(ed, 'undo')).to.equal(null);
    expect(active(ed), 'focus on Reset all').to.equal($(ed, 'all'));
    $(ed, 'all').click();
    await confirmReset();
    expect($(ed, 'undo')).to.not.equal(null);
    rec(ed, 'go.home', {key: 'b', code: 'KeyB', ctrl: true, alt: true}); // the next edit
    await settle();
    expect($(ed, 'undo'), 'Undo ends with the next edit').to.equal(null);
  });

  it('with a toast driver, Undo goes there instead of inline', async () => {
    const shown = [];
    const rr = rig();
    const km2 = createKeymap(rr.ui, {storage: memory(), timers: rr.timers, toast: {show: (m, o) => shown.push([m, o])}});
    later(() => km2.dispose());
    rr.bind('x', 'Alt+X', {label: 'X', group: 'G'});
    await rr.keys.loadReserved();
    const n = ++tags;
    customElements.define(`x3-keymap-editor-u${n}`, makeEditor(window, () => ({ui: rr.ui, km: km2})));
    const e2 = document.createElement(`x3-keymap-editor-u${n}`);
    document.body.append(e2); later(() => e2.remove());
    await e2.ready; await settle();
    km2.change('x', {keys: ['Alt+Y']});
    await settle();
    $(e2, 'all').click();
    await confirmReset();
    expect($(e2, 'undo'), 'no inline Undo').to.equal(null);
    expect(shown).to.have.length(1);
    expect(rr.keys.keysOf('x')).to.deep.equal(['Alt+X']);
    shown[0][1].undo();
    await settle();
    expect(rr.keys.keysOf('x').map(rr.keys.normalize)).to.deep.equal([rr.keys.normalize('Alt+Y')]);
  });

  it('focus lands on a control after a row Reset, a Remove and a clash, never on body', async () => {
    rec(ed, 'player.mute', {key: 'u', code: 'KeyU', ctrl: true});
    await settle();
    $(ed, 'reset:player.mute').focus();
    $(ed, 'reset:player.mute').click();
    await settle();
    expect(active(ed), 'after Reset: the row\'s Add button').to.equal($(ed, 'add:player.mute'));

    scBtn(ed, 'player.toggle', 1).click();
    $(ed, 'rm:player.toggle:1').click();
    await settle();
    expect(active(ed), 'after Remove').to.equal($(ed, 'add:player.toggle'));

    r.bind('a.one', 'Alt+Q', {label: 'One', group: 'Dups'}); r.bind('a.two', 'Alt+W', {label: 'Two', group: 'Dups'});
    await settle();
    rec(ed, 'a.two', {key: 'q', code: 'KeyQ', alt: true}); // change flow: the prompt replaces the panel
    await settle();
    expect(active(ed), 'the prompt\'s first action').to.equal($(ed, 'use:a.two'));
    esc($(ed, 'use:a.two'));
    await settle();
    expect(active(ed), 'back on the recorder after Cancel').to.equal($(ed, 'rec:a.two:0'));
    $(ed, 'rm:a.two:0').click(); // now unbound: the add flow
    await settle();
    add(ed, 'a.two', {key: 'q', code: 'KeyQ', alt: true});
    await settle();
    expect(active(ed), 'the add flow too').to.equal($(ed, 'use:a.two'));
  });

  it('Escape in the clash prompt cancels it and in a filled filter clears it (consumed); an empty filter lets it through', async () => {
    r.bind('a.one', 'Alt+Q', {label: 'One', group: 'Dups'}); r.bind('a.two', 'Alt+W', {label: 'Two', group: 'Dups'});
    await settle();
    rec(ed, 'a.two', {key: 'q', code: 'KeyQ', alt: true});
    await settle();
    const e = esc($(ed, 'use:a.two'));
    expect(e.defaultPrevented, 'consumed').to.equal(true);
    await settle();
    expect(row(ed, 'a.two').querySelector('.msg')).to.equal(null);
    expect(r.keys.keysOf('a.two')).to.deep.equal(['Alt+W']);
    const f = ed.shadowRoot.querySelector('input[type=search]');
    f.value = 'mute'; f.dispatchEvent(new Event('input'));
    await settle();
    expect(rows(ed)).to.have.length(1);
    expect(esc(f).defaultPrevented, 'consumed while it clears').to.equal(true);
    await settle();
    expect(f.value).to.equal('');
    expect(rows(ed).length).to.be.greaterThan(1);
    expect(esc(f).defaultPrevented, 'an empty filter: the dialog may close').to.equal(false);
  });

  it('a refused chord says why and keeps recording; the next valid chord is taken', async () => {
    rec(ed, 'player.mute', {key: 'w', code: 'KeyW', ctrl: true});
    await settle();
    expect(row(ed, 'player.mute').querySelector('.msg').textContent).to.include('closes the tab');
    expect($(ed, 'rec:player.mute:0').getAttribute('aria-pressed'), 'still recording').to.equal('true');
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
    press({key: 'u', code: 'KeyU', ctrl: true});
    await settle();
    expect(r.keys.keysOf('player.mute').map(r.keys.normalize)).to.deep.equal([r.keys.normalize('Ctrl+U')]);
    expect(row(ed, 'player.mute').querySelector('.msg'), 'the refusal is gone').to.equal(null);
  });

  it('refuses the tab, window and developer-tools chords a browser takes', async () => {
    const mac = rig({mac: true});
    await mac.keys.loadReserved();
    mac.bind('x', 'Alt+X', {label: 'X', group: 'G'});
    const ed2 = await mac.editor();
    await settle();
    for (const p of [{key: 'PageDown', code: 'PageDown', ctrl: true}, {key: '}', code: 'BracketRight', meta: true}, {key: 'i', code: 'KeyI', meta: true, alt: true}, {key: '`', code: 'Backquote', meta: true}]) {
      rec(ed2, 'x', p);
      await settle();
      expect(row(ed2, 'x').querySelector('.msg')?.textContent, JSON.stringify(p)).to.include('cannot be used');
      expect(mac.keys.keysOf('x')).to.deep.equal(['Alt+X']);
      press({key: 'Escape', code: 'Escape'});
      await settle();
    }
  });

  it('after a plain key the recorder shows it with … while it waits for a second key', async () => {
    rec(ed, 'player.mute', {key: 'q', code: 'KeyQ'});
    await settle();
    const b = $(ed, 'rec:player.mute:0');
    expect(b.textContent).to.match(/Q\s*…/);
    expect(say(ed)).to.include('waiting for a second key');
    press({key: 'Escape', code: 'Escape'});
    await settle();
    expect(r.keys.keysOf('player.mute')).to.deep.equal(['m']);
  });

  it('a shortcut\'s name carries its condition and whether it is live here', async () => {
    const name = () => scBtn(ed, 'edit.bold').getAttribute('aria-label');
    expect(name()).to.match(/for Bold, only when .*editing.*, inactive here$/i);
    r.flags.set('editing', true);
    await settle();
    expect(name()).to.match(/only when/i);
    expect(name()).to.not.match(/inactive/);
    expect(scBtn(ed, 'player.mute').getAttribute('aria-label'), 'no condition, no suffix').to.not.match(/only when|inactive/);
  });

  it('a sequence keeps its left-to-right order in a right-to-left page', async () => {
    document.documentElement.dir = 'rtl';
    later(() => { document.documentElement.dir = ''; });
    await settle();
    const [a, b] = [...scBtn(ed, 'go.home').querySelectorAll('kbd')].map(k => k.getBoundingClientRect());
    expect(a.left, 'G, then H').to.be.lessThan(b.left);
  });

  it('shortcut buttons meet the target size: 2 rem on a fine pointer, --x3-hit on a coarse one', async () => {
    rec(ed, 'player.mute', {key: 'u', code: 'KeyU', ctrl: true}); // a Reset button
    await settle();
    scBtn(ed, 'player.toggle').click(); // a panel: Advanced summary, radios, panel buttons
    await settle();
    ed.shadowRoot.querySelector('summary').click();
    await settle();
    const sized = min => {
      const bad = [];
      for (const sel of ['.add', '.k', '[data-f^="reset:"]', 'summary', '.pan label', '.pan button']) for (const e of ed.shadowRoot.querySelectorAll(sel)) {
        const b = e.getBoundingClientRect();
        if (b.height < min - 0.5 || (sel === '.add' && b.width < min - 0.5)) bad.push(`${sel} ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      return bad;
    };
    expect(sized(32), 'fine').to.deep.equal([]);
    ed.style.setProperty('--x3-hit', '44px'); // what a coarse pointer sets
    later(() => ed.style.removeProperty('--x3-hit'));
    await frames(2);
    expect(sized(44), 'coarse').to.deep.equal([]);
  });

  describe('without a keyboard (a touch-only device)', () => {
    const real = window.matchMedia;
    afterEach(() => { window.matchMedia = real; });
    const touchOnly = () => { window.matchMedia = q => (/any-pointer/.test(q) ? {matches: false, media: q, addEventListener() {}, removeEventListener() {}} : real.call(window, q)); };

    it('renders no Add or Change keys, a one-line note at the top, chips as text, Remove kept; a key press brings the controls back', async () => {
      touchOnly();
      const e2 = await r.editor();
      await settle();
      expect(e2.shadowRoot.querySelectorAll('.add'), 'no + and no Add shortcut').to.have.length(0);
      expect($(e2, 'add:player.mute')).to.equal(null);
      const note = e2.shadowRoot.querySelector('.note');
      expect(note.textContent).to.include('needs a keyboard');
      expect(note.previousElementSibling.classList.contains('ff'), 'the note sits right under the search row').to.equal(true);
      expect(note.getClientRects()[0].height, 'one line').to.be.below(40);
      expect(scBtn(e2, 'player.toggle', 1), 'chips stay').to.not.equal(null);
      scBtn(e2, 'player.toggle', 1).click();
      expect($(e2, 'rec:player.toggle:1'), 'no Change keys').to.equal(null);
      $(e2, 'rm:player.toggle:1').click();
      await settle();
      expect(r.keys.keysOf('player.toggle'), 'Remove works').to.deep.equal(['Space']);
      fire('keydown', {key: 'Tab', code: 'Tab'});
      await settle();
      expect($(e2, 'add:player.mute'), 'a keyboard has been seen').to.not.equal(null);
      expect(e2.shadowRoot.querySelector('.note'), 'the keyboard note is over').to.equal(null);
    });

    it('typing in the filter (a soft keyboard) is not evidence of a keyboard', async () => {
      touchOnly();
      const e2 = await r.editor();
      const f = e2.shadowRoot.querySelector('input[type=search]');
      f.dispatchEvent(new KeyboardEvent('keydown', {key: 'a', bubbles: true, composed: true}));
      await settle();
      expect($(e2, 'add:player.mute')).to.equal(null);
    });
  });

  it('a second tap on the recorder cancels (a pointerdown on it alone does not), and a pointerdown elsewhere cancels too', async () => {
    $(ed, 'add:player.mute').click();
    await settle();
    const again = $(ed, 'add:player.mute');
    expect(again.getAttribute('aria-pressed')).to.equal('true');
    again.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true})); // a tap: pointerdown, then click
    expect(again.getAttribute('aria-pressed'), 'pointerdown on the recorder alone does not end it').to.equal('true');
    again.click();
    await settle();
    expect($(ed, 'add:player.mute').getAttribute('aria-pressed'), 'the click ended it').to.equal('false');
    expect(active(ed), 'focus stays on the recorder button').to.equal($(ed, 'add:player.mute'));
    $(ed, 'add:player.mute').click();
    await settle();
    document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true}));
    await settle();
    expect($(ed, 'add:player.mute').getAttribute('aria-pressed')).to.equal('false');
  });
});

describe('<x3-keymap-editor> with commands: trial round 1', () => {
  let r, ed, km, commands, flags, keys;
  beforeEach(async () => {
    r = rig();
    flags = r.flags; keys = r.keys;
    commands = r.commands;
    km = Object.assign(createKeymap(r.ui, {storage: r.storage, timers: r.timers}), {css: keymap.css});
    later(() => km.dispose());
    await keys.loadReserved();
    km.load('cmds');
    flags.define('reading', {label: 'Reading'});
    const pos = cell(30);
    later(commands.register([
      {name: 'note.archive', label: 'Archive', group: 'Notes', run() {}},
      {name: 'player.seek', label: 'Seek', group: 'Player', params: [{id: 'time', type: 'range', min: 0, max: 100, step: 5, default: pos}], run: v => pos.setValue(v.time)},
      {name: 'note.keep', label: 'Keep', group: 'Notes', keys: ['Alt+K'], run() {}},
    ]));
    const n = ++tags;
    customElements.define(`x3-keymap-editor-d${n}`, makeEditor(window, () => ({ui: r.ui, km})));
    ed = document.createElement(`x3-keymap-editor-d${n}`);
    document.body.append(ed);
    later(() => ed.remove());
    await ed.ready;
    await settle();
  });

  it('"Only when…" stores nothing until a flag is chosen, and clearing the flag stores nothing again', async () => {
    scBtn(ed, 'note.keep').click();
    row(ed, 'note.keep').querySelector('summary').click();
    $(ed, 'w:only').click();
    await settle();
    expect(km.user().change, 'nothing stored, so the row is not Customised').to.deep.equal({});
    expect(row(ed, 'note.keep').querySelector('.mine')).to.equal(null);
    expect($(ed, 'w:only').checked, 'the choice stays shown').to.equal(true);
    const flag = $(ed, 'wf:reading');
    flag.value = 'on'; flag.dispatchEvent(new Event('change'));
    await settle();
    expect(km.user().change['note.keep']?.when).to.deep.equal({all: ['reading']});
    flag.value = ''; flag.dispatchEvent(new Event('change'));
    await settle();
    expect(JSON.stringify(km.user())).to.not.include('"all":[]');
    expect(JSON.stringify(km.user())).to.not.include('"when"');
    expect(row(ed, 'note.keep').querySelector('.mine'), 'not Customised by an empty condition').to.equal(null);
  });

  it('Enter in the value field saves the new shortcut with that value', async () => {
    add(ed, 'player.seek', {key: 'l', code: 'KeyL'});
    await sleep(1000); // a single key may still start a sequence: the recorder waits out the sequence delay
    const num = row(ed, 'player.seek').querySelector('.pan input[type=number]');
    num.value = '30';
    const e = new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true, composed: true});
    num.dispatchEvent(e);
    await settle();
    expect(km.user().add.map(u => u.args)).to.deep.equal([{time: 30}]);
    expect(e.defaultPrevented).to.equal(true);
    expect(row(ed, 'player.seek').querySelector('.pan'), 'the draft closed').to.equal(null);
  });

  it('a sequence\'s shortcut button names its first chord, for the overlay to avoid', async () => {
    km.add({command: 'note.archive', keys: ['g a']});
    await settle();
    const btn = ed.shadowRoot.querySelector('.k[data-first]');
    expect(btn.dataset.first).to.equal('g');
    expect(km.avoided('g').length).to.be.greaterThan(0);
    expect(km.avoided('x')).to.deep.equal([]);
  });
});

describe('keymap.edit(): the search row stays pinned', () => {
  const longList = () => {
    const offs = [];
    for (let i = 0; i < 40; i++) offs.push(base.bindings.bind({id: `pin.${i}`, keys: `Alt+Shift+${i % 10}`, label: `Row ${i}`, group: 'Pins', run() {}}));
    later(() => offs.forEach(o => o()));
  };
  const open = async () => {
    const done = keymap.edit();
    await until(() => document.querySelector('dialog[open] x3-keymap-editor'));
    const d = document.querySelector('dialog[open]'), ed = d.querySelector('x3-keymap-editor');
    await ed.ready; await settle();
    return {d, ed, done};
  };

  it('the search field and Done keep their place while the list scrolls; no visible title', async () => {
    longList();
    const {d, ed, done} = await open();
    d.style.maxBlockSize = '260px';
    d.style.overflowY = 'auto';
    await frames(2);
    const f = ed.shadowRoot.querySelector('input[type=search]'), ok = d.querySelector('button[slot=end]');
    expect(ok.textContent).to.equal('Done');
    expect(ok.className, 'quiet weight, never the primary').to.equal('x3-secondary');
    expect(d.querySelector('h2'), 'no title').to.equal(null);
    expect(f.placeholder, 'the placeholder says what this is').to.equal('Search keyboard shortcuts');
    expect(d.getAttribute('aria-label'), 'the dialog keeps its name').to.equal('Keyboard shortcuts');
    expect(d.hasAttribute('aria-labelledby')).to.equal(false);
    expect(getComputedStyle(f.closest('.ff')).position).to.equal('sticky');
    expect(d.scrollHeight).to.be.greaterThan(d.clientHeight + 100);
    d.scrollTop = 300;
    await frames(2);
    const top = d.getBoundingClientRect().top + d.clientTop, fr = f.getBoundingClientRect(), okr = ok.getBoundingClientRect();
    expect(fr.top, 'the field stays at the top').to.be.within(top, top + 60);
    expect(okr.top, 'Done stays inside the visible area').to.be.within(top, top + 60);
    expect(fr.right, 'Done beside the field').to.be.below(okr.left + 1);
    d.close();
    await done;
  });

  it('X3: in the dialog the search field is flat, with a line only while results follow', async () => {
    longList();
    const {d, ed, done} = await open();
    const f = ed.shadowRoot.querySelector('.f'), ff = ed.shadowRoot.querySelector('.ff');
    expect(ed.hasAttribute('flat')).to.equal(true);
    expect(getComputedStyle(f).borderTopColor, 'no box').to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(f).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(ff).borderBlockEndWidth, 'results follow: a line').to.equal('1px');
    expect(ed.shadowRoot.firstElementChild.hasAttribute('role'), 'the dialog names itself').to.equal(false);
    f.value = 'zzzzzz'; f.dispatchEvent(new Event('input'));
    await frames(2);
    expect(getComputedStyle(ff).borderBlockEndWidth, 'no results: no line').to.equal('0px');
    d.close();
    await done;
  });

  it('K1: the 32rem dialog keeps a row on one line', async () => {
    longList();
    const {d, ed, done} = await open();
    const li = ed.shadowRoot.querySelector('li'), lab = li.firstElementChild.getBoundingClientRect(), keys = li.querySelector('.keys').getBoundingClientRect();
    expect(keys.top, 'chips beside the label').to.be.below(lab.bottom);
    d.close();
    await done;
  });

  it('on a phone sheet the header stays above the on-screen keyboard', async () => {
    longList();
    const root = document.documentElement;
    await setViewport({width: 390, height: 844});
    later(() => setViewport({width: 800, height: 600}));
    later(() => root.style.removeProperty('--x3-keyboard-inset'));
    const {d, ed, done} = await open();
    expect(d.dataset.presentation, 'a phone sheet').to.equal('sheet');
    root.style.setProperty('--x3-keyboard-inset', '300px');
    await until(() => Math.abs(d.getBoundingClientRect().bottom - (innerHeight - 300)) < 2, 3000);
    const f = ed.shadowRoot.querySelector('input[type=search]'), r = d.getBoundingClientRect();
    expect(r.bottom, 'the dialog ends above the keyboard').to.be.at.most(innerHeight - 300 + 2);
    expect(r.top).to.be.at.least(-1);
    d.scrollTop = 400;
    await frames(2);
    expect(f.getBoundingClientRect().top, 'the field is visible').to.be.at.least(r.top - 1);
    expect(f.getBoundingClientRect().bottom).to.be.below(innerHeight - 300);
    d.close();
    await done;
  });
});

/* ---------------- trial round 2 ---------------- */
describe('<x3-keymap-editor>: trial round 2', () => {
  let r, ed, km, commands, flags, keys, pos;
  const real = window.matchMedia;
  afterEach(() => { window.matchMedia = real; document.documentElement.dir = ''; });
  const touchOnly = () => { window.matchMedia = q => (/any-pointer/.test(q) ? {matches: false, media: q, addEventListener() {}, removeEventListener() {}} : real.call(window, q)); };
  const open = async () => {
    const n = ++tags;
    customElements.define(`x3-keymap-editor-r${n}`, makeEditor(window, () => ({ui: r.ui, km})));
    const el = document.createElement(`x3-keymap-editor-r${n}`);
    document.body.append(el);
    later(() => el.remove());
    await el.ready; await settle();
    return el;
  };
  const text = (el, id) => el.shadowRoot.getElementById(id)?.textContent;
  const clash = () => { const seen = new Map(); for (const e of keys.list()) for (const k of e.keys) { const n = keys.normalize(k); if (seen.has(n) && seen.get(n) !== e.id) return [n, seen.get(n), e.id]; seen.set(n, e.id); } return null; };
  beforeEach(async () => {
    r = rig();
    flags = r.flags; keys = r.keys;
    commands = r.commands;
    km = Object.assign(createKeymap(r.ui, {storage: r.storage, timers: r.timers}), {css: keymap.css});
    later(() => km.dispose());
    await keys.loadReserved();
    km.load('r2');
    flags.define('reading', {label: 'Reading'}).define('recording', {label: 'Recording'});
    pos = cell(60);
    later(commands.register([
      {name: 'rec.toggle', label: 'Record', group: 'Recorder', keys: ['Alt+R'], run() {}},
      {name: 'rec.seek', label: 'Seek', group: 'Recorder', params: [{id: 'time', type: 'range', min: 0, max: 300, step: 5, default: pos, format: v => `${v} s`}],
        keys: [{keys: 'l', args: {time: 10}}, {keys: 'j', args: {time: 290}}], run: v => pos.setValue(v.time)},
      {name: 'rec.export', label: 'Export', group: 'Recorder', run() {}},
      {name: 'rec.mark', label: 'Mark', group: 'Recorder', keys: ['Alt+K'], when: flags.cell('recording'), run() {}},
    ]));
    ed = await open();
  });
  const seekBtn = i => row(ed, 'rec.seek').querySelectorAll('.k')[i];
  const recOf = b => $(ed, `rec:${b.dataset.f.split(':')[1]}:0`);
  const group = () => row(ed, 'rec.seek').querySelector('.msg[role=group]');

  it('a clash is a group named by its message, and its actions say what they take; Cancel clears the announcement', async () => {
    seekBtn(1).click();
    recOf(seekBtn(1)).click();
    press({key: 'r', code: 'KeyR', alt: true});
    await settle();
    const g = group();
    expect(g, 'a labelled group').to.not.equal(null);
    expect(text(ed, g.getAttribute('aria-labelledby'))).to.include('Alt+R').and.include('Record');
    const use = $(ed, 'use:rec.seek');
    expect(use.getAttribute('aria-describedby')).to.equal(g.getAttribute('aria-labelledby'));
    expect(use.getAttribute('aria-label')).to.include('Use here').and.include('Alt+R').and.include('Record');
    expect(say(ed)).to.include('already used');
    g.querySelector('button:last-of-type').click();
    await settle();
    expect(say(ed), 'no stale clash text').to.equal('');
  });

  it('a refusal is the description of the recorder', async () => {
    $(ed, 'add:rec.export').click();
    press({key: 'w', code: 'KeyW', ctrl: true});
    await settle();
    const id = $(ed, 'add:rec.export').getAttribute('aria-describedby');
    expect(id).to.be.a('string');
    expect(text(ed, id)).to.include('cannot be used');
    press({key: 'Escape', code: 'Escape'});
    await settle();
    expect($(ed, 'add:rec.export').getAttribute('aria-describedby'), 'back to saying it has no shortcut').to.equal('ns:rec.export');
  });

  it('Reset after a swap puts the swap back instead of leaving two commands on one chord', async () => {
    seekBtn(1).click();
    recOf(seekBtn(1)).click();
    press({key: 'r', code: 'KeyR', alt: true});
    await settle();
    row(ed, 'rec.seek').querySelectorAll('.msg button')[1].click(); // Swap
    await settle();
    expect(keys.keysOf('rec.toggle').map(keys.normalize), 'Record has J now').to.deep.equal(['j']);
    $(ed, 'reset:rec.toggle').click();
    await settle();
    expect(clash(), 'no two records share a chord').to.equal(null);
    expect(keys.keysOf('rec.toggle').map(keys.normalize)).to.deep.equal([keys.normalize('Alt+R')]);
    expect(keys.list({command: 'rec.seek'}).flatMap(e => e.keys.map(keys.normalize)).sort()).to.deep.equal(['j', 'l']);
    expect(row(ed, 'rec.toggle').querySelector('.msg').textContent, 'it says what else moved').to.include('Seek');
    expect(km.user().change, 'nothing is left customised').to.deep.equal({});
    expect(document.activeElement).to.equal(ed);
  });

  it('Reset leaves a shortcut the user created in place, minus the chord it would clash on', async () => {
    km.change('rec.toggle', {keys: ['Alt+Q']});
    km.add({command: 'rec.export', keys: ['Alt+R', 'Alt+E']});
    await settle();
    $(ed, 'reset:rec.toggle').click();
    await settle();
    expect(clash()).to.equal(null);
    expect(keys.keysOf('rec.toggle').map(keys.normalize)).to.deep.equal([keys.normalize('Alt+R')]);
    expect(keys.list({command: 'rec.export'}).flatMap(e => e.keys.map(keys.normalize)), 'Export keeps its other key').to.deep.equal([keys.normalize('Alt+E')]);
  });

  it('the value of an app shortcut saves, persists, marks the row Customised and Reset brings the app\'s value back', async () => {
    const l = seekBtn(0);
    l.click();
    const num = row(ed, 'rec.seek').querySelector('.pan input[type=number]');
    expect(num.value, 'the record\'s own value').to.equal('10');
    num.value = '150'; num.dispatchEvent(new Event('change'));
    await settle();
    const id = l.dataset.f.split(':')[1];
    expect(km.user().change[id]).to.deep.equal({args: {time: 150}});
    expect(parseLayer(r.storage.data[storageKey('r2')]).layer.change[id].args).to.deep.equal({time: 150});
    expect(row(ed, 'rec.seek').querySelector('.mine'), 'Customised').to.not.equal(null);
    expect(row(ed, 'rec.seek').querySelector('.arg').textContent).to.equal('150 s');
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue(), 'the shortcut runs with the new value').to.equal(150);
    pos.setValue(0);
    km.load('r2'); await settle(); // read back from storage
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue(), 'after a reload').to.equal(150);
    $(ed, 'reset:rec.seek').click();
    await settle();
    expect(km.user().change).to.deep.equal({});
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue()).to.equal(10);
  });

  describe('without a keyboard', () => {
    beforeEach(async () => { touchOnly(); ed = await open(); });

    it('a keyboard seen anywhere counts for every editor of the session, Alt+Enter included', async () => {
      expect(km.keyboard).to.equal(false);
      expect($(ed, 'add:rec.export')).to.equal(null);
      const input = document.createElement('input'); // the palette's field: typing in it is nothing, Alt+Enter is
      document.body.append(input); later(() => input.remove());
      fire('keydown', {key: 'a', code: 'KeyA'}, input);
      expect(km.keyboard, 'typing in a field').to.equal(false);
      fire('keydown', {key: 'Enter', code: 'Enter', altKey: true}, input);
      expect(km.keyboard).to.equal(true);
      await settle();
      expect($(ed, 'add:rec.export'), 'the open editor follows').to.not.equal(null);
      const second = await open();
      expect($(second, 'add:rec.export'), 'one opened afterwards starts with it').to.not.equal(null);
    });

    it('a refusal is not cleared by a key being seen', async () => {
      km.reserve('Alt+Q', 'taken');
      fire('keydown', {key: 'Shift', code: 'ShiftLeft', shiftKey: true});
      await settle();
      $(ed, 'add:rec.export').click();
      await settle();
      press({key: 'q', code: 'KeyQ', alt: true});
      await settle();
      expect(row(ed, 'rec.export').querySelector('.msg').textContent).to.include('taken');
      press({key: 'Escape', code: 'Escape'});
    });

    it('reveal(command) with no Add button leaves the editor alone', async () => {
      ed.reveal('rec.export');
      await settle();
      expect($(ed, 'add:rec.export')).to.equal(null);
    });

    it('after Remove and Reset focus stays in the row, never on body', async () => {
      km.change('rec.mark', {keys: ['Alt+M']});
      await settle();
      seekBtn(1).click();
      $(ed, `rm:${seekBtn(1).dataset.f.split(':')[1]}:0`).click();
      await settle();
      expect(active(ed), 'after Remove').to.equal(ed.shadowRoot.querySelector('.f'));
      $(ed, 'reset:rec.mark').focus();
      $(ed, 'reset:rec.mark').click();
      await settle();
      expect(active(ed), 'after Reset').to.equal(ed.shadowRoot.querySelector('.f'));
      expect(document.activeElement).to.equal(ed);
    });

    it('a shortcut panel offers Remove but no Change keys', async () => {
      seekBtn(0).click();
      await settle();
      expect(row(ed, 'rec.seek').querySelector('.pan [data-f^="rm:"]')).to.not.equal(null);
      expect(row(ed, 'rec.seek').querySelector('.pan [data-f^="rec:"]')).to.equal(null);
    });
  });

  it('the condition builder is a named group that says what Default means, with flag choices only under "Only when…"', async () => {
    row(ed, 'rec.mark').querySelector('.k').click();
    let li = row(ed, 'rec.mark');
    li.querySelector('summary').click();
    expect(li.querySelector('legend').textContent).to.equal('When this shortcut works');
    expect(li.querySelector('fieldset').contains($(ed, 'w:same'))).to.equal(true);
    expect($(ed, 'w:same').parentElement.textContent, 'the app\'s own condition, named').to.include('Same as the app').and.include('Recording');
    expect(li.querySelector('[data-f^="wf:"]'), 'no flag rows until asked').to.equal(null);
    row(ed, 'rec.mark').querySelector('.k').click(); // close
    // a command with no condition says it works everywhere
    km.add({command: 'rec.export', keys: ['Alt+X']});
    await settle();
    const ex = row(ed, 'rec.export');
    ex.querySelector('.k').click();
    ex.querySelector('summary').click();
    expect($(ed, 'w:same').parentElement.textContent).to.equal('Works everywhere the command does');
    $(ed, 'w:only').click();
    await settle();
    expect(ex.querySelectorAll('[data-f^="wf:"]'), 'both flags').to.have.length(2);
    expect(ex.querySelector('[data-f="wm"]'), 'no all/any for fewer than two flags').to.equal(null);
    expect([...$(ed, 'wf:reading').options].map(o => o.textContent)).to.deep.equal(['Either', 'yes', 'no']);
    for (const f of ['reading', 'recording']) { const s = $(ed, `wf:${f}`); s.value = 'on'; s.dispatchEvent(new Event('change')); await settle(); }
    const m = $(ed, 'wm');
    expect(m.parentElement.textContent, 'a visible label').to.match(/^Match/);
    expect([...m.options].map(o => o.textContent)).to.deep.equal(['All of these', 'Any of these']);
    $(ed, 'w:same').click();
    await settle();
    expect(ex.querySelector('[data-f^="wf:"]'), 'hidden again, not just disabled').to.equal(null);
    expect(ex.querySelector('[data-f="wm"]')).to.equal(null);
  });

  it('the pending first chord is a visible keycap even where core hides keycaps in buttons (touch)', async () => {
    const hide = new CSSStyleSheet(); hide.replaceSync(':where(button,[role=menuitem]) kbd{display:none}'); // core's rule without a fine pointer
    ed.shadowRoot.adoptedStyleSheets = [...ed.shadowRoot.adoptedStyleSheets, hide];
    $(ed, 'add:rec.export').click();
    await settle();
    press({key: 'q', code: 'KeyQ'});
    await settle();
    const k = $(ed, 'add:rec.export').querySelector('kbd');
    expect(k.textContent).to.equal('Q');
    expect(k.getBoundingClientRect().width, 'shown').to.be.greaterThan(0);
    press({key: 'Escape', code: 'Escape'});
  });

  it('the condition builder names the flags group, labels Match visibly after the flags, and offers one "everywhere" for a command with no condition', async () => {
    km.add({command: 'rec.export', keys: ['Alt+X']});
    await settle();
    const ex = row(ed, 'rec.export');
    ex.querySelector('.k').click();
    ex.querySelector('summary').click();
    expect(ex.querySelectorAll('[name=w]'), 'Works everywhere / Only when…').to.have.length(2);
    expect(ex.textContent).to.not.include('Everywhere');
    $(ed, 'w:only').click();
    await settle();
    const g = $(ed, 'wf:reading').closest('fieldset');
    expect(g.querySelector('legend').textContent).to.equal('Only when these are set');
    for (const f of ['reading', 'recording']) { const s = $(ed, `wf:${f}`); s.value = 'on'; s.dispatchEvent(new Event('change')); await settle(); }
    const fields = [...g.querySelectorAll('select')].map(x => x.dataset.f);
    expect(fields, 'Match follows the flags it applies to').to.deep.equal(['wf:reading', 'wf:recording', 'wm']);
    expect($(ed, 'wm').parentElement.tagName).to.equal('LABEL');
    // a command with its own condition keeps both
    row(ed, 'rec.mark').querySelector('.k').click();
    row(ed, 'rec.mark').querySelector('summary').click();
    expect(row(ed, 'rec.mark').querySelectorAll('[name=w]')).to.have.length(3);
  });

  it('values keep their number and unit in order in a right-to-left page', async () => {
    document.documentElement.dir = 'rtl';
    await settle();
    const arg = row(ed, 'rec.seek').querySelector('.arg');
    expect(getComputedStyle(arg).direction).to.equal('ltr');
    expect(getComputedStyle(arg).unicodeBidi).to.match(/isolate/);
    const t = arg.firstChild, at = i => { const g = document.createRange(); g.setStart(t, i); g.setEnd(t, i + 1); return g.getBoundingClientRect().left; };
    expect(t.textContent).to.match(/^\d+ s$/);
    expect(at(0), 'the digits are left of the unit').to.be.lessThan(at(t.textContent.length - 1));
  });

  it('every Add button names its command, and "Customised" is spoken apart from it', async () => {
    expect($(ed, 'add:rec.export').getAttribute('aria-label')).to.equal('Add shortcut for Export');
    expect($(ed, 'add:rec.seek').getAttribute('aria-label')).to.equal('Add a shortcut for Seek');
    km.change('rec.toggle', {keys: ['Alt+Q']});
    await settle();
    expect(row(ed, 'rec.toggle').querySelector('span').textContent).to.match(/Record\sCustomised/);
  });
});

describe('hold hints stay clear of the focused element', () => {
  it('the Alt overlay moves to the top corner when it would cover the focused control, like a sequence', () => {
    const r = rig();
    r.bind('studio.rec', 'Alt+R', {label: 'Record'});
    const el = r.hints();
    const b = document.createElement('button');
    b.textContent = 'focused'; b.style.cssText = 'position:fixed;inset-inline-end:8px;inset-block-end:8px;inline-size:200px;block-size:60px';
    document.body.append(b); later(() => b.remove());
    down('Alt', ALT); r.timers.tick(450);
    expect(el.shadowRoot.querySelector('.card').getBoundingClientRect().top, 'nothing focused: the bottom corner').to.be.greaterThan(innerHeight / 2);
    up('Alt');
    b.focus();
    down('Alt', ALT, b); r.timers.tick(450);
    expect(el.shadowRoot.querySelector('.card').getBoundingClientRect().top, 'focused control there: the top corner').to.be.lessThan(innerHeight / 2);
    up('Alt');
  });
});

describe('the hints status ends with the hold or the sequence', () => {
  it('a held modifier\'s announcement is cleared on release, and a sequence\'s when it ends', () => {
    const r = rig();
    r.bind('a', 'Alt+A', {label: 'Apple'}); r.bind('go.home', 'g h', {label: 'Home'});
    const el = r.hints();
    const live = () => el.shadowRoot.querySelector('[role=status]').textContent;
    down('Alt', ALT); r.timers.tick(450);
    expect(live()).to.include('held');
    up('Alt');
    expect(live(), 'after release').to.equal('');
    down('g', {key: 'g', code: 'KeyG'}); r.timers.tick(300);
    expect(live()).to.include('Home');
    r.keys.cancel();
    expect(live(), 'after the sequence').to.equal('');
  });
});

import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {createKeys} from '../../src/spine/keys.js';
import {createFlags, fromAttribute} from '../../src/spine/ui-flags.js';
import {createKeymap, install as installKeymap} from '../../src/compositions/keymap/index.js';
import {makeKeyHints} from '../../src/compositions/keymap/hints.js';
import {makeEditor} from '../../src/compositions/keymap/editor.js';
import {anchors} from '../../src/internal/anchors.js';
import {storageKey, parseLayer} from '../../src/compositions/keymap/store.js';
import {createCommands} from '../../src/spine/commands.js';
import {cell, derive} from '../../src/internal/cells.js';
import {spine} from './spine.js';
import {dodoFor, defaultLoads} from '../../src/internal/dodo.js';
import {dodo as makeDodo} from '@3sln/dodo';

const base = install(document);
const sp = spine(base);
const keymap = installKeymap(base, {keys: sp.keys});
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

/** A keymap over its own registry for `mac`, plus <x3ui-key-hints> and <x3ui-keymap-editor> defined under unique tags. */
function rig({mac = false, storage = memory(), tabDigits = !mac} = {}) {
  const flags = createFlags();
  const keys = createKeys({platform: mac});
  keys.configure({layers: base.layers});
  const timers = clock();
  const ui = base;
  const km = createKeymap(ui, {keys, storage, timers, tabDigits});
  const n = ++tags, hintsTag = `x3ui-key-hints-t${n}`, editorTag = `x3ui-keymap-editor-t${n}`;
  customElements.define(hintsTag, makeKeyHints(window, () => ({ui, km})));
  customElements.define(editorTag, makeEditor(window, () => ({ui, km})));
  later(() => { km.dispose(); keys.dispose(); });
  // when: 'a' is shorthand for the context's flag cell
  const when = w => (typeof w === 'string' ? fromAttribute(flags, w) : w);
  const bind = (id, ks, extra = {}) => { const off = keys.bind({id, keys: ks, run: () => ran.push(id), label: `Label ${id}`, ...extra, when: when(extra.when)}); later(off); return off; };
  const ran = [];
  const mount = tag => { const el = document.createElement(tag); document.body.append(el); later(() => el.remove()); return el; };
  // the editor renders once its screen and dodo have loaded
  return {ui, keys, km, timers, flags, storage, bind, ran, hints: () => mount(hintsTag), editor: async () => { const el = mount(editorTag); await el.ready; return el; }};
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

describe('<x3ui-key-hints>', () => {
  it('is a passive overlay: aria-hidden, inert, no focus taken, never a layer', async () => {
    const r = rig();
    r.bind('quick.1', 'Alt+1'); r.bind('studio.rec', 'Alt+R', {when: 'recording'});
    r.flags.set('recording', true);
    const input = document.createElement('input');
    document.body.append(input); later(() => input.remove());
    input.focus();
    const el = r.hints();
    expect(el.getAttribute('aria-hidden')).to.equal('true');
    expect(el.hasAttribute('inert')).to.equal(true);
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

describe('<x3ui-keymap-editor> over binding records', () => {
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
    expect(row(ed, 'player.mute').querySelector('.none')).to.not.equal(null);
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
    await settle();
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
    await sendKeys({press: 'Tab'}); await sendKeys({press: 'Tab'}); // Remove, Done (a control with no focus hook)
    const done = [...row(ed, 'player.mute').querySelectorAll('.pan button')].find(b => b.textContent === 'Done');
    expect(ed.shadowRoot.activeElement).to.equal(done);
    mute.scrollIntoView({block: 'start'});
    const at = () => done.getBoundingClientRect().top - box.getBoundingClientRect().top, top = at();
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
    expect(ed.shadowRoot.activeElement, 'focus stayed on Done').to.equal(done);
    expect(Math.abs(at() - top)).to.be.below(2, 'it stayed where it was in the scrolled view');
    await sendKeys({press: 'Enter'}); // Done still works from the keyboard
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

describe('<x3ui-keymap-editor> with commands: user-created bindings, values and conditions', () => {
  let r, ed, km, commands, flags, keys, sort, pos;
  beforeEach(async () => {
    r = rig();
    flags = r.flags; keys = r.keys;
    commands = createCommands({keys, flags, i18n: null, layers: base.layers});
    km = Object.assign(createKeymap(base, {commands, storage: r.storage, timers: r.timers}), {css: keymap.css});
    later(() => { km.dispose(); commands.dispose(); });
    await keys.loadReserved();
    km.load('cmds');
    flags.define('player.focused', {label: 'Player is focused'}).define('reading', {label: 'Reading'});
    sort = cell('name'); pos = cell(30);
    later(commands.register([
      {name: 'note.archive', label: 'Archive', group: 'Notes', run() {}},
      {name: 'note.secret', label: 'Secret', group: 'Notes', listed: false, run() {}},
      {name: 'note.sort', label: 'Sort by', group: 'Notes', kind: 'choice', value: sort, options: [{value: 'name', label: 'Name'}, {value: 'date', label: 'Date'}], run: v => sort.setValue(v)},
      {name: 'player.seek', label: 'Seek', group: 'Player', kind: 'range', min: 0, max: 100, step: 5, value: pos, when: flags.cell('player.focused'), run: v => pos.setValue(v)},
      {name: 'app.mystery', label: 'Mystery', group: 'App', keys: ['Alt+Y'], when: derive([], () => true), whenLabel: 'App decides', run() {}},
    ]));
    const n = ++tags;
    customElements.define(`x3ui-keymap-editor-c${n}`, makeEditor(window, () => ({ui: base, km})));
    ed = document.createElement(`x3ui-keymap-editor-c${n}`);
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

  it('a choice asks for its value before saving ("Sort by: Date")', async () => {
    add(ed, 'note.sort', {key: 'd', code: 'KeyD', alt: true});
    await settle();
    expect(km.user().add, 'nothing saved before the value is chosen').to.deep.equal([]);
    const sel = row(ed, 'note.sort').querySelector('.pan select');
    sel.value = 'date'; sel.dispatchEvent(new Event('change'));
    $(ed, 'save:note.sort').click();
    await settle();
    expect(km.user().add[0].args).to.equal('date');
    expect(keys.list({command: 'note.sort'}).find(e => e.user).label).to.equal('Sort by: Date');
    expect(row(ed, 'note.sort').querySelector('.arg').textContent).to.equal('Date');
    fire('keydown', {key: 'd', code: 'KeyD', altKey: true});
    await settle();
    expect(sort.getValue()).to.equal('date');
  });

  it('a range asks for a step: a +/- seek pair, each following the command\'s when', async () => {
    flags.set('player.focused', true);
    later(() => flags.set('player.focused', false));
    for (const [k, by] of [['l', 10], ['j', -10]]) {
      add(ed, 'player.seek', {key: k, code: `Key${k.toUpperCase()}`});
      await sleep(1000);
      const num = row(ed, 'player.seek').querySelector('.pan input[type=number]');
      expect(num.value, 'the command\'s step is the default').to.equal('5');
      num.value = String(by); num.dispatchEvent(new Event('change'));
      $(ed, 'save:player.seek').click();
      await settle();
    }
    expect(km.user().add.map(u => u.args)).to.deep.equal([{by: 10}, {by: -10}]);
    expect([...row(ed, 'player.seek').querySelectorAll('.arg')].map(a => a.textContent)).to.deep.equal(['+10', '−10']);
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    fire('keydown', {key: 'j', code: 'KeyJ'}); await settle();
    expect(pos.getValue()).to.equal(40);
    flags.set('player.focused', false);
    fire('keydown', {key: 'l', code: 'KeyL'}); await settle();
    expect(pos.getValue(), 'not while the player is unfocused').to.equal(40);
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

describe('<x3ui-keymap-editor> on dodo', () => {
  it('shares the default dodo with <x3ui-settings>: it is loaded once for both', async () => {
    const ed = document.createElement('x3ui-keymap-editor'), set = document.createElement('x3ui-settings');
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
    const u = install(f.contentDocument), s = spine(u), loads = defaultLoads();
    const k = installKeymap(u, {commands: s.commands, dodo: passed});
    later(() => k.dispose());
    later(s.commands.register({name: 'x.one', label: 'One', group: 'X', keys: ['Alt+O'], run() {}}));
    f.contentDocument.body.innerHTML = '<x3ui-keymap-editor></x3ui-keymap-editor>';
    const el = f.contentDocument.querySelector('x3ui-keymap-editor');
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
    expect(installKeymap(base, {keys: sp.keys}) === keymap).to.equal(true);
    expect('keymap' in base).to.equal(false);
    expect(typeof customElements.get('x3ui-key-hints')).to.equal('function');
    expect(typeof customElements.get('x3ui-keymap-editor')).to.equal('function');
    expect(keymap.css.hints instanceof CSSStyleSheet).to.equal(true);
  });

  it('really holding Alt shows the shared <x3ui-key-hints>, and releasing hides it', async () => {
    const off = sp.keys.bind({id: 'wire.alt', keys: 'Alt+J', label: 'Wire test', run() {}});
    later(off);
    const prev = keymap.configure({holdDelay: {Alt: 40}}).holdDelay;
    later(() => keymap.configure({holdDelay: prev}));
    const el = document.createElement('x3ui-key-hints');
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
    const off = sp.keys.bind({id: 'wire.tap', keys: 'Alt+J', label: 'Wire tap', run() {}});
    later(off);
    const el = document.createElement('x3ui-key-hints');
    document.body.append(el);
    later(() => el.remove());
    await sendKeys({press: 'Alt'});
    await sleep(600);
    expect(el.matches(':popover-open')).to.equal(false);
  });
});

import {expect} from 'chai';
import {sendKeys, sendMouse} from '@web/test-runner-commands';
import {createKeys} from '../../src/core/bindings.js';
import {createFlags, fromAttribute} from '../../src/core/flags.js';
import {createLayers} from '../../src/core/layers.js';

// Platform spoofing that really reaches the module: navigator.platform is redefined
// BEFORE createKeys() reads it, and every test asserts `isMac` (or the display text) so a
// spoof that did not arrive fails loudly instead of passing vacuously.
const spoof = platform => {
  Object.defineProperty(navigator, 'platform', {configurable: true, get: () => platform});
  return () => { delete navigator.platform; };
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const press = (init, target = document.activeElement || document.body) => {
  const e = new KeyboardEvent('keydown', {bubbles: true, cancelable: true, composed: true, ...init});
  target.dispatchEvent(e);
  return e;
};

let cleanups;
beforeEach(() => { cleanups = []; });
afterEach(() => { while (cleanups.length) cleanups.pop()(); document.activeElement?.blur?.(); });
const later = fn => cleanups.push(fn);
function mount(html) {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  later(() => host.remove());
  return host;
}
// Input commands resolve when the browser has sent the input, not when the page has handled it
// (Firefox under load): wait on the keys `pending` event instead of assuming it already happened.
const untilPending = (k, want) => k.pending === want ? Promise.resolve() : new Promise(r => {
  const on = () => { if (k.pending === want) { k.removeEventListener('pending', on); r(); } };
  k.addEventListener('pending', on);
});
// WTR runs every test file in its own page at once; Firefox routes real mouse input to one
// page only, so a click can land in a sibling page and never reach this one. Clicking is
// idempotent here, so repeat it until the page has seen it (`seen()` is true), never a longer sleep.
async function clickUntil(position, seen) {
  for (let i = 0; i < 40 && !seen(); i++) {
    await sendMouse({type: 'click', position});
    if (!seen()) await new Promise(r => setTimeout(r, 50));
  }
  expect(seen(), 'the click reached the page').to.equal(true);
}
function make({flags, ...opts} = {}) {
  const k = createKeys(opts);
  later(() => k.dispose());
  const ran = [];
  // 'a !b' here is shorthand for the context's flag cells (all/not), the `<x3-command when>` grammar
  const when = w => (typeof w === 'string' ? fromAttribute(flags, w) : w);
  const bind = (id, keysDef, extra = {}) => k.bind({id, keys: keysDef, run: () => ran.push(id), ...extra, when: when(extra.when)});
  return {k, ran, bind};
}

for (const [name, platform, mac] of [['Mac', 'MacIntel', true], ['PC', 'Win32', false]]) {
  describe(`keys on ${name} (navigator.platform spoofed)`, () => {
    let restore;
    beforeEach(() => { restore = spoof(platform); });
    afterEach(() => restore());
    const M = mac ? {metaKey: true} : {ctrlKey: true};
    const OTHER = mac ? {ctrlKey: true} : {metaKey: true};

    it('the spoof reaches the module: isMac, Mod and the display agree', () => {
      expect(navigator.platform).to.equal(platform);
      const {k, bind, ran} = make({});
      expect(k.isMac).to.equal(mac);
      expect(k.format('Mod+Shift+P')).to.equal(mac ? '⇧⌘P' : 'Ctrl+Shift+P');
      bind('open', 'Mod+k');
      press({key: 'k', code: 'KeyK', ...OTHER});
      expect(ran, 'the other platform modifier is not Mod').to.deep.equal([]);
      press({key: 'k', code: 'KeyK', ...M});
      expect(ran).to.deep.equal(['open']);
    });

    it('layout fixtures: what is recorded fires on the same press (AZERTY, QWERTZ, Dvorak, Cyrillic)', () => {
      const {k, bind, ran} = make({});
      const presses = {
        azertyA: {key: 'a', code: 'KeyQ', ...M},
        qwertzZ: {key: 'z', code: 'KeyY', ...M},
        dvorakO: {key: 'o', code: 'KeyS', ...M},
        cyrillicK: {key: 'л', code: 'KeyK', ...M},
      };
      for (const [id, init] of Object.entries(presses)) {
        const recorded = k.identify(new KeyboardEvent('keydown', init));
        bind(id, recorded);
        expect(press(init).defaultPrevented, `${id} recorded as ${recorded}`).to.equal(true);
      }
      expect(ran).to.deep.equal(Object.keys(presses));
      expect(k.keysOf('azertyA')).to.deep.equal(['Mod+A']);
      expect(k.format(k.keysOf('azertyA')[0])).to.equal(mac ? '⌘A' : 'Ctrl+A');
    });

    it('digits by position (AZERTY & é " row) and Alt chords by key, not by the typed character', () => {
      const {bind, ran} = make({});
      bind('one', 'Alt+1');
      bind('shuffle', 'Alt+s');
      bind('options', 'Alt+,');
      bind('menu', 'Alt+m');
      press({key: '&', code: 'Digit1', altKey: true});
      press({key: mac ? 'ß' : 's', code: 'KeyS', altKey: true});
      press({key: mac ? '≤' : ',', code: 'Comma', altKey: true});
      press({key: mac ? 'µ' : 'm', code: 'KeyM', altKey: true});
      expect(ran).to.deep.equal(['one', 'shuffle', 'options', 'menu']);
    });

    it('Shift: ignored on symbols, kept on Space; AltGr never counts as Ctrl or Alt', () => {
      const {bind, ran} = make({});
      bind('help', '?');
      bind('space', 'Space');
      bind('ctrlalt', 'Ctrl+Alt+q');
      press({key: '?', code: 'Slash', shiftKey: true});
      press({key: ' ', code: 'Space', shiftKey: true});
      expect(ran).to.deep.equal(['help']);
      press({key: ' ', code: 'Space'});
      expect(ran).to.deep.equal(['help', 'space']);
      // AltGr on Windows reports ctrl+alt; the browser flags it, and the chord must not fire
      const e = new KeyboardEvent('keydown', {key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true, modifierAltGraph: true, bubbles: true, cancelable: true});
      document.body.dispatchEvent(e);
      expect(ran.includes('ctrlalt')).to.equal(e.getModifierState('AltGraph') ? false : true, 'only fires when AltGraph is not reported');
    });

    it('format: glyphs on Mac, translatable words elsewhere', () => {
      const {k} = make({});
      const es = {Shift: 'Mayús', then: 'luego', Space: 'Espacio'};
      const t = w => es[w] ?? w;
      expect(k.format('Mod+Shift+Space', {t})).to.equal(mac ? '⇧⌘Espacio' : 'Ctrl+Mayús+Espacio');
      expect(k.format('g h', {t})).to.equal('G luego H');
    });

    it('sequences run on real keys; a dead end swallows a plain key and passes a modified chord', async () => {
      const {k, bind, ran} = make({});
      mount('<button id="b">b</button>').querySelector('#b').focus();
      bind('home', 'g h');
      bind('edit', 'e');
      bind('save', 'Mod+s');
      await sendKeys({press: 'g'});
      expect(k.pending).to.equal(true);
      await sendKeys({press: 'h'});
      expect(ran).to.deep.equal(['home']);
      await sendKeys({press: 'g'});
      await sendKeys({press: 'e'});
      expect(ran, '"g e" does not run Edit').to.deep.equal(['home']);
      expect(k.pending).to.equal(false);
      await sendKeys({press: 'g'});
      const modified = press({key: 's', code: 'KeyS', ...M});
      expect(ran).to.deep.equal(['home', 'save']);
      expect(modified.defaultPrevented).to.equal(true);
    });
  });
}

describe('sequences: end on click, focus, blur; never complete in an editable', () => {
  it('G pending, click into a field, type d: no command, the field gets d', async () => {
    const {k, bind, ran} = make({timers: {setTimeout: () => 0, clearTimeout() {}}}); // only the click may end it
    const h = mount('<button id="b" style="position:fixed;left:10px;top:10px;width:80px;height:30px">b</button><input id="f" style="position:fixed;left:10px;top:60px;width:120px">');
    bind('go.decks', 'g d');
    h.querySelector('#b').focus();
    await sendKeys({press: 'g'});
    await untilPending(k, true, 'g');
    const f = h.querySelector('#f');
    await clickUntil([40, 75], () => document.activeElement === f);
    await untilPending(k, false);
    expect(k.pending, 'a click ends the sequence').to.equal(false);
    await sendKeys({type: 'd'});
    expect(ran).to.deep.equal([]);
    expect(h.querySelector('#f').value).to.equal('d');
  });

  it('a focus move ends it (programmatic focus, no pointer)', async () => {
    const {k, bind} = make({});
    const h = mount('<button id="b">b</button><input id="f">');
    bind('s', 'g d');
    h.querySelector('#b').focus();
    await sendKeys({press: 'g'});
    h.querySelector('#f').focus();
    expect(k.pending).to.equal(false);
  });

  it('a focus move inside one shadow root ends it', async () => {
    const {k, bind, ran} = make({});
    const root = mount('<div></div>').firstElementChild.attachShadow({mode: 'open'});
    root.innerHTML = '<button id="b">b</button><input id="f">';
    bind('s', 'g d');
    root.querySelector('#b').focus();
    await sendKeys({press: 'g'});
    await untilPending(k, true);
    root.querySelector('#f').focus(); // focusin stays inside the root: it never reaches the document
    expect(k.pending).to.equal(false);
    expect(ran).to.deep.equal([]);
  });

  it('Escape ends a pending sequence quietly and is consumed: the page\'s own handlers never see it', async () => {
    const {k, bind, ran} = make({});
    const h = mount('<div id="host"><button id="b">b</button></div>');
    h.querySelector('#b').focus();
    bind('s', 'g d');
    const seen = [], pend = [];
    const onKey = e => { if (e.key === 'Escape') seen.push(e.defaultPrevented); };
    h.querySelector('#host').addEventListener('keydown', onKey); // lower than the document: runs before a bubble handler there
    k.addEventListener('pending', e => pend.push(e.detail));
    await sendKeys({press: 'g'});
    await untilPending(k, true);
    await sendKeys({press: 'Escape'});
    expect(k.pending).to.equal(false);
    expect(seen, 'the host handler did not get the Escape').to.deep.equal([]);
    expect(pend.at(-1), 'quiet: no dead-end message').to.equal(null);
    await sendKeys({press: 'Escape'}); // nothing pending: it is the page's again
    expect(seen).to.deep.equal([false]);
    expect(ran).to.deep.equal([]);
  });

  it('window blur ends it, and no synthetic Escape reaches app listeners', async () => {
    const {k, bind, ran} = make({});
    mount('<button id="b">b</button>').querySelector('#b').focus();
    bind('s', 'g d');
    let esc = 0;
    const onKey = e => { if (e.key === 'Escape') esc++; };
    document.addEventListener('keydown', onKey);
    later(() => document.removeEventListener('keydown', onKey));
    await sendKeys({press: 'g'});
    window.dispatchEvent(new Event('blur'));
    expect(k.pending).to.equal(false);
    k.cancel();
    expect(esc).to.equal(0);
    await sendKeys({press: 'd'});
    expect(ran).to.deep.equal([]);
  });

  it('never completes inside an editable even when focus moved there silently (open shadow root)', async () => {
    const {k, bind, ran} = make({});
    const h = mount('<div id="host"></div><button id="b">b</button>');
    const root = h.querySelector('#host').attachShadow({mode: 'open'});
    root.innerHTML = '<input id="f">';
    bind('s', 'g d');
    h.querySelector('#b').focus();
    await sendKeys({press: 'g'});
    // dispatch from inside the shadow root without moving focus, so only composedPath tells the story
    const e = press({key: 'd', code: 'KeyD'}, root.querySelector('#f'));
    expect(ran).to.deep.equal([]);
    expect(e.defaultPrevented, 'the field keeps its key').to.equal(false);
    expect(k.pending).to.equal(false);
  });

  it('a plain key typed in a shadow-root field never fires', async () => {
    const {bind, ran} = make({});
    const h = mount('<div id="host"></div>');
    const root = h.querySelector('#host').attachShadow({mode: 'open'});
    root.innerHTML = '<input id="f">';
    bind('x', 'x');
    root.querySelector('#f').focus();
    await sendKeys({type: 'x'});
    expect(ran).to.deep.equal([]);
    expect(root.querySelector('#f').value).to.equal('x');
  });
});

describe('sequenceTimeout', () => {
  it('Infinity waits: it does not fire immediately, and cancel() ends it', async () => {
    const {k, bind} = make({});
    mount('<button id="b">b</button>').querySelector('#b').focus();
    bind('s', 'g h');
    expect(k.configure({sequenceTimeout: Infinity}).sequenceTimeout).to.equal(Infinity);
    await sendKeys({press: 'g'});
    await sleep(300);
    expect(k.pending, 'still waiting').to.equal(true);
    k.cancel();
    expect(k.pending).to.equal(false);
  });

  it('a finite timeout ends the sequence and says so', async () => {
    // an injected clock: the timeout fires when the test says, not when a loaded machine does
    const clock = {fns: [], setTimeout: (fn, ms) => (clock.ms = ms, clock.fns.push(fn)), clearTimeout: id => { clock.fns[id - 1] = null; }};
    const {k, bind} = make({timers: clock});
    mount('<button id="b">b</button>').querySelector('#b').focus();
    bind('s', 'g h');
    k.configure({sequenceTimeout: 80});
    const seen = [];
    k.addEventListener('pending', e => seen.push(e.detail));
    await sendKeys({press: 'g'});
    await untilPending(k, true);
    expect(clock.ms).to.equal(80);
    clock.fns.at(-1)();
    expect(k.pending).to.equal(false);
    expect(seen.at(-1)).to.equal(null);
  });
});

describe('when: ranking UI flag cells', () => {
  it('focus (4) beats a visible flag (1) beats nothing; focus inside a shadow root counts', async () => {
    const flags = createFlags();
    const {bind, ran} = make({flags});
    const h = mount('<div id="t"></div><div id="p" style="height:20px;background:#ccc">player</div><button id="o">o</button>');
    const t = h.querySelector('#t');
    const root = t.attachShadow({mode: 'open'});
    root.innerHTML = '<button id="in">in</button>';
    const offs = [flags.track(t, 'table'), flags.track(h.querySelector('#p'), 'player', {focus: false, visible: true})];
    later(() => offs.forEach(o => o()));
    bind('base', 'x');
    bind('player', 'x', {when: 'player.visible'});
    bind('table', 'x', {when: 'table.focused', priority: -5});
    await sleep(150); // IntersectionObserver reports the player on screen
    expect(flags.has('player.visible')).to.equal(true);
    h.querySelector('#o').focus();
    press({key: 'x', code: 'KeyX'});
    expect(ran.at(-1)).to.equal('player');
    root.querySelector('#in').focus();
    press({key: 'x', code: 'KeyX'}, root.querySelector('#in'));
    expect(ran.at(-1)).to.equal('table');
  });

  it('a live event fires when a flag changes, and candidates() follows it', async () => {
    const flags = createFlags();
    const {k, bind} = make({flags});
    bind('a', 'Alt+x', {when: 'mode'});
    const seen = [];
    k.addEventListener('live', () => seen.push(1));
    expect(k.candidates({mods: ['Alt']})).to.deep.equal([]);
    flags.set('mode');
    await sleep(20);
    expect(seen.length).to.equal(1);
    expect(k.candidates({mods: ['Alt']}).map(c => c.id)).to.deep.equal(['a']);
  });
});

describe('layers: a blocking layer pauses app keys', () => {
  it('a letter typed while a popover has the focus is not the page\'s command; its chords and the popover\'s own commands are', async () => {
    const {install} = await import('../../src/core/install.js');
    const ui = install(document), ran = [], pop = document.createElement('x3-popover');
    pop.innerHTML = '<button>In it</button>';
    document.body.append(pop);
    const off = ui.commands.register([{name: 't.mark', label: 'Mark', keys: 'j', run: () => ran.push('page')}, {name: 't.chord', label: 'Chord', keys: 'Alt+J', run: () => ran.push('chord')},
      {name: 't.over', label: 'Over', keys: 'u', overLayers: true, run: () => ran.push('over')}]);
    const press = o => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, composed: true, ...o}));
    try {
      press({key: 'j', code: 'KeyJ'});
      pop.show({x: 100, y: 100});
      await new Promise(r => setTimeout(r, 30));
      pop.querySelector('button').focus();
      press({key: 'j', code: 'KeyJ'});
      press({key: 'j', code: 'KeyJ', altKey: true});
      press({key: 'u', code: 'KeyU'});
      await new Promise(r => setTimeout(r, 20));
      expect(ran).to.deep.equal(['page', 'chord', 'over']);
    } finally { off(); pop.hide(); pop.remove(); ui.dispose(); }
  });

  it('accepts a layers instance', async () => {
    const layers = createLayers(document);
    later(() => layers.dispose());
    const {k, bind, ran} = make({layers});
    bind('app', 'a');
    bind('menu', 'm', {overLayers: true});
    const d = document.createElement('dialog');
    d.innerHTML = '<button id="ok">ok</button>';
    document.body.append(d);
    later(() => { try { d.close(); } catch {} d.remove(); });
    d.showModal();
    expect(layers.blocking).to.equal(true);
    press({key: 'a', code: 'KeyA'});
    press({key: 'm', code: 'KeyM'});
    expect(ran).to.deep.equal(['menu']);
    const c = k.candidates({mods: []});
    expect(c).to.be.an('array');
    d.close();
    press({key: 'a', code: 'KeyA'});
    expect(ran).to.deep.equal(['menu', 'app']);
  });

  it('accepts a predicate, and configure() can wire it later', () => {
    let open = false;
    const {k, bind, ran} = make({});
    bind('app', 'a');
    k.configure({layers: () => open});
    open = true;
    press({key: 'a', code: 'KeyA'});
    expect(ran).to.deep.equal([]);
    open = false;
    press({key: 'a', code: 'KeyA'});
    expect(ran).to.deep.equal(['app']);
  });
});

describe('controls and aria', () => {
  it('a button keeps Space; aria-keyshortcuts follows bind, remap and unbind', async () => {
    const restore = spoof('Win32');
    later(restore);
    const {k, bind, ran} = make({});
    const h = mount('<button id="b">b</button><button id="t">t</button>');
    bind('space', 'Space');
    const off = bind('toggle', ['Mod+Shift+k', 'g h'], {target: h.querySelector('#t')});
    expect(h.querySelector('#t').getAttribute('aria-keyshortcuts')).to.equal('Control+Shift+K');
    h.querySelector('#b').focus();
    await sendKeys({press: 'Space'});
    expect(ran, 'Space activates the button').to.deep.equal([]);
    k.remap('toggle', 'Alt+t');
    expect(h.querySelector('#t').getAttribute('aria-keyshortcuts')).to.equal('Alt+T');
    off();
    expect(h.querySelector('#t').hasAttribute('aria-keyshortcuts')).to.equal(false);
  });

  it('a focused scroll container keeps the keys that scroll it, on the axis it scrolls; a body focus does not', async () => {
    const {k, bind, ran} = make({});
    const h = mount(`<div id="wide" tabindex="0" style="width:120px;overflow:auto;white-space:nowrap"><div style="width:600px">wide content</div></div>
      <div id="tall" tabindex="0" style="height:60px;overflow:auto"><div style="height:400px">tall</div></div>
      <div id="fits" tabindex="0" style="width:120px;overflow:auto">fits</div>`);
    for (const key of ['ArrowRight', 'ArrowDown', 'End', 'PageDown', 'Space']) bind(key, key);
    const wide = h.querySelector('#wide'), tall = h.querySelector('#tall'), fits = h.querySelector('#fits');
    wide.focus();
    await sendKeys({press: 'ArrowRight'});
    for (let i = 0; i < 50 && !wide.scrollLeft; i++) await sleep(20);
    expect(wide.scrollLeft, 'the browser scrolled the code').to.be.above(0);
    expect(ran, 'ArrowRight did not run the binding').to.deep.equal([]);
    press({key: 'ArrowDown'}, wide);
    expect(ran, 'ArrowDown: the block does not scroll vertically, so the binding keeps it').to.deep.equal(['ArrowDown']);
    ran.length = 0;
    tall.focus();
    press({key: ' '}, tall); press({key: 'PageDown'}, tall); press({key: 'ArrowDown'}, tall);
    expect(ran, 'a vertical scroller keeps Space, Page and the vertical arrows').to.deep.equal([]);
    press({key: 'ArrowRight'}, tall);
    expect(ran, 'but not the horizontal arrow it cannot use').to.deep.equal(['ArrowRight']);
    ran.length = 0;
    fits.focus();
    press({key: 'ArrowRight'}, fits);
    expect(ran, 'nothing to scroll: the binding runs').to.deep.equal(['ArrowRight']);
    ran.length = 0;
    document.activeElement?.blur();
    press({key: 'ArrowRight'}, document.body);
    expect(ran, 'the page itself is not a container the guard protects').to.deep.equal(['ArrowRight']);
    k.dispose();
  });
});


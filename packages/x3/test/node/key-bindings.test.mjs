import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKeys} from '../../src/core/bindings.js';
import {createFlags, fromAttribute} from '../../src/core/flags.js';
import {cell} from '../../src/internal/cells.js';
import {
  canonOf, identify, keyOf, matches, normalize, format, aria, formatAria, parseCombo,
} from '../../src/core/keys-identity.js';
import {loadReserved, reserved} from '../../src/core/reserved.js';

const PC = {mac: false}, MAC = {mac: true};
const ev = (init = {}) => ({
  type: 'keydown', defaultPrevented: false, repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
  isComposing: false, keyCode: 0, composedPath: () => [], preventDefault() { this.defaultPrevented = true; }, ...init,
});

/* ---------- identity: 8 fixtures x 2 platforms ---------- */
for (const [name, env] of [['pc', PC], ['mac', MAC]]) {
  const M = env.mac ? {metaKey: true} : {ctrlKey: true};
  const fixtures = [
    ['AZERTY Mod + key labelled A (code KeyQ)', {key: 'a', code: 'KeyQ', ...M}, 'Mod+A'],
    ['QWERTZ Mod + key labelled Z (code KeyY)', {key: 'z', code: 'KeyY', ...M}, 'Mod+Z'],
    ['Dvorak Mod + key labelled O (code KeyS)', {key: 'o', code: 'KeyS', ...M}, 'Mod+O'],
    ['AZERTY unshifted digit row & (Digit1)', {key: '&', code: 'Digit1'}, '1'],
    [env.mac ? 'Mac option-S types ß' : 'Windows Alt+S', {key: env.mac ? 'ß' : 's', code: 'KeyS', altKey: true}, 'Alt+S'],
    [env.mac ? 'Mac option-comma types ≤' : 'Windows Alt+,', {key: env.mac ? '≤' : ',', code: 'Comma', altKey: true}, 'Alt+,'],
    ['? ignores Shift', {key: '?', code: 'Slash', shiftKey: true}, '?'],
    ['Cyrillic л (code KeyK)', {key: 'л', code: 'KeyK', ...M}, 'Mod+K'],
  ];
  for (const [label, init, want] of fixtures) {
    test(`identify [${name}]: ${label} -> ${want}`, () => {
      assert.equal(identify(init, env), want);
      // round trip: the recorded string matches the very same press
      assert.equal(normalize(identify(init, env), env), canonOf(init, env));
      assert.ok(matches(identify(init, env), init, env));
      assert.ok(matches(want, init, env));
    });
  }
}

test('identify: more layouts, dead keys, AltGr, numpad, named keys', () => {
  assert.equal(identify({key: 'Dead', code: 'KeyE', altKey: true}, MAC), 'Alt+E', 'Mac option-E is a dead key');
  assert.equal(identify({key: 'Dead', code: 'Quote'}, PC), "'", 'dead key falls back to the US character');
  assert.equal(identify({key: '@', code: 'KeyQ', ctrlKey: true, altKey: true, getModifierState: m => m === 'AltGraph'}, PC), '@', 'AltGr is neither Ctrl nor Alt');
  assert.equal(identify({key: 'ArrowLeft', code: 'Numpad4'}, PC), 'ArrowLeft', 'NumLock off is a named key, not the digit 4');
  assert.equal(identify({key: '4', code: 'Numpad4'}, PC), '4');
  assert.equal(identify({key: ' ', code: 'Space', shiftKey: true}, PC), 'Shift+Space', 'Shift stays on named keys');
  assert.equal(identify({key: 'K', code: 'KeyK', shiftKey: true, metaKey: true}, PC), 'Meta+Shift+K', 'Windows key is Meta on PC');
  assert.equal(identify({key: 'k', code: 'KeyK', ctrlKey: true}, MAC), 'Ctrl+K', 'Control on Mac is Ctrl, never Mod');
  assert.equal(identify({key: 'F5', code: 'F5'}, PC), 'F5');
  assert.equal(identify({key: 'j', code: 'KeyK'}, PC), 'J', 'Dvorak: what the key types');
});

test('layout map: used for non-ASCII keys only, ASCII only', () => {
  const layout = {get: c => ({KeyQ: 'a', KeyL: 'л'})[c]};
  assert.equal(keyOf({key: 'å', code: 'KeyQ', altKey: true}, {mac: true, layout}), 'a', 'layout base character for the position');
  assert.equal(keyOf({key: 'л', code: 'KeyL'}, {layout}), 'l', 'a non-ASCII layout character is ignored: code decides');
  assert.equal(keyOf({key: 'a', code: 'KeyQ'}, {layout: {get: () => 'z'}}), 'a', 'ASCII e.key never consults the layout');
});

test('parse: aliases, separators, errors', () => {
  assert.equal(normalize('Control+Shift+P', PC), 'Ctrl+Shift+p');
  assert.equal(normalize('Cmd+K', MAC), 'Meta+k');
  assert.equal(normalize('Mod+K', MAC), normalize('Meta+K', MAC));
  assert.equal(normalize('Mod+K', PC), 'Ctrl+k');
  assert.equal(normalize('Mod++', PC), 'Ctrl++');
  assert.equal(normalize('+', PC), '+');
  assert.equal(normalize('Shift+/', PC), '/', 'Shift is dropped on symbols');
  assert.equal(normalize('Mod+Comma', PC), 'Ctrl+,');
  assert.equal(normalize('esc', PC), 'esc'.length ? 'esc' : '', 'unknown lowercase name is kept as given');
  assert.equal(normalize('Esc', PC), 'Escape');
  assert.equal(normalize('f5', PC), 'F5');
  assert.equal(normalize('g  h', PC), 'g h');
  assert.throws(() => parseCombo('Hyper+K', PC), TypeError);
  assert.throws(() => parseCombo('Mod+', PC), TypeError);
  assert.throws(() => parseCombo('', PC), TypeError);
});

test('format: Apple glyphs in Apple order vs words, t translates words only', () => {
  assert.equal(format('Mod+Shift+P', MAC), '⇧⌘P');
  assert.equal(format('Ctrl+Alt+Shift+Mod+P', MAC), '⌃⌥⇧⌘P');
  assert.equal(format('Mod+Shift+P', PC), 'Ctrl+Shift+P');
  assert.equal(format('Meta+K', PC), 'Win+K');
  assert.equal(format('g h', PC), 'G then H');
  assert.equal(format('Escape', PC), 'Esc');
  assert.equal(format('Mod+ArrowLeft', MAC), '⌘←');
  assert.equal(format('Enter', MAC), '↵');
  const es = {Ctrl: 'Ctrl', Shift: 'Mayús', Space: 'Espacio', then: 'luego', Esc: 'Esc', Alt: 'Alt'};
  const t = w => es[w] ?? w;
  assert.equal(format('Mod+Shift+Space', PC, {t}), 'Ctrl+Mayús+Espacio');
  assert.equal(format('g Space', PC, {t}), 'G luego Espacio');
  assert.equal(format('Mod+Shift+P', MAC, {t}), '⇧⌘P', 'glyphs never translate');
  assert.equal(format('g Space', MAC, {t}), 'G luego Espacio', 'but the separator and key words do');
});

test('format does not re-map letters (AZERTY: what you record is what you see)', () => {
  const env = {mac: false, layout: {get: c => ({KeyQ: 'a'})[c]}};
  assert.equal(format(identify({key: 'a', code: 'KeyQ', ctrlKey: true}, env), env), 'Ctrl+A');
});

test('aria and formatAria', () => {
  assert.equal(aria('Mod+Shift+K', PC), 'Control+Shift+K');
  assert.equal(aria('Mod+K', MAC), 'Meta+K');
  assert.equal(aria('Space', PC), 'Space');
  assert.equal(formatAria('Control+K', MAC), '⌃K', 'Control stays Control on Mac');
  assert.equal(formatAria('Control+K Meta+K', PC), 'Ctrl+K / Win+K');
});

test('reserved: platform tables with reasons', async () => {
  await loadReserved();
  assert.equal(reserved(PC)['Ctrl+w'], 'closes the tab');
  assert.equal(reserved(MAC)['Meta+w'], 'closes the tab');
  assert.equal(reserved(PC)['Alt+F4'], 'closes the window');
  assert.equal(reserved(MAC)['Alt+F4'], undefined);
  assert.equal(reserved(MAC)['Meta+h'], 'hides the application');
  assert.equal(reserved(PC)['Ctrl+h'], undefined);
  assert.equal(reserved(PC, {'Mod+J': 'opens downloads'})['Ctrl+j'], 'opens downloads');
});

/* ---------- dispatch (no DOM: handle() fed with fake events) ---------- */
function rig(opts = {}) {
  const timers = [];
  const win = {setTimeout: (fn, ms) => { timers.push({fn, ms}); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].dead = true; }};
  const flags = createFlags({window: {}});
  const k = createKeys({window: win, platform: false, ...opts});
  const ran = [];
  // 'a !b' in these tests is shorthand for the flag cells all(ctx.cell('a'), not(ctx.cell('b')))
  const W = w => (typeof w === 'string' ? fromAttribute(flags, w) : w);
  const bind = (id, keys, extra = {}) => k.bind({id, keys, run: () => ran.push(id), ...extra, when: W(extra.when)});
  const pend = [];
  k.addEventListener('pending', e => pend.push(e.detail));
  const fire = (key, init = {}) => { const e = ev({key, code: init.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key), ...init}); k.handle(e); return e; };
  return {k, ran, bind, pend, fire, flags, timers, win, W};
}

test('dispatch: most specific live binding wins, then priority, then newest', () => {
  const r = rig();
  r.bind('plain', 'x');
  r.bind('plain2', 'x'); // newest of the same rank
  r.bind('p', 'x', {priority: 5});
  r.bind('vis', 'x', {when: 'player.visible', priority: 99});
  r.flags.set('player.visible');
  r.fire('x');
  assert.deepEqual(r.ran, ['vis'], 'visible (1) beats an unconditional binding whatever its priority');
  r.flags.set('player.visible', false);
  r.fire('x');
  assert.equal(r.ran.at(-1), 'p', 'priority beats recency');
  r.bind('p0', 'x', {priority: 5});
  r.fire('x');
  assert.equal(r.ran.at(-1), 'p0', 'newest breaks the last tie');
  r.flags.set('mode.edit');
  r.bind('mode', 'x', {when: 'mode.edit'});
  r.fire('x');
  assert.equal(r.ran.at(-1), 'mode', 'a manual flag (2) beats visibility and priority');
});

test('dispatch: when as an app cell, enabled(), negation', () => {
  const r = rig();
  let on = false;
  const app = cell(false);
  r.bind('a', 'a', {when: app});
  r.bind('b', 'b', {enabled: () => on});
  r.bind('c', 'c', {when: '!shown'});
  r.fire('a'); r.fire('b');
  assert.deepEqual(r.ran, []);
  on = true;
  app.setValue(true);
  r.fire('a'); r.fire('b'); r.fire('c');
  assert.deepEqual(r.ran, ['a', 'b', 'c']);
  r.flags.set('shown');
  r.fire('c');
  assert.deepEqual(r.ran, ['a', 'b', 'c']);
});

test('dispatch: editable, IME, repeat, defaultPrevented, modifier keys, Shift+Space', () => {
  const r = rig();
  r.bind('k', 'k');
  r.bind('sp', 'Space');
  r.bind('cmd', 'Mod+k', {allowInEditable: true});
  const input = {tagName: 'INPUT', type: 'text'};
  r.fire('k', {composedPath: () => [input]});
  assert.deepEqual(r.ran, [], 'plain key in a field');
  r.fire('k', {ctrlKey: true, composedPath: () => [input]});
  assert.deepEqual(r.ran, ['cmd'], 'allowInEditable chord');
  r.fire('k', {isComposing: true});
  r.fire('Process');
  r.fire('k', {keyCode: 229});
  r.fire('k', {repeat: true});
  r.fire('k', {defaultPrevented: true});
  assert.deepEqual(r.ran, ['cmd']);
  r.fire('Shift'); r.fire('Control');
  r.fire(' ', {code: 'Space', shiftKey: true});
  assert.deepEqual(r.ran, ['cmd'], 'Shift+Space is not Space');
  r.fire(' ', {code: 'Space'});
  assert.deepEqual(r.ran, ['cmd', 'sp']);
  const button = {tagName: 'BUTTON', closest: () => true};
  r.fire(' ', {code: 'Space', composedPath: () => [button]});
  assert.deepEqual(r.ran, ['cmd', 'sp'], 'a button keeps Space');
  r.bind('sp2', 'Space', {overrideControls: true});
  r.fire(' ', {code: 'Space', composedPath: () => [button]});
  assert.equal(r.ran.at(-1), 'sp2');
});

test('dispatch: layers as an instance or a predicate pause app keys; overLayers keys run', () => {
  for (const make of [blocking => ({get blocking() { return blocking(); }}), blocking => blocking]) {
    let open = false;
    const r = rig({layers: make(() => open)});
    r.bind('app', 'a');
    r.bind('menu', 'm', {overLayers: true});
    open = true;
    r.fire('a'); r.fire('m');
    assert.deepEqual(r.ran, ['menu']);
    open = false;
    r.fire('a');
    assert.deepEqual(r.ran, ['menu', 'app']);
  }
  const r = rig();
  r.bind('app', 'a');
  r.k.configure({layers: () => true});
  r.fire('a');
  assert.deepEqual(r.ran, [], 'layers can be wired after creation');
});

test('layer containment: a binding in a closed layer is off; in an open one it runs while page keys pause', () => {
  const node = parentNode => ({nodeType: 1, parentNode, setAttribute() {}, removeAttribute() {}});
  const dialog = node(null), inside = node(dialog), page = node(null);
  let open = false;
  const layers = {
    get blocking() { return open; },
    get all() { return open ? [{el: dialog, container: dialog, modal: true}] : []; },
    inClosed: n => { for (; n; n = n.parentNode) if (n === dialog) return !open; return false; },
  };
  const r = rig({layers});
  r.bind('page', 'p', {target: page});
  r.bind('in', 'i', {target: inside});
  r.bind('over', 'o', {target: page, overLayers: true});
  r.fire('p'); r.fire('i'); r.fire('o');
  assert.deepEqual(r.ran, ['page', 'over'], 'closed: the dialog binding is off');
  r.ran.length = 0;
  open = true;
  r.fire('p'); r.fire('i'); r.fire('o');
  assert.deepEqual(r.ran, ['in', 'over'], 'open: the dialog binding runs, the page one pauses');
});

test('sequences: complete, candidates event, wrong key ends them', () => {
  const r = rig();
  r.bind('go.home', 'g h');
  r.bind('go.docs', 'g d');
  const e1 = r.fire('g');
  assert.equal(e1.defaultPrevented, true);
  assert.equal(r.k.pending, true);
  assert.equal(r.pend.at(-1).prefix, 'g');
  assert.deepEqual(r.pend.at(-1).candidates.map(c => [c.id, c.next]), [['go.home', 'h'], ['go.docs', 'd']]);
  r.fire('h');
  assert.deepEqual(r.ran, ['go.home']);
  assert.equal(r.k.pending, false);
  assert.equal(r.pend.at(-1), null);
});

test('sequences: dead end swallows a plain key, passes a modified chord, keeps navigation', () => {
  const r = rig();
  r.bind('go.home', 'g h');
  r.bind('edit', 'e');
  r.bind('save', 'Mod+s');
  r.fire('g');
  let e = r.fire('e');
  assert.deepEqual(r.ran, [], '"g e" does not run Edit');
  assert.equal(e.defaultPrevented, true, 'the plain key is swallowed');
  assert.deepEqual(r.pend.at(-1), {deadEnd: true, prefix: 'g'});
  assert.equal(r.k.pending, false);
  r.fire('g');
  e = r.fire('s', {ctrlKey: true});
  assert.deepEqual(r.ran, ['save'], 'a modified chord is processed fresh');
  assert.equal(r.pend.at(-1), null, 'and ends the sequence quietly: no dead-end message');
  r.fire('g');
  e = r.fire('ArrowDown', {code: 'ArrowDown'});
  assert.equal(e.defaultPrevented, false, 'navigation keeps its native action');
  assert.equal(r.k.pending, false);
  assert.equal(r.pend.at(-1), null, 'and ends the sequence quietly');
  r.fire('g');
  e = r.fire('Escape', {code: 'Escape'});
  assert.equal(e.defaultPrevented, true, 'Escape cancels and is swallowed');
  assert.equal(r.k.pending, false);
  assert.equal(r.pend.at(-1), null, 'quietly: only a plain unbound key shows the dead end');
});

test('sequences: never complete in an editable (composedPath)', () => {
  const r = rig();
  r.bind('go.docs', 'g d');
  r.fire('g');
  const ta = {tagName: 'TEXTAREA'};
  const e = r.fire('d', {composedPath: () => [ta]});
  assert.deepEqual(r.ran, []);
  assert.equal(e.defaultPrevented, false, 'the field gets its key');
  assert.equal(r.k.pending, false);
});

test('sequences: three chords; modifier keys between chords are ignored', () => {
  const r = rig();
  r.bind('deep', 'g x y');
  r.fire('g'); r.fire('Shift'); r.fire('x');
  assert.equal(r.pend.at(-1).depth, 2);
  r.fire('y');
  assert.deepEqual(r.ran, ['deep']);
});

test('sequenceTimeout: finite fires, Infinity and oversized never arm a timer', () => {
  const r = rig();
  r.bind('s', 'g h');
  r.fire('g');
  assert.equal(r.timers.at(-1).ms, 1500);
  r.timers.at(-1).fn();
  assert.equal(r.k.pending, false);
  assert.equal(r.pend.at(-1), null);
  for (const v of [Infinity, 2 ** 31, 1e12]) {
    r.timers.length = 0;
    assert.equal(r.k.configure({sequenceTimeout: v}).sequenceTimeout, v);
    r.fire('g');
    assert.equal(r.timers.length, 0, `${v}: no timer (setTimeout would fire it immediately)`);
    assert.equal(r.k.pending, true);
    r.k.cancel();
  }
  assert.throws(() => r.k.configure({sequenceTimeout: -1}), RangeError);
  assert.throws(() => r.k.configure({sequenceTimeout: NaN}), RangeError);
  assert.throws(() => r.k.configure({sequenceTimeout: '5'}), RangeError);
  // switching a pending sequence from Infinity back to a number arms the timer
  r.fire('g');
  r.timers.length = 0;
  r.k.configure({sequenceTimeout: 800});
  assert.equal(r.timers.at(-1).ms, 800);
});

test('cancel(): ends the sequence, emits null, synthesises nothing', () => {
  const r = rig();
  r.bind('s', 'g h');
  r.fire('g');
  r.k.cancel();
  assert.equal(r.k.pending, false);
  assert.equal(r.pend.at(-1), null);
  r.k.cancel(); // idempotent
  const count = r.pend.length;
  r.k.cancel();
  assert.equal(r.pend.length, count);
  r.fire('h');
  assert.deepEqual(r.ran, []);
});

test('candidates: held modifiers and sequence prefix, live winners only', () => {
  const r = rig();
  r.bind('a.first', 'Alt+1');
  r.bind('a.second', 'Alt+1', {when: 'mode'});
  r.bind('a.s', 'Alt+S', {label: 'Shuffle'});
  r.bind('plain', 'p');
  r.bind('go.home', 'g h', {label: 'Home'});
  r.bind('go.docs', 'g d', {when: 'docs'});
  const alt = ids => r.k.candidates({mods: ['Alt']}).map(c => c.id).sort();
  assert.deepEqual(alt(), ['a.first', 'a.s']);
  r.flags.set('mode');
  assert.deepEqual(alt(), ['a.s', 'a.second'], 'one entry per key: the winner now');
  assert.deepEqual(r.k.candidates({prefix: 'g'}).map(c => c.id), ['go.home']);
  r.flags.set('docs');
  assert.deepEqual(r.k.candidates({prefix: 'g'}).map(c => c.id).sort(), ['go.docs', 'go.home']);
  assert.deepEqual(r.k.candidates({mods: ['Alt'], inField: true}), [], 'nothing fires in a field unless allowed');
  assert.equal(r.k.candidates({mods: ['Alt']}).find(c => c.id === 'a.s').keys, 'Alt+S');
});

test('reserved: tab switching, developer tools and window cycling are refused', async () => {
  const r = rig({dev: true});
  await r.k.loadReserved();
  const bad = (k, why) => assert.equal(r.k.validate('new', k).problems[0]?.reason, 'reserved', `${k}: ${why}`);
  bad('Ctrl+PageDown', 'next tab'); bad('Ctrl+PageUp', 'previous tab');
  bad('Ctrl+Shift+I', 'developer tools (PC)'); bad('Ctrl+Shift+PageDown', 'moves the tab');
  assert.equal(r.k.validate('new', 'Alt+x').problems.length, 0, 'an ordinary chord is fine');
  const mac = rig({dev: true, platform: true});
  for (const k of ['Meta+}', 'Meta+{', 'Meta+Alt+i', 'Meta+`']) assert.equal(mac.k.validate('new', k).problems[0]?.reason, 'reserved', `${k} on Mac`);
});

test('validate: invalid, reserved with reasons, duplicate, context, prefix', async () => {
  const r = rig({dev: true});
  await r.k.loadReserved();
  r.bind('open', 'Mod+o', {when: 'a'});
  r.bind('go', 'g h');
  const v = (keys, o) => r.k.validate('new', keys, o && {when: r.W(o.when)});
  assert.deepEqual(v('Mod+W').problems, [{combo: 'Mod+W', reason: 'reserved', note: 'closes the tab', with: []}]);
  assert.equal(v('Mod+W').ok, false);
  assert.equal(v('Hyper+W').problems[0].reason, 'invalid');
  assert.equal(v('Escape').ok, true, 'Escape is not reserved: a view may bind it (it runs only with no overlay open)');
  assert.equal(v('g Mod+w').problems[0].reason, 'reserved', 'a reserved chord anywhere in a sequence');
  assert.equal(v('Mod+o', {when: 'a'}).problems[0].reason, 'duplicate');
  assert.equal(v('Mod+o', {when: 'a'}).ok, true, 'a duplicate is reported, not refused');
  assert.equal(v('Mod+o', {when: 'b'}).problems[0].reason, 'context');
  assert.equal(v('g').problems[0].reason, 'prefix');
  assert.equal(v('g').ok, false);
  assert.equal(v('g', {when: 'x'}).problems[0].reason, 'prefix');
  r.bind('go2', 'z q', {when: 'mode'});
  assert.equal(v('z', {when: '!mode'}).problems.length, 0, 'disjoint contexts cannot clash');
  const app = cell(true);
  r.bind('cellular', 'Mod+u', {when: app});
  assert.equal(r.k.validate('other', 'Mod+u', {when: app}).problems[0].reason, 'duplicate', 'the very same app cell is the same context');
  assert.equal(r.k.validate('other', 'Mod+u', {when: cell(true)}).problems[0].reason, 'context', 'another app cell is another context');
  r.k.configure({reserved: {'Mod+J': 'opens downloads'}});
  assert.equal(v('Mod+J').problems[0].note, 'opens downloads');
});

test('platform: explicit option and navigator-style strings reach the module', () => {
  assert.equal(createKeys({window: {}, platform: true}).isMac, true);
  assert.equal(createKeys({window: {}, platform: false}).isMac, false);
  assert.equal(createKeys({window: {}, platform: 'MacIntel'}).format('Mod+K'), '⌘K');
  assert.equal(createKeys({window: {}, platform: 'Win32'}).format('Mod+K'), 'Ctrl+K');
  assert.equal(createKeys({window: {navigator: {platform: 'MacIntel'}}}).isMac, true, 'read from window.navigator, lazily');
  const win = {navigator: {platform: 'Win32'}};
  const k = createKeys({window: win});
  win.navigator.platform = 'MacIntel'; // before first use
  assert.equal(k.isMac, true);
});

test('remap, keysOf, list, unbind and rebinding', () => {
  const r = rig();
  const off = r.bind('x', ['a', 'b'], {label: 'Ex', group: 'G'});
  assert.deepEqual(r.k.keysOf('x'), ['a', 'b']);
  r.k.remap('x', 'Mod+q');
  assert.deepEqual(r.k.keysOf('x'), ['Mod+q']);
  assert.deepEqual(r.k.list()[0].display, ['Ctrl+Q']);
  r.fire('a');
  assert.deepEqual(r.ran, [], 'the old key no longer fires');
  r.fire('q', {ctrlKey: true});
  assert.deepEqual(r.ran, ['x']);
  r.k.remap('x', null);
  assert.deepEqual(r.k.keysOf('x'), ['a', 'b']);
  r.bind('x', 'c'); // rebinding replaces
  off(); // the old disposer must not remove the new binding
  assert.deepEqual(r.k.keysOf('x'), ['c']);
  assert.deepEqual(r.k.keysOf('nope'), []);
});

test('bind warns on invalid combos instead of throwing at dispatch', async () => {
  const r = rig({dev: true});
  const warn = console.warn; const seen = [];
  console.warn = (...a) => seen.push(a.join(' '));
  try { r.bind('bad', ['Hyper+K', 'ok']); r.fire('o', {code: 'KeyO'}); r.fire('k'); await r.k.loadReserved(); } finally { console.warn = warn; }
  assert.ok(seen.some(s => /bad.*invalid|Hyper/.test(s)), seen.join('|'));
  assert.deepEqual(r.ran, [], 'no crash, no accidental match');
});

test('pending binding cancelled when its sequence is unbound or remapped', () => {
  const r = rig();
  const off = r.bind('s', 'g h');
  r.fire('g');
  off();
  assert.equal(r.k.pending, false);
});

test('format translates key names in the document language by default; a given t wins', async () => {
  const {i18n} = await import('../../src/core/i18n.js');
  const off = i18n.add('es', {'x3.keymap': {Shift: 'Mayús', Space: 'Espacio', then: 'luego'}});
  try {
    const doc = {documentElement: {getAttribute: n => (n === 'lang' ? 'es' : null)}, addEventListener() {}, removeEventListener() {}};
    const k = createKeys({platform: false, window: {document: doc, addEventListener() {}, removeEventListener() {}}});
    assert.equal(k.format('Shift+Space'), 'Mayús+Espacio');
    assert.equal(k.format('g h'), 'G luego H');
    assert.equal(k.format('Shift+K', {t: w => w}), 'Shift+K');
    assert.equal(createKeys({platform: true, window: {document: doc}}).format('Shift+K'), '⇧K', 'Mac glyphs are never translated');
    k.bind({id: 'x', keys: ['Shift+Space'], run() {}});
    assert.deepEqual(k.list()[0].display, ['Mayús+Espacio']);
  } finally { off(); }
});

test('when is a cell: the key-bindings driver needs no flags; `live` fires when one moves; anything else is refused', async () => {
  const doc = {addEventListener() {}, removeEventListener() {}};
  const k = createKeys({platform: false, window: {document: doc, addEventListener() {}, removeEventListener() {}, navigator: {}}});
  const ready = cell(false);
  let ran = 0, live = 0;
  k.addEventListener('live', () => live++);
  const off = k.bind({id: 'a', keys: ['Mod+B'], when: ready, whenLabel: 'Editor ready', run: () => ran++});
  assert.equal('context' in k, false);
  assert.deepEqual([k.list()[0].live, k.list()[0].whenLabels], [false, ['Editor ready']]);
  k.handle(ev({key: 'b', code: 'KeyB', ctrlKey: true}));
  assert.equal(ran, 0);
  ready.setValue(true); ready.setValue(false); ready.setValue(true);
  await Promise.resolve();
  assert.equal(live, 1, 'one live per burst');
  k.handle(ev({key: 'b', code: 'KeyB', ctrlKey: true}));
  assert.equal(ran, 1);
  // rebinding the id, unbinding and disposing let go of the cell
  let subs = 0;
  const counted = {onDirty: fn => { subs++; const o = ready.onDirty(fn); return () => { subs--; o(); }; }, getValue: ready.getValue, hasValue: ready.hasValue};
  k.bind({id: 'a', keys: ['Mod+B'], when: counted, run() {}});
  k.bind({id: 'a', keys: ['Mod+B'], when: counted, run() {}});
  assert.equal(subs, 1, 'a rebind drops the old binding\'s subscription');
  off(); // the first binding's unbind: already replaced, harmless
  k.bind({id: 'z', keys: ['Mod+Z'], when: counted, run() {}})();
  assert.equal(subs, 1);
  k.dispose();
  assert.equal(subs, 0);
  assert.throws(() => k.bind({id: 'x', keys: ['X'], when: 'editor.focused', run() {}}), /`when` takes a Cell<boolean>/);
});

/* ---------- a shifted symbol is bound by the character it types ---------- */
test('Mod+> matches the physical Mod+Shift+Period chord (the browser reports key ">"); Mod+Shift+. does not', () => {
  for (const env of [PC, MAC]) {
    const e = {key: '>', code: 'Period', shiftKey: true, ...(env.mac ? {metaKey: true} : {ctrlKey: true})};
    assert.ok(matches('Mod+>', e, env));
    assert.equal(matches('Mod+Shift+.', e, env), false);
  }
});

test('display: hardware media keys read as words, never as DOM key names; named keys translate', () => {
  for (const env of [PC, MAC]) {
    assert.equal(format('MediaPlayPause', env), 'Media Play Pause');
    assert.equal(format('Shift+MediaTrackNext', env), env.mac ? '⇧Media Track Next' : 'Shift+Media Track Next');
    assert.equal(format('MediaTrackPrevious', env), 'Media Track Previous');
  }
  assert.equal(format('Space', PC), 'Space');
  assert.equal(format('PageUp', PC), 'Page Up');
  assert.equal(format('Ctrl+Alt+Shift+P', PC), 'Ctrl+Alt+Shift+P');
  const t = w => ({'Media Play Pause': 'Reproducir/Pausa'})[w] ?? w;
  assert.equal(format('MediaPlayPause', PC, {t}), 'Reproducir/Pausa', 'the words go through the catalogue');
  assert.equal(formatAria('Space MediaPlayPause', PC), 'Space / Media Play Pause');
  assert.equal(normalize('Comma', PC), ',', 'key aliases still resolve');
});

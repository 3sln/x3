import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCommands} from '../../src/command-system/commands.js';
import {createFlags} from '../../src/command-system/app-context-flags.js';
import {cell} from '../../src/internal/cells.js';
import {createI18n} from '../../src/core/i18n.js';
import {playerCommands} from '../../src/compositions/player-controls/commands.js';
import {mediaSession} from '../../src/compositions/player-controls/session.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const html = {getAttribute: n => (n === 'lang' ? 'en' : null), parentNode: null};

/** A scripted Transport: cells plus verbs that record calls and play nothing. `st` is its cells. */
function fakeTransport({duration = 600, title = 'Book', sleep = true} = {}) {
  const st = {playing: cell(false), position: cell(0), duration: cell(duration), rate: cell(1), title: cell(title), sleep: cell('off')};
  const calls = [];
  const t = {
    ...st, calls, st,
    play() { calls.push('play'); st.playing.setValue(true); },
    pause() { calls.push('pause'); st.playing.setValue(false); },
    seek(s) { calls.push(['seek', s]); st.position.setValue(Math.max(0, Math.min(st.duration.getValue(), s))); },
    setRate(r) { calls.push(['rate', r]); st.rate.setValue(r); },
    next() { calls.push('next'); },
    prev() { calls.push('prev'); },
  };
  if (sleep) t.setSleep = v => { calls.push(['sleep', v]); st.sleep.setValue(v); };
  else delete t.sleep;
  return t;
}

function makeUi() {
  const flags = createFlags({window: {}});
  const bound = new Map();
  const keys = Object.assign(new EventTarget(), {
    isMac: false, bind(def) { bound.set(def.id, def); return () => bound.delete(def.id); }, keysOf: id => bound.get(id)?.keys ?? [], format: k => k,
  });
  const i18n = createI18n({});
  const doc = {documentElement: html};
  html.ownerDocument = doc;
  const commands = createCommands({flags, bindings: keys, i18n, doc});
  return {ui: {flags, i18n, commands, doc, win: {}}, bound, keys};
}

function fakeSession() {
  const handlers = {}, calls = [];
  return {
    handlers, calls, metadata: null, playbackState: 'none',
    setActionHandler(a, f) { handlers[a] = f; },
    setPositionState(s) { calls.push(s); this.position = s; },
  };
}

test('playerCommands: verbs, default keys, labels and state follow the transport', async () => {
  const {ui, bound} = makeUi(), tr = fakeTransport();
  const off = playerCommands(ui, tr, {commands: ui.commands});
  assert.deepEqual(bound.get('player.toggle').keys, ['K', 'MediaPlayPause'], 'Space is the page\'s scroll key: not bound without `focused`');
  assert.deepEqual(bound.get('player.back').keys, ['J']);
  assert.deepEqual(bound.get('player.forward').keys, ['L']);
  assert.equal(ui.commands.get('player.toggle').label, 'Play');
  assert.equal(ui.commands.get('player.back').label, 'Back 10 seconds');
  assert.equal(ui.commands.get('player.forward').label, 'Forward 10 seconds', 'one step each way');
  assert.equal(ui.commands.get('player.forwardBig').label, 'Forward 30 seconds');
  assert.equal(ui.commands.get('player.seek').group, 'Now playing');
  await ui.commands.invoke('player.toggle');
  assert.deepEqual(tr.calls, ['play']);
  assert.equal(ui.commands.get('player.toggle').label, 'Pause');
  await ui.commands.invoke('player.toggle');
  assert.deepEqual(tr.calls, ['play', 'pause']);
  tr.calls.length = 0;
  await ui.commands.invoke('player.forward');
  await ui.commands.invoke('player.back');
  assert.deepEqual(tr.calls, [['seek', 10], ['seek', 0]], 'forward then back returns to the same point');
  tr.calls.length = 0;
  await ui.commands.invoke('player.forwardBig');
  await ui.commands.invoke('player.backBig');
  assert.deepEqual(tr.calls, [['seek', 30], ['seek', 0]]);
  // seek, rate and sleep are commands with one param each; its default is the transport's current value (a default, not state)
  const [time] = ui.commands.get('player.seek').params;
  assert.deepEqual([time.id, time.type, time.step, time.bigStep], ['time', 'range', 10, 30], 'the scrubber\'s arrows use the same steps');
  assert.deepEqual([time.min, time.max.getValue(), time.default.getValue()], [0, 600, 0], 'the end is the duration, the start the position');
  tr.calls.length = 0;
  await ui.commands.invoke('player.seek', {time: 125});
  assert.deepEqual(tr.calls, [['seek', 125]]);
  assert.equal(ui.commands.get('player.seek').params[0].default.getValue(), 125);
  await ui.commands.invoke('player.rate', {rate: '1.5'});
  assert.equal(tr.st.rate.getValue(), 1.5);
  const [rate] = ui.commands.get('player.rate').params;
  assert.equal(rate.default.getValue(), 1.5);
  assert.deepEqual(rate.options.getValue().map(o => o.label), ['0.8×', '1×', '1.25×', '1.5×', '2×']);
  assert.equal(time.format(3725), '1:02:05', 'durations come from i18n');
  await ui.commands.invoke('player.sleep', {sleep: '15'});
  assert.deepEqual(tr.calls.at(-1), ['sleep', '15']);
  assert.equal(ui.commands.get('player.sleep').params[0].options.getValue().find(o => o.value === '15').label, '15 minutes');
  for (const v of ['seek', 'rate', 'sleep', 'toggle']) assert.equal('value' in ui.commands.get(`player.${v}`), false, 'no command holds a value');
  off();
  assert.equal(ui.commands.has('player.toggle'), false, 'dispose unregisters everything');
  assert.equal(bound.size, 0);
});

test('playerCommands: Space and the arrows are bound only with a `focused` cell, symmetric, with Shift for the big step', async () => {
  const {ui, bound} = makeUi(), tr = fakeTransport(), focused = cell(false);
  playerCommands(ui, tr, {commands: ui.commands, focused});
  const rec = name => [...bound.values()].find(b => b.command === name && b.when);
  assert.deepEqual(bound.get('player.toggle').keys, ['K', 'MediaPlayPause']);
  assert.deepEqual(rec('player.toggle').keys, ['Space']);
  assert.equal(rec('player.toggle').when, focused, 'the page-scrolling keys carry the focus cell as their `when`');
  assert.deepEqual([rec('player.back').keys, rec('player.forward').keys], [['ArrowLeft'], ['ArrowRight']]);
  assert.deepEqual([rec('player.backBig').keys, rec('player.forwardBig').keys], [['Shift+ArrowLeft'], ['Shift+ArrowRight']]);
  assert.deepEqual([bound.get('player.back').keys, bound.get('player.forward').keys], [['J'], ['L']], 'J and L work wherever the player is active');
  assert.deepEqual([bound.get('player.backBig').keys, bound.get('player.forwardBig').keys], [['Shift+J'], ['Shift+L']]);
});

test('playerCommands: unavailable until loaded, optional verbs only when supported, keys can be off, quick order', async () => {
  const {ui, bound} = makeUi(), tr = fakeTransport({title: null, duration: 0, sleep: false});
  playerCommands(ui, tr, {commands: ui.commands, keys: false, quick: {toggle: 99, seek: 85}});
  assert.equal(ui.commands.get('player.toggle').enabled, false);
  assert.equal(ui.commands.has('player.sleep'), false, 'no setSleep: no sleep verb');
  assert.equal(ui.commands.has('player.next'), true);
  assert.deepEqual([...bound.values()].flatMap(b => b.keys), []);
  assert.equal(ui.commands.get('player.toggle').quick, 99);
  assert.equal(ui.commands.get('player.back').quick, false);
  const refused = await ui.commands.invoke('player.toggle');
  assert.equal(refused.ok, false);
  const chg = {n: 0};
  ui.commands.addEventListener('change', () => chg.n++);
  tr.st.title.setValue('Now');
  await tick();
  assert.equal(chg.n, 1, 'a transport cell firing repaints');
  assert.equal(ui.commands.get('player.toggle').enabled, true, 'transport changes repaint availability');
});

test('playerCommands: a flag gates every verb (player.visible)', async () => {
  const {ui} = makeUi(), tr = fakeTransport();
  ui.flags.define('player.visible', {label: 'The player is on screen'});
  playerCommands(ui, tr, {commands: ui.commands, when: ui.flags.cell('player.visible')});
  assert.equal(ui.commands.get('player.toggle').enabled, false);
  ui.flags.set('player.visible', true);
  assert.equal(ui.commands.get('player.toggle').enabled, true);
  ui.flags.set('player.visible', false);
  assert.equal(ui.commands.get('player.seek').enabled, false);
});

test('mediaSession: pause never toggles, play never pauses', () => {
  const {ui} = makeUi(), tr = fakeTransport(), ms = fakeSession();
  mediaSession(ui, tr, {mediaSession: ms});
  ms.handlers.pause(); // already paused: a Bluetooth "pause" must not start playback
  assert.deepEqual(tr.calls, []);
  ms.handlers.play();
  ms.handlers.play();
  assert.deepEqual(tr.calls, ['play']);
  ms.handlers.pause();
  ms.handlers.pause();
  assert.deepEqual(tr.calls, ['play', 'pause']);
});

test('mediaSession: seekto, seek offsets, skip policy (default) and chapter policy', () => {
  const {ui} = makeUi(), tr = fakeTransport(), ms = fakeSession();
  tr.st.position.setValue(100);
  const off = mediaSession(ui, tr, {mediaSession: ms});
  ms.handlers.seekto({seekTime: 42});
  assert.deepEqual(tr.calls.at(-1), ['seek', 42]);
  ms.handlers.seekbackward({seekOffset: 5});
  assert.deepEqual(tr.calls.at(-1), ['seek', 37]);
  ms.handlers.seekforward({});
  assert.deepEqual(tr.calls.at(-1), ['seek', 47], 'default forward is the same 10 s step');
  ms.handlers.nexttrack();
  assert.deepEqual(tr.calls.at(-1), ['seek', 57], 'skip policy: next track skips forward');
  ms.handlers.previoustrack();
  assert.deepEqual(tr.calls.at(-1), ['seek', 47]);
  off();
  const ms2 = fakeSession();
  mediaSession(ui, tr, {mediaSession: ms2, policy: 'chapter'});
  ms2.handlers.nexttrack();
  ms2.handlers.previoustrack();
  assert.deepEqual(tr.calls.slice(-2), ['next', 'prev']);
  const bare = fakeTransport(), noCh = fakeSession();
  delete bare.next; delete bare.prev;
  mediaSession(ui, bare, {mediaSession: noCh, policy: 'chapter'});
  assert.equal(noCh.handlers.nexttrack, undefined, 'no chapters: the action is not claimed');
});

test('mediaSession: playback state and position state follow the transport, not every tick', () => {
  const {ui} = makeUi(), tr = fakeTransport(), ms = fakeSession();
  mediaSession(ui, tr, {mediaSession: ms});
  assert.equal(ms.playbackState, 'paused');
  assert.deepEqual(ms.calls.at(-1), {duration: 600, position: 0, playbackRate: 1});
  tr.play();
  assert.equal(ms.playbackState, 'playing');
  const n = ms.calls.length;
  tr.st.position.setValue(0.1); // an ordinary tick
  assert.equal(ms.calls.length, n, 'small drift is not re-sent');
  tr.seek(300);
  assert.equal(ms.calls.length, n + 1, 'a jump is');
  assert.equal(ms.position.position, 300);
  tr.setRate(2);
  assert.equal(ms.position.playbackRate, 2);
  tr.st.duration.setValue(0); // unknown duration: never an invalid state
  tr.st.duration.setValue(Infinity);
});

test('mediaSession: single owner, and dispose clears handlers and state', () => {
  const {ui} = makeUi(), a = fakeTransport(), b = fakeTransport(), ms = fakeSession();
  const offA = mediaSession(ui, a, {mediaSession: ms});
  const offB = mediaSession(ui, b, {mediaSession: ms});
  ms.handlers.play();
  assert.deepEqual([a.calls, b.calls], [[], ['play']], 'the newest owner wins');
  a.pause(); a.st.position.setValue(500); a.play(); // the old transport changing must not touch the session any more
  assert.equal(ms.playbackState, 'playing', "b's state (a play handler ran on b), not a's");
  assert.notEqual(ms.position.position, 500);
  offA(); // disposing a replaced owner is a no-op: it must not clear the new owner's handlers
  assert.equal(typeof ms.handlers.play, 'function');
  offB();
  assert.equal(ms.handlers.play, null);
  assert.equal(ms.handlers.seekto, null);
  assert.equal(ms.playbackState, 'none');
  assert.equal(ms.metadata, null);
  b.play();
  assert.equal(ms.playbackState, 'none', 'no listener left behind');
});

test('mediaSession: no MediaSession in this environment is a harmless no-op', () => {
  const {ui} = makeUi();
  assert.equal(typeof mediaSession(ui, fakeTransport(), {mediaSession: null}), 'function');
});

/** Every module `entry` loads up front (static imports, `#dev` resolved to its default), as paths relative to src. */
function staticGraph(entry) {
  const src = fileURLToPath(new URL('../../src/', import.meta.url)), seen = new Set(), todo = [resolve(src, entry)];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const [, spec] of code.matchAll(/(?:^|[;\s])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) {
      if (spec?.startsWith('.')) todo.push(resolve(dirname(f), spec));
      else if (spec === '#dev') todo.push(resolve(src, 'internal/dev-off.js'));
    }
  }
  return [...seen].map(f => relative(src, f).split(sep).join('/'));
}

test('import graph: @3sln/ui/player-controls loads no command-system module and not the commands bridge', () => {
  const graph = staticGraph('compositions/player-controls/index.js');
  assert.ok(graph.includes('compositions/player-controls/scrubber.js') && graph.includes('compositions/player-controls/session.js'), graph.join(', '));
  assert.deepEqual(graph.filter(f => f.startsWith('command-system/') || f === 'compositions/player-controls/commands.js'), []);
  // the bridge is its own entry (@3sln/ui/player-controls/commands), and it too takes the registry as an argument
  assert.deepEqual(staticGraph('compositions/player-controls/commands.js').filter(f => f.startsWith('command-system/')), []);
});

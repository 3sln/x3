import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cell} from '../../src/internal/cells.js';
import {mediaSession} from '../../src/compositions/player-controls/session.js';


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

const makeUi = () => ({ui: {win: {}}});

function fakeSession() {
  const handlers = {}, calls = [];
  return {
    handlers, calls, metadata: null, playbackState: 'none',
    setActionHandler(a, f) { handlers[a] = f; },
    setPositionState(s) { calls.push(s); this.position = s; },
  };
}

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

test('import graph: @3sln/x3/player-controls has no commands, and loads no other composition', () => {
  const graph = staticGraph('compositions/player-controls/index.js');
  assert.ok(['scrubber.js', 'session.js', 'transport.js'].every(f => graph.includes(`compositions/player-controls/${f}`)), graph.join(', '));
  assert.deepEqual(graph.filter(f => /commands/.test(f)), [], 'nothing registers or builds commands');
  assert.deepEqual(graph.filter(f => f.startsWith('compositions/') && !f.startsWith('compositions/player-controls/')), []);
});

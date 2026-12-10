import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPlayer} from '../src/index.js';
import {fakeMedia, fakeTimers, flush, fakeFetch, bytes} from './fakes.mjs';

const book = () => ({id: 'b1', title: 'The Book', files: [
  {url: 'u0', duration: 600, size: 10, chapters: [{title: 'One', start: 0}, {title: 'Two', start: 300}]},
  {url: 'u1', duration: 600, size: 10, title: 'Three'},
  {url: 'u2', duration: 600, size: 10, title: 'Four'},
]});

function setup(o = {}) {
  const media = fakeMedia(), timers = fakeTimers(), saved = [];
  const player = createPlayer({media, timers, clock: timers.clock, fetch: o.fetch ?? null, onProgress: p => saved.push(p), ...o});
  return {media, timers, saved, player};
}

test('load parks at a position in book time; the transport cells follow', async () => {
  const {media, player} = setup();
  assert.equal(player.status.getValue(), 'idle');
  await player.load(book(), {position: 700});
  assert.deepEqual(media.loads, [{src: 'u1', at: 100}]);
  assert.equal(media.plays, 0, 'parked, not playing');
  assert.equal(player.title.getValue(), 'The Book');
  assert.equal(player.duration.getValue(), 1800);
  assert.equal(player.position.getValue(), 700);
  assert.equal(player.status.getValue(), 'ready');
  assert.deepEqual(player.chapter.getValue(), {index: 2, title: 'Three', at: 600, duration: 600});
  assert.deepEqual(player.chapters.getValue().map(c => c.title), ['One', 'Two', 'Three', 'Four']);
});

test('play, pause and time in book seconds', async () => {
  const {media, player} = setup();
  await player.load(book(), {position: 650});
  await player.play();
  assert.equal(player.playing.getValue(), true);
  media.to(70);
  assert.equal(player.position.getValue(), 670);
  player.pause();
  assert.equal(player.playing.getValue(), false);
});

test('a seek inside the loaded file is a seek; across files a load that keeps playing', async () => {
  const {media, player} = setup();
  await player.load(book(), {autoplay: true});
  await player.seek(400);
  assert.equal(media.loads.length, 1);
  assert.equal(media.time, 400);
  assert.equal(player.chapter.getValue().title, 'Two');
  await player.seek(1250);
  assert.deepEqual(media.loads.at(-1), {src: 'u2', at: 50});
  assert.equal(media.paused, false, 'still playing');
  assert.equal(player.position.getValue(), 1250);
});

test('skipBy crosses files and is clamped to the book', async () => {
  const {media, player} = setup();
  await player.load(book(), {position: 590});
  await player.skipBy(30);
  assert.deepEqual(media.loads.at(-1), {src: 'u1', at: 20});
  await player.skipBy(-60);
  assert.deepEqual(media.loads.at(-1), {src: 'u0', at: 560});
  await player.skipBy(-10_000);
  assert.equal(player.position.getValue(), 0);
});

test('next and prev move by chapter; prev past the first 3 s restarts the chapter', async () => {
  const {media, player} = setup();
  await player.load(book(), {position: 0});
  await player.next();
  assert.equal(player.chapter.getValue().title, 'Two');
  assert.equal(media.time, 300);
  media.to(310);
  await player.prev();
  assert.equal(media.time, 300, 'back to the start of Two');
  media.to(301);
  await player.prev();
  assert.equal(player.chapter.getValue().title, 'One');
  await player.toChapter(3);
  assert.deepEqual(media.loads.at(-1), {src: 'u2', at: 0});
});

test('at the end of a file the next one loads and plays in the same task', async () => {
  const {media, player} = setup();
  await player.load(book(), {position: 500, autoplay: true});
  media.duration = 600;
  media.end();
  // no await: nothing may wait at the boundary
  assert.deepEqual(media.loads.at(-1), {src: 'u1', at: 0});
  assert.equal(media.plays, 2);
  assert.equal(player.chapter.getValue().title, 'Three');
});

test('the next file is fetched ahead into a Blob and used at the boundary', async () => {
  const fetch = fakeFetch({u1: bytes(10)});
  const {media, player} = setup({fetch});
  await player.load(book(), {autoplay: true});
  media.to(200);
  assert.equal(fetch.calls.length, 0, 'not yet: more than five minutes left');
  media.to(320);
  await flush();
  assert.deepEqual(fetch.calls.map(c => c.url), ['u1']);
  media.end();
  assert.ok(media.loads.at(-1).src instanceof Blob, 'the primed bytes, not the URL');
});

test('a local copy wins over the network, both when loading and when priming', async () => {
  const local = new Blob(['x']);
  const fetch = fakeFetch({});
  const {media, player} = setup({fetch, resolve: async i => (i === 1 ? local : null)});
  await player.load(book(), {position: 650});
  assert.equal(media.loads[0].src, local);
  await player.seek(0);
  assert.equal(media.loads.at(-1).src, 'u0');
  await player.play();
  media.to(400);
  await flush();
  media.end();
  assert.equal(media.loads.at(-1).src, local, 'primed from the resolver');
  assert.equal(fetch.calls.length, 0);
});

test('without anything primed but with a resolver, the boundary asks it', async () => {
  const local = new Blob(['y']);
  const {media, player} = setup({resolve: async i => (i === 1 ? local : null)});
  await player.load(book(), {autoplay: true});
  media.end();
  await flush();
  assert.equal(media.loads.at(-1).src, local);
  assert.equal(media.paused, false);
});

test('an error recovers where it was, asking for fresh URLs first', async () => {
  let asked = 0;
  const {media, timers, player} = setup({onRecover: async b => { asked++; return {files: b.files.map((f, i) => ({url: `${f.url}?v${asked}#${i}`}))}; }});
  await player.load(book(), {position: 650, autoplay: true});
  media.to(80);
  media.emit('error');
  await timers.advance(400);
  assert.equal(asked, 1);
  assert.deepEqual(media.loads.at(-1), {src: 'u1?v1#1', at: 80});
  assert.equal(media.paused, false);
  assert.equal(player.status.getValue(), 'ready');
});

test('when recovery runs out it is an error, and retry() plays again', async () => {
  const {media, timers, player} = setup();
  await player.load(book(), {autoplay: true});
  media.to(42);
  media.refuse = Object.assign(new Error('gone'), {name: 'NotSupportedError'});
  media.emit('error');
  await timers.advance(5000);
  assert.equal(player.status.getValue(), 'error');
  assert.equal(player.error.getValue().code, 'network');
  assert.equal(player.playing.getValue(), false);
  media.emit('error'); // a late error event changes nothing
  media.refuse = null;
  await player.retry();
  assert.equal(player.status.getValue(), 'ready');
  assert.deepEqual(media.loads.at(-1), {src: 'u0', at: 42});
  assert.equal(media.paused, false);
});

test('a refused autoplay is "blocked" (it needs a tap), not an error', async () => {
  const {media, player} = setup();
  media.refuse = Object.assign(new Error('no'), {name: 'NotAllowedError'});
  await player.load(book(), {autoplay: true});
  assert.equal(player.status.getValue(), 'blocked');
  media.refuse = null;
  await player.play();
  assert.equal(player.playing.getValue(), true);
});

test('a slower earlier load does not win over a later one', async () => {
  let release;
  const gate = new Promise(r => { release = r; });
  const {media, player} = setup({resolve: async i => (i === 2 ? (await gate, new Blob(['late'])) : null)});
  await player.load(book());
  const slow = player.seek(1300);
  await player.seek(100);
  release();
  await slow;
  assert.equal(media.loads.at(-1).src, 'u0');
  assert.equal(player.position.getValue(), 100);
});

test('progress: at most every 10 s while playing, at once on pause and at the end', async () => {
  const {media, timers, saved, player} = setup();
  await player.load(book(), {autoplay: true});
  media.to(1);
  assert.equal(saved.length, 0);
  await timers.advance(11_000);
  media.to(12);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], {id: 'b1', position: 12, progress: 12 / 1800, finished: false, at: timers.clock()});
  media.to(13);
  assert.equal(saved.length, 1);
  player.pause();
  assert.equal(saved.length, 2);
  await player.toChapter(3);
  await player.play();
  media.end();
  assert.equal(saved.at(-1).finished, true);
  assert.equal(saved.at(-1).progress, 1);
  assert.equal(player.playing.getValue(), false);
});

test('sleep timer: minutes count down, fade over the last 10 s, then pause', async () => {
  const {media, timers, player} = setup();
  await player.load(book(), {autoplay: true});
  player.setSleep('15');
  assert.equal(player.sleep.getValue(), '15');
  assert.equal(player.sleepLeft.getValue(), 900);
  await timers.advance(895_000);
  assert.equal(player.sleepLeft.getValue(), 5);
  assert.ok(media.volume < 1 && media.volume >= 0.05, 'fading');
  await timers.advance(5_000);
  assert.equal(media.paused, true);
  assert.equal(player.sleep.getValue(), 'off');
  assert.equal(media.volume, 1, 'volume restored');
});

test('sleep timer: end of chapter pauses when the next chapter starts', async () => {
  const {media, player} = setup();
  await player.load(book(), {autoplay: true});
  player.setSleep('chapter');
  media.to(299);
  assert.equal(media.paused, false);
  media.to(300.2);
  assert.equal(media.paused, true);
  assert.equal(player.sleep.getValue(), 'off');
});

test('sleep timer: end of chapter at a file boundary loads the next file but waits', async () => {
  const {media, player} = setup();
  await player.load(book(), {position: 500, autoplay: true});
  player.setSleep('chapter');
  media.end();
  await flush();
  assert.equal(media.loads.at(-1).src, 'u1');
  assert.equal(media.paused, true);
  assert.equal(player.sleep.getValue(), 'off');
});

test('an unmeasured file learns its length from the element', async () => {
  const b = book();
  b.files[1].duration = 0;
  const {media, player} = setup();
  await player.load(b, {position: 650});
  assert.equal(player.duration.getValue(), 1200);
  media.duration = 480;
  media.emit('durationchange');
  assert.equal(player.duration.getValue(), 1680);
});

test('the rate is the transport\'s; a file with no source is an error', async () => {
  const {media, player} = setup();
  await player.load(book());
  player.setRate(1.5);
  assert.equal(player.rate.getValue(), 1.5);
  assert.equal(media.rate, 1.5);
  const b = book();
  b.files[0].url = null;
  await player.load(b);
  assert.equal(player.status.getValue(), 'error');
  assert.equal(player.error.getValue().code, 'no-source');
});

test('flush writes the pointer now; dispose stops listening', async () => {
  const {media, saved, player} = setup();
  await player.load(book(), {position: 30});
  player.flush();
  assert.equal(saved.at(-1).position, 30);
  player.dispose();
  media.to(50);
  assert.equal(player.position.getValue(), 30);
});

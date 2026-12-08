import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTabCaptureSession, supported} from '../../src/compositions/capture/index.js';

function harness({defer = false} = {}) {
  let stopped = 0, drawn = 0, frame, ended;
  const track = {stop() { stopped++; }, addEventListener(type, fn) { if (type === 'ended') ended = fn; }};
  const stream = {getTracks: () => [track]};
  const video = {
    videoWidth: 640, videoHeight: 480, play: async () => {},
    requestVideoFrameCallback(cb) { frame = cb; if (!defer) queueMicrotask(cb); return 1; },
    cancelVideoFrameCallback() {},
  };
  const canvas = {getContext: () => ({drawImage() { drawn++; }}), toBlob(cb) { cb(new Blob(['png'], {type: 'image/png'})); }};
  let prompts = 0, options;
  const window = {
    navigator: {mediaDevices: {getDisplayMedia: async o => { prompts++; options = o; return stream; }}},
    document: {createElement: tag => (tag === 'video' ? video : canvas)},
  };
  return {window, video, end: () => ended(), get stopped() { return stopped; }, get drawn() { return drawn; }, get prompts() { return prompts; }, get options() { return options; }, get ready() { return Boolean(frame); }};
}

test('supported is feature detection only', () => {
  assert.equal(supported({navigator: {mediaDevices: {getDisplayMedia() {}}}}), true);
  assert.equal(supported({navigator: {mediaDevices: {}}}), false);
  assert.equal(supported({navigator: {}}), false);
  assert.equal(supported(undefined), false);
});

test('a session asks once for this tab, reuses the stream and stops it', async () => {
  const h = harness(), session = createTabCaptureSession({window: h.window}), life = new AbortController();
  const a = await session.capture({signal: life.signal}), b = await session.capture({signal: life.signal});
  assert.equal(h.prompts, 1);
  assert.equal(h.options.preferCurrentTab, true);
  assert.equal(h.options.selfBrowserSurface, 'include');
  assert.equal(h.drawn, 2);
  assert.equal(h.stopped, 0);
  assert.equal(a.type, 'image/png');
  assert.equal(a.name, 'app-screenshot-1.png');
  assert.equal(b.name, 'app-screenshot-2.png');
  assert.equal(h.video.srcObject, null);
  life.abort();
  assert.equal(h.stopped, 1);
  session.stop();
  assert.equal(h.stopped, 1);
});

test('a named snapshot keeps its name; stop() releases the stream', async () => {
  const h = harness(), session = createTabCaptureSession({window: h.window});
  assert.equal((await session.capture({name: 'bug.png'})).name, 'bug.png');
  session.stop();
  assert.equal(h.stopped, 1);
  await session.capture({});
  assert.equal(h.prompts, 2);
  session.stop();
});

test('aborting while a frame is pending rejects with AbortError and releases the tracks', async () => {
  const h = harness({defer: true}), c = new AbortController(), session = createTabCaptureSession({window: h.window});
  const pending = session.capture({signal: c.signal});
  while (!h.ready) await new Promise(r => setTimeout(r));
  c.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  assert.equal(h.stopped, 1);
  assert.equal(h.video.srcObject, null);
});

test('a signal already aborted never asks', async () => {
  const h = harness(), c = new AbortController();
  c.abort();
  await assert.rejects(createTabCaptureSession({window: h.window}).capture({signal: c.signal}), {name: 'AbortError'});
  assert.equal(h.prompts, 0);
});

test('the person ending sharing stops the session; the next capture asks again', async () => {
  const h = harness(), session = createTabCaptureSession({window: h.window});
  await session.capture({});
  h.end();
  assert.equal(h.stopped, 1);
  await session.capture({});
  assert.equal(h.prompts, 2);
  session.stop();
});

test('a second capture while one runs is refused; a missing API is NotSupportedError', async () => {
  const h = harness({defer: true}), session = createTabCaptureSession({window: h.window});
  const first = session.capture({});
  while (!h.ready) await new Promise(r => setTimeout(r));
  await assert.rejects(session.capture({}), /already/);
  session.stop();
  await assert.rejects(first, {name: 'AbortError'});
  await assert.rejects(createTabCaptureSession({window: {navigator: {}}}).capture({}), {name: 'NotSupportedError'});
});

test('a refused prompt rejects with the browser error and leaves nothing running', async () => {
  const win = {navigator: {mediaDevices: {getDisplayMedia: async () => { throw new DOMException('no', 'NotAllowedError'); }}}};
  await assert.rejects(createTabCaptureSession({window: win}).capture({}), {name: 'NotAllowedError'});
});

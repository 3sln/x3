import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runSources, fold} from '../../src/compositions/pick/sources.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Collect every section call per source id.
const collect = async (sources, text = 'q', signal) => {
  const log = [];
  await runSources(sources, text, {signal, onSection: (s, p) => log.push({id: s.id, ...p})});
  return log;
};
const finals = (log, id) => log.filter(e => e.id === id && e.final);

test('a sync source finalises with its rows, in the same turn', () => {
  const log = [];
  runSources([{id: 'a', run: () => [{id: 1}]}], 'x', {onSection: (s, p) => log.push(p)});
  assert.equal(log.length, 1); // before any await: synchronous
  assert.deepEqual(log[0], {rows: [{id: 1}], final: true});
});

test('an async source resolves to one final; a streaming source yields parts then one final', async () => {
  const log = await collect([
    {id: 'a', run: async () => [{id: 1}]},
    {id: 'b', async *run() { yield [{id: 1}]; yield {rows: [{id: 2}], note: 'hi'}; }},
  ]);
  assert.equal(finals(log, 'a').length, 1);
  assert.equal(finals(log, 'b').length, 1);
  assert.deepEqual(log.filter(e => e.id === 'b').map(e => [e.rows?.map(r => r.id), e.note, !!e.final]),
    [[[1], undefined, false], [[2], 'hi', false], [undefined, undefined, true]]);
});

test('review bug 9: a throwing, rejecting or breaking source ends in error unavailable, never silently empty', async () => {
  const log = await collect([
    {id: 'sync', run() { throw new Error('boom'); }},
    {id: 'async', run: () => Promise.reject(new Error('503 down'))},
    {id: 'stream', async *run() { yield [{id: 1}]; throw new Error('cut'); }},
  ]);
  for (const id of ['sync', 'async', 'stream']) {
    const f = finals(log, id);
    assert.equal(f.length, 1, id);
    assert.equal(f[0].error, 'unavailable', id);
  }
  assert.equal(finals(log, 'async')[0].detail, '503 down');
  assert.deepEqual(finals(log, 'async')[0].rows, []);
});

test('review bug 10: a hanging source reports slow, then timeout, once each, and its signal is aborted', async () => {
  let aborted = false;
  const log = await collect([{id: 'h', slowAfter: 20, timeout: 60, run: (t, {signal}) => new Promise(() => signal.addEventListener('abort', () => { aborted = true; }))}]);
  assert.deepEqual(log.map(e => e.slow ? 'slow' : e.final ? e.error : '?'), ['slow', 'timeout']);
  assert.equal(aborted, true);
});

test('a late result after the timeout is ignored (one final only)', async () => {
  const log = await collect([{id: 'l', timeout: 30, run: async () => { await sleep(80); return [{id: 1}]; }}]);
  await sleep(100);
  assert.equal(finals(log, 'l').length, 1);
  assert.equal(finals(log, 'l')[0].error, 'timeout');
});

test('review bug 11: a failing source does not stop the others', async () => {
  const log = await collect([{id: 'bad', run() { throw new Error('x'); }}, {id: 'good', run: async () => [{id: 1}]}]);
  assert.equal(finals(log, 'good')[0].rows.length, 1);
  assert.equal(finals(log, 'bad')[0].error, 'unavailable');
});

test('a fast source is never reported slow', async () => {
  const log = await collect([{id: 'f', slowAfter: 30, run: async () => { await sleep(5); return []; }}]);
  await sleep(50);
  assert.equal(log.some(e => e.slow), false);
});

test('minQuery skips a source; debounce delays it; abort stops everything and reports nothing', async () => {
  const ran = [];
  await collect([{id: 'min', minQuery: 3, run: () => { ran.push('min'); return []; }}, {id: 'ok', run: () => { ran.push('ok'); return []; }}], 'ab');
  assert.deepEqual(ran, ['ok']);

  const ac = new AbortController();
  const log = [];
  const p = runSources([{id: 'd', debounce: 40, run: () => { ran.push('d'); return [{id: 1}]; }}, {id: 's', timeout: 500, run: () => new Promise(() => {})}], 'q', {signal: ac.signal, onSection: (s, part) => log.push(part)});
  ac.abort();
  await p; // resolves promptly on abort
  await sleep(80);
  assert.deepEqual(log, []);
  assert.equal(ran.includes('d'), false);
});

test('an aborted signal up front runs nothing', async () => {
  const ac = new AbortController();
  ac.abort();
  const ran = [];
  await runSources([{id: 'a', run: () => { ran.push(1); return []; }}], 'q', {signal: ac.signal, onSection: () => ran.push('sec')});
  assert.deepEqual(ran, []);
});

test('fold ignores case and accents', () => {
  assert.equal(fold('Ünïcode É'), 'unicode e');
});

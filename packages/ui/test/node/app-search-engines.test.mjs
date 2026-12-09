import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lexical, semantic, hybrid} from '../../src/compositions/app-search/engines.js';
import {runSources} from '../../src/compositions/pick/sources.js';

const docs = [
  {id: 'cafe', title: 'Café Society', keywords: 'coffee shop', subtitle: 'A novel'},
  {id: 'fuzzy', title: 'FuzzyThing', subtitle: 'misc'},
  {id: 'zed', title: 'Zed', keywords: 'cafe'},
  {id: 'jp', title: '東京物語'},
];
const ids = hits => hits.map(h => h.id);
const lex = o => { const e = lexical(o); e.index('s', docs); return e; };
const all = async out => { // collect an engine's query, whatever shape it answers in
  if (!out?.[Symbol.asyncIterator]) return [{hits: await out}];
  const parts = [];
  for await (const p of out) parts.push(p);
  return parts;
};

test('lexical: diacritic- and case-insensitive prefix, with title ranges to highlight', () => {
  const hits = lex().query('CAFE', {source: 's'});
  assert.deepEqual(ids(hits), ['cafe', 'zed']); // a prefix of the title beats a keyword hit
  assert.deepEqual(hits[0].matches, [[0, 4]]);
  assert.deepEqual(ids(lex().query('café', {source: 's'})), ['cafe', 'zed']);
});

test('lexical: fuzzy subsequence, every token must match, CJK substrings', () => {
  assert.deepEqual(ids(lex().query('fzy', {source: 's'})), ['fuzzy']);
  assert.deepEqual(ids(lex().query('coffee novel', {source: 's'})), ['cafe']);
  assert.deepEqual(ids(lex().query('coffee zzz', {source: 's'})), []);
  assert.deepEqual(ids(lex().query('物語', {source: 's'})), ['jp']);
});

test('lexical: field weights are the app\'s', () => {
  assert.deepEqual(ids(lex({fields: {keywords: 1}}).query('cafe', {source: 's'})), ['zed']);
  assert.deepEqual(ids(lex({fields: {title: 1}, threshold: 1.1}).query('cafe', {source: 's'})), ['cafe']);
});

test('lexical: an unindexed source has no hits, and limit caps them', () => {
  assert.deepEqual(lexical().query('x', {source: 'nope'}), []);
  assert.equal(lex().query('e', {source: 's', limit: 1}).length, 1);
});

const embed = async t => [/coffee|cafe/i.test(t) ? 1 : 0, /fuzz/i.test(t) ? 1 : 0, 0.01];

test('semantic: the app embeds; cosine ranks; supplied vectors need no embed at index time', async () => {
  const calls = [];
  const e = semantic({embed: async t => { calls.push(t); return embed(t); }});
  await e.index('s', [{id: 'a', title: 'coffee shop'}, {id: 'b', title: 'fuzzy', vector: [0, 1, 0]}]);
  assert.deepEqual(calls, ['coffee shop']); // b brought its own vector
  assert.deepEqual(ids(await e.query('cafe', {source: 's'})), ['a']);
  assert.deepEqual(ids(await e.query('fuzz', {source: 's'})), ['b']);
});

test('hybrid: reciprocal-rank fusion rewards agreement, and streams the first engine before fusing', async () => {
  const h = hybrid([lexical(), semantic({embed})]);
  await h.index('s', docs);
  const parts = await all(h.query('cafe', {source: 's'}));
  assert.equal(parts.length, 2);
  assert.deepEqual(ids(parts[0].hits), ['cafe', 'zed']); // lexical, as soon as it is ready
  assert.equal(parts[1].replace, true);
  assert.deepEqual(parts[1].failed, []);
  assert.equal(ids(parts[1].hits)[0], 'cafe'); // both engines rank it first
  assert.match(parts[1].hits[0].why, /lexical\+semantic/);
});

test('hybrid with a failing embed() still finalises: lexical rows, the engine named, nothing pending', async () => {
  const h = hybrid([lexical(), semantic({embed: async () => { throw new Error('model not loaded'); }})]);
  await h.index('s', docs); // the semantic index failure is isolated too
  const last = (await all(h.query('cafe', {source: 's'}))).at(-1);
  assert.deepEqual(ids(last.hits), ['cafe', 'zed']);
  assert.deepEqual(last.failed, ['Semantic']);
});

test('hybrid: a query-time failure (index fine) is isolated the same way', async () => {
  let n = 0;
  const h = hybrid([lexical(), semantic({embed: async t => { if (n++ >= docs.length) throw new Error('OOM'); return embed(t); }})]);
  await h.index('s', docs);
  const last = (await all(h.query('cafe', {source: 's'}))).at(-1);
  assert.deepEqual(last.failed, ['Semantic']);
  assert.deepEqual(ids(last.hits), ['cafe', 'zed']);
});

test('hybrid: when every engine fails the query rejects, so the source reads "unavailable"', async () => {
  const h = hybrid([{id: 'x', index() {}, query() { throw new Error('no'); }}]);
  await h.index('s', docs);
  const log = [];
  await runSources([{id: 'src', run: () => h.query('q', {source: 's'})}], 'q', {onSection: (s, p) => log.push(p)});
  const final = log.filter(p => p.final);
  assert.equal(final.length, 1);
  assert.equal(final[0].error, 'unavailable');
});

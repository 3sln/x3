// @3sln/x3/app-search/engines: the semantic shell and hybrid fusion (the lexical engine ships with search itself).
// DOM-free. The app brings the embedding model: nothing here knows how a vector is made.
export {lexical} from './lexical.js';

const cosine = (a, b) => {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? d / Math.sqrt(x * y) : 0;
};

/**
 * semantic({embed, threshold = .3, text, label}): `embed(text, {signal}) -> number[] | Promise<number[]>` is
 * the app's. A doc brings its own `vector` (computed offline: nothing to wait for), or is embedded from
 * `text(doc)` (default: title, keywords, subtitle) when it is indexed. Ranked by cosine similarity.
 */
export function semantic({embed, threshold = 0.3, text = d => [d.title, d.keywords, d.subtitle].filter(Boolean).join(' '), label = 'Semantic'}) {
  const idx = new Map();
  return {
    id: 'semantic', label,
    async index(source, docs) {
      idx.set(source, await Promise.all(docs.map(async d => ({id: d.id, v: d.vector ?? (await embed(text(d)))}))));
    },
    async query(q, {source, signal, limit = 30}) {
      const v = await embed(q, {signal});
      return (idx.get(source) ?? []).map(d => ({id: d.id, score: cosine(v, d.v), why: 'semantic'}))
        .filter(h => h.score >= threshold).sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
}

const last = async out => { // the final hits of an engine's query, whatever shape it answers in
  if (!out?.[Symbol.asyncIterator]) return out;
  let hits = [];
  for await (const p of out) hits = p.hits ?? p;
  return hits;
};

/**
 * hybrid([lexical(), semantic({embed})], {k = 60}): reciprocal-rank fusion. The first engine's hits are
 * yielded as soon as they exist, then the fused list replaces them. Each engine is isolated: one that
 * throws, rejects or fails to index (a model that did not load) is dropped from the fusion and named in
 * `failed`; the query still finalises, with the others' hits.
 */
export function hybrid(engines, {k = 60, label = 'Hybrid'} = {}) {
  const broken = new Map(); // source -> the engines whose index failed
  return {
    id: 'hybrid', label,
    async index(source, docs) {
      const bad = new Set();
      broken.set(source, bad);
      await Promise.all(engines.map(async e => { try { await e.index(source, docs); } catch { bad.add(e); } }));
    },
    async *query(q, o) {
      const bad = broken.get(o.source) ?? new Set(), failed = [];
      const name = e => { failed.push(e.label ?? e.id); return null; };
      const runs = engines.map(async e => {
        if (bad.has(e)) return name(e);
        try { return await last(e.query(q, o)); } catch { return o.signal?.aborted ? null : name(e); }
      });
      const first = await runs[0];
      if (first && engines.length > 1) yield {hits: first};
      const lists = [first, ...(await Promise.all(runs.slice(1)))];
      if (o.signal?.aborted) return;
      if (failed.length === engines.length) throw new Error(`${failed.join(', ')} unavailable`);
      const fused = new Map();
      for (const list of lists) list?.forEach((h, rank) => {
        const f = fused.get(h.id) ?? {id: h.id, score: 0, why: []};
        f.score += 1 / (k + rank + 1);
        f.why.push(h.why);
        if (h.matches) f.matches = h.matches;
        fused.set(h.id, f);
      });
      const hits = [...fused.values()].sort((a, b) => b.score - a.score).slice(0, o.limit ?? 30).map(f => ({...f, why: [...new Set(f.why)].join('+')}));
      yield {hits, replace: engines.length > 1, failed};
    },
  };
}

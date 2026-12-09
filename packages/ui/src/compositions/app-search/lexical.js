// The shipped lexical engine: local, synchronous, diacritic- and case-insensitive, CJK-aware, with
// word-start prefixes, substrings, a forgiving subsequence ("fz" finds "FuZzy") and one transposition ("srot"). DOM-free.
//
// An engine is {id, label?, index(sourceId, docs) -> void | Promise, query(text, {source, signal, limit})}
// where query returns hits | Promise<hits> | AsyncIterable<hits | {hits, replace?, failed?}> and
// hit = {id, score, matches?: [[from, to]], why?}. `docs` are {id, title, subtitle?, keywords?, vector?, ...}.
import {fold} from '../pick/sources.js';

const CJK = /[぀-ヿ㐀-鿿가-힯]/;
const WORD = /[\p{L}\p{N}]/u;

const starts = s => {
  const out = new Set([0]);
  for (let i = 1; i < s.length; i++) {
    const p = s[i - 1], c = s[i];
    if ((!WORD.test(p) && WORD.test(c)) || (/\p{Ll}/u.test(p) && /\p{Lu}/u.test(c)) || CJK.test(c)) out.add(i);
  }
  return out;
};

/** One token against one prepared field {f: folded text, w: word starts}: 1.2 prefix, 1 word start, .6 inside, <= .35 subsequence. */
function token(tok, {f, w}) {
  let best = {s: 0, m: []};
  for (let i = f.indexOf(tok); i >= 0; i = f.indexOf(tok, i + 1)) {
    const s = i === 0 ? 1.2 : w.has(i) ? 1 : CJK.test(tok) ? 0.9 : 0.6;
    if (s > best.s) best = {s, m: [[i, i + tok.length]]};
  }
  if (best.s || tok.length < 2 || CJK.test(tok)) return best;
  let sub = null; // the tightest window holding the letters in order
  for (let st = f.indexOf(tok[0]); st >= 0; st = f.indexOf(tok[0], st + 1)) {
    const m = [];
    let j = 0, ws = 0;
    for (let k = st; k < f.length && j < tok.length; k++) if (f[k] === tok[j]) { if (w.has(k)) ws++; m.push([k, k + 1]); j++; }
    if (j < tok.length) break;
    const span = m.at(-1)[0] - st + 1;
    if (!sub || span < sub.span || (span === sub.span && ws > sub.ws)) sub = {span, ws, m};
  }
  if (sub) return {s: Math.min(0.35, 0.12 + (0.15 * tok.length) / sub.span + 0.05 * sub.ws), m: sub.m};
  // one transposition ("srot" for "sort"): the token with two neighbours swapped, at a word start
  for (let k = 0; tok.length > 2 && k < tok.length - 1; k++) {
    const t = tok.slice(0, k) + tok[k + 1] + tok[k] + tok.slice(k + 2);
    for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + 1)) if (w.has(i)) return {s: 0.3, m: [[i, i + t.length]]};
  }
  return best;
}

/** Prepare a document once: folded fields and their word starts. */
export const prepare = (doc, fields) => {
  const p = {};
  for (const k in fields) if (doc[k]) { const raw = String(doc[k]); p[k] = {f: fold(raw), w: starts(raw)}; }
  return p;
};

/** Score `text` against a prepared doc: every token must match some field. -> {score, matches} | null */
export function score(text, prepared, fields) {
  const toks = fold(text).split(/\s+/).filter(Boolean);
  if (!toks.length) return null;
  let total = 0;
  const matches = [];
  for (const tok of toks) {
    let best = 0, bm = null;
    for (const k in fields) {
      const f = prepared[k];
      if (!f) continue;
      const r = token(tok, f);
      if (r.s * fields[k] > best) { best = r.s * fields[k]; bm = k === 'title' ? r.m : null; }
    }
    if (!best) return null;
    total += best;
    if (bm) matches.push(...bm);
  }
  return {score: total / toks.length, matches};
}

/** lexical({fields: {title: 1, keywords: .8, subtitle: .5}, threshold: .2}) */
export function lexical({fields = {title: 1, keywords: 0.8, subtitle: 0.5}, threshold = 0.2} = {}) {
  const idx = new Map();
  return {
    id: 'lexical', label: 'Lexical',
    index(source, docs) { idx.set(source, docs.map(d => ({id: d.id, p: prepare(d, fields)}))); },
    query(text, {source, limit = 30}) {
      const hits = [];
      for (const d of idx.get(source) ?? []) {
        const r = score(text, d.p, fields);
        if (r && r.score >= threshold) hits.push({id: d.id, score: r.score, matches: r.matches, why: 'lexical'});
      }
      return hits.sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
}

// The shipped catalogues by locale tag, loaded lazily. Core imports this module once, the first time a page
// needs a language other than English, and asks it for the catalogue that serves a tag.
//
// Matching walks the tag from most to least specific, ignoring case: `pt-BR` -> `pt-br`, `pt`. Aliases map region
// and legacy tags onto the catalogue that serves them: Chinese by region (`zh-TW` -> Traditional, `zh-CN` -> Simplified,
// bare `zh` -> Simplified) unless the tag names its script (`zh-Hant-*`, `zh-Hans-*`), Portuguese outside Brazil to
// `pt-PT`, and the old ISO codes for Hebrew (`iw`) and Indonesian (`in`).
export const shipped = {
  ar: () => import('./ar.js'),
  bn: () => import('./bn.js'),
  de: () => import('./de.js'),
  es: () => import('./es.js'),
  fa: () => import('./fa.js'),
  fr: () => import('./fr.js'),
  he: () => import('./he.js'),
  hi: () => import('./hi.js'),
  id: () => import('./id.js'),
  it: () => import('./it.js'),
  ja: () => import('./ja.js'),
  ko: () => import('./ko.js'),
  nl: () => import('./nl.js'),
  pl: () => import('./pl.js'),
  pt: () => import('./pt.js'),
  'pt-PT': () => import('./pt-PT.js'),
  ru: () => import('./ru.js'),
  sv: () => import('./sv.js'),
  th: () => import('./th.js'),
  tr: () => import('./tr.js'),
  uk: () => import('./uk.js'),
  vi: () => import('./vi.js'),
  'zh-Hans': () => import('./zh-Hans.js'),
  'zh-Hant': () => import('./zh-Hant.js'),
};

const hans = 'zh-Hans', hant = 'zh-Hant', ptPT = 'pt-PT';
const alias = {
  zh: hans, 'zh-cn': hans, 'zh-sg': hans, 'zh-my': hans,
  'zh-tw': hant, 'zh-hk': hant, 'zh-mo': hant,
  'pt-ao': ptPT, 'pt-cv': ptPT, 'pt-gw': ptPT, 'pt-mo': ptPT, 'pt-mz': ptPT, 'pt-st': ptPT, 'pt-tl': ptPT, 'pt-ch': ptPT, 'pt-lu': ptPT, 'pt-gq': ptPT,
  iw: 'he', in: 'id',
};
const lower = map => Object.assign(Object.create(null), Object.fromEntries(Object.keys(map).map(k => [k.toLowerCase(), k])));
const keys = lower(shipped);

/** The key of a tag-keyed map (its keys lowercased: `ks`) that serves `tag` (`zh-TW` -> `zh-Hant`, `es-MX` -> `es`), or undefined. */
const matchIn = (ks, tag) => {
  for (let t = String(tag ?? '').toLowerCase().replace(/_/g, '-'); t; t = t.slice(0, Math.max(0, t.lastIndexOf('-')))) {
    const hit = ks[t] ?? ks[alias[t]?.toLowerCase()];
    if (hit) return hit;
  }
};

/** The shipped catalogue tag that serves `tag`, or undefined. */
export const match = tag => matchIn(keys, tag);

/** A library's loader map (`{de: () => import('./de.js')}`): the entry that serves `tag`, loaded, or undefined. */
export const pick = (map, tag) => { const k = matchIn(lower(map), tag); return k && map[k](); };

/** The catalogue module for `tag`, or undefined when none is shipped. */
export default tag => {
  const m = match(tag);
  return m && shipped[m]();
};

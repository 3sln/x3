// Checks a shipped catalogue against the extracted template. Used by i18n-catalogues.test.mjs, and runnable on its
// own while translating: `node test/node/i18n-check.mjs de` (from packages/ui) prints every problem in de.js.
import {readFileSync} from 'node:fs';

export const template = JSON.parse(readFileSync(new URL('../../src/i18n/template.json', import.meta.url), 'utf8'));

const CLDR = ['zero', 'one', 'two', 'few', 'many', 'other'];
const named = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
const plural = v => v != null && typeof v === 'object';

/** Every problem with `catalogue` (a bab messages object) as the catalogue for `tag`; [] when it is complete. */
export function problems(tag, catalogue) {
  const out = [];
  const need = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  for (const [scope, msgs] of Object.entries(template))
    for (const [id, src] of Object.entries(msgs)) {
      const at = `${tag} ${scope}: ${JSON.stringify(id)}`;
      const v = catalogue[scope]?.[id];
      if (v == null) { out.push(`${at} is missing`); continue; }
      if (plural(src) !== plural(v)) { out.push(`${at} must be ${plural(src) ? 'a plural object' : 'a string'}`); continue; }
      const forms = plural(v) ? Object.entries(v) : [['', v]];
      if (plural(v)) {
        for (const c of need) if (!(c in v)) out.push(`${at} lacks the "${c}" form`);
        for (const c of Object.keys(v)) if (!CLDR.includes(c)) out.push(`${at} has an unknown form "${c}"`);
      }
      for (const [c, text] of forms) {
        if (typeof text !== 'string' || !text.trim()) { out.push(`${at}${c && ` (${c})`} is empty`); continue; }
        if (named(text) !== named(id)) out.push(`${at}${c && ` (${c})`} has placeholders {${named(text)}}, the source has {${named(id)}}`);
        // {#} is the count: every form says it, except the singular-like ones a language may spell out
        if (id.includes('{#}') && !text.includes('{#}') && !['zero', 'one', 'two'].includes(c)) out.push(`${at}${c && ` (${c})`} lacks {#}`);
        if (!id.includes('{#}') && text.includes('{#}')) out.push(`${at}${c && ` (${c})`} has a {#} the source lacks`);
      }
    }
  for (const [scope, msgs] of Object.entries(catalogue))
    for (const id of Object.keys(msgs)) if (!(id in (template[scope] ?? {}))) out.push(`${tag} ${scope}: ${JSON.stringify(id)} is not in the template`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tag = process.argv[2];
  const {default: c} = await import(new URL(`../../src/i18n/${tag}.js`, import.meta.url));
  const p = problems(tag, c);
  console.log(p.length ? p.join('\n') : `${tag}: complete`);
  process.exitCode = p.length ? 1 : 0;
}

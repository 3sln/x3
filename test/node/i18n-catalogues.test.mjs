import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createI18n} from '../../src/core/i18n.js';
import load, {shipped, match} from '../../src/i18n/index.js';
import {template, problems} from './i18n-check.mjs';

const src = fileURLToPath(new URL('../../src/', import.meta.url));

// Node only: the check asks Intl for each language's plural forms, and Bun on Linux adds a "one" Vietnamese does not have.
(process.versions.bun ? test.skip : test)('every shipped catalogue covers every template id and plural category, with the source placeholders', async () => {
  for (const [tag, get] of Object.entries(shipped)) {
    const {default: c} = await get();
    assert.deepEqual(problems(tag, c), [], tag);
  }
});

test('every catalogue file in src/i18n is in the locale index', () => {
  const files = readdirSync(join(src, 'i18n')).filter(f => f.endsWith('.js') && !['index.js', 'source.js'].includes(f)).map(f => f.slice(0, -3));
  assert.deepEqual(files.sort(), Object.keys(shipped).sort());
});

test('locale matching: region, script and legacy tags find their catalogue', () => {
  const cases = {
    'zh-CN': 'zh-Hans', 'zh-SG': 'zh-Hans', zh: 'zh-Hans', 'zh-Hans': 'zh-Hans', 'zh-Hans-HK': 'zh-Hans',
    'zh-TW': 'zh-Hant', 'zh-HK': 'zh-Hant', 'zh-MO': 'zh-Hant', 'zh-Hant': 'zh-Hant', 'zh-Hant-CN': 'zh-Hant', zh_tw: 'zh-Hant',
    'es-MX': 'es', ES: 'es', 'pt-BR': 'pt', pt: 'pt', 'pt-PT': 'pt-PT', 'pt-AO': 'pt-PT', 'pt-MZ': 'pt-PT',
    'ar-EG': 'ar', 'fa-IR': 'fa', 'he-IL': 'he', iw: 'he', in: 'id', 'sr-Latn-RS': undefined, en: undefined, 'en-GB': undefined, fi: undefined, '': undefined,
  };
  for (const [tag, want] of Object.entries(cases)) assert.equal(match(tag), want, tag);
});

test('the window chain translates through the index: zh-TW is Traditional, zh-CN Simplified, ru plurals', async () => {
  const i = createI18n({shipped: load});
  const node = lang => ({parentNode: null, getAttribute: n => (n === 'lang' ? lang : null)});
  const say = (lang, id, p) => String(i.for(node(lang), 'x3')(id, p));
  for (const l of ['zh-TW', 'zh-CN', 'ru', 'pt-PT', 'ar']) say(l, 'Close');
  await i.ready();
  const [hant, hans] = await Promise.all([shipped['zh-Hant'](), shipped['zh-Hans']()]);
  assert.equal(say('zh-TW', 'Close'), hant.default.x3.Close);
  assert.equal(say('zh-CN', 'Close'), hans.default.x3.Close);
  assert.notEqual(say('zh-TW', 'Search'), say('zh-CN', 'Search'));
  const ru = (await shipped.ru()).default.x3['{#} items'];
  const n = (count, form) => ru[form].replace('{#}', new Intl.NumberFormat('ru').format(count));
  assert.deepEqual([1, 3, 5, 1.5].map(count => say('ru', '{#} items', {count})), [n(1, 'one'), n(3, 'few'), n(5, 'many'), n(1.5, 'other')]);
  const ar = (await shipped.ar()).default.x3['{#} items'];
  for (const [count, form] of [[0, 'zero'], [1, 'one'], [2, 'two'], [3, 'few'], [11, 'many'], [100, 'other']])
    assert.equal(say('ar', '{#} items', {count}), ar[form].replace('{#}', new Intl.NumberFormat('ar').format(count)), `ar ${count}`);
});

// The literals the code passes straight to a translator must be in the template, so `bun run i18n` and the catalogues
// see them. (A literal rendered without a translator cannot be told from a key name, CSS or an error by a scan, so
// that direction is a review rule: see CONTRIBUTING.md.)
test('every literal the code translates is in the template', () => {
  const known = new Set(Object.values(template).flatMap(m => Object.keys(m)));
  const walk = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith('.js') ? [join(d, f)] : []));
  const files = ['core', 'compositions', 'internal'].flatMap(d => walk(join(src, d))).filter(f => !f.endsWith('/feedback/draft.js')); // draft.js's tx() is an IndexedDB transaction
  const call = /(?<![\w.$])(?:tr|t|T|C|tx|S|P)\(\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g;
  const missing = [];
  for (const f of files)
    for (const m of readFileSync(f, 'utf8').matchAll(call)) {
      const id = m[2].replace(/\\(.)/g, '$1');
      if (/[A-Za-z]/.test(id) && !known.has(id)) missing.push(`${f.slice(src.length)}: ${id}`);
    }
  assert.deepEqual(missing, []);
});

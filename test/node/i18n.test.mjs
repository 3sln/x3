import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createI18n, scopeWalk, localeWalk, localeOf} from '../../src/core/i18n.js';
import es from '../../src/i18n/es.js';

// A minimal element: lang attribute, parent, optional shadow host.
const el = (lang, parent) => ({
  parentNode: parent ?? null,
  getAttribute: n => (n === 'lang' ? lang : null),
});
const html = lang => ({getAttribute: n => (n === 'lang' ? lang : null)});
// A shipped loader that serves one language
const only = (lang, load) => tag => (tag === lang ? load() : undefined);
const withDoc = (lang, node) => {
  node.ownerDocument = {documentElement: html(lang)};
  return node;
};

test('scopeWalk and localeWalk', () => {
  assert.deepEqual(scopeWalk('x3.nook'), ['x3.nook', 'x3', '']);
  assert.deepEqual(scopeWalk(''), ['']);
  assert.deepEqual(localeWalk('es-MX'), ['es-MX', 'es']);
});

test('locale: nearest [lang], through shadow hosts, else html lang', () => {
  const host = el('fr');
  const inner = {parentNode: null, host, getAttribute: () => null}; // shadow root
  const leaf = withDoc('de', {parentNode: inner, getAttribute: () => null});
  assert.equal(localeOf(leaf), 'fr');
  assert.equal(localeOf(withDoc('de', el(null))), 'de');
  assert.equal(localeOf(withDoc('', el(null))), 'en');
});

test('chain order: app over shipped over source', async () => {
  const i = createI18n({shipped: only('es', async () => ({default: es}))});
  i.add('es', {x3: {Close: 'Clausurar'}});
  const node = withDoc('es', el(null));
  const tr = i.for(node, 'x3');
  tr('Close'); // first lookup starts the lazy load
  await i.ready();
  assert.equal(String(tr('Close')), 'Clausurar'); // app wins
  assert.equal(String(tr('Cancel')), 'Cancelar'); // shipped
  assert.equal(String(tr('Unknown thing')), 'Unknown thing'); // source
});

test('scope walk: nearest scope wins, parents are the fallback', async () => {
  const i = createI18n();
  i.add('es', {x3: {Menu: 'Menú general', Close: 'Cerrar'}, 'x3.nook': {Menu: 'Menú nook'}, '': {Close: 'X'}});
  const node = withDoc('es', el(null));
  const nook = i.for(node, 'x3.nook');
  assert.equal(String(nook('Menu')), 'Menú nook');
  assert.equal(String(nook('Close')), 'Cerrar'); // x3 beats ''
  assert.equal(String(i.for(node)('Close')), 'X');
});

test('region falls back to language catalogue', () => {
  const i = createI18n();
  i.add('es', {'': {Hi: 'Hola'}});
  i.add('es-MX', {'': {Hi: 'Qué onda'}});
  assert.equal(String(i.for(withDoc('es-MX', el(null)))('Hi')), 'Qué onda');
  assert.equal(String(i.for(withDoc('es-AR', el(null)))('Hi')), 'Hola');
});

test('lazy shipped catalogue arrives and refreshes watchers', async () => {
  let release;
  const gate = new Promise(r => (release = r));
  const i = createI18n({shipped: only('es', () => gate.then(() => ({default: es})))});
  const node = withDoc('es', el(null));
  const seen = [];
  i.watch(node, () => seen.push(String(i.for(node, 'x3')('Close'))));
  assert.equal(String(i.for(node, 'x3')('Close')), 'Close'); // not loaded yet: source text
  release();
  await i.ready();
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(seen, ['Cerrar']);
  // plural from the shipped catalogue
  assert.equal(String(i.for(node, 'x3')('{#} items', {count: 1}).singular('{#} item')), '1 elemento');
  assert.equal(String(i.for(node, 'x3')('{#} items', {count: 3})), '3 elementos');
});

test('failed shipped load degrades to source and does not throw', async () => {
  const i = createI18n({shipped: only('es', () => Promise.reject(new Error('offline')))});
  const node = withDoc('es', el(null));
  assert.equal(String(i.for(node)('Close')), 'Close');
  await i.ready();
  assert.equal(String(i.for(node)('Close')), 'Close');
});

test('refresh(root) only touches watchers under root', () => {
  const i = createI18n();
  const a = el(null);
  const b = el(null, a);
  const c = el(null);
  const hit = [];
  i.watch(b, () => hit.push('b'));
  i.watch(c, () => hit.push('c'));
  assert.equal(i.refresh(a), 1);
  assert.deepEqual(hit, ['b']);
  assert.equal(i.refresh(), 2);
  const un = i.watch(a, () => hit.push('a'));
  un();
  assert.equal(i.refresh(a), 1);
});

test('watch: several watchers per element, each with its own unwatch', () => {
  const i = createI18n();
  const a = el(null);
  const hit = [];
  const un1 = i.watch(a, () => hit.push(1));
  const un2 = i.watch(a, () => hit.push(2));
  assert.equal(i.refresh(), 2);
  assert.deepEqual(hit, [1, 2]);
  un1();
  hit.length = 0;
  assert.equal(i.refresh(a), 1);
  assert.deepEqual(hit, [2], 'the second watcher outlives the first one\'s unwatch');
  un2();
  un2();
  assert.equal(i.refresh(), 0);
});

test('onMissing: once per message, never for source locale, silent while loading', async () => {
  const calls = [];
  const i = createI18n({
    shipped: only('es', async () => ({default: es})),
    onMissing: (scope, id, locale) => calls.push([scope, id, locale]),
  });
  const en = withDoc('en', el(null));
  const esn = withDoc('es', el(null));
  i.for(en)('Nope');
  i.for(esn, 'x3')('Close'); // loading: silent
  await i.ready();
  i.for(esn, 'x3')('Close'); // translated: silent
  i.for(esn, 'x3')('Missing one');
  i.for(esn, 'x3')('Missing one');
  assert.deepEqual(calls, [['x3', 'Missing one', 'es']]);
});

test('labels may be functions of the scoped translator', () => {
  const i = createI18n();
  i.add('es', {x3: {Close: 'Cerrar'}});
  const node = withDoc('es', el(null));
  assert.equal(i.text(node, 'Plain'), 'Plain');
  assert.equal(i.text(node, tr => tr('Close'), 'x3'), 'Cerrar');
});

test('Intl helpers', () => {
  const i = createI18n();
  const de = withDoc('de', el(null));
  assert.equal(i.number(de, 1234.5), '1.234,5');
  assert.equal(i.duration(de, 65), '1:05');
  assert.equal(i.duration(de, 3723), '1:02:03');
});

test('add: newest wins, priority overrides, ties go to the newest', () => {
  const i = createI18n();
  const node = withDoc('es', el(null));
  const hi = () => String(i.for(node)('Hi'));
  i.add('es', {'': {Hi: 'base'}});
  i.add('es', {'': {Hi: 'override'}});
  assert.equal(hi(), 'override');
  i.add('es', {'': {Hi: 'library'}}, {priority: -1});
  assert.equal(hi(), 'override'); // library sits below apps
  i.add('es', {'': {Hi: 'pinned'}}, {priority: 5});
  i.add('es', {'': {Hi: 'later'}});
  assert.equal(hi(), 'pinned');
  i.add('es', {'': {Hi: 'pinned2'}}, {priority: 5});
  assert.equal(hi(), 'pinned2');
});

test('add: falls through to older catalogues, region stays more specific', () => {
  const i = createI18n();
  i.add('es', {'': {A: 'a1', B: 'b1'}});
  i.add('es', {'': {A: 'a2'}});
  i.add('es-MX', {'': {A: 'mx'}}, {priority: -9});
  const node = withDoc('es-MX', el(null));
  assert.equal(String(i.for(node)('A')), 'mx');
  assert.equal(String(i.for(node)('B')), 'b1');
  assert.equal(String(i.for(withDoc('es', el(null)))('A')), 'a2');
});

test('add returns a disposer and refreshes watchers on add and remove', () => {
  const i = createI18n();
  const node = withDoc('es', el(null));
  let text = '';
  const render = () => (text = String(i.for(node)('Hi')));
  i.watch(node, render);
  i.add('es', {'': {Hi: 'base'}});
  assert.equal(text, 'base');
  const off = i.add('es', {'': {Hi: 'over'}});
  assert.equal(text, 'over');
  off();
  assert.equal(text, 'base');
  off(); // idempotent
  assert.equal(text, 'base');
});

test('English is the source: nothing loads for it', async () => {
  const asked = [];
  const i = createI18n({shipped: tag => (asked.push(tag), undefined)});
  i.for(withDoc('en-GB', el(null)), 'x3')('Close');
  i.for(withDoc('en', el(null)), 'x3')('Close');
  await i.ready();
  assert.deepEqual(asked, []);
  i.for(withDoc('es-MX', el(null)), 'x3')('Close');
  await i.ready();
  assert.deepEqual(asked, ['es-MX']); // the loader is asked for the full tag; it picks the catalogue
});

test('each locale tag gets the catalogue its loader picks', async () => {
  const cats = {hans: {x3: {Close: '关闭'}}, hant: {x3: {Close: '關閉'}}};
  const i = createI18n({shipped: async tag => (/^zh-(TW|HK|MO)$/.test(tag) ? {default: cats.hant} : /^zh/.test(tag) ? {default: cats.hans} : undefined)});
  const close = tag => String(i.for(withDoc(tag, el(null)), 'x3')('Close'));
  for (const t of ['zh-TW', 'zh-CN', 'zh', 'fi']) close(t);
  await i.ready();
  assert.deepEqual(['zh-TW', 'zh-CN', 'zh', 'fi'].map(close), ['關閉', '关闭', '关闭', 'Close']);
});

// addLoader: a library's catalogues, loaded the first time its scope needs a locale
const settle = () => new Promise(r => setTimeout(r, 0));

test('addLoader: called once per tag, only for its scope, never for the source language', async () => {
  const i = createI18n(), calls = [];
  i.addLoader('lib', tag => { calls.push(tag); return {lib: {Play: tag === 'de' ? 'Abspielen' : 'Lire'}}; });
  const de = withDoc('de', el(null)), fr = withDoc('fr', el(null)), en = withDoc('en', el(null));
  assert.equal(i.text(de, t => t('Play'), 'other'), 'Play'); // another scope: not loaded
  assert.deepEqual(calls, []);
  i.text(de, t => t('Play'), 'lib.part'); // a scope under it: loaded
  i.text(de, t => t('Play'), 'lib');
  i.text(en, t => t('Play'), 'lib');
  await i.ready();
  i.text(de, t => t('Play'), 'lib');
  i.text(fr, t => t('Play'), 'lib');
  await i.ready();
  assert.deepEqual(calls, ['de', 'fr']);
  assert.equal(i.text(de, t => t('Play'), 'lib'), 'Abspielen');
  assert.equal(i.text(fr, t => t('Play'), 'lib'), 'Lire');
});

test('addLoader: the fallback while loading, then watchers refresh', async () => {
  const i = createI18n();
  let release;
  i.addLoader('lib', () => new Promise(r => { release = r; }));
  const node = withDoc('de', el(null)), seen = [];
  i.watch(node, () => seen.push(i.text(node, t => t('Play'), 'lib')));
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Play');
  await settle();
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Play', 'still loading');
  release({default: {lib: {Play: 'Abspielen'}}});
  await i.ready();
  assert.deepEqual(seen, ['Abspielen']);
});

test('addLoader: below every added catalogue of any tag and priority, above the shipped one', async () => {
  const i = createI18n({shipped: async tag => (tag.startsWith('es') ? {lib: {Play: 'shipped', Stop: 'Parar (x3)', Back: 'Atrás (x3)'}} : undefined)});
  i.addLoader('lib', () => ({lib: {Play: 'Reproducir (lib)', Stop: 'Detener (lib)', Next: 'Siguiente (lib)'}}));
  i.add('es', {lib: {Play: 'Reproducir (app)'}}); // the app's, on the language: beats the library's region load
  const node = withDoc('es-MX', el(null));
  i.text(node, t => t('Play'), 'lib');
  await i.ready();
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Reproducir (app)');
  assert.equal(i.text(node, t => t('Stop'), 'lib'), 'Detener (lib)');
  assert.equal(i.text(node, t => t('Back'), 'lib'), 'Atrás (x3)');
  i.add('es-MX', {lib: {Next: 'Siguiente (app)'}}, {priority: -1}); // even a low-priority app catalogue
  assert.equal(i.text(node, t => t('Next'), 'lib'), 'Siguiente (app)');
});

test('addLoader: a failed load falls back and is tried again on the next lookup', async () => {
  const i = createI18n();
  let n = 0;
  i.addLoader('lib', async () => { if (++n === 1) throw new Error('offline'); return {lib: {Play: 'Abspielen'}}; });
  const node = withDoc('de', el(null));
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Play');
  await settle(); await settle();
  assert.equal(n, 1);
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Play'); // tried again
  await i.ready();
  assert.equal(n, 2);
  assert.equal(i.text(node, t => t('Play'), 'lib'), 'Abspielen');
  assert.equal(n, 2);
});

test('addLoader: a map of tags, matched as the shipped catalogues are; the disposer removes it', async () => {
  const {pick} = await import('../../src/i18n/index.js');
  const i = createI18n({pick}), got = [];
  const off = i.addLoader('lib', {
    de: () => (got.push('de'), {lib: {Play: 'Abspielen'}}),
    'zh-Hant': () => (got.push('zh-Hant'), Promise.resolve({default: {lib: {Play: '播放'}}})),
  });
  const de = withDoc('de-AT', el(null)), tw = withDoc('zh-TW', el(null)), fr = withDoc('fr', el(null));
  for (const n of [de, tw, fr]) i.text(n, t => t('Play'), 'lib');
  await i.ready();
  assert.equal(i.text(de, t => t('Play'), 'lib'), 'Abspielen');
  assert.equal(i.text(tw, t => t('Play'), 'lib'), '播放');
  assert.equal(i.text(fr, t => t('Play'), 'lib'), 'Play');
  assert.deepEqual(got, ['de', 'zh-Hant']);
  let ran = 0;
  i.watch(de, () => ran++);
  off();
  assert.equal(ran, 1, 'removing refreshes');
  assert.equal(i.text(de, t => t('Play'), 'lib'), 'Play');
});

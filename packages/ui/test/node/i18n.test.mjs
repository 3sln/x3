import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createI18n, scopeWalk, localeWalk, localeOf} from '../../src/core/i18n.js';
import es from '../../src/i18n/es.js';

// A minimal element: lang attribute, parent, optional shadow host.
const el = (lang, parent) => ({
  parentNode: parent ?? null,
  getAttribute: n => (n === 'lang' ? lang : null),
});
const html = lang => ({getAttribute: n => (n === 'lang' ? lang : null)});
const withDoc = (lang, node) => {
  node.ownerDocument = {documentElement: html(lang)};
  return node;
};

test('scopeWalk and localeWalk', () => {
  assert.deepEqual(scopeWalk('x3ui.nook'), ['x3ui.nook', 'x3ui', '']);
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
  const i = createI18n({shipped: {es: async () => ({default: es})}});
  i.add('es', {x3ui: {Close: 'Clausurar'}});
  const node = withDoc('es', el(null));
  const tr = i.for(node, 'x3ui');
  tr('Close'); // first lookup starts the lazy load
  await i.ready();
  assert.equal(String(tr('Close')), 'Clausurar'); // app wins
  assert.equal(String(tr('Cancel')), 'Cancelar'); // shipped
  assert.equal(String(tr('Unknown thing')), 'Unknown thing'); // source
});

test('scope walk: nearest scope wins, parents are the fallback', async () => {
  const i = createI18n();
  i.add('es', {x3ui: {Menu: 'Menú general', Close: 'Cerrar'}, 'x3ui.nook': {Menu: 'Menú nook'}, '': {Close: 'X'}});
  const node = withDoc('es', el(null));
  const nook = i.for(node, 'x3ui.nook');
  assert.equal(String(nook('Menu')), 'Menú nook');
  assert.equal(String(nook('Close')), 'Cerrar'); // x3ui beats ''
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
  const i = createI18n({shipped: {es: () => gate.then(() => ({default: es}))}});
  const node = withDoc('es', el(null));
  const seen = [];
  i.watch(node, () => seen.push(String(i.for(node, 'x3ui')('Close'))));
  assert.equal(String(i.for(node, 'x3ui')('Close')), 'Close'); // not loaded yet: source text
  release();
  await i.ready();
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(seen, ['Cerrar']);
  // plural from the shipped catalogue
  assert.equal(String(i.for(node, 'x3ui')('{#} items', {count: 1}).singular('{#} item')), '1 elemento');
  assert.equal(String(i.for(node, 'x3ui')('{#} items', {count: 3})), '3 elementos');
});

test('failed shipped load degrades to source and does not throw', async () => {
  const i = createI18n({shipped: {es: () => Promise.reject(new Error('offline'))}});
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

test('onMissing: once per message, never for source locale, silent while loading', async () => {
  const calls = [];
  const i = createI18n({
    shipped: {es: async () => ({default: es})},
    onMissing: (scope, id, locale) => calls.push([scope, id, locale]),
  });
  const en = withDoc('en', el(null));
  const esn = withDoc('es', el(null));
  i.for(en)('Nope');
  i.for(esn, 'x3ui')('Close'); // loading: silent
  await i.ready();
  i.for(esn, 'x3ui')('Close'); // translated: silent
  i.for(esn, 'x3ui')('Missing one');
  i.for(esn, 'x3ui')('Missing one');
  assert.deepEqual(calls, [['x3ui', 'Missing one', 'es']]);
});

test('labels may be functions of the scoped translator', () => {
  const i = createI18n();
  i.add('es', {x3ui: {Close: 'Cerrar'}});
  const node = withDoc('es', el(null));
  assert.equal(i.text(node, 'Plain'), 'Plain');
  assert.equal(i.text(node, tr => tr('Close'), 'x3ui'), 'Cerrar');
});

test('Intl helpers', () => {
  const i = createI18n();
  const de = withDoc('de', el(null));
  assert.equal(i.number(de, 1234.5), '1.234,5');
  assert.equal(i.duration(de, 65), '1:05');
  assert.equal(i.duration(de, 3723), '1:02:03');
});

test('shipped es keys are all in the extracted template', () => {
  const template = JSON.parse(readFileSync(new URL('../../src/i18n/template.json', import.meta.url), 'utf8'));
  for (const [scope, msgs] of Object.entries(es))
    for (const id of Object.keys(msgs)) assert.ok(id in (template[scope] ?? {}), `${scope}: ${id} not in template`);
  for (const [scope, msgs] of Object.entries(template))
    for (const id of Object.keys(msgs)) assert.ok(id in (es[scope] ?? {}), `es is missing ${scope}: ${id}`);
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

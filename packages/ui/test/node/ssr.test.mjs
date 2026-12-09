import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ssr, schemeKey} from '../../src/ssr/index.js';
import {normCss, baseCss, styleText} from '../../src/core/sheets.js';
import {tokensCss, LAYERS} from '../../src/core/tokens.js';
import {animCss, defineMotion} from '../../src/core/motion.js';

test('imports and runs with no DOM at all', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof ssr.head(), 'string');
});

test('every sheet opens with the full layer statement', () => {
  assert.equal(LAYERS, '@layer x3.norm, x3.tokens, x3.base;');
  for (const css of [normCss(), baseCss(), tokensCss(), animCss({prelude: LAYERS})]) assert.ok(css.startsWith(LAYERS));
});

test('styleText is norm + default tokens + base + anim, the strings install() adopts', () => {
  assert.equal(ssr.styleText(), normCss() + tokensCss() + baseCss() + animCss({prelude: LAYERS}));
  assert.equal(styleText(), ssr.styleText());
});

test('sheets are balanced CSS', () => {
  for (const css of [normCss(), baseCss(), tokensCss(), styleText()]) {
    assert.equal([...css].filter(c => c === '{').length, [...css].filter(c => c === '}').length);
  }
});

test('tokens declare the registered properties initial values too, for pages JS never reached', () => {
  const css = tokensCss();
  for (const d of ['--x3-roundness:1;', '--x3-density:0;', '--x3-contrast:0;', '--x3-motion-scale:1;']) assert.ok(css.includes(d), d);
});

test('base carries the role classes and the density rule; norm keeps UA overlay centring', () => {
  const base = baseCss();
  for (const c of ['x3-primary', 'x3-secondary', 'x3-quiet', 'x3-danger', 'x3-round', 'x3-link', 'x3-prose', 'x3-sr-only', 'x3-anchored', 'x3-tone-danger']) {
    assert.ok(base.includes(`.${c}`), c);
  }
  assert.ok(base.includes(':where(*,:host){--x3-control-h:'));
  assert.match(normCss(), /:where\(dialog,\[popover\]\):not\([^)]*\)\{margin:auto;\}/);
});

test('head: order style first, then the x3 style, then the optional prepaint, each with the nonce', () => {
  const html = ssr.head({nonce: 'n"1', app: 'tomo'});
  const i = html.indexOf('<style data-x3ui-order'), j = html.indexOf('<style data-x3ui '), k = html.indexOf('<script');
  assert.ok(i === 0 && j > i && k > j);
  assert.equal(html.match(/nonce="n&quot;1"/g).length, 3);
  assert.ok(html.includes(`<style data-x3ui-order nonce="n&quot;1">${LAYERS}</style>`));
  assert.ok(html.includes('"x3ui:v1:app:tomo:scheme"'), 'the prepaint reads the app\'s own key');
  assert.ok(!ssr.head().includes('<script'), 'no app, no prepaint');
  assert.equal(schemeKey('tomo'), 'x3ui:v1:app:tomo:scheme');
  assert.equal(ssr.schemeKey, schemeKey);
  assert.equal(schemeKey(), 'x3ui:v1:app:app:scheme', 'the same default id as install()');
  assert.ok(ssr.prepaint('plume').includes('"x3ui:v1:app:plume:scheme"'));
  assert.ok(!/shared/.test(ssr.head({app: 'tomo'})), 'no shared scope');
});

test('anim in the SSR text follows defineMotion', () => {
  defineMotion('p14-ssr', [{opacity: 0}, {opacity: 1}]);
  assert.ok(ssr.styleText().includes('@keyframes x3-p14-ssr'));
});

test('prepaint script only accepts light or dark', () => {
  const run = stored => {
    const doc = {documentElement: {style: {}}};
    new Function('localStorage', 'document', ssr.prepaint('k'))({getItem: key => (key === 'x3ui:v1:app:k:scheme' ? stored : null)}, doc);
    return doc.documentElement.style.colorScheme;
  };
  assert.equal(run('dark'), 'dark');
  assert.equal(run('light'), 'light');
  assert.equal(run('<script>'), undefined);
});

test('ssr and sheet sources touch no DOM globals', () => {
  for (const f of ['../../src/ssr/index.js', '../../src/core/sheets.js']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/^\s*(\/\/|\/\*\*|\*).*$/gm, '').replace(/document\.documentElement/g, '');
    assert.ok(!/\b(window|document|navigator|CSSStyleSheet)\b/.test(src), f);
  }
});

test('the server entry loads none of the registries (flags, key bindings, commands, preferences)', async () => {
  const {fileURLToPath} = await import('node:url'), {dirname, resolve, relative, sep} = await import('node:path');
  const src = fileURLToPath(new URL('../../src/', import.meta.url)), seen = new Set(), todo = [resolve(src, 'ssr/index.js')];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const m of code.matchAll(/(?:^|[;\s])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) {
      const spec = m[1] ?? m[2];
      if (spec?.startsWith('.')) todo.push(resolve(dirname(f), spec));
    }
  }
  const graph = [...seen].map(f => relative(src, f).split(sep).join('/'));
  assert.ok(graph.includes('core/sheets.js'), graph.join(', '));
  const registries = ['flags', 'bindings', 'commands', 'prefs', 'stores', 'fields', 'registries', 'install'].map(n => `core/${n}.js`);
  assert.deepEqual(graph.filter(f => registries.includes(f)), []);
});

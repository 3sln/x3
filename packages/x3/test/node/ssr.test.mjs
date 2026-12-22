import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ssr, schemeKey, styleText} from '../../src/ssr/index.js';
import {normCss, baseCss} from '../../src/core/sheets.js';
import {themeCss, schemesFor} from '../../src/theme/index.js';
import {registerSet} from '../../src/core/icons-registry.js';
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
  assert.ok(normCss().includes(':where(dialog,[popover]):not(:is(x3-popover,x3-menu,x3-tooltip,x3-toasts):defined){margin:auto;}'));
});

test('head: order style first, then the x3 style, then the optional prepaint, each with the nonce', () => {
  const html = ssr.head({nonce: 'n"1', app: 'tomo'});
  const i = html.indexOf('<style data-x3-order'), j = html.indexOf('<style data-x3 '), k = html.indexOf('<script');
  assert.ok(i === 0 && j > i && k > j);
  assert.equal(html.match(/nonce="n&quot;1"/g).length, 3);
  assert.ok(html.includes(`<style data-x3-order nonce="n&quot;1">${LAYERS}</style>`));
  assert.ok(html.includes('"x3:v1:app:tomo:scheme"'), 'the prepaint reads the app\'s own key');
  assert.ok(!ssr.head().includes('<script'), 'no app, no prepaint');
  assert.equal(schemeKey('tomo'), 'x3:v1:app:tomo:scheme');
  assert.equal(ssr.schemeKey, schemeKey);
  assert.equal(schemeKey(), 'x3:v1:app:app:scheme', 'the same default id as install()');
  assert.ok(ssr.prepaint('plume').includes('"x3:v1:app:plume:scheme"'));
  assert.ok(!/shared/.test(ssr.head({app: 'tomo'})), 'no shared scope');
});

test('anim in the SSR text follows defineMotion', () => {
  defineMotion('p14-ssr', [{opacity: 0}, {opacity: 1}]);
  assert.ok(ssr.styleText().includes('@keyframes x3-p14-ssr'));
});

test('prepaint script only accepts light or dark', () => {
  const run = stored => {
    const doc = {documentElement: {style: {}}};
    new Function('localStorage', 'document', ssr.prepaint('k'))({getItem: key => (key === 'x3:v1:app:k:scheme' ? stored : null)}, doc);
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

// ---- P5.103: form controls, theme output, icon data ----

test('styleText({theme}) appends the theme as a diff after the x3 sheets; head passes it through', () => {
  const theme = {seeds: schemesFor('#c8581f')};
  const css = themeCss(theme, ':root', {diff: true});
  assert.equal(ssr.styleText({theme}), ssr.styleText() + css);
  assert.ok(css.startsWith(':root{') && css.includes('--x3-accent:'), css.slice(0, 80));
  assert.ok(ssr.head({theme}).includes(css + '</style>'));
  assert.equal(ssr.styleText({}), ssr.styleText(), 'no theme, nothing added');
  assert.equal(ssr.styleText({theme: {seeds: schemesFor()}}).length - ssr.styleText().length, ':root{}'.length, 'the default theme differs in nothing');
});

test('base styles the no-script controls: checkbox, radio, switch, fieldset, legend, details, select, field lines', () => {
  const base = baseCss();
  for (const s of ['[type=checkbox]:not([role=switch]),[type=radio]', ':where(fieldset){', ':where(legend){', ':where(summary){', ':where(summary)::before',
    ':where(details[open]>summary)::before', ':where(summary:dir(rtl))::before', ':where(select:not([multiple],[size])){appearance:none',
    '.x3-field', '.x3-hint', '.x3-error', '.x3-stepper', '.x3-secret', '.x3-toast', ':user-invalid', 'x3-menu):not(']) assert.ok(base.includes(s), s);
  const forced = base.slice(base.lastIndexOf('@media (forced-colors:active){'));
  assert.ok(forced.includes(':where(select:not([multiple],[size])){appearance:auto'), 'forced colours: the native select');
  assert.ok(!/color-mix/.test(base), 'no color-mix in base');
});

test('select: a native select in a field, the value selected, groups, hint and error tied in, all escaped', () => {
  const html = ssr.select({name: 'size', label: 'Size <b>', value: 'm', hint: 'Pick "one"', error: 'Required',
    options: ['s', {value: 'm', label: 'Medium'}, {value: 'xl', label: 'XL', disabled: true}, {group: 'More', options: ['xxl']}]});
  assert.equal(html, '<div class="x3-field"><label for="size">Size &lt;b&gt;</label>'
    + '<select id="size" name="size" aria-describedby="size-hint size-error" aria-invalid="true">'
    + '<option value="s">s</option><option value="m" selected>Medium</option><option value="xl" disabled>XL</option>'
    + '<optgroup label="More"><option value="xxl">xxl</option></optgroup></select>'
    + '<small class="x3-hint" id="size-hint">Pick &quot;one&quot;</small><small class="x3-error" id="size-error">Required</small></div>');
  assert.ok(ssr.select({name: 'a', label: 'A', options: [], required: true, attrs: {form: 'f'}}).includes('<select id="a" name="a" required form="f">'));
});

test('textarea keeps a leading newline and escapes its value', () => {
  const html = ssr.textarea({name: 'note', label: 'Note', value: '\nline</textarea><script>', rows: 3});
  assert.equal(html, '<div class="x3-field"><label for="note">Note</label><textarea id="note" name="note" rows="3">\n\nline&lt;/textarea&gt;&lt;script&gt;</textarea></div>');
});

test('choices: radios (one value) or checkboxes and switches (several), in a fieldset with a legend', () => {
  const radios = ssr.choices({name: 'plan', legend: 'Plan', value: 'pro', required: true, options: ['free', {value: 'pro', label: 'Pro', description: 'Billed yearly'}]});
  assert.equal(radios, '<fieldset class="x3-field x3-choices" id="plan"><legend>Plan</legend>'
    + '<label><input type="radio" id="plan-0" name="plan" value="free" required><span>free</span></label>'
    + '<label><input type="radio" id="plan-1" name="plan" value="pro" checked required><span>Pro<small class="x3-hint">Billed yearly</small></span></label></fieldset>');
  const boxes = ssr.choices({name: 'n', legend: 'Notify', multiple: true, switch: true, value: ['mail'], options: ['mail', 'sms'], error: 'x'});
  assert.ok(boxes.includes('<input type="checkbox" role="switch" id="n-0" name="n" value="mail" checked>'));
  assert.ok(boxes.includes('<input type="checkbox" role="switch" id="n-1" name="n" value="sms">'));
  assert.ok(boxes.includes('aria-describedby="n-error" aria-invalid="true"'));
});

test('stepper: a number input whose buttons render hidden (the page kit shows them)', () => {
  const html = ssr.stepper({name: 'seats', label: 'Seats', value: 2, min: 1, max: 9, decrease: 'Fewer', increase: 'More'});
  assert.ok(html.includes('<input type="number" id="seats" name="seats" value="2" min="1" max="9" inputmode="numeric">'), html);
  assert.equal(html.match(/<button type="button" class="x3-secondary" data-x3-step="-?1" aria-label="(Fewer|More)" aria-controls="seats" hidden>/g).length, 2);
  assert.ok(ssr.stepper({name: 'w', label: 'W', step: 0.5}).includes('inputmode="decimal"'));
});

test('secret: a read-only field to copy by hand, and a Copy button that renders hidden', () => {
  const html = ssr.secret('ab"<c', {label: 'Recovery code', id: 'rc', copy: 'Copy code', copied: 'Code copied'});
  assert.ok(html.includes('<input id="rc" value="ab&quot;&lt;c" readonly'), html);
  assert.ok(html.includes('<button type="button" class="x3-secondary" data-x3-copy="rc" data-copied="Code copied" hidden>Copy code</button>'));
});

test('toast: a status line with an optional action link', () => {
  assert.equal(ssr.toast('Signed out', {action: {label: 'Undo', href: '/u?a=1&b=2'}, kind: 'success'}),
    '<p class="x3-toast" role="status" data-x3-toast data-kind="success">Signed out <a class="x3-link" href="/u?a=1&amp;b=2">Undo</a></p>');
});

test('iconData: the loaded shard and pin glyphs as JSON, nothing for core glyphs or unloaded keys', async () => {
  // a set of its own: loading Lucide's shards here would change what the icon tests see when Bun runs every file in one process
  registerSet('t-ssr', {glyphs: {base: 'M1 1'}, shards: {s: {keys: ['wave'], load: () => ({wave: 'M2 2'})}}, catalogue: {ripple: () => 'M3 3'}});
  await ssr.loadIcons(['wave', 't-ssr:ripple'], {sets: ['t-ssr']});
  const html = ssr.iconData(['wave', 'base', 'close', 't-ssr:ripple', 'no-such-key'], {sets: ['t-ssr']});
  const m = /^<script type="application\/json" data-x3-icons>(.*)<\/script>$/.exec(html);
  assert.ok(m, html.slice(0, 80));
  const data = JSON.parse(m[1]);
  assert.deepEqual(data, {'t-ssr': {glyphs: {wave: {nodes: [['path', {d: 'M2 2'}]]}}, pins: {ripple: {nodes: [['path', {d: 'M3 3'}]]}}}});
  assert.equal(ssr.iconData(['close']), '', 'a core glyph adds nothing');
  assert.ok(!m[1].includes('<'), 'no < inside the script');
});

test('the page kit loads neither the registries nor the sheets module (its CSS comes from the served style)', async () => {
  const {fileURLToPath} = await import('node:url'), {dirname, resolve, relative, sep} = await import('node:path');
  const src = fileURLToPath(new URL('../../src/', import.meta.url)), seen = new Set(), todo = [resolve(src, 'page/index.js')];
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
  assert.ok(graph.includes('core/ui.js') && graph.includes('compositions/toast/index.js'), graph.join(', '));
  const banned = ['sheets', 'flags', 'bindings', 'commands', 'prefs', 'stores', 'fields', 'registries', 'install'].map(n => `core/${n}.js`);
  assert.deepEqual(graph.filter(f => banned.includes(f)), []);
});

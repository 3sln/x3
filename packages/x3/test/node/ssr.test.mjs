import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ssr, schemeKey, styleText} from '../../src/ssr/index.js';
import {norm, fields, SHEETS} from '../../src/core/sheets.js';
import {anim} from '../../src/core/motion.js';
import {sheet} from '../../src/core/sheet.js';
// every base sheet of core's, as one text (what the document gets by default)
const baseCss = () => SHEETS.slice(1).map(s => s.css).join('');
const normCss = () => norm.css;
import {themeCss, schemesFor, deriveTheme, DEFAULT_SEEDS, FLOORS, FORCED, contrast, parseColor} from '../../src/theme/index.js';
import {statusCss} from '../../src/compositions/status/css.js';
import {registerSet} from '../../src/core/icons-registry.js';
import {tokensCss, LAYERS} from '../../src/core/tokens.js';
import {animCss, defineMotion} from '../../src/core/motion.js';

test('imports and runs with no DOM at all', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof ssr.head(), 'string');
});

test('every sheet opens with the full layer statement', () => {
  assert.equal(LAYERS, '@layer x3.norm, x3.tokens, x3.base;');
  for (const css of [...SHEETS.map(s => s.css), tokensCss(), anim.css]) assert.ok(css.startsWith(LAYERS));
});

test('styleText is norm + default tokens + base + anim, the strings install() adopts', () => {
  // tokens, each of core's sheets' own text (`card.css`, what install() adopts) in SHEETS order, anim
  assert.equal(ssr.styleText(), tokensCss() + SHEETS.map(s => s.css).join('') + anim.css);
  assert.equal(anim.css, LAYERS + animCss());
  assert.equal(styleText(), ssr.styleText());
});

test('sheets are balanced CSS', () => {
  for (const css of [...SHEETS.map(s => s.css), tokensCss(), styleText()]) {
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
  const text = fields.css, forced = text.slice(text.lastIndexOf('@media (forced-colors:active){'));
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

test('the page kit loads none of the registries (its elements adopt the core sheets they render themselves)', async () => {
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
  const banned = ['flags', 'bindings', 'commands', 'prefs', 'stores', 'fields', 'registries', 'install'].map(n => `core/${n}.js`);
  assert.deepEqual(graph.filter(f => banned.includes(f)), []);
});

// ---- P5.107: status pieces ----

test('the status sheet styles the pieces with no script; tones come after the pieces they recolour; no color-mix', () => {
  const base = statusCss();
  assert.ok(base.startsWith(LAYERS + '@layer x3.base{'), 'the layer order, then the base layer');
  for (const s of ['.x3-badge', '.x3-callout', '.x3-state', ':where(progress,meter,.x3-segments)', '::-webkit-progress-value', '::-moz-progress-bar',
    '::-webkit-meter-optimum-value', ':-moz-meter-sub-optimum', '.x3-segments', '.x3-legend', '.x3-meter', '.x3-spinner',
    '@keyframes x3-sweep', '@keyframes x3-spin', '@keyframes x3-pulse', '@media (prefers-reduced-motion:reduce)']) assert.ok(base.includes(s), s);
  const tone = base.indexOf(':where(.x3-tone-info)');
  for (const piece of [':where(.x3-badge){', ':where(.x3-callout){', ':where(progress,meter,.x3-segments){']) assert.ok(base.indexOf(piece) < tone, piece);
  assert.ok(base.includes(':where(.x3-tone-attention){--x3-tone-soft:var(--x3-danger-soft);--x3-tone-text:var(--x3-danger-text)'), 'attention is the status red');
  assert.ok(!base.includes('x3-tone-danger){--x3-tone'), 'no danger tone for status');
  const forced = base.slice(base.lastIndexOf('@media (forced-colors:active){'));
  for (const s of ['.x3-badge', ':where(progress,meter,.x3-segments){forced-color-adjust:none', ':where(.x3-spinner){forced-color-adjust:none']) assert.ok(forced.includes(s), s);
  assert.ok(!base.includes('--x3-meter-ok:'), 'the meter regions are theme tokens, not declared by the sheet');
  assert.ok(!/color-mix/.test(base));
  assert.ok(!styleText({status: true}).includes('@container'), 'the server sheet still has no container queries');
});

// ---- P5.109: the status sheet is opt-in; its tokens are the theme's ----

test('core\'s base has no status piece; the server text has the status sheet only when asked', () => {
  for (const s of ['.x3-badge', '.x3-callout', '.x3-state', '.x3-meter', '.x3-spinner', '.x3-segments', '.x3-tone-info', 'meter)', '@keyframes x3-spin'])
    assert.ok(!baseCss().includes(s), `core base: ${s}`);
  assert.ok(!styleText().includes('.x3-badge'), 'styleText() alone');
  assert.ok(!ssr.head().includes('.x3-badge'), 'head() alone');
  assert.equal(styleText({status: true}), styleText() + statusCss(), 'after core\'s sheets, before a theme');
  const themed = styleText({status: true, theme: {seeds: schemesFor('#c8581f')}});
  assert.ok(themed.indexOf(statusCss()) < themed.indexOf(':root{--x3-accent'), 'the theme comes last');
  const head = ssr.head({status: true, nonce: 'n'});
  const style = head.match(/<style data-x3 nonce="n">([\s\S]*?)<\/style>/)[1];
  assert.ok(style.includes(statusCss()), 'in the same <style data-x3>');
  assert.equal(head.match(/<style/g).length, 2, 'the order style and one x3 style');
  // the tokens are in core whether or not the sheet is there
  for (const t of ['--x3-info-soft', '--x3-success-text', '--x3-warning-soft', '--x3-danger-text', '--x3-meter-ok', '--x3-meter-high', '--x3-meter-over'])
    assert.ok(tokensCss().includes(t + ':'), t);
});

test('the theme generator emits every tone token for light and dark, normal and more contrast, and they meet the floors', () => {
  const TOKENS = ['info', 'success', 'warning', 'danger'].flatMap(n => [`--x3-${n}-soft`, `--x3-${n}-text`]).concat(['--x3-meter-ok', '--x3-meter-high', '--x3-meter-over']);
  for (const seeds of [DEFAULT_SEEDS, schemesFor('#c8581f'), {bg: '#ffffff', accent: '#2a6f97'}, {bg: '#101418', accent: '#e9b949'}]) for (const level of ['normal', 'more']) {
    const t = deriveTheme({seeds, contrast: level});
    for (const s of t.light ? [t.light, t.dark] : [t]) {
      const where = `${JSON.stringify(seeds).slice(0, 40)} ${s.scheme} ${level}`;
      for (const k of TOKENS) assert.ok(s.tokens[k] && s.css[k], `${where}: ${k}`);
      const col = k => parseColor(s.tokens[k]);
      for (const n of ['info', 'success', 'warning', 'danger']) {
        const soft = col(`--x3-${n}-soft`);
        // text on the tone's own tint: its text colour at the status floor (a badge), body text at the body floor (a callout)
        assert.ok(contrast(col(`--x3-${n}-text`), soft) >= FLOORS[level].status, `${where}: ${n}-text on ${n}-soft`);
        assert.ok(contrast(col('--x3-fg'), soft) >= FLOORS[level].fg, `${where}: fg on ${n}-soft`);
      }
      for (const k of ['--x3-meter-ok', '--x3-meter-high', '--x3-meter-over']) assert.ok(contrast(col(k), col('--x3-surface-3')) >= FLOORS[level].graphic, `${where}: ${k} on the track`);
      assert.equal(s.tokens['--x3-meter-high'], s.tokens['--x3-warning-text'], 'near the limit is the warning tone');
      assert.equal(s.tokens['--x3-meter-over'], s.tokens['--x3-danger-text'], 'at the limit is the attention tone');
      assert.deepEqual(s.report.pairs.filter(p => !p.pass).map(p => p.name), [], `${where}: every checked pair passes`);
    }
  }
  // the meter regions are written as references, so a scope's own values reach them
  const css = themeCss({seeds: schemesFor('#c8581f')}, '[data-publisher=a]');
  assert.match(css, /^\[data-publisher=a\]\{[^}]*--x3-meter-high:var\(--x3-warning-text\);/);
  // forced colours: the scope maps the tokens it declares to system colours
  const forced = css.slice(css.indexOf('@media (forced-colors:active){'));
  assert.ok(forced.startsWith('@media (forced-colors:active){[data-publisher=a]{'), forced.slice(0, 80));
  for (const [k, v] of Object.entries(FORCED)) assert.ok(forced.includes(`${k}:${v};`), k);
  assert.equal(themeCss(DEFAULT_SEEDS, ':root', {diff: true}), ':root{}', 'a diff with no tone token has no forced block');
  assert.ok(tokensCss().includes(`@media (forced-colors:active){:root{${Object.entries(FORCED).map(([k, v]) => `${k}:${v};`).join('')}}}`), 'core maps them too');
});

test('an override of what a meter region names reaches the region, and is checked there', () => {
  const t = deriveTheme({seeds: {bg: '#ffffff', accent: '#2a6f97'}, overrides: {'--x3-warning-text': '#8a5a00'}});
  assert.equal(t.tokens['--x3-meter-high'], t.tokens['--x3-warning-text']);
  assert.equal(t.css['--x3-meter-high'], 'var(--x3-warning-text)');
  const own = deriveTheme({seeds: {bg: '#ffffff', accent: '#2a6f97'}, overrides: {'--x3-meter-high': '#fff3d0'}});
  assert.equal(own.css['--x3-meter-high'], own.tokens['--x3-meter-high'], 'its own override is written as the value');
  assert.ok(own.report.pairs.find(p => p.name === 'meter-high' && !p.pass), 'a pale fill fails on the track');
});

test('badge: a span with the tone class and an optional icon, escaped; neutral has no class; an unknown tone throws', () => {
  assert.equal(ssr.badge('Trial'), '<span class="x3-badge">Trial</span>');
  assert.equal(ssr.badge('Trial', {tone: 'neutral'}), '<span class="x3-badge">Trial</span>');
  assert.equal(ssr.badge('<b>', {tone: 'attention'}), '<span class="x3-badge x3-tone-attention">&lt;b&gt;</span>');
  assert.match(ssr.badge('Past due', {tone: 'warning', icon: 'warning'}), /^<span class="x3-badge x3-tone-warning"><svg class="x3-icon"[^>]*aria-hidden="true">.*<\/svg>Past due<\/span>$/);
  assert.throws(() => ssr.badge('x', {tone: 'danger'}), TypeError);
});

test('callout: the tone icon, title, text, actions (link, posted form, button) and a dismiss', () => {
  const html = ssr.callout({tone: 'warning', title: 'Storage almost full', text: 'You have used 9.1 GB.', id: 'c',
    actions: [{label: 'Manage', href: '/storage?a=1&b=2'}, {label: 'Upgrade', action: '/upgrade', name: 'plan', value: 'pro', primary: true}, {label: 'Later', attrs: {'data-command': 'n.later'}}],
    dismiss: {action: '/dismiss', name: 'notice', value: 'storage'}});
  assert.ok(html.startsWith(`<div class="x3-callout x3-tone-warning" id="c">${ssr.iconSvg('warning')}`), html);
  assert.ok(html.includes('<div><div><strong>Storage almost full</strong><p>You have used 9.1 GB.</p></div>'), html);
  assert.ok(html.includes('<a class="x3-secondary" href="/storage?a=1&amp;b=2">Manage</a>'));
  assert.ok(html.includes('<form method="post" action="/upgrade"><button type="submit" class="x3-primary" name="plan" value="pro">Upgrade</button></form>'));
  assert.ok(html.includes('<button type="button" class="x3-secondary" data-command="n.later">Later</button>'));
  assert.ok(html.endsWith(`</div><form method="post" action="/dismiss"><button type="submit" class="x3-quiet" aria-label="Dismiss" name="notice" value="storage">${ssr.iconSvg('close')}</button></form></div>`), 'the dismiss form is last');
  const live = ssr.callout({text: 'Saved', icon: false, role: 'status', dismiss: {label: 'Close'}});
  assert.ok(live.startsWith('<div class="x3-callout" role="status"><div><div><p>Saved</p></div></div>'), live);
  assert.ok(live.includes('<button type="button" class="x3-quiet" aria-label="Close" data-x3-dismiss hidden>'), 'script-only: hidden until the page kit');
  for (const [t, key] of [['info', 'info'], ['success', 'check'], ['attention', 'error'], [undefined, 'info']]) {
    assert.ok(ssr.callout({tone: t, text: 'x'}).includes(ssr.iconSvg(key)), `${t}: ${key}`);
  }
});

test('progress and spinner: a labelled native progress with its value line; indeterminate without a value', () => {
  assert.equal(ssr.progress({label: 'Uploading', value: 3, max: 8, text: '3 of 8 files', id: 'up'}),
    '<div class="x3-meter"><label for="up">Uploading</label><span id="up-value">3 of 8 files</span>'
    + '<progress id="up" max="8" value="3" aria-describedby="up-value"></progress></div>');
  assert.ok(ssr.progress({label: 'Export', id: 'ex'}).includes('<progress id="ex"></progress>'), 'indeterminate');
  assert.ok(ssr.progress({label: 'Sync', value: 0, id: 's', tone: 'attention'}).includes('<progress id="s" class="x3-tone-attention" value="0">'));
  assert.equal(ssr.spinner({label: 'Saving'}), '<progress class="x3-spinner" aria-label="Saving"></progress>');
  assert.equal(ssr.spinner(), '<span class="x3-spinner" aria-hidden="true"></span>');
});

test('meter: native thresholds and its value line; with parts, a segmented bar of shares and a legend as its text', () => {
  assert.equal(ssr.meter({label: 'Storage', value: 9.1, max: 10, low: 7, high: 9, optimum: 0, text: '9.1 GB of 10 GB', id: 'st'}),
    '<div class="x3-meter"><label for="st">Storage</label><span id="st-value">9.1 GB of 10 GB</span>'
    + '<meter id="st" max="10" low="7" high="9" optimum="0" value="9.1" aria-describedby="st-value"></meter></div>');
  const parts = ssr.meter({label: 'Storage', max: 10, text: '7.5 GB of 10 GB', id: 'sg',
    parts: [{label: 'Mail', value: 4.5, text: '4.5 GB'}, {label: 'Files <x>', value: 2 / 3}, {label: 'Over', value: 20}]});
  assert.ok(parts.startsWith('<div class="x3-meter" role="group" aria-labelledby="sg-label"><span id="sg-label">Storage</span><span>7.5 GB of 10 GB</span>'), parts);
  assert.ok(parts.includes('<div class="x3-segments" aria-hidden="true"><span style="--x3-share:45%"></span><span style="--x3-share:6.67%"></span><span style="--x3-share:100%"></span></div>'));
  assert.ok(parts.endsWith('<ul class="x3-legend"><li>Mail 4.5 GB</li><li>Files &lt;x&gt;</li><li>Over</li></ul></div>'));
});

test('state: a content state with an icon or a spinner, words and actions', () => {
  assert.equal(ssr.state({busy: true, title: 'Connecting…', role: 'status'}),
    '<div class="x3-state" role="status"><span class="x3-spinner" aria-hidden="true"></span><strong>Connecting…</strong></div>');
  const away = ssr.state({icon: 'warning', title: 'Open in another tab', text: 'Use it here?', actions: [{label: 'Use here', primary: true, attrs: {'data-command': 'live.useHere'}}]});
  assert.ok(away.startsWith(`<div class="x3-state">${ssr.iconSvg('warning')}<strong>Open in another tab</strong><p>Use it here?</p><div>`), away);
  assert.ok(away.includes('<button type="button" class="x3-primary" data-command="live.useHere">Use here</button>'));
});

// ---- P5.111: the sheet primitive, without a DOM ----

test('sheet: the text opens with the layer order once; card.css is it; replace() changes it; no document throws', () => {
  const card = sheet`.a{color:red}`;
  assert.equal(card.css, LAYERS + '.a{color:red}');
  assert.equal(sheet(LAYERS + '.b{}').css, LAYERS + '.b{}', 'not twice');
  assert.equal(sheet('.c{content:"\\2713"}').css, LAYERS + '.c{content:"\\2713"}');
  card.replace('.a{color:blue}');
  assert.equal(card.css, LAYERS + '.a{color:blue}');
  assert.throws(() => card(), TypeError);
  assert.throws(() => card({}), TypeError);
});

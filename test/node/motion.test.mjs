import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMotion, animCss, defineMotion} from '../../src/core/motion.js';
import {keyframesRule, reduceFrames, compileAnim} from '../../src/core/motion-css.js';

// A fake window: no DOM needed for the pure paths.
const win = ({reduce = false, tokens = {}} = {}) => ({
  matchMedia: () => ({matches: reduce}),
  getComputedStyle: () => ({getPropertyValue: k => tokens[k] ?? ''}),
  document: {documentElement: {nodeType: 1}},
});

test('the default registry', () => {
  const m = createMotion({window: win()});
  assert.deepEqual(m.names.slice(0, 8), ['fade', 'fade-out', 'rise', 'enter', 'exit', 'sheet-up', 'sheet-down', 'pop']);
  assert.deepEqual(m.enter[0], {opacity: 0, translate: '0 6px', scale: 0.98});
  assert.throws(() => m.keyframes('nope'), /unknown "nope"/);
});

test('timing reads tokens at call time, falls back to defaults, honours overrides', () => {
  const tokens = {};
  const m = createMotion({window: win({tokens})});
  assert.deepEqual(m.timing('enter'), {fill: 'backwards', duration: 220, easing: 'cubic-bezier(.05,.7,.1,1)'});
  tokens['--x3-duration-3'] = '0.5s';
  tokens['--x3-ease-enter'] = 'linear';
  assert.deepEqual(m.timing('enter', {delay: 10}), {fill: 'backwards', duration: 500, easing: 'linear', delay: 10});
});

test('reduced motion strips movement, keeps opacity, degrades pure movement to a fade', () => {
  assert.deepEqual(reduceFrames('enter', [{opacity: 0, translate: '0 6px'}, {opacity: 1, translate: '0 0'}]), [{opacity: 0}, {opacity: 1}]);
  assert.deepEqual(reduceFrames('sheet-up', [{translate: '0 100%'}, {translate: '0 0'}]), [{opacity: 0}, {opacity: 1}]);
  assert.deepEqual(reduceFrames('sheet-down', [{translate: '0 0'}, {translate: '0 100%'}]), [{opacity: 1}, {opacity: 0}]);
  const m = createMotion({window: win({reduce: true})});
  for (const n of ['rise', 'enter', 'exit', 'pop', 'sheet-up', 'sheet-down']) {
    for (const f of m.keyframes(n)) for (const k of ['translate', 'scale', 'rotate', 'transform']) assert.ok(!(k in f), `${n} keeps ${k}`);
  }
  assert.deepEqual(m.keyframes('sheet-up'), [{opacity: 0}, {opacity: 1}]);
});

test('--x3-motion-scale: 0 also reduces', () => {
  const m = createMotion({window: win({tokens: {'--x3-motion-scale': '0'}})});
  assert.deepEqual(m.keyframes('rise'), [{opacity: 0}, {opacity: 1}]);
  assert.equal(createMotion({window: win({tokens: {'--x3-motion-scale': '1'}})}).keyframes('rise').length, 2);
});

test('spec() is a lazy dodo spec: reduced motion is read when the transition starts', () => {
  let reduce = false;
  const w = {...win(), matchMedia: () => ({matches: reduce})};
  const spec = createMotion({window: w}).spec('enter');
  // dodo reads spec.animation.{keyframes,options} at transition time.
  assert.equal(spec.animation.keyframes[0].translate, '0 6px');
  assert.equal(spec.animation.options.duration, 220);
  reduce = true;
  assert.ok(!('translate' in spec.animation.keyframes[0]));
  const {animation} = spec; // runAnimation destructures
  assert.ok(animation.keyframes && animation.options);
});

test('keyframesRule compiles offsets, camelCase and easing', () => {
  assert.equal(keyframesRule('a', [{opacity: 0}, {opacity: 1}]), '@keyframes x3-a{0%{opacity:0}100%{opacity:1}}');
  assert.equal(
    keyframesRule('b', [{offset: 0, backgroundColor: 'red', easing: 'linear'}, {offset: 0.25, opacity: 1}, {opacity: 0}]),
    '@keyframes x3-b{0%{background-color:red;animation-timing-function:linear}25%{opacity:1}100%{opacity:0}}',
  );
  assert.equal(keyframesRule('c', [{opacity: 1}]), '@keyframes x3-c{100%{opacity:1}}');
});

test('animCss holds every motion plus a reduced block; define() updates it and every api', () => {
  const a = createMotion({window: win()});
  const b = createMotion({window: win({reduce: true})});
  const before = animCss();
  assert.ok(before.includes('@keyframes x3-enter{0%{opacity:0;translate:0 6px;scale:0.98}100%{opacity:1;translate:0 0;scale:1}}'));
  const [normal, reduced] = before.split('@media (prefers-reduced-motion:reduce){');
  assert.ok(!normal.includes('x3-wiggle'));
  assert.ok(reduced.includes('@keyframes x3-enter{0%{opacity:0}100%{opacity:1}}'));
  assert.ok(reduced.includes('@keyframes x3-sheet-up{0%{opacity:0}100%{opacity:1}}'));
  defineMotion('wiggle', [{rotate: '-3deg'}, {rotate: '3deg'}], {duration: '--x3-duration-1'});
  const after = animCss({prelude: '@layer x3.norm,x3.tokens,x3.base;\n'});
  assert.ok(after.startsWith('@layer x3.norm,x3.tokens,x3.base;\n'));
  const [n2, r2] = after.split('@media (prefers-reduced-motion:reduce){');
  assert.ok(n2.includes('@keyframes x3-wiggle{0%{rotate:-3deg}100%{rotate:3deg}}'));
  assert.ok(r2.includes('@keyframes x3-wiggle{0%{opacity:0}100%{opacity:1}}'));
  assert.deepEqual(a.wiggle, [{rotate: '-3deg'}, {rotate: '3deg'}]);
  assert.deepEqual(b.wiggle, [{opacity: 0}, {opacity: 1}]);
  assert.equal(a.timing('wiggle').duration, 80);
  assert.equal(a.shorthand('enter'), 'x3-enter var(--x3-duration-3) var(--x3-ease-enter) backwards');
});

test('define() takes hand-written reduced frames and rejects non-arrays', () => {
  const m = createMotion({window: win({reduce: true})});
  m.define('flash', [{opacity: 1, scale: 1.2}, {opacity: 1, scale: 1}], {}, {reduced: [{opacity: 0.5}, {opacity: 1}]});
  assert.deepEqual(m.flash, [{opacity: 0.5}, {opacity: 1}]);
  assert.throws(() => m.define('bad', {opacity: [0, 1]}), /array of keyframes/);
});

test('compileAnim is pure over its entries', () => {
  const css = compileAnim([['x', {frames: [{opacity: 0}, {opacity: 1}], reduced: [{opacity: 1}]}]]);
  assert.equal(css, '@keyframes x3-x{0%{opacity:0}100%{opacity:1}}\n@media (prefers-reduced-motion:reduce){@keyframes x3-x{100%{opacity:1}}}');
});

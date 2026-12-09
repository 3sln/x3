// Nook argument fast paths (P5.11), DOM-free: the presentation resolver as a table, the fallbacks, command
// params (run(values), defaults, binding-record args), and the drag geometry (occlusion-aware spots, relative
// travel for options and ranges). Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FAST, FALLBACK, defaultRule, paramsOf, dragSpots, dragPick, rangeAt} from '../../src/compositions/adaptive-fields/schema.js';
import {createCommands} from '../../src/command-system/commands.js';
import {createFlags} from '../../src/command-system/app-context-flags.js';
import {createKeys} from '../../src/command-system/key-bindings.js';
import {cell} from '../../src/internal/cells.js';

const tick = () => new Promise(r => setTimeout(r, 0));

/* ---- the resolver: (surface, input, type, option count, fields) -> presentation ---- */

// One row per case: [surface, input, type, count, fields, expected].
const TABLE = [
  // the nook, one field: each input's own fast path while the options fit
  ['nook', 'touch-drag', 'choice', 3, 1, 'drag'],
  ['nook', 'touch-drag', 'choice', FAST.dragMax, 1, 'drag'],
  ['nook', 'touch-drag', 'choice', FAST.dragMax + 1, 1, 'step'],
  ['nook', 'touch-drag', 'toggle', 0, 1, 'drag'],
  ['nook', 'touch-drag', 'range', 0, 1, 'drag'],
  ['nook', 'touch-tap', 'choice', FAST.stripMax, 1, 'strip'],
  ['nook', 'touch-tap', 'choice', FAST.stripMax + 1, 1, 'step'],
  ['nook', 'touch-tap', 'range', 0, 1, 'strip'],
  ['nook', 'pointer', 'choice', 3, 1, 'strip'],
  ['nook', 'pointer', 'choice', 12, 1, 'step'],
  ['nook', 'keyboard', 'choice', FAST.hintMax, 1, 'hint'],
  ['nook', 'keyboard', 'choice', FAST.hintMax + 1, 1, 'step'],
  ['nook', 'keyboard', 'range', 0, 1, 'hint'],
  ['nook', 'keyboard', 'toggle', 0, 1, 'hint'],
  // typed values go to a step on every input
  ['nook', 'touch-drag', 'text', 0, 1, 'step'],
  ['nook', 'touch-tap', 'number', 0, 1, 'step'],
  ['nook', 'keyboard', 'color', 0, 1, 'step'],
  ['nook', 'keyboard', 'duration', 0, 1, 'step'],
  // several fields: a panel in the nook, steps in the palette and search
  ['nook', 'touch-drag', 'range', 0, 3, 'panel'],
  ['nook', 'touch-tap', 'choice', 2, 2, 'panel'],
  ['nook', 'keyboard', 'text', 0, 2, 'panel'],
  ['palette', 'keyboard', 'choice', 3, 2, 'step'],
  ['search', 'pointer', 'text', 0, 1, 'step'],
  // other surfaces
  ['row', 'touch-tap', 'choice', 40, 1, 'inline'],
  ['row', 'keyboard', 'range', 0, 3, 'inline'],
  ['form', 'pointer', 'range', 0, 1, 'panel'],
  ['form', 'pointer', 'range', 0, 4, 'panel'],
  ['form', 'touch-drag', 'range', 0, 1, 'drag'],
];

test('resolver: the default rule over (surface, input, type, count, fields)', () => {
  for (const [surface, input, type, count, fields, want] of TABLE)
    assert.equal(defaultRule({surface, input, type, count, fields}), want, `${surface} ${input} ${type} ×${count} (${fields} fields)`);
});

test('resolver: the option-count limits are read live from FAST (tuning is data)', () => {
  const was = FAST.stripMax;
  try {
    FAST.stripMax = 8;
    assert.equal(defaultRule({surface: 'nook', input: 'touch-tap', type: 'choice', count: 7}), 'strip');
    FAST.stripMax = 2;
    assert.equal(defaultRule({surface: 'nook', input: 'touch-tap', type: 'choice', count: 3}), 'step');
  } finally { FAST.stripMax = was; }
});

test('resolver: a type without the chosen control falls back drag -> strip -> panel -> step, hint -> step -> panel', () => {
  assert.deepEqual(FALLBACK.drag, ['strip', 'panel', 'step']);
  assert.deepEqual(FALLBACK.strip, ['panel', 'step']);
  assert.deepEqual(FALLBACK.hint, ['step', 'panel']);
});

/* ---- params ---- */

test('paramsOf: a command\'s own params, or the one field a toggle, choice or range is', () => {
  const opts = [{value: 1, label: '1×'}];
  assert.deepEqual(paramsOf({name: 'a', kind: 'do'}), []);
  assert.deepEqual(paramsOf(null), []);
  assert.equal(paramsOf({name: 't', kind: 'toggle', label: 'T'})[0].type, 'toggle');
  assert.deepEqual(paramsOf({name: 's', kind: 'choice', label: 'Speed', options: opts}).map(f => [f.id, f.type, f.options]), [['s', 'choice', opts]]);
  const r = paramsOf({name: 'v', kind: 'range', label: 'Volume', min: 0, max: 10, step: 2})[0];
  assert.deepEqual([r.id, r.type, r.min, r.max, r.step], ['v', 'range', 0, 10, 2]);
  const params = [{id: 'm', type: 'range', min: 1, max: 9}, {id: 'fade', type: 'toggle'}];
  assert.equal(paramsOf({name: 'sleep', kind: 'do', params}), params);
});

function rig() {
  const ctx = createFlags({window: {}});
  const keys = createKeys({platform: false, window: {}});
  const commands = createCommands({bindings: keys, flags: ctx, i18n: null});
  return {keys, commands};
}
const key = k => ({key: k, code: `Key${k.toUpperCase()}`, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
  repeat: false, isComposing: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, composedPath: () => [], target: null});

test('params: run(values) gets one value per field; a missing one is its default (a cell or a constant); state lists them', async () => {
  const {commands} = rig();
  const ran = [], fade = cell(true);
  const params = [{id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, default: 30}, {id: 'fade', label: 'Fade out', type: 'toggle', default: fade}, {id: 'note', type: 'text'}];
  commands.register({name: 'sleep', label: 'Sleep timer', params, run: v => ran.push(v)});
  assert.equal(commands.get('sleep').params, params);
  await commands.invoke('sleep', {minutes: 15});
  fade.setValue(false);
  await commands.invoke('sleep');
  assert.deepEqual(ran, [{minutes: 15, fade: true, note: undefined}, {minutes: 30, fade: false, note: undefined}]);
});

test('params: a binding record\'s args map onto the params (missing ones from defaults)', async () => {
  const {keys, commands} = rig();
  const ran = [];
  commands.register({name: 'sleep', label: 'Sleep timer', run: v => ran.push(v),
    params: [{id: 'minutes', type: 'range', min: 5, max: 90, default: 30}, {id: 'fade', type: 'toggle', default: true}],
    keys: [{keys: 'z', args: {minutes: 10}}, {keys: 'x', args: {minutes: 60, fade: false}}]});
  keys.handle(key('z')); await tick();
  keys.handle(key('x')); await tick();
  assert.deepEqual(ran, [{minutes: 10, fade: true}, {minutes: 60, fade: false}]);
});

test('params: only on a do command (development check)', () => {
  const {commands} = rig();
  assert.throws(() => commands.register({name: 'x', kind: 'range', min: 0, max: 1, params: [{id: 'a', type: 'toggle'}]}), /params/);
});

/* ---- drag geometry: occlusion-aware spots, relative travel ---- */

test('dragSpots: every option sits above the finger (by at least `gap`) and to the side away from the thumb', () => {
  const finger = {x: 300, y: 600, w: 390};
  for (const layout of ['column', 'arc']) {
    const c = {...FAST, layout};
    for (const n of [2, 4, 6]) {
      const spots = dragSpots(n, {...finger, side: -1}, c);
      assert.equal(spots.length, n);
      for (const s of spots) {
        assert.ok(s.y <= finger.y - c.gap + 0.01, `${layout} ×${n}: above the fingertip (${s.y})`);
        assert.ok(s.x < finger.x, `${layout} ×${n}: toward the side away from a right thumb (${s.x})`);
        assert.ok(s.x >= 8 && s.x <= finger.w - 8, 'inside the viewport');
      }
      assert.ok(spots.every((s, k) => !k || s.y < spots[k - 1].y), `${layout}: the next option is further up`);
    }
  }
});

test('dragSpots: a left hand mirrors; no room on that side moves the column to the other', () => {
  const left = dragSpots(3, {x: 80, y: 600, side: 1, w: 390});
  assert.ok(left.every(s => s.x > 80));
  const cramped = dragSpots(3, {x: 60, y: 600, side: -1, w: 390});
  assert.ok(cramped.every(s => s.x > 60), 'flipped: no room to the left of x = 60');
});

test('dragSpots: a tall list shrinks its rows to stay on screen', () => {
  const spots = dragSpots(6, {x: 300, y: 260, side: -1, w: 390});
  assert.ok(spots.at(-1).y >= 8, `top option on screen (${spots.at(-1).y})`);
});

test('dragSpots: rows never closer than 36 px, even squeezed against the top of the screen: the column slides down beside the finger instead', () => {
  for (const y of [600, 300, 209, 150, 60]) {
    for (const n of [2, 5, 6]) {
      const spots = dragSpots(n, {x: 300, y, side: -1, w: 390});
      for (let k = 1; k < n; k++) assert.ok(spots[k - 1].y - spots[k].y >= 36 - 0.01, `y ${y} ×${n}: gap ${k} is ${spots[k - 1].y - spots[k].y}`);
      assert.ok(spots.at(-1).y >= 8 + 18 - 0.01, `y ${y} ×${n}: the top option is on screen (${spots.at(-1).y})`);
      assert.equal(spots.shifted, spots[0].y > y - FAST.gap + 0.01, `y ${y} ×${n}: shifted says whether the column left its place above the finger`);
    }
  }
  assert.equal(dragSpots(5, {x: 300, y: 600, side: -1, w: 390}).shifted, false, 'room above: not shifted');
  assert.equal(dragSpots(5, {x: 300, y: 150, side: -1, w: 390}).shifted, true, 'no room above: shifted');
  const side = dragSpots(5, {x: 300, y: 150, side: -1, w: 390});
  assert.ok(side.every(s => s.x < 300), 'still on the side away from the thumb, never over the fingertip');
});

test('dragPick: relative travel up, one option per `travel` past the dead zone; the dead zone, below or off = cancel', () => {
  const {dead, travel, off} = FAST;
  assert.equal(dragPick(0, 0, 4), -1, 'where it started');
  assert.equal(dragPick(0, -(dead - 1), 4), -1, 'inside the dead zone');
  assert.equal(dragPick(0, 30, 4), -1, 'below the start');
  assert.equal(dragPick(0, -(dead + 1), 4), 0);
  assert.equal(dragPick(0, -(dead + travel + 1), 4), 1);
  assert.equal(dragPick(20, -(dead + travel * 2 + 1), 4), 2, 'a little sideways drift does not matter');
  assert.equal(dragPick(0, -1000, 4), 3, 'past the last: the last');
  assert.equal(dragPick(off + 1, -(dead + 1), 4), -1, 'dragged off sideways');
  assert.equal(dragPick(-(off + 1), -(dead + 1), 4), -1);
});

test('rangeAt: travel maps to steps from v0 (up = more), snapped and clamped; the dead zone and off = cancel (null)', () => {
  const r = {v0: 50, min: 0, max: 100, step: 1};
  assert.equal(rangeAt(0, 0, r), null);
  assert.equal(rangeAt(0, -(FAST.dead - 2), r), null);
  assert.equal(rangeAt(FAST.off + 5, -60, r), null);
  const up = rangeAt(0, -60, r), down = rangeAt(0, 60, r);
  assert.ok(up > 50 && down < 50, `${up} / ${down}`);
  assert.equal(up - 50, 50 - down, 'symmetric');
  assert.equal(rangeAt(0, -5000, r), 100);
  assert.equal(rangeAt(0, 5000, r), 0);
  assert.equal(rangeAt(0, -80, {v0: 0, min: 0, max: 3600, step: 5}) % 5, 0, 'snapped to the step');
  // few steps: the whole range over `span`, at least `stepPx` per step
  const few = {v0: 0, min: 0, max: 4, step: 1};
  assert.equal(rangeAt(0, -(FAST.dead + FAST.span), {...few}, {...FAST, accel: 1}), 4);
  assert.equal(rangeAt(0, -(FAST.dead + FAST.span / 4), {...few}, {...FAST, accel: 1}), 1);
});

test('rangeAt: accel > 1 moves faster the further the finger goes', () => {
  const r = {v0: 0, min: -1000, max: 1000, step: 1}, lin = {...FAST, accel: 1}, acc = {...FAST, accel: 1.5};
  assert.ok(rangeAt(0, -200, r, acc) > rangeAt(0, -200, r, lin));
});

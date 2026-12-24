import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan, long, PLAN} from '../../src/compositions/pick/plan.js';

// The planner: a command's params schema in, how every surface asks for them out.
const opts = n => Array.from({length: n}, (_, i) => ({value: i, label: `O${i}`}));
const choice = (id, n, extra) => ({id, type: 'choice', options: opts(n), default: 0, ...extra});
const toggle = (id, extra) => ({id, type: 'toggle', default: false, ...extra});
const range = id => ({id, type: 'range', min: 0, max: 10, default: 5});
const text = (id, extra) => ({id, type: 'text', ...extra});
const number = id => ({id, type: 'number'});
const color = id => ({id, type: 'color', default: '#000000'});
const cellOf = v => ({onDirty: () => () => {}, getValue: () => v});
const ids = fs => fs.map(f => f.id);
// a plan, with fields named by id
const show = p => ({...p, ...(p.field && {field: p.field.id}), ...(p.fields && {fields: ids(p.fields)}), ...(p.more && {more: ids(p.more)})});

const TABLE = [
  ['no params', null, {}, {kind: 'run'}],
  ['an empty list', [], {}, {kind: 'run'}],
  ['one choice, 5 options', [choice('a', 5)], {}, {kind: 'one', field: 'a', search: false}],
  [`one choice, ${PLAN.search} options (the threshold)`, [choice('a', PLAN.search)], {}, {kind: 'one', field: 'a', search: false}],
  [`one choice, ${PLAN.search + 1} options`, [choice('a', PLAN.search + 1)], {}, {kind: 'one', field: 'a', search: true}],
  ['one choice, 500 options', [choice('a', 500)], {}, {kind: 'one', field: 'a', search: true}],
  ['one choice from a cell of 9 options', [{id: 'a', type: 'choice', options: cellOf(opts(9))}], {}, {kind: 'one', field: 'a', search: true}],
  ['one choice with a remote search', [{id: 'a', type: 'choice', search: () => []}], {}, {kind: 'one', field: 'a', search: true}],
  ['one toggle', [toggle('a')], {}, {kind: 'one', field: 'a', search: false}],
  ['one range', [range('a')], {}, {kind: 'one', field: 'a', search: false}],
  ['one number', [number('a')], {}, {kind: 'one', field: 'a', search: false}],
  ['one text', [text('a')], {}, {kind: 'one', field: 'a', search: false}],
  ['one colour', [color('a')], {}, {kind: 'one', field: 'a', search: false}],
  ['two choices', [choice('a', 3), choice('b', 40)], {}, {kind: 'steps', fields: ['a', 'b']}],
  ['a choice and a toggle', [choice('a', 3), toggle('b')], {}, {kind: 'steps', fields: ['a', 'b']}],
  ['three choices and toggles', [choice('a', 3), toggle('b'), choice('c', 2)], {}, {kind: 'steps', fields: ['a', 'b', 'c']}],
  ['four choices: a form', [choice('a', 3), toggle('b'), choice('c', 2), toggle('d')], {}, {kind: 'form', fields: ['a', 'b', 'c', 'd'], more: []}],
  ['a choice and a range: a form', [choice('a', 3), range('b')], {}, {kind: 'form', fields: ['a', 'b'], more: []}],
  ['mixed fields: a form', [choice('a', 3), toggle('b'), text('c')], {}, {kind: 'form', fields: ['a', 'b', 'c'], more: []}],
  ['an app type among choices: a form', [choice('a', 3), {id: 'b', type: 'slots'}], {}, {kind: 'form', fields: ['a', 'b'], more: []}],
  ['optional fields go under More options', [text('a'), number('b'), toggle('c', {optional: true})], {}, {kind: 'form', fields: ['a', 'b'], more: ['c']}],
  ['an optional field leaves one: asked directly', [choice('a', 3), text('b', {optional: true, default: ''})], {}, {kind: 'one', field: 'a', search: false}],
  ['optional fields are left out of steps', [choice('a', 3), toggle('b'), number('c')].map((f, i) => (i === 2 ? {...f, optional: true, default: 1} : f)), {}, {kind: 'steps', fields: ['a', 'b']}],
  ['only optional fields: all asked', [toggle('a', {optional: true})], {}, {kind: 'one', field: 'a', search: false}],
  ['ask: form, one field', [choice('a', 3)], {ask: 'form'}, {kind: 'form', fields: ['a'], more: []}],
  ['ask: form, two choices', [choice('a', 3), toggle('b')], {ask: 'form'}, {kind: 'form', fields: ['a', 'b'], more: []}],
  ['ask: form keeps the optional ones apart', [choice('a', 3), toggle('b', {optional: true})], {ask: 'form'}, {kind: 'form', fields: ['a'], more: ['b']}],
  ['ask: steps, mixed fields', [choice('a', 3), text('b'), range('c')], {ask: 'steps'}, {kind: 'steps', fields: ['a', 'b', 'c']}],
  ['ask: steps, four toggles', ['a', 'b', 'c', 'd'].map(id => toggle(id)), {ask: 'steps'}, {kind: 'steps', fields: ['a', 'b', 'c', 'd']}],
  ['ask: steps, one field', [text('a')], {ask: 'steps'}, {kind: 'one', field: 'a', search: false}],
];

for (const [name, params, o, want] of TABLE) test(`plan: ${name}`, () => assert.deepEqual(show(plan(params, o)), want));

test('long: only a choice past the threshold (or with a search) is searched', () => {
  assert.equal(long(choice('a', PLAN.search)), false);
  assert.equal(long(choice('a', PLAN.search + 1)), true);
  assert.equal(long(toggle('a')), false);
  assert.equal(long({id: 'a', type: 'choice', search: () => []}), true);
});

test('the thresholds are read live', () => {
  const was = {...PLAN};
  try {
    PLAN.search = 3;
    assert.equal(plan([choice('a', 5)]).search, true);
    PLAN.steps = 1;
    assert.equal(plan([choice('a', 2), choice('b', 2)]).kind, 'form');
  } finally { Object.assign(PLAN, was); }
});

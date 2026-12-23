// Fields from JSON Schema and back, the values between them, and the server-rendered controls (P5.114). Node and Bun.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fromJSONSchema, toJSONSchema, toValue, fromValue} from '../../src/compositions/adaptive-fields/json-schema.js';
import {ssr} from '../../src/ssr/index.js';
import {createSchema} from '../../src/core/fields.js';

const obj = (properties, more = {}) => ({type: 'object', properties, ...more});
const one = (prop, req = true) => fromJSONSchema(obj({x: prop}, req ? {required: ['x']} : {}))[0];
const strip = f => { const {path, id, label, ...rest} = f; return rest; }; // the keys a keyword maps to
const errs = r => Object.fromEntries(Object.entries(r.errors).map(([k, v]) => [k, String(v)]));

/* ---- the mapping, keyword by keyword ---- */

test('fromJSONSchema: each supported keyword maps to a field key', () => {
  const rows = [
    [{type: 'boolean'}, {type: 'toggle'}],
    [{type: 'string'}, {type: 'text'}],
    [{type: 'string', minLength: 1, maxLength: 40}, {type: 'text', minLength: 1, maxLength: 40}],
    [{type: 'string', pattern: '^[A-Z]{2}\\d+$'}, {type: 'text', pattern: '^[A-Z]{2}\\d+$'}],
    [{type: 'string', format: 'email'}, {type: 'text', kind: 'email'}],
    [{type: 'string', format: 'uri'}, {type: 'text', kind: 'uri'}],
    [{type: 'string', format: 'date'}, {type: 'text', kind: 'date'}],
    [{type: 'string', format: 'date-time'}, {type: 'text', kind: 'date-time'}],
    [{type: 'string', format: 'color'}, {type: 'color'}],
    [{type: 'string', pattern: '^#[0-9a-f]{6}$'}, {type: 'color'}],
    [{type: 'number'}, {type: 'number'}],
    [{type: 'number', minimum: 0, maximum: 1}, {type: 'number', min: 0, max: 1}],
    [{type: 'number', minimum: 0, maximum: 1, multipleOf: 0.05}, {type: 'range', min: 0, max: 1, step: 0.05}],
    [{type: 'number', minimum: 0, maximum: 1000, multipleOf: 0.5}, {type: 'number', min: 0, max: 1000, step: 0.5}],
    [{type: 'integer'}, {type: 'number', step: 1}],
    [{type: 'integer', minimum: 1, maximum: 100}, {type: 'range', min: 1, max: 100, step: 1}],
    [{type: 'integer', minimum: 0, maximum: 101}, {type: 'number', min: 0, max: 101, step: 1}],
    [{type: 'integer', minimum: 3, maximum: 52, multipleOf: 5}, {type: 'range', min: 5, max: 50, step: 5}],
    [{type: 'integer', exclusiveMinimum: 0, exclusiveMaximum: 10}, {type: 'range', min: 1, max: 9, step: 1}],
    [{enum: ['s', 'm']}, {type: 'choice', options: [{value: 's', label: 's'}, {value: 'm', label: 'm'}]}],
    [{type: 'integer', enum: [1, 2]}, {type: 'choice', options: [{value: 1, label: '1'}, {value: 2, label: '2'}]}],
    [{type: 'string', oneOf: [{const: 'a', title: 'Alpha'}, {const: 'b'}]}, {type: 'choice', options: [{value: 'a', label: 'Alpha'}, {value: 'b', label: 'b'}]}],
    [{type: 'string', description: 'Shown under the field'}, {type: 'text', description: 'Shown under the field'}],
    [{type: 'string', readOnly: true}, {type: 'text', readOnly: true}],
    [{type: 'integer', minimum: 1, maximum: 5, default: 3}, {type: 'range', min: 1, max: 5, step: 1, default: 3}],
  ];
  for (const [schema, want] of rows) assert.deepEqual(strip(one(schema)), want, JSON.stringify(schema));
  const f = one({type: 'string', title: 'Full name'});
  assert.deepEqual([f.id, f.label, f.path], ['x', 'Full name', ['x']], 'id and path from the key, label from title');
  assert.equal(one({type: 'string'}).label, 'x', 'no title: the key is the label');
});

test('fromJSONSchema: required decides optional; a default always gives a value', () => {
  const [a, b, c, d] = fromJSONSchema(obj({a: {type: 'string'}, b: {type: 'string'}, c: {type: 'string', default: 'x'}, d: {type: 'string', default: 'y'}}, {required: ['a', 'd']}));
  assert.equal(a.optional, undefined);
  assert.equal(b.optional, true, 'not required, no default: optional');
  assert.equal(c.optional, undefined, 'not required, a default: never missing');
  assert.equal(d.optional, undefined);
});

test('fromJSONSchema: annotations and x- extensions are ignored, additionalProperties too', () => {
  const s = {$schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'urn:x', $comment: 'c', title: 'Root', additionalProperties: true, 'x-app': 1,
    properties: {a: {type: 'string', examples: ['a'], deprecated: true, writeOnly: true, $comment: 'c', 'x-widget': 'big'}}};
  assert.deepEqual(fromJSONSchema(s).map(strip), [{type: 'text', optional: true}]);
});

test('fromJSONSchema: nested objects are fields with a path, groups and group; ids are JSON Pointers', () => {
  const s = obj({
    party: {type: 'object', title: 'Party', description: 'Who signs', properties: {
      name: {type: 'string'},
      address: {type: 'object', title: 'Address', properties: {city: {type: 'string'}, 'a/b~c': {type: 'string'}}, required: ['city']},
    }, required: ['name']},
    notes: {type: 'object', properties: {text: {type: 'string'}}},
  }, {required: ['party']});
  const p = fromJSONSchema(s);
  assert.deepEqual(p.map(f => f.id), ['party/name', 'party/address/city', 'party/address/a~1b~0c', 'notes/text']);
  assert.deepEqual(p[2].path, ['party', 'address', 'a/b~c']);
  assert.deepEqual(p[1].groups, [{label: 'Party', description: 'Who signs'}, {label: 'Address', optional: true}]);
  assert.equal(p[1].group, 'Address');
  assert.deepEqual(p[3].groups, [{label: 'notes', optional: true}], 'an untitled object is labelled by its key');
  assert.equal(p[1].optional, undefined, 'required inside its object');
});

test('fromJSONSchema: an object default and readOnly reach the fields inside it', () => {
  const p = fromJSONSchema(obj({look: {type: 'object', readOnly: true, default: {size: 'm'}, properties: {size: {enum: ['s', 'm']}, gap: {type: 'integer', default: 2}}}}));
  assert.deepEqual(p.map(f => [f.id, f.default, f.readOnly]), [['look/size', 'm', true], ['look/gap', 2, true]]);
});

test('fromJSONSchema: $ref into the same document, with sibling annotations', () => {
  const s = {type: 'object', $defs: {money: {type: 'number', minimum: 0, multipleOf: 0.01, title: 'Amount'}, list: [{type: 'boolean'}]},
    properties: {fee: {$ref: '#/$defs/money'}, tip: {$ref: '#/$defs/money', title: 'Tip', default: 1}, ok: {$ref: '#/%24defs/list/0'}, both: {$ref: '#/properties/fee'}}};
  const [fee, tip, ok, both] = fromJSONSchema(s);
  assert.deepEqual(strip(fee), {type: 'number', min: 0, step: 0.01, optional: true});
  assert.equal(fee.label, 'Amount');
  assert.equal(tip.label, 'Tip');
  assert.equal(tip.default, 1);
  assert.equal(ok.type, 'toggle', 'percent-encoded and array pointers');
  assert.equal(both.type, 'number', 'a ref to a ref');
});

/* ---- what is not supported throws, naming the pointer ---- */

test('fromJSONSchema: an unsupported keyword or shape is a TypeError naming its JSON Pointer', () => {
  const rows = [
    [obj({a: {type: 'string', foo: 1}}), '/properties/a/foo', 'is not supported for type string'],
    [obj({a: {type: 'string', minimum: 1}}), '/properties/a/minimum', 'is not supported for type string'],
    [obj({a: {type: 'number', maxLength: 1}}), '/properties/a/maxLength', 'for type number'],
    [obj({a: {type: 'number', exclusiveMinimum: 0}}), '/properties/a/exclusiveMinimum', 'for type number'],
    [obj({a: {type: 'array', items: {enum: ['x']}}}), '/properties/a/type', 'is "array", which is not supported'],
    [obj({a: {type: 'null'}}), '/properties/a/type', 'is "null"'],
    [obj({a: {type: ['string', 'null']}}), '/properties/a/type', 'a list of types'],
    [obj({a: {anyOf: [{type: 'string'}]}}), '/properties/a', 'needs a type'],
    [obj({a: {type: 'string', anyOf: [{type: 'string'}]}}), '/properties/a/anyOf', 'is not supported'],
    [obj({a: {type: 'string', allOf: []}}), '/properties/a/allOf', 'is not supported'],
    [obj({a: {type: 'string', format: 'uuid'}}), '/properties/a/format', 'is "uuid", which is not supported'],
    [obj({a: {type: 'string', pattern: '('}}), '/properties/a/pattern', 'is not a regular expression'],
    [obj({a: {type: 'string', minLength: -1}}), '/properties/a/minLength', 'whole number'],
    [obj({a: {type: 'string', format: 'color', maxLength: 7}}), '/properties/a/maxLength', 'with format color'],
    [obj({a: {type: 'integer', multipleOf: 0.5}}), '/properties/a/multipleOf', 'whole number'],
    [obj({a: {type: 'number', multipleOf: 0}}), '/properties/a/multipleOf', 'more than 0'],
    [obj({a: {type: 'integer', minimum: 5, maximum: 4}}), '/properties/a', 'allows no value'],
    [obj({a: {enum: []}}), '/properties/a/enum', 'at least one'],
    [obj({a: {enum: ['x', 'x']}}), '/properties/a/enum', 'repeats a value'],
    [obj({a: {type: 'integer', enum: [1, 'x']}}), '/properties/a/enum/1', 'is not a integer'],
    [obj({a: {enum: [null]}}), '/properties/a/enum/0', 'string, number or boolean'],
    [obj({a: {oneOf: [{type: 'string'}]}}), '/properties/a/oneOf/0', 'must be {const, title?}'],
    [obj({a: {oneOf: [{const: 1, minimum: 0}]}}), '/properties/a/oneOf/0/minimum', 'in a oneOf option'],
    [obj({a: {enum: ['x'], oneOf: [{const: 'x'}]}}), '/properties/a/oneOf', 'beside enum'],
    [obj({a: {enum: ['x'], maxLength: 2}}), '/properties/a/maxLength', 'with enum or oneOf'],
    [obj({a: {type: 'string', default: 3}}), '/properties/a/default', 'is 3, which is not text'],
    [obj({a: {enum: ['x'], default: 'y'}}), '/properties/a/default', 'not one of the options'],
    [obj({a: {type: 'string', readOnly: 'yes'}}), '/properties/a/readOnly', 'true or false'],
    [obj({a: {type: 'object', patternProperties: {}}}), '/properties/a/patternProperties', 'for an object'],
    [obj({a: {type: 'string'}}, {required: ['b']}), '/required/0', 'names no property'],
    [obj({'x/y': {type: 'string', bad: 1}}), '/properties/x~1y/bad', 'is not supported'],
    [obj({a: {$ref: 'https://example.com/s.json'}}), '/properties/a/$ref', 'nothing is fetched'],
    [obj({a: {$ref: 'other.json#/x'}}), '/properties/a/$ref', 'only a pointer into this document'],
    [obj({a: {$ref: '#anchor'}}), '/properties/a/$ref', 'only a pointer into this document'],
    [obj({a: {$ref: '#/%E0%A4%A'}}), '/properties/a/$ref', 'is not a pointer'],
    [obj({a: {$ref: '#/$defs/none'}}), '/properties/a/$ref', 'points at nothing'],
    [obj({a: {$ref: '#/properties/a'}}), '/properties/a/$ref', 'is circular'],
    [{type: 'object', $defs: {n: {type: 'object', properties: {next: {$ref: '#/$defs/n'}}}}, properties: {a: {$ref: '#/$defs/n'}}}, '/$defs/n/properties/next/$ref', 'is circular'],
    [obj({a: {$ref: '#/$defs/x', minimum: 1}}, {$defs: {x: {type: 'number'}}}), '/properties/a/minimum', 'beside $ref'],
    [{type: 'string'}, '', 'must be an object schema'],
    [obj({a: true}), '/properties/a', 'is not a schema object'],
  ];
  for (const [schema, at, says] of rows) {
    assert.throws(() => fromJSONSchema(schema), e => e instanceof TypeError && e.message.includes(JSON.stringify(at)) && e.message.includes(says), `${at}: ${says}`);
  }
});

/* ---- an app's own types ---- */

test('an app type claims a schema through fromJSONSchema, the mirror of jsonSchema(field)', () => {
  const duration = {
    validate: v => (Number.isInteger(v) && v > 0 ? null : 'not a duration'),
    jsonSchema: f => ({type: 'integer', minimum: 1, 'x-unit': 's', ...(f.max != null && {maximum: f.max})}),
    fromJSONSchema: s => (s['x-unit'] === 's' ? {max: s.maximum} : undefined),
  };
  const types = new Map([['duration', duration]]);
  const p = fromJSONSchema(obj({t: {type: 'integer', minimum: 1, maximum: 600, 'x-unit': 's', title: 'Timer', default: 60}, n: {type: 'integer'}}, {required: ['t']}), {types});
  assert.deepEqual(p.map(f => f.type), ['duration', 'number']);
  assert.deepEqual([p[0].label, p[0].max, p[0].default], ['Timer', 600, 60]);
  assert.deepEqual(toJSONSchema(p, types).properties.t, {type: 'integer', minimum: 1, maximum: 600, 'x-unit': 's', title: 'Timer', default: 60});
  assert.throws(() => fromJSONSchema(obj({t: {'x-unit': 's', type: 'integer', default: 0}}), {types}), /"\/properties\/t\/default" is 0, which is not a duration/);
  const driver = {types: () => ['toggle', 'duration'], typeOf: n => types.get(n)}; // the fields driver's lookup
  assert.equal(fromJSONSchema(obj({t: {type: 'integer', 'x-unit': 's'}}), {types: driver})[0].type, 'duration');
});

/* ---- round trips ---- */

// A schema that uses every supported keyword, nested and referenced.
const CONTRACT = {
  type: 'object',
  $defs: {party: {type: 'object', title: 'Party', properties: {
    name: {type: 'string', title: 'Name', minLength: 1, maxLength: 80},
    email: {type: 'string', title: 'Email', format: 'email'},
    site: {type: 'string', title: 'Website', format: 'uri'},
  }, required: ['name', 'email']}},
  properties: {
    id: {type: 'string', title: 'Contract', readOnly: true, default: 'C-1'},
    client: {$ref: '#/$defs/party', title: 'Client'},
    starts: {type: 'string', title: 'Starts', format: 'date'},
    signed: {type: 'string', title: 'Signed at', format: 'date-time'},
    rate: {type: 'number', title: 'Hourly rate', minimum: 0, multipleOf: 0.01},
    hours: {type: 'integer', title: 'Hours a week', minimum: 1, maximum: 60, default: 40},
    notice: {type: 'integer', title: 'Notice', enum: [7, 14, 30], default: 14},
    currency: {type: 'string', title: 'Currency', oneOf: [{const: 'EUR', title: 'Euro'}, {const: 'USD', title: 'US dollar'}]},
    ref: {type: 'string', title: 'PO number', pattern: '^PO-\\d+$'},
    remote: {type: 'boolean', title: 'Remote', description: 'Work from anywhere'},
    tint: {type: 'string', title: 'Tint', format: 'color'},
    billing: {type: 'object', title: 'Billing', properties: {city: {type: 'string', title: 'City'}, zip: {type: 'string', title: 'Postcode', pattern: '^\\d{5}$'}}, required: ['city']},
  },
  required: ['client', 'starts', 'rate', 'currency', 'remote'],
};
// what a field means: everything but the label it may have gained from its key
const meaning = p => p.map(({label, ...f}) => f);

test('round trip: toJSONSchema(fromJSONSchema(s)) keeps the meaning: the same fields, the same checks', () => {
  const p = fromJSONSchema(CONTRACT), s2 = toJSONSchema(p);
  assert.deepEqual(meaning(fromJSONSchema(s2)), meaning(p), 'the schema it gives maps back to the same fields');
  assert.deepEqual(fromJSONSchema(s2).map(f => f.label), p.map(f => f.label));
  // a few shapes, as JSON Schema
  assert.deepEqual(s2.properties.client.required, ['name', 'email']);
  assert.deepEqual(s2.properties.client.properties.email, {type: 'string', format: 'email', title: 'Email'});
  assert.deepEqual(s2.properties.hours, {type: 'integer', minimum: 1, maximum: 60, title: 'Hours a week', default: 40});
  assert.deepEqual(s2.properties.rate, {type: 'number', minimum: 0, multipleOf: 0.01, title: 'Hourly rate'});
  assert.deepEqual(s2.properties.tint, {type: 'string', pattern: '^#[0-9a-f]{6}$', title: 'Tint'});
  assert.equal(s2.properties.id.readOnly, true);
  assert.ok(!s2.required.includes('billing'), 'an optional object stays optional');
  assert.deepEqual(s2.properties.billing.required, ['city']);
  // the same values pass and fail, field by field, against both
  const samples = [
    {},
    {client: {name: 'Ana', email: 'ana@example.com'}, starts: '2026-12-31', rate: 12.5, currency: 'EUR', remote: false},
    {client: {name: '', email: 'nope', site: 'example'}, starts: '2026-02-30', signed: '2026-01-01 10:00', rate: 0.001, hours: 61, notice: 10, currency: 'GBP', ref: 'X', remote: 'yes', tint: 'red', billing: {zip: '1'}},
    {client: {name: 'Bo', email: 'b@x.io'}, starts: '2026-01-01', signed: '2026-01-01T10:00:00+01:00', rate: 99.99, hours: 1, notice: 30, currency: 'USD', ref: 'PO-12', remote: true, tint: '#00aaff', billing: {city: 'Oslo', zip: '01234'}},
  ];
  const q = fromJSONSchema(s2);
  for (const v of samples) assert.deepEqual(errs(toValue(q, fromValue(q, v))), errs(toValue(p, fromValue(p, v))), JSON.stringify(v));
});

test('round trip: fromJSONSchema(toJSONSchema(p)) gives back equivalent fields', () => {
  const p = [
    {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
    {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, default: 1},
    {id: 'tries', label: 'Retries', type: 'number', min: 1, max: 9, step: 1},
    {id: 'gain', label: 'Gain', type: 'number', min: -6, max: 6},
    {id: 'then', label: 'When it stops', type: 'choice', options: [{value: 'pause', label: 'Pause'}, {value: 'next', label: 'Queue the next episode'}]},
    {id: 'title', label: 'Title', type: 'text', maxLength: 12, minLength: 1, pattern: '\\S', description: 'Shown on the lock screen'},
    {id: 'mail', label: 'Email', type: 'text', kind: 'email', optional: true},
    {id: 'tint', label: 'Tint', type: 'color', default: '#3366cc'},
    {id: 'code', label: 'Code', type: 'text', readOnly: true, default: 'A1'},
  ];
  const back = fromJSONSchema(toJSONSchema(p));
  // JSON Schema has no word for a slider: a bounded number with few steps comes back as a range (the same values)
  const numeric = f => (f.type === 'range' || f.type === 'number' ? {...f, type: 'range|number'} : f);
  assert.deepEqual(back.map(({path, ...f}) => numeric(f)), p.map(numeric));
  assert.equal(back[2].type, 'range');
  const samples = [{}, {fade: false, speed: 0.6, tries: 0, gain: 7, then: 'stop', title: ' ', mail: 'x', tint: '#fff'}, {speed: 2.75, tries: 9, gain: -6, then: 'next', title: 'Sleep', mail: 'a@b.co', tint: '#ffffff'}];
  for (const v of samples) assert.deepEqual(Object.keys(toValue(back, v).errors), Object.keys(toValue(p, v).errors), JSON.stringify(v)); // the same fields fail (a range words its reason as a range)
});

test('round trip: toJSONSchema nests fields by path and titles their objects from groups', () => {
  const p = [
    {id: 'a/b', path: ['a', 'b'], label: 'B', type: 'text', groups: [{label: 'A', description: 'The A part'}]},
    {id: 'a/c', path: ['a', 'c'], label: 'C', type: 'toggle', default: false, groups: [{label: 'A'}]},
    {id: 'd/e', path: ['d', 'e'], label: 'E', type: 'text', optional: true, groups: [{label: 'D', optional: true}]},
  ];
  assert.deepEqual(toJSONSchema(p), {type: 'object', additionalProperties: false, required: ['a'], properties: {
    a: {type: 'object', additionalProperties: false, title: 'A', description: 'The A part', required: ['b'], properties: {b: {type: 'string', title: 'B'}, c: {type: 'boolean', title: 'C', default: false}}},
    d: {type: 'object', additionalProperties: false, title: 'D', properties: {e: {type: 'string', title: 'E'}}},
  }});
});

/* ---- values ---- */

test('toValue: typed values by id to one nested value, with reasons by field id', () => {
  const p = fromJSONSchema(CONTRACT);
  const ok = toValue(p, {'client/name': 'Ana', 'client/email': 'ana@example.com', starts: '2026-12-31', rate: 12.5, currency: 'EUR', remote: false, id: 'changed'});
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.value, {client: {name: 'Ana', email: 'ana@example.com'}, starts: '2026-12-31', rate: 12.5, hours: 40, notice: 14, currency: 'EUR', remote: false},
    'defaults fill in; a read-only field is left out; an optional group with no values is left out');
  const bad = toValue(p, {'client/name': '', 'client/email': 'x', starts: '2026-02-30', signed: 'soon', rate: 1.005, hours: 0, notice: 10, ref: 'PO-x', tint: 'blue', 'billing/zip': '12345'});
  assert.deepEqual(errs(bad), {
    'client/name': 'needs a value', 'client/email': 'not an email address', starts: 'not a date such as 2026-12-31',
    signed: 'not a date and time such as 2026-12-31T09:30:00Z', rate: 'use a multiple of 0.01', hours: 'out of range', notice: 'not one of the options',
    ref: 'not in the expected format', tint: 'not a #rrggbb colour', currency: 'needs a value', remote: 'needs a value', 'billing/city': 'needs a value',
  });
  assert.equal(bad.errors['client/name'].id, 'needs a value', 'a reason carries its message id, for the fields driver to translate');
  assert.deepEqual(errs(toValue(fromJSONSchema(obj({n: {type: 'integer'}})), {n: 1.5})), {n: 'enter a whole number'});
  assert.deepEqual(errs(toValue(fromJSONSchema(obj({s: {type: 'string', minLength: 2}})), {s: '😀'})), {s: 'use at least 2 characters'}, 'length in code points');
  assert.deepEqual(toValue(fromJSONSchema(obj({s: {type: 'string', maxLength: 2}})), {s: '😀😀'}).errors, {});
});

test('toValue: form data is text each field parses; empty is missing; an unchecked toggle is false', () => {
  const p = fromJSONSchema(CONTRACT);
  const post = new URLSearchParams([['client/name', 'Ana'], ['client/email', 'ana@example.com'], ['client/site', ''], ['starts', '2026-12-31'], ['rate', '12.50'],
    ['hours', '38'], ['notice', '30'], ['currency', 'USD'], ['tint', '#AABBCC'], ['billing/city', 'Oslo'], ['billing/zip', ''], ['id', 'forged']]);
  const r = toValue(p, post);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.value, {client: {name: 'Ana', email: 'ana@example.com'}, starts: '2026-12-31', rate: 12.5, hours: 38, notice: 30, currency: 'USD', remote: false, tint: '#aabbcc', billing: {city: 'Oslo'}});
  const bad = toValue(p, new URLSearchParams([['rate', 'lots'], ['hours', '2.5'], ['notice', '9'], ['currency', 'GBP'], ['remote', 'true']]));
  assert.deepEqual(Object.fromEntries(['rate', 'hours', 'notice', 'currency'].map(k => [k, String(bad.errors[k])])), {
    rate: 'enter a number of 0 or more', hours: 'enter a whole number', notice: 'not one of the options', currency: 'not one of the options'});
  assert.equal(bad.value.remote, true);
});

test('fromValue: a nested value to values by field id; own properties only', () => {
  const p = fromJSONSchema(JSON.parse('{"type": "object", "properties": {"a": {"type": "object", "properties": {"b": {"type": "string"}, "constructor": {"type": "string"}}}, "__proto__": {"type": "string"}}}'));
  assert.deepEqual(p.map(f => f.id), ['a/b', 'a/constructor', '__proto__']);
  assert.deepEqual(fromValue(p, {a: {b: 'x'}}), {'a/b': 'x', 'a/constructor': undefined, ['__proto__']: undefined});
  const v = toValue(p, JSON.parse('{"__proto__": "p", "a/b": "y"}')).value;
  assert.equal(Object.getPrototypeOf(v), Object.prototype, 'a key named __proto__ is data');
  assert.equal(Object.getOwnPropertyDescriptor(v, '__proto__').value, 'p');
});

test('toValue checks with the same types as ui.prefs and the controls', () => {
  const schema = createSchema(), p = fromJSONSchema(CONTRACT);
  for (const f of p) if (f.default !== undefined) assert.equal(schema.validate(f, f.default), null, f.id);
  assert.equal(String(schema.validate(p.find(f => f.id === 'ref'), 'nope')), 'not in the expected format');
});

/* ---- server-rendered forms ---- */

test('ssr.controls: the same params as a no-script form, named by field id, groups as fieldsets', () => {
  const p = fromJSONSchema(CONTRACT);
  const html = ssr.controls(p, {values: fromValue(p, {client: {name: 'Ana & Bo'}, remote: true}), errors: {'client/email': 'Not an email address'}});
  const tags = name => [...html.matchAll(new RegExp(`<(input|select)[^>]* name="${name.replace(/[/]/g, '\\/')}"[^>]*>`, 'g'))].map(m => m[0]);
  assert.match(tags('client/name')[0], /type="text"/);
  assert.match(tags('client/name')[0], /value="Ana &amp; Bo"/);
  assert.match(tags('client/name')[0], /minlength="1" maxlength="80"/);
  assert.match(tags('client/name')[0], / required/);
  assert.match(tags('client/email')[0], /type="email"[^>]* required[^>]* aria-describedby="client\/email-error" aria-invalid="true"/);
  assert.ok(html.includes('<small class="x3-error" id="client/email-error">Not an email address</small>'));
  assert.match(tags('client/site')[0], /type="url"/);
  assert.doesNotMatch(tags('client/site')[0], / required/);
  assert.match(tags('starts')[0], /type="date"/);
  assert.match(tags('signed')[0], /type="text"/);
  assert.match(tags('rate')[0], /type="number"[^>]* min="0" step="0.01"/);
  assert.match(tags('hours')[0], /value="40" min="1" max="60" step="1"/);
  assert.match(tags('notice')[0], /<select/);
  assert.ok(html.includes('<option value="14" selected>14</option>'));
  assert.ok(html.includes('<option value="" selected></option><option value="EUR">Euro</option>'), 'no value yet: an empty first option');
  assert.match(tags('remote')[0], /type="checkbox" role="switch"[^>]* value="true" checked/);
  assert.ok(html.includes('<small class="x3-hint" id="remote-hint">Work from anywhere</small>'));
  assert.match(tags('tint')[0], /type="color"/);
  assert.match(tags('id')[0], /value="C-1" readonly/);
  assert.doesNotMatch(tags('billing/city')[0], / required/, 'a required field inside an optional group is not required on its own');
  assert.ok(html.includes('<fieldset><legend>Client</legend>'));
  assert.ok(html.includes('<fieldset><legend>Billing</legend>'));
  assert.equal(html.match(/<fieldset>/g).length, html.match(/<\/fieldset>/g).length);
  const client = html.slice(html.indexOf('<legend>Client</legend>'), html.indexOf('</fieldset>'));
  assert.ok(client.includes('name="client/name"') && client.includes('name="client/site"') && !client.includes('name="starts"'), 'a group\'s fields sit inside its fieldset');
  // what a browser posts for that form reads back through toValue
  const post = new URLSearchParams([...html.matchAll(/<input[^>]* name="([^"]+)"[^>]* value="([^"]*)"(?![^>]*type="checkbox")/g)].map(m => [m[1], m[2].replace(/&amp;/g, '&')]));
  assert.equal(toValue(p, post).value.client.name, 'Ana & Bo');
});

test('ssr.controls: nested fieldsets open and close by path; an app type renders with its own ssr()', () => {
  const p = fromJSONSchema(obj({a: {type: 'object', properties: {b: {type: 'object', title: 'B', properties: {c: {type: 'string'}}}, d: {type: 'string'}}}, e: {type: 'string'}}));
  const html = ssr.controls(p, {prefix: 'f-'});
  assert.equal(html.replace(/<div class="x3-field">.*?<\/div>/g, m => `[${m.match(/name="([^"]+)"/)[1]}]`),
    '<fieldset><legend>a</legend><fieldset><legend>B</legend>[a/b/c]</fieldset>[a/d]</fieldset>[e]');
  assert.ok(html.includes('id="f-a/b/c"') && html.includes('for="f-a/b/c"'));
  const types = new Map([['duration', {ssr: (f, c) => `<x-duration name="${c.name}" value="${c.value}"></x-duration>`}]]);
  assert.equal(ssr.controls([{id: 't', label: 'T', type: 'duration', default: 60}], {types}), '<x-duration name="t" value="60"></x-duration>');
  assert.throws(() => ssr.controls([{id: 't', type: 'duration'}]), /field "t" has type "duration", which has no server control/);
});

test('ssr.input: an input in a field, every value escaped', () => {
  assert.equal(ssr.input({name: 'q', label: 'Find "it"', value: '<x>', type: 'search', maxlength: 9, hint: 'h'}),
    '<div class="x3-field"><label for="q">Find &quot;it&quot;</label><input type="search" id="q" name="q" value="&lt;x&gt;" maxlength="9" aria-describedby="q-hint"><small class="x3-hint" id="q-hint">h</small></div>');
});

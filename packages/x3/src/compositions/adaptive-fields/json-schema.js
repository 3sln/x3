// @3sln/x3/adaptive-fields/json-schema: fields and JSON Schema, both ways, and the values in between. A list of fields
// (a command's `params`) as JSON Schema describes a tool to something outside this UI (an agent's tool API); a JSON
// Schema object as fields renders a schema-driven form (preferences, a contract). DOM-free, so a server uses it too.
import {isCell} from '../../internal/cells.js';
import {BUILTIN, read, validate, why, resolved} from '../../core/fields.js';

const num = v => typeof v === 'number' && Number.isFinite(v);
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (obj(o) && Object.hasOwn(o, k) ? o[k] : undefined);
// a key set as data, never as a setter (`__proto__` is a property name like any other)
const put = (o, k, v) => Object.defineProperty(o, k, {value: v, enumerable: true, writable: true, configurable: true});
const esc = k => k.replace(/~/g, '~0').replace(/\//g, '~1');
const unesc = t => t.replace(/~1/g, '/').replace(/~0/g, '~');
const COLOR = '^#[0-9a-f]{6}$';
const KINDS = ['email', 'uri', 'date', 'date-time'];
const multiple = (v, s) => { const q = v / s; return Math.abs(q - Math.round(q)) < 1e-9 * Math.max(1, Math.abs(q)); };
const typeOf = (types, name) => (types?.typeOf ? types.typeOf(name) : types?.get?.(name)) ?? BUILTIN[name];
const pathOf = f => f.path ?? [f.id];

/**
 * `params` (a list of fields) as a JSON Schema object, for tools outside this UI (an agent's tool API takes
 * `{type: 'object', properties, required}`). Built-in types map themselves; another type maps with its own
 * `jsonSchema(field)`, found through `types` (the fields driver, or a Map of type definitions), else a TypeError
 * names the field. Cells are read now, except `default`, which is included only when it is a constant. A field is
 * `required` when it has no default and is not marked `optional` (a missing value runs with the default). A field
 * with a `path` (from `fromJSONSchema`) sits in nested objects, titled by its `groups`.
 */
export function toJSONSchema(params = [], types = null) {
  const node = () => ({type: 'object', properties: {}, additionalProperties: false});
  const need = (o, k) => { if (!(o.required ??= []).includes(k)) o.required.push(k); };
  const root = node();
  for (const f of params) {
    const label = read(f.label), description = read(f.description), p = {}, path = pathOf(f);
    if (f.type === 'toggle') p.type = 'boolean';
    else if (f.type === 'choice') {
      const opts = read(f.options) ?? [], kinds = new Set(opts.map(o => typeof o.value));
      if (kinds.size === 1 && ['string', 'number', 'boolean'].includes([...kinds][0])) p.type = [...kinds][0];
      if (!f.search) p.oneOf = opts.map(o => ({const: o.value, title: String(read(o.label) ?? o.value)})); // a searched set is open-ended
    } else if (f.type === 'range' || f.type === 'number') {
      const lo = read(f.min), hi = read(f.max), st = num(f.step) && f.step > 0 ? f.step : 0;
      const on = st && (!num(lo) || multiple(lo, st)); // JSON Schema's multipleOf counts from 0, a step from min: kept only where they agree
      p.type = on && Number.isInteger(st) ? 'integer' : 'number';
      if (num(lo)) p.minimum = lo;
      if (num(hi)) p.maximum = hi;
      if (on && st !== 1) p.multipleOf = st;
    } else if (f.type === 'text') {
      p.type = 'string';
      if (f.minLength != null) p.minLength = f.minLength;
      if (f.maxLength != null) p.maxLength = f.maxLength;
      if (f.kind) p.format = f.kind;
      if (f.pattern != null) p.pattern = f.pattern;
    } else if (f.type === 'color') { p.type = 'string'; p.pattern = COLOR; }
    else {
      const mine = (types?.typeOf ? types.typeOf(f.type) : types?.get?.(f.type))?.jsonSchema;
      if (typeof mine !== 'function') throw new TypeError(`toJSONSchema: field ${JSON.stringify(f.id)} has type ${JSON.stringify(f.type)}, which has no JSON Schema mapping (give the type a jsonSchema(field))`);
      Object.assign(p, mine(f));
    }
    if (label != null) p.title = String(label);
    if (description != null) p.description = String(description);
    if (f.readOnly) p.readOnly = true;
    let o = root;
    path.slice(0, -1).forEach((k, i) => {
      const g = f.groups?.[i] ?? {}, gl = read(g.label), gd = read(g.description);
      if (!Object.hasOwn(o.properties, k)) put(o.properties, k, Object.assign(node(), gl != null && {title: String(gl)}, gd != null && {description: String(gd)}));
      if (!g.optional) need(o, k);
      o = o.properties[k];
    });
    if (f.default !== undefined && !isCell(f.default)) p.default = f.default;
    else if (f.default === undefined && !f.optional) need(o, path.at(-1));
    put(o.properties, path.at(-1), p);
  }
  return root;
}

// Keywords by what they apply to. ANNOTATIONS change nothing a form shows or checks, and are ignored, as is any `x-`
// extension and `additionalProperties` (a form produces only the declared properties). Anything else is a TypeError.
const ANNOTATIONS = ['$schema', '$id', '$comment', 'examples', 'deprecated', 'writeOnly', '$defs', 'definitions'];
const COMMON = ['type', 'title', 'description', 'default', 'readOnly', ...ANNOTATIONS];
const KEYS = {
  boolean: [],
  choice: ['enum', 'oneOf'],
  number: ['minimum', 'maximum', 'multipleOf'],
  integer: ['minimum', 'maximum', 'multipleOf', 'exclusiveMinimum', 'exclusiveMaximum'],
  string: ['minLength', 'maxLength', 'pattern', 'format'],
  object: ['properties', 'required', 'additionalProperties'],
};
/** The most steps a bounded number may have and still be a range (a slider); more is a number field. */
const RANGE_STEPS = 100;

/**
 * A JSON Schema object as `params`: one field per property, nested objects flattened into fields with a `path` (the
 * property names from the root), `groups` (each enclosing object's `{label, description?, optional?}`, outermost
 * first) and `group` (the innermost one's label). A field's `id` is its path as a JSON Pointer without the leading
 * slash (`party/address/city`). `$ref`s to this document are followed; anything else that is not supported throws a
 * TypeError naming its JSON Pointer. `types` (the fields driver, or a Map of type definitions): a type with
 * `fromJSONSchema(schema, {pointer})` that returns the field's own keys claims a schema first (the newest type first).
 */
export function fromJSONSchema(schema, {types} = {}) {
  const fail = (at, msg) => { throw new TypeError(`fromJSONSchema: ${JSON.stringify(at)} ${msg}`); };
  const claims = (types?.types ? types.types().map(n => [n, types.typeOf(n)]) : types instanceof Map ? [...types] : []).filter(([, t]) => typeof t?.fromJSONSchema === 'function').reverse();
  const out = [];

  // a node with its `$ref` followed (only `#…` pointers into this document), the pointer it now sits at, and the refs taken
  const deref = (node, at, seen) => {
    if (!obj(node) || node.$ref === undefined) return [node, at, seen];
    const ref = node.$ref, {$ref, ...rest} = node;
    if (typeof ref !== 'string' || !/^#(\/|$)/.test(ref)) fail(`${at}/$ref`, `is ${JSON.stringify(ref)}: only a pointer into this document (#/…) is followed, and nothing is fetched`);
    let to;
    try { to = decodeURIComponent(ref.slice(1)); } catch { fail(`${at}/$ref`, `is not a pointer (${ref})`); }
    if (seen.includes(to)) fail(`${at}/$ref`, 'is circular');
    let t = schema;
    for (const k of to.split('/').slice(1)) t = own(t, unesc(k)) ?? (Array.isArray(t) ? t[k] : undefined);
    if (!obj(t)) fail(`${at}/$ref`, `points at nothing (${ref})`);
    for (const k of Object.keys(rest)) if (!['title', 'description', 'default', 'readOnly', ...ANNOTATIONS].includes(k) && !k.startsWith('x-')) fail(`${at}/${esc(k)}`, 'beside $ref is not supported');
    const [n, nat, s] = deref(t, to, [...seen, to]);
    return [{...n, ...rest}, nat, s];
  };
  const allow = (node, at, kind) => {
    for (const k of Object.keys(node)) if (!COMMON.includes(k) && !KEYS[kind].includes(k) && !k.startsWith('x-')) fail(`${at}/${esc(k)}`, `is not supported${kind === 'choice' ? ' with enum or oneOf' : ` for ${kind === 'object' ? 'an object' : `type ${kind}`}`}`);
  };
  const count = (node, at, k) => { const v = node[k]; if (v !== undefined && !(Number.isInteger(v) && v >= 0)) fail(`${at}/${k}`, 'must be a whole number of 0 or more'); return v; };
  const finite = (node, at, k) => { const v = node[k]; if (v !== undefined && !num(v)) fail(`${at}/${k}`, 'must be a number'); return v; };
  const scalar = (v, t) => (t === 'integer' ? Number.isInteger(v) : t ? typeof v === t : ['string', 'number', 'boolean'].includes(typeof v));

  /** The field's own keys for a scalar node. */
  const leaf = (node, at) => {
    const t = node.type;
    if (Array.isArray(t)) fail(`${at}/type`, 'is a list of types, which is not supported');
    if (node.enum !== undefined || node.oneOf !== undefined) {
      allow(node, at, 'choice');
      if (t !== undefined && !['string', 'number', 'integer', 'boolean'].includes(t)) fail(`${at}/type`, `is ${JSON.stringify(t)}, which is not supported with enum or oneOf`);
      if (node.enum !== undefined && node.oneOf !== undefined) fail(`${at}/oneOf`, 'beside enum is not supported');
      const list = node.enum ?? node.oneOf, k = node.enum ? 'enum' : 'oneOf';
      if (!Array.isArray(list) || !list.length) fail(`${at}/${k}`, 'must be a list of at least one');
      const options = list.map((o, i) => {
        if (k === 'oneOf') {
          if (!obj(o) || !Object.hasOwn(o, 'const')) fail(`${at}/oneOf/${i}`, 'must be {const, title?}: other subschemas are not supported');
          for (const x of Object.keys(o)) if (!['const', 'title', 'description'].includes(x)) fail(`${at}/oneOf/${i}/${esc(x)}`, 'is not supported in a oneOf option');
        }
        const value = k === 'enum' ? o : o.const;
        if (!scalar(value, t)) fail(`${at}/${k}/${i}`, `is not a ${t ?? 'string, number or boolean'}`);
        return {value, label: k === 'oneOf' && o.title != null ? String(o.title) : String(value)};
      });
      if (new Set(options.map(o => o.value)).size < options.length) fail(`${at}/${k}`, 'repeats a value');
      return {type: 'choice', options};
    }
    if (t === undefined) fail(at, 'needs a type');
    if (!KEYS[t] || t === 'object' || t === 'choice') fail(`${at}/type`, `is ${JSON.stringify(t)}, which is not supported`);
    allow(node, at, t);
    if (t === 'boolean') return {type: 'toggle'};
    if (t === 'string') {
      const minLength = count(node, at, 'minLength'), maxLength = count(node, at, 'maxLength'), {format, pattern} = node;
      if (format === 'color' || (pattern === COLOR && format === undefined && minLength === undefined && maxLength === undefined)) {
        if (pattern !== undefined && pattern !== COLOR) fail(`${at}/pattern`, 'is not supported with format color');
        if (minLength !== undefined || maxLength !== undefined) fail(`${at}/${minLength !== undefined ? 'minLength' : 'maxLength'}`, 'is not supported with format color');
        return {type: 'color'};
      }
      if (format !== undefined && !KINDS.includes(format)) fail(`${at}/format`, `is ${JSON.stringify(format)}, which is not supported (supported: ${[...KINDS, 'color'].join(', ')}; or a type of the app's that claims it)`);
      if (pattern !== undefined) { try { new RegExp(pattern, 'u'); } catch { fail(`${at}/pattern`, 'is not a regular expression'); } }
      if (minLength > maxLength) fail(`${at}/minLength`, 'is more than maxLength');
      return Object.assign({type: 'text'}, minLength !== undefined && {minLength}, maxLength !== undefined && {maxLength}, format && {kind: format}, pattern !== undefined && {pattern});
    }
    // numbers: a step from multipleOf (1 for an integer), bounds moved onto the steps (the same values), then a
    // range when both bounds are set and there are at most RANGE_STEPS steps between them, else a number field
    let lo = finite(node, at, 'minimum'), hi = finite(node, at, 'maximum'), step = finite(node, at, 'multipleOf');
    if (step !== undefined && !(step > 0)) fail(`${at}/multipleOf`, 'must be more than 0');
    if (t === 'integer') {
      if (step !== undefined && !Number.isInteger(step)) fail(`${at}/multipleOf`, 'must be a whole number for an integer');
      const xlo = finite(node, at, 'exclusiveMinimum'), xhi = finite(node, at, 'exclusiveMaximum');
      if (xlo !== undefined) lo = Math.max(lo ?? -Infinity, Math.floor(xlo) + 1);
      if (xhi !== undefined) hi = Math.min(hi ?? Infinity, Math.ceil(xhi) - 1);
      step ??= 1;
    }
    const snap = (v, up) => { if (!step) return v; const q = up ? Math.ceil(v / step - 1e-9) : Math.floor(v / step + 1e-9); return (Number.isInteger(step) ? q * step : +(q * step).toPrecision(12)) || 0; };
    if (num(lo)) lo = snap(lo, true);
    if (num(hi)) hi = snap(hi, false);
    if (lo > hi) fail(at, 'allows no value: minimum is more than maximum');
    const range = num(lo) && num(hi) && step && (hi - lo) / step <= RANGE_STEPS;
    return Object.assign({type: range ? 'range' : 'number'}, num(lo) && {min: lo}, num(hi) && {max: hi}, step && {step});
  };

  const walk = (raw, at, path, groups, req, seen, inherit) => {
    const [node, nat, s] = deref(raw, at, seen);
    at = nat;
    if (!obj(node)) fail(at, 'is not a schema object');
    const key = path.at(-1), label = node.title != null ? String(node.title) : key;
    if (node.readOnly !== undefined && typeof node.readOnly !== 'boolean') fail(`${at}/readOnly`, 'must be true or false');
    const readOnly = node.readOnly ?? inherit.readOnly, dflt = node.default !== undefined ? node.default : inherit.default;
    let f = null;
    for (const [name, t] of claims) {
      const mine = path.length && t.fromJSONSchema(node, {pointer: at});
      if (mine) { f = {type: name, ...mine}; break; }
    }
    const isObject = node.type === 'object' || (node.type === undefined && node.properties !== undefined && node.enum === undefined && node.oneOf === undefined);
    if (!f && (isObject || !path.length)) {
      if (!isObject) fail(at, 'must be an object schema (type: object)');
      allow(node, at, 'object');
      const props = node.properties ?? {}, need = node.required ?? [];
      if (!obj(props)) fail(`${at}/properties`, 'must be an object');
      if (!Array.isArray(need)) fail(`${at}/required`, 'must be a list');
      need.forEach((k, i) => { if (typeof k !== 'string' || !Object.hasOwn(props, k)) fail(`${at}/required/${i}`, 'names no property in properties'); });
      if (dflt !== undefined && !obj(dflt)) fail(`${at}/default`, 'must be an object');
      const g = path.length ? [...groups, Object.assign({label}, node.description != null && {description: String(node.description)}, !req && {optional: true})] : groups;
      for (const [k, child] of Object.entries(props)) walk(child, `${at}/properties/${esc(k)}`, [...path, k], g, need.includes(k), s, {readOnly, default: own(dflt, k)});
      return;
    }
    f ??= leaf(node, at);
    f = Object.assign({id: path.map(esc).join('/'), label, ...f, path}, groups.length && {group: groups.at(-1).label, groups},
      node.description != null && {description: String(node.description)}, !req && dflt === undefined && {optional: true}, readOnly && {readOnly: true});
    if (dflt !== undefined) {
      const r = validate(typeOf(types, f.type), f, dflt);
      if (r) fail(`${at}/default`, `is ${JSON.stringify(dflt)}, which is ${r}`);
      f.default = dflt;
    }
    out.push(f);
  };
  walk(schema, '', [], [], true, [], {});
  return out;
}

/**
 * Per-field values to one value: `values` is an object of typed values by field id (what the controls' cells hold), or
 * form data (`FormData`, `URLSearchParams`), whose text each field parses (an unchecked toggle is false). A missing or
 * empty value takes the field's default. Returns `{value, errors}`: the nested value (each field at its `path`) and,
 * by field id, why a value is missing or invalid (a reason the fields driver's `message` translates). A `readOnly`
 * field is left out. An optional group is left out when none of its fields has a value; a required field in it is
 * then not asked for.
 */
export function toValue(params, values = {}, {types} = {}) {
  const form = typeof values?.getAll === 'function', got = new Map(), errors = {}, value = {};
  for (const f of params) {
    if (f.readOnly) continue;
    const t = typeOf(types, f.type), r = resolved(f);
    let v = form ? values.get(f.id) : own(values, f.id);
    if (form) {
      if (f.type === 'toggle') v = v != null;
      else if (typeof v !== 'string' || v === '') v = undefined;
      else {
        const text = v;
        try { v = t?.parse ? t.parse(text, r) : text; } catch { v = undefined; }
        if (v === undefined) { errors[f.id] = validate(t, r, text) || why('Not a valid value'); continue; }
      }
    }
    if (v == null || (v === '' && f.type !== 'choice')) v = read(f.default);
    if (v === undefined) continue;
    const bad = validate(t, r, v);
    if (bad) errors[f.id] = bad; else got.set(f, v);
  }
  const under = (f, pre) => pre.every((k, i) => pathOf(f)[i] === k);
  const present = pre => [...got.keys()].some(f => under(f, pre));
  const live = f => pathOf(f).slice(0, -1).every((_, i) => !f.groups?.[i]?.optional || present(pathOf(f).slice(0, i + 1)));
  for (const f of params) {
    if (f.readOnly || !live(f)) continue;
    const path = pathOf(f);
    let o = value;
    for (const k of path.slice(0, -1)) o = own(o, k) ?? put(o, k, {})[k];
    if (got.has(f)) put(o, path.at(-1), got.get(f));
    else if (!f.optional && !errors[f.id]) errors[f.id] = why('needs a value');
  }
  return {value, errors};
}

/** One value to per-field values: `{[field id]: the value at the field's path}` (undefined where it has none). */
export const fromValue = (params, value) => Object.fromEntries(params.map(f => [f.id, pathOf(f).reduce(own, value)]));

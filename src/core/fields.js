// The field schema the registries share (preferences, command params, binding args): the types' rules, DOM-free.
// A type is `{validate?(value, field) -> null | reason, format?(value, field) -> text, parse?(text, field) -> value |
// undefined}`; the adaptive fields (`@3sln/x3/adaptive-fields`) add each type's controls and register app types here
// (`fl.type(name, def)`), so `ui.prefs` validates with them.
//
//   field = {id, label, type, default?, optional?, readOnly?, description?, hint?, options?, search?, min?, max?, step?, format?, control?}
//
// A number or range with a `step` takes only `min` (else 0) plus whole steps. Text takes `minLength`, `maxLength` (in
// code points), `pattern` (a regular expression it must contain a match of, as in JSON Schema) and `kind` ('email', 'uri',
// 'date' as YYYY-MM-DD, 'date-time' as RFC 3339). `readOnly`: shown, never edited.
//
// `optional`: the field keeps its default unless someone changes it (asked under "More options", never as a step).
// A choice's `search(text, {signal}) -> options | Promise<options>` finds options in a set too large to list (any
// value it returns is valid); `options` are then the known ones, for labels.
//
// `hint` is what a typed step says under its field while it is empty of results ("Name your deck").
// `label`, `description`, `hint`, `options`, `min`, `max` and `default` may be cells (the Cell protocol). `resolved(field)`
// reads `min` and `max` now, for code that needs numbers.
import {isCell, ready} from '../internal/cells.js';

/** A cell's value, or a plain value; undefined while a cell has none or throws. */
export const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };

const num = v => typeof v === 'number' && Number.isFinite(v);
const same = (a, b) => Object.is(a, b) || String(a) === String(b);
const optionsOf = f => read(f.options) ?? [];
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
// A built-in reason: the English text, carrying its message id (scope x3.pick), params and singular form, so the
// adaptive fields show it translated.
export const why = (id, p, one) => Object.assign(new String(p ? (p.count === 1 ? one : id).replace(/\{#?(\w*)\}/g, (_, k) => p[k || 'count']) : id), {id, p, one});
const within = (v, f) => !(v < f.min) && !(v > f.max);
const hex = t => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t).trim());
  return m ? `#${(m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1]).toLowerCase()}` : undefined;
};
const number = t => (String(t).trim() ? Number(t) : undefined);
// whole steps from `min` (else 0), within float error
const steps = (v, f) => {
  const q = (v - (num(f.min) ? f.min : 0)) / f.step;
  return !(f.step > 0) || Math.abs(q - Math.round(q)) < 1e-9 * Math.max(1, Math.abs(q)) ? null : f.step === 1 ? why('enter a whole number') : why('use a multiple of {step}', f);
};
// a real calendar day at the start of `v` (YYYY-MM-DD…)
const day = v => { const [y, m, n] = v.slice(0, 10).split('-').map(Number), t = new Date(Date.UTC(y, m - 1, n)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === n; };
const D = '\\d{4}-\\d\\d-\\d\\d', H = '([01]\\d|2[0-3]):[0-5]\\d';
/** Text kinds (JSON Schema formats): the shape, and the reason text of another shape fails with. */
const KINDS = {
  email: [/^[^\s@]+@[^\s@]+$/, 'not an email address'],
  uri: [/^[a-z][\w+.-]*:\S+$/i, 'not a web address'],
  date: [RegExp(`^${D}$`), 'not a date such as 2026-12-31'],
  'date-time': [RegExp(`^${D}T${H}:([0-5]\\d|60)(\\.\\d+)?(Z|[+-]${H})$`, 'i'), 'not a date and time such as 2026-12-31T09:30:00Z'],
};
const text = (v, f) => {
  const n = [...v].length, k = KINDS[f.kind];
  return f.minLength > n ? why('use at least {#} characters', {count: f.minLength}, 'use at least {#} character')
    : f.maxLength != null && f.maxLength < n ? why('use at most {#} characters', {count: f.maxLength}, 'use at most {#} character')
    : k && !(k[0].test(v) && (f.kind[0] !== 'd' || day(v))) ? why(k[1])
    : f.pattern != null && !RegExp(f.pattern, 'u').test(v) ? why('not in the expected format') : null;
};

/** The built-in types (the adaptive fields add their controls). */
export const BUILTIN = {
  toggle: {
    validate: v => (typeof v === 'boolean' ? null : why('not on or off')),
    parse: t => (/^(1|true|on|yes)$/i.test(t) ? true : /^(0|false|off|no)$/i.test(t) ? false : undefined),
  },
  choice: {
    validate: (v, f) => (f.search || optionsOf(f).some(o => same(o.value, v)) ? null : why('not one of the options')),
    format: (v, f) => String(read(optionsOf(f).find(o => same(o.value, v))?.label) ?? v ?? ''),
    parse: (t, f) => optionsOf(f).find(o => String(o.value) === t || fold(read(o.label)) === fold(t))?.value,
  },
  range: {
    validate: (v, f) => (num(v) && within(v, f) ? steps(v, f) : why('out of range')),
    parse: number,
  },
  number: {
    validate: (v, f) => (num(v) && within(v, f) ? steps(v, f) : why(num(f.min) && num(f.max) ? 'enter a number from {min} to {max}' : num(f.min) ? 'enter a number of {min} or more' : num(f.max) ? 'enter a number of {max} or less' : 'enter a number', f)),
    parse: number,
  },
  text: {
    validate: (v, f) => (typeof v !== 'string' ? why('not text') : text(v, f)),
    parse: t => String(t),
  },
  color: {
    validate: v => (hex(v) === v ? null : why('not a #rrggbb colour')),
    parse: hex,
  },
};

/** `null` when `value` suits `field` (of `type`), else a short reason. */
export function validate(type, field, value) {
  if (value === undefined) return 'no value';
  try { return type?.validate?.(value, field) || null; } catch (e) { return String(e?.message ?? e); }
}

/** A value as text: the field's own `format`, else its type's, else `String(value)`. */
export function format(type, field, value) {
  try { return String(field.format ? field.format(value) : type?.format ? type.format(value, field) : value ?? ''); } catch { return String(value ?? ''); }
}

/** Text to a value of the field's type, or undefined when it does not parse or validate. */
export function parse(type, field, text) {
  let v;
  try { v = type?.parse ? type.parse(String(text), field) : text; } catch { return undefined; }
  return v === undefined || validate(type, field, v) ? undefined : v;
}

const STATE = ['label', 'description', 'hint', 'options', 'min', 'max'];
/** The field with its `min` and `max` read now (a slider over a media position has a cell for `max`). */
export const resolved = f => (isCell(f?.min) || isCell(f?.max) ? {...f, min: read(f.min), max: read(f.max)} : f);

/**
 * Check of a field definition against the registered `types` (a Map). Throws a TypeError naming
 * the field.
 */
export function check(field, types) {
  const at = `@3sln/x3/adaptive-fields: field ${JSON.stringify(field?.id)}`;
  if (!field || typeof field.id !== 'string' || !field.id) throw new TypeError('@3sln/x3/adaptive-fields: a field needs a string id');
  const type = types.get(field.type);
  if (!type) throw new TypeError(`${at}: unknown type ${JSON.stringify(field.type)}`);
  for (const k of STATE) if (typeof field[k] === 'function') throw new TypeError(`${at}: ${k} is a cell or a constant, not a function`);
  if (field.type === 'choice' && !(Array.isArray(field.options) || isCell(field.options) || typeof field.search === 'function')) throw new TypeError(`${at}: a choice needs options or search`);
  if (field.type === 'range' && !((num(field.min) || isCell(field.min)) && (num(field.max) || isCell(field.max)))) throw new TypeError(`${at}: a range needs a numeric min and max`);
  if (field.default !== undefined && !isCell(field.default) && (field.type !== 'choice' || ready(field.options)) && !isCell(field.min) && !isCell(field.max)) {
    const r = validate(type, field, field.default);
    if (r) throw new TypeError(`${at}: default ${JSON.stringify(field.default)} is ${r}`);
  }
  return field;
}

/**
 * A type table over the built-ins: `{types, check(f), validate(f, v), format(f, v), parse(f, text)}`. Each `ui` has
 * one (`schemaOf(ui)`): its registries and its adaptive fields share it.
 */
export function createSchema() {
  const types = new Map(Object.entries(BUILTIN).map(([n, t]) => [n, {...t}]));
  return {
    types,
    check: f => check(f, types),
    validate: (f, v) => validate(types.get(f.type), resolved(f), v),
    format: (f, v) => format(types.get(f.type), f, v),
    parse: (f, text) => parse(types.get(f.type), resolved(f), text),
  };
}

const schemas = new WeakMap();
/** `ui`'s type table. */
export const schemaOf = ui => schemas.get(ui) ?? schemas.set(ui, createSchema()).get(ui);

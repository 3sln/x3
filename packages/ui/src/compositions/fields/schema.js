// The field schema shared by settings, command params and binding-record args. DOM-free, so the rules run
// under Node: built-in types (validate, format, parse), the presentation fallbacks and the default resolver.
//
//   field = {id, label, type, default?, description?, options?, min?, max?, step?, format?, control?}
//   type  = {validate?(value, field) -> null | reason, format?(value, field) -> text, parse?(text, field) -> value | undefined,
//            controls: {[presentation]: control}}
//
// `label`, `description` and `options` may be cells (the Cell protocol); `format` and `control` are functions.
import {DEV} from '#dev';
import {isCell, ready} from '../../cell/index.js';

export const PRESENTATIONS = ['inline', 'panel', 'step', 'strip', 'drag', 'hint'];

/** What to try, in order, when a field's type has no control for a presentation. `step` never falls back to an element. */
export const FALLBACK = {drag: ['strip', 'panel', 'step'], strip: ['panel', 'step'], hint: ['step', 'panel'], step: [], panel: ['inline'], inline: ['panel']};

/** A cell's value, or a plain value; undefined while a cell has none or throws. */
export const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };

const num = v => typeof v === 'number' && Number.isFinite(v);
const same = (a, b) => Object.is(a, b) || String(a) === String(b);
const optionsOf = f => read(f.options) ?? [];
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const within = (v, f) => !(v < f.min) && !(v > f.max);
const hex = t => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t).trim());
  return m ? `#${(m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1]).toLowerCase()}` : undefined;
};

/** The built-in types (their controls are added by the fields driver). */
export const BUILTIN = {
  toggle: {
    validate: v => (typeof v === 'boolean' ? null : 'not on or off'),
    parse: t => (/^(1|true|on|yes)$/i.test(t) ? true : /^(0|false|off|no)$/i.test(t) ? false : undefined),
  },
  choice: {
    validate: (v, f) => (optionsOf(f).some(o => same(o.value, v)) ? null : 'not one of the options'),
    format: (v, f) => String(read(optionsOf(f).find(o => same(o.value, v))?.label) ?? v ?? ''),
    parse: (t, f) => optionsOf(f).find(o => String(o.value) === t || fold(read(o.label)) === fold(t))?.value,
  },
  range: {
    validate: (v, f) => (num(v) && within(v, f) ? null : 'out of range'),
    parse: t => (String(t).trim() ? Number(t) : undefined),
  },
  number: {
    validate: (v, f) => (num(v) && within(v, f) ? null : 'not a number in range'),
    parse: t => (String(t).trim() ? Number(t) : undefined),
  },
  text: {
    validate: (v, f) => (typeof v !== 'string' ? 'not text' : f.maxLength != null && v.length > f.maxLength ? 'too long' : null),
    parse: t => String(t),
  },
  color: {
    validate: v => (hex(v) === v ? null : 'not a #rrggbb colour'),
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

const STATE = ['label', 'description', 'options'];
/**
 * Development check of a field definition against the registered `types` (a Map). Throws a TypeError naming
 * the field. Production builds skip it.
 */
export function check(field, types) {
  if (!DEV) return field;
  const at = `@3sln/ui/fields: field ${JSON.stringify(field?.id)}`;
  if (!field || typeof field.id !== 'string' || !field.id) throw new TypeError('@3sln/ui/fields: a field needs a string id');
  const type = types.get(field.type);
  if (!type) throw new TypeError(`${at}: unknown type ${JSON.stringify(field.type)} (known: ${[...types.keys()].join(', ')})`);
  for (const k of STATE) if (typeof field[k] === 'function') throw new TypeError(`${at}: ${k} is a cell or a constant, not a function`);
  if (field.type === 'choice' && !(Array.isArray(field.options) || isCell(field.options))) throw new TypeError(`${at}: a choice needs options [{value, label}] (or a cell of them)`);
  if (field.type === 'range' && !(num(field.min) && num(field.max))) throw new TypeError(`${at}: a range needs a numeric min and max`);
  if (field.default !== undefined && !isCell(field.default) && (field.type !== 'choice' || ready(field.options))) {
    const why = validate(type, field, field.default);
    if (why) throw new TypeError(`${at}: default ${JSON.stringify(field.default)} is ${why}`);
  }
  return field;
}

/**
 * The default presentation rule: `{surface, input}` -> presentation. A touch drag gets `drag`; the nook gets `hint`
 * from the keyboard and `strip` from a tap; a list row `inline`; the palette and search a `step`; anything else `panel`.
 */
export function defaultRule({surface, input}) {
  if (input === 'touch-drag') return 'drag';
  if (surface === 'nook') return input === 'keyboard' ? 'hint' : input === 'touch-tap' ? 'strip' : 'panel';
  return {row: 'inline', palette: 'step', search: 'step'}[surface] ?? 'panel';
}

/**
 * A command's binding-record `args` as a field: a choice's option value, or a range's relative step `{by}`
 * edited as a number. The same `{type, options, min, max, step}` names the keymap editor uses.
 */
export function argsField(state) {
  if (state?.kind === 'choice') return {id: state.name, label: state.label, type: 'choice', options: state.options};
  if (state?.kind === 'range') return {id: state.name, label: state.label, type: 'number', step: state.step ?? 1};
  return null;
}

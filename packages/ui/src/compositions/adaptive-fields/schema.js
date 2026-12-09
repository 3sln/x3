// The field schema shared by preferences, command params and binding-record args. DOM-free, so the rules run
// under Node: built-in types (validate, format, parse), the presentation fallbacks and the default resolver.
//
//   field = {id, label, type, default?, description?, options?, min?, max?, step?, format?, control?}
//   type  = {validate?(value, field) -> null | reason, format?(value, field) -> text, parse?(text, field) -> value | undefined,
//            controls: {[presentation]: control}}
//
// `label`, `description`, `options`, `min`, `max` and `default` may be cells (the Cell protocol); `format` and
// `control` are functions. `resolved(field)` reads `min` and `max` now, for code that needs numbers.
import {DEV} from '#dev';
import {isCell, ready} from '../../internal/cells.js';

export const PRESENTATIONS = ['inline', 'panel', 'step', 'strip', 'drag', 'hint'];

/** What to try, in order, when a field's type has no control for a presentation. `step` never falls back to an element. */
export const FALLBACK = {drag: ['strip', 'panel', 'step'], strip: ['panel', 'step'], hint: ['step', 'panel'], step: [], panel: ['inline'], inline: ['panel']};

/** A cell's value, or a plain value; undefined while a cell has none or throws. */
export const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };

const num = v => typeof v === 'number' && Number.isFinite(v);
const same = (a, b) => Object.is(a, b) || String(a) === String(b);
const optionsOf = f => read(f.options) ?? [];
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
// A built-in reason: the English text, carrying its message id (scope x3ui.pick), params and singular form, so the
// fields driver shows it translated.
const why = (id, p, one) => Object.assign(new String(p ? (p.count === 1 ? one : id).replace(/\{#?(\w*)\}/g, (_, k) => p[k || 'count']) : id), {id, p, one});
const within = (v, f) => !(v < f.min) && !(v > f.max);
const hex = t => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t).trim());
  return m ? `#${(m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1]).toLowerCase()}` : undefined;
};

/** The built-in types (their controls are added by the fields driver). */
export const BUILTIN = {
  toggle: {
    validate: v => (typeof v === 'boolean' ? null : why('not on or off')),
    parse: t => (/^(1|true|on|yes)$/i.test(t) ? true : /^(0|false|off|no)$/i.test(t) ? false : undefined),
  },
  choice: {
    validate: (v, f) => (optionsOf(f).some(o => same(o.value, v)) ? null : why('not one of the options')),
    format: (v, f) => String(read(optionsOf(f).find(o => same(o.value, v))?.label) ?? v ?? ''),
    parse: (t, f) => optionsOf(f).find(o => String(o.value) === t || fold(read(o.label)) === fold(t))?.value,
  },
  range: {
    validate: (v, f) => (num(v) && within(v, f) ? null : why('out of range')),
    parse: t => (String(t).trim() ? Number(t) : undefined),
  },
  number: {
    validate: (v, f) => (num(v) && within(v, f) ? null : why(num(f.min) && num(f.max) ? 'enter a number from {min} to {max}' : num(f.min) ? 'enter a number of {min} or more' : num(f.max) ? 'enter a number of {max} or less' : 'enter a number', f)),
    parse: t => (String(t).trim() ? Number(t) : undefined),
  },
  text: {
    validate: (v, f) => (typeof v !== 'string' ? why('not text') : f.maxLength != null && v.length > f.maxLength ? why('use at most {#} characters', {count: f.maxLength}, 'use at most {#} character') : null),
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
/** The widest readout a range can show (its ends and one step in from each), so the readout can reserve its width. */
export const widest = (f, fmt) => [f.min, f.max, f.min + (f.step ?? 1), f.max - (f.step ?? 1)].map(v => fmt(f, v)).reduce((a, b) => (b.length > a.length ? b : a));

export function format(type, field, value) {
  try { return String(field.format ? field.format(value) : type?.format ? type.format(value, field) : value ?? ''); } catch { return String(value ?? ''); }
}

/** Text to a value of the field's type, or undefined when it does not parse or validate. */
export function parse(type, field, text) {
  let v;
  try { v = type?.parse ? type.parse(String(text), field) : text; } catch { return undefined; }
  return v === undefined || validate(type, field, v) ? undefined : v;
}

const STATE = ['label', 'description', 'options', 'min', 'max'];
/** The field with its `min` and `max` read now (a slider over a media position has a cell for `max`). */
export const resolved = f => (isCell(f?.min) || isCell(f?.max) ? {...f, min: read(f.min), max: read(f.max)} : f);
/**
 * Development check of a field definition against the registered `types` (a Map). Throws a TypeError naming
 * the field. Production builds skip it.
 */
export function check(field, types) {
  if (!DEV) return field;
  const at = `@3sln/ui/adaptive-fields: field ${JSON.stringify(field?.id)}`;
  if (!field || typeof field.id !== 'string' || !field.id) throw new TypeError('@3sln/ui/adaptive-fields: a field needs a string id');
  const type = types.get(field.type);
  if (!type) throw new TypeError(`${at}: unknown type ${JSON.stringify(field.type)} (known: ${[...types.keys()].join(', ')})`);
  for (const k of STATE) if (typeof field[k] === 'function') throw new TypeError(`${at}: ${k} is a cell or a constant, not a function`);
  if (field.type === 'choice' && !(Array.isArray(field.options) || isCell(field.options))) throw new TypeError(`${at}: a choice needs options [{value, label}] (or a cell of them)`);
  if (field.type === 'range' && !((num(field.min) || isCell(field.min)) && (num(field.max) || isCell(field.max)))) throw new TypeError(`${at}: a range needs a numeric min and max (or cells of them)`);
  if (field.default !== undefined && !isCell(field.default) && (field.type !== 'choice' || ready(field.options)) && !isCell(field.min) && !isCell(field.max)) {
    const why = validate(type, field, field.default);
    if (why) throw new TypeError(`${at}: default ${JSON.stringify(field.default)} is ${why}`);
  }
  return field;
}

/**
 * The fast paths' tunables, in CSS px, ms and option counts: one object, read live, so tuning is data (the nook
 * lab edits it in place). CONTRIBUTING.md (Nook lab) says what each one does.
 */
export const FAST = {
  // which presentation a nook gesture or key gets (the resolver below)
  stripMax: 5, // a tap: up to this many options replace the strip; more open a pick sheet
  dragMax: 6, // a drag up: up to this many options follow the finger; more open a pick sheet on release
  hintMax: 9, // hold Alt: up to this many options are renumbered 1..n; more open a step
  // arming a drag up from a quick slot
  dwell: 150, // rest this long on a slot before a slide up counts
  lift: 60, // slide this far up from the strip's line to start the drag presentation
  // the drag presentation: selection by travel from where it started, never by what is under the finger
  dead: 14, // travel inside this selects nothing: letting go there cancels
  travel: 36, // upward travel per option
  off: 140, // sideways travel that counts as dragged off (cancel)
  layout: 'column', // 'column' (stacked above, beside the finger) or 'arc' (fanned away from the thumb)
  gap: 72, // the nearest option sits this far above the finger
  offset: 56, // and this far sideways, away from the thumb
  radius: 128, // the arc's radius
  row: 44, // a column option's height
  callout: 76, // the magnified callout sits this far above the finger
  // ranges
  span: 240, // travel across the whole range when it has few steps
  stepPx: 5, // the least travel per step
  accel: 1.15, // > 1: far travel moves faster
  // desktop
  big: 10, // Shift multiplies a range step
};

/**
 * The default presentation rule: `{surface, input, type, count, fields}` -> presentation. A list row gets `inline`;
 * the palette and search a `step` per field; in the nook a list (toggle or choice) or a range gets the input's own
 * fast path (`drag` for a touch drag, `hint` for the keyboard, `strip` for a tap or a click) while its options fit
 * (`dragMax`, `hintMax`, `stripMax`), else a `step`; text, numbers and colours are typed in a `step`; several fields
 * are a `panel`. Anything else gets `panel` (a touch drag elsewhere: `drag`).
 */
export function defaultRule({surface, input, type, count = 0, fields = 1}) {
  if (surface === 'row') return 'inline';
  const steps = surface === 'palette' || surface === 'search';
  if (surface !== 'nook') return fields > 1 ? (steps ? 'step' : 'panel') : input === 'touch-drag' ? 'drag' : steps ? 'step' : 'panel';
  if (fields > 1) return 'panel';
  const list = type === 'toggle' || type === 'choice';
  if (!list && type !== 'range') return 'step';
  const [p, max] = input === 'touch-drag' ? ['drag', FAST.dragMax] : input === 'keyboard' ? ['hint', FAST.hintMax] : ['strip', FAST.stripMax];
  return list && (type === 'toggle' ? 2 : count) > max ? 'step' : p;
}

/**
 * What a surface item asks for, as fields: a command's `params`, or the one field a preference is (the nook's items
 * carry it as `pref`). `[]` for a command that takes nothing.
 */
export function paramsOf(s) {
  if (!s) return [];
  if (s.pref) return [s.pref];
  return s.params ?? [];
}

/**
 * Where a drag presentation's `n` options go, nearest first: above the finger at `{x, y}` and toward `side` (+1
 * right, -1 left: away from the thumb), never under or just below the fingertip. Kept inside `{w, h}` with an
 * 8 px margin; the column moves to the other side when it does not fit, and stays on screen (`shifted`: beside the
 * finger, not above it) when there is no room above.
 */
export function dragSpots(n, {x, y, side = -1, w = 1e4}, c = FAST) {
  const m = 8, half = 56, fit = s => (s > 0 ? x + c.offset + 2 * half < w - m : x - c.offset - 2 * half > m);
  if (!fit(side) && fit(-side)) side = -side;
  const cx = v => Math.max(m + half, Math.min(w - m - half, v));
  if (c.layout === 'arc') {
    const span = Math.min(80, 20 * (n - 1));
    return Array.from({length: n}, (_, k) => {
      const a = (8 + (n > 1 ? (span * k) / (n - 1) : 0)) * Math.PI / 180; // from straight up, toward `side`
      return {x: cx(x + side * (c.offset / 2 + c.radius * Math.sin(a))), y: Math.max(m + c.row / 2, y - c.gap - c.radius * (1 - Math.cos(a)) - k * c.row * 0.35)};
    });
  }
  // rows never closer than 36 px (a pill is ~33 px tall); too little room above: the column is kept on screen, level with
  // the finger and beside it (`shifted`), never overlapped
  const row = Math.max(36, Math.min(c.row, (y - c.gap - m - 18) / Math.max(1, n - 1))), base = Math.max(y - c.gap, m + 18 + row * (n - 1));
  return Object.assign(Array.from({length: n}, (_, k) => ({x: cx(x + side * (c.offset + half)), y: base - row * k})), {shifted: base > y - c.gap});
}

/**
 * The option a drag has reached: upward travel from where it started picks one per `travel` past the `dead`
 * zone; inside the dead zone, below the start or `off` sideways it is -1 (letting go cancels). Past the last
 * option it stays on the last.
 */
export function dragPick(dx, dy, n, c = FAST, from = null) {
  const t = -dy;
  if (Math.abs(t) < c.dead || Math.abs(dx) > c.off || !n || (t < 0 && from === null)) return -1;
  // `from`: the current option, drawn level with the finger: travel moves the pick from it, a row (`c.row` px) per option, so the
  // highlighted option follows the finger and nothing jumps when the drag starts
  if (from !== null) return Math.max(0, Math.min(n - 1, from + Math.sign(t) * (Math.floor((Math.abs(t) - c.dead) / c.row) + 1)));
  return Math.min(n - 1, Math.floor((t - c.dead) / c.travel));
}

/**
 * A range's value after travel `dy` (negative = up = more) from where the drag started at `v0`: the whole range
 * over `span` px (at least `stepPx` per step), accelerating by `accel`, snapped to `step` and clamped. `null`
 * inside the dead zone or dragged off (letting go cancels).
 */
export function rangeAt(dx, dy, {v0, min, max, step = 1}, c = FAST) {
  const t = -dy, a = Math.abs(t) - c.dead;
  if (a < 0 || Math.abs(dx) > c.off) return null;
  const lo = Number.isFinite(min) ? min : v0 - 100 * step, hi = Number.isFinite(max) ? max : v0 + 100 * step;
  const px = Math.max(c.stepPx, c.span / Math.max(1, (hi - lo) / step));
  const n = Math.round(Math.pow(a / px, c.accel)) * Math.sign(t);
  return Math.max(lo, Math.min(hi, lo + Math.round((v0 + n * step - lo) / step) * step));
}

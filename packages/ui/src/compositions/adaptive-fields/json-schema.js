// @3sln/ui/adaptive-fields/json-schema: a list of fields (a command's `params`) as JSON Schema, so the same schema
// our controls render can describe a tool to something outside this UI (an agent's tool API). DOM-free.
import {isCell} from '../../internal/cells.js';
import {read} from './schema.js';

const num = v => typeof v === 'number' && Number.isFinite(v);

/**
 * `params` (a list of fields) as a JSON Schema object, for tools outside this UI (an agent's tool API takes
 * `{type: 'object', properties, required}`). Built-in types map themselves; another type maps with its own
 * `jsonSchema(field)`, found through `types` (the fields driver, or a Map of type definitions), else a TypeError
 * names the field. Cells are read now, except `default`, which is included only when it is a constant. A field is
 * `required` when it has no default and is not marked `optional` (a missing value runs with the default).
 */
export function toJSONSchema(params = [], types = null) {
  const properties = {}, required = [];
  for (const f of params) {
    const label = read(f.label), description = read(f.description), p = {};
    if (f.type === 'toggle') p.type = 'boolean';
    else if (f.type === 'choice') {
      const opts = read(f.options) ?? [], kinds = new Set(opts.map(o => typeof o.value));
      if (kinds.size === 1 && ['string', 'number', 'boolean'].includes([...kinds][0])) p.type = [...kinds][0];
      if (!f.search) p.oneOf = opts.map(o => ({const: o.value, title: String(read(o.label) ?? o.value)})); // a searched set is open-ended
    } else if (f.type === 'range' || f.type === 'number') {
      const lo = read(f.min), hi = read(f.max);
      p.type = 'number';
      if (num(lo)) p.minimum = lo;
      if (num(hi)) p.maximum = hi;
      if (f.type === 'range' && num(f.step)) p.multipleOf = f.step;
    } else if (f.type === 'text') { p.type = 'string'; if (f.maxLength != null) p.maxLength = f.maxLength; }
    else if (f.type === 'color') { p.type = 'string'; p.pattern = '^#[0-9a-f]{6}$'; }
    else {
      const own = (types?.typeOf ? types.typeOf(f.type) : types?.get?.(f.type))?.jsonSchema;
      if (typeof own !== 'function') throw new TypeError(`toJSONSchema: field ${JSON.stringify(f.id)} has type ${JSON.stringify(f.type)}, which has no JSON Schema mapping (give the type a jsonSchema(field))`);
      Object.assign(p, own(f));
    }
    if (label != null) p.title = String(label);
    if (description != null) p.description = String(description);
    if (f.default !== undefined && !isCell(f.default)) p.default = f.default;
    else if (f.default === undefined && !f.optional) required.push(f.id);
    properties[f.id] = p;
  }
  return {type: 'object', properties, ...(required.length && {required}), additionalProperties: false};
}

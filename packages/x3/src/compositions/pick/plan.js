// How to ask for a command's params, decided from the shape of its schema, in one place: the palette, app search,
// the nook menu and a shortcut set to ask all render this plan (pick/ask.js). DOM-free.
//
//   plan(params, {ask}) ->
//     {kind: 'run'}                         nothing to ask
//     {kind: 'one', field, search}          one field, asked directly in the surface's own field (`search`: a choice
//                                           with more than PLAN.search options, or a remote `search`: the field filters)
//     {kind: 'steps', fields}               a few choices or toggles: one step each, with Back
//     {kind: 'form', fields, more}          anything else: one compact form, `more` (the optional fields) collapsed
import {read} from '../../core/fields.js';

/** The planner's thresholds: read live, so an app (or a lab) tunes them by setting the object. */
export const PLAN = {
  search: 7, // a choice with more options than this says "Search {field}…"; this many or fewer get digit shortcuts
  steps: 3, // at most this many choices and toggles are asked as steps; more (or any other type) are a form
};

const LIST = new Set(['choice', 'toggle']);
/** A choice too long to read through (or found by a remote `search`): the field searches it. */
export const long = f => f.type === 'choice' && (!!f.search || (read(f.options) ?? []).length > PLAN.search);

/**
 * The plan for `params` (a command's fields). `ask`: the command's own override, 'steps' or 'form'. A field marked
 * `optional` is left out of steps (it keeps its last or default value) and sits under "More options" in a form.
 */
export function plan(params, {ask} = {}) {
  const all = params ?? [];
  if (!all.length) return {kind: 'run'};
  let fields = all.filter(f => !f.optional), more = all.filter(f => f.optional);
  if (!fields.length) [fields, more] = [all, []]; // only optional fields: ask them all
  if (ask === 'form') return {kind: 'form', fields, more};
  if (fields.length === 1) {
    return {kind: 'one', field: fields[0], search: long(fields[0])};
  }
  return ask === 'steps' || (fields.length <= PLAN.steps && fields.every(f => LIST.has(f.type))) ? {kind: 'steps', fields} : {kind: 'form', fields, more};
}

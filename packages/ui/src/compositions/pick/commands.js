// The commands view of a pick, shared by palette and search so the two cannot drift: how a command's
// state becomes a row, and what accepting that row does (ask its params, then run).
import {chips} from '../../command-system/app-context-flags.js';

/** A command's state as a pick row (the same fields feed `live`, so ticks repaint in place). `commands` is the commands driver. */
export function commandRow(commands, s, extra) {
  return {
    id: s.name, title: s.label, subtitle: s.description, icon: s.icon, disabled: !s.enabled, why: s.unavailable,
    chips: s.enabled ? [...chips(s.when).filter(c => !c.negated).map(c => c.label), ...(s.whenLabel ? [s.whenLabel] : [])] : [],
    kbd: s.display.slice(0, 1), ...extra,
  };
}

/**
 * What accepting command `name` does: a command with `params` asks them in the same field, one step per field,
 * then runs with them; anything else closes the pick and runs (`defer(name)` lets the caller run it once closed,
 * else it runs now). Unavailable or missing: stay. Returns what `onAccept` returns.
 */
export async function runCommand(ui, commands, name, {source = 'palette', defer} = {}) {
  const s = commands.get(name), run = v => { commands.invoke(name, v, {source}); return 'close'; };
  if (!s?.enabled) return 'stay';
  // params: one step per field (the fields driver's `step` control), then run with them all
  if (s.params?.length && commands.fields) return steps(commands, s, {}, 0, run);
  defer ? defer(name) : run();
  return 'close';
}

const last = new Map(); // command name -> the values it last ran with (this page)
/** Ask field `i` of `s.params` as a step (values so far in `values`); after the last, `run(values)`. Last-used values are the starting point. */
export function steps(commands, s, values, i, run) {
  const f = s.params[i];
  if (!f) { last.set(s.name, values); return run(values); }
  const d = f.default, at = last.get(s.name)?.[f.id] ?? (d?.getValue ? d.getValue() : d);
  const st = commands.fields.control(f, {presentation: 'step', surface: 'palette', cell: at, set: v => { values = {...values, [f.id]: v}; }});
  if (!st) return steps(commands, s, {...values, [f.id]: at}, i + 1, run); // nothing to ask: its last or default value
  return {ask: {...st, title: s.params.length > 1 ? `${s.label} · ${st.title}` : st.title, onPick: async (row, meta) => {
    await st.onPick(row, meta);
    return steps(commands, s, values, i + 1, run);
  }}};
}

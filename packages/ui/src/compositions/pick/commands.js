// The commands view of a pick, shared by palette and search so the two cannot drift: how a command's
// state becomes a row, and what accepting that row does (ask its params, then run).
import {chips} from '../../core/flags.js';

/** A command's state (`ui.commands.get(name)`) as a pick row (the same fields feed `live`, so ticks repaint in place). */
export function commandRow(s, extra) {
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
export async function runCommand(ui, name, {source = 'palette', defer} = {}) {
  const commands = ui.commands, s = commands.get(name), run = v => { commands.invoke(name, v, {source}); return 'close'; };
  if (!s?.enabled) return 'stay';
  // params: one step per field (the adaptive fields' `step` control, loaded with the first command that asks), then run with them all
  if (s.params?.length) return steps((await import('../adaptive-fields/index.js')).install(ui), s, {}, 0, run);
  defer ? defer(name) : run();
  return 'close';
}

const last = new Map(); // command name -> the values it last ran with (this page)
/** Ask field `i` of `s.params` as a step with the adaptive fields `fl` (values so far in `values`); after the last, `run(values)`. Last-used values are the starting point. */
export function steps(fl, s, values, i, run) {
  const f = s.params[i];
  if (!f) { last.set(s.name, values); return run(values); }
  const d = f.default, at = last.get(s.name)?.[f.id] ?? (d?.getValue ? d.getValue() : d);
  const st = fl.control(f, {presentation: 'step', surface: 'palette', cell: at, set: v => { values = {...values, [f.id]: v}; }});
  if (!st) return steps(fl, s, {...values, [f.id]: at}, i + 1, run); // nothing to ask: its last or default value
  return {ask: {...st, title: s.params.length > 1 ? `${s.label} · ${st.title}` : st.title, onPick: async (row, meta) => {
    await st.onPick(row, meta);
    return steps(fl, s, values, i + 1, run);
  }}};
}

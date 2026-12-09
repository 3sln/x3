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
 * What accepting command `name` does: a command with `params` asks them the way its plan says (plan.js: in the same
 * field, as steps, or as a form; ask.js and the adaptive fields load with the first command that asks), then runs with
 * them; anything else closes the pick and runs (`defer(name)` lets the caller run it once closed, else it runs now).
 * Unavailable or missing: stay. Returns what `onAccept` returns.
 */
export async function runCommand(ui, name, {source = 'palette', defer} = {}) {
  const commands = ui.commands, s = commands.get(name), run = v => { commands.invoke(name, v, {source}); return 'close'; };
  if (!s?.enabled) return 'stay';
  if (s.params?.length) {
    const [fl, {ask}] = await Promise.all([import('../adaptive-fields/index.js'), import('./ask.js')]);
    return ask(ui, fl.install(ui), s, run);
  }
  defer ? defer(name) : run();
  return 'close';
}

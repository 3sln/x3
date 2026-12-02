// The commands view of a pick, shared by palette and search so the two cannot drift: how a command's
// state becomes a row, and what accepting that row does per kind.
import {choiceStep, rangeStep} from './index.js';
import {chips} from '../../spine/context.js';

/** A command's state as a pick row (the same fields feed `live`, so ticks repaint in place). `commands` is the commands driver. */
export function commandRow(commands, s, extra) {
  const fmt = v => (s.format ? s.format(v) : String(v));
  return {
    id: s.name, title: s.label, subtitle: s.description, icon: s.icon, disabled: !s.enabled, why: s.unavailable,
    state: s.kind === 'toggle' ? (s.checked ? 'on' : 'off') : undefined,
    value: s.kind === 'choice' ? s.options.find(o => String(o.value) === String(s.value))?.label ?? null : s.kind === 'range' && s.value != null ? fmt(s.value) : null,
    chips: s.enabled ? [...chips(s.when).filter(c => !c.negated).map(c => c.label), ...(s.whenLabel ? [s.whenLabel] : [])] : [],
    kbd: s.display.slice(0, 1), ...extra,
  };
}

/**
 * What accepting command `name` does: a toggle flips and stays open; a choice or range asks in the same
 * field; anything else closes the pick and runs (`defer(name)` lets the caller run it once closed, else it
 * runs now). Unavailable or missing: stay. Returns what `onAccept` returns.
 */
export async function runCommand(ui, commands, name, {source = 'palette', defer} = {}) {
  const s = commands.get(name), run = v => { commands.invoke(name, v, {source}); return 'close'; };
  if (!s?.enabled) return 'stay';
  if (s.kind === 'toggle') { await commands.invoke(name, undefined, {source}); return 'stay'; }
  if (s.kind === 'choice') return {ask: choiceStep(ui, {title: s.label, options: s.options, value: s.value, onPick: run})};
  if (s.kind === 'range') return {ask: rangeStep(ui, {title: s.label, value: s.value, min: s.min, max: s.max, step: s.step, bigStep: s.bigStep, format: s.format, onPick: run})};
  defer ? defer(name) : run();
  return 'close';
}

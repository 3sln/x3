// Test helper: the opt-in context, keys and commands drivers for a ui, wired the way an app wires them.
import * as context from '../../src/spine/context.js';
import * as keys from '../../src/spine/keys.js';
import * as commands from '../../src/spine/commands.js';

export function spine(ui) {
  const ctx = context.install(ui);
  const kb = keys.install(ui);
  return {context: ctx, keys: kb, commands: commands.install(ui, {keys: kb, context: ctx})};
}

/** 'a !b' as a when cell: all(ctx.cell('a'), not(ctx.cell('b'))) (the `<x3ui-command when>` grammar). */
export const W = (ctx, text) => context.fromAttribute(ctx, text);

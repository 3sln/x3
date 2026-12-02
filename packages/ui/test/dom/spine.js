// Test helper: the opt-in context, keys and commands drivers for a ui, wired the way an app wires them.
import * as context from '../../src/spine/context.js';
import * as keys from '../../src/spine/keys.js';
import * as commands from '../../src/spine/commands.js';
import * as fieldsDrv from '../../src/compositions/fields/index.js';
import * as settingsDrv from '../../src/compositions/settings/index.js';

export function spine(ui) {
  const ctx = context.install(ui);
  const kb = keys.install(ui);
  const fields = fieldsDrv.install(ui), cmd = commands.install(ui, {keys: kb, context: ctx, fields});
  return {context: ctx, keys: kb, commands: cmd, fields, settings: settingsDrv.install(ui, {fields, commands: cmd})};
}

/** 'a !b' as a when cell: all(ctx.cell('a'), not(ctx.cell('b'))) (the `<x3ui-command when>` grammar). */
export const W = (ctx, text) => context.fromAttribute(ctx, text);

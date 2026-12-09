// Test helper: the opt-in flags, keys and commands drivers for a ui, wired the way an app wires them.
import * as appContextFlags from '../../src/command-system/app-context-flags.js';
import * as keyBindings from '../../src/command-system/key-bindings.js';
import * as commands from '../../src/command-system/commands.js';
import * as fieldsDrv from '../../src/compositions/adaptive-fields/index.js';
import * as preferencesDrv from '../../src/compositions/preferences/index.js';

export function commandSystem(ui) {
  const flags = appContextFlags.install(ui);
  const kb = keyBindings.install(ui);
  const fields = fieldsDrv.install(ui), cmd = commands.install(ui, {bindings: kb, flags, fields});
  return {flags, bindings: kb, commands: cmd, fields, preferences: preferencesDrv.install(ui, {fields, commands: cmd})};
}

/** 'a !b' as a when cell: all(flags.cell('a'), not(flags.cell('b'))) (the `<x3ui-command when>` grammar). */
export const W = (ctx, text) => appContextFlags.fromAttribute(ctx, text);

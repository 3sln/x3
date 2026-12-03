// Test helper: the opt-in flags, keys and commands drivers for a ui, wired the way an app wires them.
import * as uiFlags from '../../src/spine/ui-flags.js';
import * as keys from '../../src/spine/keys.js';
import * as commands from '../../src/spine/commands.js';
import * as fieldsDrv from '../../src/compositions/fields/index.js';
import * as settingsDrv from '../../src/compositions/settings/index.js';

export function spine(ui) {
  const flags = uiFlags.install(ui);
  const kb = keys.install(ui);
  const fields = fieldsDrv.install(ui), cmd = commands.install(ui, {keys: kb, flags, fields});
  return {flags, keys: kb, commands: cmd, fields, settings: settingsDrv.install(ui, {fields, commands: cmd})};
}

/** 'a !b' as a when cell: all(flags.cell('a'), not(flags.cell('b'))) (the `<x3ui-command when>` grammar). */
export const W = (ctx, text) => uiFlags.fromAttribute(ctx, text);

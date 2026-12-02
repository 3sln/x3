import * as context from '@3sln/ui/context';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';
import * as fieldsDrv from '@3sln/ui/fields';
import * as settingsDrv from '@3sln/ui/settings';

// Demo-local helper (not library API): what an app's startup does once, next to install(document).
// The context, keys and commands drivers are opt-in and take each other explicitly; every demo on the
// page gets the same drivers for its document (a second install returns the first driver), plus fields and
// settings (`settings` options, such as stores, for a demo that is its own page).
export function spine(ui, settings = {}) {
  const ctx = context.install(ui);
  const kb = keys.install(ui);
  const fields = fieldsDrv.install(ui), cmd = commands.install(ui, {keys: kb, context: ctx, fields});
  return {context: ctx, keys: kb, commands: cmd, fields, settings: settingsDrv.install(ui, {fields, commands: cmd, ...settings})};
}

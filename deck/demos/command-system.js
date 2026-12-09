import * as appContextFlags from '@3sln/ui/app-context-flags';
import * as keyBindings from '@3sln/ui/key-bindings';
import * as commands from '@3sln/ui/commands';
import * as fieldsDrv from '@3sln/ui/adaptive-fields';
import * as preferencesDrv from '@3sln/ui/preferences';

// Demo-local helper (not library API): what an app's startup does once, next to install(document).
// The flags, key-bindings and commands drivers are opt-in and take each other explicitly; every demo on the
// page gets the same drivers for its document (a second install returns the first driver), plus fields and
// preferences (`preferences` options, such as stores, for a demo that is its own page). Preferences live in two
// scopes: `local` (localStorage, the default) and `session` (in memory: gone on reload).
export function commandSystem(ui, preferences = {}) {
  const flags = appContextFlags.install(ui);
  const kb = keyBindings.install(ui);
  const fields = fieldsDrv.install(ui), cmd = commands.install(ui, {bindings: kb, flags, fields});
  return {flags, bindings: kb, commands: cmd, fields, preferences: preferencesDrv.install(ui, {fields, commands: cmd,
    stores: local => ({local, session: preferencesDrv.memoryStore()}), scope: 'local', ...preferences})};
}

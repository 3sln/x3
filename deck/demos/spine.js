import * as context from '@3sln/ui/context';
import * as keys from '@3sln/ui/keys';
import * as commands from '@3sln/ui/commands';

// Demo-local helper (not library API): what an app's startup does once, next to install(document).
// The context, keys and commands drivers are opt-in and take each other explicitly; every demo on the
// page gets the same three for its document (a second install returns the first driver).
export function spine(ui) {
  const ctx = context.install(ui);
  const kb = keys.install(ui, {context: ctx});
  return {context: ctx, keys: kb, commands: commands.install(ui, {keys: kb, context: ctx})};
}

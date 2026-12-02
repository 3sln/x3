// The core services and elements that plug into install() through the seams (D036).
// install.js calls registerBuiltins() once at module load (not a bare import, so a bundler that
// honours "sideEffects": false still keeps it). Order matters: keys before commands.
import {registerService, registerElements} from './registry.js';
import {keys as sharedKeys, createKeys} from './keys.js';
import {commands as sharedCommands, createCommands, defineCommand} from './commands.js';

let done = false;
export function registerBuiltins() {
  if (done) return;
  done = true;
  registerService('keys', ui => {
    // One registry per window: the shared one for the main window, a fresh one for an iframe's.
    const keys = ui.win === globalThis ? sharedKeys : createKeys({window: ui.win, context: ui.context});
    keys.configure({layers: ui.layers});
    return keys;
  });
  registerService('commands', ui => {
    const commands = ui.win === globalThis ? sharedCommands : createCommands({context: ui.context, keys: ui.keys, doc: ui.doc});
    commands.configure({layers: ui.layers});
    return commands;
  });
  registerElements((ui, win) => { defineCommand({commands: ui.commands, window: win}); });
}

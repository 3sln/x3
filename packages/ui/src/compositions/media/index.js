// @3sln/ui/media: the generic player pieces any audio or video source can share.
//
//   Transport              the contract (cells + verbs, see transport.js); fromMediaElement(el) adapts <audio>/<video>
//   mediaCommands(ui, tr, {commands})  player verbs as commands, with default keys and contexts
//   mediaSession(ui, tr)   the page's single OS media session owner
//   install(ui, {commands})  the driver: {commands(tr, o), session(tr, o), registry, css: {scrubber}, dispose()};
//                          defines <x3ui-media-scrubber>, a slider over a range command of that commands driver
import {single, sheet} from '../../internal/driver.js';
import {makeScrubber, SCRUBBER_CSS} from './scrubber.js';
import {mediaCommands} from './commands.js';
import {mediaSession} from './session.js';

export {fromMediaElement, loaded, snapshot} from './transport.js';
export {mediaCommands, KEYS as MEDIA_KEYS} from './commands.js';
export {mediaSession} from './session.js';

/**
 * The media driver for `ui`. Option: `commands` (the commands driver player verbs and the scrubber use).
 * `commands(tr, o)` and `session(tr, o)` are `mediaCommands` and `mediaSession` bound to it.
 */
export function install(ui, options = {}) {
  return single('media', ui, options, () => ({
    registry: options.commands ?? null,
    commands: (tr, o) => mediaCommands(ui, tr, {commands: options.commands, ...o}),
    session: (tr, o) => mediaSession(ui, tr, o),
    css: {scrubber: sheet(ui, SCRUBBER_CSS)},
    dispose() {},
  }), win => { if (!win.customElements.get('x3ui-media-scrubber')) win.customElements.define('x3ui-media-scrubber', makeScrubber(win)); });
}

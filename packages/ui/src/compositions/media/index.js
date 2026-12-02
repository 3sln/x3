// @3sln/ui/media: the generic player pieces any audio or video source can share.
//
//   Transport              the contract (see transport.js); fromMediaElement(el) adapts <audio>/<video>
//   mediaCommands(ui, tr)  player verbs as commands, with default keys and contexts
//   mediaSession(ui, tr)   the page's single OS media session owner
//   install(ui)            the driver: {commands(tr, o), session(tr, o), css: {scrubber}, dispose()};
//                          defines <x3ui-media-scrubber>, a slider over a range command
import {single, sheet} from '../../internal/driver.js';
import {makeScrubber, SCRUBBER_CSS} from './scrubber.js';
import {mediaCommands} from './commands.js';
import {mediaSession} from './session.js';

export {fromMediaElement, loaded} from './transport.js';
export {mediaCommands, KEYS as MEDIA_KEYS} from './commands.js';
export {mediaSession} from './session.js';

/** The media driver for `ui`. `commands` and `session` are `mediaCommands` and `mediaSession` bound to it. */
export function install(ui, options = {}) {
  return single('media', ui, options, () => ({
    commands: (tr, o) => mediaCommands(ui, tr, o),
    session: (tr, o) => mediaSession(ui, tr, o),
    css: {scrubber: sheet(ui, SCRUBBER_CSS)},
    dispose() {},
  }), win => { if (!win.customElements.get('x3ui-media-scrubber')) win.customElements.define('x3ui-media-scrubber', makeScrubber(win)); });
}

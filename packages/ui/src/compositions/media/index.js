// @3sln/ui/media: the generic player pieces any audio or video source can share.
//
//   Transport              the contract (see transport.js); fromMediaElement(el) adapts <audio>/<video>
//   mediaCommands(ui, tr)  player verbs as commands, with default keys and contexts
//   mediaSession(ui, tr)   the page's single OS media session owner
//   <x3ui-media-scrubber>  a slider over a range command (registered through install()'s seams)
//
// Importing this module registers the element and its sheet; install() never loads it.
import {registerSheet, registerElements} from '../../core/registry.js';
import {makeScrubber, SCRUBBER_CSS} from './scrubber.js';

registerSheet('mediaScrubber', SCRUBBER_CSS);
registerElements((ui, win) => {
  if (!win.customElements.get('x3ui-media-scrubber')) win.customElements.define('x3ui-media-scrubber', makeScrubber(ui, win));
});

export {fromMediaElement, loaded} from './transport.js';
export {mediaCommands, KEYS as MEDIA_KEYS} from './commands.js';
export {mediaSession} from './session.js';

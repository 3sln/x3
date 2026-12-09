// @3sln/ui/player-controls: the generic player pieces any audio or video source can share.
//
//   Transport              the contract (cells + verbs, see transport.js); fromMediaElement(el) adapts <audio>/<video>
//   playerCommands(ui, tr, {commands})  player verbs as commands, with default keys and contexts
//   mediaSession(ui, tr)   the page's single OS media session owner
//   install(ui, {commands})  the driver: {commands(tr, o), session(tr, o), radios(group, o), registry, css: {scrubber}, dispose()};
//                          defines <x3ui-player-scrubber>, a slider over a range command of that commands driver
import {single, sheet} from '../../internal/driver.js';
import {makeScrubber, SCRUBBER_CSS} from './scrubber.js';
import {playerCommands} from './commands.js';
import {mediaSession} from './session.js';

export {fromMediaElement, loaded, snapshot} from './transport.js';
export {playerCommands, KEYS as PLAYER_KEYS, SCOPED_KEYS as PLAYER_SCOPED_KEYS} from './commands.js';
export {mediaSession} from './session.js';

/**
 * A choice command (the speed) as a radio group inside `group`: role=radiogroup, one role=radio button per option with
 * aria-checked and a roving tab stop; arrows (visually: mirrored in RTL), Home and End move and select. Returns an off function.
 * Options: `command` ('player.rate'), `className` ('x3-quiet').
 */
function radios(ui, cmds, group, {command = 'player.rate', className = 'x3-quiet'} = {}) {
  const ac = new AbortController(), on = (type, f) => group.addEventListener(type, f, {signal: ac.signal});
  let key = '', items = [];
  group.setAttribute('role', 'radiogroup');
  const paint = () => {
    const s = cmds.get(command);
    if (!s) return;
    group.setAttribute('aria-label', s.label);
    const opts = s.options ?? [], k = JSON.stringify(opts);
    if (k !== key) {
      key = k;
      items = opts.map(o => Object.assign(group.ownerDocument.createElement('button'), {type: 'button', className, value: o.value, textContent: o.label, dir: 'auto'})); // dir=auto isolates each label: "1.25×" stays in order in RTL
      items.forEach(b => b.setAttribute('role', 'radio'));
      group.replaceChildren(...items);
    }
    const on = items.find(b => String(b.value) === String(s.value)) ?? items[0];
    for (const b of items) { b.setAttribute('aria-checked', String(b === on && s.value != null)); b.tabIndex = b === on ? 0 : -1; if (s.enabled) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }
  };
  const pick = b => { if (cmds.get(command)?.enabled) cmds.invoke(command, b.value, {source: 'control', invoker: b}); };
  on('click', e => { const b = e.target.closest?.('[role=radio]'); if (b) pick(b); });
  on('keydown', e => {
    const i = items.indexOf(e.target), n = items.length;
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const rtl = ui.win.getComputedStyle(group).direction === 'rtl', d = {ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1}[e.key];
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : d ? (i + d + n) % n : -1;
    if (to < 0) return;
    e.preventDefault(); items[to].focus(); pick(items[to]);
  });
  cmds.addEventListener('change', paint); cmds.addEventListener('registry', paint);
  paint();
  return () => { ac.abort(); cmds.removeEventListener('change', paint); cmds.removeEventListener('registry', paint); };
}

/**
 * The player-controls driver for `ui`. Option: `commands` (the commands driver player verbs and the scrubber use).
 * `commands(tr, o)` and `session(tr, o)` are `playerCommands` and `mediaSession` bound to it.
 */
export function install(ui, options = {}) {
  return single('player-controls', ui, options, () => ({
    registry: options.commands ?? null,
    commands: (tr, o) => playerCommands(ui, tr, {commands: options.commands, ...o}),
    session: (tr, o) => mediaSession(ui, tr, o),
    radios: (group, o) => radios(ui, options.commands, group, o),
    css: {scrubber: sheet(ui, SCRUBBER_CSS)},
    dispose() {},
  }), win => { if (!win.customElements.get('x3ui-player-scrubber')) win.customElements.define('x3ui-player-scrubber', makeScrubber(win)); });
}

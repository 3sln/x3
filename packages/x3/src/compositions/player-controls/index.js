// @3sln/x3/player-controls: the generic player pieces any audio or video source can share. They talk to a
// transport; while one is attached (a connected scrubber's, the radios', the session's, or `attach(tr, o)`), its verbs
// are commands in `ui.commands` (commands.js: play, seek, speed, sleep…), so keys, the palette and the nook reach them.
//
//   Transport              the contract (cells + verbs, see transport.js); fromMediaElement(el) adapts <audio>/<video>
//   mediaSession(ui, tr)   the page's single OS media session owner
//   install(ui)            the driver: {attach(tr, o), session(tr, o), radios(group, tr, o), css: {scrubber}, dispose()};
//                          defines <x3-player-scrubber>, a seek slider over `scrubber.transport`
import {single, sheet} from '../../internal/driver.js';
import {makeScrubber, SCRUBBER_CSS} from './scrubber.js';
import {mediaSession} from './session.js';
import {loaded, snapshot, RATES} from './transport.js';
import {playerCommands} from './commands.js';
import {cell} from '../../internal/cells.js';

export {fromMediaElement, loaded, snapshot, RATES} from './transport.js';
export {mediaSession} from './session.js';
export {KEYS, SCOPED_KEYS} from './commands.js';

/**
 * The transport's rate as a radio group inside `group`: role=radiogroup, one role=radio button per rate with
 * aria-checked and a roving tab stop; arrows (visually: mirrored in RTL), Home and End move and select through
 * `transport.setRate`. Disabled until the transport is loaded. Returns an off function.
 * Options: `rates` (RATES), `className` ('x3-quiet'), `label` (the group's name, default "Speed").
 */
function radios(ui, group, tr, {rates = RATES, className = 'x3-quiet', label} = {}) {
  const ac = new AbortController(), on = (type, f) => group.addEventListener(type, f, {signal: ac.signal});
  let items = [], queued = false;
  group.setAttribute('role', 'radiogroup');
  const build = () => {
    group.setAttribute('aria-label', label ?? ui.i18n.text(group, t => t('Speed'), 'x3.player-controls'));
    items = rates.map(r => Object.assign(group.ownerDocument.createElement('button'), {type: 'button', className, value: r, textContent: `${ui.i18n.number(group, r)}×`, dir: 'auto'})); // dir=auto isolates each label: "1.25×" stays in order in RTL
    items.forEach(b => b.setAttribute('role', 'radio'));
    group.replaceChildren(...items);
    paint();
  };
  const paint = () => {
    const s = snapshot(tr), cur = s.rate, enabled = loaded(s);
    const at = items.find((b, i) => rates[i] === cur) ?? items[0];
    for (const b of items) { b.setAttribute('aria-checked', String(b === at && cur != null)); b.tabIndex = b === at ? 0 : -1; if (enabled) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }
  };
  const later = () => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; if (!ac.signal.aborted) paint(); }); } };
  const pick = b => { if (loaded(snapshot(tr))) tr.setRate(rates[items.indexOf(b)]); };
  on('click', e => { const b = e.target.closest?.('[role=radio]'); if (b) pick(b); });
  on('keydown', e => {
    const i = items.indexOf(e.target), n = items.length;
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const rtl = ui.win.getComputedStyle(group).direction === 'rtl', d = {ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1}[e.key];
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : d ? (i + d + n) % n : -1;
    if (to < 0) return;
    e.preventDefault(); items[to].focus(); pick(items[to]);
  });
  const offs = ['rate', 'title', 'duration'].map(k => tr[k]?.onDirty?.(later));
  const unwatch = ui.i18n.watch(group, () => { const f = group.contains(group.ownerDocument.activeElement) ? items.indexOf(group.ownerDocument.activeElement) : -1; build(); items[f]?.focus(); });
  build();
  return () => { ac.abort(); offs.forEach(o => o?.()); unwatch(); };
}

/**
 * The player-controls driver for `ui`. `attach(tr, o)` makes the transport's verbs commands (options as commands.js:
 * `prefix`, `when`, `focused`, `skip`, `rates`, `quick`, `keys`); the scrubber, the radios and the session attach their
 * transport themselves, with the defaults. Attachments of one transport share one registration (an `attach` with
 * options replaces the defaults); the commands go when the last is released. `o.element` is not an option of the
 * registration: the labels follow the language of the latest held attachment's element (else the document's).
 * `session(tr, o)` is `mediaSession` bound to it; `radios(group, tr, o)` the speed. Each returns its release.
 */
export function install(ui) {
  return single('player-controls', ui, {}, () => {
    const held = new Map(); // transport -> {n, off, els: the attachments' elements, at: Cell<the latest>}
    const attach = (tr, {element, ...o} = {}) => {
      let h = held.get(tr), on = true;
      const opts = Object.keys(o).length ? o : undefined, at = () => h.at.setValue(h.els.at(-1) ?? null);
      if (!h) { held.set(tr, h = {n: 0, els: [], at: cell(null)}); h.off = playerCommands(ui, tr, opts, h.at); }
      else if (opts) { h.off(); h.off = playerCommands(ui, tr, opts, h.at); }
      h.n++;
      if (element) { h.els.push(element); at(); }
      return () => {
        if (!on) return;
        on = false;
        if (element) { h.els.splice(h.els.lastIndexOf(element), 1); at(); }
        if (!--h.n) { h.off(); held.delete(tr); }
      };
    };
    const both = (a, b) => () => { a(); b(); };
    return {
      attach,
      session: (tr, o) => both(mediaSession(ui, tr, o), attach(tr)),
      radios: (group, tr, o) => both(radios(ui, group, tr, o), attach(tr, {element: group})),
      css: {scrubber: sheet(ui, SCRUBBER_CSS)},
      dispose() { for (const h of held.values()) h.off(); held.clear(); },
    };
  }, win => { if (!win.customElements.get('x3-player-scrubber')) win.customElements.define('x3-player-scrubber', makeScrubber(win)); });
}

// playerCommands(ui, transport, options) -> dispose: the player verbs as commands in `ui.commands` (the driver's
// `attach` registers them for every attached transport), so every surface (buttons through bind(), the palette,
// the nook strip, the keyboard) shares one availability rule and one set of keys. Commands hold no
// state: a label follows the transport (Play/Pause), and a verb that takes a value has a param whose
// default is the transport's current one (seek starts at the position), so the palette or the nook starts there.
// It does NOT touch the OS media session: that is mediaSession(), one owner per page.
//
// Verbs: toggle, back, forward (one step each way), backBig, forwardBig, seek ({time}: a range), rate ({rate}: a
// choice), plus sleep ({sleep}: a choice), next and prev when the transport supports them. Options:
//   prefix  'player'            command names are `${prefix}.toggle`, ...
//   when    flags terms       e.g. 'player.visible': every verb needs it (a verb is also disabled until loaded)
//   focused Cell<boolean>       true while focus is inside the player (flags.track(el, 'player') -> flags.cell('player.focused')):
//                               the keys that would otherwise take the page's scrolling (Space, the arrows) work only then;
//                               without it they stay unbound and the page keeps them
//   skip    [10, 30]            seconds for one step (back, forward) and the big step (Shift)
//   rates   [0.8, 1, 1.25, 1.5, 2]
//   quick   {toggle: 99, seek: 85}   nook-strip priorities by verb (the rest stay out of the strip)
//   keys    false | {toggle: [...]}  disable default keys, or override per verb
// `at` is a Cell<Element> (the driver's: the element the transport is attached for): labels and formats follow its
// language, so a player inside `lang="de"` says "Abspielen" in an English page. Without one, the document's.
import {derive} from '../../internal/cells.js';
import {loaded, RATES} from './transport.js';

/** Keys that work wherever the player is the active one. */
export const KEYS = {
  toggle: ['K', 'MediaPlayPause'], back: ['J'], forward: ['L'], backBig: ['Shift+J'], forwardBig: ['Shift+L'],
  next: ['MediaTrackNext', 'Shift+N'], prev: ['MediaTrackPrevious', 'Shift+P'],
};
/** Keys the page uses to scroll: bound only while focus is inside the player (the `focused` option). */
export const SCOPED_KEYS = {
  toggle: ['Space'], back: ['ArrowLeft'], forward: ['ArrowRight'], backBig: ['Shift+ArrowLeft'], forwardBig: ['Shift+ArrowRight'],
};
const SLEEP = ['off', '15', '30', 'chapter'];

export function playerCommands(ui, tr, {prefix = 'player', when, focused, skip = [10, 30], rates = RATES, quick, keys = {}} = {}, at) {
  const root = () => at?.getValue() ?? ui.doc.documentElement;
  // `text(tr => tr('Play'))` in the media scope as a cell, read at `root()`: re-read after every i18n refresh and move
  const T = f => {
    const c = ui.i18n.cell(null, f);
    return {...c, onDirty(fn) { const a = c.onDirty(fn), b = at?.onDirty(fn); return () => { a(); b?.(); }; }, getValue: () => ui.i18n.text(root(), f, 'x3.player-controls')};
  };
  // a value that follows the locale (number formats): a text cell's notifications with our own read
  const local = read => ({...T(''), getValue: read});
  const back = n => T(t => t('Back {#} seconds', {count: n}).singular('Back {#} second'));
  const fwd = n => T(t => t('Forward {#} seconds', {count: n}).singular('Forward {#} second'));
  const isLoaded = derive([tr.title, tr.duration], (title, duration) => loaded({title, duration}));
  // `loaded` is a disabled reason, not part of `when`: the app's when-terms keep their specificity and labels,
  // and a dimmed verb says why ("Nothing is loaded") instead of the generic refusal.
  const common = {
    group: T(t => t('Now playing')),
    disabled: derive([isLoaded, T(t => t('Nothing is loaded'))], (on, why) => !on && why),
    ...(when != null && {when}),
  };
  const skipBy = d => (tr.skipBy ? tr.skipBy(d) : tr.seek(Math.max(0, tr.position.getValue() + d)));
  const defs = [
    {verb: 'toggle', priority: 99, label: derive([tr.playing, T(t => t('Pause')), T(t => t('Play'))], (p, pause, play) => (p ? pause : play)),
      icon: derive([tr.playing], p => (p ? 'pause' : 'play')), run: () => (tr.playing.getValue() ? tr.pause() : tr.play())},
    {verb: 'back', priority: 95, label: back(skip[0]), icon: 'replay', repeat: true, run: () => skipBy(-skip[0])},
    {verb: 'forward', priority: 90, label: fwd(skip[0]), icon: 'forward-skip', repeat: true, run: () => skipBy(skip[0])},
    {verb: 'backBig', priority: 60, label: back(skip[1]), icon: 'replay', repeat: true, run: () => skipBy(-skip[1])},
    {verb: 'forwardBig', priority: 59, label: fwd(skip[1]), icon: 'forward-skip', repeat: true, run: () => skipBy(skip[1])},
    {verb: 'seek', priority: 85, label: T(t => t('Seek')), icon: 'waveform', run: p => tr.seek(p.time),
      params: [{id: 'time', type: 'range', label: T(t => t('Seek')), min: 0, max: tr.duration, step: skip[0], bigStep: skip[1],
        format: (s, el) => ui.i18n.duration(el ?? root(), s), default: tr.position}]},
    {verb: 'rate', priority: 80, label: T(t => t('Speed')), icon: 'speed', run: p => tr.setRate(Number(p.rate)),
      params: [{id: 'rate', type: 'choice', label: T(t => t('Speed')), default: tr.rate,
        options: local(() => rates.map(r => ({value: r, label: `${ui.i18n.number(root(), r)}×`})))}]},
  ];
  if (tr.setSleep) {
    const label = v => ui.i18n.text(root(), t => (v === 'off' ? t('Off') : v === 'chapter' ? t('End of chapter') : t('{#} minutes', {count: +v}).singular('{#} minute')), 'x3.player-controls');
    defs.push({verb: 'sleep', priority: 61, label: T(t => t('Sleep timer')), icon: 'timer', run: p => tr.setSleep(p.sleep),
      params: [{id: 'sleep', type: 'choice', label: T(t => t('Sleep timer')), default: derive([tr.sleep], s => s ?? 'off'),
        options: local(() => SLEEP.map(value => ({value, label: label(value)})))}]});
  }
  if (tr.next) defs.push({verb: 'next', priority: 40, label: T(t => t('Next chapter')), icon: 'skip-forward', run: () => tr.next()});
  if (tr.prev) defs.push({verb: 'prev', priority: 39, label: T(t => t('Previous chapter')), icon: 'skip-back', run: () => tr.prev()});

  return ui.commands.register(defs.map(({verb, ...d}) => ({
    ...common, ...d, name: `${prefix}.${verb}`,
    keys: keys === false ? [] : keys[verb] ?? [...(KEYS[verb] ?? []), ...(focused && SCOPED_KEYS[verb] ? [{keys: SCOPED_KEYS[verb], when: focused}] : [])],
    quick: quick?.[verb] ?? false,
  })));
}

// Nook's own options as preferences in `ui.prefs` (group "Nook", ids `nook.*`),
// and the `nook.slots` field type: which commands fill the quick slots, in what order (null: the app's `quick`).
import {cell, derive} from '../../internal/cells.js';
import {prefItems} from './model.js';
import {SPOTS, NAMES} from './position.js';

/** Every nook preference and what it is until the person (or the frame's attributes) say otherwise. */
export const DEFAULTS = {enabled: false, portrait: 'auto', landscape: 'auto', handle: 'small', sensitivity: 'normal', haptics: true, holdHints: undefined, hinted: false, toured: false, quick: null, view: 'list'};

/**
 * Define nook's preferences for the nook driver: returns `{defs: {key: def}, dispose()}`. Touch-only options
 * (the hold time, vibration) and the keyboard-only one (hints while holding a key) are defined only where
 * they apply; `defs` holds them all. While the frame lets people turn the nook off, nook registers a `nook.toggle` command
 * that flips `nook.enabled` (so it can have a shortcut). The handle (`nook.handle`: small, large or hidden) is
 * the person's alone: the app does not choose it.
 */
export function nookPreferences(ui, {fields: fl, keymap}) {
  const {win, mq, prefs: preferences, commands} = ui;
  const C = s => ui.i18n.cell(ui.doc.documentElement, t => t(s), 'x3.nook');
  const touch = mq('(any-pointer:coarse)'), touchOnly = touch && !mq('(any-pointer:fine)');
  const opts = list => derive(list.map(([, l]) => C(l)), (...labels) => list.map(([value], i) => ({value, label: labels[i]})));
  const blocked = {portrait: cell(''), landscape: cell('')}; // the spots the app blocks, space separated (the frame sets them)
  // the choices list the spots the person can pick: the frame's blocked ones are left out (as in the Move nook flow)
  const spots = o => derive([blocked[o], C('Automatic'), ...SPOTS[o].map(p => C(NAMES[p]))], (b, auto, ...labels) =>
    [{value: 'auto', label: auto}, ...SPOTS[o].map((p, i) => ({value: p, label: labels[i]})).filter(x => !b.split(' ').includes(x.value))]);
  const group = C('Nook'), optional = cell(false); // whether the app lets people turn the nook off (the frame sets it)
  const onByDefault = cell(DEFAULTS.enabled); // `nook.enabled`'s default: true while the frame says `default="on"` or `always` (the frame sets it)
  // what can fill a quick slot: the commands and the preferences that ask for the nook (`quick`)
  const items = () => [...commands.list({all: true}), ...prefItems(preferences, g => commands.groupInfo(g)?.icon)];
  const offType = fl.type('nook.slots', slotsType(ui, items, [commands, preferences]));
  // the handle's description says how to open the nook without one, with the menu's keys as they are bound now
  const keys = cell(''), rekey = () => keys.setValue(commands.get('nook.menu')?.display?.[0] ?? '');
  for (const [t, type] of [[ui.bindings, 'change'], [commands, 'registry']]) t.addEventListener(type, rekey);
  rekey();
  const howTo = derive([keys, ui.i18n.cell(ui.doc.documentElement, t => (keys.getValue()
    ? t('A small dot, a large round button, or none. With none, open the nook with {keys}, or press and hold near where it sits.', {keys: keys.getValue()})
    : t('A small dot, a large round button, or none. With none, press and hold near where it sits to open the nook.')), 'x3.nook')], (k, s) => s);
  const list = [
    {id: 'enabled', type: 'toggle', label: C('Minimal interface (the nook)'), description: C('One launcher at the edge of the screen in place of the navigation and the page actions'), when: optional}, // `nook.toggle` (below) flips it, only while the app lets people turn the nook off
    {id: 'portrait', type: 'choice', label: C('Position, portrait'), description: C('Where the nook sits while the screen is taller than wide'), options: spots('portrait')},
    {id: 'landscape', type: 'choice', label: C('Position, landscape'), description: C('Where the nook sits while the screen is wider than tall'), options: spots('landscape')},
    {id: 'handle', type: 'choice', label: C('Handle'), description: howTo, options: opts([['small', 'Small'], ['large', 'Large'], ['hidden', 'Hidden']])},
    {id: 'view', type: 'choice', label: C('Menu layout'), description: C('The nook menu as a list with every name, or as a grid of icons'), options: opts([['list', 'List'], ['grid', 'Grid']])},
    {id: 'quick', type: 'nook.slots', label: C('Quick items')},
    {id: 'sensitivity', touch: true, type: 'choice', label: C('Hold time'), description: C('How long to press and hold near the nook before your quick items open'),
      options: opts([['quick', 'Short'], ['normal', 'Normal'], ['gentle', 'Long']])},
    {id: 'haptics', touch: true, type: 'toggle', label: C('Vibration')},
    {id: 'holdHints', keys: true, type: 'toggle', label: C('Hints while holding a key'), default: keymap?.configure().holdHints !== false},
    {id: 'hinted', type: 'toggle', label: 'hinted', listed: false},
    {id: 'toured', type: 'toggle', label: 'toured', listed: false}, // the nook tour was finished, skipped or declined (nook/tutorial.js)
  ];
  const defs = {}, now = [], on = derive([preferences.cell('nook.enabled')], v => v !== false); // while the nook is off, its own options are hidden
  for (const {touch: t, keys: k, ...d} of list) {
    defs[d.id] = {group, default: d.id === 'enabled' ? onByDefault : DEFAULTS[d.id], ...(d.id === 'enabled' ? {} : {when: on}), ...d, id: `nook.${d.id}`};
    // touch-only options where there is a touch screen (the touch layer adds them when attached elsewhere)
    if (t ? touch && (d.id !== 'haptics' || 'vibrate' in win.navigator) : !k || (keymap && !touchOnly)) now.push(defs[d.id]);
  }
  const off = preferences.define(now);
  // turning the nook on or off is a command (and so a shortcut to bind) only where the nook can be turned off
  // its label says what it does now; no description (the preference's "One launcher…" would contradict "Turn the nook off");
  // "classic navigation" (the app's own menus while the nook is off) finds it, in the page's language
  let reg = null;
  const sync = (again = false) => {
    if (again && reg) { reg(); reg = null; }
    if (optional.getValue() && !reg) {
      const on = preferences.cell('nook.enabled');
      reg = commands.register({name: 'nook.toggle', group, icon: 'nook', overLayers: true, aliases: [ui.i18n.text(ui.doc.documentElement, t => t('Classic navigation'), 'x3.nook')],
        label: derive([on, C('Turn the nook off'), C('Turn the nook on')], (v, off, back) => (v === false ? back : off)),
        run: () => preferences.set('nook.enabled', on.getValue() === false)});
    } else if (!optional.getValue() && reg) { reg(); reg = null; }
  };
  const offOptional = optional.onDirty(() => sync()), unwatch = ui.i18n.watch(ui.doc.documentElement, () => sync(true));
  sync();
  return {defs, optional, onByDefault, blocked, dispose() { offOptional(); unwatch(); reg?.(); off(); offType(); for (const [t, type] of [[ui.bindings, 'change'], [commands, 'registry']]) t.removeEventListener(type, rekey); }};
}

const list = v => Array.isArray(v) && v.every(n => typeof n === 'string');

/** The quick-items type (the lists are per context: see model.js): a reorderable list editor (slots.js, lazy). */
function slotsType(ui, items, sources) {
  const control = (f, {cell, set, signal}) => {
    const box = ui.doc.createElement('div'), T = (s, v) => ui.i18n.text(box, t => t(s, v), 'x3.nook');
    box.className = 'x3nk-slots';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', String(f.label?.getValue?.() ?? f.label));
    import('./slots.js').then(m => { if (!signal?.aborted) { const off = m.slots(ui, box, {cell, set, items, sources, T}); signal?.addEventListener('abort', off, {once: true}); } });
    return box;
  };
  return {
    validate: v => (v === null || list(v) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(list)) ? null : 'a list of command names, or one list per context'),
    format: v => (v ? [].concat(Array.isArray(v) ? [v] : Object.values(v)).map(l => l.join(', ')).join(' | ') : ''),
    controls: {panel: control, inline: control},
  };
}

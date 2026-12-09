// Nook's own options as preferences in `ui.prefs` (group "Nook", ids `nook.*`),
// and the `nook.slots` field type: which commands fill the quick slots, in what order (null: the app's `quick`).
import {cell, derive} from '../../internal/cells.js';
import {quickSlots, isOwn, quickContext, orderFor, prefItems} from './model.js';
import {SPOTS, NAMES} from './position.js';
import {focusTo} from '../../core/focus.js';

/** Every nook preference and what it is until the person (or the frame's attributes) say otherwise. */
export const DEFAULTS = {enabled: true, portrait: 'auto', landscape: 'auto', handle: 'minimal', sensitivity: 'normal', haptics: true, holdHints: undefined, hinted: false, toured: false, quick: null, view: 'list'};

/**
 * Define nook's preferences for the nook driver: returns `{defs: {key: def}, dispose()}`. Touch-only options
 * (swipe sensitivity, vibration) and the keyboard-only one (hints while holding a key) are defined only where
 * they apply; `defs` holds them all. While the frame lets people turn the nook off, nook registers a `nook.toggle` command
 * that flips `nook.enabled` (so it can have a shortcut). `handle` is the app's default handle (`nook.handle`): the person may always
 * change it (a larger target is theirs to choose).
 */
export function nookPreferences(ui, {fields: fl, keymap, handle = DEFAULTS.handle}) {
  const {win, mq, prefs: preferences, commands} = ui;
  const C = s => ui.i18n.cell(ui.doc.documentElement, t => t(s), 'x3.nook');
  const touch = mq('(any-pointer:coarse)'), touchOnly = touch && !mq('(any-pointer:fine)');
  const opts = list => derive(list.map(([, l]) => C(l)), (...labels) => list.map(([value], i) => ({value, label: labels[i]})));
  const blocked = {portrait: cell(''), landscape: cell('')}; // the spots the app blocks, space separated (the frame sets them)
  // the choices list the spots the person can pick: the frame's blocked ones are left out (as in the Move nook flow)
  const spots = o => derive([blocked[o], C('Automatic'), ...SPOTS[o].map(p => C(NAMES[p]))], (b, auto, ...labels) =>
    [{value: 'auto', label: auto}, ...SPOTS[o].map((p, i) => ({value: p, label: labels[i]})).filter(x => !b.split(' ').includes(x.value))]);
  const group = C('Nook'), optional = cell(false); // whether the app lets people turn the nook off (the frame sets it)
  // what can fill a quick slot: the commands and the preferences that ask for the nook (`quick`)
  const items = () => [...commands.list({all: true}), ...prefItems(preferences, g => commands.groupInfo(g)?.icon)];
  const offType = fl.type('nook.slots', slotsType(ui, items, [commands, preferences]));
  const list = [
    {id: 'enabled', type: 'toggle', label: group, description: C('Show the nook, a small handle at the edge of the screen'), when: optional}, // `nook.toggle` (below) flips it, only while the app lets people turn the nook off
    {id: 'portrait', type: 'choice', label: C('Position, portrait'), description: C('Where the nook sits while the screen is taller than wide'), options: spots('portrait')},
    {id: 'landscape', type: 'choice', label: C('Position, landscape'), description: C('Where the nook sits while the screen is wider than tall'), options: spots('landscape')},
    {id: 'handle', type: 'choice', default: handle, label: C('Handle'), description: C('A thin sliver at the edge of the screen, or a larger round button'), options: opts([['minimal', 'Minimal'], ['standard', 'Standard']])},
    {id: 'view', type: 'choice', label: C('Menu layout'), description: C('The nook menu as a list with every name, or as a grid of icons'), options: opts([['list', 'List'], ['grid', 'Grid']])},
    {id: 'quick', type: 'nook.slots', label: C('Quick items')},
    {id: 'sensitivity', touch: true, type: 'choice', label: C('Swipe sensitivity'), description: C('How far a swipe travels before it counts'),
      options: opts([['gentle', 'Gentle'], ['normal', 'Normal'], ['quick', 'Quick']])},
    {id: 'haptics', touch: true, type: 'toggle', label: C('Vibration')},
    {id: 'holdHints', keys: true, type: 'toggle', label: C('Hints while holding a key'), default: keymap?.configure().holdHints !== false},
    {id: 'hinted', type: 'toggle', label: 'hinted', listed: false},
    {id: 'toured', type: 'toggle', label: 'toured', listed: false}, // the nook tour was finished, skipped or declined (nook/tutorial.js)
  ];
  const defs = {}, now = [];
  for (const {touch: t, keys: k, ...d} of list) {
    defs[d.id] = {group, default: DEFAULTS[d.id], ...d, id: `nook.${d.id}`};
    // touch-only options where there is a touch screen (the touch layer adds them when attached elsewhere)
    if (t ? touch && (d.id !== 'haptics' || 'vibrate' in win.navigator) : !k || (keymap && !touchOnly)) now.push(defs[d.id]);
  }
  const off = preferences.define(now);
  // turning the nook on or off is a command (and so a shortcut to bind) only where the nook can be turned off
  let reg = null;
  const sync = () => {
    if (optional.getValue() && !reg) {
      const on = preferences.cell('nook.enabled');
      reg = commands.register({name: 'nook.toggle', group, icon: 'nook', overLayers: true, description: defs.enabled.description,
        label: derive([on, C('Turn the nook off'), C('Turn the nook on')], (v, off, back) => (v === false ? back : off)),
        run: () => preferences.set('nook.enabled', on.getValue() === false)});
    } else if (!optional.getValue() && reg) { reg(); reg = null; }
  };
  const offOptional = optional.onDirty(sync);
  sync();
  return {defs, optional, blocked, dispose() { offOptional(); reg?.(); off(); offType(); }};
}

const list = v => Array.isArray(v) && v.every(n => typeof n === 'string');

/** The quick-items type (the lists are per context: see model.js): a list editor (move up, move down, remove, add, back to automatic). */
function slotsType(ui, items, sources) {
  const control = (f, {cell, set, signal}) => {
    const doc = ui.doc, box = doc.createElement('div'), T = (s, v) => ui.i18n.text(box, t => t(s, v), 'x3.nook');
    const h = (tag, props = {}, ...kids) => { const el = Object.assign(doc.createElement(tag), props); el.append(...kids); return el; };
    box.className = 'x3nk-slots';
    box.setAttribute('role', 'group');
    let again = null; // [name, action]: focus returns to that button after the repaint
    const paint = () => {
      const all = items(), by = new Map(all.map(s => [s.name, s])), cur = cell.getValue();
      const ctx = quickContext(all), mine = orderFor(cur, ctx);
      const names = (mine ?? quickSlots(all).map(s => s.name)).filter(n => by.has(n));
      const save = (next, focus) => {
        again = focus;
        const o = {...(Array.isArray(cur) ? {'*': cur} : cur)};
        if (next) o[ctx] = next; else delete o[ctx];
        set(Object.keys(o).length ? o : null);
      };
      const btn = (key, label, run, name, act) => {
        const b = h('button', {type: 'button', className: 'x3-quiet', title: label}, h('x3-icon'));
        b.firstChild.setAttribute('key', key);
        b.setAttribute('aria-label', label);
        b.dataset.f = `${name}|${act}`;
        b.addEventListener('click', run);
        return b;
      };
      const lis = names.map((n, i) => {
        const s = by.get(n), move = d => { const x = [...names]; x.splice(i, 1); x.splice(i + d, 0, n); save(x, [n, d < 0 ? 'up' : 'down']); };
        const icon = h('x3-icon');
        icon.setAttribute('key', s.icon);
        return h('li', {}, icon, h('span', {}, s.label),
          i > 0 ? btn('chevron-up', T('Move {name} up', {name: s.label}), () => move(-1), n, 'up') : '',
          i < names.length - 1 ? btn('chevron-down', T('Move {name} down', {name: s.label}), () => move(1), n, 'down') : '',
          btn('close', T('Remove {name}', {name: s.label}), () => save(names.filter(x => x !== n), [names[i + 1] ?? names[i - 1], 'remove']), n, 'remove'));
      });
      const free = all.filter(s => s.listed && s.label && s.icon && !isOwn(s) && !names.includes(s.name));
      const add = h('select', {}, h('option', {value: ''}, T('Add a quick item…')), ...free.map(s => h('option', {value: s.name}, s.label)));
      add.setAttribute('aria-label', T('Add a quick item…'));
      add.addEventListener('change', () => add.value && save([...names, add.value], ['', 'add']));
      box.setAttribute('aria-label', String(f.label?.getValue?.() ?? f.label));
      const at = box.getRootNode().activeElement, held = box.contains(at) ? (at.dataset.f?.split('|') ?? ['', 'add']) : null;
      box.replaceChildren(h('p', {}, T(mine ? 'Your order' : 'Automatic: the app’s choice')), h('ol', {}, ...lis), free.length ? add : '',
        mine ? h('button', {type: 'button', className: 'x3-secondary', onclick: () => save(null, ['', 'auto'])}, T('Automatic')) : '');
      if (again ?? held) { // a repaint keeps keyboard focus on the same item
        const [n, act] = again ?? held;
        again = null;
        focusTo(box.querySelector(`[data-f="${ui.win.CSS.escape(`${n}|${act}`)}"]`) ?? box.querySelector(act === 'add' ? 'select' : `[data-f^="${ui.win.CSS.escape(`${n}|`)}"]`) ?? box.querySelector('button,select'));
      }
    };
    paint();
    const off = cell.onDirty(paint);
    for (const t of sources) t.addEventListener('registry', paint);
    signal?.addEventListener('abort', () => { off(); for (const t of sources) t.removeEventListener('registry', paint); }, {once: true});
    return box;
  };
  return {
    validate: v => (v === null || list(v) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(list)) ? null : 'a list of command names, or one list per context'),
    format: v => (v ? [].concat(Array.isArray(v) ? [v] : Object.values(v)).map(l => l.join(', ')).join(' | ') : ''),
    controls: {panel: control, inline: control},
  };
}

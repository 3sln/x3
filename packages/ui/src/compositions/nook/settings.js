// Nook's own options as settings, in the settings driver nook is installed with (group "Nook", ids `nook.*`),
// and the `nook.slots` field type: which commands fill the quick slots, in what order (null: the app's `quick`).
import {derive} from '../../internal/cells.js';
import {quickSlots, isOwn} from './model.js';
import {shared} from './frame.js';

/** Every nook preference and what it is until the person (or the frame's attributes) say otherwise. */
export const DEFAULTS = {enabled: false, hand: 'right', handle: 'auto', sensitivity: 'normal', haptics: true, holdHints: undefined, hinted: false, quick: null};

/**
 * Define nook's settings for the nook driver: returns `{defs: {key: def}, dispose()}`. Touch-only options
 * (swipe sensitivity, vibration) and the keyboard-only one (hints while holding a key) are defined only where
 * they apply; `defs` holds them all. `nook.enabled` and `nook.sensitivity` are commands too (when settings has the commands driver).
 */
export function nookSettings(ui, {settings, commands, keymap}) {
  const fl = settings.fields, win = ui.win, mq = q => !!win.matchMedia?.(q).matches;
  const C = s => ui.i18n.cell(ui.doc.documentElement, t => t(s), 'x3ui.nook');
  const touch = mq('(any-pointer:coarse)'), touchOnly = touch && !mq('(any-pointer:fine)');
  const opts = (list, keep) => derive([...list.map(([, l]) => C(l)), ...(keep ? [docked] : [])], (...labels) => list.map(([value], i) => ({value, label: labels[i]})).filter(keep ?? Boolean));
  // "In the bar" is offered only while a frame of this ui has a dock on offer
  const S = shared(ui), docked = {
    onDirty: fn => { S.addEventListener('change', fn); return () => S.removeEventListener('change', fn); },
    getValue: () => [...S.docks].some(d => d.offered), hasValue: () => true,
  };
  const group = C('Nook');
  const offType = fl.type('nook.slots', slotsType(ui, commands));
  const list = [
    {id: 'enabled', type: 'toggle', label: group, description: C('Show the nook instead of the full toolbar'), command: {icon: 'nook', overLayers: true}},
    {id: 'hand', type: 'choice', label: C('Side'), options: opts([['left', 'Left'], ['right', 'Right']])},
    {id: 'handle', type: 'choice', label: C('Button'), options: opts([['auto', 'Auto'], ['docked', 'In the bar'], ['floating', 'Floating']], o => o.value !== 'docked' || docked.getValue())},
    {id: 'quick', type: 'nook.slots', label: C('Quick items')},
    {id: 'sensitivity', touch: true, type: 'choice', label: C('Swipe sensitivity'), description: C('How far a swipe travels before it counts'),
      options: opts([['gentle', 'Gentle'], ['normal', 'Normal'], ['quick', 'Quick']]), command: {overLayers: true}},
    {id: 'haptics', touch: true, type: 'toggle', label: C('Vibration')},
    {id: 'holdHints', keys: true, type: 'toggle', label: C('Hints while holding a key'), default: keymap?.configure().holdHints !== false},
    {id: 'hinted', type: 'toggle', label: 'hinted', listed: false},
  ];
  const defs = {}, now = [];
  for (const {touch: t, keys: k, ...d} of list) {
    defs[d.id] = {group, command: false, default: DEFAULTS[d.id], ...d, id: `nook.${d.id}`};
    // touch-only options where there is a touch screen (the touch layer adds them when attached elsewhere)
    if (t ? touch && (d.id !== 'haptics' || 'vibrate' in win.navigator) : !k || (keymap && !touchOnly)) now.push(defs[d.id]);
  }
  const off = settings.define(now);
  return {defs, dispose() { off(); offType(); }};
}

/** The quick-items type: a list editor (move up, move down, remove, add, back to automatic). */
function slotsType(ui, commands) {
  const control = (f, {cell, set, signal}) => {
    const doc = ui.doc, box = doc.createElement('div'), T = (s, v) => ui.i18n.text(box, t => t(s, v), 'x3ui.nook');
    const h = (tag, props = {}, ...kids) => { const el = Object.assign(doc.createElement(tag), props); el.append(...kids); return el; };
    box.className = 'x3nk-slots';
    box.setAttribute('role', 'group');
    let again = null; // [name, action]: focus returns to that button after the repaint
    const paint = () => {
      const all = commands.list({all: true}), by = new Map(all.map(s => [s.name, s])), cur = cell.getValue();
      const names = (cur ?? quickSlots(all).map(s => s.name)).filter(n => by.has(n));
      const save = (next, focus) => { again = focus; set(next); };
      const btn = (key, label, run, name, act) => {
        const b = h('button', {type: 'button', className: 'x3-quiet', title: label}, h('x3ui-icon'));
        b.firstChild.setAttribute('key', key);
        b.setAttribute('aria-label', label);
        b.dataset.f = `${name}|${act}`;
        b.addEventListener('click', run);
        return b;
      };
      const items = names.map((n, i) => {
        const s = by.get(n), move = d => { const x = [...names]; x.splice(i, 1); x.splice(i + d, 0, n); save(x, [n, d < 0 ? 'up' : 'down']); };
        const icon = h('x3ui-icon');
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
      box.replaceChildren(h('p', {}, T(cur ? 'Your order' : 'Automatic: the app’s choice')), h('ol', {}, ...items), free.length ? add : '',
        cur ? h('button', {type: 'button', className: 'x3-secondary', onclick: () => save(null, ['', 'auto'])}, T('Automatic')) : '');
      if (again ?? held) { // a repaint keeps keyboard focus on the same item
        const [n, act] = again ?? held;
        again = null;
        (box.querySelector(`[data-f="${ui.win.CSS.escape(`${n}|${act}`)}"]`) ?? box.querySelector(act === 'add' ? 'select' : `[data-f^="${ui.win.CSS.escape(`${n}|`)}"]`) ?? box.querySelector('button,select'))?.focus();
      }
    };
    paint();
    const off = cell.onDirty(paint);
    commands.addEventListener('registry', paint);
    signal?.addEventListener('abort', () => { off(); commands.removeEventListener('registry', paint); }, {once: true});
    return box;
  };
  return {
    validate: v => (v === null || (Array.isArray(v) && v.every(n => typeof n === 'string')) ? null : 'a list of command names'),
    format: v => (v ? v.join(', ') : ''),
    controls: {panel: control, inline: control},
  };
}

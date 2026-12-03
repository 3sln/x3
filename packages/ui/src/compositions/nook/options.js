// Nook's own menu (lazy): what belongs to the nook, never to the app, and the app cannot add to it.
// Guide, keyboard shortcuts (the keymap editor, only when nook has the keymap driver, the app has bindings
// and there is a keyboard-class pointer), quick items, side, button mode, swipe sensitivity and vibration
// (touch), hold-key hints (keyboard), off, and reset for this app. Each preference is a `nook.*` setting; the
// guide itself is guide.js.
import {fillMenu} from '../../core/menu.js';
import {sheet} from '../../internal/driver.js';

// The check of an "on" row: the base sheet's icon-gutter rule has the higher specificity in a menu whose rows have icons
const OPTIONS_CSS = 'x3ui-menu>[role=menuitemcheckbox][aria-checked=true]::before,x3ui-menu>[role=menuitemradio][aria-checked=true]::before,x3ui-menu>[aria-checked=true]::before{content:"\\2713"/""}';

export function open(nook, view, {ui, at, from}) {
  const T = s => nook.t(s), mq = q => !!ui.win.matchMedia?.(q).matches;
  const touchOnly = mq('(any-pointer:coarse)') && !mq('(any-pointer:fine)');
  const km = nook.drivers.keymap, keys = km && !touchOnly && km.keys.list().length > 0;
  if (view === 'quick-items') {
    // the quick-items setting's own control: the same one the app's settings screen shows
    const s = nook.settings, f = s.field('nook.quick');
    return dialog(ui, T('Quick items'), (p, signal) => p.replaceWith(s.fields.control(f, {cell: s.cell(f.id), set: v => s.set(f.id, v), surface: 'panel', signal})));
  }
  if (view === 'keys') return keys ? dialog(ui, T('Keyboard shortcuts'), p => {
    // quick.N rows only for the slots that hold an item now (an empty slot's Alt+N does nothing)
    const ed = ui.doc.createElement('x3ui-keymap-editor'), n = /^quick\.(\d)$/;
    ed.filter = e => !n.test(e.id) || +n.exec(e.id)[1] <= nook.quick().length;
    p.replaceWith(ed);
  }) : null;

  const p = nook.prefs, dock = nook.docks.some(d => d.offered);
  const pick = (key, list) => list.filter(Boolean).map(([v, label]) => ({label, checked: p[key] === v, run: () => nook.setPref({[key]: v})}));
  const flip = (key, label, on) => ({label: T(label), checked: on, run: () => nook.setPref({[key]: !on})});
  const touch = mq('(any-pointer:coarse)');
  const menu = ui.doc.createElement('x3ui-menu');
  menu.setAttribute('aria-label', T('Nook options'));
  // the rows are light-DOM children in the nook's own shadow root: they need the reset and base sheets there
  const sheets = nook.root.adoptedStyleSheets, need = [ui.css.norm, ui.css.base, sheet(ui, OPTIONS_CSS)].filter(s => s && !sheets.includes(s));
  if (need.length) nook.root.adoptedStyleSheets = [...need, ...sheets];
  nook.root.append(menu);
  fillMenu(menu, [
    {group: T('Nook · for this app')},
    {label: T('Guide'), icon: 'info', run: () => nook.open('guide')},
    keys && {label: T('Keyboard shortcuts'), icon: 'keyboard', run: () => nook.open('keys')},
    {label: T('Quick items'), icon: 'star', run: () => nook.open('quick-items')},
    '-',
    {label: T('Side'), items: pick('hand', [['left', T('Left')], ['right', T('Right')]])},
    {label: T('Button'), items: pick('handle', [['auto', T('Auto')], dock && ['docked', T('In the bar')], ['floating', T('Floating')]])},
    touch && {label: T('Swipe sensitivity'), items: pick('sensitivity', [['gentle', T('Gentle')], ['normal', T('Normal')], ['quick', T('Quick')]])},
    touch && 'vibrate' in ui.win.navigator && flip('haptics', 'Vibration', p.haptics),
    km && !touchOnly && flip('holdHints', 'Hints while holding a key', p.holdHints ?? km.configure().holdHints),
    {label: T('Turn the nook off'), run: () => nook.setPref({enabled: false})},
    '-',
    {label: T('Reset nook for this app'), async run() {
      if (await ui.confirm({title: T('Reset nook for this app?'), body: T('Every nook setting for this app goes back to its default.'), confirm: T('Reset'), danger: true})) nook.reset();
    }},
  ].filter(Boolean));
  menu.addEventListener('x3ui-close', () => menu.remove());
  menu.setAttribute('placement', at ? 'bottom-start' : 'top-start');
  menu.show(at ?? from);
  return {get isOpen() { return menu.open; }, close: () => menu.hide()};
}

/** A small labelled dialog (inside the top modal if one is open) with a body and a close button. */
function dialog(ui, title, fill) {
  const doc = ui.doc, d = doc.createElement('dialog'), h = doc.createElement('h2'), p = doc.createElement('p'), f = doc.createElement('form');
  h.id = `x3nook-${Math.random().toString(36).slice(2)}`;
  h.textContent = title;
  d.setAttribute('aria-labelledby', h.id);
  f.method = 'dialog';
  f.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:40rem';
  const ok = doc.createElement('button');
  ok.className = 'x3-primary';
  ok.textContent = ui.i18n.text(d, tr => tr('Close'), 'x3ui');
  f.append(h, p, ok);
  d.append(f);
  (ui.layers.topModal?.container ?? doc.body).append(d);
  const ac = new ui.win.AbortController();
  fill(p, ac.signal);
  ui.dialog(d).show({presentation: 'auto'}).then(() => { ac.abort(); d.remove(); });
  return {modal: true, get isOpen() { return d.open; }, close: () => d.open && d.close()};
}

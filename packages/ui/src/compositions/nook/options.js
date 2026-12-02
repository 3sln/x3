// Nook's own menu (lazy): what belongs to the nook, never to the app, and the app cannot add to it.
// Guide (a placeholder per input: touch or keyboard; the hands-on guide comes with P3.4), keyboard
// shortcuts (the keymap editor, only when @3sln/ui/keymap is loaded, the app has bindings and there is
// a keyboard-class pointer), side, button mode, off, and reset for this app.
import {fillMenu} from '../../core/menu.js';
import {shared} from './frame.js';

export function open(nook, view, {ui, at, from}) {
  const T = s => nook.t(s), mq = q => !!ui.win.matchMedia?.(q).matches;
  const touchOnly = mq('(any-pointer:coarse)') && !mq('(any-pointer:fine)');
  if (view === 'guide') {
    return dialog(ui, T('Guide'), p => {
      p.textContent = T(touchOnly
        ? 'Tap the nook for everything this app can do, grouped, with a field to find an action. Your quick items are the row at the top.'
        : 'Click the nook for everything this app can do, or type to find an action. Right-click it for these options.');
    });
  }
  const keys = ui.keymap && !touchOnly && ui.keys.list().length > 0;
  if (view === 'keys') return keys ? dialog(ui, T('Keyboard shortcuts'), p => p.replaceWith(ui.doc.createElement('x3ui-keymap-editor'))) : null;

  const p = nook.prefs, dock = [...shared(ui).docks].some(d => d.offered);
  const pick = (key, list) => list.filter(Boolean).map(([v, label]) => ({label, checked: p[key] === v, run: () => nook.setPref({[key]: v})}));
  const menu = ui.doc.createElement('x3ui-menu');
  menu.setAttribute('aria-label', T('Nook options'));
  nook.root.append(menu);
  fillMenu(menu, [
    {group: T('Nook · the same in every 3sln app')},
    {label: T('Guide'), icon: 'info', run: () => nook.open('guide')},
    keys && {label: T('Keyboard shortcuts'), icon: 'keyboard', run: () => nook.open('keys')},
    '-',
    {label: T('Side'), items: pick('hand', [['left', T('Left')], ['right', T('Right')]])},
    {label: T('Button'), items: pick('handle', [['auto', T('Auto')], dock && ['docked', T('In the bar')], ['floating', T('Floating')]])},
    {label: T('Turn the nook off'), run: () => nook.setPref({enabled: false})},
    '-',
    {label: T('Reset nook for this app'), danger: true, async run() {
      if (await ui.confirm({title: T('Reset nook for this app?'), body: T('Its button and on or off go back to the defaults.'), confirm: T('Reset'), danger: true})) nook.reset();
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
  fill(p);
  ui.dialog(d).show({presentation: 'auto'}).then(() => d.remove());
  return {modal: true, get isOpen() { return d.open; }, close: () => d.open && d.close()};
}

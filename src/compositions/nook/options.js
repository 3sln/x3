// Nook's own menu (lazy): what belongs to the nook, never to the app, and the app cannot add to it.
// Keyboard shortcuts (the keymap editor, only when nook has the keymap driver, the app has bindings
// and there is a keyboard-class pointer), quick items, the menu layout (list or grid), move nook, the handle (small, large or hidden), swipe sensitivity and vibration
// (touch), hold-key hints (keyboard), off, and reset for this app. Each preference is a `nook.*` preference.
import {fillMenu} from '../../core/menu.js';
import {focusTo} from '../../core/focus.js';

export function open(nook, view, {ui, at, from, back}) {
  const T = s => nook.t(s), mq = ui.mq;
  const touchOnly = mq('(any-pointer:coarse)') && !mq('(any-pointer:fine)');
  const km = nook.drivers.keymap, keys = km && !touchOnly && ui.bindings.list().length > 0;
  if (view === 'quick-items') {
    // the quick-items preference's own control: the same one the app's preferences screen shows
    const s = ui.prefs, f = s.field('nook.quick');
    return dialog(ui, T, T('Quick items'), (p, signal) => p.replaceWith(nook.fields.control(f, {cell: s.cell(f.id), set: v => s.set(f.id, v), surface: 'panel', signal})));
  }
  if (view === 'keys') return keys ? dialog(ui, T, T('Keyboard shortcuts'), p => {
    // quick.N rows only for the slots that hold an item (an empty slot's Alt+N does nothing); counted now: the editor's own dialog suspends the nook
    const ed = ui.doc.createElement('x3-keymap-editor'), n = /^quick\.(\d)$/, held = nook.quick().length;
    ed.setAttribute('flat', ''); // inside a dialog: the flat search field
    ed.filter = e => !n.test(e.id) || +n.exec(e.id)[1] <= held;
    p.replaceWith(ed);
  }) : null;

  const p = nook.prefs;
  const pick = (key, list) => list.filter(Boolean).map(([v, label]) => ({label, checked: p[key] === v, run: () => nook.setPref({[key]: v})}));
  const flip = (key, label, on) => ({label: T(label), checked: on, run: () => nook.setPref({[key]: !on})});
  const touch = mq('(any-pointer:coarse)');
  const menu = ui.doc.createElement('x3-menu');
  menu.setAttribute('aria-label', T('Nook options'));
  nook.root.append(menu);
  fillMenu(menu, [
    {group: T('Nook')},
    keys && {label: T('Keyboard shortcuts'), icon: 'keyboard', run: () => nook.open('keys')},
    {label: T('Quick items'), icon: 'star', run: () => nook.open('quick-items')},
    {label: T('Menu layout'), icon: 'list', items: pick('view', [['list', T('List')], ['grid', T('Grid')]])},
    '-',
    nook.movable && {label: T('Move nook'), icon: 'move', run: () => nook.open('move')},
    {label: T('Handle'), icon: 'nook', items: pick('handle', [['small', T('Small')], ['large', T('Large')], ['hidden', T('Hidden')]])},
    touch && {label: T('Swipe sensitivity'), icon: 'speed', items: pick('sensitivity', [['gentle', T('Gentle')], ['normal', T('Normal')], ['quick', T('Quick')]])},
    touch && 'vibrate' in ui.win.navigator && flip('haptics', 'Vibration', p.haptics),
    km && !touchOnly && flip('holdHints', 'Hints while holding a key', p.holdHints ?? km.configure().holdHints),
    nook.drivers.tutorial && {label: T('Show the tour'), icon: 'help', run: () => nook.tour()},
    nook.optional && {label: T('Turn the nook off'), run: () => nook.setPref({enabled: false})},
    '-',
    {label: T('Reset nook for this app'), async run() {
      if (await ui.confirm({title: T('Reset nook for this app?'), body: T('Every nook preference for this app goes back to its default.'), confirm: T('Reset'), danger: true})) nook.reset();
    }},
  ].filter(Boolean));
  for (const b of menu.querySelectorAll(':scope x3-menu>[aria-checked]')) b.setAttribute('role', 'menuitemradio'); // Menu layout, Handle, Swipe sensitivity: one of several (Vibration and Hints stay checkboxes)
  // a sheet covers the rows under it: its sub-sheets open on a press only, never as the pointer travels down the list
  for (const type of ['pointerover', 'pointermove']) menu.addEventListener(type, e => { if (menu.presentation === 'sheet' && e.pointerType !== 'touch' && !e.buttons) e.stopImmediatePropagation(); }, true);
  menu.addEventListener('x3-close', e => { if (e.target === menu) menu.remove(); }); // not a Side/Button submenu's close, which bubbles here
  if (back) { // opened from the nook's menu: a subpanel, with Back (and Backspace, Android Back) to the menu
    let w = null;
    const up = () => { menu.hide(); nook.open('menu'); }, b = ui.doc.createElement('button');
    b.type = 'button';
    b.className = 'bk';
    b.setAttribute('aria-label', T('Back'));
    b.innerHTML = '<x3-icon key="back"></x3-icon>';
    b.addEventListener('click', up);
    menu.prepend(b);
    menu.classList.add('sub');
    menu.noFocus = true; // the first option takes focus, not Back
    // Backspace and Escape step back one level: to the menu, or from a submenu to its parent (whose own Escape does that)
    menu.addEventListener('keydown', e => {
      const m = e.composedPath().find(n => n.localName === 'x3-menu'), esc = e.key === 'Escape';
      if ((e.key !== 'Backspace' && !esc) || (esc && m !== menu)) return;
      e.preventDefault(); e.stopPropagation();
      m === menu ? up() : m?.hide();
    }, true);
    menu.addEventListener('x3-close', e => { if (e.target === menu) w?.destroy(); });
    menu.addEventListener('toggle', e => {
      if (e.newState !== 'open') return;
      focusTo(menu.items[1], {preventScroll: true});
      if (ui.win.CloseWatcher) { try { w = new ui.win.CloseWatcher(); w.onclose = up; } catch { /* needs a user gesture in some engines */ } } // on top of the popover's own
    }, {once: true});
  }
  menu.setAttribute('placement', at ? 'bottom-start' : nook.placement);
  menu.show(at ?? from);
  return {get isOpen() { return menu.open; }, close: () => menu.hide()};
}

/** A small labelled dialog (inside the top modal if one is open): a title with a quiet Done at its end, and a body that saves as it changes. */
function dialog(ui, T, title, fill) {
  const doc = ui.doc, d = doc.createElement('dialog'), h = doc.createElement('h2'), p = doc.createElement('p'), f = doc.createElement('form'), hd = doc.createElement('header');
  h.id = `x3nook-${Math.random().toString(36).slice(2)}`;
  h.textContent = title;
  h.style.cssText = 'flex:1;margin:0';
  d.setAttribute('aria-labelledby', h.id);
  f.method = 'dialog';
  f.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:40rem';
  hd.style.cssText = 'display:flex;align-items:center;gap:var(--x3-space-3);margin-block-start:-.5rem';
  const ok = doc.createElement('button');
  ok.className = 'x3-quiet';
  ok.textContent = T('Done');
  hd.append(h, ok);
  f.append(hd, p);
  d.append(f);
  (ui.layers.topModal?.container ?? doc.body).append(d);
  const ac = new ui.win.AbortController();
  fill(p, ac.signal);
  ui.dialog(d).show({presentation: 'auto'}).then(() => { ac.abort(); d.remove(); });
  return {modal: true, get isOpen() { return d.open; }, close: () => d.open && d.close()};
}

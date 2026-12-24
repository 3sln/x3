// Nook's keyboard layer. Loaded lazily by the frame when there is a fine pointer (or no coarse one),
// and attached with `nook.use(attach)`. It adds no second key dispatcher and no second hold controller:
//
//   - default keys for every nook surface, as commands registrations of its own (taking `nook.menu` / `nook.options` from the
//     frame's key-less ones in turn), so the keymap editor lists and remaps them:
//     Alt+M menu, Alt+, options, Mod+K find (below search and the palette, which own it when loaded),
//     ? shortcuts, and `quick.1..9` on Alt+1..9 (slot N in strip order);
//   - HOLD Alt: the keymap driver's hold controller (it already refuses Alt+Shift, VoiceOver, Option-click
//     and drag, Option-typing, AltGr, Alt+Tab) emits `hold`; while the nook is on and has quick items
//     the nook answers it with the quick items, badged 1..N left to right like the digit row, plus the
//     app's other live Alt chords. Passive: aria-hidden, inert, never focused. Alt+digit runs the item
//     (the controller hides on the chord); release hides;
//   - a pending sequence: the keymap's `<x3-key-hints>`, mounted in the nook's root and placed by the
//     `hints` anchor the frame provides, so candidates surface beside the nook; while it is mounted the
//     sequence waits for the next key, Escape, a click or blur (no timeout: review D9);
//   - the arrow lists (lists.js, lazy): Alt+Left/Right the quick items, Alt+Up/Down the groups, numbered, with type-to-filter;
//   - the handle itself is out of the Tab order and a press never focuses it; `aria-keyshortcuts` names the menu's keys (the tooltip shows them).
//
// A slot that asks (a 3+ option choice, a range, a command with params) gets the fields resolver's keyboard
// presentation: `hint` (the row turns into its numbered options, or a readout the arrows step; releasing Alt sets
// a range, Escape reverts), a panel at the nook, or the menu asking in its field.
// The hold controller, hints, editor and the user's remaps (`keymap.load(app)` unless the app loaded its
// own) come from the `keymap` driver nook was installed with; without one, only the keys above work.
import {install} from '../../core/install.js';
import {turn} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {aria} from '../../core/keys-identity.js';
import {anchors} from '../../internal/anchors.js';
import {derive} from '../../internal/cells.js';
import {paramsOf, read} from '../adaptive-fields/schema.js';
import {provideFast, FAST_SHEET} from '../adaptive-fields/fast.js';
import {dockPoint, sideOf, NAMES} from './position.js';

export const DESKTOP_CSS = `
.qh{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg)}
.qh:not(:popover-open){display:none}
.qh .card{padding:var(--x3-space-2) 0;border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui);min-inline-size:16rem;max-inline-size:min(42rem,calc(100vw - 16px))}
.qh .hd{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3) var(--x3-space-1);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.qh .row{display:flex;flex-wrap:nowrap;overflow:hidden;padding:0 var(--x3-space-2)}
.qh .q{flex:0 0 4.5rem;display:grid;justify-items:center;align-content:start;gap:var(--x3-space-1);padding:var(--x3-space-2) var(--x3-space-1) var(--x3-space-1);border-radius:calc(var(--x3-radius-float) - var(--x3-space-2));--x3-icon-size:1.35rem}
.qh .q i{font:var(--x3-weight-regular) .75rem/1 var(--x3-font-mono);font-style:normal;color:var(--x3-fg-muted)}
.qh .q span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.25;text-align:center;font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.qh .q[data-off]{opacity:.4}
.qh .q[data-on]{background:var(--x3-surface-3)}
.qh ul{list-style:none;contain:inline-size;display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));column-gap:var(--x3-space-4);margin:var(--x3-space-1) 0 0;padding:var(--x3-space-2) var(--x3-space-3) 0;
  border-block-start:1px solid var(--x3-line);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.qh li{display:flex;align-items:center;gap:var(--x3-space-2);padding:var(--x3-space-1) 0}
.qh li span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qh kbd{padding:0;background:none;box-shadow:none;font-size:var(--x3-text-xs);color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums}
.qh[data-kind=hover]{pointer-events:auto}
.qh[data-kind=hover] .q{cursor:pointer}
.qh[data-kind=hover] .q:hover{background:var(--x3-surface-3)}
.sr{position:fixed;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
x3-key-hints{padding:0;background:none;border-radius:0;box-shadow:none}
@media (forced-colors:active){.qh .card{border:1px solid CanvasText;box-shadow:none}.qh .q[data-on]{outline:1px solid CanvasText}}
`;

const HOVER_IN = 300, HOVER_OUT = 250; // ms: the hover strip's intent delay and its grace after the pointer leaves
const DRAG = 6; // px a mouse press travels before it is a drag (a move), not a click
const SLOTS = 9; // Alt+1..9
const MAX_REST = 8; // other Alt chords listed under the strip
const ITEM = 72, PAD = 16; // a strip item and the card's inline padding, in px: one row, as many as fit

export default function attach(nook) {
  const doc = nook.ownerDocument, ui = install(doc), root = nook.root;
  const tr = (s, p) => String(ui.i18n.for(nook, 'x3.nook')(s, p));
  const el = (tag, cls, ...kids) => { const n = doc.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const sheet = DESKTOP_SHEET(ui.doc), km = nook.drivers.keymap, cmds = ui.commands, bindings = ui.bindings;
  if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  const fast = [FAST_SHEET(ui.doc)];

  const offs = [], wired = new Set();
  let inT = 0, outT = 0; // the hover strip's intent and grace timers
  const away = () => { ui.win.clearTimeout(outT); outT = ui.win.setTimeout(() => { if (shown === 'hover') hide(); }, HOVER_OUT); };
  let drag = null, dead = false, ready = false, card = null, shown = null, ix = null, hints = null, seq = null;

  /* ---- the nook's own keys: one registration per surface, remappable by id ---- */
  const C = (s, p) => ui.i18n.cell(nook, t => t(s, p), 'x3.nook');
  const off = derive([nook.state, C('Nook is off'), C('Not while a dialog is open')], (s, no, modal) => (s.mode === 'off' ? no : !s.handle ? modal : false));
  const group = C('Nook');
  // a slot's occupant follows the nook and the registry's names (never command state: that would loop through `change`)
  const slot = i => ({
    onDirty(fn) {
      const a = off.onDirty(fn), b = nook.listen('registry', fn);
      return () => { a(); b(); };
    },
    getValue: () => off.getValue() || (!slots()[i] && tr('No quick item in this slot')),
    hasValue: () => true,
  });
  const surface = (name, view, keys, more) => ({name, keys, group, overLayers: false, disabled: off, run: () => nook.open(view), ...more});
  const turns = [
    surface('nook.menu', 'menu', ['Alt+M'], {label: C('Open menu'), icon: 'nook', listed: false}),
    // the keyboard's strips: Alt+Left/Right the quick items, Alt+Up/Down the groups (lists.js)
    {name: 'nook.across', keys: ['Alt+ArrowLeft', 'Alt+ArrowRight'], group, overLayers: false, listed: false, label: C('Quick items'), disabled: off, run: () => list('quick')},
    {name: 'nook.down', keys: ['Alt+ArrowUp', 'Alt+ArrowDown'], group, overLayers: false, listed: false, label: C('Groups'), disabled: off, run: () => list('groups')},
    surface('nook.options', 'options', ['Alt+,'], {label: C('Nook options'), icon: 'settings'}),
    // below <x3-app-search> (0) and the palette (-10): with either loaded, Mod+K opens it; without, the menu's field
    surface('nook.find', 'find', ['Mod+K'], {label: C('Find an action'), icon: 'search', group: undefined, overLayers: true, listed: false, allowInEditable: true, priority: -20}),
    surface('nook.keys', 'keys', ['?'], {label: C('Keyboard shortcuts'), icon: 'keyboard', group: undefined}),
    ...Array.from({length: SLOTS}, (_, i) => ({
      name: `quick.${i + 1}`, keys: [`Alt+${i + 1}`], group, overLayers: false, listed: false,
      label: C('Quick item {n}', {n: i + 1}),
      disabled: slot(i),
      run: () => quick(i, 'alt-digit'),
    })),
  ].map(d => turn(ui, d));
  offs.push(() => turns.forEach(f => f()));

  // The slots, read once per task: `nook.quick()` lists every command, these nine included, so a fresh read
  // per `quick.N` state would recurse (the placeholder answers the nested reads; quick.* are never slots).
  let memo = null;
  function slots() {
    if (!memo) { memo = []; memo = nook.quick(); queueMicrotask(() => { memo = null; }); }
    return memo;
  }

  /**
   * Run slot i. One that asks gets the resolver's keyboard presentation: `hint` (the row becomes its options,
   * numbered, or a readout the arrows step), else a panel at the nook or the menu asking in its field.
   */
  async function quick(i, source) {
    const x = ix ?? nook.interaction();
    const r = await nook.runQuick(i, {source, signal: x.signal});
    if (x !== ix) x.end();
    if (r.expand && nook.handle) await ask(r.expand, source);
    return r;
  }
  /** An item that asks (a preference's value, a command's params): the keyboard presentation. */
  async function ask(s, source) {
    const fs = paramsOf(s), f = fs[0], fl = nook.fields;
    provideFast(fl, ui);
    if (fs.length === 1 && fl.presentation(f, {surface: 'nook', input: 'keyboard'}) === 'hint') return hint(s, f, source === 'alt-digit');
    const {present} = await import('./present.js');
    await present(nook, s, {ui, input: 'keyboard', ...dockPoint(nook.position, nook.anchor.getBoundingClientRect())});
  }

  /* ---- the keyboard lists (lists.js, lazy) ---- */
  let lst = null, lsts = null;
  async function list(kind) {
    if (!nook.handle || dead) return;
    lst ??= import('./lists.js').then(m => m.lists(nook, {ui, quick, ask, speak, hide}));
    const l = lsts = await lst;
    if (!dead && l.open(kind)) nook.dispatchEvent(new ui.win.CustomEvent('x3-nook-open', {bubbles: true, composed: true, detail: {view: kind === 'quick' ? 'across' : 'down'}}));
  }

  /* ---- hint: a slot that asks, answered in the row beside the nook (Alt still held) ---- */
  let hinting = null;
  function hint(s, f, alt) {
    hinting?.(false);
    const ac = new ui.win.AbortController(), sig = ac.signal, on = (t, type, fn) => t.addEventListener(type, fn, {capture: true, signal: sig});
    const fl = nook.fields;
    const ctl = fl.control(f, {presentation: 'hint', surface: 'nook', input: 'keyboard', cell: s.pref ? s.value : read(f.default), signal: sig,
      set: v => { nook.apply(s, v, {source: 'hint'}); speak(`${s.label}: ${fl.format(f, v)}`); }});
    const list = f.type !== 'range';
    const help = tr(list ? 'Press a number. Esc cancels' : alt ? 'Let go of Alt to set. Esc cancels' : 'Enter sets. Esc cancels');
    if (!show('hint', [], ctl, help, alt)) return;
    speak(`${ctl.say}. ${help}`);
    const x = nook.interaction();
    const finish = hinting = commit => {
      if (hinting !== finish) return;
      hinting = null;
      ac.abort(); x.end();
      ctl.end(commit);
      hide();
    };
    x.signal.addEventListener('abort', () => finish(false));
    // this layer owns the keyboard until it finishes: nothing reaches `ui.bindings` or the hold controller
    on(ui.win, 'keydown', e => {
      if (/^(Alt|Shift|Control|Meta)$/.test(e.key)) { if (e.key === 'Alt') e.stopImmediatePropagation(); return; }
      const res = ctl.key(e);
      if (res === false) return finish(false); // any other key: cancel and let it through
      e.preventDefault(); e.stopImmediatePropagation();
      if (res === true) speak(ctl.say); else finish(false); // 'done' (it set) or 'cancel'
    });
    if (alt) on(ui.win, 'keyup', e => { if (e.key === 'Alt') { e.preventDefault(); e.stopImmediatePropagation(); finish(true); } });
    on(ui.win, 'pointerdown', () => finish(false));
    on(ui.win, 'blur', () => finish(false));
  }
  let sr = null;
  const speak = text => { if (!sr) { sr = el('span', 'sr'); sr.setAttribute('role', 'status'); } if (sr.parentNode !== root) root.append(sr); sr.textContent = text; };

  /* ---- the badged strip: passive, beside the nook ---- */
  // what runs slot i while Alt is held: its digit, or (once remapped) the key it now has, so the label never promises a dead digit
  const held = i => {
    const name = `quick.${i + 1}`, ks = bindings.keysOf(name);
    return !ks || ks.includes(`Alt+${i + 1}`) ? String(i + 1) : String(cmds.get(name)?.display[0] ?? '');
  };
  function show(kind, rest = [], ctl = null, help = '', badge = kind === 'hold') {
    const q = nook.quick();
    if (!q.length || !nook.handle) return false;
    // the cell's tooltip would sit on the strip or the row (it stays for a mouse hover); the focus that opened this
    // starts it in the same task, after this runs, so it is put away again once that task is over
    ui.tooltips?.hide();
    ui.win.setTimeout(() => { if (shown) ui.tooltips?.hide(); }, 0);
    if (!fast.includes(root.adoptedStyleSheets.at(-1))) root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter(s => !fast.includes(s)), ...fast];
    if (!card) {
      card = el('div', 'qh');
      card.setAttribute('popover', 'manual');
      card.setAttribute('aria-hidden', 'true');
      card.setAttribute('inert', '');
      card.dataset.x3Layer = 'none'; // never a layer: it blocks nothing and nothing suspends it
      card.addEventListener('pointerenter', () => ui.win.clearTimeout(outT)); // the pointer moved from the handle onto the hover strip
      card.addEventListener('pointerleave', () => { if (shown === 'hover') away(); });
    }
    if (card.parentNode !== root) root.append(card);
    const row = el('div', 'row');
    // one row, never wrapped: the slots that fit (Alt+N still runs the rest); the digit sits quietly under the icon
    const fit = Math.max(1, Math.floor((Math.min(672, ui.win.innerWidth - 16) - PAD) / ITEM));
    q.slice(0, fit).forEach((s, i) => {
      const icon = el('x3-icon');
      icon.setAttribute('key', s.icon);
      const b = el('div', 'q', icon, el('i', '', kind === 'hold' ? held(i) : String(i + 1)), el('span', '', String(s.label ?? '')));
      b.dataset.name = s.name;
      b.toggleAttribute('data-off', !s.enabled);
      b.toggleAttribute('data-on', s.type === 'toggle' && !!s.value);
      if (kind === 'hover') b.addEventListener('click', () => { hide(); quick(i, 'hover'); });
      row.append(b);
    });
    if (kind === 'hover' && nook.groups().length) { // the groups, as the row's last tile
      if (row.children.length >= fit) row.lastChild.remove();
      const icon = el('x3-icon');
      icon.setAttribute('key', 'layers');
      const b = el('div', 'q', icon, el('i'), el('span', '', tr('Groups')));
      b.addEventListener('click', () => { hide(); list('groups'); });
      row.append(b);
    }
    const mac = !!bindings.isMac, alt = mac ? '⌥' : String(ui.i18n.for(nook, 'x3.keymap')('Alt'));
    const hd = el('div', 'hd', ...(badge ? [el('kbd', '', alt)] : []), help || tr('Quick items'));
    const once = []; // one row per command, with all its keys (Alt+Left and Alt+Right are one "Quick items")
    for (const c of rest) { const m = once.find(o => o.id === c.id && o.label === c.label); if (m) m.keys = `${m.keys} / ${c.keys}`; else once.push({...c}); }
    const more = rest.length ? el('ul', '', ...once.slice(0, MAX_REST).map(c => el('li', '', el('span', '', String(c.label ?? '')), el('kbd', '', c.keys)))) : '';
    card.replaceChildren(el('div', 'card', hd, ctl ?? row, ctl ? '' : more));
    card.toggleAttribute('inert', kind !== 'hover'); // the hover strip is clickable; every other strip is passive
    card.dataset.kind = shown = kind;
    if (!card.matches(':popover-open')) card.showPopover();
    anchors(ui).place(card, 'hints', {shape: 'row'});
    return true;
  }
  function hide() {
    shown = null;
    if (card?.matches(':popover-open')) card.hidePopover();
    ix?.end(); ix = null;
  }

  // Alt held: answer the keymap's `hold` before the generic hints list does (it listens later)
  const onHold = e => {
    const d = e.detail;
    if (d && lsts?.isOpen) { e.stopImmediatePropagation(); return; }
    if (!d) { if (shown === 'hold') hide(); return; }
    if (d.fam !== 'Alt' || !show('hold', d.candidates.filter(c => !/^quick\./.test(c.id)))) return;
    e.stopImmediatePropagation();
    if (!ix) nook.dispatchEvent(new ui.win.CustomEvent('x3-nook-open', {bubbles: true, composed: true, detail: {view: 'quick'}}));
    if (!ix) {
      ix = nook.interaction();
      ix.signal.addEventListener('abort', () => { ix = null; hide(); km?.pause()(); }); // off or suspended mid-hold
    }
  };

  /* ---- the sequence overlay and the hold controller come with <x3-key-hints> in the nook's root ---- */
  function sync() {
    if (dead) return;
    const hh = nook.prefs.holdHints;
    if (km && typeof hh === 'boolean' && hh !== km.configure().holdHints) km.configure({holdHints: hh}); // the person's switch
    const want = ready && nook.isConnected && nook.mode.getValue() !== 'off' && km.configure().holdHints; // it turns the sequence hints off too
    if (want && !hints) {
      seq = bindings.configure().sequenceTimeout;
      bindings.configure({sequenceTimeout: Infinity});
      root.append(hints = doc.createElement('x3-key-hints'));
    } else if (!want && hints) {
      hints.remove(); hints = null;
      bindings.configure({sequenceTimeout: seq});
    }
    if (!nook.handle) hide();
  }
  nook.addEventListener('x3-nook-change', sync);
  offs.push(() => nook.removeEventListener('x3-nook-change', sync));
  if (km) {
    if (km.app == null) km.load(nook.app);
    // holding Alt inside a modal that has a nook scope shows that scope's quick items
    
    offs.push(() => km.configure({holdOverLayers: null}));
    km.addEventListener('hold', onHold);
    ready = true; // <x3-key-hints> mounts after this listener, so nook answers an Alt hold first
    offs.push(() => km.removeEventListener('hold', onHold));
    sync();
  }

  /* ---- each handle element: shortcuts named, the tooltip beside it, a mouse drag moves it ---- */
  const label = h => {
    const v = (bindings.keysOf('nook.menu') ?? []).filter(k => !/\s/.test(k.trim())).map(k => { try { return aria(k, {mac: bindings.isMac}); } catch { return ''; } }).filter(Boolean);
    v.length ? h.setAttribute('aria-keyshortcuts', v.join(' ')) : h.removeAttribute('aria-keyshortcuts');
  };
  const relabel = () => wired.forEach(label);
  bindings.addEventListener('change', relabel);
  offs.push(() => bindings.removeEventListener('change', relabel));

  return {
    close() { lsts?.close(); },
    handle(h) {
      const ac = new ui.win.AbortController(), o = {signal: ac.signal};
      wired.add(h);
      label(h);
      // the tooltip goes beside the handle, toward the page along its edge, so the strip inward of it stays clear
      // with an arrow: the dot is small and sits at the screen's edge
      const side = () => { h.dataset.tipPlacement = sideOf(nook.position) === 'right' ? 'left' : 'right'; h.dataset.tipArrow = ''; };
      side();
      nook.addEventListener('x3-nook-change', side, o); // it moves
      h.addEventListener('pointerenter', side, o);
      // hovering with a mouse or pen (a pointer that can hover) shows the quick items after a short intent delay; leaving
      // the handle and the strip hides it after a short grace. Never on touch, never on focus.
      const win = ui.win, stop = () => { win.clearTimeout(inT); win.clearTimeout(outT); };
      h.addEventListener('pointerenter', e => {
        stop();
        if (e.pointerType === 'touch' || !ui.mq('(hover:hover)')) return;
        inT = win.setTimeout(() => { if (!shown && !drag && !lsts?.isOpen && nook.handle === h && !nook.root.querySelector('x3-popover:popover-open, x3-menu[open]')) show('hover'); }, HOVER_IN);
      }, o);
      h.addEventListener('pointerleave', () => { win.clearTimeout(inT); if (shown === 'hover') away(); }, o);
      h.addEventListener('pointermove', () => { if (shown === 'hover') ui.tooltips?.hide(); }, o); // the strip says enough: no tooltip beside it
      h.addEventListener('pointerdown', () => { stop(); if (shown === 'hover') hide(); }, o);
      nook.addEventListener('x3-nook-open', () => { stop(); if (shown === 'hover') hide(); }, o);
      h.addEventListener('pointerover', () => { if (shown) ui.tooltips?.hide(); }, o); // the strip or row is already beside it: a hover cancels the tooltip's timer
      // a mouse or pen drags the nook to move it: past DRAG px a press-and-move starts the move (no hold; a plain click
      // still opens the menu). When the touch layer (mobile.js) is attached it takes every pointer, mouse included, so this stands aside.
      h.addEventListener('pointerdown', e => {
        if (e.pointerType === 'touch' || 'gestures' in h.dataset || e.button !== 0 || e.isPrimary === false || drag) return;
        const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, g = new ui.win.AbortController(), on = (t, type, fn) => t.addEventListener(type, fn, {capture: true, signal: g.signal});
        let mv = null, ix = null, last = null;
        drag = g;
        const swallow = e2 => { e2.preventDefault(); e2.stopImmediatePropagation(); };
        const end = place => {
          g.abort(); drag = null; ix?.end();
          if (!ix) return; // never became a drag: the click stands
          if (mv) place ? mv.commit() : mv.cancel();
          h.addEventListener('click', swallow, true); // the click that follows a drag opens nothing
          ui.win.setTimeout(() => h.removeEventListener('click', swallow, true), 0);
        };
        on(ui.win, 'pointermove', async m => {
          if (m.pointerId !== id) return;
          last = m; // the move module loads on the first one: what arrives meanwhile is applied when it is ready
          if (!mv && !ix && Math.hypot(m.clientX - x0, m.clientY - y0) > DRAG) {
            ix = nook.interaction();
            ix.signal.addEventListener('abort', () => end(false));
            ui.tooltips?.hide(); hide();
            const {begin} = await import('./move.js');
            if (!drag || drag !== g) return;
            mv = begin(nook, {ui, caption: p => tr(NAMES[p])});
            m = last;
          }
          if (mv) { m.preventDefault(); mv.at(m.clientX, m.clientY); }
        });
        on(ui.win, 'pointerup', u => { if (u.pointerId === id) end(true); });
        on(ui.win, 'pointercancel', u => { if (u.pointerId === id) end(false); });
        on(ui.win, 'keydown', k => { if (k.key === 'Escape' && (mv || ix)) { k.preventDefault(); k.stopImmediatePropagation(); end(false); } });
        on(ui.win, 'selectstart', s => { if (mv || ix) s.preventDefault(); });
      }, o);
      return () => { ac.abort(); drag?.abort(); drag = null; wired.delete(h); h.removeAttribute('aria-keyshortcuts'); delete h.dataset.tipPlacement; delete h.dataset.tipArrow; if (shown === 'focus') hide(); };
    },
    dispose() {
      dead = true;
      ui.win.clearTimeout(inT); ui.win.clearTimeout(outT);
      lst?.then(l => l.close(false));
      hinting?.(false);
      sr?.remove();
      hide();
      card?.remove();
      if (hints) { hints.remove(); hints = null; bindings.configure({sequenceTimeout: seq}); }
      offs.splice(0).forEach(f => f());
    },
  };
}

// the sheets (one copy per document)
const DESKTOP_SHEET = /* @__PURE__ */ sheet(DESKTOP_CSS);

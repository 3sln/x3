// Nook's keyboard layer. Loaded lazily by the frame when there is a fine pointer (or no coarse one),
// and attached with `nook.use(attach)`. It adds no second key dispatcher and no second hold controller:
//
//   - default keys for every nook surface, as commands registrations of its own (stacked over the
//     frame's key-less `nook.menu` / `nook.options`), so the keymap editor lists and remaps them:
//     Alt+M menu, Alt+, options, Mod+K find (below search and the palette, which own it when loaded),
//     Alt+G guide, ? shortcuts, and `quick.1..9` on Alt+1..9 (slot N in strip order);
//   - HOLD Alt: the keymap driver's hold controller (it already refuses Alt+Shift, VoiceOver, Option-click
//     and drag, Option-typing, AltGr, Alt+Tab) emits `hold`; while the nook is on and has quick items
//     the nook answers it with the quick items, badged 1..N left to right like the digit row, plus the
//     app's other live Alt chords. Passive: aria-hidden, inert, never focused. Alt+digit runs the item
//     (the controller hides on the chord); release hides;
//   - a pending sequence: the keymap's `<x3ui-key-hints>`, mounted in the nook's root and placed by the
//     `hints` anchor the frame provides, so candidates surface beside the nook; while it is mounted the
//     sequence waits for the next key, Escape, a click or blur (no timeout: review D9);
//   - the handle with keyboard focus: the same badged strip shows, digits 1..9 pick and ArrowUp opens
//     the menu (the arrow pointing away from the nook's edge); `aria-keyshortcuts` names the menu's keys (the tooltip shows them).
//
// A slot that asks (a 3+ option choice, a range, a command with params) gets the fields resolver's keyboard
// presentation: `hint` (the row turns into its numbered options, or a readout the arrows step; releasing Alt sets
// a range, Escape reverts), a panel at the nook, or the menu asking in its field.
// The hold controller, hints, editor and the user's remaps (`keymap.load(app)` unless the app loaded its
// own) come from the `keymap` driver nook was installed with; without one, only the keys above work.
import {install} from '../../core/install.js';
import {sheet as built} from '../../internal/driver.js';
import {aria} from '../../core/keys-identity.js';
import {anchors} from '../../internal/anchors.js';
import {derive} from '../../internal/cells.js';
import {paramsOf, read} from '../fields/schema.js';
import {provideFast, FAST_CSS} from '../fields/fast.js';
import {basisOf, dockPoint, sideOf} from './position.js';

export const DESKTOP_CSS = `
.qh{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg)}
.qh:not(:popover-open){display:none}
.qh .card{padding:var(--x3-space-2) 0;border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui);min-inline-size:16rem;max-inline-size:min(42rem,calc(100vw - 16px))}
.qh .hd{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3) var(--x3-space-1);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.qh .row{display:flex;flex-wrap:nowrap;overflow:hidden;padding:0 var(--x3-space-2)}
.qh .q{flex:0 0 4.5rem;display:grid;justify-items:center;align-content:start;gap:.2rem;padding:var(--x3-space-2) 2px var(--x3-space-1);border-radius:var(--x3-radius-3);--x3-icon-size:1.35rem}
.qh .q i{font:var(--x3-weight-regular) 12px/1 var(--x3-font-mono);font-style:normal;color:var(--x3-fg-muted)}
.qh .q span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.25;text-align:center;font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.qh .q[data-off]{opacity:.4}
.qh .q[data-on]{background:var(--x3-surface-3)}
.qh ul{list-style:none;contain:inline-size;display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));column-gap:var(--x3-space-4);margin:var(--x3-space-1) 0 0;padding:var(--x3-space-2) var(--x3-space-3) 0;
  border-block-start:1px solid var(--x3-line);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.qh li{display:flex;align-items:center;gap:var(--x3-space-2);padding:.1rem 0}
.qh li span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qh li kbd{font-size:var(--x3-text-xs)}
.sr{position:fixed;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
x3ui-key-hints{padding:0;background:none;border-radius:0;box-shadow:none}
.handle:focus-visible{opacity:1;outline:none}
.handle:focus-visible::before{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset)}
@media (forced-colors:active){.qh .card{border:1px solid CanvasText;box-shadow:none}.qh .q[data-on]{outline:1px solid CanvasText}}
`;

const SLOTS = 9; // Alt+1..9
const away = spot => { const a = basisOf(spot).away; return a.y < 0 ? 'ArrowUp' : a.y > 0 ? 'ArrowDown' : a.x > 0 ? 'ArrowRight' : 'ArrowLeft'; };
const MAX_REST = 8; // other Alt chords listed under the strip
const ITEM = 72, PAD = 16; // a strip item and the card's inline padding, in px: one row, as many as fit

export default function attach(nook) {
  const doc = nook.ownerDocument, ui = install(doc), root = nook.root;
  const tr = (s, p) => String(ui.i18n.for(nook, 'x3ui.nook')(s, p));
  const el = (tag, cls, ...kids) => { const n = doc.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const sheet = built(ui, DESKTOP_CSS), km = nook.drivers.keymap, cmds = nook.commands, keys = cmds.keys;
  if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  const fast = [built(ui, FAST_CSS)];

  const offs = [], wired = new Set();
  let dead = false, ready = false, card = null, shown = null, ix = null, hints = null, seq = null;

  /* ---- the nook's own keys: one registration per surface, remappable by id ---- */
  const C = (s, p) => ui.i18n.cell(nook, t => t(s, p), 'x3ui.nook');
  const off = derive([nook.state, C('Nook is off'), C('Not while a dialog is open')], (s, no, modal) => (s.mode === 'off' ? no : !s.handle ? modal : false));
  const group = C('Nook');
  // a slot's occupant follows the nook and the registry's names (never command state: that would loop through `change`)
  const slot = i => ({
    onDirty(fn) {
      const a = off.onDirty(fn);
      cmds.addEventListener('registry', fn);
      return () => { a(); cmds.removeEventListener('registry', fn); };
    },
    getValue: () => off.getValue() || (!slots()[i] && tr('No quick item in this slot')),
    hasValue: () => true,
  });
  const surface = (name, view, keys, more) => ({name, keys, group, overLayers: true, disabled: off, run: () => nook.open(view), ...more});
  offs.push(cmds.register([
    surface('nook.menu', 'menu', ['Alt+M'], {label: C('Everything here'), icon: 'nook', listed: false}),
    surface('nook.options', 'options', ['Alt+,'], {label: C('Nook options'), icon: 'settings'}),
    // below <x3ui-search> (0) and the palette (-10): with either loaded, Mod+K opens it; without, the menu's field
    surface('nook.find', 'find', ['Mod+K'], {label: C('Find an action'), icon: 'search', listed: false, allowInEditable: true, priority: -20}),
    surface('nook.guide', 'guide', ['Alt+G'], {label: C('Guide'), icon: 'info'}),
    surface('nook.keys', 'keys', ['?'], {label: C('Keyboard shortcuts'), icon: 'keyboard'}),
    ...Array.from({length: SLOTS}, (_, i) => ({
      name: `quick.${i + 1}`, keys: [`Alt+${i + 1}`], group, overLayers: true, listed: false,
      label: C('Quick item {n}', {n: i + 1}),
      disabled: slot(i),
      run: () => quick(i, 'alt-digit'),
    })),
  ]));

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
    const s = r.expand;
    if (!s || !nook.handle) return r;
    const fs = paramsOf(s), f = fs[0], fl = nook.settings.fields;
    provideFast(fl, ui);
    if (fs.length === 1 && fl.presentation(f, {surface: 'nook', input: 'keyboard'}) === 'hint') return hint(s, f, source === 'alt-digit'), r;
    const {present} = await import('./present.js');
    await present(nook, s, {ui, input: 'keyboard', ...dockPoint(nook.position, nook.handle.getBoundingClientRect())});
    return r;
  }

  /* ---- hint: a slot that asks, answered in the row beside the nook (Alt still held, or the handle focused) ---- */
  let hinting = null;
  function hint(s, f, alt) {
    hinting?.(false);
    const ac = new ui.win.AbortController(), sig = ac.signal, on = (t, type, fn) => t.addEventListener(type, fn, {capture: true, signal: sig});
    const fl = nook.settings.fields, val = v => (s.params ? {[f.id]: v} : v);
    const ctl = fl.control(f, {presentation: 'hint', surface: 'nook', input: 'keyboard', cell: s.params ? read(f.default) : s.value, signal: sig,
      set: v => { cmds.invoke(s.name, val(v), {source: 'hint'}); speak(`${s.label}: ${fl.format(f, v)}`); }});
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
      const h = nook.handle;
      if (h && h.getRootNode().activeElement === h) show('focus'); // the nook still has focus: its numbered strip stays
    };
    x.signal.addEventListener('abort', () => finish(false));
    // this layer owns the keyboard until it finishes: nothing reaches the keys driver or the hold controller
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
    const name = `quick.${i + 1}`, ks = keys?.keysOf(name);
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
    }
    if (card.parentNode !== root) root.append(card);
    const row = el('div', 'row');
    row.dir = 'ltr'; // 1 is leftmost, like the digit row, in every direction
    // one row, never wrapped: the slots that fit (Alt+N still runs the rest); the digit sits quietly under the icon
    const fit = Math.max(1, Math.floor((Math.min(672, ui.win.innerWidth - 16) - PAD) / ITEM));
    q.slice(0, fit).forEach((s, i) => {
      const icon = el('x3ui-icon');
      icon.setAttribute('key', s.icon);
      const b = el('div', 'q', icon, el('i', '', kind === 'hold' ? held(i) : String(i + 1)), el('span', '', String(s.label ?? '')));
      b.dataset.name = s.name;
      b.toggleAttribute('data-off', !s.enabled);
      b.toggleAttribute('data-on', !!s.checked);
      row.append(b);
    });
    const mac = !!keys?.isMac, alt = mac ? '⌥' : String(ui.i18n.for(nook, 'x3ui.keymap')('Alt'));
    const hd = el('div', 'hd', ...(badge ? [el('kbd', '', alt)] : []), help || tr('Quick items'));
    const list = rest.length ? el('ul', '', ...rest.slice(0, MAX_REST).map(c => el('li', '', el('span', '', String(c.label ?? '')), el('kbd', '', c.keys)))) : '';
    card.replaceChildren(el('div', 'card', hd, ctl ?? row, ctl ? '' : list));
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
    if (!d) { if (shown === 'hold') hide(); return; }
    if (d.fam !== 'Alt' || !show('hold', d.candidates.filter(c => !/^quick\./.test(c.id)))) return;
    e.stopImmediatePropagation();
    if (!ix) nook.dispatchEvent(new ui.win.CustomEvent('x3ui-nook-open', {bubbles: true, composed: true, detail: {view: 'quick'}}));
    if (!ix) {
      ix = nook.interaction();
      ix.signal.addEventListener('abort', () => { ix = null; hide(); km?.pause()(); }); // off or suspended mid-hold
    }
  };

  /* ---- the sequence overlay and the hold controller come with <x3ui-key-hints> in the nook's root ---- */
  function sync() {
    if (dead) return;
    const hh = nook.prefs.holdHints;
    if (km && typeof hh === 'boolean' && hh !== km.configure().holdHints) km.configure({holdHints: hh}); // the person's switch
    const want = ready && nook.isConnected && nook.mode !== 'off' && km.configure().holdHints; // it turns the sequence hints off too
    if (want && !hints) {
      seq = km.keys.configure().sequenceTimeout;
      km.keys.configure({sequenceTimeout: Infinity});
      root.append(hints = doc.createElement('x3ui-key-hints'));
    } else if (!want && hints) {
      hints.remove(); hints = null;
      km.keys.configure({sequenceTimeout: seq});
    }
    if (!nook.handle) hide();
  }
  nook.addEventListener('x3ui-nook-change', sync);
  offs.push(() => nook.removeEventListener('x3ui-nook-change', sync));
  if (km) {
    if (km.app == null) km.load(nook.app);
    // holding Alt inside a modal that has a nook scope shows that scope's quick items
    km.configure({holdOverLayers: () => !!nook.scoped});
    offs.push(() => km.configure({holdOverLayers: null}));
    km.addEventListener('hold', onHold);
    ready = true; // <x3ui-key-hints> mounts after this listener, so nook answers an Alt hold first
    offs.push(() => km.removeEventListener('hold', onHold));
    sync();
  }

  /* ---- each handle element: shortcuts named, focus shows the strip, digits pick ---- */
  const label = h => {
    const v = (keys?.keysOf('nook.menu') ?? []).filter(k => !/\s/.test(k.trim())).map(k => { try { return aria(k, {mac: keys.isMac}); } catch { return ''; } }).filter(Boolean);
    v.length ? h.setAttribute('aria-keyshortcuts', v.join(' ')) : h.removeAttribute('aria-keyshortcuts');
  };
  const relabel = () => wired.forEach(label);
  keys?.addEventListener('change', relabel);
  offs.push(() => keys?.removeEventListener('change', relabel));

  return {
    handle(h) {
      const ac = new ui.win.AbortController(), o = {signal: ac.signal};
      wired.add(h);
      label(h);
      // the tooltip goes beside the handle, toward the page along its edge, so the strip inward of it stays clear
      const side = () => { h.dataset.tipPlacement = sideOf(nook.position) === 'right' ? 'left' : 'right'; };
      side();
      nook.addEventListener('x3ui-nook-change', side, o); // it moves
      h.addEventListener('pointerenter', side, o);
      h.addEventListener('pointerover', () => { if (shown) ui.tooltips?.hide(); }, o); // the strip or row is already beside it: a hover cancels the tooltip's timer
      // after this task: focus can come back while a popover is still closing, and none may open during that
      h.addEventListener('focus', () => { side(); queueMicrotask(() => { if (h.matches(':focus-visible') && !hinting) show('focus'); }); }, o);
      h.addEventListener('blur', () => { if (shown === 'focus') hide(); }, o);
      h.addEventListener('keydown', e => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const n = /^Digit([1-9])$/.exec(e.code)?.[1];
        if (n && nook.quick()[n - 1]) { e.preventDefault(); quick(n - 1, 'handle'); }
        else if (e.key === away(nook.position)) { e.preventDefault(); nook.open('menu'); } // the arrow pointing away from the edge
        else if (e.key === 'Escape' && shown === 'focus') hide();
      }, o);
      return () => { ac.abort(); wired.delete(h); h.removeAttribute('aria-keyshortcuts'); delete h.dataset.tipPlacement; if (shown === 'focus') hide(); };
    },
    dispose() {
      dead = true;
      hinting?.(false);
      sr?.remove();
      hide();
      card?.remove();
      if (hints) { hints.remove(); hints = null; km.keys.configure({sequenceTimeout: seq}); }
      offs.splice(0).forEach(f => f());
    },
  };
}

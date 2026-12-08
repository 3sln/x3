// @3sln/ui/keymap: the UI over the keys driver. `install(ui, {commands, dodo?} | {keys, flags?, dodo?})` returns the driver
// and defines the elements:
//
//   keymap               the user's layer over the binding records (add, change, remove, reset; saved per app),
//                        reserved-key policy, hold + sequence hints
//   <x3ui-key-hints>    one passive overlay for held modifiers and pending sequences
//   <x3ui-keymap-editor> list, record, add, refuse, swap, conditions, reset (its screen and dodo load on first connect)
//
// The hint handlers do not listen until a <x3ui-key-hints> is connected (or start() is called); the driver itself
// only watches for a first hardware key (`keyboard`).
import {single, sheet} from '../../internal/driver.js';
import {DEV} from '#dev';
import {editable} from '../../spine/keys.js';
import {isCell} from '../../internal/cells.js';
import {toData} from '../../spine/ui-flags.js';
import {storageKey, parseLayer, stringifyLayer, webStorage, empty} from './store.js';
import {createHold} from './hold.js';
import {HINTS_CSS, makeKeyHints} from './hints.js';
import {makeEditor} from './editor.js';

export {storageKey, parseLayer, stringifyLayer} from './store.js';
export {createHold} from './hold.js';

const DEAD = /^Alt\+[euin`]$/i;        // Mac: Option + these starts an accent
const TAB_DIGIT = /^Alt\+[1-9]$/;       // Linux browsers switch tabs (ChromeOS: shelf apps) with Alt+digit
const QUICK = /^quick\./;               // the nook's quick slots: Alt+digit is theirs by design
const num = (v, d) => (typeof v === 'number' && v >= 0 && !Number.isNaN(v) ? v : d);

/**
 * @param {object} ui  the install() package (ui.layers, ui.win)
 * @param {{commands?: object, keys?: object, flags?: object, storage?: {getItem, setItem, removeItem}|null, timers?: object, tabDigits?: boolean, dodo?: object}} options
 *   `commands`: the commands driver (the editor lists every listed command; its `keys` and `flags` are used).
 *   `keys`: the keys driver, when there is no commands driver. `flags`: the flags driver user conditions are
 *   built from (default `commands.flags`); without one, saved conditions are dropped.
 *   `tabDigits`: does the browser take Alt+digit here (default: Linux and ChromeOS, never Mac)?
 *   `dodo`: the dodo instance the editor renders with (default: one shared instance, loaded when the first editor renders).
 *   `toast`: the toast driver; "Reset all" offers Undo there (without one, the editor shows Undo inline).
 */
export function createKeymap(ui, {commands = null, keys = commands?.keys, flags = commands?.flags ?? null, storage, timers, tabDigits, dodo = null, toast = null} = {}) {
  if (DEV && !keys?.bind) throw new TypeError('@3sln/ui/keymap: install(ui, {commands} or {keys}) needs the keys driver');
  const win = ui.win, doc = ui.doc;
  const t = new win.EventTarget();
  const emit = (type, detail) => t.dispatchEvent(new win.CustomEvent(type, {detail}));
  const tm = timers ?? {setTimeout: (f, ms) => win.setTimeout(f, ms), clearTimeout: id => win.clearTimeout(id)};
  const store = () => (storage === undefined ? webStorage(win) : storage);
  const cfg = {holdHints: true, holdMod: undefined, holdDelay: {Alt: 450, Mod: 900}, seqDelay: 300, holdOverLayers: null};
  const extra = new Map(); // normalized chord -> reason
  let app = null, layer = empty(), users = 0, hold = null, view = null, seqTimer = 0, deadTimer = 0, paused = 0, n = 0;
  const added = new Map(); // user record id -> unbind
  const cleanups = [];

  /* ---- reserved keys: the registry's tables plus the editor's own policy ---- */
  const chordsOf = combo => { try { return keys.normalize(combo).split(' '); } catch { return null; } };
  const ua = String(win.navigator?.userAgent ?? '');
  const tabs = tabDigits ?? (/Linux|X11|CrOS/.test(ua) && !/Android/.test(ua));
  // Alt+digit is refused only where the browser takes it, and never for the nook's quick slots (their default)
  const policy = (chord, id) => extra.get(chord)
    ?? (keys.isMac ? (DEAD.test(chord) ? 'starts an accent on Mac' : null) : (tabs && TAB_DIGIT.test(chord) && !QUICK.test(id) ? 'switches browser tabs on Linux' : null));
  function validate(id, combos, opts) {
    const v = keys.validate(id, combos, opts);
    for (const combo of [].concat(combos)) {
      const note = chordsOf(combo)?.map(c => policy(c, id)).find(Boolean);
      if (note && !v.problems.some(p => p.combo === combo && p.reason === 'reserved')) v.problems.push({combo, reason: 'reserved', note, with: []});
    }
    v.ok = !v.problems.some(p => p.reason !== 'duplicate' && p.reason !== 'context');
    return v;
  }
  const refusal = (id, combo) => validate(id, combo).problems.find(p => p.reason === 'invalid' || p.reason === 'reserved')?.reason ?? null;

  /* ---- the user's layer ---- */
  // a stored condition as a cell: undefined keeps the record's own; data the flags driver cannot build is refused (null)
  const cond = d => (d === undefined ? undefined : flags?.fromData(d) ?? null);
  // a condition the caller passes: data, or a cell built from this context's flags
  const data = w => {
    const d = isCell(w) ? toData(w, flags) : w;
    if (DEV && w != null && d == null) throw new TypeError('@3sln/ui/keymap: a user condition must be built from UI flags (all/any/not over flags.cell(id))');
    return d;
  };
  const user = id => layer.add.find(r => r.id === id);
  // put the layer into the keys driver; returns what it could not apply
  function sync(next) {
    const dropped = [];
    for (const id of Object.keys(layer.change)) if (!(id in next.change)) keys.remap(id, null);
    for (const [id, p] of Object.entries(next.change)) {
      const when = cond(p.when);
      if (when === null) { dropped.push({id, reason: 'condition'}); delete next.change[id]; keys.remap(id, null); continue; }
      keys.remap(id, {keys: p.keys, when, args: p.args});
    }
    added.forEach(off => off()); added.clear();
    next.add = next.add.filter(r => {
      const when = cond(r.when);
      if (when === null) { dropped.push({id: r.id, reason: 'condition'}); return false; }
      added.set(r.id, keys.bind({id: r.id, command: r.command, keys: r.keys, args: r.args, when, user: true}));
      return true;
    });
    layer = next;
    emit('change');
    return dropped;
  }
  function apply(text) {
    const {layer: next, dropped} = text ? parseLayer(text, refusal) : {layer: empty(), dropped: []};
    dropped.push(...sync(next));
    return {applied: [...Object.keys(layer.change), ...layer.add.map(r => r.id)], dropped};
  }
  function persist() {
    if (app == null) return;
    try {
      const s = store();
      Object.keys(layer.change).length || layer.add.length ? s?.setItem(storageKey(app), stringifyLayer(layer)) : s?.removeItem(storageKey(app));
    } catch { /* quota or blocked: the change still holds for this session */ }
  }
  const commit = next => { sync(next); persist(); };
  const copy = () => structuredClone(layer);
  /** Load `name`'s layer (default: `install(document, {app})`'s id). */
  function load(name = ui.app ?? 'app') {
    app = String(name);
    let text = null;
    try { text = store()?.getItem(storageKey(app)); } catch { /* blocked */ }
    return apply(text);
  }
  const onStorage = e => { if (app != null && e.key === storageKey(app)) apply(e.newValue); }; // another tab changed them
  win.addEventListener?.('storage', onStorage);
  // a hardware keyboard is "seen" for the whole session once a chord, Tab, Escape, an arrow or any key outside a field is pressed
  // (a soft keyboard types into fields and says nothing); recording is offered without a fine pointer only after that
  let keyboard = false;
  const onKey = ev => {
    if (keyboard || !(ev.ctrlKey || ev.altKey || ev.metaKey || /^(Tab|Escape|Arrow)/.test(ev.key) || !editable(ev.composedPath?.()[0]))) return;
    keyboard = true; emit('keyboard');
  };
  win.addEventListener?.('keydown', onKey, true);
  cleanups.push(() => { win.removeEventListener?.('storage', onStorage); win.removeEventListener?.('keydown', onKey, true); });

  /**
   * change(id, {keys?, when?, args?}): new keys (string or array), a condition (data or a flag cell; `undefined`
   * returns to the record's own) and/or a command value `args` for record `id`, app or user. Saved at once.
   */
  function change(id, patch) {
    const next = copy(), u = next.add.find(r => r.id === id), p = u ?? (next.change[id] ??= {});
    if (patch.keys !== undefined) p.keys = [].concat(patch.keys);
    if ('args' in patch) patch.args === undefined ? delete p.args : (p.args = patch.args);
    if ('when' in patch) { const d = data(patch.when); if (d === undefined) delete p.when; else p.when = d; }
    if (u && !u.keys.length) next.add = next.add.filter(r => r !== u); // a user record with no keys is gone
    if (!u && !Object.keys(p).length) delete next.change[id];
    commit(next);
  }
  /** add({command, keys, args?, when?}) -> the new record's id: a binding the user created. Saved at once. */
  function add({command, keys: ks, args, when}) {
    if (DEV && typeof command !== 'string') throw new TypeError('@3sln/ui/keymap: add({command, keys}) needs a command name');
    const next = copy(), id = `user:${Date.now().toString(36)}${(++n).toString(36)}`, d = data(when);
    next.add.push({id, command, keys: [].concat(ks), ...(args !== undefined && {args}), ...(d !== undefined && {when: d})});
    commit(next);
    return id;
  }
  /** remove(id): a user record goes; an app record loses its keys (reset brings them back). */
  const remove = id => (user(id) ? reset(id) : change(id, {keys: []}));
  /** restore(layer): replace the whole layer with one `user()` returned (Undo of a reset). Saved at once. */
  const restore = l => commit(structuredClone(l));
  /** reset(id?): one record back to the app's (a user record is removed), or every record. */
  function reset(id) {
    const next = id == null ? empty() : copy();
    if (id != null) { delete next.change[id]; next.add = next.add.filter(r => r.id !== id); }
    commit(next);
  }

  /* ---- candidates for the overlay ---- */
  const labelsOf = () => new Map(keys.list().map(e => [e.id, e]));
  function candidates(o) {
    const meta = labelsOf();
    return keys.candidates(o).map(c => ({...c, whenLabels: meta.get(c.id)?.whenLabels ?? []}));
  }
  const avoiders = new Set(); // the editors' shortcut buttons, by the first chord of their sequences
  const active = () => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  function showHold(fam) {
    const list = candidates({mods: [fam], inField: editable(active())});
    if (!list.length) return false;
    view = {kind: 'hold', fam};
    emit('hold', {fam, candidates: list});
    return true;
  }
  const hideHold = () => { if (view?.kind === 'hold') { view = null; emit('hold', null); } };

  /* ---- sequence hints ---- */
  function sequenceDetail(prefix) {
    const list = candidates({prefix}).map(c => ({...c, keys: keys.format(c.next)}));
    return {prefix: keys.format(prefix), raw: prefix, candidates: list};
  }
  function onPending(e) {
    tm.clearTimeout(seqTimer); tm.clearTimeout(deadTimer);
    const d = e.detail;
    if (!d || paused) { if (view?.kind === 'sequence') { view = null; emit('sequence', null); } return; }
    if (d.deadEnd) {
      view = {kind: 'sequence', dead: true};
      emit('sequence', {deadEnd: true, prefix: keys.format(d.prefix)});
      deadTimer = tm.setTimeout(() => { if (view?.dead) { view = null; emit('sequence', null); } }, 1400);
      return;
    }
    seqTimer = tm.setTimeout(() => {
      if (!keys.pending) return;
      view = {kind: 'sequence', prefix: d.prefix};
      emit('sequence', sequenceDetail(d.prefix));
    }, cfg.seqDelay);
  }
  // flags changed: the same overlay, re-read (a chord may have gone live or dead)
  function onLive() {
    if (view?.kind === 'hold') {
      const list = candidates({mods: [view.fam], inField: editable(active())});
      list.length ? emit('hold', {fam: view.fam, candidates: list}) : (emit('hold', null), view = null);
    } else if (view?.prefix != null && keys.pending) emit('sequence', sequenceDetail(view.prefix));
  }

  /** Start listening (hold controller, sequence hints). Returns a function that stops; calls are counted. */
  function start() {
    if (!users++) {
      hold = createHold({
        win, keys, timers: tm, paused: () => paused > 0,
        blocked: () => !!ui.layers.blocking && !cfg.holdOverLayers?.(ui.layers.topModal),
        config: () => ({hold: cfg.holdHints, mod: cfg.holdMod ?? !keys.isMac, delay: cfg.holdDelay}),
        onShow: showHold, onHide: hideHold,
      });
      keys.addEventListener('pending', onPending);
      keys.addEventListener('live', onLive);
    }
    let on = true;
    return () => { if (on) { on = false; if (!--users) teardown(); } };
  }
  function teardown() {
    hold?.dispose(); hold = null;
    keys.removeEventListener('pending', onPending); keys.removeEventListener('live', onLive);
    tm.clearTimeout(seqTimer); tm.clearTimeout(deadTimer);
    view = null;
  }

  Object.defineProperties(t, {
    app: {get: () => app},
    /** Has a hardware keyboard been used this session (see `edit`'s recorder gate)? Emits `keyboard` once. */
    keyboard: {get: () => keyboard},
    hold: {get: () => (hold ? {state: hold.state, fam: hold.fam} : {state: 'idle', fam: null})},
  });
  return Object.assign(t, {
    /** The drivers this keymap works on (commands and flags may be null), and the dodo the editor renders with. */
    keys, commands, flags, dodo, toast,
    load, change, add, remove, reset, restore, validate, candidates, start,
    /** Sets record `id`'s keys (`null` resets it): `change(id, {keys})`. */
    remap: (id, combos) => (combos == null ? reset(id) : change(id, {keys: combos})),
    /** The user's layer as stored: `{change: {id: {keys?, when?}}, add: [{id, command, keys, args?, when?}]}`. */
    user: copy,
    /**
     * Open the editor in a dialog, at `command` when given (its row scrolls into view and its Add button takes
     * focus). Resolves when the dialog closes.
     */
    edit(command) {
      const d = doc.createElement('dialog'), ed = doc.createElement('x3ui-keymap-editor'), f = doc.createElement('form'), hd = doc.createElement('div'), h = doc.createElement('h2'), ok = doc.createElement('button');
      const tr = w => String(ui.i18n.for(d, 'x3ui.keymap')(w));
      h.id = `x3km-${++n}`;
      d.setAttribute('aria-labelledby', h.id);
      f.method = 'dialog';
      f.style.cssText = 'display:grid;gap:var(--x3-space-3);inline-size:min(40rem,100%);--x3km-title:3rem;--x3km-sticky:sticky;--x3km-bg:var(--x3-surface-float);--x3km-pin:calc(var(--x3km-title,2.75rem) + var(--x3-space-5))';
      d.style.paddingBlockStart = '0'; // the pinned title brings its own, so nothing scrolls past above it
      // the title, Done and the editor's filter stay put while the list scrolls (a sheet scrolls as one)
      hd.style.cssText = 'position:sticky;inset-block-start:0;z-index:2;padding-block-start:var(--x3-space-5);display:flex;gap:var(--x3-space-2);align-items:center;box-sizing:content-box;block-size:var(--x3km-title,2.75rem);background:var(--x3-surface-float)';
      h.style.cssText = 'margin:0;flex:1';
      ok.className = 'x3-secondary'; // live-saving: Done is a quiet finish, never the loudest thing in the dialog
      (ui.layers.topModal?.container ?? doc.body).append(d);
      h.textContent = tr('Keyboard shortcuts');
      ok.textContent = tr('Done');
      if (command) ed.setAttribute('command', command);
      hd.append(h, ok);
      f.append(hd, ed);
      d.append(f);
      const shown = ui.dialog(d).show({presentation: 'auto'});
      if (d.querySelector(':scope > .x3-grip')) { // a sheet: the grip pins above the title (it is the way to close), and the title sits under it
        d.firstChild.style.cssText = 'position:sticky;inset-block-start:0;z-index:3;margin:0 -1rem;background:var(--x3-surface-float)';
        hd.style.cssText += ';inset-block-start:2.75rem;padding-block-start:var(--x3-space-2)';
        f.style.setProperty('--x3km-pin', 'calc(2.75rem + var(--x3km-title,2.75rem) + var(--x3-space-2))');
      }
      if (command) ed.reveal?.(command); // after showModal, which moves focus into the dialog
      return shown.then(() => d.remove());
    },
    /** Rects the sequence overlay should not cover while `prefix` (a normalised chord) is pending: the focused element and every `avoid` source's. */
    avoided(prefix) {
      const a = active(), out = a && a !== doc.body ? [a.getBoundingClientRect()] : [];
      for (const f of avoiders) out.push(...f(prefix));
      return out.filter(r => r.width || r.height);
    },
    /** `avoid(fn)`: `fn(prefix) -> DOMRect[]` names what a pending sequence's overlay should stay clear of (the editor lists its shortcuts). Returns the remover. */
    avoid(fn) { avoiders.add(fn); return () => avoiders.delete(fn); },
    /** Add a chord the editor must refuse, with the reason. Returns a function that removes it. */
    reserve(combo, reason) {
      const chords = chordsOf(combo);
      if (!chords || chords.length !== 1) throw new TypeError(`reserve() takes one chord, got "${combo}"`);
      extra.set(chords[0], reason);
      return () => extra.delete(chords[0]);
    },
    /**
     * configure({holdHints, holdMod, holdDelay: {Alt, Mod}, seqDelay, holdOverLayers}) -> the settings.
     * `holdOverLayers(topModal) -> boolean` lets the hold arm under a modal that has its own shortcuts
     * (nook passes "the top modal has a nook scope"); candidates still honour `overLayers`.
     */
    configure(o = {}) {
      if ('holdHints' in o) cfg.holdHints = !!o.holdHints;
      if ('holdMod' in o) cfg.holdMod = o.holdMod == null ? undefined : !!o.holdMod;
      if (o.holdDelay) cfg.holdDelay = {Alt: num(o.holdDelay.Alt, cfg.holdDelay.Alt), Mod: num(o.holdDelay.Mod, cfg.holdDelay.Mod)};
      if ('seqDelay' in o) cfg.seqDelay = num(o.seqDelay, cfg.seqDelay);
      if ('holdOverLayers' in o) cfg.holdOverLayers = typeof o.holdOverLayers === 'function' ? o.holdOverLayers : null;
      return {...cfg, holdMod: cfg.holdMod ?? !keys.isMac, holdDelay: {...cfg.holdDelay}};
    },
    /** Suspend hints while something (the editor's recorder) owns the keyboard. Returns the release. */
    pause() {
      paused++; hold?.cancel(); keys.cancel();
      let on = true;
      return () => { if (on) { on = false; paused--; } };
    },
    dispose() { if (users) { users = 0; teardown(); } added.forEach(off => off()); added.clear(); cleanups.splice(0).forEach(f => f()); },
  });
}

/**
 * The keymap for `ui`: `createKeymap`'s API plus `css: {hints}`; defines `<x3ui-key-hints>` and
 * `<x3ui-keymap-editor>`, which use it. Options as `createKeymap` (`keys`, the keys driver, is required).
 */
export function install(ui, options = {}) {
  return single('keymap', ui, options, () => Object.assign(createKeymap(ui, options), {css: {hints: sheet(ui, HINTS_CSS)}}), win => {
    if (win.customElements.get('x3ui-key-hints')) return;
    win.customElements.define('x3ui-key-hints', makeKeyHints(win));
    win.customElements.define('x3ui-keymap-editor', makeEditor(win));
  });
}

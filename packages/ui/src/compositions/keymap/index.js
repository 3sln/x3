// @3sln/ui/keymap: the UI over the keys driver. `install(ui, {keys})` returns the driver and defines the elements:
//
//   keymap               persistence of user remaps, reserved-key policy, hold + sequence hints
//   <x3ui-key-hints>    one passive overlay for held modifiers and pending sequences
//   <x3ui-keymap-editor> list, record, refuse, swap, reset
//
// Nothing listens to the document until a <x3ui-key-hints> is connected (or start() is called),
// so an app that only wants persistence pays for no event handlers.
import {single, sheet} from '../../internal/driver.js';
import {DEV} from '#dev';
import {editable} from '../../spine/keys.js';
import {storageKey, parseOverrides, stringifyOverrides, webStorage} from './store.js';
import {createHold} from './hold.js';
import {HINTS_CSS, makeKeyHints} from './hints.js';
import {EDITOR_CSS, makeEditor} from './editor.js';

export {storageKey, parseOverrides, stringifyOverrides} from './store.js';
export {createHold} from './hold.js';

const DEAD = /^Alt\+[euin`]$/i;        // Mac: Option + these starts an accent
const TAB_DIGIT = /^Alt\+[1-9]$/;       // Linux browsers switch tabs (ChromeOS: shelf apps) with Alt+digit
const QUICK = /^quick\./;               // the nook's quick slots: Alt+digit is theirs by design
const num = (v, d) => (typeof v === 'number' && v >= 0 && !Number.isNaN(v) ? v : d);

/**
 * @param {object} ui  the install() package (ui.layers, ui.win)
 * @param {{keys: object, storage?: {getItem, setItem, removeItem}|null, timers?: object, tabDigits?: boolean}} options
 *   `keys`: the keys driver this keymap persists, edits and hints for (required).
 *   `tabDigits`: does the browser take Alt+digit here (default: Linux and ChromeOS, never Mac)?
 */
export function createKeymap(ui, {keys, storage, timers, tabDigits} = {}) {
  if (DEV && !keys?.bind) throw new TypeError('@3sln/ui/keymap: install(ui, {keys}) needs the keys driver');
  const win = ui.win, doc = ui.doc;
  const t = new win.EventTarget();
  const emit = (type, detail) => t.dispatchEvent(new win.CustomEvent(type, {detail}));
  const tm = timers ?? {setTimeout: (f, ms) => win.setTimeout(f, ms), clearTimeout: id => win.clearTimeout(id)};
  const store = () => (storage === undefined ? webStorage(win) : storage);
  const cfg = {holdHints: true, holdMod: undefined, holdDelay: {Alt: 450, Mod: 900}, seqDelay: 300, holdUnderModal: null};
  const extra = new Map(); // normalized chord -> reason
  let app = null, overrides = {}, users = 0, hold = null, view = null, seqTimer = 0, deadTimer = 0, paused = 0;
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

  /* ---- persistence ---- */
  function apply(text) {
    const {map, dropped} = text ? parseOverrides(text, refusal) : {map: {}, dropped: []};
    for (const id of Object.keys(overrides)) if (!(id in map)) keys.remap(id, null);
    overrides = map;
    for (const [id, list] of Object.entries(map)) keys.remap(id, list);
    emit('change');
    return {applied: Object.keys(map), dropped};
  }
  function persist() {
    if (app == null) return;
    try {
      const s = store();
      Object.keys(overrides).length ? s?.setItem(storageKey(app), stringifyOverrides(overrides)) : s?.removeItem(storageKey(app));
    } catch { /* quota or blocked: the remap still holds for this session */ }
  }
  /** Load `name`'s remaps (default: `install(document, {app})`'s id). */
  function load(name = ui.app ?? 'app') {
    app = String(name);
    let text = null;
    try { text = store()?.getItem(storageKey(app)); } catch { /* blocked */ }
    return apply(text);
  }
  const onStorage = e => { if (app != null && e.key === storageKey(app)) apply(e.newValue); }; // another tab changed them
  win.addEventListener?.('storage', onStorage);
  cleanups.push(() => win.removeEventListener?.('storage', onStorage));

  function remap(id, combos) {
    if (combos == null) delete overrides[id]; else overrides[id] = [].concat(combos);
    keys.remap(id, combos == null ? null : overrides[id]);
    persist(); emit('change');
  }
  function reset(id) {
    if (id != null) return remap(id, null);
    for (const k of Object.keys(overrides)) keys.remap(k, null);
    overrides = {};
    persist(); emit('change');
  }

  /* ---- candidates for the overlay ---- */
  const labelsOf = () => new Map(keys.list().map(e => [e.id, e]));
  function candidates(o) {
    const meta = labelsOf();
    return keys.candidates(o).map(c => ({...c, whenLabels: meta.get(c.id)?.whenLabels ?? []}));
  }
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
    return {prefix: keys.format(prefix), candidates: list};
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
  // context changed: the same overlay, re-read (a chord may have gone live or dead)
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
        blocked: () => !!ui.layers.blocking && !cfg.holdUnderModal?.(ui.layers.topModal),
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
    hold: {get: () => (hold ? {state: hold.state, fam: hold.fam} : {state: 'idle', fam: null})},
  });
  return Object.assign(t, {
    /** The keys driver this keymap works on. */
    keys,
    load, remap, reset, validate, candidates, start,
    /** The user's remaps as stored: {id: [combos]}. */
    overrides: () => structuredClone(overrides),
    /** Add a chord the editor must refuse, with the reason. Returns a function that removes it. */
    reserve(combo, reason) {
      const chords = chordsOf(combo);
      if (!chords || chords.length !== 1) throw new TypeError(`reserve() takes one chord, got "${combo}"`);
      extra.set(chords[0], reason);
      return () => extra.delete(chords[0]);
    },
    /**
     * configure({holdHints, holdMod, holdDelay: {Alt, Mod}, seqDelay, holdUnderModal}) -> the settings.
     * `holdUnderModal(topModal) -> boolean` lets the hold arm under a modal that has its own shortcuts
     * (nook passes "the top modal has a nook scope"); candidates still honour `inLayer`.
     */
    configure(o = {}) {
      if ('holdHints' in o) cfg.holdHints = !!o.holdHints;
      if ('holdMod' in o) cfg.holdMod = o.holdMod == null ? undefined : !!o.holdMod;
      if (o.holdDelay) cfg.holdDelay = {Alt: num(o.holdDelay.Alt, cfg.holdDelay.Alt), Mod: num(o.holdDelay.Mod, cfg.holdDelay.Mod)};
      if ('seqDelay' in o) cfg.seqDelay = num(o.seqDelay, cfg.seqDelay);
      if ('holdUnderModal' in o) cfg.holdUnderModal = typeof o.holdUnderModal === 'function' ? o.holdUnderModal : null;
      return {...cfg, holdMod: cfg.holdMod ?? !keys.isMac, holdDelay: {...cfg.holdDelay}};
    },
    /** Suspend hints while something (the editor's recorder) owns the keyboard. Returns the release. */
    pause() {
      paused++; hold?.cancel(); keys.cancel();
      let on = true;
      return () => { if (on) { on = false; paused--; } };
    },
    dispose() { if (users) { users = 0; teardown(); } cleanups.splice(0).forEach(f => f()); },
  });
}

/**
 * The keymap for `ui`: `createKeymap`'s API plus `css: {hints, editor}`; defines `<x3ui-key-hints>` and
 * `<x3ui-keymap-editor>`, which use it. Options as `createKeymap` (`keys`, the keys driver, is required).
 */
export function install(ui, options = {}) {
  return single('keymap', ui, options, () => Object.assign(createKeymap(ui, options), {css: {hints: sheet(ui, HINTS_CSS), editor: sheet(ui, EDITOR_CSS)}}), win => {
    if (win.customElements.get('x3ui-key-hints')) return;
    win.customElements.define('x3ui-key-hints', makeKeyHints(win));
    win.customElements.define('x3ui-keymap-editor', makeEditor(win));
  });
}

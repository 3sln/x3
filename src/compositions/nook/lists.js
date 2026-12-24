// Nook's keyboard lists (lazy: loaded the first time Alt+arrow is pressed). The desktop's counterpart of the touch
// strips: Alt+Left/Right opens the quick items as a numbered row, Alt+Up/Down the command groups as a numbered list,
// and the arrow toward the app (inward) on a group opens its items, numbered again. The quick items end in Groups, which opens
// the groups (so do up and down on it). Typing filters the list showing,
// a digit (with nothing typed), Alt+digit, Enter or Space (Alt held or not) picks, Backspace goes back one level, Escape closes everything.
//
// One card at the nook's `hints` anchor holds one `role=menu` that has focus (rows are `aria-activedescendant`
// targets, each with its position, state and reason); focus returns to where it was when the card closes. While it
// is open it owns the keyboard (a capturing listener on the window): arrows, digits, typing, Enter, Backspace and
// Escape are its own, Tab and any other chord close it and go on to their target.
import {sheet} from '../../core/sheet.js';
import {anchors} from '../../internal/anchors.js';
import {inwardOf} from './position.js';
import {valueText} from './model.js';
import {focusTo} from '../../core/focus.js';

export const LISTS_CSS = `
.kn{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;color:var(--x3-fg)}
.kn:not(:popover-open){display:none}
.kn .card{padding:var(--x3-space-2) 0;border-radius:var(--x3-radius-float);background:var(--x3-surface-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui);min-inline-size:14rem;max-inline-size:min(42rem,calc(100vw - 16px))}
.kn .hd{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3) var(--x3-space-1);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.kn .hd b{font-weight:600;color:var(--x3-fg)}
.kn .hd u{margin-inline-start:auto;text-decoration:none;font-family:var(--x3-font-mono);color:var(--x3-fg)}
.kn .hd u:empty{display:none}
.kn .bk{display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;margin-block:calc(-1 * var(--x3-space-2));margin-inline-start:calc(-1 * var(--x3-space-2));padding:0;border:0;border-radius:var(--x3-radius-2);background:none;color:inherit;cursor:pointer}
.kn .bk[hidden]{display:none}:dir(rtl) .kn .bk x3-icon{scale:-1 1}
.kn [role=menu]{display:grid;margin:0;padding:0 var(--x3-space-1);max-block-size:min(22rem,60vh);overflow:auto;outline:none}
.kn [role=menu].row{display:flex;flex-wrap:nowrap;overflow:hidden;padding:0 var(--x3-space-2)}
.kn .r{display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:2.25rem;padding:0 var(--x3-space-2);border-radius:calc(var(--x3-radius-float) - var(--x3-space-1));cursor:pointer}
.kn .r i{flex:none;inline-size:1rem;font:var(--x3-weight-regular) .75rem/1 var(--x3-font-mono);font-style:normal;color:var(--x3-fg-muted);text-align:center}
.kn .r span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kn .r small{flex:none;color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.kn .r[aria-disabled=true]{opacity:.5}
.kn .r[data-cur]{background:var(--x3-surface-3);outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:-1px}
.kn .r[aria-checked=true] small{color:var(--x3-accent)}
.kn .row .r{flex:0 0 4.5rem;display:grid;justify-items:center;align-content:start;gap:var(--x3-space-1);padding:var(--x3-space-2) var(--x3-space-1) var(--x3-space-1);--x3-icon-size:1.35rem;border-radius:calc(var(--x3-radius-float) - var(--x3-space-2))}
.kn .row .r span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:anywhere;line-height:1.25;text-align:center;font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.kn .none{padding:var(--x3-space-2) var(--x3-space-3);color:var(--x3-fg-muted)}
@media (forced-colors:active){.kn .card{border:1px solid CanvasText;box-shadow:none}.kn .r[data-cur]{outline:2px solid Highlight}}
`;

const ITEM = 72, PAD = 16; // a row tile and the card's padding, in px: as many as fit

/** The element holding focus, through shadow roots (what the lists give focus back to). */
const deepActive = doc => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

/**
 * Keyboard lists for `nook`. `ctx`: `{ui, quick(i, source), ask(state, source), speak(text), hide()}` from the desktop
 * layer: `quick` runs quick slot i the way Alt+digit does, `ask` presents a command that asks, `hide` puts the hold row away.
 * Returns `{open(kind), close(), isOpen}`.
 */
export function lists(nook, {ui, quick, ask, speak, hide}) {
  const win = ui.win, doc = ui.doc, root = nook.root, T = (s, p) => String(nook.t(s, p));
  const el = (tag, cls, ...kids) => { const n = doc.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const sheet = LISTS_SHEET(ui.doc);
  let card = null, menu = null, title = null, typed = null, bk = null, ac = null, ix = null, back = null;
  let level = null, filter = '', at = 0, group = null; // level: 'quick' | 'groups' | 'items'; group: the name of the open group
  let via = false; // the groups were opened from the quick items' Groups: Back returns there
  let shownRows = [];

  const rtl = () => nook.matches(':dir(rtl)');
  // the arrow toward the app: a side spot's own, else the inline-end one
  const inward = () => { const x = inwardOf(nook.position).x; return (x ? x > 0 : !rtl()) ? 'ArrowRight' : 'ArrowLeft'; };

  /** The rows of the level showing now, filtered: `{label, icon, state, group?}`. */
  function rows() {
    const q = filter.trim().toLowerCase();
    let list;
    if (level === 'quick') list = [...nook.quick().map((s, i) => ({s, i})), ...(nook.groups().length ? [{g: {label: T('Groups'), icon: 'layers'}}] : [])];
    else if (level === 'groups') list = nook.groups().map(g => ({g}));
    else list = (nook.groups().find(g => g.name === group)?.items ?? []).map(s => ({s: nook.item(s.name) ?? s}));
    return list.filter(r => !q || String((r.s ?? r.g).label ?? '').toLowerCase().includes(q));
  }
  const valueOf = s => valueText(s, (f, v) => nook.fields.format(f, v));
  const heading = () => (level === 'quick' ? T('Quick items') : level === 'groups' ? T('Groups') : String(nook.groups().find(g => g.name === group)?.label ?? ''));

  function render() {
    if (!card) return;
    shownRows = rows();
    at = Math.max(0, Math.min(at, shownRows.length - 1));
    const row = level === 'quick';
    const fit = row ? Math.max(1, Math.floor((Math.min(672, win.innerWidth - 16) - PAD) / ITEM)) : 9;
    menu.className = row ? 'row' : '';
    menu.setAttribute('aria-label', heading());
    menu.setAttribute('aria-orientation', row ? 'horizontal' : 'vertical');
    const n = shownRows.length;
    menu.replaceChildren(...shownRows.map((r, i) => {
      const s = r.s ?? r.g, g = !!r.g, v = !g && valueOf(s);
      const icon = el('x3-icon');
      if (s.icon) icon.setAttribute('key', s.icon);
      const b = el('div', 'r', ...(row ? [icon, el('i', '', i < fit && i < 9 && !g ? String(i + 1) : ''), el('span', '', String(s.label ?? ''))]
        : [el('i', '', i < 9 ? String(i + 1) : ''), icon, el('span', '', String(s.label ?? '')), ...(v ? [el('small', '', v)] : []), ...(g ? [el('small', '', '›')] : [])]));
      b.id = `kn-${i}`;
      b.setAttribute('role', s.type === 'toggle' ? 'menuitemcheckbox' : 'menuitem');
      if (s.type === 'toggle') b.setAttribute('aria-checked', String(!!s.value));
      b.setAttribute('aria-posinset', String(i + 1));
      b.setAttribute('aria-setsize', String(n));
      if (g) b.setAttribute('aria-haspopup', 'menu');
      if (!g && !s.enabled) { b.setAttribute('aria-disabled', 'true'); b.title = String(s.unavailable ?? ''); }
      if (g && s.items) b.setAttribute('aria-label', `${s.label}, ${T('{n} items', {n: s.items.length})}`);
      else if (!g && !s.enabled && s.unavailable) b.setAttribute('aria-label', `${s.label}, ${s.unavailable}`);
      if (i === at) b.dataset.cur = '';
      b.addEventListener('click', () => { at = i; pick(i); });
      return b;
    }), ...(n ? [] : [el('div', 'none', T('Nothing matches'))]));
    if (n) { menu.setAttribute('aria-activedescendant', `kn-${at}`); menu.children[at]?.scrollIntoView?.({block: 'nearest', inline: 'nearest'}); } else menu.removeAttribute('aria-activedescendant');
    title.textContent = heading();
    bk.hidden = level === 'quick' || (level === 'groups' && !via);
    bk.setAttribute('aria-label', T('Back'));
    typed.textContent = filter;
    anchors(ui).place(card, 'hints', {shape: row ? 'row' : 'column'});
  }

  function enter(next, {g = group, keep = false} = {}) {
    level = next; group = g;
    if (!keep) { filter = ''; at = 0; }
    render();
  }

  function open(kind) {
    if (!nook.handle) return false;
    const was = level;
    if (was === kind) return true;
    const list = kind === 'quick' ? nook.quick() : nook.groups();
    if (!list.length) { speak(T(kind === 'quick' ? 'No quick items' : 'No groups')); return false; }
    if (!card) {
      hide();
      back = deepActive(doc);
      if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      ix = nook.interaction();
      ac = new win.AbortController();
      ix.signal.addEventListener('abort', () => close(false));
      card = el('div', 'kn');
      card.setAttribute('popover', 'manual');
      card.dataset.x3Layer = 'none'; // never a layer: it blocks nothing and nothing suspends it
      menu = el('div');
      menu.setAttribute('role', 'menu');
      menu.tabIndex = -1;
      title = el('b');
      typed = el('u');
      typed.setAttribute('aria-hidden', 'true');
      bk = el('button', 'bk', el('x3-icon')); // one level back (Backspace does the same)
      bk.type = 'button';
      bk.firstChild.setAttribute('key', 'back');
      bk.tabIndex = -1; // the list keeps the keyboard
      bk.addEventListener('click', () => { up(); focusTo(menu, {preventScroll: true, quiet: true}); });
      card.append(el('div', 'card', el('div', 'hd', bk, title, typed), menu));
      root.append(card);
      card.showPopover();
      const on = (t, type, fn) => t.addEventListener(type, fn, {capture: true, signal: ac.signal});
      on(win, 'keydown', onKey);
      on(win, 'pointerdown', e => { if (!e.composedPath().includes(card)) close(false); });
      on(win, 'blur', e => { if (e.target === win) close(false); });
      on(win, 'resize', render);
      const offs = [nook.listen('change', render), nook.listen('registry', render)];
      ac.signal.addEventListener('abort', () => offs.forEach(f => f()));
      enter(kind);
      focusTo(menu, {preventScroll: true, quiet: true});
      return true;
    }
    via = false;
    enter(kind);
    return true;
  }

  /** Close everything. `refocus` false when focus went elsewhere on its own (a click, a blur). */
  function close(refocus = true) {
    if (!card) return;
    const c = card, b = back;
    card = menu = title = typed = null; level = null; group = null; via = false; filter = ''; at = 0; shownRows = []; back = null;
    ac.abort(); ix.end(); ac = ix = null;
    if (c.matches(':popover-open')) c.hidePopover();
    c.remove();
    if (refocus && b?.isConnected) focusTo(b, {preventScroll: true});
  }

  /** Activate row i: a group opens, a quick item or command runs (and the lists close; one that asks is asked afterwards). */
  function pick(i) {
    const r = shownRows[i];
    if (!r) return;
    if (r.g) { via ||= level === 'quick'; enter(level === 'quick' ? 'groups' : 'items', {g: r.g.name}); return speak(`${r.g.label}`); }
    const s = r.s;
    if (!s.enabled) { speak(`${s.label}: ${s.unavailable}`); return; }
    const q = level === 'quick';
    close();
    if (q) return void quick(r.i, 'list');
    nook.runState(s, {source: 'list'}).then(res => res?.expand && ask(res.expand, 'list'));
  }

  /** One level back, on what led here: a group's items to the groups, the groups to the quick items they were opened from. */
  function up() {
    const items = level === 'items';
    enter(items ? 'groups' : 'quick', {keep: true});
    at = items ? Math.max(0, nook.groups().findIndex(g => g.name === group)) : rows().length - 1;
    if (!items) via = false;
    render();
  }

  // a digit picks the row it numbers (the quick items' Groups has none)
  const digit = i => { if (shownRows[i] && !(level === 'quick' && shownRows[i].g)) pick(i); };

  const MOVE = {quick: ['ArrowLeft', 'ArrowRight'], groups: ['ArrowUp', 'ArrowDown'], items: ['ArrowUp', 'ArrowDown']};
  function onKey(e) {
    if (!card) return;
    const {key} = e;
    if (e.isComposing || key === 'Process' || e.keyCode === 229) return;
    if (/^(Alt|Shift|Control|Meta|AltGraph|CapsLock)$/.test(key)) return;
    const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const chord = e.ctrlKey || e.metaKey || e.getModifierState?.('AltGraph');
    const arrow = /^Arrow(Up|Down|Left|Right)$/.test(key);
    if (key === 'Escape') { take(); return close(); }
    // Enter and Space pick with Alt still down from the arrows, as the arrows go on working (Option+Space types a no-break space on a Mac);
    // the press's own repeats do not, so holding it in a group never runs that group's first item
    const go = key === 'Enter' || (e.code === 'Space' || key === ' ') && (e.altKey || !filter);
    if (go && !chord) { take(); if (!e.repeat) pick(at); return; }
    if (chord || key === 'Tab' || (e.altKey && !arrow && key !== 'Backspace' && !/^Digit[1-9]$/.test(e.code))) return close(); // another chord or Tab: not ours
    if (key === 'Backspace') {
      take();
      if (filter) { filter = filter.slice(0, -1); at = 0; render(); } else if (level === 'items' || via) up(); else close();
      return;
    }
    if (e.altKey && /^Digit[1-9]$/.test(e.code)) { take(); digit(+e.code.slice(5) - 1); return; }
    if (arrow) {
      take();
      const [prev, next] = MOVE[level], vertical = key === 'ArrowUp' || key === 'ArrowDown';
      if (key === prev || key === next) { if (shownRows.length) { at = (at + (key === next ? 1 : -1) + shownRows.length) % shownRows.length; render(); } }
      else if (level === 'groups' && !vertical && key === inward()) { if (shownRows[at]) pick(at); } // slide inward: expand the group
      else if (level === 'quick' && shownRows[at]?.g) pick(at); // up or down on Groups
      else if (e.altKey && level !== 'items') open(vertical ? 'groups' : 'quick'); // Alt along the other axis: the other list
      return;
    }
    if (key === 'Home' || key === 'End') { take(); at = key === 'Home' ? 0 : shownRows.length - 1; render(); return; }
    if (!filter && /^[1-9]$/.test(key) && !e.altKey) { take(); return digit(key - 1); } // the number beside a row picks it (once a filter is typed, digits filter)
    if (key.length === 1 && !e.altKey) { take(); filter += key; at = 0; render(); speak(T('{n} matches', {n: shownRows.length})); return; }
    take(); // anything else is not for the page while the list has the keyboard
  }

  return {open, close, get isOpen() { return !!card; }, get level() { return level; }};
}

// the sheets (one copy per document)
const LISTS_SHEET = /* @__PURE__ */ sheet(LISTS_CSS);

// @3sln/x3/toolbar: <x3-toolbar>, a row of actions that folds the least important into a "more" menu.
//
//   <x3-toolbar aria-label="Format">
//     <button data-command="bold" data-priority="3">...</button>
//     <hr>
//     <button data-command="link">...</button>
//   </x3-toolbar>
//
// Light-DOM children are the items. A `<button>` may fold: `data-priority` (a number, default 0, higher
// stays longer) decides the order of loss, and the fill is strict (the first item that does not fit stops
// it), so what folds is predictable. Visible items never reorder; ties fold last-in-DOM first. Other
// children (select, range, fields) are pinned and never fold. An `<hr>` collapses when a neighbour folds.
// Folded buttons are mirrored into an `x3-menu` (labelled from aria-label or text, a toggle becomes a
// menuitemcheckbox (menuitemradio for a choice button), a click calls `.click()` on the original), so a `commands.bind`-ed button and its
// menu entry share one command and one state. A child with `data-command="name"` is bound by the toolbar
// (to its document's `ui.commands`).
//
// Width: the bar is `contain: inline-size`, so its width comes from its container (a grid track, a % or
// auto-width parent, a flex item with `flex:1`), never from its items. Item widths are measured once (and on
// `refresh()`, slotchange, or an item turning visible by CSS); a resize folds arithmetically against the
// available width, so the fold is stable and never oscillates. A folded button's disabled reason shows in the
// tooltip; its menu row stays on one line and carries the reason as its description and tooltip, and pressing it shows
// the reason in the menu's status line. Its shortcut shows as the row's hint.
//
// Roving tabindex: one tab stop; arrows (RTL-aware), Home and End move across visible controls and the
// "more" button; ArrowDown on it opens the menu. Fields keep their own arrows (a `select` keeps only Up and
// Down) and stay in the tab order. If More goes away while it (or its menu) has focus, focus moves on to the
// button that was focused in the menu, else the last control.
// The tab stop always sits on a rendered control (one hidden by CSS or `hidden`, or removed, hands it on).
// `refresh()` re-measures (after fonts or labels change). Children hidden by CSS (not just `hidden`) are skipped.
// Event `x3-overflow` {folded} when the set changes (bubbles, composed). A disabled entry renders dimmed.
// `install(ui)` defines the element and returns the driver: {dispose()}.
import {single, uiOf, driverOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm, states as x3States, focus as x3Focus, kbd as x3Kbd, buttons as x3Buttons, hidden as x3Hidden, menu as x3Menu} from '../../core/sheets.js';
import {i18n} from '../../core/i18n.js';
import {fillMenu} from '../../core/menu.js';
import {touch} from '../../core/tokens.js';
import {showAria} from '../../core/keys-display.js';
import {focusTo} from '../../core/focus.js';

// CSS notes: pinned fields may shrink so More stays inside the bar (they measure at natural width; the fold keeps them above a
// readable floor or hides them); `!important` on the hr and the disabled button because the page's own rules (outer context) would beat ::slotted;
// menu entries live in this shadow tree, so these beat the menu's ::slotted base styles; an unavailable row or button dims its label and
// icon only (never its focus ring or reason: a quiet button dims by colour, not opacity); plain rows keep the check gutter when any row is checkable.
export const TOOLBAR_CSS = `
:host{display:flex;align-items:center;gap:var(--x3-space-1);min-inline-size:max(var(--x3-control-h),var(--x3-hit));max-inline-size:100%;overflow:clip;overflow-clip-margin:4px;contain:inline-size}
slot{display:contents}
::slotted(*){flex:none}
::slotted(:is(select,x3-select,textarea,input)){flex:0 1 auto;min-inline-size:0}
:host(:state(measuring)) ::slotted(:is(select,x3-select,textarea,input)){flex:none}
::slotted([hidden]),.more[hidden]{display:none!important}
::slotted(hr){align-self:stretch!important;block-size:auto!important;inline-size:calc(var(--x3-space-3) - 2 * var(--x3-space-1))!important;margin:0!important;border:0!important;background:none!important}
::slotted(x3-select){--x3sel-line:transparent;--x3sel-bg:transparent;--x3sel-hover:linear-gradient(var(--x3-state-hover),var(--x3-state-hover))}
.more{flex:none}
::slotted(.x3-quiet[aria-disabled=true]){opacity:1!important;color:var(--x3-fg-disabled)!important}
x3-menu>:is(:disabled,[aria-disabled=true]){cursor:default}
x3-menu>:is(:disabled,[aria-disabled=true]) :is(.t>:first-child,x3-icon){opacity:.5}
x3-menu>.status{padding:var(--x3-space-2) var(--x3-space-3);font-size:var(--x3-text-xs);color:var(--x3-fg-muted);text-transform:none}
x3-menu>.status:empty{display:none}
x3-menu:has(>[aria-checked])>button:not([aria-checked])::before{content:"";inline-size:var(--x3-icon-size);flex:none}
.t{display:flex;flex-direction:column;min-inline-size:0;text-align:start}
.why{font-size:var(--x3-text-xs);color:var(--x3-fg-muted);white-space:normal}
${touch(':host{min-block-size:var(--x3-hit)}::slotted(button),.more{min-block-size:var(--x3-hit);min-inline-size:var(--x3-hit)}')}
`;

const FIELD = 'select,x3-select,textarea,input:not([type=button],[type=checkbox])';
const STOP = 'button,a[href],[tabindex],[role=button],select,x3-select,textarea,input';
const isSep = k => k.localName === 'hr' || k.getAttribute('role') === 'separator';
const labelOf = b => b.getAttribute('aria-label') || (/^(x3-)?select$/.test(b.localName) ? b.labels?.[0]?.textContent ?? '' : b.textContent).trim();
/** A single choice (a native select or an x3-select) as rows: `{text, selected, disabled, pick()}`; null for anything else. */
const choicesOf = (k, win) => {
  if (k.localName === 'x3-select') return k.choices.map(c => ({text: c.label, selected: String(c.value) === String(k.value), disabled: c.disabled, pick: () => k.choose(c.value)}));
  if (k.localName !== 'select' || k.multiple) return null;
  return [...k.options].map(o => ({text: o.text, selected: o.selected, disabled: o.disabled, pick: () => { o.selected = true; for (const t of ['input', 'change']) k.dispatchEvent(new win.Event(t, {bubbles: true})); }}));
};
const folded = new WeakSet(); // children a toolbar hid (an author's own `hidden` is left alone)

/** The toolbar driver for `ui`: defines `<x3-toolbar>`; `{dispose()}`. */
export function install(ui, options = {}) {
  return single('toolbar', ui, options, () => ({dispose() {}}), define);
}

function define(win) {
  if (win.customElements.get('x3-toolbar')) return;
  win.customElements.define('x3-toolbar', class X3Toolbar extends win.HTMLElement {
    #more; #menu; #ro; #int = null; #pairs = []; #sig = null; #active = null; #w = -1; #items = []; #skipped = []; #wd = new Map(); #moreW = 0; #gap = 0; #kids = 0; #tipped = new WeakSet(); #binds = new Map(); #warned = false; #warnedW = false; #offCmd; #unwatch; #raf = 0; #ui = null; #cmds = null; #fl = new Map(); #h = 0; #mem = false; #typed = ''; #typedAt = 0; #warnedF = false;
    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      const root = this.attachShadow({mode: 'open'});
      root.innerHTML = '<slot></slot><button class="x3-quiet more" part="more" aria-haspopup="menu" aria-expanded="false" hidden><x3-icon key="more"></x3-icon></button><x3-menu part="menu" placement="bottom-end"></x3-menu>';
      this.#more = root.querySelector('.more');
      this.#menu = root.querySelector('x3-menu');
      root.querySelector('slot').addEventListener('slotchange', () => this.refresh());
      this.#more.addEventListener('click', () => this.#menu.toggle(this.#more));
      this.#menu.addEventListener('toggle', e => {
        this.#more.setAttribute('aria-expanded', String(e.newState === 'open'));
        if (e.newState === 'open') { this.#sync(); this.#menu.lastChild.textContent = ''; }
      });
      this.addEventListener('keydown', e => this.#key(e));
      this.#menu.addEventListener('keydown', e => this.#menuKey(e), true);
      this.#menu.addEventListener('click', e => { // pressing an unavailable row says why (the only route on touch)
        const row = e.target.closest?.('x3-menu>[aria-disabled=true]');
        this.#menu.lastChild.textContent = row ? row.getAttribute('aria-description') ?? '' : '';
      });
      this.addEventListener('focusin', e => {
        const t = e.composedPath()[0];
        if (this.#stops().includes(t)) { this.#active = t; this.#mem = true; }
        this.#rove();
      });
      this.addEventListener('focusout', e => this.#rove(!this.contains(e.relatedTarget)));
      this.addEventListener('change', e => { if (/^(x3-)?select$/.test(e.target.localName)) this.refresh(); }); // the value (and so the floor) changed
    }
    /** The buttons currently folded into the menu. */
    get folded() { return this.#pairs.map(p => p[1]); }
    connectedCallback() {
      const ui = this.#ui = uiOf(this);
      if (!ui) return;
      const driver = driverOf('toolbar', this), cmds = this.#cmds = ui.commands;
      const r = this.shadowRoot; // More and its menu (the folded items, their shortcuts and checked marks)
      r.adoptedStyleSheets = [x3Norm(r), x3States(r), x3Focus(r), x3Kbd(r), x3Buttons(r), x3Hidden(r), x3Menu(r), TOOLBAR_SHEET(r)];
      if (!this.hasAttribute('role')) this.setAttribute('role', 'toolbar');
      const label = () => {
        const text = i18n.text(this, tr => tr('More actions'), 'x3');
        this.#menu.setAttribute('label', this.getAttribute('aria-label') || text); // the sheet's header
        this.#more.setAttribute('aria-label', text);
      };
      label();
      this.#unwatch = i18n.watch(this, label);
      const onCmd = () => queueMicrotask(() => this.#sync()); // after the commands' own repaint of the buttons
      cmds.addEventListener('change', onCmd);
      this.#offCmd = () => cmds.removeEventListener('change', onCmd);
      // The bar's width comes from its container (contain: inline-size), so folding never changes it: a resize
      // only folds again against the cached item widths. Folding can change the bar's height, hence next frame.
      this.#ro = new win.ResizeObserver(() => {
        if (this.clientWidth === this.#w || this.#raf) return;
        this.#raf = win.requestAnimationFrame(() => { this.#raf = 0; this.#stale() ? this.refresh() : this.#fold(this.#focus()); });
      });
      this.#ro.observe(this);
      win.document.fonts?.ready.then(() => this.refresh());
      this.refresh();
    }
    disconnectedCallback() {
      this.#ro?.disconnect(); this.#offCmd?.(); this.#unwatch?.();
      win.cancelAnimationFrame(this.#raf); this.#raf = 0;
      for (const b of this.#binds.values()) b.off();
      this.#binds.clear();
    }

    /** Re-measure and re-fold; call after labels, fonts or `data-priority` change. */
    refresh() {
      if (!this.isConnected || !this.#ui) return;
      const kids = [...this.children];
      for (const k of kids) { // bind data-command buttons once per name
        if (isSep(k) && !k.hasAttribute('aria-orientation')) k.setAttribute('aria-orientation', 'vertical'); // a divider in a horizontal bar
        const name = k.getAttribute('data-command'), had = this.#binds.get(k);
        if (had && had.name !== name) { had.off(); this.#binds.delete(k); }
        if (name && this.#cmds && !this.#binds.has(k) && k.localName === 'button') this.#binds.set(k, {name, off: this.#cmds.bind(k, name)});
      }
      const focus = this.#focus();
      // Measure at natural widths, once: containment keeps the bar's own width independent of its items.
      for (const k of kids) if (folded.delete(k)) k.hidden = false;
      this.#items = kids.filter(k => !k.hidden && k.checkVisibility()); // CSS-hidden children (e.g. a :state() recipe) neither fold nor mirror
      this.#skipped = kids.filter(k => !k.hidden && !this.#items.includes(k));
      this.#kids = kids.length;
      this.#gap = parseFloat(getComputedStyle(this).columnGap) || 0;
      this.#more.hidden = false;
      this.#int?.states.add('measuring');
      const outer = k => { // border box plus inline margins
        const c = getComputedStyle(k);
        return k.getBoundingClientRect().width + (parseFloat(c.marginInlineStart) || 0) + (parseFloat(c.marginInlineEnd) || 0);
      };
      this.#moreW = outer(this.#more);
      this.#wd = new Map(this.#items.map(k => [k, outer(k)]));
      this.#h = Math.max(0, ...this.#items.map(k => k.getBoundingClientRect().height));
      this.#int?.states.delete('measuring');
      // A field's floor: about four characters; a select's is what its selected text, padding and chevron need.
      const em = 4 * parseFloat(getComputedStyle(this).fontSize), cx = this.ownerDocument.createElement('canvas').getContext('2d');
      this.#fl = new Map(this.#items.filter(k => k.matches(FIELD)).map(k => {
        const ch = choicesOf(k, win);
        if (!ch?.length || !cx) return [k, em];
        const c = getComputedStyle(k), w = o => cx.measureText(o.text).width;
        cx.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
        return [k, Math.ceil(this.#wd.get(k) - Math.max(...ch.map(w)) + w(ch.find(o => o.selected) ?? ch[0]))];
      }));
      this.#fold(focus);
    }

    /** Has anything changed that the cached widths cannot know (children, a CSS-hidden item turning visible)? */
    #stale() {
      return this.children.length !== this.#kids || this.#items.some(k => k.parentNode !== this || (!folded.has(k) && !k.checkVisibility())) || this.#skipped.some(k => k.parentNode !== this || k.checkVisibility());
    }

    /** What holds focus now: a slotted control, More, or an entry of the open menu (its index). */
    #focus() {
      const at = this.shadowRoot.activeElement, el = this.getRootNode().activeElement;
      if (at && (at === this.#more || this.#menu.contains(at))) return {more: true, entry: this.#pairs.findIndex(p => p[0] === at)};
      return {el: el && el.parentNode === this ? el : null};
    }

    /** Fold the cached items against the available width: a pure function of the width, so it is stable. */
    #fold(focus) {
      const items = this.#items.filter(k => k.parentNode === this), wd = this.#wd, gap = this.#gap, moreW = this.#moreW;
      const avail = this.#w = this.clientWidth;
      // The visible list for a keep set: a separator survives only between two kept neighbours.
      const shown = keep => {
        const out = [];
        for (const k of items) {
          if (isSep(k)) { if (out.length && !isSep(out.at(-1))) out.push(k); } else if (keep.has(k)) out.push(k);
        }
        while (out.length && isSep(out.at(-1))) out.pop();
        return out;
      };
      const width = (list, extra, floor) => list.reduce((s, k) => s + (floor && k.matches(FIELD) ? Math.min(wd.get(k), this.#fl.get(k)) : wd.get(k)), extra) + gap * (list.length - 1 + (extra ? 1 : 0));
      let keep = new Set(items);
      if (width(shown(keep), 0) > avail + 0.5) {
        const canFold = k => k.localName === 'button';
        keep = new Set(items.filter(k => !canFold(k)));
        const order = items.filter(canFold).map((k, i) => [k, i, +k.dataset.priority || 0]).sort((a, b) => b[2] - a[2] || a[1] - b[1]);
        for (const [k] of order) {
          const trial = new Set(keep).add(k);
          if (width(shown(trial), moreW) > avail + 0.5) break; // strict: the first that does not fit stops the fill
          keep = trial;
        }
      }
      // Fields shrink to their floor to keep More inside the bar; when even that does not fit, the last ones leave
      // (a select becomes a submenu of More, any other field just hides).
      if (items.some(k => k.localName === 'button' && !isSep(k) && !keep.has(k)) || width(shown(keep), 0, true) > avail + 0.5) {
        const fields = items.filter(k => k.matches(FIELD) && keep.has(k));
        while (fields.length && width(shown(keep), moreW, true) > avail + 0.5) keep.delete(fields.pop());
      }
      const vis = new Set(shown(keep));
      const entries = []; // menu content in DOM order, '-' where a separator folded between entries
      const origs = [];
      for (const k of items) {
        if (vis.has(k)) { if (folded.delete(k)) k.hidden = false; continue; }
        folded.add(k);
        k.hidden = true;
        if (isSep(k)) { if (entries.length && entries.at(-1) !== '-') entries.push('-'); continue; }
        const rows = choicesOf(k, win);
        if (rows) { // a choice in a submenu: radio items, the current one checked
          origs.push(k);
          entries.push({label: labelOf(k), items: rows.map(o => ({label: o.text, checked: o.selected, disabled: o.disabled, run: o.pick}))});
          continue;
        }
        if (k.localName !== 'button') { // any other field that cannot keep its floor just hides
          if (this.#ui.dev && !this.#warnedF) { this.#warnedF = true; console.warn('x3-toolbar: a field is hidden (too narrow; only a select folds into More)', k); }
          continue;
        }
        origs.push(k);
        entries.push({label: labelOf(k), icon: k.querySelector('x3-icon')?.getAttribute('key'), run: () => k.click()}); // an unavailable command refuses itself (`ui.commands`' `refused`)
      }
      while (entries.at(-1) === '-') entries.pop();
      const moreGone = !origs.length;
      const sig = origs.map(k => items.indexOf(k)).join();
      const old = this.#pairs;
      this.#more.hidden = moreGone;
      this.#more.style.minBlockSize = vis.size ? '' : `${this.#h}px`; // the bar keeps its height when only More is left
      if (sig !== this.#sig) {
        this.#sig = sig;
        fillMenu(this.#menu, entries);
        this.#menu.append(Object.assign(this.#menu.ownerDocument.createElement('div'), {className: 'status'}));
        for (const b of this.#menu.querySelectorAll(':scope > button')) { // label and reason share one text column
          const t = b.ownerDocument.createElement('span'), l = b.querySelector('span');
          t.className = 't';
          l.replaceWith(t);
          t.append(l, Object.assign(b.ownerDocument.createElement('span'), {className: 'why', ariaHidden: 'true'})); // the reason is the description's, not the name's
        }
        const btns = [...this.#menu.children].filter(c => c.localName === 'button');
        this.#pairs = origs.map((k, i) => [btns[i], k]);
        this.dispatchEvent(new win.CustomEvent('x3-overflow', {bubbles: true, composed: true, detail: {folded: this.folded}}));
      }
      this.#sync();
      this.#rove();
      // Focus never falls to the page. A folded button hands it to More. With the menu open, the focused row
      // stays on its source's row; if that source left More, it goes to the button now visible and the menu
      // closes; when More goes, to the last control.
      const was = old[focus.entry]?.[1], row = was && this.#pairs.find(p => p[1] === was)?.[0];
      const to = focus.el && folded.has(focus.el) ? this.#more
        : focus.more && focus.entry >= 0 ? (row ?? (was && !folded.has(was) ? was : this.#stops().at(-1)))
        : focus.more && moreGone ? this.#stops().at(-1) : null;
      if (moreGone || (focus.entry >= 0 && !row)) this.#menu.hide();
      if (to) focusTo(to, {preventScroll: true});
      if (this.#ui.dev && !this.#warnedW && items.some(k => k.localName === 'button') && avail <= parseFloat(getComputedStyle(this).minInlineSize) + 0.5) {
        this.#warnedW = true;
        console.warn('x3-toolbar: at its minimum width, all folded (in a flex row, give it flex: 1)', this);
      }
      if (this.#ui.dev && !this.#warned && !origs.length) {
        const max = this.#ui.env().compact ? 3 : 7;
        if (items.filter(k => !isSep(k)).length > max) {
          this.#warned = true;
          console.warn(`x3-toolbar: over ${max} visible actions (lower some data-priority)`, this);
        }
      }
    }

    /** Repaint the menu entries from their originals (label, pressed, disabled, reason, shortcut) and the tooltips. */
    #sync() {
      for (const [e, o] of this.#pairs) {
        e.querySelector('span span').textContent = labelOf(o);
        // a choice button (`<button value>`) is one of a set: menuitemradio; a plain toggle is a checkbox
        if (o.hasAttribute('aria-pressed')) { e.setAttribute('role', o.hasAttribute('value') ? 'menuitemradio' : 'menuitemcheckbox'); e.setAttribute('aria-checked', o.getAttribute('aria-pressed')); }
        e.disabled = o.disabled;
        const rows = choicesOf(o, win);
        if (rows) [...e.nextElementSibling.children].forEach((r, i) => { r.setAttribute('role', 'menuitemradio'); r.setAttribute('aria-checked', String(!!rows[i]?.selected)); });
        const off = o.getAttribute('aria-disabled') === 'true', why = o.getAttribute('aria-description');
        if (off) e.setAttribute('aria-disabled', 'true'); else e.removeAttribute('aria-disabled');
        if (why) e.setAttribute('aria-description', why); else e.removeAttribute('aria-description');
        e.querySelector('.why').textContent = rows ? rows.find(r => r.selected)?.text ?? '' : ''; // a select shows its current value
        if (off && why) e.setAttribute('data-tip', why); else e.removeAttribute('data-tip'); // the reason is not a second line
        const keys = o.getAttribute('aria-keyshortcuts');
        let kbd = e.querySelector('kbd');
        if (!keys) { kbd?.remove(); e.removeAttribute('aria-keyshortcuts'); } else {
          if (!kbd) { kbd = e.appendChild(e.ownerDocument.createElement('kbd')); kbd.ariaHidden = 'true'; }
          kbd.textContent = showAria(keys, this);
          e.setAttribute('aria-keyshortcuts', keys);
        }
      }
      for (const k of this.children) { // the tooltip names the reason too: "Undo — Nothing to undo"
        const why = k.localName === 'button' && k.getAttribute('aria-disabled') === 'true' && k.getAttribute('aria-description');
        if (why) { k.setAttribute('data-tip', `${labelOf(k)} — ${why}`); this.#tipped.add(k); }
        else if (this.#tipped.delete(k)) k.removeAttribute('data-tip');
      }
    }

    /** Arrows and typeahead in the menu also reach rows that are unavailable (aria-disabled): the reason can be found; they never run. */
    #menuKey(e) {
      const t = e.composedPath()[0];
      if (e.ctrlKey || e.altKey || e.metaKey || (t !== this.#menu && t.parentNode !== this.#menu)) return; // a submenu keeps its own keys
      const rows = [...this.#menu.children].filter(c => c.localName === 'button' && !c.disabled);
      if (!rows.some(r => r.getAttribute('aria-disabled') === 'true')) return;
      const at = rows.indexOf(this.shadowRoot.activeElement), arrow = /^(ArrowDown|ArrowUp|Home|End)$/.test(e.key);
      let n;
      if (arrow && !e.shiftKey) n = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? (at < 0 ? -1 : at - 1) : e.key === 'Home' ? 0 : -1;
      else if (e.key.length === 1 && /\S/.test(e.key)) {
        const now = performance.now();
        this.#typed = (now - this.#typedAt < 600 ? this.#typed : '') + e.key.toLowerCase();
        this.#typedAt = now;
        n = rows.findIndex(r => r.textContent.trim().toLowerCase().startsWith(this.#typed));
        if (n < 0) return;
      } else return;
      e.preventDefault(); e.stopPropagation();
      rows[((n % rows.length) + rows.length) % rows.length].focus({preventScroll: true});
    }

    #members() { return [...this.children].filter(c => !c.hidden && c.matches(STOP) && !c.disabled && c.checkVisibility()).concat(this.#more.hidden ? [] : [this.#more]); }
    #stops() { return this.#members().filter(c => !c.matches(FIELD)); }
    /** One tab stop: the active control is tabbable, every other button is not. Fields stay tabbable, except that
     *  while focus is outside and the remembered control comes after them, they are parked so Tab lands on it. */
    #rove(out = !this.matches(':focus-within')) {
      const stops = this.#stops();
      if (!stops.includes(this.#active)) this.#active = stops[0] ?? null;
      for (const s of stops) s.tabIndex = s === this.#active ? 0 : -1;
      const all = this.#members(), at = all.indexOf(this.#active);
      for (const f of all) if (f.matches(FIELD)) f.tabIndex = out && this.#mem && all.indexOf(f) < at ? -1 : 0;
    }
    #key(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const path = e.composedPath(), t = path[0];
      if (path.includes(this.#menu)) return;
      if (t === this.#more && e.key === 'ArrowDown') { e.preventDefault(); this.#menu.show(this.#more); return; }
      if (!/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return;
      const list = this.#members(), at = list.findIndex(m => path.includes(m)); // an x3-select's focus is inside its shadow root
      if (at < 0 || (list[at].matches(FIELD) && !list[at].matches('select:not([multiple]),x3-select'))) return; // fields keep their own arrows; a select only Up/Down
      const rtl = getComputedStyle(this).direction === 'rtl';
      const step = (e.key === 'ArrowRight') === !rtl ? 1 : -1;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (at + step + list.length) % list.length;
      e.preventDefault();
      list[to].focus();
    }
  });
}

// the sheets (one copy per document)
const TOOLBAR_SHEET = /* @__PURE__ */ sheet(TOOLBAR_CSS);

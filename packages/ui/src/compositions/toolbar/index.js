// @3sln/ui/toolbar: <x3ui-toolbar>, a row of actions that folds the least important into a "more" menu.
//
//   <x3ui-toolbar aria-label="Format">
//     <button data-command="bold" data-priority="3">...</button>
//     <hr>
//     <button data-command="link">...</button>
//   </x3ui-toolbar>
//
// Light-DOM children are the items. A `<button>` may fold: `data-priority` (a number, default 0, higher
// stays longer) decides the order of loss, and the fill is strict (the first item that does not fit stops
// it), so what folds is predictable. Visible items never reorder; ties fold last-in-DOM first. Other
// children (select, range, fields) are pinned and never fold. An `<hr>` collapses when a neighbour folds.
// Folded buttons are mirrored into an `x3ui-menu` (labelled from aria-label or text, a toggle becomes a
// menuitemcheckbox (menuitemradio for a choice button), a click calls `.click()` on the original), so a `commands.bind`-ed button and its
// menu entry share one command and one state. A child with `data-command="name"` is bound by the toolbar
// (to the commands driver the toolbar was installed with).
//
// Roving tabindex: one tab stop; arrows (RTL-aware), Home and End move across visible controls and the
// "more" button; ArrowDown on it opens the menu. Fields keep their own arrows and stay in the tab order.
// `refresh()` re-measures (after fonts or labels change). Children hidden by CSS (not just `hidden`) are skipped.
// Event `x3ui-overflow` {folded} when the set changes (bubbles, composed). A disabled entry renders dimmed.
// `install(ui, {commands})` defines the element and returns the driver: {commands, css: {toolbar}, dispose()}.
import {DEV} from '#dev';
import {single, sheet, uiOf, driverOf} from '../../internal/driver.js';
import {i18n} from '../../core/i18n.js';
import {fillMenu} from '../../core/menu.js';

export const TOOLBAR_CSS = `
:host{display:flex;align-items:center;gap:var(--x3-space-1);min-inline-size:0;max-inline-size:100%;overflow:clip;overflow-clip-margin:4px}
slot{display:contents}
::slotted(*){flex:none}
::slotted([hidden]),.more[hidden]{display:none!important}
/* important: the page's own hr rules (outer context) would otherwise win over ::slotted */
::slotted(hr){align-self:stretch!important;block-size:auto!important;inline-size:1px!important;margin:.375rem var(--x3-space-1)!important;border:0!important;border-inline-start:1px solid var(--x3-line)!important}
.more{flex:none}
/* menu entries live in this shadow tree, so these beat the menu's ::slotted base styles */
x3ui-menu>:is(:disabled,[aria-disabled=true]){opacity:.5;cursor:default}
@media (pointer:coarse){:host{min-block-size:var(--x3-hit)}::slotted(button),.more{min-block-size:var(--x3-hit);min-inline-size:var(--x3-hit)}}
`;

const FIELD = 'select,textarea,input:not([type=button],[type=checkbox])';
const STOP = 'button,a[href],[tabindex],[role=button],select,textarea,input';
const isSep = k => k.localName === 'hr' || k.getAttribute('role') === 'separator';
const labelOf = b => b.getAttribute('aria-label') || b.textContent.trim();
const folded = new WeakSet(); // children a toolbar hid (an author's own `hidden` is left alone)

/**
 * The toolbar driver for `ui`: defines `<x3ui-toolbar>`; `{commands, css: {toolbar}, dispose()}`. Option:
 * `commands` (the commands driver `data-command` children bind to; optional).
 */
export function install(ui, options = {}) {
  return single('toolbar', ui, options, () => ({commands: options.commands ?? null, css: {toolbar: sheet(ui, TOOLBAR_CSS)}, dispose() {}}), define);
}

function define(win) {
  if (win.customElements.get('x3ui-toolbar')) return;
  win.customElements.define('x3ui-toolbar', class X3Toolbar extends win.HTMLElement {
    #more; #menu; #ro; #pairs = []; #sig = null; #active = null; #w = -1; #binds = new Map(); #warned = false; #offCmd; #unwatch; #raf = 0; #ui = null; #cmds = null;
    constructor() {
      super();
      const root = this.attachShadow({mode: 'open'});
      root.innerHTML = '<slot></slot><button class="x3-quiet more" part="more" aria-haspopup="menu" aria-expanded="false" hidden><x3ui-icon key="more"></x3ui-icon></button><x3ui-menu part="menu" placement="bottom-end"></x3ui-menu>';
      this.#more = root.querySelector('.more');
      this.#menu = root.querySelector('x3ui-menu');
      root.querySelector('slot').addEventListener('slotchange', () => this.refresh());
      this.#more.addEventListener('click', () => this.#menu.toggle(this.#more));
      this.#menu.addEventListener('toggle', e => {
        this.#more.setAttribute('aria-expanded', String(e.newState === 'open'));
        if (e.newState === 'open') this.#sync();
      });
      this.addEventListener('keydown', e => this.#key(e));
      this.addEventListener('focusin', e => {
        const t = e.composedPath()[0];
        if (this.#stops().includes(t)) { this.#active = t; this.#rove(); }
      });
    }
    /** The buttons currently folded into the menu. */
    get folded() { return this.#pairs.map(p => p[1]); }
    connectedCallback() {
      const ui = this.#ui = uiOf(this);
      if (!ui) return;
      const driver = driverOf('toolbar', this), cmds = this.#cmds = driver?.commands ?? null;
      this.shadowRoot.adoptedStyleSheets = [ui.css.norm, ui.css.base, driver?.css.toolbar].filter(Boolean);
      if (!this.hasAttribute('role')) this.setAttribute('role', 'toolbar');
      const label = () => {
        const text = i18n.text(this, tr => tr('More actions'), 'x3ui');
        this.#menu.setAttribute('aria-label', text);
        this.#more.setAttribute('aria-label', text);
      };
      label();
      this.#unwatch = i18n.watch(this, label);
      const onCmd = () => queueMicrotask(() => this.#sync()); // after the commands' own repaint of the buttons
      cmds?.addEventListener('change', onCmd);
      this.#offCmd = () => cmds?.removeEventListener('change', onCmd);
      // Folding can change the bar's own height, so measuring inside the callback would loop: do it next frame.
      this.#ro = new win.ResizeObserver(() => {
        if (this.clientWidth === this.#w || this.#raf) return;
        this.#raf = win.requestAnimationFrame(() => { this.#raf = 0; this.refresh(); });
      });
      this.#ro.observe(this);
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
        const name = k.getAttribute('data-command'), had = this.#binds.get(k);
        if (had && had.name !== name) { had.off(); this.#binds.delete(k); }
        if (name && this.#cmds && !this.#binds.has(k) && k.localName === 'button') this.#binds.set(k, {name, off: this.#cmds.bind(k, name)});
      }
      const focus = this.getRootNode().activeElement;
      for (const k of kids) if (folded.delete(k)) k.hidden = false;
      const items = kids.filter(k => !k.hidden && k.checkVisibility()); // CSS-hidden children (e.g. a :state() recipe) neither fold nor mirror
      const gap = parseFloat(getComputedStyle(this).columnGap) || 0;
      const avail = this.#w = this.clientWidth;
      this.#more.hidden = false;
      const outer = k => { // border box plus inline margins
        const c = getComputedStyle(k);
        return k.getBoundingClientRect().width + (parseFloat(c.marginInlineStart) || 0) + (parseFloat(c.marginInlineEnd) || 0);
      };
      const moreW = outer(this.#more);
      const wd = new Map(items.map(k => [k, outer(k)]));
      // The visible list for a keep set: a separator survives only between two kept neighbours.
      const shown = keep => {
        const out = [];
        for (const k of items) {
          if (isSep(k)) { if (out.length && !isSep(out.at(-1))) out.push(k); } else if (keep.has(k)) out.push(k);
        }
        while (out.length && isSep(out.at(-1))) out.pop();
        return out;
      };
      const width = (list, extra) => list.reduce((s, k) => s + wd.get(k), extra) + gap * (list.length - 1 + (extra ? 1 : 0));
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
      const vis = new Set(shown(keep));
      const entries = []; // menu content in DOM order, '-' where a separator folded between entries
      const origs = [];
      for (const k of items) {
        if (vis.has(k)) continue;
        folded.add(k);
        k.hidden = true;
        if (isSep(k)) { if (entries.length && entries.at(-1) !== '-') entries.push('-'); continue; }
        origs.push(k);
        entries.push({label: labelOf(k), icon: k.querySelector('x3ui-icon')?.getAttribute('key'), run: () => k.click()});
      }
      while (entries.at(-1) === '-') entries.pop();
      this.#more.hidden = !origs.length;
      const sig = origs.map(k => kids.indexOf(k)).join();
      if (sig !== this.#sig) {
        this.#sig = sig;
        fillMenu(this.#menu, entries);
        const btns = [...this.#menu.children].filter(c => c.localName === 'button');
        this.#pairs = origs.map((k, i) => [btns[i], k]);
        this.dispatchEvent(new win.CustomEvent('x3ui-overflow', {bubbles: true, composed: true, detail: {folded: this.folded}}));
      }
      this.#sync();
      if (focus && folded.has(focus)) this.#more.focus({preventScroll: true});
      this.#rove();
      if (DEV && !this.#warned && !origs.length) {
        const max = this.#ui.env().compact ? 3 : 7;
        if (items.filter(k => !isSep(k)).length > max) {
          this.#warned = true;
          console.warn(`x3ui-toolbar: more than ${max} actions are visible; the disclosure ladder suggests at most 3 on a phone and 7 on a desktop. Give some a lower data-priority so they fold.`, this);
        }
      }
    }

    /** Repaint the menu entries from their originals (label, pressed, disabled). */
    #sync() {
      for (const [e, o] of this.#pairs) {
        e.querySelector('span').textContent = labelOf(o);
        // a choice button (`<button value>`) is one of a set: menuitemradio; a plain toggle is a checkbox
        if (o.hasAttribute('aria-pressed')) { e.setAttribute('role', o.hasAttribute('value') ? 'menuitemradio' : 'menuitemcheckbox'); e.setAttribute('aria-checked', o.getAttribute('aria-pressed')); }
        e.disabled = o.disabled;
        if (o.getAttribute('aria-disabled') === 'true') e.setAttribute('aria-disabled', 'true'); else e.removeAttribute('aria-disabled');
        const why = o.getAttribute('aria-description');
        if (why) { e.setAttribute('aria-description', why); e.title = why; } else { e.removeAttribute('aria-description'); e.removeAttribute('title'); }
      }
    }

    #members() { return [...this.children].filter(c => !c.hidden && c.matches(STOP) && !c.disabled).concat(this.#more.hidden ? [] : [this.#more]); }
    #stops() { return this.#members().filter(c => !c.matches(FIELD)); }
    /** One tab stop: the active control is tabbable, every other button is not. Fields stay as they are. */
    #rove() {
      const stops = this.#stops();
      if (!stops.includes(this.#active)) this.#active = stops[0] ?? null;
      for (const s of stops) s.tabIndex = s === this.#active ? 0 : -1;
    }
    #key(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const path = e.composedPath(), t = path[0];
      if (path.includes(this.#menu)) return;
      if (t === this.#more && e.key === 'ArrowDown') { e.preventDefault(); this.#menu.show(this.#more); return; }
      if (!/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key) || t.matches?.(FIELD)) return; // fields keep their own arrows
      const list = this.#members(), at = list.indexOf(t);
      if (at < 0) return;
      const rtl = getComputedStyle(this).direction === 'rtl';
      const step = (e.key === 'ArrowRight') === !rtl ? 1 : -1;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (at + step + list.length) % list.length;
      e.preventDefault();
      list[to].focus();
    }
  });
}

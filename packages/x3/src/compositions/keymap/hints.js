// <x3-key-hints>: one passive overlay for held-modifier chords and pending sequences.
// pointer-events none and never focused, but readable: its list is in the accessibility tree and a polite live
// region announces what can follow once per prefix. It lists only chords that would run now, each with the
// condition that made it live. Placement goes through the internal anchors seam by purpose "hints" (the default
// is the visual viewport's bottom inline-end corner); a sequence's overlay moves to the top corner when it would
// cover the focused element or the editor's shortcut it describes; a held modifier's overlay avoids the focused element too.
import {h} from './dom.js';
import {anchors} from '../../internal/anchors.js';
import {uiOf, driverOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm} from '../../core/sheets.js';

/** How an element finds its package and keymap driver (tests pass their own). */
export const own = el => ({ui: uiOf(el), km: driverOf('keymap', el)});

export const HINTS_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);
  max-inline-size:min(26rem,calc(100vw - 16px))}
:host(:not(:popover-open)){display:block;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)}
.sr{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.card{min-inline-size:14rem;padding:var(--x3-space-2) 0;border-radius:var(--x3-radius-float);background:var(--x3-surface-float);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hd{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3) var(--x3-space-2);color:var(--x3-fg-muted)}
kbd{display:inline;min-inline-size:0;padding:0;border-radius:0;background:none;box-shadow:none;font:inherit;font-size:var(--x3-text-xs);font-variant-numeric:tabular-nums;color:var(--x3-fg-subtle)}
ul{list-style:none;margin:0;padding:0}
li{display:flex;align-items:center;gap:var(--x3-space-2);padding:.25rem var(--x3-space-3)}
.l{flex:1;min-inline-size:0}
.ctx{margin-inline-start:.4rem;padding:.05rem .4rem;border-radius:999px;background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);font-size:var(--x3-text-xs)}
.n{padding:.25rem var(--x3-space-3) 0;color:var(--x3-fg-muted)}
.dead{padding:.25rem var(--x3-space-3)}
@media (forced-colors:active){.card{border:1px solid CanvasText;box-shadow:none}.ctx{border:1px solid CanvasText}}
`;
const HINTS_SHEET = /* @__PURE__ */ sheet(HINTS_CSS);

const MAX = 12;
export function makeKeyHints(win, of = own) {
  return class X3KeyHints extends win.HTMLElement {
    #stop = null; #kind = null; #ui = null; #km = null; #live = null; #said = null;
    connectedCallback() {
      ({ui: this.#ui, km: this.#km} = of(this));
      if (!this.#km) return;
      this.setAttribute('popover', 'manual');
      this.dataset.x3Layer = 'none'; // never a layer: it blocks nothing and nothing suspends it
      if (!this.shadowRoot) { const r = this.attachShadow({mode: 'open'}); r.adoptedStyleSheets = [x3Norm(r), HINTS_SHEET(r)]; } // its kbd styles itself
      // the live region lives as long as the element (a region inserted with its text is not reliably announced)
      this.#live = h(this.ownerDocument, 'div', 'sr');
      this.#live.setAttribute('role', 'status');
      this.shadowRoot.replaceChildren(this.#live);
      const km = this.#km;
      km.addEventListener('hold', this.#onHold);
      km.addEventListener('sequence', this.#onSeq);
      this.#stop = km.start();
    }
    disconnectedCallback() {
      const km = this.#km;
      if (!km) return;
      km.removeEventListener('hold', this.#onHold);
      km.removeEventListener('sequence', this.#onSeq);
      this.#stop?.(); this.#stop = null;
      this.hide();
    }
    get #tr() { return this.#ui.i18n.for(this, 'x3.keymap'); }
    #fmt = combo => this.#ui.bindings.format(combo, {t: w => String(this.#tr(w))});
    #onHold = e => {
      const d = e.detail, tr = this.#tr;
      if (!d) return this.#kind === 'hold' ? this.hide() : undefined;
      const mac = this.#ui.bindings.isMac, mod = d.fam === 'Alt' ? (mac ? '⌥' : String(tr('Alt'))) : (mac ? '⌘' : String(tr('Ctrl')));
      const rows = d.candidates.map(c => ({label: c.label, ctx: c.whenLabels, keys: c.keys}));
      this.#paint('hold', h(this.ownerDocument, 'div', 'card',
        h(this.ownerDocument, 'div', 'hd', h(this.ownerDocument, 'kbd', '', mod), String(tr('held: shortcuts that work here'))),
        this.#list(rows)));
      this.#announce(`hold:${d.fam}`, `${mod} ${tr('held: shortcuts that work here')}: ${this.#brief(rows)}`);
    };
    #onSeq = e => {
      const d = e.detail, tr = this.#tr, doc = this.ownerDocument;
      if (!d) return this.#kind === 'sequence' ? this.hide() : undefined;
      if (d.deadEnd) {
        this.#paint('sequence', h(doc, 'div', 'card', h(doc, 'div', 'dead', h(doc, 'kbd', '', d.prefix), ' ', String(tr('then that key is not a shortcut')))));
        return this.#announce(`dead:${d.prefix}`, `${d.prefix} ${tr('then that key is not a shortcut')}`);
      }
      const rows = d.candidates.map(c => ({label: c.label, ctx: c.whenLabels, keys: c.keys}));
      this.#paint('sequence', h(doc, 'div', 'card',
        h(doc, 'div', 'hd', h(doc, 'kbd', '', d.prefix), String(tr('then…'))),
        this.#list(rows)), d.raw);
      this.#announce(`seq:${d.raw}`, `${d.prefix}: ${tr('then')} ${this.#brief(rows)}`);
    };
    #list(rows) {
      const doc = this.ownerDocument, ul = h(doc, 'ul');
      for (const r of rows.slice(0, MAX)) ul.append(h(doc, 'li', '', h(doc, 'span', 'l', String(r.label ?? ''), ...(r.ctx ?? []).map(c => h(doc, 'span', 'ctx', c))), h(doc, 'kbd', '', r.keys)));
      return rows.length > MAX ? h(doc, 'div', '', ul, h(doc, 'div', 'n', String(this.#tr('{n} more', {n: rows.length - MAX})))) : ul;
    }
    // "i Inbox, s Sent, 3 more": the first few, for one announcement per prefix
    #brief(rows) {
      const list = rows.slice(0, 6).map(r => `${r.keys} ${r.label ?? ''}`.trim());
      return list.join(', ') + (rows.length > 6 ? `, ${this.#tr('{n} more', {n: rows.length - 6})}` : '');
    }
    #announce(key, text) {
      if (key === this.#said) return;
      this.#said = key;
      this.#live.textContent = '';
      this.#live.textContent = text;
    }
    #paint(kind, card, prefix) {
      this.#kind = kind;
      this.shadowRoot.replaceChildren(this.#live, card);
      if (!this.matches(':popover-open')) this.showPopover();
      this.#place('column', prefix);
      this.dispatchEvent(new win.CustomEvent('x3-hints', {bubbles: true, composed: true, detail: {kind}}));
    }
    #place(shape, prefix) {
      const ui = this.#ui;
      anchors(ui).place(this, 'hints', {shape});
      // opposite corner when the overlay would cover what the user is looking at (held hints: the focused element)
      const card = this.shadowRoot.querySelector('.card')?.getBoundingClientRect();
      const hit = a => card && !(card.right <= a.left || a.right <= card.left || card.bottom <= a.top || a.bottom <= card.top);
      if (this.#km.avoided(prefix ?? '').some(hit)) {
        const v = ui.place.visibleRect(ui.win);
        ui.place(this, {x: v.x + v.w - 16, y: v.y}, {placement: 'bottom-end', offset: 16});
      }
    }
    hide() {
      this.#kind = null; this.#said = null;
      this.#live.textContent = ''; // the announcement is made: a status that outlives the hold describes nothing
      this.shadowRoot?.replaceChildren(this.#live);
      if (this.matches(':popover-open')) this.hidePopover();
    }
  };
}

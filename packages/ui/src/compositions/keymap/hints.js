// <x3ui-key-hints>: one passive overlay for held-modifier chords and pending sequences.
// aria-hidden, inert, pointer-events none and never focused: it is a visual aid (screen
// readers get aria-keyshortcuts and the shortcut editor). It lists only chords that would
// run now, each with the context that made it live. Placement asks the anchors seam for the
// purpose "hints" and falls back to the visual viewport's bottom inline-end corner.
import {h} from './dom.js';

export const HINTS_CSS = `
:host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:var(--x3-fg);
  max-inline-size:min(26rem,calc(100vw - 16px))}
:host(:not(:popover-open)){display:none}
.card{min-inline-size:14rem;padding:var(--x3-space-2) 0;border-radius:var(--x3-radius-float);background:var(--x3-surface-float);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);font:var(--x3-weight-regular) var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.hd{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3) var(--x3-space-2);color:var(--x3-fg-muted)}
ul{list-style:none;margin:0;padding:0}
li{display:flex;align-items:center;gap:var(--x3-space-2);padding:.25rem var(--x3-space-3)}
.l{flex:1;min-inline-size:0}
.ctx{margin-inline-start:.4rem;padding:.05rem .4rem;border-radius:999px;background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);font-size:var(--x3-text-xs)}
.n{padding:.25rem var(--x3-space-3) 0;color:var(--x3-fg-muted)}
.dead{padding:.25rem var(--x3-space-3)}
@media (forced-colors:active){.card{border:1px solid CanvasText;box-shadow:none}.ctx{border:1px solid CanvasText}}
`;

const MAX = 12;
export function makeKeyHints(win, ui) {
  return class X3KeyHints extends win.HTMLElement {
    #stop = null; #kind = null;
    connectedCallback() {
      this.setAttribute('popover', 'manual');
      this.setAttribute('aria-hidden', 'true');
      this.setAttribute('inert', '');
      this.dataset.x3Layer = 'none'; // never a layer: it blocks nothing and nothing suspends it
      if (!this.shadowRoot) this.attachShadow({mode: 'open'}).adoptedStyleSheets = [ui.css.base, ui.css.keyHints].filter(Boolean);
      const km = ui.keymap;
      km.addEventListener('hold', this.#onHold);
      km.addEventListener('sequence', this.#onSeq);
      this.#stop = km.start();
    }
    disconnectedCallback() {
      const km = ui.keymap;
      km.removeEventListener('hold', this.#onHold);
      km.removeEventListener('sequence', this.#onSeq);
      this.#stop?.(); this.#stop = null;
      this.hide();
    }
    get #tr() { return ui.i18n.for(this, 'x3ui.keymap'); }
    #fmt = combo => ui.keys.format(combo, {t: w => String(this.#tr(w))});
    #onHold = e => {
      const d = e.detail, tr = this.#tr;
      if (!d) return this.#kind === 'hold' ? this.hide() : undefined;
      const mac = ui.keys.isMac, mod = d.fam === 'Alt' ? (mac ? '⌥' : String(tr('Alt'))) : (mac ? '⌘' : String(tr('Ctrl')));
      this.#paint('hold', h(this.ownerDocument, 'div', 'card',
        h(this.ownerDocument, 'div', 'hd', h(this.ownerDocument, 'kbd', '', mod), String(tr('held: shortcuts that work here'))),
        this.#list(d.candidates.map(c => ({label: c.label, ctx: c.whenLabels, keys: c.keys})))));
    };
    #onSeq = e => {
      const d = e.detail, tr = this.#tr, doc = this.ownerDocument;
      if (!d) return this.#kind === 'sequence' ? this.hide() : undefined;
      if (d.deadEnd) return this.#paint('sequence', h(doc, 'div', 'card', h(doc, 'div', 'dead', h(doc, 'kbd', '', d.prefix), ' ', String(tr('then that key is not a shortcut')))));
      this.#paint('sequence', h(doc, 'div', 'card',
        h(doc, 'div', 'hd', h(doc, 'kbd', '', d.prefix), String(tr('then…'))),
        this.#list(d.candidates.map(c => ({label: c.label, ctx: c.whenLabels, keys: c.keys})))));
    };
    #list(rows) {
      const doc = this.ownerDocument, ul = h(doc, 'ul');
      for (const r of rows.slice(0, MAX)) ul.append(h(doc, 'li', '', h(doc, 'span', 'l', String(r.label ?? ''), ...(r.ctx ?? []).map(c => h(doc, 'span', 'ctx', c))), h(doc, 'kbd', '', r.keys)));
      return rows.length > MAX ? h(doc, 'div', '', ul, h(doc, 'div', 'n', String(this.#tr('{n} more', {n: rows.length - MAX})))) : ul;
    }
    #paint(kind, card) {
      this.#kind = kind;
      this.shadowRoot.replaceChildren(card);
      if (!this.matches(':popover-open')) this.showPopover();
      this.#place('column');
      this.dispatchEvent(new win.CustomEvent('x3ui-hints', {bubbles: true, composed: true, detail: {kind}}));
    }
    #place(shape) {
      const a = ui.keymap.anchors?.resolve?.('hints', {shape}) ?? this.#corner();
      ui.place(this, a.element ?? a.rect, {placement: a.placement ?? 'top-end', offset: a.offset ?? 10});
    }
    #corner() {
      const vv = win.visualViewport, w = vv?.width ?? win.innerWidth, hgt = vv?.height ?? win.innerHeight;
      const rtl = win.getComputedStyle(this).direction === 'rtl', ox = vv?.offsetLeft ?? 0, oy = vv?.offsetTop ?? 0;
      return {rect: {x: ox + (rtl ? 16 : w - 16), y: oy + hgt - 16, width: 0, height: 0}, placement: 'top-end'};
    }
    hide() {
      this.#kind = null;
      if (this.matches(':popover-open')) this.hidePopover();
    }
  };
}

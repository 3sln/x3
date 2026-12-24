// <x3-keymap-editor [command] [flat] [region=none]>: the shortcut editor. `flat`: the search field for a surface;
// `region=none`: no region of its own (the host names it). The screen (./view.js) and dodo load on demand when the
// first one connects; `ready` resolves once it has rendered.
import {own} from './hints.js';
import {dodoFor} from '../../internal/dodo.js';

export function makeEditor(win, of = own) {
  return class X3KeymapEditor extends win.HTMLElement {
    /** Optional `(row) => boolean` to hide rows ({id, command, label, group, keys}; the nook's quick slots, say). */
    filter = null;
    #v = null; #gen = 0; #ready = Promise.resolve(); #reveal = null;
    /** Resolves once the editor has rendered (it loads on first connect). */
    get ready() { return this.#ready; }
    connectedCallback() {
      const {ui, km} = of(this), g = ++this.#gen;
      if (!km) return;
      // a removed iframe unloads its document but keeps its elements connected: never mount into it
      this.#ready = Promise.all([import('./view.js'), dodoFor(km.dodo)]).then(([m, kit]) => {
        if (g !== this.#gen || !this.isConnected || !this.ownerDocument.defaultView) return;
        this.#v = m.mount(this, ui, km, kit);
        const c = this.#reveal ?? this.getAttribute('command');
        this.#reveal = null;
        if (c) this.#v.reveal(c);
      });
    }
    disconnectedCallback() { this.#gen++; this.#v?.dispose(); this.#v = null; }
    /** Scroll command `name`'s row into view and focus its Add button (once rendered). */
    reveal(name) { this.#v ? this.#v.reveal(name) : (this.#reveal = name); }
  };
}

// @3sln/x3/qr: `<x3-qr value="https://…" label="Sync code">`, a QR code. Dark on white in every theme and with its quiet edge of four
// squares, or cameras miss it. `install(ui)` defines the element; `encode(text)` gives the squares alone.
import {single, uiOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {encode} from './encode.js';

export {encode};

const ELEMENT = /* @__PURE__ */ sheet(`:host{display:block;inline-size:16rem;max-inline-size:100%;aspect-ratio:1;forced-color-adjust:none}
:host([hidden]){display:none}
svg{display:block;inline-size:100%;block-size:100%;border-radius:var(--x3-radius-2);background:#fff}`);
const QUIET = 4;

/** Defines `<x3-qr>` for `ui`'s window. Returns `{dispose()}`. */
export const install = (ui, options = {}) => single('qr', ui, options, () => ({dispose() {}}), define);

function define(win) {
  if (win.customElements.get('x3-qr')) return;
  win.customElements.define('x3-qr', class X3Qr extends win.HTMLElement {
    static observedAttributes = ['value', 'label'];
    #drawn = null;
    connectedCallback() {
      if (!this.shadowRoot) { const r = this.attachShadow({mode: 'open'}); if (uiOf(this)) r.adoptedStyleSheets = [ELEMENT(r)]; }
      this.setAttribute('role', 'img');
      this.#paint();
    }
    attributeChangedCallback() { if (this.shadowRoot) this.#paint(); }
    /** What the code says. */
    get value() { return this.getAttribute('value') ?? ''; }
    set value(v) { this.setAttribute('value', v ?? ''); }
    #paint() {
      this.setAttribute('aria-label', this.getAttribute('label') ?? '');
      if (this.#drawn === this.value) return;
      const text = this.#drawn = this.value;
      if (!text) { this.shadowRoot.replaceChildren(); return; }
      const m = encode(text), size = m.length + 2 * QUIET;
      let d = '';
      m.forEach((row, y) => { for (let x = 0, w; x < row.length; x += w) { w = 1; while (row[x + w] === row[x] && x + w < row.length) w++; if (row[x]) d += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`; } });
      this.shadowRoot.innerHTML = `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${d}"/></svg>`;
    }
  });
}

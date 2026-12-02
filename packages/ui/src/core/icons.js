// <x3ui-icon>, the per-document `ui.icons` service and the icon sheet (D014, D038). Plugs into
// install() through the registry seams (registerSheet / registerService / registerElements), so a
// late import still reaches live packages. Sets, resolution and loading are in icons-registry.js.
import {DEV} from '#dev';
import {registerSheet, registerElements, registerService} from './registry.js';
import {
  DEFAULT_METRICS, MISSING, chainOf, resolve, status, names, preload, registerSet, registerShard, define,
  describeSets, onChange, warnOnce, innerSvg, transformOf,
} from './icons-registry.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export const ICON_CSS = `
:host{display:inline-block;inline-size:var(--x3-icon-size,1.25em);block-size:var(--x3-icon-size,1.25em);
  vertical-align:-.25em;vertical-align:calc((1cap - var(--x3-icon-size,1.25em)) / 2);flex:none;contain:strict;}
:host([size=sm]){--x3-icon-size:1rem}:host([size=md]){--x3-icon-size:1.25rem}:host([size=lg]){--x3-icon-size:1.5rem}
svg{display:block;inline-size:100%;block-size:100%;overflow:visible;fill:none;stroke:var(--x3-icon-color,currentColor);
  stroke-width:calc(var(--x3-icon-stroke,1.5px) * var(--x3-icon-stroke-scale,1));stroke-linecap:round;stroke-linejoin:round;transform-origin:50% 50%;}
svg>*{vector-effect:non-scaling-stroke;transition:fill var(--x3-duration-2,140ms);}
.solid{fill:var(--x3-icon-fill,none)}
.accent{stroke:var(--x3-icon-color-2,var(--x3-icon-color,currentColor))}
.accent.solid{fill:var(--x3-icon-fill-2,var(--x3-icon-fill,none))}
svg[data-paint=fill]{fill:var(--x3-icon-color,currentColor);stroke:none}
svg[data-paint=fill] .accent{fill:var(--x3-icon-color-2,var(--x3-icon-color,currentColor))}
:host(:state(error)) svg{stroke:var(--x3-icon-error-color,currentColor);opacity:.55}
@media (forced-colors:active){svg{stroke:CanvasText}.solid{fill:none}svg[data-paint=fill]{fill:CanvasText}}`;

/** Is `node` inside `root` (a document, an element or a shadow root), crossing shadow boundaries? */
function inside(node, root) {
  for (let n = node; n; n = n.parentNode || n.host) if (n === root) return true;
  return false;
}

/** The `ui.icons` service for one document. */
function createService(ui) {
  const {doc, win} = ui;
  const live = new Set(); // connected <x3ui-icon>s: refresh() filters this, no DOM walk and no observer
  const queue = new Map();
  const templates = new WeakMap(); // glyph -> parsed <svg> (per document realm), cloned per icon
  let raf = 0, disposed = false;
  const stats = {flushes: 0, last: {count: 0, ms: 0}};

  const flush = () => {
    raf = 0;
    if (disposed) return;
    const t0 = win.performance.now();
    const items = [...queue];
    queue.clear();
    // Reads first, then writes: one style pass for the whole batch.
    const chains = items.map(([el]) => (el.isConnected ? win.getComputedStyle(el).getPropertyValue('--x3-icons') : ''));
    items.forEach(([el, force], i) => { if (el.isConnected) el._resolve(chains[i], force); });
    stats.flushes++;
    stats.last = {count: items.length, ms: +(win.performance.now() - t0).toFixed(2)};
  };
  const enqueue = (el, force) => {
    if (disposed) return;
    queue.set(el, queue.get(el) || !!force);
    if (!raf) raf = win.requestAnimationFrame(flush);
  };
  const refresh = (root = doc) => { for (const el of live) if (inside(el, root)) enqueue(el, true); return api; };

  // Registry changes (a set, a shard or define()) re-resolve every live icon once per frame.
  let dirty = false;
  const offChange = onChange(() => {
    if (dirty || disposed) return;
    dirty = true;
    win.requestAnimationFrame(() => { dirty = false; refresh(); });
  });

  const api = {
    /** Every known semantic key (any registered set, or a define()d one). */
    get names() { return names(); },
    has: key => names().includes(key),
    /** 'ready' | 'pending' | 'error' | 'unknown' for a key through a chain (default: Lucide only). Synchronous. */
    status,
    preload,
    registerSet,
    registerShard,
    define,
    get sets() { return describeSets(); },
    /** Re-resolve icons under `root` (shadow roots included) after changing `--x3-icons`: no CSS change event exists. */
    refresh,
    stats,
    /** @private */ _enqueue: enqueue,
    /** @private */ _live: live,
    /** @private A fragment of cloned glyph nodes, parsed once per glyph. */
    _fragment(glyph) {
      let tpl = templates.get(glyph);
      if (!tpl) { tpl = doc.createElementNS(SVGNS, 'svg'); tpl.innerHTML = innerSvg(glyph); templates.set(glyph, tpl); }
      const frag = doc.createDocumentFragment();
      for (const c of tpl.childNodes) frag.append(c.cloneNode(true));
      return frag;
    },
    dispose() { disposed = true; offChange(); queue.clear(); live.clear(); if (raf) win.cancelAnimationFrame(raf); },
  };
  return api;
}

function defineElement(ui, win) {
  if (win.customElements.get('x3ui-icon')) return;
  const icons = ui.icons;

  class X3Icon extends win.HTMLElement {
    static observedAttributes = ['key', 'label'];
    #svg; #int = null; #timer = 0; #failed = false; #sig = null;
    /** The set that drew the glyph ('override' for define(), null while pending or on error). */
    iconSet = null;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* no ElementInternals */ }
      const root = this.attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [ui.css.icon];
      this.#svg = ui.doc.createElementNS(SVGNS, 'svg');
      this.#svg.setAttribute('viewBox', '0 0 24 24');
      this.#svg.setAttribute('part', 'svg');
      root.append(this.#svg);
    }

    // Resolution needs the computed --x3-icons chain, so it is queued and batched per frame.
    connectedCallback() {
      icons._live.add(this);
      this.#a11y();
      icons._enqueue(this, this.#failed);
    }
    disconnectedCallback() { icons._live.delete(this); win.clearTimeout(this.#timer); }
    attributeChangedCallback(name) {
      if (!this.isConnected) return;
      if (name === 'label') this.#a11y();
      else icons._enqueue(this, true);
    }
    /** Try again after an error (also happens on the next connect or refresh). */
    retry() { if (this.isConnected) icons._enqueue(this, true); }

    #a11y() {
      const label = this.getAttribute('label');
      if (label) { this.setAttribute('role', 'img'); this.setAttribute('aria-label', label); this.removeAttribute('aria-hidden'); }
      else { this.removeAttribute('role'); this.removeAttribute('aria-label'); this.setAttribute('aria-hidden', 'true'); }
    }
    #state(name, on) {
      const st = this.#int?.states;
      if (!st) return;
      try { on ? st.add(name) : st.delete(name); } catch { try { on ? st.add(`--${name}`) : st.delete(`--${name}`); } catch { /* unsupported */ } }
    }
    #paint(glyph, m) {
      const svg = this.#svg;
      svg.setAttribute('viewBox', m.viewBox);
      svg.dataset.paint = m.paint;
      svg.style.transform = transformOf(m);
      svg.style.setProperty('--x3-icon-stroke-scale', m.strokeScale);
      svg.replaceChildren(icons._fragment(glyph));
    }
    #error(key, reason) {
      this.iconSet = null;
      this.#paint(MISSING, DEFAULT_METRICS);
      this.#state('pending', false);
      this.#state('error', true);
      this.#failed = reason === 'load';
      if (DEV) warnOnce(reason + ':' + key, reason === 'load' ? `x3ui-icon: the icon shard for "${key}" failed to load; it is retried on the next connect, refresh or preload.`
        : reason === 'unknown-set' ? `x3ui-icon: "${key}" pins an unregistered icon set.`
          : `x3ui-icon: unknown key "${key}". Propose a semantic key, or add it with ui.icons.define() or a set.`);
      this.dispatchEvent(new win.CustomEvent('x3ui-icon-error', {bubbles: true, composed: true, detail: {key, reason}}));
    }
    /** @private Called by the per-frame flush with this element's computed --x3-icons. */
    _resolve(chainValue, force) {
      const key = this.getAttribute('key') ?? '';
      if (!key) { this.#sig = null; this.iconSet = null; this.#svg.replaceChildren(); return; } // no key yet: a quiet empty box
      const r = resolve(key, chainOf(chainValue));
      const sig = `${r.kind}|${r.set?.name ?? (r.kind === 'ready' ? '@override' : '')}|${key}`;
      if (!force && sig === this.#sig) return;
      this.#sig = sig;
      this.#failed = false;
      win.clearTimeout(this.#timer);
      this.#state('error', false);
      this.#state('pending', false);
      if (r.kind === 'ready') {
        this.iconSet = r.set?.name ?? 'override';
        this.#paint(r.glyph, r.metrics);
      } else if (r.kind === 'unknown') {
        this.#error(key, r.reason);
      } else {
        // Pending (or a failed load, retried): the same box, empty; the state only after 100 ms, so a fast load never flickers.
        this.iconSet = null;
        this.#svg.replaceChildren();
        this.#timer = win.setTimeout(() => this.#state('pending', true), 100);
        r.run().then(
          () => { if (this.getAttribute('key') === key) icons._enqueue(this, true); },
          err => { if (this.getAttribute('key') === key) { win.clearTimeout(this.#timer); this.#error(key, err?.reason ?? 'load'); } });
      }
    }
  }
  win.customElements.define('x3ui-icon', X3Icon);
}

let registered = false;
/** Wire icons into install(): the sheet, the `ui.icons` service and the element. Idempotent. */
export function registerIcons() {
  if (registered) return;
  registered = true;
  registerSheet('icon', ICON_CSS);
  registerService('icons', ui => createService(ui));
  registerElements((ui, win) => defineElement(ui, win));
}

// @3sln/x3/zoom: `<x3-zoom>`, a box to look closely at a picture or a page in: pinch, drag, double-tap, the wheel with Ctrl (a
// trackpad's pinch) and keys. The box really scrolls, so scrollbars, arrow keys and a phone's own panning work, and what is in it is
// laid out at its real size, never scaled as a picture of itself: an SVG or a canvas drawn for that size stays sharp.
//
//   <x3-zoom label="Receipt" style="block-size:70dvh"><img src="receipt.jpg" alt="Receipt"></x3-zoom>
//
// The first child is what is shown; the others lie over it, stretched to it (marks in percentages move with it).
import {single, uiOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {focus as x3Focus} from '../../core/sheets.js';

const CSS = /* @__PURE__ */ sheet(`:host{display:block;position:relative;overflow:hidden;min-inline-size:0;min-block-size:0}
:host([hidden]){display:none}
.frame{box-sizing:border-box;display:grid;inline-size:100%;block-size:100%;overflow:auto;touch-action:pan-x pan-y;cursor:zoom-in}
.frame[data-zoomed]{overscroll-behavior:contain;cursor:grab}
.frame[data-drag]{cursor:grabbing;user-select:none;-webkit-user-select:none}
.frame:focus-visible{outline-offset:calc(-1 * var(--x3-focus-width,2px))}
.sheet{display:grid;margin:auto;flex:none}
::slotted(*){grid-area:1/1;box-sizing:border-box;inline-size:100%!important;block-size:100%!important;max-inline-size:none!important;max-block-size:none!important;min-inline-size:0;min-block-size:0}`);
const PRESS = 'a[href],button,input,select,textarea,summary,label,[role=button]';

/** Defines `<x3-zoom>` for `ui`'s window. */
export function install(ui) { return single('zoom', ui, {}, () => ({dispose() {}}), define); }

/** The width and height of what is shown, in its own units: its `width` and `height` as set on the element, else its natural size. */
function sizeOf(el) {
  if (!el) return null;
  const vb = el.viewBox?.baseVal, own = [[el.naturalWidth, el.naturalHeight], [el.videoWidth, el.videoHeight], [vb?.width, vb?.height],
    [+el.getAttribute('width'), +el.getAttribute('height')], [el.dataset?.width, el.dataset?.height].map(Number)];
  const [w, h] = own.find(([w, h]) => w > 0 && h > 0) ?? [];
  return w ? {w, h} : null;
}

function define(win) {
  if (win.customElements.get('x3-zoom')) return;
  const doc = win.document;
  win.customElements.define('x3-zoom', class X3Zoom extends win.HTMLElement {
    static observedAttributes = ['label'];
    #frame; #sheet; #zoom = 1; #ac = null; #ro = null; #raf = 0; #shown = 1; #int = null;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      const root = this.attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [x3Focus(doc), CSS(doc)];
      root.innerHTML = '<div class="frame" part="frame" tabindex="0" role="group"><div class="sheet" part="sheet"><slot></slot></div></div>';
      this.#frame = root.firstChild;
      this.#sheet = this.#frame.firstChild;
    }
    attributeChangedCallback() { this.#frame.setAttribute('aria-label', this.getAttribute('label') ?? ''); }

    connectedCallback() {
      this.#ac = new win.AbortController();
      const o = {signal: this.#ac.signal}, frame = this.#frame, live = {...o, passive: false};
      // the first child's size: known at once, or when its image or video has loaded
      const lay = () => this.#lay(this.#shown);
      this.#ro = new win.ResizeObserver(lay);
      this.#ro.observe(this);
      this.shadowRoot.querySelector('slot').addEventListener('slotchange', lay, o);
      for (const t of ['load', 'loadedmetadata']) this.addEventListener(t, lay, {...o, capture: true});

      frame.addEventListener('wheel', e => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        this.#to(this.#zoom * Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) / 100), e);
      }, live);
      frame.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
        const next = {'+': this.#zoom * 1.5, '=': this.#zoom * 1.5, '-': this.#zoom / 1.5, 0: 1}[e.key];
        if (!next) return;
        e.preventDefault(); e.stopPropagation();
        this.#to(next, null, true);
      }, o);

      // a mouse or a pen drags it about; what lies on the sheet can still be pressed, so a press is taken over once it moves
      let from = null;
      frame.addEventListener('pointerdown', e => { if (!e.button && e.pointerType !== 'touch' && this.zoomed) from = {id: e.pointerId, x: e.clientX, y: e.clientY, took: false}; }, o);
      frame.addEventListener('dragstart', e => from && e.preventDefault(), o); // an image would be dragged out of the page
      frame.addEventListener('pointermove', e => {
        if (e.pointerId !== from?.id) return;
        if (!from.took) {
          if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
          from.took = true;
          frame.setPointerCapture(e.pointerId);
          frame.setAttribute('data-drag', '');
        }
        frame.scrollLeft -= e.clientX - from.x;
        frame.scrollTop -= e.clientY - from.y;
        from.x = e.clientX; from.y = e.clientY;
      }, o);
      let dragged = false;
      const up = e => { if (e.pointerId === from?.id) { dragged = from.took; from = null; frame.removeAttribute('data-drag'); } };
      for (const t of ['pointerup', 'pointercancel']) frame.addEventListener(t, up, o);

      // two fingers: the point between them stays under them, and moving them together moves the sheet
      let pinch = null;
      const grip = e => { const [a, b] = e.touches; return {clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, spread: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1}; };
      frame.addEventListener('touchstart', e => { if (e.touches.length === 2) { e.cancelable && e.preventDefault(); pinch = grip(e); } else pinch = null; }, live);
      frame.addEventListener('touchmove', e => {
        if (!pinch || e.touches.length !== 2) return;
        e.cancelable && e.preventDefault();
        const was = pinch, now = pinch = grip(e);
        this.#to((this.#zoom * now.spread) / was.spread, was, false, true);
        frame.scrollLeft -= now.clientX - was.clientX;
        frame.scrollTop -= now.clientY - was.clientY;
        tap = null;
      }, live);
      for (const t of ['touchend', 'touchcancel']) frame.addEventListener(t, () => { if (pinch) { pinch = null; this.#say(); } }, o);
      // Safari on a Mac sends a trackpad's pinch as gesture events of its own (on a phone they come beside the touches: ignored)
      let start = 0;
      if (!('ontouchstart' in win)) {
        frame.addEventListener('gesturestart', e => { e.preventDefault(); start = this.#zoom; }, live);
        frame.addEventListener('gesturechange', e => { e.preventDefault(); this.#to(start * e.scale, e); }, live);
      }

      // a double click or double tap: in at that point, or back to all of it
      let tap = null;
      frame.addEventListener('click', e => {
        const was = tap;
        tap = null;
        if (dragged) { dragged = false; return; }
        if (e.composedPath().some(n => n !== this && n.matches?.(PRESS))) return;
        if (was && e.timeStamp - was.at < 400 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 24) this.#to(this.zoomed ? 1 : 2.5, e, true);
        else tap = {at: e.timeStamp, x: e.clientX, y: e.clientY};
      }, o);
      lay();
    }
    disconnectedCallback() { this.#ac?.abort(); this.#ro?.disconnect(); win.cancelAnimationFrame(this.#raf); }

    /** How large it is shown: 1 shows all of it. */
    get zoom() { return this.#zoom; }
    set zoom(z) { this.#to(+z || 1, null, true); }
    /** The largest `zoom`: four times, or its real size when that is more. */
    get max() { return Math.max(4, 1 / (this.#fit() || 1)); }
    get zoomed() { return this.#zoom > 1.001; }
    /** Show all of it again, at once (a new page in the same box). */
    reset() { this.#to(1); }

    #size = () => sizeOf(this.firstElementChild);
    #fit() { const s = this.#size(); return s ? Math.min(this.clientWidth / s.w, this.clientHeight / s.h) : 0; }

    /** Lay the sheet out at zoom `z`, with what is under `at` (a point on the screen; default the middle) staying there. */
    #lay(z, at) {
      const s = this.#size(), fit = this.#fit(), sheet = this.#sheet, frame = this.#frame;
      if (!s || !(fit > 0)) return;
      const box = frame.getBoundingClientRect(), x = at?.clientX ?? box.x + box.width / 2, y = at?.clientY ?? box.y + box.height / 2;
      const before = sheet.getBoundingClientRect();
      this.#shown = z;
      sheet.style.inlineSize = `${Math.floor(s.w * fit * z)}px`;
      sheet.style.blockSize = `${Math.floor(s.h * fit * z)}px`;
      frame.toggleAttribute('data-zoomed', z > 1.001);
      const after = sheet.getBoundingClientRect();
      if (!before.width || !before.height) return;
      frame.scrollLeft += after.x + ((x - before.x) / before.width) * after.width - x;
      frame.scrollTop += after.y + ((y - before.y) / before.height) * after.height - y;
    }
    #to(z, at = null, glide = false, quiet = false) {
      const next = Math.min(Math.max(z, 1), this.max), from = this.#shown;
      win.cancelAnimationFrame(this.#raf);
      const moved = next !== this.#zoom;
      this.#zoom = next;
      const ui = uiOf(this);
      if (!glide || ui?.env().reducedMotion || !this.#fit()) this.#lay(next, at);
      else {
        const t0 = win.performance.now(), ms = 200;
        const step = now => {
          const t = Math.min(1, Math.max(0, (now - t0) / ms)), k = 1 - (1 - t) ** 3;
          this.#lay(from * (next / from) ** k, at); // even steps of size, not of pixels
          if (t < 1) this.#raf = win.requestAnimationFrame(step);
        };
        this.#raf = win.requestAnimationFrame(step);
      }
      if (moved && !quiet) this.#say();
    }
    #say() {
      try { this.#int.states[this.zoomed ? 'add' : 'delete']('zoomed'); } catch { /* no custom states */ }
      this.dispatchEvent(new win.CustomEvent('x3-zoom', {bubbles: true, detail: {zoom: this.#zoom, max: this.max}}));
    }
  });
}

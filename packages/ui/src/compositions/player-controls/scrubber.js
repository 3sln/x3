// <x3ui-player-scrubber command="player.seek">: a slider over a range command.
//
// Gesture ownership: it reacts only to a pointer that went down on its own track (never a drag that began
// elsewhere), through the package's gesture.drag. Horizontal travel of 4 px claims the pointer; before that the
// page can still scroll vertically. While dragging it previews; on release it commits ONCE (one command run, so one
// undo), like a native range's `change`. A tap commits where it landed. A preview that was shown is never lost:
// if the browser takes the touch for scrolling mid-drag (pointercancel) the preview commits; Escape cancels it.
// The time tip is a top-layer popover (so a scrolling pane never clips it) above the thumb and clear of the finger;
// a mouse resting on the track shows the time under it before any click.
//
// Keyboard: Arrow keys step, Shift+Arrow and PageUp/PageDown take the big step, Home/End jump; each commits.
// Time runs left to right in every direction. The visual position follows every tick, but the ARIA value only
// follows the user, jumps, focus and pauses, and otherwise moves at most every 15 s (a screen reader would speak
// each change). Events: `x3ui-scrub` (bubbles, composed) with {value, previous} on each commit.
// Attributes: command (default player.seek), label. Custom states: :state(dragging), :state(disabled).
// Parts: track, rail, fill, knob, tip.
import {setState} from '../../core/popover.js';
import {place} from '../../core/place.js';
import {uiOf, driverOf} from '../../internal/driver.js';

/** Media-scope chrome text for the scrubber's own labels. */
const text = (ui, f) => ui.i18n.text(ui.doc.documentElement, f, 'x3ui.player-controls');

export const SCRUBBER_CSS = `
:host{display:block;padding-inline:.5rem}
.track{position:relative;display:flex;align-items:center;block-size:var(--x3-hit,2.75rem);cursor:pointer;touch-action:pan-y;outline:none;user-select:none;direction:ltr}
.rail,.fill{position:absolute;border-radius:999px}
.track{--k:.5rem}
.rail,.fill{mask:radial-gradient(circle at var(--c,100%) 50%,#0000 calc(var(--k) + 3px),#000 calc(var(--k) + 3.5px))}
.rail{inset-inline:0;block-size:.2rem;background:var(--x3-line-strong);--c:var(--p)}
.fill{inset-inline-start:0;inline-size:var(--p);block-size:.4rem;background:var(--x3-accent-progress)}
.knob{position:absolute;inset-inline-start:var(--p);inline-size:1rem;block-size:1rem;margin-inline-start:-.5rem;border-radius:50%;background:var(--x3-accent-progress);
  box-shadow:0 0 0 3px var(--x3-scrubber-halo,#0000);transition:scale calc(.12s * var(--x3-motion-scale,1))}
.track:focus-visible .knob{outline:var(--x3-focus-width,2px) solid var(--x3-focus);outline-offset:2px}
:host(:state(dragging)) .knob{scale:1.3}
:host(:state(dragging)) .track{--k:.65rem}
.tip{margin:0;border:0;inset:auto;overflow:visible;pointer-events:none;padding:.25rem .4rem;border-radius:var(--x3-radius-2,4px);direction:ltr;
  font:600 var(--x3-text-xs,.75rem)/1 var(--x3-font-mono,monospace);font-variant-numeric:tabular-nums;background:var(--x3-surface-inverse);color:var(--x3-fg-inverse)}
.tip[data-hover]{font-weight:500;opacity:.85}
:host(:state(disabled)) .track{opacity:.5;cursor:default}
@media (forced-colors:active){.rail{background:GrayText}.fill,.knob{background:Highlight}.tip{border:1px solid;background:Canvas;color:CanvasText}}
`;

export function makeScrubber(win) {
  return class X3MediaScrubber extends win.HTMLElement {
    #internals = this.attachInternals?.();
    #ui = null;
    #cmds = null;
    #track; #tip; #off = []; #preview = null; #drag = null; #dragging = false;
    #aria = new Map(); #ariaAt = 0; #seen = null; #max = null; #force = true; #settle = 0; #fine = true; #pct = '';
    /** Milliseconds between ARIA value updates while the position only ticks (input, jumps, focus and pauses update at once). */
    ariaInterval = 15000;
    get command() { return this.getAttribute('command') || 'player.seek'; }
    /** The command's state with its one range param read now: `min`, `max`, `step`, `bigStep`, `format`, and `value` (the param's default: the position). */
    #state() {
      const s = this.#cmds?.get(this.command), f = s?.params?.[0];
      if (!f) return s && {...s, enabled: false};
      const r = v => (v && typeof v.onDirty === 'function' ? (v.hasValue?.() === false ? undefined : v.getValue()) : v);
      return {...s, field: f, min: r(f.min), max: r(f.max), step: f.step, bigStep: f.bigStep, format: f.format, value: r(f.default)};
    }
    /** The slider's current value (the param's default: the position; not a drag preview). */
    get value() { return this.#state()?.value; }
    connectedCallback() {
      const ui = this.#ui = uiOf(this);
      const driver = driverOf('player-controls', this);
      this.#cmds = driver?.registry ?? null;
      if (!ui) return;
      if (!this.#track) {
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = [ui.css.norm, ui.css.base, driver?.css.scrubber].filter(Boolean);
        const mk = (cls, tag = 'span') => Object.assign(win.document.createElement(tag), {className: cls, part: cls});
        const rail = mk('rail'), fill = mk('fill'), knob = mk('knob'), tip = this.#tip = mk('tip');
        tip.setAttribute('popover', 'manual');
        tip.setAttribute('aria-hidden', 'true'); // the slider's value is the one announcement
        const track = this.#track = mk('track', 'div');
        track.setAttribute('role', 'slider');
        track.tabIndex = 0;
        track.append(rail, fill, knob, tip);
        root.append(track);
        track.addEventListener('keydown', e => this.#key(e));
        track.addEventListener('focus', () => this.#write());
        // a touch the browser could still take for scrolling is ours once a drag has begun
        track.addEventListener('touchmove', e => { if (this.#dragging && e.cancelable) e.preventDefault(); }, {passive: false});
        track.addEventListener('pointermove', e => this.#hover(e));
        track.addEventListener('pointerleave', () => { if (!this.#dragging) this.#tipOff(); });
        track.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.#tipOff(); });
      }
      this.#drag = ui.gesture.drag(this.#track, {
        axis: 'x', threshold: 4,
        onStart: e => {
          if (!this.#state()?.enabled) return false;
          this.#dragging = true; this.#fine = e?.pointerType === 'mouse';
          setState(this.#internals, 'dragging', true);
          win.addEventListener('keydown', this.#esc, true);
        },
        onMove: e => { this.#fine = e.pointerType === 'mouse'; this.#preview = this.#at(e.clientX); this.#paint(); },
        onEnd: () => { const v = this.#preview; this.#clear(); this.#commit(v); },
        onTap: e => { if (this.#state()?.enabled) this.#commit(this.#at(e.clientX)); },
        // a real cancel (the browser took the touch to scroll) keeps the seek that was shown; abort() (Escape) drops it
        onCancel: e => { const v = this.#preview; this.#clear(); if (e && v != null) this.#commit(v); else this.#paint(); },
      });
      const paint = () => this.#paint();
      const cmds = this.#cmds;
      cmds?.addEventListener('change', paint);
      const unwatch = ui.i18n.watch(this, () => { this.#force = true; this.#aria.clear(); paint(); });
      this.#off = [() => cmds?.removeEventListener('change', paint), unwatch];
      this.#force = true;
      this.#paint();
    }
    disconnectedCallback() {
      this.#drag?.(); this.#drag = null;
      this.#off.splice(0).forEach(f => f());
      win.clearTimeout(this.#settle);
      this.#clear();
    }
    static get observedAttributes() { return ['command', 'label']; }
    attributeChangedCallback() { if (this.isConnected) { this.#force = true; this.#paint(); } }
    /** Escape during a drag cancels it, and only it: the page, a dialog and the keys never see that key. */
    #esc = e => {
      if (e.key !== 'Escape' || !this.#dragging) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.#drag?.abort();
    };
    #clear() {
      this.#preview = null; this.#dragging = false; this.#force = true; // the value goes back to the position's
      win.removeEventListener('keydown', this.#esc, true);
      setState(this.#internals, 'dragging', false);
      this.#tipOff();
    }
    #frac(v) {
      const s = this.#state(), lo = s.min ?? 0, hi = s.max ?? 100;
      return hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 0;
    }
    #at(x) {
      const s = this.#state(), r = this.#track.getBoundingClientRect(), lo = s.min ?? 0, hi = s.max ?? 100;
      return lo + Math.max(0, Math.min(1, (x - r.left) / (r.width || 1))) * (hi - lo);
    }
    #fmt(x) { const s = this.#state(); return s.format ? s.format(x, this) : this.#ui.i18n.number(this, Math.round(x)); }
    /** The time tip above client x: clear of a finger, never clipped by a scrolling pane. */
    #tipAt(v, x, hover) {
      const tip = this.#tip, r = this.#track.getBoundingClientRect(), cy = r.top + r.height / 2;
      tip.textContent = this.#fmt(v);
      tip.toggleAttribute('data-hover', hover);
      if (!tip.matches(':popover-open')) tip.showPopover();
      const off = hover ? 12 : this.#fine ? 16 : 40, aside = !hover && cy - 8 - off < tip.offsetHeight; // no room above the contact point: beside it, never over it
      place(tip, {x, y: cy - 8, width: 0, height: 16}, {placement: aside ? 'right-center' : 'top-center', flip: aside, offset: aside ? 28 : off}); // never below the finger: pinned to the top edge when there is no room
    }
    #tipOff() { if (this.#tip?.matches(':popover-open')) this.#tip.hidePopover(); }
    #hover(e) {
      if (e.pointerType === 'touch' || e.buttons || this.#dragging || !this.#state()?.enabled) return;
      this.#fine = true;
      this.#tipAt(this.#at(e.clientX), e.clientX, true);
    }
    #commit(v) {
      const s = this.#state();
      if (v == null || !s?.enabled) return;
      this.#force = true;
      this.#cmds.invoke(s.name, {[s.field.id]: v}, {source: 'scrubber', invoker: this});
      this.dispatchEvent(new win.CustomEvent('x3ui-scrub', {bubbles: true, composed: true, detail: {value: v, previous: s.value}}));
    }
    #key(e) {
      const s = this.#state();
      if (!s?.enabled || e.altKey || e.ctrlKey || e.metaKey) return;
      const step = s.step || 1, big = s.bigStep || step * 10, v = Number(s.value) || 0, lo = s.min ?? 0, hi = s.max ?? 100;
      const by = e.shiftKey ? big : step;
      const to = {ArrowRight: v + by, ArrowLeft: v - by, ArrowUp: v + by, ArrowDown: v - by,
        PageUp: v + big, PageDown: v - big, Home: lo, End: hi}[e.key];
      if (to === undefined) return;
      e.preventDefault();
      this.#commit(Math.max(lo, Math.min(hi, to)));
    }
    /** An attribute is written only when its value changed. */
    #attr(k, x) { x = String(x); if (this.#aria.get(k) !== x) { this.#aria.set(k, x); this.#track.setAttribute(k, x); } }
    /** Every change repaints the position. The ARIA value waits (see the header). */
    #paint() {
      const s = this.#state(), track = this.#track;
      if (!s || !track) return;
      const lo = s.min ?? 0, hi = s.max ?? 100, now = Number(s.value) || 0, v = this.#preview ?? now;
      const pct = `${this.#frac(v) * 100}%`;
      if (this.#pct !== pct) { this.#pct = pct; track.style.setProperty('--p', pct); }
      if (this.#dragging && this.#preview != null) {
        const r = track.getBoundingClientRect();
        this.#tipAt(v, r.left + r.width * this.#frac(v), false);
      }
      setState(this.#internals, 'disabled', !s.enabled);
      this.#attr('aria-label', this.getAttribute('label') || s.label || text(this.#ui, t => t('Seek')));
      this.#attr('aria-valuemin', lo); this.#attr('aria-valuemax', hi); this.#attr('aria-disabled', !s.enabled);
      const jump = this.#seen == null || Math.abs(now - this.#seen) > 3;
      this.#seen = now;
      win.clearTimeout(this.#settle);
      if (this.#dragging && this.#preview != null) this.#write(v); // while dragging the slider's value follows the preview
      else if (this.#force || jump || hi !== this.#max || win.performance.now() - this.#ariaAt >= this.ariaInterval) this.#write();
      else this.#settle = win.setTimeout(() => this.#write(), 700); // the position stopped (a pause): say where
    }
    #write(at) {
      const s = this.#state();
      if (!s || !this.#track) return;
      const now = at ?? (Number(s.value) || 0), hi = s.max ?? 100;
      this.#force = false; this.#max = hi; this.#ariaAt = win.performance.now(); this.#seen = now;
      win.clearTimeout(this.#settle);
      this.#attr('aria-valuenow', Math.round(now));
      this.#attr('aria-valuetext', text(this.#ui, t => t('{current} of {total}', {current: this.#fmt(now), total: this.#fmt(hi)})));
    }
  };
}

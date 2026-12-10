// <x3-player-scrubber>: a seek slider over a transport (`scrubber.transport = tr`, see transport.js).
//
// Gesture ownership: it reacts only to a pointer that went down on its own track (never a drag that began
// elsewhere), through the package's gesture.drag. Horizontal travel of 4 px claims the pointer; before that the
// page can still scroll vertically. While dragging it previews; on release it commits ONCE (one transport.seek),
// like a native range's `change`. A tap commits where it landed. A preview that was shown is never lost:
// if the browser takes the touch for scrolling mid-drag (pointercancel) the preview commits; Escape cancels it.
// The time tip is a top-layer popover (so a scrolling pane never clips it) above the thumb and clear of the finger;
// a mouse resting on the track shows the time under it before any click.
//
// Keyboard: Arrow keys step, Shift+Arrow and PageUp/PageDown take the big step, Home/End jump; each commits.
// Time runs left to right in every direction. The visual position follows every tick, but the ARIA value only
// follows the user, jumps, focus and pauses, and otherwise moves at most every 15 s (a screen reader would speak
// each change). Events: `x3-scrub` (bubbles, composed) with {value, previous} on each commit.
// The range is 0 to the duration, the value the position; it is disabled until the transport is loaded. While it is
// connected with a transport, the player's verbs are commands (the driver's `attach`).
// Attributes: label, step (10), big-step (30). Custom states: :state(dragging), :state(disabled).
// Parts: track, rail, fill, knob, tip.
import {setState} from '../../core/popover.js';
import {place} from '../../core/place.js';
import {uiOf, driverOf} from '../../internal/driver.js';
import {snapshot, loaded} from './transport.js';

export const SCRUBBER_CSS = `
:host{display:block}
.track{position:relative;display:flex;align-items:center;block-size:var(--x3-hit,2.75rem);cursor:pointer;touch-action:pan-y;outline:none;user-select:none;direction:ltr;--k:.5rem;--at:calc(var(--k) + (100% - 2 * var(--k)) * var(--f,0))}
.rail,.fill{position:absolute;border-radius:999px;mask:radial-gradient(circle at var(--c,100%) 50%,#0000 calc(var(--r) + 3px),#000 calc(var(--r) + 3.5px))}
.track{--r:var(--k)}
.rail{inset-inline:var(--k);block-size:.2rem;background:var(--x3-line-strong);--c:calc(var(--f,0) * 100%)}
.fill{inset-inline-start:var(--k);inline-size:calc(var(--at) - var(--k));block-size:.4rem;background:var(--x3-accent-progress)}
.knob{position:absolute;inset-inline-start:var(--at);inline-size:calc(2 * var(--k));block-size:calc(2 * var(--k));margin-inline-start:calc(-1 * var(--k));border-radius:50%;background:var(--x3-accent-progress);
  box-shadow:0 0 0 3px var(--x3-scrubber-halo,#0000);transition:scale calc(.12s * var(--x3-motion-scale,1))}
.track:focus-visible .knob{outline:var(--x3-focus-width,2px) solid var(--x3-focus);outline-offset:2px}
:host(:state(dragging)) .knob{scale:1.3}
:host(:state(dragging)) .track{--r:.65rem}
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
    #tr = null; #watch = []; #queued = false; #held = null;
    #track; #tip; #knob; #off = []; #preview = null; #drag = null; #dragging = false;
    #aria = new Map(); #ariaAt = 0; #seen = null; #max = null; #force = true; #settle = 0; #fine = true; #pct = '';
    /** Milliseconds between ARIA value updates while the position only ticks (input, jumps, focus and pauses update at once). */
    ariaInterval = 15000;
    /** The transport it seeks (see transport.js); without one it is disabled. */
    get transport() { return this.#tr; }
    set transport(tr) {
      if (tr === this.#tr) return;
      this.#tr = tr ?? null;
      if (this.isConnected && this.#ui) { this.#bind(); this.#force = true; this.#paint(); }
    }
    /** The transport read now: `max` (the duration), `value` (the position), `enabled` (loaded), and the steps. Disabled without one. */
    #state() {
      const s = this.#tr ? snapshot(this.#tr) : {}, n = k => Number(this.getAttribute(k)) || undefined;
      return {min: 0, max: s.duration || 0, value: s.position || 0, enabled: !!this.#tr && loaded(s), step: n('step') ?? 10, bigStep: n('big-step') ?? 30};
    }
    /** Repaint once per batch of cell changes (a media event sets several). */
    #bind() {
      this.#watch.splice(0).forEach(f => f?.());
      this.#held?.(); this.#held = this.#tr ? driverOf('player-controls', this)?.attach(this.#tr, {element: this}) : null;
      const tr = this.#tr, paint = () => { if (!this.#queued) { this.#queued = true; queueMicrotask(() => { this.#queued = false; if (this.isConnected) this.#paint(); }); } };
      if (tr) this.#watch = ['position', 'duration', 'title'].map(k => tr[k]?.onDirty?.(paint));
    }
    /** The slider's current value (the position; not a drag preview). */
    get value() { return this.#state()?.value; }
    connectedCallback() {
      const ui = this.#ui = uiOf(this);
      const driver = driverOf('player-controls', this);
      if (Object.hasOwn(this, 'transport')) { const tr = this.transport; delete this.transport; this.#tr = tr ?? null; } // set before the element was defined
      if (!ui) return;
      if (!this.#track) {
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = [...ui.css.shadow, driver?.css.scrubber].filter(Boolean);
        const mk = (cls, tag = 'span') => Object.assign(win.document.createElement(tag), {className: cls, part: cls});
        const rail = mk('rail'), fill = mk('fill'), knob = this.#knob = mk('knob'), tip = this.#tip = mk('tip');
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
      this.#bind();
      const unwatch = ui.i18n.watch(this, () => { this.#force = true; this.#aria.clear(); this.#paint(); });
      this.#off = [() => this.#watch.splice(0).forEach(f => f?.()), unwatch];
      this.#force = true;
      this.#paint();
    }
    disconnectedCallback() {
      this.#drag?.(); this.#drag = null;
      this.#off.splice(0).forEach(f => f());
      this.#held?.(); this.#held = null;
      win.clearTimeout(this.#settle);
      this.#clear();
    }
    static get observedAttributes() { return ['label', 'step', 'big-step']; }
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
    /** The rail's ends in client x: inset from the track by half the thumb, so the thumb fits at 0 and 100%. */
    #rail() {
      const r = this.#track.getBoundingClientRect(), k = this.#knob.offsetWidth / 2;
      return {left: r.left + k, width: Math.max(0, r.width - 2 * k)};
    }
    #at(x) {
      const s = this.#state(), r = this.#rail(), lo = s.min ?? 0, hi = s.max ?? 100;
      return lo + Math.max(0, Math.min(1, (x - r.left) / (r.width || 1))) * (hi - lo);
    }
    #fmt(x) { return this.#ui.i18n.duration(this, x); }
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
      this.#tr.seek(v);
      this.dispatchEvent(new win.CustomEvent('x3-scrub', {bubbles: true, composed: true, detail: {value: v, previous: s.value}}));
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
      const f = String(this.#frac(v));
      if (this.#pct !== f) { this.#pct = f; track.style.setProperty('--f', f); }
      if (this.#dragging && this.#preview != null) {
        const r = this.#rail();
        this.#tipAt(v, r.left + r.width * this.#frac(v), false);
      }
      setState(this.#internals, 'disabled', !s.enabled);
      this.#attr('aria-label', this.getAttribute('label') || this.#ui.i18n.text(this, t => t('Seek'), 'x3.player-controls'));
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
      this.#attr('aria-valuetext', this.#ui.i18n.text(this, t => t('{current} of {total}', {current: this.#fmt(now), total: this.#fmt(hi)}), 'x3.player-controls'));
    }
  };
}

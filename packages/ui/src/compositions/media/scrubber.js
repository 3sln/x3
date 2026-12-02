// <x3ui-media-scrubber command="player.seek">: a slider over a range command.
//
// Gesture ownership: it reacts only to a pointer that went down on its own track (never hover, never
// a drag that began elsewhere), through the package's gesture.drag. Horizontal travel of 4 px claims the pointer;
// before that the page can still scroll vertically. While dragging it previews; on release it commits
// ONCE (one command run, so one undo), like a native range's `change`. A tap commits where it landed.
//
// Keyboard: Arrow keys step, PageUp/PageDown take the big step, Home/End jump; each commits.
// Screen readers hear "1:05 of 1:00:00" in the page's locale. Events: `x3ui-scrub` (bubbles, composed)
// with {value, previous} on each commit. Attributes: command (default player.seek), label.
// Custom states: :state(dragging), :state(disabled). Parts: track, rail, fill, knob, tip.
import {setState} from '../../core/popover.js';
import {uiOf, driverOf} from '../../internal/driver.js';

/** Media-scope chrome text for the scrubber's own labels. */
const text = (ui, f) => ui.i18n.text(ui.doc.documentElement, f, 'x3ui.media');

export const SCRUBBER_CSS = `
:host{display:block}
.track{position:relative;display:flex;align-items:center;block-size:var(--x3-hit,2.75rem);cursor:pointer;touch-action:pan-y;outline:none;user-select:none}
.rail,.fill{position:absolute;block-size:.35rem;border-radius:999px}
.rail{inset-inline:0;background:var(--x3-line-strong)}
.fill{inset-inline-start:0;background:var(--x3-accent-graphic)}
.knob{position:absolute;inline-size:1rem;block-size:1rem;margin-inline-start:-.5rem;border-radius:50%;background:var(--x3-accent-graphic);box-shadow:0 0 0 3px var(--x3-bg);transition:scale .12s}
.track:focus-visible .knob{outline:var(--x3-focus-width,2px) solid var(--x3-focus);outline-offset:2px}
:host(:state(dragging)) .knob{scale:1.3}
.tip{position:absolute;inset-block-end:100%;translate:-50% 0;display:none;padding:.25rem .4rem;border-radius:var(--x3-radius-2,4px);
  font:600 var(--x3-text-xs,.75rem)/1 var(--x3-font-mono,monospace);font-variant-numeric:tabular-nums;background:var(--x3-surface-inverse);color:var(--x3-fg-inverse)}
:host(:state(dragging)) .tip{display:block}
:host(:state(disabled)) .track{opacity:.5;cursor:default}
:host(:dir(rtl)) .tip{translate:50% 0}
@media (forced-colors:active){.rail{background:GrayText}.fill,.knob{background:Highlight}.tip{border:1px solid}}
`;

export function makeScrubber(win) {
  return class X3MediaScrubber extends win.HTMLElement {
    #internals = this.attachInternals?.();
    #ui = null;
    #cmds = null;
    #track; #fill; #knob; #tip; #off = []; #preview = null; #drag = null;
    get command() { return this.getAttribute('command') || 'player.seek'; }
    #state() { return this.#cmds?.get(this.command); }
    /** The slider's current value (the command's, not a drag preview). */
    get value() { return this.#state()?.value; }
    connectedCallback() {
      const ui = this.#ui = uiOf(this);
      const driver = driverOf('media', this);
      this.#cmds = driver?.registry ?? null;
      if (!ui) return;
      if (!this.#track) {
        const root = this.attachShadow({mode: 'open'});
        root.adoptedStyleSheets = [ui.css.norm, ui.css.base, driver?.css.scrubber].filter(Boolean);
        const mk = (cls, tag = 'span') => Object.assign(win.document.createElement(tag), {className: cls, part: cls});
        const rail = mk('rail'), fill = this.#fill = mk('fill'), knob = this.#knob = mk('knob'), tip = this.#tip = mk('tip');
        const track = this.#track = mk('track', 'div');
        track.setAttribute('role', 'slider');
        track.tabIndex = 0;
        track.append(rail, fill, knob, tip);
        root.append(track);
        track.addEventListener('keydown', e => this.#key(e));
      }
      this.#drag = ui.gesture.drag(this.#track, {
        axis: 'x', threshold: 4,
        onStart: () => (this.#state()?.enabled ? setState(this.#internals, 'dragging', true) : false),
        onMove: e => { this.#preview = this.#at(e.clientX); this.#paint(); },
        onEnd: () => { const v = this.#preview; this.#clear(); this.#commit(v); },
        onTap: e => { if (this.#state()?.enabled) this.#commit(this.#at(e.clientX)); },
        onCancel: () => { this.#clear(); this.#paint(); },
      });
      const paint = () => this.#paint();
      const cmds = this.#cmds;
      cmds?.addEventListener('change', paint);
      const unwatch = ui.i18n.watch(this, paint);
      this.#off = [() => cmds?.removeEventListener('change', paint), unwatch];
      this.#paint();
    }
    disconnectedCallback() {
      this.#drag?.(); this.#drag = null;
      this.#off.splice(0).forEach(f => f());
      this.#clear();
    }
    static get observedAttributes() { return ['command', 'label']; }
    attributeChangedCallback() { if (this.isConnected) this.#paint(); }
    #clear() { this.#preview = null; setState(this.#internals, 'dragging', false); }
    #at(x) {
      const s = this.#state(), r = this.#track.getBoundingClientRect(), lo = s.min ?? 0, hi = s.max ?? 100;
      const f = Math.max(0, Math.min(1, (this.matches(':dir(rtl)') ? r.right - x : x - r.left) / (r.width || 1)));
      return lo + f * (hi - lo);
    }
    #commit(v) {
      const s = this.#state();
      if (v == null || !s?.enabled) return;
      this.#cmds.invoke(s.name, v, {source: 'scrubber', invoker: this});
      this.dispatchEvent(new win.CustomEvent('x3ui-scrub', {bubbles: true, composed: true, detail: {value: v, previous: s.value}}));
    }
    #key(e) {
      const s = this.#state();
      if (!s?.enabled || e.altKey || e.ctrlKey || e.metaKey) return;
      const step = s.step || 1, big = s.bigStep || step * 10, v = Number(s.value) || 0, lo = s.min ?? 0, hi = s.max ?? 100;
      const rtl = this.matches(':dir(rtl)');
      const to = {ArrowRight: v + (rtl ? -step : step), ArrowLeft: v + (rtl ? step : -step), ArrowUp: v + step, ArrowDown: v - step,
        PageUp: v + big, PageDown: v - big, Home: lo, End: hi}[e.key];
      if (to === undefined) return;
      e.preventDefault();
      this.#commit(Math.max(lo, Math.min(hi, to)));
    }
    #paint() {
      const s = this.#state(), track = this.#track;
      if (!s || !track) return;
      const lo = s.min ?? 0, hi = s.max ?? 100, now = Number(s.value) || 0, v = this.#preview ?? now;
      const pct = hi > lo ? Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)) : 0;
      this.#fill.style.inlineSize = `${pct}%`;
      this.#knob.style.insetInlineStart = `${pct}%`;
      this.#tip.style.insetInlineStart = `${pct}%`;
      const fmt = x => (s.format ? s.format(x, this) : this.#ui.i18n.number(this, Math.round(x)));
      this.#tip.textContent = fmt(v);
      setState(this.#internals, 'disabled', !s.enabled);
      const set = (k, x) => track.setAttribute(k, x);
      set('aria-label', this.getAttribute('label') || s.label || text(this.#ui, t => t('Seek')));
      set('aria-valuemin', lo); set('aria-valuemax', hi); set('aria-valuenow', Math.round(now));
      set('aria-valuetext', text(this.#ui, t => t('{current} of {total}', {current: fmt(now), total: fmt(hi)})));
      set('aria-disabled', !s.enabled);
    }
  };
}

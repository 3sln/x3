// <x3ui-keymap-editor>: every binding, grouped, with the contexts it applies in (chips; the
// live ones highlighted). Record a chord or a two-key sequence with the SAME identity rule the
// matcher uses (keys.identify), see it refused with a reason (reserved, prefix, invalid) or
// resolve a clash (use here, or swap). Every change is persisted at once through the keymap driver.
// Fully keyboard operable: Tab to a row's Record button, Enter or Space to start, press the
// shortcut, Escape cancels, Backspace unassigns.
import {h} from './dom.js';
import {own} from './hints.js';

export const EDITOR_CSS = `
:host{display:block;color:var(--x3-fg)}
.f{inline-size:100%;margin-block-end:var(--x3-space-3)}
h3{margin:var(--x3-space-4) 0 var(--x3-space-1);font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong)}
ul{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:var(--x3-space-2);align-items:center;min-block-size:2.75rem;padding:.25rem 0;border-block-end:1px solid var(--x3-line)}
.keys{display:flex;flex-wrap:wrap;gap:.35rem;justify-content:flex-end;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.chord{display:inline-flex;gap:.3rem;align-items:center}
kbd{padding:0 .5em;border:1px solid var(--x3-line-strong);border-block-end-width:2px;background:var(--x3-surface-1);color:var(--x3-fg);font-size:1em;font-weight:var(--x3-weight-strong)}
.none{color:var(--x3-fg-subtle)}
.acts button{min-block-size:2rem;padding:0 .6rem;font-size:var(--x3-text-sm)}
@media (hover:hover){li:not(:hover,:focus-within) .rec{opacity:0}}
.rec[aria-pressed=true]{color:var(--x3-accent-text)}
.ctx{display:inline-block;margin-inline-start:.4rem;padding:.05rem .45rem;border-radius:999px;background:var(--x3-surface-2);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.ctx[data-live]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.mine{margin-inline-start:.4rem;color:var(--x3-accent-text);font-size:var(--x3-text-xs)}
.acts{display:flex;gap:.25rem}
.msg{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;padding:.4rem .6rem;border-radius:var(--x3-radius-2);
  background:var(--x3-warning-soft);color:var(--x3-warning-text);font-size:var(--x3-text-sm)}
.msg[data-info]{background:var(--x3-surface-2);color:var(--x3-fg-muted)}
.note,.empty{margin-block:var(--x3-space-3);color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.foot{display:flex;justify-content:flex-end}
@media (forced-colors:active){.ctx[data-live]{border:1px solid Highlight}.msg{border:1px solid CanvasText}kbd{border-color:CanvasText}}
`;

const MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn', 'FnLock']);
const HARD = ['invalid', 'reserved', 'prefix'];
const SEQ_WAIT = 900;
const fold = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function makeEditor(win, of = own) {
  return class X3KeymapEditor extends win.HTMLElement {
    /** Optional `(entry) => boolean` to hide bindings from the list (the nook's quick slots, say). */
    filter = null;
    #msgs = new Map(); #rec = null; #ended = null; #queued = false; #unwatch = null; #input; #list; #foot; #status; #offs = []; #ui = null; #km = null;
    get #tr() { return this.#ui.i18n.for(this, 'x3ui.keymap'); }
    #t = (id, params) => String(this.#tr(id, params));
    #fmt = combo => this.#ui.keys.format(combo, {t: w => String(this.#tr(w))});

    connectedCallback() {
      ({ui: this.#ui, km: this.#km} = of(this));
      const doc = this.ownerDocument, km = this.#km;
      if (!km) return;
      if (!this.shadowRoot) {
        this.attachShadow({mode: 'open'}).adoptedStyleSheets = [this.#ui.css.base, this.#km.css?.editor].filter(Boolean);
        this.#input = h(doc, 'input', {class: 'f', type: 'search', oninput: () => this.render()});
        this.#status = h(doc, 'p', {class: 'x3-sr-only', role: 'status'});
        this.#list = h(doc, 'div');
        this.#foot = h(doc, 'div', 'foot');
        this.shadowRoot.append(this.#input, this.#status, this.#list, this.#foot);
      }
      const again = () => this.#schedule();
      for (const [target, type] of [[this.#ui.keys, 'change'], [km, 'change']]) { target.addEventListener(type, again); this.#offs.push(() => target.removeEventListener(type, again)); }
      this.#ui.keys.addEventListener('live', this.#live); this.#offs.push(() => this.#ui.keys.removeEventListener('live', this.#live));
      this.#unwatch = this.#ui.i18n.watch(this, () => this.render());
      this.#ui.keys.loadReserved().then(() => { if (this.isConnected) this.render(); });
      this.render();
    }
    disconnectedCallback() {
      this.#endRec();
      this.#ended?.offUp(); this.#ended = null;
      this.#offs.splice(0).forEach(f => f());
      this.#unwatch?.();
    }

    #schedule() {
      if (this.#queued) return;
      this.#queued = true;
      queueMicrotask(() => { this.#queued = false; if (this.isConnected) this.render(); });
    }
    /** Context changed: flip which chips are live in place (no re-render, so focus stays). */
    #live = () => {
      const live = new Map(this.#ui.keys.list().map(e => [e.id, e.live]));
      for (const li of this.#list?.querySelectorAll('li[data-id]') ?? []) for (const c of li.querySelectorAll('.ctx')) c.toggleAttribute('data-live', !!live.get(li.dataset.id));
    };
    #say(text) { this.#status.textContent = ''; this.#status.textContent = text; }

    render() {
      if (!this.shadowRoot) return;
      const doc = this.ownerDocument, tr = this.#t, km = this.#km, mine = km.overrides();
      const focus = this.shadowRoot.activeElement?.dataset?.f;
      const q = fold(this.#input.value);
      this.#input.setAttribute('placeholder', tr('Filter shortcuts'));
      this.#input.setAttribute('aria-label', tr('Filter shortcuts'));
      const groups = new Map();
      for (const e of this.#ui.keys.list()) {
        if (this.filter && this.filter(e) === false) continue;
        if (q && !fold([e.label, e.group, ...e.whenLabels].join(' ')).includes(q)) continue;
        (groups.get(e.group) ?? groups.set(e.group, []).get(e.group)).push(e);
      }
      const out = [];
      for (const [group, rows] of groups) out.push(h(doc, 'section', {'aria-label': group}, h(doc, 'h3', '', group), h(doc, 'ul', '', ...rows.map(e => this.#row(doc, e, e.id in mine)))));
      if (!out.length) out.push(h(doc, 'p', 'empty', tr('No shortcuts found')));
      out.push(h(doc, 'p', 'note', tr('Changes save at once. A plain key waits a moment for a second key (a sequence). Escape cancels recording and Backspace unassigns.')));
      this.#list.replaceChildren(...out);
      this.#foot.replaceChildren(Object.keys(mine).length ? h(doc, 'button', {class: 'x3-quiet', type: 'button', 'data-f': 'all', onclick: () => { this.#msgs.clear(); km.reset(); this.#say(tr('All shortcuts reset')); }}, tr('Reset all')) : null);
      if (focus) this.shadowRoot.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus();
    }

    #row(doc, e, custom) {
      const tr = this.#t, rec = this.#rec?.id === e.id, msg = this.#msgs.get(e.id);
      const chips = e.whenLabels.map(l => h(doc, 'span', {class: 'ctx', 'data-live': e.live, title: tr('Only works when')}, l));
      return h(doc, 'li', {'data-id': e.id},
        h(doc, 'span', '', e.label, ...chips, custom ? h(doc, 'span', 'mine', tr('Customised')) : null),
        h(doc, 'span', 'keys', ...(e.keys.length ? e.keys.map(k => h(doc, 'span', 'chord', ...k.split(/\s+/).flatMap((c, i) => [i ? tr('then') : null, h(doc, 'kbd', '', this.#fmt(c))]))) : [h(doc, 'span', 'none', tr('none'))])),
        h(doc, 'span', 'acts',
          h(doc, 'button', {class: 'x3-quiet rec', type: 'button', 'data-f': `rec:${e.id}`, 'aria-pressed': String(rec), 'aria-label': tr('Record shortcut for {label}', {label: e.label}), onclick: ev => this.#record(e, ev.currentTarget)}, rec ? tr('Press keys…') : tr('Record')),
          custom ? h(doc, 'button', {class: 'x3-quiet', type: 'button', 'data-f': `reset:${e.id}`, 'aria-label': tr('Reset {label}', {label: e.label}), onclick: () => { this.#msgs.delete(e.id); this.#km.reset(e.id); this.#say(tr('Reset {label}', {label: e.label})); }}, tr('Reset')) : null),
        msg ? this.#message(doc, e, msg) : null);
    }

    #message(doc, e, m) {
      const tr = this.#t, km = this.#km, close = () => { this.#msgs.delete(e.id); this.render(); this.shadowRoot.querySelector(`[data-f="rec:${CSS.escape(e.id)}"]`)?.focus(); };
      if (m.type !== 'dup') return h(doc, 'div', {class: 'msg', 'data-info': m.type === 'info'}, m.text);
      const other = id => this.#ui.keys.list().find(x => x.id === id);
      const names = m.with.map(id => other(id)?.label ?? id).join(', ');
      const strip = id => (other(id)?.keys ?? []).filter(k => !m.combos.some(c => this.#ui.keys.normalize(c) === this.#ui.keys.normalize(k)));
      const apply = swap => {
        for (const id of m.with) km.remap(id, swap ? e.keys : strip(id));
        km.remap(e.id, m.combos);
        this.#msgs.delete(e.id);
        this.#say(tr('{keys} is now {label}', {keys: m.shown, label: e.label}));
      };
      return h(doc, 'div', {class: 'msg'}, tr('{keys} is already used by {other}', {keys: m.shown, other: names}),
        h(doc, 'button', {class: 'x3-secondary', type: 'button', 'data-f': `use:${e.id}`, onclick: () => apply(false)}, tr('Use here')),
        m.with.length === 1 && km.validate(m.with[0], e.keys).ok ? h(doc, 'button', {class: 'x3-secondary', type: 'button', onclick: () => apply(true)}, tr('Swap')) : null,
        h(doc, 'button', {class: 'x3-quiet', type: 'button', onclick: close}, tr('Cancel')));
    }

    /* ---- recording ---- */
    #endRec() {
      const r = this.#rec;
      if (!r) return;
      this.#rec = null;
      clearTimeout(r.timer);
      r.release(); r.off();
      // the key that finished the recording is still down: swallow its keyup so it cannot click anything
      r.ended = true;
      this.#ended?.offUp();
      this.#ended = r;
      setTimeout(r.offUp, 400);
    }
    #record(e, btn) {
      this.#endRec();
      const doc = this.ownerDocument, tr = this.#t, release = this.#km.pause();
      const chords = [];
      const rec = this.#rec = {id: e.id, timer: 0, release, off: () => {}, offUp: () => {}};
      this.#msgs.delete(e.id);
      const finish = combos => { this.#endRec(); combos === null ? this.render() : this.#commit(e, combos); };
      const onKey = ev => {
        if (MODS.has(ev.key)) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        if (ev.repeat) return;
        const modified = /^(?:.*\+)?(?:Mod|Ctrl|Alt|Meta)\+/.test(this.#ui.keys.identify(ev));
        if (ev.key === 'Escape' && !modified) return finish(null);
        if (ev.key === 'Backspace' && !modified && !chords.length) return finish([]);
        chords.push(this.#ui.keys.identify(ev));
        clearTimeout(rec.timer);
        if ((modified && chords.length === 1) || chords.length >= 2) return finish([chords.join(' ')]);
        this.#say(this.#fmt(chords[0]));
        rec.timer = setTimeout(() => finish([chords.join(' ')]), SEQ_WAIT);
      };
      const onUp = ev => { if (!MODS.has(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); if (rec.ended) rec.offUp(); } };
      const cancel = () => finish(null);
      doc.addEventListener('keydown', onKey, true);
      doc.addEventListener('keyup', onUp, true);
      doc.addEventListener('pointerdown', cancel, true);
      win.addEventListener('blur', cancel);
      rec.off = () => { doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', cancel, true); win.removeEventListener('blur', cancel); };
      rec.offUp = () => doc.removeEventListener('keyup', onUp, true);
      btn.setAttribute('aria-pressed', 'true');
      btn.textContent = tr('Press keys…');
      this.#say(tr('Recording. Press the shortcut. Escape cancels and Backspace unassigns.'));
    }

    async #commit(e, combos) {
      const tr = this.#t, km = this.#km, back = () => { this.render(); this.shadowRoot.querySelector(`[data-f="rec:${CSS.escape(e.id)}"]`)?.focus(); };
      if (!combos.length) { km.remap(e.id, []); this.#say(tr('Unassigned {label}', {label: e.label})); return back(); }
      await this.#ui.keys.loadReserved();
      const v = km.validate(e.id, combos), shown = combos.map(this.#fmt).join(', ');
      const hard = v.problems.find(p => HARD.includes(p.reason));
      if (hard) {
        const text = hard.reason === 'reserved' ? tr('{keys} cannot be used: {reason}', {keys: shown, reason: hard.note ?? tr('the browser or system uses it')})
          : hard.reason === 'prefix' ? tr('{keys} clashes with {others}, which starts with it or is part of it', {keys: shown, others: hard.with.map(id => this.#ui.keys.list().find(x => x.id === id)?.label ?? id).join(', ')})
          : tr('{keys} is not a valid shortcut', {keys: shown});
        this.#msgs.set(e.id, {type: 'error', text}); this.#say(text);
        return back();
      }
      const dup = v.problems.find(p => p.reason === 'duplicate');
      if (dup) { this.#msgs.set(e.id, {type: 'dup', with: dup.with, combos, shown}); this.#say(tr('{keys} is already used by {other}', {keys: shown, other: dup.with.join(', ')})); return back(); }
      km.remap(e.id, combos);
      const ctx = v.problems.find(p => p.reason === 'context');
      const text = ctx && tr('{keys} also runs {others} in another context; the most specific context wins.', {keys: shown, others: ctx.with.map(id => this.#ui.keys.list().find(x => x.id === id)?.label ?? id).join(', ')});
      if (ctx) this.#msgs.set(e.id, {type: 'info', text});
      this.#say(text || tr('{keys} is now {label}', {keys: shown, label: e.label}));
      back();
    }
  };
}

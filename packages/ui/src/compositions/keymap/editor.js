// <x3ui-keymap-editor>: every listed command (and every other binding record), grouped, with its shortcuts and the
// contexts they apply in (chips; the live ones highlighted). A row holds several shortcuts; an unbound command
// shows an "Add shortcut" slot. Record a chord or a two-key sequence with the SAME identity rule the matcher uses
// (keys.identify), see it refused with a reason (reserved, prefix, invalid) or resolve a clash (use here, swap).
// A shortcut opens a small panel: change its keys, remove it, its value for a choice or a range, and (Advanced)
// the condition it works under. Every change is saved at once through the keymap driver.
// Fully keyboard operable: Tab to a row's buttons, Enter or Space to start, press the shortcut, Escape cancels.
import {h} from './dom.js';
import {own} from './hints.js';
import {chips, toData} from '../../spine/ui-flags.js';

export const EDITOR_CSS = `
:host{display:block;color:var(--x3-fg);container-type:inline-size}
.f{inline-size:100%;margin-block-end:var(--x3-space-3)}
h3{margin:var(--x3-space-4) 0 var(--x3-space-1);font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong)}
ul{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:var(--x3-space-1) var(--x3-space-2);align-items:center;min-block-size:2.75rem;padding:.25rem 0;border-block-end:1px solid var(--x3-line)}
@container (max-width:30rem){li{grid-template-columns:minmax(0,1fr) auto}.keys{grid-column:1;justify-content:flex-start}}
.keys{display:flex;flex-wrap:wrap;gap:.25rem;justify-content:flex-end;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
button{border:0}
.k kbd{display:inline-flex}
.k{display:inline-flex;gap:.3rem;align-items:center;min-block-size:2rem;padding:0 .35rem;font-size:var(--x3-text-sm)}
.k[aria-expanded=true]{background:var(--x3-surface-2)}
kbd{padding:0 .5em;border:1px solid var(--x3-line-strong);border-block-end-width:2px;background:var(--x3-surface-1);color:var(--x3-fg);font-size:1em;font-weight:var(--x3-weight-strong)}
.arg{color:var(--x3-fg)}
.none{color:var(--x3-fg-subtle)}
.acts{display:flex;gap:.25rem}
.acts button{min-block-size:2rem;padding:0 .5rem;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.add[data-slot]{color:var(--x3-accent-text)}
@media (hover:hover){li:not(:hover,:focus-within) .add:not([data-slot]){opacity:0}}
.ctx{display:inline-block;margin-inline-start:.4rem;padding:.05rem .45rem;border-radius:999px;background:var(--x3-surface-2);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.ctx[data-live]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.mine{margin-inline-start:.4rem;color:var(--x3-accent-text);font-size:var(--x3-text-xs)}
.msg,.pan{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;padding:.4rem .6rem;border-radius:var(--x3-radius-2);font-size:var(--x3-text-sm)}
.msg{background:var(--x3-warning-soft);color:var(--x3-warning-text)}
.msg[data-info]{background:var(--x3-surface-2);color:var(--x3-fg-muted)}
.pan{background:var(--x3-surface-2)}
.pan label{display:inline-flex;gap:.4rem;align-items:center}
.pan input[type=number]{inline-size:6rem}
details{flex-basis:100%}
details>div{display:grid;gap:var(--x3-space-2);padding-block:var(--x3-space-2)}
fieldset{display:grid;gap:.35rem;margin:0;padding:0;border:0}
.note,.empty{margin-block:var(--x3-space-3);color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.foot{display:flex;justify-content:flex-end}
@media (forced-colors:active){button{border:1px solid ButtonText}.ctx[data-live]{border:1px solid Highlight}.msg,.pan{border:1px solid CanvasText}kbd{border-color:CanvasText}}
`;

const MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn', 'FnLock']);
const HARD = ['invalid', 'reserved', 'prefix'];
const SEQ_WAIT = 900;
const fold = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const flat = d => (typeof d === 'string' ? d : d?.not && typeof d.not === 'string' ? `!${d.not}` : null); // a term: 'x' | '!x'
/** A condition as {mode: 'all'|'any', terms: {id: 'on'|'off'}}, or null when it is not one flat list of flags. */
function picked(d) {
  if (d == null) return null;
  const [mode, xs] = typeof d === 'string' || d.not ? ['all', [d]] : d.all ? ['all', d.all] : ['any', d.any];
  const terms = {};
  for (const x of xs) { const t = flat(x); if (!t) return null; terms[t.replace('!', '')] = t[0] === '!' ? 'off' : 'on'; }
  return {mode, terms};
}
const unpick = ({mode, terms}) => ({[mode]: Object.entries(terms).filter(([, v]) => v).map(([id, v]) => (v === 'off' ? {not: id} : id))});

export function makeEditor(win, of = own) {
  return class X3KeymapEditor extends win.HTMLElement {
    /** Optional `(row) => boolean` to hide rows ({id, command, label, group, keys}; the nook's quick slots, say). */
    filter = null;
    #msgs = new Map(); #rec = null; #ended = null; #queued = false; #unwatch = null; #input; #list; #foot; #status; #offs = []; #ui = null; #km = null;
    #open = null; // the panel: {row, rec?, i?, combos?, args?, when?} (no rec: a draft for a new record)
    get #tr() { return this.#ui.i18n.for(this, 'x3ui.keymap'); }
    #t = (id, params) => String(this.#tr(id, params));
    #fmt = combo => this.#km.keys.format(combo, {t: w => String(this.#tr(w))});
    #shown = combos => [].concat(combos).map(this.#fmt).join(', ');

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
      const on = (target, type, fn) => { if (target) { target.addEventListener(type, fn); this.#offs.push(() => target.removeEventListener(type, fn)); } };
      on(km.keys, 'change', again); on(km, 'change', again); on(km.commands, 'registry', again);
      on(km.keys, 'live', this.#live);
      this.#unwatch = this.#ui.i18n.watch(this, () => this.render());
      km.keys.loadReserved().then(() => { if (this.isConnected) this.render(); });
      this.render();
      const c = this.getAttribute('command');
      if (c) this.reveal(c);
    }
    disconnectedCallback() {
      this.#endRec();
      this.#ended?.offUp(); this.#ended = null;
      this.#offs.splice(0).forEach(f => f());
      this.#unwatch?.();
    }

    /** Scroll command `name`'s row into view and focus its Add button. */
    reveal(name) {
      if (!this.shadowRoot) return;
      if (this.#input.value) { this.#input.value = ''; this.render(); }
      const b = this.shadowRoot.querySelector(`[data-f="add:${CSS.escape(name)}"]`);
      b?.scrollIntoView?.({block: 'nearest'});
      b?.focus();
    }

    #schedule() {
      if (this.#queued) return;
      this.#queued = true;
      queueMicrotask(() => { this.#queued = false; if (this.isConnected) this.render(); });
    }
    /** Context changed: flip which chips are live in place (no re-render, so focus stays). */
    #live = () => { for (const c of this.#list?.querySelectorAll('.ctx') ?? []) c.toggleAttribute('data-live', !!c.live?.()); };
    #say(text) { this.#status.textContent = ''; this.#status.textContent = text; }
    #chip(doc, label, live) {
      const c = h(doc, 'span', {class: 'ctx', 'data-live': !!live(), title: this.#t('Only works when')}, label);
      c.live = live;
      return c;
    }

    /** The rows: one per command the user may bind (listed, or with keys), then one per record of no command. */
    #rows() {
      const km = this.#km, keys = km.keys, cmds = km.commands, all = keys.list(), rows = [];
      for (const s of cmds?.list({all: true}) ?? []) {
        const recs = all.filter(e => e.command === s.name);
        if (s.label && (s.listed || recs.some(e => e.keys.length || e.custom))) rows.push({id: s.name, command: s.name, label: String(s.label), group: s.group, s, recs});
      }
      for (const e of all) if (!e.command || !cmds?.has(e.command)) rows.push({id: e.id, command: null, label: String(e.label ?? e.id), group: e.group, recs: [e]});
      return rows;
    }

    render() {
      if (!this.shadowRoot) return;
      const doc = this.ownerDocument, tr = this.#t, km = this.#km;
      const focus = this.shadowRoot.activeElement?.dataset?.f;
      const q = fold(this.#input.value);
      this.#input.setAttribute('placeholder', tr('Filter shortcuts'));
      this.#input.setAttribute('aria-label', tr('Filter shortcuts'));
      const groups = new Map();
      let custom = false;
      for (const r of this.#rows()) {
        r.keys = r.recs.flatMap(e => e.keys);
        custom ||= r.recs.some(e => e.custom);
        if (this.filter && this.filter(r) === false) continue;
        if (q && !fold([r.label, r.group, ...r.recs.flatMap(e => e.whenLabels), ...(r.s?.whenLabels ?? [])].join(' ')).includes(q)) continue;
        (groups.get(r.group) ?? groups.set(r.group, []).get(r.group)).push(r);
      }
      const out = [];
      for (const [group, rows] of groups) out.push(h(doc, 'section', {'aria-label': group}, h(doc, 'h3', '', group), h(doc, 'ul', '', ...rows.map(r => this.#row(doc, r)))));
      if (!out.length) out.push(h(doc, 'p', 'empty', tr('No shortcuts found')));
      out.push(h(doc, 'p', 'note', tr('Changes save at once. A plain key waits a moment for a second key (a sequence). Escape cancels recording and Backspace unassigns.')));
      this.#list.replaceChildren(...out);
      this.#foot.replaceChildren(custom ? h(doc, 'button', {class: 'x3-quiet', type: 'button', 'data-f': 'all', onclick: () => { this.#msgs.clear(); this.#open = null; km.reset(); this.#say(tr('All shortcuts reset')); }}, tr('Reset all')) : '');
      if (focus) this.shadowRoot.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus();
    }

    #keysOf(doc, combo) {
      return combo.trim().split(/\s+/).flatMap((c, i) => [i ? ` ${this.#t('then')} ` : null, h(doc, 'kbd', '', this.#fmt(c))]).filter(Boolean);
    }

    #row(doc, r) {
      const tr = this.#t, km = this.#km, msg = this.#msgs.get(r.id);
      let open = this.#open?.row === r.id ? this.#open : null;
      if (open?.rec) { // follow the record's current state; it may be gone
        open.rec = r.recs.find(x => x.id === open.rec.id);
        if (!open.rec || open.i >= open.rec.keys.length) open = this.#open = null;
      }
      const custom = r.recs.some(e => e.custom), w = r.s?.when;
      const chipsOf = r.s ? [...chips(w).map((c, k) => this.#chip(doc, c.label, () => chips(w)[k]?.live)), ...(r.s.whenLabel ? [this.#chip(doc, r.s.whenLabel, () => km.keys.list({command: r.command})[0]?.live)] : [])]
        : r.recs[0].whenLabels.map(l => this.#chip(doc, l, () => km.keys.list().find(x => x.id === r.id)?.live));
      const scs = r.recs.flatMap(e => e.keys.map((combo, i) => {
        const f = `k:${e.id}:${i}`, here = open?.rec?.id === e.id && open.i === i;
        const label = tr('{keys} for {label}', {keys: this.#shown(combo), label: e.arg != null ? `${r.label}: ${e.arg}` : r.label});
        return h(doc, 'button', {class: 'x3-quiet k', type: 'button', 'data-f': f, 'aria-expanded': String(!!here), 'aria-label': label,
          onclick: () => { this.#msgs.delete(r.id); this.#open = here ? null : {row: r.id, rec: e, i}; this.render(); if (!here) this.#focus(`rec:${e.id}:${i}`); }},
        ...this.#keysOf(doc, combo), e.arg != null ? h(doc, 'span', 'arg', e.arg) : null,
        ...(r.command && e.own ? e.whenLabels.map(l => this.#chip(doc, l, () => km.keys.list().find(x => x.id === e.id)?.live)) : []));
      }));
      const rec = this.#rec?.row === r.id && this.#rec.add;
      return h(doc, 'li', {'data-id': r.id},
        h(doc, 'span', '', r.label, ...chipsOf, custom ? h(doc, 'span', 'mine', tr('Customised')) : null),
        h(doc, 'span', 'keys', ...(scs.length || rec ? scs : [h(doc, 'span', 'none', tr('none'))])),
        h(doc, 'span', 'acts',
          h(doc, 'button', {class: 'x3-quiet add', type: 'button', 'data-f': `add:${r.id}`, 'data-slot': !scs.length, 'aria-pressed': String(!!rec),
            'aria-label': rec ? null : scs.length ? tr('Add a shortcut for {label}', {label: r.label}) : tr('Add shortcut'),
            onclick: ev => this.#record({row: r}, ev.currentTarget)}, rec ? tr('Press keys…') : scs.length ? '+' : tr('Add shortcut')),
          custom ? h(doc, 'button', {class: 'x3-quiet', type: 'button', 'data-f': `reset:${r.id}`, 'aria-label': tr('Reset {label}', {label: r.label}),
            onclick: () => { this.#msgs.delete(r.id); this.#open = null; r.recs.filter(e => e.custom).forEach(e => km.reset(e.id)); this.#say(tr('Reset {label}', {label: r.label})); }}, tr('Reset')) : null),
        msg ? this.#message(doc, r, msg) : open ? this.#panel(doc, r, open) : null);
    }

    /* ---- the panel: one shortcut (change, remove, value, condition) or a draft for a new one ---- */
    #panel(doc, r, p) {
      const tr = this.#t, km = this.#km, e = p.rec, kind = r.s?.kind, draft = !e;
      const close = f => { this.#open = null; this.render(); this.#focus(f); };
      const kids = [h(doc, 'span', '', tr('{keys} for {label}', {keys: this.#shown(draft ? p.combos : e.keys[p.i]), label: r.label}))];
      // the value a choice or a range runs with (only records that carry one, or a draft for such a command)
      if ((draft || e.args !== undefined) && (kind === 'choice' || kind === 'range')) kids.push(this.#argField(doc, r, p));
      kids.push(this.#condition(doc, r, p));
      if (draft) kids.push(
        h(doc, 'button', {class: 'x3-secondary', type: 'button', 'data-f': `save:${r.id}`, onclick: () => {
          km.add({command: r.command, keys: p.combos, args: p.args, when: p.when});
          this.#say(tr('{keys} is now {label}', {keys: this.#shown(p.combos), label: r.label}));
          close(`add:${r.id}`);
        }}, tr('Save')),
        h(doc, 'button', {class: 'x3-quiet', type: 'button', onclick: () => close(`add:${r.id}`)}, tr('Cancel')));
      else kids.push(
        h(doc, 'button', {class: 'x3-secondary', type: 'button', 'data-f': `rec:${e.id}:${p.i}`, 'aria-pressed': 'false', onclick: ev => this.#record({row: r, rec: e, i: p.i}, ev.currentTarget)}, tr('Change keys')),
        h(doc, 'button', {class: 'x3-quiet', type: 'button', 'data-f': `rm:${e.id}:${p.i}`, onclick: () => {
          const rest = e.keys.filter((_, j) => j !== p.i);
          rest.length ? km.change(e.id, {keys: rest}) : km.remove(e.id);
          this.#say(tr('Removed {keys} from {label}', {keys: this.#shown(e.keys[p.i]), label: r.label}));
          close(`add:${r.id}`);
        }}, tr('Remove')),
        h(doc, 'button', {class: 'x3-quiet', type: 'button', onclick: () => close(`k:${e.id}:${p.i}`)}, tr('Done')));
      return h(doc, 'div', {class: 'pan', role: 'group', 'aria-label': kids[0].textContent,
        onkeydown: ev => { if (ev.key === 'Escape' && !this.#rec) { ev.preventDefault(); close(draft ? `add:${r.id}` : `k:${e.id}:${p.i}`); } }}, ...kids);
    }

    #argField(doc, r, p) {
      const tr = this.#t, km = this.#km, s = r.s, e = p.rec;
      const set = v => { if (e) km.change(e.id, {args: v}); else p.args = v; };
      if (s.kind === 'choice') {
        const cur = e ? e.args : p.args ??= s.options[0]?.value;
        const sel = h(doc, 'select', {onchange: () => set(s.options.find(o => String(o.value) === sel.value)?.value)},
          ...s.options.map(o => h(doc, 'option', {value: String(o.value), selected: String(o.value) === String(cur)}, String(o.label))));
        return h(doc, 'label', '', tr('Value'), sel);
      }
      const cur = e ? e.args?.by : (p.args ??= {by: s.step ?? 1}).by;
      const num = h(doc, 'input', {type: 'number', step: 'any', value: String(cur ?? ''), onchange: () => { const n = Number(num.value); if (Number.isFinite(n) && n) set({by: n}); }});
      return h(doc, 'label', '', tr('Change by'), num);
    }

    /** Advanced: the condition, as data over the app's labelled flags. An app cell (no data) is shown, not edited. */
    #condition(doc, r, p) {
      const tr = this.#t, km = this.#km, ctx = km.flags, e = p.rec, base = e ? e.base : r.s?.when;
      const stored = e ? (e.user ? km.user().add.find(x => x.id === e.id)?.when : km.user().change[e.id]?.when) : p.when;
      const mine = stored !== undefined;
      // the app's own condition must be data to start from; an app cell is shown, not edited
      const pick = mine ? picked(stored) : base == null ? {mode: 'all', terms: {}} : picked(toData(base, ctx));
      const body = h(doc, 'div');
      if (!ctx || !pick) body.append(h(doc, 'span', '', tr('Set by the app')));
      else {
        const state = pick, mode = !mine ? 'same' : p.only || Object.values(state.terms).some(Boolean) ? 'only' : 'always';
        const save = v => { if (e) km.change(e.id, {when: v}); else { p.when = v; this.render(); } };
        const name = `w${Math.random().toString(36).slice(2)}`;
        const radio = (v, label) => h(doc, 'label', '', h(doc, 'input', {type: 'radio', name, value: v, 'data-f': `w:${v}`, checked: mode === v,
          onchange: () => { p.only = v === 'only'; save(v === 'same' ? undefined : v === 'always' ? {all: []} : unpick(state)); }}), label);
        const terms = h(doc, 'fieldset', {disabled: mode !== 'only'},
          h(doc, 'select', {'data-f': 'wm', 'aria-label': tr('Only when…'), onchange: ev => { state.mode = ev.target.value; save(unpick(state)); }},
            h(doc, 'option', {value: 'all', selected: state.mode === 'all'}, tr('All of these')),
            h(doc, 'option', {value: 'any', selected: state.mode === 'any'}, tr('Any of these'))),
          ...ctx.labelled().map(f => h(doc, 'label', '', f.label, h(doc, 'select', {'data-f': `wf:${f.id}`, onchange: ev => { state.terms[f.id] = ev.target.value; save(unpick(state)); }},
            ...[['', '—'], ['on', tr('yes')], ['off', tr('no')]].map(([v, l]) => h(doc, 'option', {value: v, selected: (state.terms[f.id] ?? '') === v}, l))))));
        body.append(h(doc, 'fieldset', '', radio('same', tr('Default')), radio('always', tr('Everywhere')), radio('only', tr('Only when…'))), terms);
      }
      const d = h(doc, 'details', {open: p.adv || mine || null, ontoggle: () => { p.adv = d.open; }}, h(doc, 'summary', {'data-f': 'adv'}, tr('Advanced: when it works')), body);
      return d;
    }

    #focus(f) { this.shadowRoot.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus(); }

    #message(doc, r, m) {
      const tr = this.#t, km = this.#km, close = () => { this.#msgs.delete(r.id); this.render(); this.#focus(m.back); };
      if (m.type !== 'dup') return h(doc, 'div', {class: 'msg', 'data-info': m.type === 'info'}, m.text);
      const all = km.keys.list(), other = id => all.find(x => x.id === id);
      const names = m.with.map(id => other(id)?.label ?? id).join(', ');
      const same = k => m.combos.some(c => km.keys.normalize(c) === km.keys.normalize(k));
      const was = m.target.rec?.keys[m.target.i];
      const apply = swap => {
        for (const id of m.with) {
          const ks = other(id)?.keys ?? [];
          km.change(id, {keys: swap ? ks.map(k => (same(k) ? was : k)) : ks.filter(k => !same(k))});
        }
        this.#msgs.delete(r.id);
        this.#apply(m.target, m.combos);
      };
      return h(doc, 'div', {class: 'msg'}, tr('{keys} is already used by {other}', {keys: m.shown, other: names}),
        h(doc, 'button', {class: 'x3-secondary', type: 'button', 'data-f': `use:${r.id}`, onclick: () => apply(false)}, tr('Use here')),
        was && m.with.length === 1 && km.validate(m.with[0], [was]).ok ? h(doc, 'button', {class: 'x3-secondary', type: 'button', onclick: () => apply(true)}, tr('Swap')) : null,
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
    /** Record keys for `target`: {row, rec, i} changes that shortcut; {row} adds one. */
    #record(target, btn) {
      this.#endRec();
      const doc = this.ownerDocument, tr = this.#t, release = this.#km.pause();
      const chords = [];
      const rec = this.#rec = {row: target.row.id, add: !target.rec, timer: 0, release, off: () => {}, offUp: () => {}};
      this.#msgs.delete(target.row.id);
      const finish = combos => { this.#endRec(); combos === null ? this.#back(target) : this.#commit(target, combos); };
      const onKey = ev => {
        if (MODS.has(ev.key)) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        if (ev.repeat) return;
        const modified = /^(?:.*\+)?(?:Mod|Ctrl|Alt|Meta)\+/.test(this.#km.keys.identify(ev));
        if (ev.key === 'Escape' && !modified) return finish(null);
        if (ev.key === 'Backspace' && !modified && !chords.length) return finish([]);
        chords.push(this.#km.keys.identify(ev));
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
    // where focus goes after an outcome: the button that started it
    #back(target) {
      this.render();
      this.#focus(target.rec ? `rec:${target.rec.id}:${target.i}` : `add:${target.row.id}`);
    }

    async #commit(target, combos) {
      const tr = this.#t, km = this.#km, r = target.row, e = target.rec, back = () => this.#back(target);
      if (!combos.length) { // Backspace: remove the shortcut being changed
        if (e) { const rest = e.keys.filter((_, j) => j !== target.i); rest.length ? km.change(e.id, {keys: rest}) : km.remove(e.id); this.#open = null; this.#say(tr('Unassigned {label}', {label: r.label})); }
        return this.#back({row: r});
      }
      await km.keys.loadReserved();
      const v = km.validate(e?.id ?? '\0new', combos, e ? {} : {when: r.s?.when}), shown = this.#shown(combos);
      const label = id => km.keys.list().find(x => x.id === id)?.label ?? id;
      const hard = v.problems.find(p => HARD.includes(p.reason));
      if (hard) {
        const text = hard.reason === 'reserved' ? tr('{keys} cannot be used: {reason}', {keys: shown, reason: hard.note ?? tr('the browser or system uses it')})
          : hard.reason === 'prefix' ? tr('{keys} clashes with {others}, which starts with it or is part of it', {keys: shown, others: hard.with.map(label).join(', ')})
          : tr('{keys} is not a valid shortcut', {keys: shown});
        this.#msgs.set(r.id, {type: 'error', text}); this.#say(text);
        return back();
      }
      const dup = v.problems.find(p => p.reason === 'duplicate');
      if (dup) {
        this.#msgs.set(r.id, {type: 'dup', with: dup.with, combos, shown, target, back: e ? `rec:${e.id}:${target.i}` : `add:${r.id}`});
        this.#say(tr('{keys} is already used by {other}', {keys: shown, other: dup.with.map(label).join(', ')}));
        return back();
      }
      const ctx = v.problems.find(p => p.reason === 'context');
      const text = ctx && tr('{keys} also runs {others} in another context; the most specific context wins.', {keys: shown, others: ctx.with.map(label).join(', ')});
      if (ctx) this.#msgs.set(r.id, {type: 'info', text});
      this.#apply(target, combos, text);
    }

    #apply(target, combos, note) {
      const tr = this.#t, km = this.#km, r = target.row, e = target.rec, kind = r.s?.kind, shown = this.#shown(combos);
      if (!e && r.command && (kind === 'choice' || kind === 'range')) { // ask for the value first
        this.#open = {row: r.id, combos};
        this.render();
        return this.#focus(`save:${r.id}`);
      }
      if (e) { km.change(e.id, {keys: e.keys.map((k, j) => (j === target.i ? combos[0] : k))}); this.#open = {row: r.id, rec: {...e}, i: target.i}; }
      else if (r.command) km.add({command: r.command, keys: combos});
      else km.change(r.recs[0].id, {keys: [...r.recs[0].keys, ...combos]});
      this.#say(note || tr('{keys} is now {label}', {keys: shown, label: r.label}));
      this.#back(target);
    }
  };
}

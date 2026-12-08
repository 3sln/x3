// @3sln/ui/select: <x3ui-select>, a choice control that replaces the native <select>: a combobox trigger, a listbox in a
// popover (a bottom sheet on small screens), a filter that appears when the list is long, option icons and details, and
// custom rendering. Form-associated: name, value, required, disabled, reset and restore, :invalid.
//
//   <x3ui-select name="size" placeholder="Size"><option>Small</option><option selected>Large</option></x3ui-select>
//   el.options = [{value, label, icon?, detail?, disabled?, why?, group?}] | cell of those | (query, {signal}) => options
//
// The trigger is `role=combobox` (select-only pattern); focus stays on it while the popup is open, with
// `aria-activedescendant` into the listbox. With a filter, the filter field owns focus instead. A sheet with no filter
// focuses its listbox. `install(ui)` defines the element and returns {css: {select}, dispose()}.
import {DEV} from '#dev';
import {single, sheet, uiOf, driverOf} from '../../internal/driver.js';
import {isCell} from '../../internal/cells.js';
import {i18n} from '../../core/i18n.js';
import {fold} from '../pick/sources.js';

export const SELECT_CSS = `
:host{display:inline-block;vertical-align:middle;max-inline-size:100%;
  inline-size:var(--x3-field-inline-size,calc(var(--x3-select-ch,8) * 1ch + var(--x3-control-px) * 1.5 + var(--x3-space-2) + 1.25rem + 2px))} /* the shared field width, else room for the longest label, so the control never resizes as the value changes */
:host([hidden]){display:none}
.trigger{box-sizing:border-box;display:flex;align-items:center;gap:var(--x3-space-2);inline-size:100%;min-block-size:var(--x3-control-h);
  padding:0 calc(var(--x3-control-px) * .75);border:1px solid var(--x3-line-strong);border-radius:var(--x3-radius-control);
  background:var(--x3-surface-1);color:var(--x3-fg);font-size:max(var(--x3-control-text),var(--x3-field-min-text,0px));text-align:start;cursor:pointer;user-select:none}
.trigger:focus-visible,.trigger[aria-expanded=true]{border-color:var(--x3-focus)}
.trigger:focus-visible{outline-offset:0}
:host([aria-invalid=true]) .trigger{border-color:var(--x3-danger)}
.trigger[aria-disabled=true]{opacity:.45;cursor:not-allowed}
.value{flex:1;display:flex;align-items:center;gap:var(--x3-space-2);min-inline-size:0;overflow:hidden}
.value[data-empty]{color:var(--x3-fg-muted)}
.t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.d{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.value .d{flex:none;max-inline-size:40%}
.chev{flex:none;color:var(--x3-fg-muted);--x3-icon-size:1.25rem}
.ic{flex:none;display:inline-grid;place-items:center;--x3-icon-size:1.25rem}
x3ui-popover::part(surface){padding:0;scroll-padding-block:3.25rem var(--x3-space-1)}
.filter{position:sticky;inset-block-start:0;z-index:1;padding:var(--x3-space-1);background:var(--x3-surface-float)}
.filter[hidden]{display:none}
.filter input{inline-size:100%;box-sizing:border-box}
.list{padding:var(--x3-space-1)}
.list:focus-visible{outline-offset:-2px}
.list:empty{display:none}
.o{position:relative;display:flex;align-items:center;gap:var(--x3-space-3);padding:.4rem var(--x3-space-3);min-block-size:max(2.25rem,var(--x3-hit,0px));
  border-radius:var(--x3-radius-2);cursor:pointer;content-visibility:auto;contain-intrinsic-block-size:auto 2.25rem}
.o[data-active]{background:var(--x3-state-hover)}
.o[aria-selected=true]:not([data-active]){background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.o[aria-disabled=true]{opacity:.55;cursor:not-allowed}
.o .txt{flex:1;min-inline-size:0;display:grid}
.ck{flex:none;--x3-icon-size:1.25rem;visibility:hidden}
.o[aria-selected=true] .ck{visibility:visible}
.g{padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-1);font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);letter-spacing:.04em}
mark{background:none;color:inherit;font-weight:var(--x3-weight-strong);text-decoration:underline}
.msg{padding:var(--x3-space-4);text-align:center;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.msg:empty{display:none}
@media (forced-colors:active){
.trigger{border-color:ButtonText;background:ButtonFace;color:ButtonText}
.trigger:focus-visible{outline:2px solid Highlight}
.o[data-active]{background:Highlight;color:HighlightText;forced-color-adjust:none}
.o[data-active] :is(.d,x3ui-icon){color:inherit}
.o[aria-selected=true] .ck{color:inherit}
}
`;

const SCOPE = 'x3ui.select';
let uid = 0;

/** The select driver for `ui`: defines `<x3ui-select>`; `{css: {select}, dispose()}`. */
export function install(ui, options = {}) {
  return single('select', ui, options, () => ({css: {select: sheet(ui, SELECT_CSS)}, dispose() {}}), define);
}

const same = (a, b) => Object.is(a, b) || (a != null && b != null && String(a) === String(b));
const empty = v => v == null || v === '';
const PRINTABLE = e => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

/** `{value, label, ...}` for an option given as an object or a bare value. */
const rec = o => {
  const x = o !== null && typeof o === 'object' ? o : {value: o};
  const label = String(x.label ?? x.value ?? '');
  return {o: x, value: x.value, label, detail: x.detail == null ? '' : String(x.detail), icon: x.icon, disabled: !!x.disabled, why: x.why ? String(x.why) : '', group: x.group == null ? null : String(x.group), f: fold(label), fd: fold(x.detail)};
};

function define(win) {
  if (win.customElements.get('x3ui-select')) return;
  const doc = win.document;
  const h = (tag, attrs = {}, ...kids) => {
    const el = doc.createElement(tag);
    for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    el.append(...kids.filter(k => k != null && k !== false));
    return el;
  };
  const iconEl = (icon, cls = 'ic') => {
    if (icon == null || icon === '') return null;
    const el = h('span', {class: cls, part: 'icon', 'aria-hidden': 'true'});
    el.append(typeof icon === 'string' ? h('x3ui-icon', {key: icon}) : icon.cloneNode(true));
    return el;
  };
  const mark = (text, q) => {
    const f = fold(text), i = q && f.length === text.length ? f.indexOf(q) : -1;
    return i < 0 ? text : [text.slice(0, i), h('mark', {part: 'match'}, text.slice(i, i + q.length)), text.slice(i + q.length)];
  };

  win.customElements.define('x3ui-select', class X3Select extends win.HTMLElement {
    static formAssociated = true;
    static get observedAttributes() { return ['value', 'disabled', 'required', 'placeholder', 'aria-label', 'aria-description', 'aria-describedby', 'aria-labelledby', 'aria-invalid', 'aria-errormessage']; }

    #int; #id = `x3sel-${++uid}`; #trigger; #valueEl; #pop; #filterBox; #filter; #list; #msg; #count;
    #opts = []; #src = null; #off = null; #known = new Map(); #v; #dv; #q = ''; #view = []; #at = -1; #rows = []; #composing = false;
    #fn = null; #ac = null; #state = 'ready'; #debounce = 0; #owner = null; #ahead = ''; #aheadAt = 0; #was = false; #fsOff = false; #mo = null; #ready = false;
    #searchable = false; #unwatch = null;
    /** `(option, {selected, active, query}) -> Node`: draws a row's content. */
    renderOption = null;
    /** `(option) -> Node`: draws the trigger's content for the current option. */
    renderValue = null;

    constructor() {
      super();
      try { this.#int = this.attachInternals(); } catch { /* old engine */ }
      const root = this.attachShadow({mode: 'open', delegatesFocus: true});
      const id = this.#id;
      this.#valueEl = h('span', {class: 'value', part: 'value'});
      this.#trigger = h('div', {class: 'trigger', part: 'trigger', role: 'combobox', tabindex: '0', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': `${id}-l`},
        this.#valueEl, h('span', {class: 'chev', part: 'chevron', 'aria-hidden': 'true'}, h('x3ui-icon', {key: 'chevron-down'})));
      this.#filter = h('input', {part: 'filter', type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': `${id}-l`, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false'});
      this.#filterBox = h('div', {class: 'filter', part: 'filter-box', hidden: ''}, this.#filter);
      this.#list = h('div', {class: 'list', part: 'list', role: 'listbox', id: `${id}-l`});
      this.#msg = h('div', {class: 'msg', part: 'message', role: 'status'});
      this.#count = h('div', {class: 'x3-sr-only', role: 'status', 'aria-live': 'polite'});
      this.#pop = h('x3ui-popover', {part: 'popup', exportparts: 'surface:popup-surface', role: 'none', placement: 'bottom-start'}, this.#filterBox, this.#list, this.#msg, this.#count);
      root.append(this.#trigger, this.#pop);
      this.#pop.opened = () => this.#opened();
      this.#pop.addEventListener('toggle', e => this.#toggled(e.newState === 'open'));
      this.#trigger.addEventListener('pointerdown', () => { this.#was = this.#pop.open; });
      this.#trigger.addEventListener('click', () => { const was = this.#was; this.#was = false; if (was || this.#pop.open) this.hide(); else this.show(); });
      this.#list.addEventListener('mousedown', e => e.preventDefault()); // focus stays where it is
      this.#list.addEventListener('click', e => { const i = this.#rowAt(e); if (i >= 0) this.#pick(this.#view[i]); });
      this.#list.addEventListener('pointermove', e => { const i = this.#rowAt(e); if (i >= 0 && i !== this.#at && e.pointerType === 'mouse') this.#active(i, false); });
      this.#filter.addEventListener('input', e => { e.stopPropagation(); if (!this.#composing) this.#typed(); }); // the filter's own input events are not the select's
      this.#filter.addEventListener('compositionstart', () => { this.#composing = true; });
      this.#filter.addEventListener('compositionend', () => { this.#composing = false; this.#typed(); });
      root.addEventListener('keydown', e => this.#key(e));
      this.addEventListener('focusin', () => this.#name());
    }

    // ---- the public surface ----
    /** The options: an array, a cell of one, or `(query, {signal}) => options | Promise<options>` for async options. */
    get options() { return this.#src ?? this.#opts.map(r => r.o); }
    set options(v) {
      this.#off?.(); this.#off = null; this.#src = v; this.#fn = null;
      if (typeof v === 'function') this.#fn = v;
      else if (isCell(v) && this.isConnected) this.#off = v.onDirty(() => this.#fromSrc());
      this.#fromSrc();
    }
    /** The current value (the option's own `value`, so numbers stay numbers); `''` when none is chosen. */
    get value() { return this.#v !== undefined ? this.#v : this.#fallback()?.value ?? ''; }
    set value(v) { this.#v = v ?? undefined; this.#sync(); }
    /** The chosen option as given (or `null`). */
    get selectedOption() { return this.#cur()?.o ?? null; }
    /** The options as `{value, label, detail, icon, disabled, group}` records: what a toolbar folds into a menu. */
    get choices() { return this.#opts; }
    /** Choose the option with `value`, as a user would: `input` and `change` fire if it changed. */
    choose(value) { const r = this.#opts.find(o => same(o.value, value)); if (r && !r.disabled) this.#commit(r); }
    get name() { return this.getAttribute('name') ?? ''; }
    set name(v) { this.setAttribute('name', v); }
    get disabled() { return this.hasAttribute('disabled'); }
    set disabled(v) { this.toggleAttribute('disabled', !!v); }
    get required() { return this.hasAttribute('required'); }
    set required(v) { this.toggleAttribute('required', !!v); }
    get placeholder() { return this.getAttribute('placeholder') ?? ''; }
    set placeholder(v) { this.setAttribute('placeholder', v); }
    get form() { return this.#int?.form ?? null; }
    get labels() { return this.#int?.labels ?? []; }
    get type() { return 'select-one'; }
    get validity() { return this.#int?.validity; }
    get validationMessage() { return this.#int?.validationMessage ?? ''; }
    get willValidate() { return this.#int?.willValidate ?? false; }
    checkValidity() { return this.#int?.checkValidity() ?? true; }
    reportValidity() { return this.#int?.reportValidity() ?? true; }
    setCustomValidity(m) { this.#int?.setValidity(m ? {customError: true} : {}, m || undefined, this.#trigger); if (!m) this.#sync(); }
    /** Whether the popup is open. */
    get open() { return this.#pop.open; }
    show() { if (this.#canOpen()) { this.#prepare(); this.#pop.show(this.#trigger); } }
    hide() { this.#pop.hide(); }

    // ---- form association ----
    formResetCallback() { this.#v = this.#dv; this.#sync(); }
    formStateRestoreCallback(s) { this.#v = s ?? undefined; this.#sync(); }
    formDisabledCallback(d) { this.#fsOff = d; this.#sync(); }

    connectedCallback() {
      const ui = uiOf(this);
      for (const p of ['options', 'value', 'renderOption', 'renderValue', 'disabled', 'required', 'placeholder', 'name']) {
        if (Object.hasOwn(this, p)) { const v = this[p]; delete this[p]; this[p] = v; }
      }
      if (ui && !this.#ready) {
        this.#ready = true;
        this.shadowRoot.adoptedStyleSheets = [ui.css.norm, ui.css.base, driverOf('select', this)?.css.select].filter(Boolean);
        this.#unwatch = i18n.watch(this, () => this.#sync());
      } else if (DEV && !ui) console.warn('x3ui-select: install(document) from @3sln/ui, then @3sln/ui/select, first.');
      if (isCell(this.#src)) this.#off = this.#src.onDirty(() => this.#fromSrc());
      this.#mo = new win.MutationObserver(() => { if (!this.#src) this.#fromKids(); });
      this.#mo.observe(this, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'label', 'disabled', 'selected', 'data-detail', 'data-icon', 'data-why']});
      if (this.#src) this.#fromSrc(); else this.#fromKids();
      this.#name();
    }
    disconnectedCallback() {
      this.#off?.(); this.#off = null; this.#mo?.disconnect(); this.#unwatch?.(); this.#unwatch = null; this.#ready = false;
      this.#ac?.abort();
      this.hide();
    }
    attributeChangedCallback(n, _, v) {
      if (n === 'value') { this.#dv = v ?? undefined; if (this.#v === undefined || !this.isConnected) this.#v = this.#dv; }
      if (this.isConnected || n === 'value') this.#sync();
    }

    // ---- options ----
    #fromSrc() {
      const v = this.#src;
      if (this.#fn) { this.#opts = []; this.#sync(); return; }
      const list = isCell(v) ? v.getValue() : v;
      this.#set((list ?? []).map(rec));
    }
    #fromKids() {
      const out = [];
      let sel;
      const one = (o, g) => {
        const r = rec({value: o.hasAttribute('value') ? o.getAttribute('value') : o.textContent.trim(), label: (o.label || o.textContent).trim(), detail: o.dataset.detail, icon: o.dataset.icon, why: o.dataset.why, disabled: o.disabled || g?.disabled, group: g?.label});
        if (o.hasAttribute('selected')) sel = r.value;
        out.push(r);
      };
      for (const k of this.children) {
        if (k.localName === 'option') one(k);
        else if (k.localName === 'optgroup') for (const o of k.children) if (o.localName === 'option') one(o, k);
      }
      if (sel !== undefined && this.#dv === undefined) this.#dv = sel;
      if (sel !== undefined && this.#v === undefined) this.#v = sel;
      this.#set(out);
    }
    #set(recs) {
      this.#opts = recs;
      for (const r of recs) this.#known.set(String(r.value), r);
      this.#sync();
      if (this.open) this.#render();
    }
    #cur() { const v = this.value; return this.#known.get(String(v)) ?? (empty(v) ? null : {value: v, label: String(v), detail: '', o: {value: v}}); }
    /** What shows when nothing was chosen and there is no placeholder: the first option, like a native select. */
    #fallback() { return this.#v === undefined && !this.hasAttribute('placeholder') && !this.#fn ? this.#opts.find(r => !r.disabled) : undefined; }

    // ---- painting the trigger and the form state ----
    #sync() {
      if (!this.#trigger) return;
      const r = this.#cur(), v = this.value, t = this.#trigger;
      const off = this.disabled || this.#fsOff;
      this.#valueEl.replaceChildren();
      this.#valueEl.toggleAttribute('data-empty', !r);
      if (r) {
        const custom = this.renderValue?.(r.o);
        if (custom) this.#valueEl.append(custom);
        else this.#valueEl.append(...[iconEl(r.icon), h('span', {class: 't', part: 'label'}, r.label), r.detail && h('span', {class: 'd', part: 'detail'}, r.detail)].filter(Boolean));
      } else this.#valueEl.append(h('span', {class: 't'}, this.placeholder || ' '));
      const ch = Math.min(40, Math.max(0, ...this.#opts.map(o => o.label.length), this.placeholder.length));
      this.style.setProperty('--x3-select-ch', String(ch || 8));
      t.setAttribute('aria-disabled', String(off));
      t.tabIndex = off ? -1 : 0;
      t.setAttribute('aria-required', String(this.required));
      this.hasAttribute('aria-invalid') ? t.setAttribute('aria-invalid', this.getAttribute('aria-invalid')) : t.removeAttribute('aria-invalid');
      this.#name();
      const val = empty(v) ? null : String(v);
      this.#int?.setFormValue(val);
      if (this.required && val === null) this.#int?.setValidity({valueMissing: true}, i18n.text(this, tr => tr('Choose an option'), SCOPE), t);
      else this.#int?.setValidity({});
    }
    /** The accessible name and description: the trigger sits in this shadow root, so what the host points at (ids in its own tree) is copied onto it. */
    #name() {
      const t = this.#trigger;
      if (!t) return;
      const root = this.getRootNode(), text = ids => ids?.split(/\s+/).map(i => root.getElementById?.(i)?.textContent.trim() ?? '').filter(Boolean).join(' ') ?? '';
      const name = (this.getAttribute('aria-label') ?? (this.hasAttribute('aria-labelledby') ? text(this.getAttribute('aria-labelledby')) : [...this.labels].map(l => l.textContent).join(' '))).trim();
      const d = [this.getAttribute('aria-description'), text(this.getAttribute('aria-describedby')), this.getAttribute('aria-invalid') === 'true' ? text(this.getAttribute('aria-errormessage')) : ''].filter(Boolean).join('. ');
      name ? t.setAttribute('aria-label', name) : t.removeAttribute('aria-label');
      d ? t.setAttribute('aria-description', d) : t.removeAttribute('aria-description');
      this.#list.setAttribute('aria-label', name);
    }

    // ---- opening ----
    #canOpen() { return !this.disabled && !this.#fsOff && !this.open && (this.#fn || this.#opts.length > 0); }
    #prepare() {
      const n = this.#opts.length, th = +this.getAttribute('search-threshold') || 8, mode = this.getAttribute('search') || 'auto';
      this.#searchable = mode === 'always' || (mode !== 'never' && (!!this.#fn || n > th));
      this.#filterBox.hidden = !this.#searchable;
      this.#q = this.#filter.value = '';
      this.#name();
      const pres = this.getAttribute('presentation'); // auto (default), popover or sheet: forwarded to the popup
      pres ? this.#pop.setAttribute('presentation', pres) : this.#pop.removeAttribute('presentation');
      this.#pop.style.minInlineSize = `${this.#trigger.offsetWidth}px`;
      this.#pop.style.setProperty('--x3ui-popover-max-inline-size', `max(22rem,${this.#trigger.offsetWidth}px)`);
      this.#filter.setAttribute('aria-label', String(i18n.text(this, tr => tr('Filter options'), SCOPE)));
      if (this.#fn) this.#load(''); else { this.#state = 'ready'; this.#render(); }
    }
    #opened() {
      const sheetMode = this.#pop.presentation === 'sheet';
      if (sheetMode) this.#pop.setAttribute('label', this.#trigger.getAttribute('aria-label') || ''); else this.#pop.removeAttribute('label');
      this.#owner = this.#searchable && !(sheetMode && win.matchMedia('(pointer:coarse)').matches) ? this.#filter : sheetMode ? this.#list : this.#trigger;
      if (this.#owner === this.#list) this.#list.tabIndex = -1;
      if (this.#owner !== this.#trigger) this.#owner.focus({preventScroll: true});
      this.#active(this.#at, true);
    }
    #toggled(open) {
      this.#trigger.setAttribute('aria-expanded', String(open));
      if (open) return;
      this.#ac?.abort();
      for (const e of [this.#trigger, this.#filter, this.#list]) e.removeAttribute('aria-activedescendant');
      this.#ahead = '';
      this.#owner = null;
    }

    // ---- the list ----
    #match(r, q) { return !q || r.f.includes(q) || r.fd.includes(q); }
    #render() {
      const q = fold(this.#q.trim());
      const view = this.#view = this.#fn ? this.#opts : this.#opts.filter(r => this.#match(r, q));
      const cur = this.#cur(), frag = doc.createDocumentFragment(), id = this.#id;
      this.#rows = [];
      let group, box = frag;
      view.forEach((r, i) => {
        if (r.group !== group) {
          group = r.group;
          if (group != null) {
            const gid = `${id}-g${i}`;
            box = h('div', {role: 'group', 'aria-labelledby': gid}, h('div', {class: 'g', part: 'group-label', id: gid}, group));
            frag.append(box);
          } else box = frag;
        }
        const el = this.#row(r, i, q, cur && same(cur.value, r.value));
        this.#rows.push(el);
        box.append(el);
      });
      this.#list.replaceChildren(frag);
      const msg = this.#state === 'loading' ? i18n.text(this, tr => tr('Loading…'), SCOPE)
        : this.#state === 'error' ? i18n.text(this, tr => tr('Could not load options'), SCOPE)
          : !view.length ? i18n.text(this, tr => tr(q ? 'No matches' : 'No options'), SCOPE) : '';
      this.#msg.textContent = msg;
      this.#count.textContent = view.length && q ? String(i18n.text(this, tr => tr('{#} matches', {count: view.length}), SCOPE)) : '';
      const sel = view.findIndex(r => cur && same(cur.value, r.value));
      this.#at = !q && sel >= 0 ? sel : view.findIndex(r => this.#nav(r));
      if (this.open) this.#active(this.#at, true);
    }
    #row(r, i, q, selected) {
      const el = h('div', {class: 'o', part: 'row', role: 'option', id: `${this.#id}-o${i}`, 'aria-selected': String(!!selected)});
      if (r.disabled) { el.setAttribute('aria-disabled', 'true'); if (r.why) el.setAttribute('aria-description', r.why); }
      const custom = this.renderOption?.(r.o, {selected: !!selected, active: i === this.#at, query: this.#q});
      if (custom) el.append(custom);
      else {
        const sub = r.disabled && r.why ? r.why : r.detail;
        el.append(iconEl(r.icon) ?? '', h('span', {class: 'txt'}, h('span', {class: 't', part: 'label'}, ...[].concat(mark(r.label, q))), sub && h('span', {class: 'd', part: 'detail'}, ...[].concat(r.disabled ? sub : mark(sub, q)))));
      }
      el.append(h('span', {class: 'ck', part: 'check', 'aria-hidden': 'true'}, h('x3ui-icon', {key: 'check'})));
      return el;
    }
    #rowAt(e) { const o = e.target.closest?.('.o'); return o ? this.#rows.indexOf(o) : -1; }
    /** A disabled row with a reason can still be reached (to read why); it never chooses. */
    #nav(r) { return !r.disabled || !!r.why; }
    #active(i, scroll) {
      this.#rows[this.#at]?.removeAttribute('data-active');
      this.#at = i;
      const el = this.#rows[i];
      el?.setAttribute('data-active', '');
      const o = this.#owner;
      if (o) el ? o.setAttribute('aria-activedescendant', el.id) : o.removeAttribute('aria-activedescendant');
      if (scroll) el?.scrollIntoView({block: 'nearest'});
    }
    #step(d, big) {
      const at = this.#at, n = this.#view.length;
      let i = at < 0 ? (d > 0 ? -1 : n) : at;
      const rows = big ? Math.max(1, Math.floor((this.#pop.shadowRoot.querySelector('.surface').clientHeight || 200) / ((this.#rows[0]?.offsetHeight) || 36)) - 1) : 1;
      for (let k = 0; k < rows; k++) {
        let j = i + d;
        while (j >= 0 && j < n && !this.#nav(this.#view[j])) j += d;
        if (j < 0 || j >= n) break;
        i = j;
      }
      if (i !== at && i >= 0 && i < n) this.#active(i, true);
    }
    #edge(last) {
      const v = this.#view, i = last ? v.findLastIndex(r => this.#nav(r)) : v.findIndex(r => this.#nav(r));
      if (i >= 0) this.#active(i, true);
    }
    #typeahead(c) {
      const now = performance.now();
      this.#ahead = (now - this.#aheadAt < 700 ? this.#ahead : '') + fold(c);
      this.#aheadAt = now;
      const buf = this.#ahead, cycle = [...buf].every(x => x === buf[0]), s = cycle ? buf[0] : buf, v = this.#view, n = v.length;
      const from = cycle ? this.#at + 1 : Math.max(0, this.#at); // one letter repeated steps through the matches
      for (let k = 0; k < n; k++) {
        const i = (from + k) % n;
        if (this.#nav(v[i]) && v[i].f.startsWith(s)) return this.#active(i, true);
      }
    }
    #typed() {
      this.#q = this.#filter.value;
      if (this.#fn) { this.#ac?.abort(); win.clearTimeout(this.#debounce); this.#debounce = win.setTimeout(() => this.#load(this.#q), 200); } else this.#render();
    }
    async #load(q) {
      this.#ac?.abort();
      const ac = this.#ac = new AbortController();
      this.#state = 'loading';
      this.#render();
      try {
        const out = await this.#fn(q, {signal: ac.signal});
        if (ac.signal.aborted) return;
        this.#opts = (out ?? []).map(rec);
        for (const r of this.#opts) this.#known.set(String(r.value), r);
        this.#state = 'ready';
      } catch {
        if (ac.signal.aborted) return;
        this.#opts = []; this.#state = 'error';
      }
      this.#render();
      this.#sync();
    }

    // ---- choosing ----
    #commit(r) {
      const changed = !same(this.value, r.value);
      this.#v = r.value;
      this.#known.set(String(r.value), r);
      this.#sync();
      if (changed) for (const t of ['input', 'change']) this.dispatchEvent(new win.Event(t, {bubbles: true, composed: t === 'input'}));
    }
    #pick(r) {
      if (!r || r.disabled) return;
      this.#commit(r);
      this.hide();
    }

    // ---- keyboard: the select-only combobox and its listbox ----
    #key(e) {
      if (e.isComposing || e.defaultPrevented) return;
      const k = e.key, open = this.open, onFilter = e.target === this.#filter;
      if (!open) {
        if (this.disabled || this.#fsOff || e.target !== this.#trigger) return;
        const go = /^(ArrowDown|ArrowUp|Enter| |Home|End|PageUp|PageDown)$/.test(k) || PRINTABLE(e);
        if (!go || (e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        if (!this.#canOpen()) return;
        this.show();
        if (k === 'Home') this.#edge(false); else if (k === 'End') this.#edge(true); else if (PRINTABLE(e) && k !== ' ' && !this.#searchable) this.#typeahead(k);
        else if (PRINTABLE(e) && k !== ' ' && this.#searchable) { this.#filter.value = k; this.#typed(); }
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      switch (k) {
        case 'ArrowDown': case 'ArrowUp':
          e.preventDefault();
          if (e.altKey && k === 'ArrowUp') return this.#pick(this.#view[this.#at]);
          if (!e.altKey) this.#step(k === 'ArrowDown' ? 1 : -1);
          return;
        case 'PageDown': case 'PageUp': e.preventDefault(); return this.#step(k === 'PageDown' ? 1 : -1, true);
        case 'Home': case 'End': if (!onFilter) { e.preventDefault(); this.#edge(k === 'End'); } return;
        case 'Enter': e.preventDefault(); return this.#pick(this.#view[this.#at]);
        case 'Tab': this.hide(); if (e.target !== this.#trigger) { e.preventDefault(); this.#trigger.focus({preventScroll: true}); } return;
        case ' ':
          if (onFilter) return;
          e.preventDefault();
          return this.#ahead && performance.now() - this.#aheadAt < 700 ? this.#typeahead(' ') : this.#pick(this.#view[this.#at]);
        default:
          if (!onFilter && PRINTABLE(e)) { e.preventDefault(); this.#typeahead(k); }
      }
    }
  });
}

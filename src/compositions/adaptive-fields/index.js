// @3sln/x3/adaptive-fields: one field schema and one set of controls for preferences, command params and the nook's
// fast paths. `const fl = install(ui)` registers the built-in types; apps add types (`fl.type`), replace
// controls (`fl.override`, a field's own `control`) and add presentation rules (`fl.resolve`).
//
// A control is `(field, {cell, set, surface, presentation, signal}) -> Element` (or a custom-element tag, whose
// element gets those as properties): it reads the value from `cell`, writes with `set(value)` and lets go on
// `signal`. A `step` control returns a quick-pick step ({title, placeholder, sources, onPick} or, for a typed value,
// {value, enter(text)}) instead of an element; `title` in its context names the step (a command's label).
import {single} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {isCell} from '../../internal/cells.js';
import {ownInput} from '../../core/owned-input.js';
import {choiceStep, rangeStep} from '../pick/index.js';
import {long} from '../pick/plan.js';
import {FALLBACK, PRESENTATIONS, defaultRule, widest} from './schema.js';
import {schemaOf, validate, read, resolved, why as reasonOf} from '../../core/fields.js';

export {BUILTIN, FALLBACK, PRESENTATIONS, FAST, defaultRule, paramsOf, read, resolved} from './schema.js';

export const FIELDS_CSS = `
.x3f-range{display:inline-flex;align-items:center;gap:var(--x3-space-2)}
.x3f-c,.x3f-range{inline-size:var(--x3-field-inline-size,auto)}
.x3f-range input{flex:1;min-inline-size:0}
.x3f-range output{text-align:end;font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)}
.x3f-range output::after{content:attr(data-w);display:block;block-size:0;overflow:hidden;visibility:hidden}
.x3f-color{inline-size:var(--x3-field-inline-size,3rem);block-size:2rem;padding:0;border:1px solid var(--x3-fg-muted);border-radius:var(--x3-radius-2);background:none}
[aria-invalid=true]{border-color:var(--x3-danger)}
.x3f-reason{display:block;flex:1 0 100%;color:var(--x3-danger-text);font-size:var(--x3-text-sm)}
`;

/** The fields driver for `ui` (one per `ui`): see deck/adaptive-fields.md. */
export const install = (ui, options = {}) => single('adaptive-fields', ui, options, () => createFields(ui));

function createFields(ui) {
  const schema = schemaOf(ui), types = schema.types, overrides = new Map(), rules = []; // the types are core's: ui.prefs and ui.commands validate with them
  let lazySelect = null;
  const doc = ui.doc;
  const P = (f, at = doc.body) => ui.i18n.text(at, f, 'x3.pick');
  const stack = (list, x) => { list.push(x); return () => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); }; };

  /** Paint now and whenever one of `cells` fires, until `signal` aborts. */
  const follow = (signal, cells, paint) => {
    paint();
    const offs = cells.filter(isCell).map(c => c.onDirty(paint));
    signal?.addEventListener('abort', () => offs.forEach(o => o()), {once: true});
  };
  const h = (tag, attrs = {}, ...kids) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) (k in el && !k.startsWith('aria') ? (el[k] = v) : el.setAttribute(k, v));
    el.append(...kids);
    return el;
  };
  // every control names itself by the field's label (the visible label in a row has the same words) and its description;
  // a read-only field's control is shown, never edited (a text field stays selectable)
  const named = (el, f, signal) => follow(signal, [f.label, f.description], () => {
    if (f.readOnly) el.toggleAttribute(el.localName === 'input' && /^(text|number|email|url|date)$/.test(el.type) ? 'readonly' : 'disabled', true);
    el.setAttribute('aria-label', String(read(f.label) ?? f.id));
    const d = read(f.description);
    d ? el.setAttribute('aria-description', String(d)) : el.removeAttribute('aria-description');
  });
  const fmt = schema.format;

  // A text-ish input that commits on change (blur, Enter). A value it cannot take is marked invalid and says why (a polite alert
  // beside it, named by aria-errormessage). Escape drops a draft: back to the stored value, and consumed; with no
  // draft, or in a dialog's form (Escape cancels that as a whole), it passes on.
  let uid = 0;
  const whys = new WeakMap();
  const invalid = (el, reason, at = el) => {
    const why = whys.get(el) ?? whys.set(el, h('span', {className: 'x3f-reason', role: 'alert', id: `x3f-why-${++uid}`})).get(el);
    el.setAttribute('aria-invalid', String(!!reason));
    why.textContent = reason || '';
    if (reason) { el.setAttribute('aria-errormessage', why.id); if (!why.isConnected) at.after(why); } else { el.removeAttribute('aria-errormessage'); why.remove(); }
  };
  const input = (kind, extra = () => ({})) => (f, {cell, set, signal}) => {
    const type = typeof kind === 'function' ? kind(f) : kind, el = h('input', {type, ...extra(f)});
    if (type !== 'color') el.classList.add('x3f-c');
    named(el, f, signal);
    const commit = v => { const why = api.reason(f, v); invalid(el, why); if (!why) set(api.parse(f, v)); };
    if (type === 'color') {
      follow(signal, [cell], () => { el.value = read(cell) ?? ''; });
      el.addEventListener('change', () => commit(el.value), {signal});
      return el;
    }
    // owned (core/owned-input.js): a value the store sends back late, or a render mid-typing, never overwrites the draft
    const own = ownInput(el, {onCommit: commit});
    signal?.addEventListener('abort', () => own.dispose(), {once: true});
    const stored = () => String(read(cell) ?? '');
    follow(signal, [cell], () => own.set(stored()));
    el.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || (el.value === stored() && el.getAttribute('aria-invalid') !== 'true')) return;
      if (!el.closest('dialog form')) { e.preventDefault(); e.stopPropagation(); }
      own.revert();
      invalid(el, null);
      el.removeAttribute('aria-invalid');
    }, {signal});
    return el;
  };
  const bounds = f => ({min: f.min, max: f.max, step: f.step ?? 'any', inputMode: Number.isInteger(f.step) && !(f.min < 0) ? 'numeric' : 'decimal'});
  const KIND = {email: 'email', uri: 'url', date: 'date'}; // a text kind's input; a date-time is typed (an RFC 3339 time keeps its offset)

  const switchControl = (f, {cell, set, signal}) => {
    const b = h('button', {type: 'button', role: 'switch', className: 'x3f-switch'});
    named(b, f, signal);
    follow(signal, [cell], () => b.setAttribute('aria-checked', String(!!read(cell))));
    b.addEventListener('click', () => set(!read(cell)), {signal});
    return b;
  };
  // The choice control is <x3-select> (@3sln/x3/select), loaded on first use; the element upgrades in place once it is defined.
  const selectControl = (f, {cell, set, signal}) => {
    if (!ui.win.customElements.get('x3-select')) (lazySelect ??= import('../select/index.js').then(m => m.install(ui))).catch(() => {});
    const sel = h('x3-select');
    named(sel, f, signal);
    follow(signal, [cell, f.options], () => {
      sel.options = (read(f.options) ?? []).map(o => ({...o, label: String(read(o.label) ?? o.value)}));
      sel.value = read(cell);
    });
    sel.addEventListener('change', () => set(sel.value), {signal});
    return sel;
  };
  const rangeControl = (f, {cell, set, signal}) => {
    const r = h('input', {type: 'range', min: f.min, max: f.max, step: f.step ?? 1}), out = h('output', {'aria-hidden': 'true'});
    out.dataset.w = widest(f, fmt); // reserves the widest readout, so the slider never moves while it changes
    named(r, f, signal);
    const show = v => { out.textContent = fmt(f, v); r.setAttribute('aria-valuetext', out.textContent); };
    follow(signal, [cell], () => { const v = read(cell); r.value = String(v); show(v); });
    r.addEventListener('input', () => show(Number(r.value)), {signal}); // live readout; the value commits on change
    r.addEventListener('change', () => set(Number(r.value)), {signal});
    return h('span', {className: 'x3f-range'}, r, out);
  };

  // Steps: the same field answered in a quick pick's field. The step is titled by `title` (a command's label), else the
  // field's label, which is then the field's placeholder: "Search {field}…" over a long choice, whose rows load as it scrolls;
  // a short one numbers its first nine rows.
  const lab = o => ({...o, label: String(read(o.label) ?? o.value)}), done = set => v => { set(v); return 'close'; };
  const choice = (f, {cell, set, title = read(f.label), start}) => {
    const L = long(f), name = read(f.label);
    return choiceStep(ui, {title, label: name, placeholder: L ? P(tr => tr('Search {field}…', {field: name})) : name, options: (read(f.options) ?? []).map(lab), value: read(cell), start, digits: !L, long: L,
      search: f.search && ((t, o) => Promise.resolve(f.search(t, o)).then(os => (os ?? []).map(lab))), onPick: done(set)});
  };
  const range = (f, {cell, set, title = read(f.label)}) => rangeStep(ui, {title, label: read(f.label), placeholder: read(f.label), value: read(cell), min: f.min, max: f.max, step: f.step ?? 1, bigStep: f.bigStep, format: v => fmt(f, v), onPick: done(set)});
  // a typed value: the field is the input, holding the current value (selected); Enter sets it, or says why it cannot
  const HINT = {color: tr => tr('Type a color such as #1a2b3c'), number: tr => tr('Type a number')};
  const typed = (f, {cell, set, title = read(f.label)}) => ({
    title, placeholder: read(f.label), value: String(read(cell) ?? ''), inputMode: f.type === 'number' ? 'decimal' : undefined,
    empty: () => String(read(f.hint) ?? P(HINT[f.type] ?? (tr => tr('Type the new value')))),
    sources: [],
    enter: text => { const v = api.parse(f, text); return v === undefined ? {why: api.reason(f, text)} : done(set)(v); },
  });

  const onOff = f => ({...f, options: [true, false].map(value => ({value, label: P(tr => tr(value ? 'On' : 'Off'))}))});
  const BUILT = {
    toggle: {inline: switchControl, panel: switchControl, step: (f, c) => choice(onOff(f), {...c, start: !read(c.cell)})}, // the other value is highlighted first
    choice: {inline: selectControl, panel: selectControl, step: choice},
    range: {inline: rangeControl, panel: rangeControl, step: range},
    number: {inline: input('number', bounds), step: typed},
    text: {inline: input(f => KIND[f.kind] ?? 'text', f => ({maxLength: f.maxLength})), step: typed},
    color: {inline: input('color', () => ({className: 'x3f-color'})), step: typed},
  };
  for (const [name, c] of Object.entries(BUILT)) types.get(name).controls ??= c;

  /** The control for `field` in presentation `p` (no fallback): the field's own, an app override, the type's. */
  const own = (f, p) => {
    const c = f.control;
    const mine = typeof c === 'function' || typeof c === 'string' ? (p === 'step' ? null : c) : c?.[p];
    return mine ?? overrides.get(`${f.type}\0${p}`)?.at(-1) ?? types.get(f.type)?.controls?.[p] ?? null;
  };

  const api = {
    /** Add a type: `{validate?, format?, parse?, jsonSchema?(field), controls: {[presentation]: control}}`. Returns a disposer (the previous definition comes back). */
    type(name, def) {
      if (typeof name !== 'string' || !def || typeof def !== 'object') throw new TypeError('fields.type(name, {validate, format, parse, controls})');
      for (const p of Object.keys(def.controls ?? {})) if (!PRESENTATIONS.includes(p)) throw new TypeError(`fields.type(${name}): unknown presentation ${p} (${PRESENTATIONS.join(', ')})`);
      const prev = types.get(name), t = {...def, controls: {...def.controls}};
      types.set(name, t);
      return () => { if (types.get(name) === t) prev ? types.set(name, prev) : types.delete(name); };
    },
    /** Replace a type's control for one presentation, app-wide. Returns a disposer. */
    override(type, presentation, control) {
      const k = `${type}\0${presentation}`;
      return stack(overrides.get(k) ?? overrides.set(k, []).get(k), control);
    },
    /** Add a presentation rule `({field, type, surface, input, count}) -> presentation | undefined`; newest first, then the default. */
    resolve: rule => stack(rules, rule),
    /**
     * Give types that have no control for `presentation` one: `{[type]: control}`. A layer that brings its own
     * presentation (the nook's strip, drag and hint) adds its built-in controls this way; app overrides still win.
     */
    provide(presentation, controls) {
      for (const [name, c] of Object.entries(controls)) { const t = types.get(name); if (t) t.controls[presentation] ??= c; }
    },
    /** Whether `name` is a registered type. */
    has: name => types.has(name),
    /** The registered type names. */
    types: () => [...types.keys()],
    /** Check a field definition (throws a TypeError naming it). Returns the field. */
    check: schema.check,
    /** `null` when `value` suits `field`, else a reason. */
    validate: schema.validate,
    /** A registered type's definition (`{validate, format, parse, jsonSchema, controls}`), or undefined. */
    typeOf: name => types.get(name),
    /** `value` as text for `field`. */
    format: fmt,
    /** Why `text` is not a value for `field` (the type's `validate` reason, or "Not a valid value"), else null. */
    reason(f, text) {
      if (api.parse(f, text) !== undefined) return null;
      let v;
      try { const t = types.get(f.type); v = t?.parse ? t.parse(String(text), f) : text; } catch { v = undefined; }
      const why = v === undefined ? null : validate(types.get(f.type), f, v);
      return api.message(why || reasonOf('Not a valid value'));
    },
    /** A reason (from `validate`, or `toValue`'s errors) as a sentence in `at`'s language (default the page's): a built-in one translated, and capitalised. */
    message(why, at = doc.body) {
      const s = String(why.id ? P(tr => tr(why.id, why.p).singular(why.one), at) : why);
      return s[0].toLocaleUpperCase(ui.i18n.locale(at)) + s.slice(1);
    },
    /**
     * Mark `el` invalid with `reason` (null clears it): `aria-invalid`, plus a polite alert after `at` (default `el`)
     * named by `aria-errormessage`. For a custom control that draws its own input.
     */
    invalid,
    /** Keep `el` (or what is focused inside it) above the on-screen keyboard while it has focus, until `signal` aborts. */
    reveal(el, signal) {
      const w = ui.win, vv = [w.visualViewport];
      try { if (w.top !== w) vv.push(w.top.visualViewport); } catch { /* cross-origin parent */ }
      let at = null; // the focused control scrolls to --x3-keyboard-inset (the keyboard) plus a little more
      const go = () => { if (at) { at.style.scrollMarginBlockEnd = 'calc(var(--x3-keyboard-inset, 0px) + 4rem)'; at.scrollIntoView({block: 'nearest', inline: 'nearest'}); } };
      el.addEventListener('focusin', e => { at = e.target; go(); vv.forEach(v => v?.addEventListener('resize', go)); }, {signal});
      el.addEventListener('focusout', () => { at = null; vv.forEach(v => v?.removeEventListener('resize', go)); }, {signal});
    },
    /** Text to a valid value for `field`, or undefined. */
    parse: schema.parse,
    /**
     * The presentation for `field` on a surface: the rules' choice (newest rule first, then the default rule),
     * then the first fallback the field has a control for. Null when none fits.
     */
    presentation(f, {surface, input, count, fields = 1} = {}) {
      const type = types.get(f.type), at = {field: f, type: f.type, surface, input, fields, count: count ?? (read(f.options) ?? []).length};
      let p;
      for (let i = rules.length - 1; i >= 0 && !p; i--) p = rules[i](at);
      p ??= defaultRule(at);
      return type ? [p, ...(FALLBACK[p] ?? [])].find(x => own(f, x)) ?? null : null;
    },
    /**
     * Make `field`'s control: `{cell, set, surface?, input?, presentation?, signal}`. Resolves the presentation
     * when not given. Returns an element (a step object for `step`), or null when the field has none.
     */
    control(f, ctx = {}) {
      f = resolved(f);
      const presentation = ctx.presentation ? [ctx.presentation, ...FALLBACK[ctx.presentation] ?? []].find(x => own(f, x)) : api.presentation(f, ctx);
      const c = presentation && own(f, presentation);
      if (!c) return null;
      const args = {...ctx, presentation};
      let el;
      if (typeof c !== 'string') el = c(f, args);
      else Object.assign(el = doc.createElement(c), {field: f, ...args});
      if (el?.addEventListener) api.reveal(el, ctx.signal);
      return el;
    },
    dispose() { rules.length = 0; overrides.clear(); },
  };
  return api;
}

/** The adaptive controls' sheet (ranges, colour swatches, reasons): a root that shows them adopts `adaptiveFields(root)`, with core's `fields` and `switches`. */
export const adaptiveFields = /* @__PURE__ */ sheet(FIELDS_CSS);

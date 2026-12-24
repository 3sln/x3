// A command's params asked the way its plan says (plan.js), in a pick's own field: one field directly, a few choices
// as steps, anything else as one compact form in place of the list. Loaded with the adaptive fields, by `runCommand`,
// on the first command that asks.
import {plan} from './plan.js';
import {read} from '../../core/fields.js';
import {focusTo} from '../../core/focus.js';
import {cell} from '../../internal/cells.js';
import {sheet} from '../../core/sheet.js';
import {adaptiveFields} from '../adaptive-fields/index.js';

// the pick's own chrome in a form step: the title in the bar instead of the field, the form instead of the list
export const FORM_CSS = `
[data-form] :is(.crumb span,.bar>input,.list){display:none}
.ftl{flex:1;padding:.6rem 0;font-weight:var(--x3-weight-strong);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-form] .form{flex:1;min-block-size:0;overflow:auto;border-block-start:1px solid var(--x3-line);padding:var(--x3-space-3) var(--x3-space-4)}
.inline[data-c]:not(:focus-within) .form{display:none}
.x3pf{display:grid;gap:var(--x3-space-1)}
.x3pf label{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--x3-space-1) var(--x3-space-3);min-block-size:max(2.75rem,var(--x3-hit,0px))}
.x3pf label>span{flex:1 1 8em}
.x3pf label>:nth-child(2){flex:0 1 auto;min-inline-size:0;max-inline-size:100%}
.x3pf summary{display:flex;align-items:center;min-block-size:max(2.75rem,var(--x3-hit,0px));color:var(--x3-fg-muted);cursor:pointer}
.x3pf footer{display:flex;justify-content:flex-end;padding-block-start:var(--x3-space-2)}
.x3pf footer button{min-block-size:max(2.75rem,var(--x3-hit,0px));padding:0 var(--x3-space-4)}
`;

const last = new Map(); // command name -> the values it last ran with (this page)

/**
 * Command state `s`'s params, asked with the adaptive fields `fl`: `{ask: step}` for a pick, and `run(values)` once
 * every value is in. Each field starts from the value the command last ran with, else its default.
 */
export function ask(ui, fl, s, run) {
  const p = plan(s.params, {ask: s.ask}), was = last.get(s.name);
  const values = Object.fromEntries(s.params.map(f => [f.id, was?.[f.id] ?? read(f.default)]));
  const done = v => { last.set(s.name, v); return run(v); };
  if (p.kind === 'form') return {ask: form(ui, fl, s, p, values, done)};
  return steps(ui, fl, s, p.kind === 'one' ? [p.field] : p.fields ?? [], values, 0, done);
}

/** Field `i` of `fs` as a step (the adaptive fields' `step` control), then the next; after the last, `done(values)`. */
function steps(ui, fl, s, fs, values, i, done) {
  const f = fs[i];
  if (!f) return done(values);
  const one = fs.length === 1, next = () => steps(ui, fl, s, fs, values, i + 1, done);
  const st = fl.control(f, {presentation: 'step', surface: 'palette', cell: values[f.id], title: one ? s.label : `${s.label} · ${read(f.label) ?? f.id}`, set: v => { values = {...values, [f.id]: v}; }});
  // a type with no step: alone, it is a one-field form; among steps, it keeps its value
  if (!st) return one ? {ask: form(ui, fl, s, {fields: fs, more: []}, values, done)} : next();
  return {ask: {...st,
    onPick: async (row, meta) => { const r = await st.onPick(row, meta); return r?.why ? r : next(); },
    enter: st.enter && (async text => { const r = await st.enter(text); return r?.why ? r : next(); }),
  }};
}

/**
 * The fields as one compact form (the `panel` controls): in order, from their last or default values; focus on the first
 * with no default; Enter in a one-line field submits; the optional ones under "More options"; the button is the command's label.
 */
function form(ui, fl, s, {fields, more}, values, done) {
  const doc = ui.doc;
  return {
    title: s.label, sources: [], css: [FORM_SHEET, adaptiveFields],
    form(signal, answer) {
      const h = (tag, cls, ...kids) => { const e = doc.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
      const el = h('form', 'x3pf'), cells = {}, typed = [];
      el.noValidate = true;
      const row = f => {
        const c = cells[f.id] = cell(values[f.id]);
        const ctl = fl.control(f, {presentation: 'panel', surface: 'palette', cell: c, signal, set: v => c.setValue(v)});
        if (!ctl) return [];
        if (ctl.matches('input.x3f-c')) typed.push([f, ctl]);
        if (f === (fields.find(x => read(x.default) === undefined) ?? fields[0])) (ctl.matches('input,button,x3-select') ? ctl : ctl.querySelector('input,button') ?? ctl).setAttribute('data-first', '');
        return [h('label', '', h('span', '', String(read(f.label) ?? f.id)), ctl)];
      };
      el.append(...fields.flatMap(row));
      if (more.length) el.append(h('details', '', h('summary', '', ui.i18n.text(doc.body, tr => tr('More options'), 'x3.pick')), ...more.flatMap(row)));
      const go = h('button', 'x3-primary', String(s.label));
      go.type = 'submit';
      el.append(h('footer', '', go));
      // Enter in a one-line field submits; a switch or a select keeps its own Enter
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([type=checkbox],[type=radio])')) { e.preventDefault(); el.requestSubmit(); } }, {signal});
      el.addEventListener('submit', e => {
        e.preventDefault();
        // what is typed is committed (an empty optional field keeps its value); the first value it cannot take stops it
        for (const [f, i] of typed) if (i.value !== '' || !f.optional) i.dispatchEvent(new Event('change'));
        const bad = el.querySelector('[aria-invalid=true]');
        if (bad) { bad.closest('details')?.setAttribute('open', ''); focusTo(bad); return; }
        answer(done(Object.fromEntries(Object.entries(cells).map(([k, c]) => [k, c.getValue()]))));
      }, {signal});
      return el;
    },
  };
}

// the sheets (one copy per document)
const FORM_SHEET = /* @__PURE__ */ sheet(FORM_CSS);

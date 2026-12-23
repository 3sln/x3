import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {cell} from '@3sln/dodo/reactive';
import {install as installFields, adaptiveFields} from '@3sln/x3/adaptive-fields';
import {fromJSONSchema, toValue, fromValue} from '@3sln/x3/adaptive-fields/json-schema';

// Two schema-driven forms: a reader app's preferences (its nested objects are the sections) and a contract with a nested
// client. Each field comes from fromJSONSchema; the contract checks every value with toValue when it is sent.
const PREFS = {type: 'object', properties: {
  reading: {type: 'object', title: 'Reading', properties: {
    size: {type: 'string', title: 'Text size', oneOf: [{const: 's', title: 'Small'}, {const: 'm', title: 'Medium'}, {const: 'l', title: 'Large'}], default: 'm'},
    justify: {type: 'boolean', title: 'Justify text', default: false},
    spacing: {type: 'number', title: 'Line spacing', minimum: 1, maximum: 2, multipleOf: 0.1, default: 1.5},
  }},
  look: {type: 'object', title: 'Appearance', properties: {tint: {type: 'string', title: 'Page tint', format: 'color', default: '#fdf6e3'}}},
}};
const CONTRACT = {type: 'object', required: ['client', 'starts', 'rate'], properties: {
  id: {type: 'string', title: 'Contract', readOnly: true, default: 'C-2026-014'},
  client: {type: 'object', title: 'Client', required: ['name', 'email'], properties: {
    name: {type: 'string', title: 'Name', minLength: 1, maxLength: 80},
    email: {type: 'string', title: 'Email', format: 'email'},
  }},
  starts: {type: 'string', title: 'Starts', format: 'date'},
  rate: {type: 'number', title: 'Hourly rate', minimum: 0, multipleOf: 0.01},
  hours: {type: 'integer', title: 'Hours a week', minimum: 1, maximum: 60, default: 40},
  po: {type: 'string', title: 'PO number', pattern: '^PO-\\d+$', description: 'Such as PO-1042'},
}};
const CSS = `.sf{container-type:inline-size;display:grid;gap:var(--x3-space-3);max-inline-size:34rem;--x3-field-inline-size:14rem}
.sf fieldset{margin:0;padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);gap:var(--x3-space-3)}
.sf-row{display:grid;grid-template-columns:minmax(0,1fr) var(--x3-field-inline-size);align-items:center;gap:var(--x3-space-1) var(--x3-space-3)}
.sf-row>small{grid-column:1/-1;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}.sf-row>:nth-child(2){justify-self:start}
.sf-page{padding:var(--x3-space-3);border-radius:var(--x3-radius-2);color:#222}.sf pre{margin:0;white-space:pre-wrap;font-size:var(--x3-text-sm)}
@container (max-inline-size:26rem){.sf-row{grid-template-columns:minmax(0,1fr)}}`;

/** One row per field, each nested object a fieldset; returns the cells and the controls by field id. */
function form(host, params, fl, signal, values = {}) {
  const cells = {}, inputs = {}, sets = [host], keys = [];
  for (const f of params) {
    const parent = f.path.slice(0, -1);
    while (keys.length && keys.some((k, i) => k !== parent[i])) { keys.pop(); sets.pop(); }
    while (keys.length < parent.length) {
      const g = document.createElement('fieldset');
      g.appendChild(document.createElement('legend')).textContent = f.groups[keys.length].label;
      sets.at(-1).append(g); sets.push(g); keys.push(parent[keys.length]);
    }
    const row = document.createElement('div'), name = row.appendChild(document.createElement('span')), c = cells[f.id] = cell(values[f.id] ?? f.default);
    row.className = 'sf-row';
    name.textContent = f.label;
    row.append(fl.control(f, {cell: c, set: v => { c.setValue(v); fl.invalid(inputs[f.id], null); }, surface: 'row', signal}));
    if (f.description) row.append(Object.assign(document.createElement('small'), {textContent: f.description}));
    inputs[f.id] = row.querySelector('input, x3-select, [role=switch]');
    sets.at(-1).append(row);
  }
  return {cells, inputs};
}

export default driver => {
  const panel = (name, build) => driver.panel(name, (container, signal) => {
    const ui = adopt(container, adaptiveFields), fl = installFields(ui), wrap = container.appendChild(document.createElement('div'));
    wrap.className = 'sf';
    wrap.append(Object.assign(document.createElement('style'), {textContent: CSS}));
    build(wrap, fl, signal, explain(container).hint);
    signal.addEventListener('abort', () => container.replaceChildren());
  });

  panel('Preferences', (wrap, fl, signal) => {
    const params = fromJSONSchema(PREFS), {cells} = form(wrap, params, fl, signal), page = wrap.appendChild(document.createElement('p'));
    page.className = 'sf-page';
    page.textContent = 'It was the best of times, it was the worst of times…';
    const paint = () => {
      const v = toValue(params, Object.fromEntries(Object.entries(cells).map(([id, c]) => [id, c.getValue()]))).value;
      Object.assign(page.style, {fontSize: {s: '.9rem', m: '1rem', l: '1.25rem'}[v.reading.size], textAlign: v.reading.justify ? 'justify' : 'start', lineHeight: v.reading.spacing, background: v.look.tint});
    };
    Object.values(cells).forEach(c => signal.addEventListener('abort', c.onDirty(paint)));
    paint();
  });

  panel('Contract', (wrap, fl, signal, hint) => {
    wrap.before(hint('Leave <b>Email</b> empty or type <code>PO-x</code>, then press <b>Send</b>: each reason shows on its field.'));
    const params = fromJSONSchema(CONTRACT), {cells, inputs} = form(wrap, params, fl, signal, fromValue(params, {client: {name: 'Ada Lovelace'}, rate: 85}));
    const send = wrap.appendChild(Object.assign(document.createElement('button'), {type: 'button', className: 'x3-primary', textContent: 'Send'})), out = wrap.appendChild(document.createElement('pre'));
    send.style.justifySelf = 'start';
    send.addEventListener('click', () => {
      const {value, errors} = toValue(params, Object.fromEntries(Object.entries(cells).map(([id, c]) => [id, c.getValue()])));
      for (const f of params) if (inputs[f.id]?.getAttribute('aria-invalid') !== 'true' || errors[f.id]) fl.invalid(inputs[f.id], errors[f.id] ? fl.message(errors[f.id], wrap) : null, inputs[f.id].closest('.sf-row').lastElementChild);
      const bad = wrap.querySelector('[aria-invalid=true]');
      out.textContent = bad ? '' : `Sent ${JSON.stringify(value, null, 2)}`;
      bad?.focus();
    }, {signal});
  });
};

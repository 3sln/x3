// Server-side form controls for @3sln/x3/ssr: pure strings, no DOM. Each is a native control in a `.x3-field`
// (its label, an optional hint and error line), styled by the base sheet, so it works with no script at all. Parts
// that only script can drive (the stepper's buttons, Copy) render `hidden` with a `data-x3-*` hook the page kit reveals.

export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** ` name="value"` for each set attribute (`true` -> bare, `false`/`null`/`undefined` -> nothing). */
export const attrs = o => Object.entries(o).map(([k, v]) => (v == null || v === false ? '' : v === true ? ` ${k}` : ` ${k}="${esc(v)}"`)).join('');
const optionOf = o => (typeof o === 'object' && o !== null ? o : {value: o, label: o});
const has = (value, v) => (Array.isArray(value) ? value.map(String).includes(String(v)) : value != null && String(value) === String(v));

/** The hint and error lines, and the attributes that tie a control to them. */
function lines(id, {hint, error}) {
  const ids = [hint != null && `${id}-hint`, error != null && `${id}-error`].filter(Boolean).join(' ');
  return {
    aria: {'aria-describedby': ids || null, 'aria-invalid': error != null ? 'true' : null},
    html: (hint != null ? `<small class="x3-hint" id="${esc(id)}-hint">${esc(hint)}</small>` : '')
      + (error != null ? `<small class="x3-error" id="${esc(id)}-error">${esc(error)}</small>` : ''),
  };
}
const field = (id, label, control, l, cls = '') => `<div class="x3-field${cls}"><label for="${esc(id)}">${esc(label)}</label>${control}${l.html}</div>`;

/**
 * `<select>` in a field. `options`: strings or `{value, label, disabled}`, or `{group, options}` for an `<optgroup>`.
 * Common options (every control): `name`, `label`, `id` (default: `name`), `value`, `hint`, `error`, `required`,
 * `disabled`, `attrs` (more attributes for the control).
 */
export function select({name, label, id = name, options = [], value, hint, error, required, disabled, attrs: more = {}} = {}) {
  const l = lines(id, {hint, error});
  const opt = o => {
    if (o?.group != null) return `<optgroup label="${esc(o.group)}">${o.options.map(opt).join('')}</optgroup>`;
    const {value: v, label: t = v, disabled: d} = optionOf(o);
    return `<option${attrs({value: v, selected: has(value, v), disabled: d})}>${esc(t)}</option>`;
  };
  return field(id, label, `<select${attrs({id, name, required, disabled, ...l.aria, ...more})}>${options.map(opt).join('')}</select>`, l);
}

/** `<textarea>` in a field. Also `rows`, `placeholder`, `maxlength`. */
export function textarea({name, label, id = name, value = '', rows, placeholder, maxlength, hint, error, required, disabled, attrs: more = {}} = {}) {
  const l = lines(id, {hint, error});
  // a newline right after <textarea> is dropped by the parser: lead with one so a value that starts with one keeps it
  return field(id, label, `<textarea${attrs({id, name, rows, placeholder, maxlength, required, disabled, ...l.aria, ...more})}>\n${esc(value)}</textarea>`, l);
}

/**
 * A group of choices in a `<fieldset>`: radios (one value), or checkboxes with `multiple: true` (`value` an array).
 * `switch: true` draws checkboxes as switches. `options`: strings or `{value, label, description, disabled}`.
 * `legend` names the group; `required` on radios needs one chosen.
 */
export function choices({name, legend, id = name, options = [], value, multiple = false, switch: sw = false, hint, error, required, disabled} = {}) {
  const l = lines(id, {hint, error});
  const row = (o, i) => {
    const {value: v, label: t = v, description: d, disabled: off} = optionOf(o);
    const input = `<input${attrs({type: multiple ? 'checkbox' : 'radio', role: multiple && sw ? 'switch' : null, id: `${id}-${i}`, name, value: v,
      checked: has(value, v), required: required && !multiple, disabled: off})}>`;
    return `<label>${input}<span>${esc(t)}${d != null ? `<small class="x3-hint">${esc(d)}</small>` : ''}</span></label>`;
  };
  return `<fieldset${attrs({class: 'x3-field x3-choices', id, disabled, ...l.aria})}><legend>${esc(legend)}</legend>${options.map(row).join('')}${l.html}</fieldset>`;
}

/**
 * A number field with − and + buttons. Without script it is a native `<input type=number>` (typing, arrow keys); the
 * page kit shows the buttons. Also `min`, `max`, `step`, and `decrease` / `increase`: the buttons' names.
 */
export function stepper({name, label, id = name, value, min, max, step, decrease = 'Decrease', increase = 'Increase', hint, error, required, disabled, attrs: more = {}} = {}) {
  const l = lines(id, {hint, error});
  const btn = (dir, name, glyph) => `<button type="button" class="x3-secondary" data-x3-step="${dir}" aria-label="${esc(name)}" aria-controls="${esc(id)}"${disabled ? ' disabled' : ''} hidden>${glyph}</button>`;
  const input = `<input${attrs({type: 'number', id, name, value, min, max, step, inputmode: step != null && !Number.isInteger(+step) ? 'decimal' : 'numeric', required, disabled, ...l.aria, ...more})}>`;
  return field(id, label, `<span class="x3-stepper">${btn(-1, decrease, '−')}${input}${btn(1, increase, '+')}</span>`, l);
}

/**
 * A secret to copy (a recovery code, a token): a read-only field the reader can select and copy by hand, and a Copy
 * button that is shown only where it works (the page kit shows it where the clipboard can be written). `copy` names
 * the button; `copied` is the toast the page kit shows after a copy.
 */
export function secret(value, {label, id = 'secret', name, copy = 'Copy', copied = 'Copied', hint} = {}) {
  const l = lines(id, {hint});
  const input = `<input${attrs({id, name, value, readonly: true, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', class: 'x3-secret-value', ...l.aria})}>`;
  return field(id, label, `<span class="x3-secret">${input}<button type="button" class="x3-secondary" data-x3-copy="${esc(id)}" data-copied="${esc(copied)}" hidden>${esc(copy)}</button></span>`, l);
}

/**
 * A notice from the server (Saved, Signed out). Without script it is a status line where it stands; the page kit
 * shows it as a toast instead. `action: {label, href}` adds a link (Undo, View); `kind`, `timeout` as for toasts.
 */
export function toast(message, {action, kind, timeout} = {}) {
  const a = action ? ` <a class="x3-link" href="${esc(action.href)}">${esc(action.label)}</a>` : '';
  return `<p${attrs({class: 'x3-toast', role: 'status', 'data-x3-toast': true, 'data-kind': kind, 'data-timeout': timeout})}>${esc(message)}${a}</p>`;
}

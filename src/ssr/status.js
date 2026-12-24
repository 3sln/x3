// Server-side status pieces for @3sln/x3/ssr: pure strings, no DOM. Each is the markup the base sheet styles
// (badge, callout, progress, spinner, meter, content state), so it works with no script at all.
import {esc, attrs} from './fields.js';
import {iconSvg} from './icons.js';

const TONES = ['neutral', 'info', 'success', 'warning', 'attention'];
/** The tone class (` x3-tone-<tone>`; nothing for neutral). An unknown tone is a programming error. */
const tone = t => {
  if (t != null && !TONES.includes(t)) throw new TypeError(`ssr: unknown tone "${t}"`);
  return t && t !== 'neutral' ? ` x3-tone-${t}` : '';
};
// the core glyph that says each tone without colour
const TONE_ICON = {neutral: 'info', info: 'info', success: 'check', warning: 'warning', attention: 'error'};
const icon = (key, sets) => (key ? iconSvg(key, {sets}) : '');

/** An action: a link (`href`), a button posting a form (`action`, with `name`/`value`), or a button with `attrs` for script. */
function action({label, href, action: to, method = 'post', name, value, primary, attrs: more = {}}) {
  const cls = primary ? 'x3-primary' : 'x3-secondary';
  if (href != null) return `<a${attrs({class: cls, href, ...more})}>${esc(label)}</a>`;
  const button = `<button${attrs({type: to != null ? 'submit' : 'button', class: cls, name, value, ...more})}>${esc(label)}</button>`;
  return to != null ? `<form${attrs({method, action: to})}>${button}</form>` : button;
}

/** A short status label: `<span class="x3-badge">`. `tone`, and `icon` (a key, drawn before the text; `sets` as for `iconSvg`). */
export function badge(text, {tone: t, icon: key, sets} = {}) {
  return `<span class="x3-badge${tone(t)}">${icon(key, sets)}${esc(text)}</span>`;
}

/**
 * An inline notice: the tone's icon (`icon: false` for none, or another key), a `title`, `text`, and `actions`
 * (see `action`). `dismiss: {label, action, name, value}` adds an ✕: with `action`, a form that posts to the server
 * (which remembers it); without, a button the page kit shows, which removes the callout and fires `x3-dismiss`
 * (detail `{id}`) for the app to remember. `role`: `'status'` for a callout added after the page loaded.
 */
export function callout({tone: t, title, text, icon: key, sets, actions = [], dismiss, role, id} = {}) {
  const glyph = key === false ? '' : icon(key ?? TONE_ICON[t ?? 'neutral'], sets);
  const words = (title != null ? `<strong>${esc(title)}</strong>` : '') + (text != null ? `<p>${esc(text)}</p>` : '');
  let close = '';
  if (dismiss) {
    const {label = 'Dismiss', action: to, method = 'post', name, value} = dismiss;
    const button = `<button${attrs({type: to != null ? 'submit' : 'button', class: 'x3-quiet', 'aria-label': label, name, value,
      'data-x3-dismiss': to == null, hidden: to == null})}>${iconSvg('close')}</button>`;
    close = to != null ? `<form${attrs({method, action: to})}>${button}</form>` : button;
  }
  return `<div${attrs({class: `x3-callout${tone(t)}`, id, role})}>${glyph}<div><div>${words}</div>${actions.map(action).join('')}</div>${close}</div>`;
}

/** Ties a label and a value line to a control: the label names it, the value line describes it. */
const head = (id, label, text) => `<label for="${esc(id)}">${esc(label)}</label>`
  + `<span id="${esc(id)}-value">${text != null ? esc(text) : ''}</span>`;

/**
 * A labelled progress bar: `<progress>` in a `.x3-meter`, with `text` ("3 of 8 files") as its value line. Without
 * `value` it is indeterminate. Also `max` (default 1), `id`, `tone`.
 */
export function progress({label, value, max, text, id = 'progress', tone: t} = {}) {
  const bar = `<progress${attrs({id, class: tone(t).trim() || null, max, value, 'aria-describedby': text != null ? `${id}-value` : null})}></progress>`;
  return `<div class="x3-meter">${head(id, label, text)}${bar}</div>`;
}

/** A small spinner. With `label`, a `<progress>` named by it; without, decoration beside words that say what is happening. */
export const spinner = ({label} = {}) => (label != null
  ? `<progress class="x3-spinner" aria-label="${esc(label)}"></progress>`
  : '<span class="x3-spinner" aria-hidden="true"></span>');

const share = (v, max) => `${Math.round(Math.max(0, Math.min(1, v / max)) * 10000) / 100}%`;

/**
 * An amount against a limit: `<meter>` in a `.x3-meter`, `text` ("9.1 GB of 10 GB") as its value line. `min`
 * (default 0), `max` (default 1), `low`, `high`, `optimum` as on `<meter>` (for a quota: `high` near the limit,
 * `optimum: 0`). With `parts` (`[{label, value, text}]`), a segmented bar of the parts with a legend as its text.
 */
export function meter({label, value, min, max = 1, low, high, optimum, text, id = 'meter', parts} = {}) {
  if (!parts) {
    const m = `<meter${attrs({id, min, max, low, high, optimum, value, 'aria-describedby': text != null ? `${id}-value` : null})}></meter>`;
    return `<div class="x3-meter">${head(id, label, text)}${m}</div>`;
  }
  const bar = parts.map(p => `<span style="--x3-share:${share(p.value, max)}"></span>`).join('');
  const legend = parts.map(p => `<li>${esc(p.label)}${p.text != null ? ` ${esc(p.text)}` : ''}</li>`).join('');
  return `<div class="x3-meter" role="group" aria-labelledby="${esc(id)}-label"><span id="${esc(id)}-label">${esc(label)}</span>`
    + `<span>${text != null ? esc(text) : ''}</span><div class="x3-segments" aria-hidden="true">${bar}</div><ul class="x3-legend">${legend}</ul></div>`;
}

/**
 * What a region shows instead of its content: empty, an error, or waiting on a connection. `icon` (a key),
 * or `busy: true` for a spinner; `title`, `text`, `actions` (as for callouts); `role` (`'status'` when it replaces
 * content after the page loaded).
 */
export function state({icon: key, busy, sets, title, text, actions = [], role} = {}) {
  const sign = busy ? spinner() : icon(key, sets);
  return `<div${attrs({class: 'x3-state', role})}>${sign}`
    + (title != null ? `<strong>${esc(title)}</strong>` : '') + (text != null ? `<p>${esc(text)}</p>` : '')
    + (actions.length ? `<div>${actions.map(action).join('')}</div>` : '') + '</div>';
}

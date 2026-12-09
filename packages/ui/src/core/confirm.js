// ui.confirm(): a promise-returning confirm dialog built on ui.dialog. Lazily imported by
// dialog.js on the first call (confirm is async anyway), so it stays out of the core bundle.
import {i18n} from './i18n.js';
import {deepActive} from './popover.js';
import {focusTo} from './focus.js';

let ids = 0;

/**
 * Resolves true on confirm, false on cancel, Escape or scrim. `title`, `body`, `confirm` and
 * `cancel` are strings or `tr => message`; the button defaults are the translated OK and Cancel.
 * `danger` styles the confirm button as destructive and focuses Cancel. On a compact screen it is a centred alert (never a sheet) and the
 * buttons fill the row. If the opener is gone or hidden once the caller has acted (a deleted row), focus moves
 * to the first visible control of the nearest ancestor that has one (through shadow hosts), never <body>.
 */
export async function confirm(ui, dialog, {title, body, confirm: ok, cancel, danger = false} = {}) {
  const doc = ui.doc, from = deepActive(doc), up = [];
  for (let n = from; n; n = n.nodeType === 11 ? n.host : n.parentNode) up.push(n); // kept in case the answer removes the opener
  const host = ui.layers.topModal?.container ?? doc.body; // inside an open modal, or it would be inert
  const t = l => i18n.text(host, l, 'x3ui');
  const el = doc.createElement('dialog');
  const id = `x3ui-confirm-${++ids}`;
  el.setAttribute('aria-labelledby', `${id}-t`);
  const form = doc.createElement('form');
  form.method = 'dialog';
  form.style.cssText = 'display:grid;gap:var(--x3-space-4)';
  const h = doc.createElement('h2');
  h.id = `${id}-t`;
  h.style.cssText = 'font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)';
  h.textContent = t(title);
  form.append(h);
  if (body != null) {
    const p = doc.createElement('p');
    p.id = `${id}-d`;
    p.style.color = 'var(--x3-fg-muted)';
    p.textContent = t(body);
    el.setAttribute('aria-describedby', p.id);
    form.append(p);
  }
  const row = doc.createElement('div');
  row.style.cssText = 'display:flex;gap:var(--x3-space-2);justify-content:flex-end;flex-wrap:wrap-reverse';
  const no = doc.createElement('button'), yes = doc.createElement('button');
  no.className = 'x3-secondary'; no.value = 'cancel';
  yes.className = danger ? 'x3-danger' : 'x3-primary'; yes.value = 'ok';
  no.textContent = cancel != null ? t(cancel) : t(tr => tr('Cancel'));
  yes.textContent = ok != null ? t(ok) : t(tr => tr('OK'));
  (danger ? no : yes).setAttribute('autofocus', '');
  row.append(no, yes);
  form.append(row);
  el.append(form);
  host.append(el);
  const h2 = dialog(el, {presentation: 'dialog'}); // a two-button question is a centred alert, never a sheet
  const shown = h2.show();
  if (ui.env().compact) for (const b of [no, yes]) b.style.flex = '1';
  try { return (await shown) === 'ok'; } finally {
    h2.dispose(); el.remove();
    ui.win.setTimeout(() => refocus(doc, from, up)); // after the caller's own `await` has acted on the answer
  }
}

const FOCUSABLE = 'button:not(:disabled),[href],input:not(:disabled),select,textarea,[tabindex]:not([tabindex="-1"])';
const seen = n => n.checkVisibility?.() ?? true;
function refocus(doc, from, up) {
  const ae = deepActive(doc);
  if (!from || from.checkVisibility?.() !== false || (ae && ae !== doc.body && ae !== from && !ae.shadowRoot)) return;
  // climb (through shadow hosts) until an ancestor holds a visible control; never leave focus on <body>
  for (const n of up.slice(1)) {
    const hit = n.nodeType === 1 && n.matches(FOCUSABLE) && seen(n) ? n : [...(n.querySelectorAll?.(FOCUSABLE) ?? [])].find(seen);
    if (hit) return focusTo(hit);
  }
}

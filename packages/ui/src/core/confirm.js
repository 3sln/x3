// ui.confirm(): a promise-returning confirm dialog built on ui.dialog. Lazily imported by
// dialog.js on the first call (confirm is async anyway), so it stays out of the core bundle.
import {i18n} from './i18n.js';

let ids = 0;

/**
 * Resolves true on confirm, false on cancel, Escape or scrim. `title`, `body`, `confirm` and
 * `cancel` are strings or `tr => message`; the button defaults are the translated OK and Cancel.
 * `danger` styles the confirm button as destructive and focuses Cancel.
 */
export async function confirm(ui, dialog, {title, body, confirm: ok, cancel, danger = false} = {}) {
  const doc = ui.doc;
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
  const h2 = dialog(el);
  try { return (await h2.show()) === 'ok'; } finally { h2.dispose(); el.remove(); }
}

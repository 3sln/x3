// ui.confirm() and ui.acknowledge(): promise-returning modals built on ui.dialog. Lazily imported by dialog.js on the
// first call (both are async anyway), so they stay out of the core bundle.
import {i18n} from './i18n.js';
import {deepActive} from './popover.js';
import {focusTo} from './focus.js';
import {schemaOf} from './fields.js';

let ids = 0;

/**
 * Resolves true on confirm, false on cancel, Escape or scrim. `title`, `body`, `confirm` and
 * `cancel` are strings or `tr => message`; the button defaults are the translated OK and Cancel.
 * `danger` styles the confirm button as destructive and focuses Cancel; `focus: 'cancel' | 'confirm'` chooses the button that
 * takes focus first (default: Cancel with `danger`, else Confirm). On a compact screen it is a centred alert (never a sheet) and the
 * buttons fill the row. If the opener is gone or hidden once the caller has acted (a deleted row), focus moves
 * to the first visible control of the nearest ancestor that has one (through shadow hosts), never <body>.
 */
export const confirm = (ui, dialog, opts) => ask(ui, dialog, opts).then(r => r.ok);

/**
 * The modal behind both: resolves `{ok, shown}`, `shown` being the strings as shown (`title`, `text`, `accept`, `decline`)
 * and their `locale`. `gate(shown)`, when given, runs on confirm with the modal still open: it closes once the gate
 * resolves; if the gate throws, `fail` shows under the text and the modal stays open for another try.
 */
async function ask(ui, dialog, {title, body, confirm: ok, cancel, danger = false, focus = danger ? 'cancel' : 'confirm', presentation = 'dialog', gate, fail} = {}) {
  const doc = ui.doc, from = deepActive(doc), up = [];
  for (let n = from; n; n = n.nodeType === 11 ? n.host : n.parentNode) up.push(n); // kept in case the answer removes the opener
  const host = ui.layers.topModal?.container ?? doc.body; // inside an open modal, or it would be inert
  const t = l => i18n.text(host, l, 'x3');
  t(tr => tr('OK')); // asks for the shipped catalogue, so what is shown (and recorded) is already translated
  await i18n.ready();
  const el = doc.createElement('dialog');
  const id = `x3-confirm-${++ids}`;
  const mk = (tag, sub, text, css) => { const n = doc.createElement(tag); n.id = `${id}-${sub}`; n.textContent = text; n.style.cssText = css; return n; };
  const shown = {title: title != null ? t(title) : null, text: body != null ? t(body) : null, locale: i18n.locale(host)};
  const form = doc.createElement('form');
  form.method = 'dialog';
  form.style.cssText = 'display:grid;gap:var(--x3-space-4)';
  if (shown.title != null) form.append(mk('h2', 't', shown.title, 'font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)'));
  if (shown.text != null) {
    form.append(mk('p', 'd', shown.text, 'color:var(--x3-fg-muted);white-space:pre-line'));
    el.setAttribute('aria-describedby', `${id}-d`);
  }
  el.setAttribute('aria-labelledby', `${id}-${shown.title != null ? 't' : 'd'}`);
  const err = mk('p', 'e', '', 'color:var(--x3-danger-text)');
  err.setAttribute('role', 'alert');
  err.hidden = true;
  if (gate) form.append(err);
  const row = doc.createElement('div');
  row.style.cssText = 'display:flex;gap:var(--x3-space-2);justify-content:flex-end;flex-wrap:wrap-reverse';
  const no = doc.createElement('button'), yes = doc.createElement('button');
  no.className = 'x3-secondary'; no.value = 'cancel';
  yes.className = danger ? 'x3-danger' : 'x3-primary'; yes.value = 'ok';
  no.textContent = shown.decline = t(cancel ?? (tr => tr('Cancel')));
  yes.textContent = shown.accept = t(ok ?? (tr => tr('OK')));
  (focus === 'cancel' ? no : yes).setAttribute('autofocus', '');
  row.append(no, yes);
  form.append(row);
  el.append(form);
  host.append(el);
  const h = dialog(el, {presentation});
  let busy = false;
  if (gate) form.addEventListener('submit', async e => {
    if (e.submitter !== yes) return;
    e.preventDefault(); // stays open until the gate resolves
    if (busy) return;
    busy = true;
    yes.setAttribute('aria-busy', 'true');
    err.hidden = true;
    try { await gate(shown); el.open && h.close('ok'); } catch { err.textContent = t(fail); err.hidden = false; } finally { busy = false; yes.removeAttribute('aria-busy'); }
  });
  const answer = h.show();
  if (ui.env().compact) for (const b of [no, yes]) b.style.flex = '1';
  try { return {ok: (await answer) === 'ok', shown}; } finally {
    h.dispose(); el.remove();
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

// ---- ui.acknowledge

const TYPE = 'x3.ack'; // the stored value: {version, hash}
const asking = new WeakMap(); // ui -> Map(id -> the open prompt's promise)

/** SHA-256 of `text` as hex, or null where the window has no `crypto.subtle` (an insecure origin). */
export async function digest(win, text) {
  try {
    const b = await win.crypto.subtle.digest('SHA-256', new win.TextEncoder().encode(text));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

// resolves once the cell is no longer pending (a store still loading)
const settled = c => new Promise(r => {
  const f = () => { let s; try { s = c.getValue().state; } catch { /* failed: not pending */ } if (s !== 'pending') { off(); r(); } };
  const off = c.onDirty(f);
  f();
});

/**
 * Resolves true once the person has accepted `text` (at this `version`): the first time it asks in a modal, afterwards at
 * once. The answer is the unlisted preference `ack.<id>` (`{version, hash}`) in `scope` (default: the default scope).
 * Declining or dismissing resolves false and asks again next time. Concurrent calls for one id share one prompt.
 * Every decision fires `x3-acknowledge` on the document and calls `onDecide` with the record; `record(detail)` is
 * awaited before an acceptance is stored, and if it throws the prompt says so and stays open.
 */
export function acknowledge(ui, dialog, id, o = {}) {
  const open = asking.get(ui) ?? asking.set(ui, new Map()).get(ui);
  let p = open.get(id);
  if (!p) open.set(id, (p = once(ui, dialog, id, o).finally(() => open.delete(id))));
  return p;
}

async function once(ui, dialog, id, {title, text, accept, decline, version = 1, scope, record, onDecide}) {
  const {prefs, doc, win} = ui, pid = `ack.${id}`, types = schemaOf(ui).types;
  if (!types.has(TYPE)) types.set(TYPE, {validate: v => (v && typeof v === 'object' ? null : 'not an acknowledgement')});
  if (!prefs.field(pid)) prefs.define({id: pid, type: TYPE, listed: false, ...(scope != null && {scope})});
  await settled(prefs.status(pid));
  if (prefs.cell(pid).getValue()?.version === version) return true;
  const make = async (accepted, s) => ({id, version, accepted, text: s.text, title: s.title, accept: s.accept, locale: s.locale, time: new Date().toISOString(), hash: await digest(win, s.text)});
  let detail = null;
  const {ok, shown} = await ask(ui, dialog, {
    title, body: text, confirm: accept ?? (tr => tr('Agree')), cancel: decline, presentation: 'auto',
    fail: tr => tr("Couldn't save your answer. Try again."),
    gate: async s => { const d = await make(true, s); await record?.(d); detail = d; },
  });
  if (ok) await prefs.set(pid, {version, hash: detail.hash});
  else detail = await make(false, shown);
  doc.dispatchEvent(new win.CustomEvent('x3-acknowledge', {bubbles: true, composed: true, detail}));
  onDecide?.(detail);
  return ok;
}

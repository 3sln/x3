// ui.dialog(el), <x3ui-dialog> and ui.confirm().
//
// Dialogs are the native light-DOM <dialog>, styled by the base sheet; this module only
// enhances one: `data-presentation` (a native element cannot carry custom states) resolved at
// open, a grip that drags a bottom sheet down to dismiss, light dismiss where the engine has
// `closedby` (a small fallback where it does not), a layers entry, and a promise that settles
// with `returnValue`. `<form method="dialog">`, `autofocus` and `returnValue` stay native.
import {i18n} from './i18n.js';
import {uiOf, sheetDrag} from './popover.js';

let ids = 0;

/** The dialog API for one package: `dialog(el, opts)` and `confirm(opts)`. */
export function createDialogs(ui) {
  const win = ui.win, doc = ui.doc;
  const handles = new WeakMap();
  const disposers = new Set();

  function dialog(dlg, opts = {}) {
    let h = handles.get(dlg);
    if (h) { Object.assign(h.opts, opts); return h; }
    const o = {presentation: dlg.dataset.presentation || 'auto', layer: dlg, ...opts};
    let pending = null, settle = null, grip = null, stopDrag = null, scrim = null;

    const outside = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    const onClose = () => ui.layers.remove(o.layer);

    h = {
      el: dlg, opts: o,
      /** Open modally. Resolves with `returnValue` when it closes. */
      show(over) {
        if (pending && dlg.open) return pending;
        settle?.(); // closed and reopened in the same turn: the earlier promise settles now
        const want = over?.presentation ?? o.presentation;
        const sheet = want === 'sheet' || (want === 'auto' && ui.env().compact);
        dlg.dataset.presentation = sheet ? 'sheet' : 'dialog';
        if (sheet && !grip) {
          grip = doc.createElement('div');
          grip.className = 'x3-grip';
          grip.setAttribute('aria-hidden', 'true');
          dlg.prepend(grip);
          stopDrag = sheetDrag(ui, grip, dlg, () => dlg.close(''));
        }
        if ('closedBy' in win.HTMLDialogElement.prototype) {
          if (!dlg.hasAttribute('closedby')) dlg.setAttribute('closedby', 'any');
        } else if (!scrim) {
          // a text-selection drag that ends outside must not close: both press and click land on the scrim
          let down = false;
          scrim = new win.AbortController();
          dlg.addEventListener('pointerdown', e => { down = e.target === dlg && outside(e); }, {signal: scrim.signal});
          dlg.addEventListener('click', e => { if (down && e.target === dlg && outside(e)) dlg.close(''); down = false; }, {signal: scrim.signal});
        }
        dlg.returnValue = '';
        dlg.showModal();
        ui.layers.push(o.layer, {modal: true, container: dlg});
        const mine = pending = new Promise(resolve => {
          const done = () => {
            dlg.removeEventListener('close', done);
            if (pending === mine) { pending = settle = null; onClose(); }
            resolve(dlg.returnValue);
          };
          settle = done;
          dlg.addEventListener('close', done);
        });
        return mine;
      },
      close: v => dlg.close(v),
      dispose() {
        stopDrag?.(); scrim?.abort(); grip?.remove();
        grip = stopDrag = scrim = null;
        if (dlg.open) dlg.close('');
        onClose();
        handles.delete(dlg);
        disposers.delete(h.dispose);
      },
    };
    // `[data-close]` buttons close the dialog even outside a method=dialog form
    dlg.addEventListener('click', e => {
      const b = e.target.closest?.('button[data-close]');
      if (b && !/dialog/i.test(b.form?.method ?? '')) dlg.close(b.value || b.dataset.close || '');
    });
    handles.set(dlg, h);
    disposers.add(h.dispose);
    return h;
  }

  /**
   * Resolves true on confirm, false on cancel, Escape or scrim. `title`, `body`, `confirm` and
   * `cancel` are strings or `tr => message`; the button defaults are the translated OK and Cancel.
   * `danger` styles the confirm button as destructive and focuses Cancel.
   */
  async function confirm({title, body, confirm: ok, cancel, danger = false} = {}) {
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

  const dispose = () => { for (const d of [...disposers]) d(); };
  return {dialog: Object.assign(dialog, {dispose}), confirm};
}

export function makeDialog(win) {
  return class X3Dialog extends win.HTMLElement {
    connectedCallback() { this.style.display = 'contents'; }
    /** The light-DOM <dialog>. Created lazily around the children when the author wrote none. */
    get dialog() {
      let d = this.querySelector(':scope > dialog');
      if (!d) { d = this.ownerDocument.createElement('dialog'); d.append(...this.childNodes); this.append(d); }
      return d;
    }
    get presentation() { return this.getAttribute('presentation') || 'auto'; }
    get open() { return !!this.querySelector(':scope > dialog')?.open; }
    show() { return uiOf(this).dialog(this.dialog, {layer: this}).show({presentation: this.presentation}); }
    close(v = '') { this.querySelector(':scope > dialog')?.close(v); }
  };
}

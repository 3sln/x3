// ui.dialog(el), <x3ui-dialog> and ui.confirm().
//
// Dialogs are the native light-DOM <dialog>, styled by the base sheet; this module only
// enhances one: `data-presentation` (a native element cannot carry custom states) resolved at
// open, a grip that drags a bottom sheet down to dismiss, light dismiss where the engine has
// `closedby` (a small fallback where it does not), a layers entry, and a promise that settles
// with `returnValue`. `<form method="dialog">`, `autofocus` and `returnValue` stay native.
import {uiOf, sheetDrag} from './popover.js';

/** The dialog API for one package: `dialog(el, opts)` and `confirm(opts)` (loaded on first use). */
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
    // `[data-close]` buttons close the dialog unless they submit a method=dialog form (which closes it anyway)
    dlg.addEventListener('click', e => {
      const b = e.target.closest?.('button[data-close]');
      if (b && !(b.type === 'submit' && /dialog/i.test(b.form?.method ?? ''))) dlg.close(b.value || b.dataset.close || '');
    });
    // Escape closes it and is consumed, so app keys under the dialog never see it (content may take it first)
    dlg.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.defaultPrevented && dlg.open) { e.preventDefault(); e.stopPropagation(); dlg.close(''); }
    });
    handles.set(dlg, h);
    disposers.add(h.dispose);
    return h;
  }

  const dispose = () => { for (const d of [...disposers]) d(); };
  return {dialog: Object.assign(dialog, {dispose}), confirm: opts => import('./confirm.js').then(m => m.confirm(ui, dialog, opts))};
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

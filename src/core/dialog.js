// ui.dialog(el), <x3-dialog>, ui.confirm() and ui.acknowledge().
//
// Dialogs are the native light-DOM <dialog>, styled by the base sheet; this module only
// enhances one: `data-presentation` (a native element cannot carry custom states) resolved at
// open, a grip that drags a bottom sheet down to dismiss, light dismiss where the engine has
// `closedby` (a small fallback where it does not), a layers entry, and a promise that settles
// with `returnValue`. `<form method="dialog">`, `autofocus` and `returnValue` stay native.
import {uiOf} from './popover.js';
import {focusTo, byKey, pressedIn} from './focus.js';

/** The dialog API for one package: `dialog(el, opts)`, and `confirm(opts)` and `acknowledge(id, opts)` (loaded on first use). */
export function createDialogs(ui) {
  const win = ui.win, doc = ui.doc;
  const handles = new WeakMap();
  const disposers = new Set();

  function dialog(dlg, opts = {}) {
    let h = handles.get(dlg);
    if (h) { Object.assign(h.opts, opts); return h; }
    const o = {presentation: dlg.dataset.presentation || 'auto', layer: dlg, ...opts};
    let pending = null, settle = null, grip = null, off = null, gen = 0;
    const stop = () => { gen++; off?.(); off = null; };
    const onClose = () => { stop(); ui.layers.remove(o.layer); };

    h = {
      el: dlg, opts: o,
      /** Open modally. Resolves with `returnValue` when it closes. */
      show(over) {
        if (pending && dlg.open) return pending;
        settle?.(); // closed and reopened in the same turn: the earlier promise settles now (its layer stays)
        const want = over?.presentation ?? o.presentation;
        // the sheet's grip while it is one, else null; called again when an open `auto` dialog's window changes size
        const dress = () => {
          const sheet = want === 'sheet' || (want === 'auto' && ui.env().compact);
          dlg.dataset.presentation = sheet ? 'sheet' : 'dialog';
          if (sheet && !grip) {
            grip = doc.createElement('div'); // for a finger alone (sheet-drag.js): keys and screen readers have Escape and the sheet's own buttons
            grip.className = 'x3-grip';
            grip.ariaHidden = 'true';
            dlg.prepend(grip);
          }
          return sheet ? grip : null;
        };
        // a sheet takes the focus itself, unless something in it asks for it: a field that took it would bring the keyboard up over the sheet
        const own = !!dress() && !dlg.querySelector('[autofocus]');
        if (own && !dlg.hasAttribute('tabindex')) dlg.tabIndex = -1;
        stop();
        const g = gen, legacy = !('closedBy' in win.HTMLDialogElement.prototype);
        if (!legacy && !dlg.hasAttribute('closedby')) dlg.setAttribute('closedby', 'any');
        // drag areas, the light-dismiss fallback and following a change need no first paint: they load on first use, outside core
        import('./dialog-sheet.js').then(m => { if (g === gen && dlg.open) off = m.enhance(ui, dlg, dress, legacy, o); });
        dlg.returnValue = '';
        const from = doc.activeElement === doc.body ? pressedIn(win) : null; // nothing had the focus (a pressed button in Safari): it goes back to that
        dlg.showModal();
        // the browser's own focus may ring after a press (it carries the ring of what had focus): focus it again, our way
        const a = dlg.getRootNode().activeElement;
        if (own) focusTo(dlg, {quiet: true});
        else if (a?.matches(':focus-visible') && (a === dlg || !byKey(win))) { a.blur(); focusTo(a, {quiet: a === dlg}); }
        ui.layers.push(o.layer, {modal: true, container: dlg});
        const mine = pending = new Promise(resolve => {
          // `e`: the close event; none when a reopen settles this open (its layer stays: the reopen holds it).
          // A close event that lands after a reopen belongs to the earlier open: ignored (a reopen settles while closed).
          const done = e => {
            if (dlg.open) return;
            dlg.removeEventListener('close', done);
            pending = settle = null; // only the latest open listens: a reopen settles the earlier one first
            e && onClose();
            if (e && from?.isConnected && (doc.activeElement === doc.body || dlg.contains(dlg.getRootNode().activeElement))) focusTo(from, {preventScroll: true});
            resolve(dlg.returnValue);
          };
          settle = done;
          dlg.addEventListener('close', done);
        });
        return mine;
      },
      close: v => dlg.close(v),
      dispose() {
        grip?.remove();
        grip = null;
        if (dlg.open) dlg.close('');
        onClose();
        handles.delete(dlg);
        disposers.delete(h.dispose);
      },
    };
    // `[data-close]` buttons close the dialog unless they submit a method=dialog form (which closes it anyway)
    dlg.addEventListener('click', e => {
      const b = e.target.closest?.('button[data-close]');
      if (b && !(b.type === 'submit' && /dialog/i.test(b.form?.method))) dlg.close(b.value || b.dataset.close || '');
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
  return {dialog: Object.assign(dialog, {dispose}), confirm: (...a) => import('./confirm.js').then(m => m.confirm(ui, dialog, ...a)), acknowledge: (...a) => import('./confirm.js').then(m => m.acknowledge(ui, dialog, ...a))};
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
    close(v = '') { if (this.open) this.dialog.close(v); }
  };
}

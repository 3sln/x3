// @3sln/x3/page: the page kit, for pages that are mostly server-rendered (`ssr.head()` in the head). `page(document)`
// sets up the `ui` object without the registries (no commands, key bindings, flags or preferences), icons, tooltips,
// gestures or menus built from code, so server-rendered
// `<x3-menu>`, `<x3-popover>` and `<x3-dialog>` upgrade, and enhances the markup the ssr helpers write: notices
// become toasts, dialog invokers open sheets on phones, Copy, the stepper's buttons and a callout's dismiss appear where they work.
// The shadow roots' sheets are read from the server's `<style data-x3>`, so this bundle carries no copy of x3's CSS.
// A later `install(document)` adds the rest to the same `ui`.
import {openUi, registryOf} from '../core/ui.js';
import {LAYERS} from '../core/tokens.js';
import {install as toasts} from '../compositions/toast/index.js';

/** The served sheet's layers, as the texts the shadow roots adopt. */
const served = doc => {
  const rules = [...(doc.querySelector('style[data-x3]')?.sheet?.cssRules ?? [])];
  const layer = name => LAYERS + rules.filter(r => r.name === name).map(r => r.cssText).join('');
  return {norm: layer('x3.norm'), tokens: layer('x3.tokens'), base: layer('x3.base')};
};

/**
 * Set up `doc` (once; a second call returns the same kit). Options are install()'s (`dev`, `app`, `nonce`, `input`, `fonts`).
 * Returns `{ui, toast, enhance(root), dispose()}`: `toast` is the toaster (`toast.show(message, options)`), and
 * `enhance(root)` treats server-rendered content added later.
 */
export function page(doc = globalThis.document, options = {}) {
  const reg = registryOf(doc);
  const kits = reg.kits ??= new WeakMap();
  if (kits.has(doc)) return kits.get(doc);
  const own = !reg.packages.has(doc);
  const ui = openUi(doc, options, served), win = ui.win, toast = toasts(ui), ac = new win.AbortController();

  /** Show the parts that work here, and turn server notices into toasts. */
  const enhance = (root = doc) => {
    const copies = !!win.navigator.clipboard?.writeText; // feature detection: a page without the clipboard keeps the field to copy by hand
    for (const b of root.querySelectorAll('[data-x3-copy]')) b.hidden = !copies;
    for (const b of root.querySelectorAll('[data-x3-step],[data-x3-dismiss]')) b.hidden = false;
    for (const el of root.querySelectorAll('[data-x3-toast]:not([hidden])')) {
      const a = el.querySelector('a[href],button'), text = el.cloneNode(true);
      text.querySelector('a[href],button')?.remove();
      el.hidden = true; // stays in the page, so its action still works (a link, a form's button)
      toast.show(text.textContent.trim(), {action: a && {label: a.textContent.trim(), run: () => a.click()},
        kind: el.dataset.kind, timeout: el.dataset.timeout ? +el.dataset.timeout : undefined});
    }
  };

  doc.addEventListener('click', e => {
    const b = e.target.closest?.('[data-x3-copy],[data-x3-step],[data-x3-dismiss],[commandfor]');
    if (!b || b.disabled) return;
    if (b.hasAttribute('data-x3-dismiss')) { // the callout goes; the app remembers it from the event
      const box = b.closest('.x3-callout') ?? b.parentElement;
      box.dispatchEvent(new win.CustomEvent('x3-dismiss', {bubbles: true, composed: true, detail: {id: box.id}}));
      box.remove();
      return;
    }
    const target = doc.getElementById(b.dataset.x3Copy ?? b.getAttribute('aria-controls') ?? b.getAttribute('commandfor'));
    if (b.hasAttribute('data-x3-copy')) {
      win.navigator.clipboard.writeText(target?.value ?? target?.textContent ?? '').then(() => toast.show(b.dataset.copied || 'Copied'), () => {});
    } else if (b.hasAttribute('data-x3-step')) {
      if (!target) return;
      try { +b.dataset.x3Step > 0 ? target.stepUp() : target.stepDown(); } catch { return; } // not a number field
      for (const t of ['input', 'change']) target.dispatchEvent(new win.Event(t, {bubbles: true}));
    } else if (target?.localName === 'dialog' && b.getAttribute('command') === 'show-modal') {
      e.preventDefault(); // the native invoker would open it as a plain modal: ui.dialog opens it as a sheet on phones, with a promise
      ui.dialog(target).show();
    } else if (target?.localName === 'dialog' && /^(request-)?close$/.test(b.getAttribute('command'))) {
      e.preventDefault(); // the same where the engine has no invoker commands
      target.close(b.value);
    }
  }, {signal: ac.signal});

  enhance();
  const kit = {
    ui, toast, enhance,
    dispose() {
      ac.abort();
      toast.dispose();
      kits.delete(doc);
      if (own && !ui.commands) ui.dispose();
    },
  };
  kits.set(doc, kit);
  return kit;
}

import {adopt} from './adopt.js';
import * as toast from '@3sln/ui/toast';
import {anchors} from '@3sln/ui/internal/anchors'; // internal seam: shown here only to make the placement visible

// Toasts: plain, with Undo, persistent errors, and one raised from inside a modal (it mounts in the
// modal so Undo stays clickable). The checkbox stands in for an app chrome that answers the `status`
// anchor, the way nook will: toasts then appear beside the box instead of at the bottom centre.
export default driver => {
  driver.panel('Toasts', (container, signal) => {
    const ui = adopt(container), toaster = toast.install(ui);
    container.innerHTML = `
      <div style="display:grid;gap:12px;font-size:var(--x3-text-sm)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="x3-secondary" id="plain">Saved</button>
          <button class="x3-secondary" id="undo">Delete with Undo</button>
          <button class="x3-secondary" id="error">Show an error</button>
          <button class="x3-secondary" id="modal">Open a modal</button></div>
        <label><input type="checkbox" id="provider"> A provider answers <code>status</code></label>
        <div id="spot" style="inline-size:9rem;padding:8px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);color:var(--x3-fg-muted)">App chrome</div>
        <dialog id="d" aria-labelledby="t"><form method="dialog" style="display:grid;gap:12px">
          <h2 id="t" style="font-size:var(--x3-text-lg)">A modal</h2>
          <button class="x3-secondary" type="button" id="inner">Toast from here</button>
          <button class="x3-primary" value="close">Close</button></form></dialog>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output></div>`;
    const $ = s => container.querySelector(s);
    const out = $('#out'), d = $('#d');
    let n = 0;
    const on = (sel, fn) => $(sel).addEventListener('click', fn);
    on('#plain', () => { toaster.show('Saved'); });
    on('#undo', () => { const id = ++n; toaster.show(`Deleted item ${id}`, {undo: () => { out.textContent = `restored item ${id}`; }}); });
    on('#error', () => { toaster.show('Could not reach the server', {kind: 'error', timeout: 0}); });
    on('#modal', () => d.showModal());
    on('#inner', () => { toaster.show('Changed in the modal', {undo: () => { out.textContent = 'undone inside the modal'; }}); });
    let off = null;
    const spot = $('#spot');
    $('#provider').addEventListener('change', e => {
      off?.();
      off = e.target.checked
        ? anchors(ui).provide('status', {id: 'demo', element: spot, placement: {column: 'top-start'}, offset: 8})
        : null;
    });
    signal.addEventListener('abort', () => { off?.(); d.close(); toaster.clear(); container.replaceChildren(); });
  });
};

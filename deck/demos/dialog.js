import {install} from '@3sln/ui';

// The same native <dialog> as a centred dialog and as a bottom sheet (drag the grip down),
// a form method=dialog, and ui.confirm() as a promise.
export default driver => {
  driver.panel('Dialogs', (container, signal) => {
    const ui = install(document);
    container.innerHTML = `
      <div style="display:grid;gap:12px;font:13px system-ui">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="x3-secondary" id="open">Open dialog</button>
          <button class="x3-secondary" id="sheet">Open as sheet</button>
          <button class="x3-danger" id="confirm">Delete…</button></div>
        <dialog id="d" aria-labelledby="t"><form method="dialog" style="display:grid;gap:12px">
          <h2 id="t" style="font-size:var(--x3-text-lg)">Rename</h2>
          <input name="n" value="Quarterly notes" autofocus>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="x3-secondary" value="cancel" formnovalidate>Cancel</button>
            <button class="x3-primary" value="save">Save</button></div></form></dialog>
        <output id="out" style="font:12px ui-monospace,monospace">-</output></div>`;
    const d = container.querySelector('#d'), out = container.querySelector('#out');
    const open = async presentation => { out.textContent = `returned "${await ui.dialog(d).show({presentation})}"`; };
    container.querySelector('#open').addEventListener('click', () => open('dialog'));
    container.querySelector('#sheet').addEventListener('click', () => open('sheet'));
    container.querySelector('#confirm').addEventListener('click', async () => {
      const ok = await ui.confirm({title: 'Delete this note?', body: 'It cannot be recovered.', confirm: 'Delete', danger: true});
      out.textContent = `confirm: ${ok}`;
    });
    signal.addEventListener('abort', () => { ui.dialog(d).dispose(); container.replaceChildren(); });
  });
};

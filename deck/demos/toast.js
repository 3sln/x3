import {adopt} from './adopt.js';
import * as toast from '@3sln/x3/toast';

// A notes list: Save confirms with a toast that leaves by itself, Delete removes the note at once and
// offers Undo instead of asking first, and a failed save keeps its error up with a Retry action. With Slow, Save says
// Saving… first and updates that toast; dismiss it meanwhile and the result comes as a new one.
export default driver => {
  driver.panel('Notes', (container, signal) => {
    const ui = adopt(container), toaster = toast.install(ui);
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .nt{display:grid;gap:var(--x3-space-3);max-inline-size:32rem;font-size:var(--x3-text-sm)}
        .nt ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .nt li{display:flex;align-items:center;gap:var(--x3-space-2);padding-inline:var(--x3-space-2) 0}
        .nt li span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .nt .row{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap}
        .nt textarea{inline-size:100%;box-sizing:border-box}
      </style>
      <div class="nt">
        <ul id="notes" aria-label="Notes"></ul>
        <textarea id="body" rows="2" aria-label="New note">Pick up the dry cleaning</textarea>
        <div class="row"><button class="x3-primary" id="save">Save</button>
          <label><input type="checkbox" id="offline"> Offline</label>
          <label><input type="checkbox" id="slow"> Slow</label></div>
      </div>`;
    container.append(app);
    const $ = s => app.querySelector(s);
    const notes = ['Buy oat milk and coffee filters', 'Call the plumber about the sink', 'Book train tickets for Friday', 'Return library books'];
    const paint = () => $('#notes').replaceChildren(...notes.map((text, i) => {
      const li = document.createElement('li'), span = document.createElement('span'), del = document.createElement('button');
      span.textContent = text;
      Object.assign(del, {className: 'x3-quiet', textContent: 'Delete', onclick: () => remove(i)});
      del.setAttribute('aria-label', `Delete “${text}”`);
      li.append(span, del);
      return li;
    }));
    function remove(i) {
      const [text] = notes.splice(i, 1);
      paint();
      toaster.show(`Deleted “${text}”`, {undo: () => {
        notes.splice(Math.min(i, notes.length), 0, text);
        paint();
      }});
    }
    function save() {
      if (!$('#slow').checked) return finish((...a) => toaster.show(...a));
      const saving = toaster.show('Saving…', {timeout: 0});
      setTimeout(() => { if (!signal.aborted) finish(saving.update); }, 2500);
    }
    function finish(say) {
      if ($('#offline').checked) {
        say('Could not save: you are offline', {kind: 'error', timeout: 0, action: {label: 'Retry', run: save}});
        return;
      }
      notes.unshift($('#body').value.trim() || 'Untitled note');
      $('#body').value = '';
      paint();
      say('Note saved', {kind: 'success'});
    }
    $('#save').addEventListener('click', save, {signal});
    paint();
    signal.addEventListener('abort', () => { toaster.clear(); container.replaceChildren(); });
  });
};

import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as toast from '@3sln/x3/toast';

// A notes list: Save confirms with a toast that leaves by itself, Delete removes the note at once and
// offers Undo instead of asking first, and a failed save keeps its error up with a Retry action.
export default driver => {
  driver.panel('Notes', (container, signal) => {
    const ui = adopt(container), toaster = toast.install(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Write a note and press <b>Save</b>: a short confirmation shows at the bottom and leaves by itself.',
      'Press <b>Delete</b> on a note, then <b>Undo</b> in the toast: the note comes back where it was. Hovering the toast keeps it up.',
      'Turn on <b>Offline</b> and press <b>Save</b>: the error stays until you dismiss it or press <b>Retry</b>.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .nt{display:grid;gap:var(--x3-space-3);max-inline-size:32rem;font-size:var(--x3-text-sm)}
        .nt ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .nt li{display:flex;align-items:center;gap:var(--x3-space-2);padding:var(--x3-space-1) var(--x3-space-2);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .nt li span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .nt .row{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap}
        .nt textarea{inline-size:100%;box-sizing:border-box}
      </style>
      <div class="nt">
        <ul id="notes" aria-label="Notes"></ul>
        <textarea id="body" rows="2" aria-label="New note">Pick up the dry cleaning</textarea>
        <div class="row"><button class="x3-primary" id="save">Save</button>
          <label><input type="checkbox" id="offline"> Offline</label></div>
      </div>`;
    container.append(app);
    const say = narrate();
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
      say('Deleted at once, with no "Are you sure?". The toast offers Undo for a few seconds instead.');
      toaster.show(`Deleted “${text}”`, {undo: () => {
        notes.splice(Math.min(i, notes.length), 0, text);
        paint();
        say('Undo put the note back in its old place. Undo runs once, then the toast closes.');
      }});
    }
    function save() {
      if ($('#offline').checked) {
        toaster.show('Could not save: you are offline', {kind: 'error', timeout: 0, action: {label: 'Retry', run: save}});
        return say('An error stays until you act on it (timeout: 0), and says what went wrong in words, not only in colour. Retry runs Save again.');
      }
      notes.unshift($('#body').value.trim() || 'Untitled note');
      $('#body').value = '';
      paint();
      toaster.show('Note saved', {kind: 'success'});
      say('A plain confirmation: nothing to undo, so it closes after 5 seconds.');
    }
    $('#save').addEventListener('click', save, {signal});
    paint();
    signal.addEventListener('abort', () => { toaster.clear(); container.replaceChildren(); });
  });
};

import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A note card with Edit and Delete. Edit opens a native <dialog> form through ui.dialog(): a
// centred dialog on a wide screen, a bottom sheet on a phone. Delete asks with ui.confirm().
export default driver => {
  const presentation$ = driver.property('Presentation (auto, dialog, sheet)', {type: 'text', defaultValue: 'auto'});
  driver.panel('Note', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .note{display:grid;gap:var(--x3-space-2);max-inline-size:28rem;padding:var(--x3-space-4);border-radius:var(--x3-radius-card);background:var(--x3-surface-1);border:1px solid var(--x3-line)}
        .note h3{font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)}.note p{color:var(--x3-fg-muted)}
        .note .acts,#d .acts{display:flex;gap:var(--x3-space-2);justify-content:flex-end;flex-wrap:wrap}
        #d[data-presentation=sheet] .acts>*{flex:1}
        #d form{display:grid;gap:var(--x3-space-3)}#d label{display:grid;gap:var(--x3-space-1);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        #d input,#d textarea{inline-size:100%}
        #d[data-presentation=dialog] h2{font-size:var(--x3-text-lg)}
      </style>
      <article class="note"><h3 id="title">Quarterly notes</h3><p id="body">Revenue up 4%. Follow up with the design team about the launch date.</p>
        <div class="acts"><button class="x3-secondary" id="edit">Edit</button><button class="x3-quiet" id="delete">Delete</button></div></article>
      <dialog id="d" aria-labelledby="dt"><form method="dialog">
        <h2 id="dt">Edit note</h2>
        <label>Title <input name="t" autofocus required></label>
        <label>Note <textarea name="b" rows="3"></textarea></label>
        <div class="acts"><button type="button" class="x3-secondary" data-close="cancel">Cancel</button><button class="x3-primary" value="save">Save</button></div>
      </form></dialog>
      <p id="gone" hidden>Note deleted. <button class="x3-link" id="restore">Restore</button></p>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Press <b>Edit</b>. On a wide screen it is a centred dialog; below 40rem (a phone, or the device toolbar) the same &lt;dialog&gt; opens as a bottom sheet.',
      'Type in Title and press <kbd>Enter</kbd>: Save is the form\'s first submit button. On a sheet, drag its top down, or tap its grip, to dismiss; once you have typed, a click on the scrim no longer closes it.',
      'Press <b>Delete</b>: ui.confirm() asks first, with focus on Cancel because the action cannot be undone.',
    ));
    const say = narrate();
    const $ = s => container.querySelector(s);
    $('.note').before($('.demo-say')); // the result sits under the steps, inside the demo panel's first screen
    const d = $('#d'), form = d.querySelector('form');
    // typed changes are unsaved input: a press on the scrim does not throw them away (Escape, Cancel and the grip still close it)
    const dialog = ui.dialog(d, {dirty: () => form.elements.t.value !== $('#title').textContent || form.elements.b.value !== $('#body').textContent});
    let presentation = 'auto';
    const sub = presentation$.subscribe(v => { presentation = v || 'auto'; });

    $('#edit').addEventListener('click', async () => {
      form.elements.t.value = $('#title').textContent;
      form.elements.b.value = $('#body').textContent;
      const result = await dialog.show({presentation});
      const as = d.dataset.presentation === 'sheet' ? 'sheet' : 'dialog';
      if (result === 'save') {
        $('#title').textContent = form.elements.t.value;
        $('#body').textContent = form.elements.b.value;
        say(`Saved. show() resolved with "save", the value of the button that submitted the form (opened as a ${as}).`);
      } else say(result === 'cancel' ? 'Cancelled with the Cancel button: show() resolved with "cancel".'
        : `Dismissed without a button (Escape, the scrim or a drag): show() resolved with "". It opened as a ${as}.`);
    }, {signal});

    $('#delete').addEventListener('click', async () => {
      const note = $('.note');
      const ok = await ui.confirm({title: `Delete "${$('#title').textContent}"?`, body: 'It cannot be recovered.', confirm: 'Delete', danger: true});
      if (!ok) return say('Kept the note: ui.confirm() resolved false.');
      note.hidden = true; $('#gone').hidden = false;
      $('#restore').focus(); // the Delete button went with the note: the next control takes focus
      say('Note deleted: ui.confirm() resolved true. Its Delete button went with it, so focus moved to Restore.');
    }, {signal});

    $('#restore').addEventListener('click', () => {
      $('.note').hidden = false;
      $('#delete').focus(); // Restore hides itself: focus goes to the control that came back
      $('#gone').hidden = true; say('');
    }, {signal});

    signal.addEventListener('abort', () => { sub.unsubscribe(); dialog.dispose(); container.replaceChildren(); });
  });
};

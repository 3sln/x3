import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A note card with Edit and Delete. Edit opens a native <dialog> form through ui.dialog(): a
// centred dialog on a wide screen, a bottom sheet on a phone. Delete acts at once and offers Undo
// (undo over confirm: ui.confirm() is for what cannot be undone).
export default driver => {
  const presentation$ = driver.property('Presentation (auto, dialog, sheet)', {type: 'text', defaultValue: 'auto'});
  driver.panel('Note', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .note{display:grid;gap:var(--x3-space-2);max-inline-size:28rem;padding:var(--x3-space-4);border-radius:var(--x3-radius-card);background:var(--x3-surface-1)}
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
      <p id="gone" hidden>Note deleted. <button class="x3-link" id="restore">Undo</button></p>`;
    const {narrate} = explain(container);
    const say = narrate();
    const $ = s => container.querySelector(s);
    $('.note').before($('.demo-say')); // the caption sits above the note, inside the demo panel's first screen
    const d = $('#d'), form = d.querySelector('form');
    // typed changes are unsaved input: a press on the scrim does not throw them away (Escape, Cancel and the grip still close it)
    const dialog = ui.dialog(d, {dirty: () => form.elements.t.value !== $('#title').textContent || form.elements.b.value !== $('#body').textContent});
    let presentation = 'auto';
    const sub = presentation$.subscribe(v => { presentation = v || 'auto'; });

    $('#edit').addEventListener('click', async () => {
      form.elements.t.value = $('#title').textContent;
      form.elements.b.value = $('#body').textContent;
      const result = await dialog.show({presentation});
      if (result === 'save') {
        $('#title').textContent = form.elements.t.value;
        $('#body').textContent = form.elements.b.value;
        say('');
      } else say(`show() resolved with "${result}": ${result === 'cancel' ? 'the Cancel button' : 'Escape, the scrim or a drag'}.`);
    }, {signal});

    $('#delete').addEventListener('click', () => {
      $('.note').hidden = true; $('#gone').hidden = false;
      $('#restore').focus(); // the Delete button went with the note: Undo takes focus
      say('');
    }, {signal});

    $('#restore').addEventListener('click', () => {
      $('.note').hidden = false;
      $('#delete').focus(); // Undo hides itself: focus goes to the control that came back
      $('#gone').hidden = true; say('');
    }, {signal});

    signal.addEventListener('abort', () => { sub.unsubscribe(); dialog.dispose(); container.replaceChildren(); });
  });
};

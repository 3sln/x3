import {adopt} from './adopt.js';
import {spine} from './spine.js';
import {explain} from './explain.js';
import {cell, derive} from '@3sln/ui/cell';

// A note with a Save button. The editor keeps its state in cells: the text, the last saved text and a
// "saving" store that has no value while a save is in flight. Save is a command whose state is derived
// from those cells, so the button, its shortcut and the word count follow without any repaint calls.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {commands, keys} = spine(ui);
    const {steps, narrate} = explain(container);
    const save = `<kbd>${keys.format('Mod+S')}</kbd>`;
    container.append(steps(
      'Type in the note: the word count follows and <b>Save</b> lights up, because both derive from the text cell.',
      `Press ${save} or click <b>Save</b>. For a second the store has no value: Save shows “Loading…” and does not run.`,
      'Turn on <b>Fail next save</b> and save again: the store throws, and Save says something went wrong.',
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .cn{display:grid;gap:var(--x3-space-2);max-inline-size:34rem}
        .cn textarea{inline-size:100%;min-block-size:5rem}
        .cn .bar{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .cn .bar span{margin-inline-start:auto}
      </style>
      <div class="cn">
        <textarea aria-label="Note">Call the plumber about the kitchen tap.</textarea>
        <div class="bar"><button class="x3-primary" data-command="note.save"></button>
          <label><input type="checkbox"> Fail next save</label><span></span></div>
      </div>`;
    container.append(app);
    const say = narrate(), $ = s => app.querySelector(s), area = $('textarea');

    // The app's state. `store` is a hand-written cell: no value while saving, throws after a failure.
    const text = cell(area.value), saved = cell(area.value), words = derive([text], t => (t.match(/\S+/g) ?? []).length);
    let busy = false, failure = null;
    const tick = cell(0), store = {
      onDirty: tick.onDirty, hasValue: () => { if (failure) throw failure; return !busy; }, getValue: () => saved.getValue(),
    };
    const dirty = derive([text, saved], (t, s) => t !== s);

    const offs = [
      words.onDirty(() => { $('.bar span').textContent = `${words.getValue()} words`; }),
      commands.register({name: 'note.save', label: 'Save', icon: 'save', keys: ['Mod+S'], allowInEditable: true,
        disabled: derive([store, dirty], (_, d) => !d && 'Nothing to save'),
        run: () => {
          busy = true; tick.update(n => n + 1);
          setTimeout(() => {
            busy = false;
            if ($('input').checked) { failure = new Error('The server did not answer'); $('input').checked = false; }
            else saved.setValue(text.getValue());
            tick.update(n => n + 1);
          }, 1000);
        }}),
      commands.bindAll(app),
    ];
    $('.bar span').textContent = `${words.getValue()} words`;
    area.addEventListener('input', () => { failure = null; text.setValue(area.value); tick.update(n => n + 1); }, {signal});
    commands.addEventListener('invoke', ({detail: d}) => d.name === 'note.save' && say('Saving… The store has no value yet, so Save is unavailable (“Loading…”) until it answers.'), {signal});
    commands.addEventListener('error', ({detail: d}) => d.name === 'note.save' && say(`The store threw (“${d.error.message}”), so Save is unavailable with an error reason. Type to try again.`), {signal});
    offs.push(saved.onDirty(() => say('Saved. The saved cell now equals the text cell, so the note is no longer dirty and Save dimmed.')));

    signal.addEventListener('abort', () => { offs.forEach(o => o()); container.replaceChildren(); });
  });
};

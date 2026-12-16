import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {cell} from '@3sln/dodo/reactive';
import {ownInput} from '@3sln/x3/owned-input';

// A board's title and notes, rendered from a store that saves each keystroke and answers later (as a query does
// after an action's round trip). "Slow store" makes the answer take 150-400 ms; with "Owned input" off the fields
// are bound the naive way (every answer is written back), and fast typing loses letters.
export default driver => {
  const slow$ = driver.property('Slow store', {type: 'checkbox', defaultValue: true});
  const owned$ = driver.property('Owned input', {type: 'checkbox', defaultValue: true});
  driver.panel('Demo', (container, signal) => {
    adopt(container);
    const {hint} = explain(container);
    const store = {
      title: cell('Spring launch'),
      notes: cell('Ship the beta to the first ten teams.'),
    };
    let slow = true,
      owned = true,
      at = 0,
      stop = () => {};
    // the store applies each save in order, after its round trip
    const queue = [];
    const save = (c, v) => {
      at = Math.max(at, performance.now() + (slow ? 150 + Math.random() * 250 : 0));
      const item = {c, v};
      queue.push(item);
      setTimeout(() => {
        while (!signal.aborted && queue.includes(item)) {
          const next = queue.shift();
          next.c.setValue(next.v);
        }
      }, at - performance.now());
    };

    const form = document.createElement('div');
    form.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:28rem';
    form.innerHTML = `
      <label style="display:grid;gap:4px">Title <input name="title" autocomplete="off"></label>
      <label style="display:grid;gap:4px">Notes <textarea name="notes" rows="3"></textarea></label>
      <p style="margin:0;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)">Saved: <span data-saved></span></p>`;
    const saved = form.querySelector('[data-saved]');
    const bind = () => {
      stop();
      const offs = [];
      for (const name of ['title', 'notes']) {
        const el = form.querySelector(`[name=${name}]`),
          c = store[name];
        if (owned) {
          const ctl = ownInput(el, {onEdit: v => save(c, v)});
          ctl.set(c.getValue());
          offs.push(
            c.onDirty(() => ctl.set(c.getValue())),
            () => ctl.dispose(),
          );
        } else {
          const typed = () => save(c, el.value);
          el.value = c.getValue();
          el.addEventListener('input', typed);
          offs.push(
            c.onDirty(() => {
              el.value = c.getValue();
            }),
            () => el.removeEventListener('input', typed),
          );
        }
      }
      stop = () => offs.forEach(o => o());
    };
    const show = () => {
      saved.textContent = store.title.getValue();
    };
    const offSaved = store.title.onDirty(show);
    show();

    container.append(
      hint('Type fast in either field, then turn off <b>Owned input</b> and try again.'),
      form,
    );
    const subs = [
      slow$.subscribe(v => {
        slow = !!v;
      }),
      owned$.subscribe(v => {
        owned = !!v;
        bind();
      }),
    ];
    signal.addEventListener('abort', () => {
      subs.forEach(s => s.unsubscribe());
      stop();
      offSaved();
      container.replaceChildren();
    });
  });
};

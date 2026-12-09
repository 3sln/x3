import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {cell} from '@3sln/dodo/reactive';
import {tour} from '@3sln/x3/tour';

// A small notes app with a six-step onboarding tour: a welcome, a press on New note, a label with an arrow to the
// panel a note opens in, a press on Filter, a step over the popover it opened that moves on when a box is ticked (a cell), and a goodbye.
export default driver => {
  driver.panel('Onboarding tour', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .nt{display:grid;gap:var(--x3-space-3);max-inline-size:40rem;padding:var(--x3-space-3);font-size:var(--x3-text-sm)}
        .nt header{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center}
        .nt header strong{flex:1;font-size:var(--x3-text-lg)}
        .nt main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:var(--x3-space-5);align-items:start}
        .nt ul{margin:0;padding:0;list-style:none;display:grid;gap:var(--x3-space-1)}
        .nt li button{inline-size:100%;justify-content:flex-start;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .nt li button[aria-current]{border-color:var(--x3-accent-graphic);color:var(--x3-fg)}
        .nt #preview{min-block-size:7rem;padding:var(--x3-space-3);border:1px dashed var(--x3-line-strong);border-radius:var(--x3-radius-3);color:var(--x3-fg-muted)}
        .nt #fp form{display:grid;gap:var(--x3-space-2);padding:var(--x3-space-3);min-inline-size:12rem}
        .nt .row{display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap}
      </style>
      <div class="nt">
        <header><strong>Notes</strong>
          <button class="x3-secondary" id="filter" popovertarget="fp">Filter</button>
          <button class="x3-primary" id="new">New note</button></header>
        <x3-popover id="fp" label="Filter" placement="bottom-end"><form>
          <label><input type="checkbox" id="pinned"> Pinned only</label><label><input type="checkbox"> This week</label></form></x3-popover>
        <main><ul id="list"><li><button class="x3-quiet">Trip plan</button></li><li><button class="x3-quiet">Reading list</button></li><li><button class="x3-quiet">Quarterly notes</button></li></ul>
          <section id="preview" aria-label="Preview">Select or create a note to see it here.</section></main>
        <div class="row"><button class="x3-secondary" id="start">Take the tour</button>
          <button class="x3-plain" id="forget">Forget that I saw it</button></div>
      </div>`;
    const {hint} = explain(container);
    container.prepend(hint('Press <b>Take the tour</b>; each step moves on when you do what it says.'));
    const $ = s => container.querySelector(s);
    const pop = $('#fp');
    const pinned = cell(false); // "Pinned only" as a cell: the step over the popover moves on when it turns true
    $('#pinned').addEventListener('change', e => pinned.setValue(e.target.checked), {signal});

    const t = tour(ui, {
      id: 'notes-demo',
      persist: true,
      steps: [
        {id: 'welcome', text: 'A short tour of Notes.'},
        {id: 'new', text: 'Press New note to start one.', target: () => $('#new'), placement: 'bottom-end'},
        {id: 'flow', text: 'Your list is on the left, the open note on the right.',
          holes: [() => $('#list'), () => $('#preview')], target: () => $('#preview'), placement: 'top',
          annotations: [{text: 'New notes open here', target: () => $('#preview'), placement: 'bottom', arrow: true}]},
        {id: 'filter', title: 'Filter', text: 'narrows the list. Press it.', target: () => $('#filter'), placement: 'bottom-end'},
        {id: 'menu', text: 'Tick Pinned only.', target: () => pop.querySelector('form'), placement: 'start',
          before: () => { if (!pop.open) pop.show($('#filter')); }, advance: {when: pinned},
          annotations: [{type: 'ring', target: () => pop.querySelector('#pinned'), padding: 4}], after: () => pop.hide()},
        {id: 'done', text: 'That is it. Replay it from the button below the list.'},
      ],
    });
    const show = () => { $('#forget').disabled = !t.seen; };
    show();
    $('#start').addEventListener('click', async () => { await t.start(); show(); }, {signal});
    $('#forget').addEventListener('click', () => { t.reset(); show(); }, {signal});
    const open = (name, row) => {
      $('#preview').textContent = name;
      for (const b of container.querySelectorAll('#list button')) b.toggleAttribute('aria-current', b === row);
    };
    $('#new').addEventListener('click', () => open('Untitled note', null), {signal});
    $('#list').addEventListener('click', e => { const b = e.target.closest('button'); if (b) open(b.textContent, b); }, {signal});
    signal.addEventListener('abort', () => { t.stop(); pop.hide(); container.replaceChildren(); });
  });
};

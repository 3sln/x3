import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import {install} from '@3sln/ui/palette';

// A notes app whose commands you find in the palette. The app only registers commands; the palette
// lists them grouped, with their shortcuts, and knows how to run each kind: a plain command closes it,
// a toggle stays open, a choice or a range asks for the value in the same field.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {commands, context, keys} = spine(ui), palette = install(ui, {commands});
    const {steps, narrate} = explain(container);
    container.append(steps(
      `Press <kbd>${keys.format('Mod+K')}</kbd> (or click <b>Commands</b>) and type <code>prev</code>. Turn <b>Show previews</b> on: the palette stays open for the next toggle.`,
      `Pick <b>Sort notes</b> or <b>Text size</b>: the palette asks for the value in the same field.`,
      `Click a note, then open the palette: <b>Delete note</b> is listed now, with the reason it applies.`,
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .notes{display:grid;gap:var(--x3-space-2);max-inline-size:30rem}
        .notes header{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-2)}
        .notes ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .notes li{padding:var(--x3-space-1) var(--x3-space-2);border-radius:var(--x3-radius-1);cursor:pointer}
        .notes li[aria-current=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
        .notes small{display:block;color:var(--x3-fg-muted)}
      </style>
      <div class="notes">
        <header><b>Notes</b><button class="x3-secondary" id="open">Commands <kbd>${keys.format('Mod+K')}</kbd></button></header>
        <ul></ul>
      </div>`;
    container.append(app);
    const say = narrate();
    const list = app.querySelector('ul');
    let notes = [{title: 'Groceries', body: 'Eggs, milk, coffee', at: 3}, {title: 'Book club', body: 'Chapter 4 by Thursday', at: 2}, {title: 'Trip ideas', body: 'Lisbon in spring?', at: 1}];
    let selected = null, previews = false, sort = 'newest', size = 14;
    const paint = () => {
      const shown = [...notes].sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : b.at - a.at));
      list.style.fontSize = `${size}px`;
      list.replaceChildren(...shown.map(n => {
        const li = document.createElement('li');
        li.textContent = n.title;
        if (previews) li.append(Object.assign(document.createElement('small'), {textContent: n.body}));
        li.setAttribute('aria-current', String(n === selected));
        li.onclick = () => { selected = n; context.set('notes.selected', true); paint(); };
        return li;
      }));
    };

    context.define('notes.selected', {label: 'A note is selected'});
    const off = commands.register([
      {name: 'notes.new', label: 'New note', icon: 'add', group: 'Notes', keys: ['Alt+N'],
        run: () => { notes.push(selected = {title: 'Untitled note', body: '', at: notes.length + 1}); context.set('notes.selected', true); say('Added a note. A plain command closes the palette first, then runs.'); }},
      {name: 'notes.delete', label: 'Delete note', icon: 'delete', group: 'Notes', when: 'notes.selected',
        run: () => { notes = notes.filter(n => n !== selected); say(`Deleted “${selected.title}”. With nothing selected, Delete note leaves the palette again.`); selected = null; context.set('notes.selected', false); }},
      {name: 'notes.previews', label: 'Show previews', kind: 'toggle', group: 'View', value: () => previews,
        run: on => { previews = on; say(`Previews ${on ? 'on' : 'off'}. A toggle flips in place and the palette stays open.`); }},
      {name: 'notes.sort', label: 'Sort notes', kind: 'choice', group: 'View', value: () => sort,
        options: [{value: 'newest', label: 'Newest first'}, {value: 'title', label: 'By title'}],
        run: v => { sort = v; say('Sorted. A choice asks for its value in the palette’s own field.'); }},
      {name: 'notes.size', label: 'Text size', kind: 'range', group: 'View', min: 12, max: 20, step: 1, bigStep: 4, format: v => `${v}px`, value: () => size,
        run: v => { size = v; say(`Text size ${v}px. A range offers steps up and down, or type a number.`); }},
    ]);
    // Repaint the list after any notes command; the registry repaints the palette rows itself.
    commands.addEventListener('invoke', ({detail}) => { if (detail.name.startsWith('notes.')) paint(); }, {signal});
    app.querySelector('#open').addEventListener('click', () => palette.open(), {signal});
    paint();

    signal.addEventListener('abort', () => { off(); context.set('notes.selected', false); container.replaceChildren(); });
  });
};

import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {install} from '@3sln/ui/command-palette';
import * as km from '@3sln/ui/keymap';
import {cell, derive} from '@3sln/dodo/reactive';

// A notes app whose commands you find in the palette. The app only registers commands; the palette
// lists them grouped, with their shortcuts, and runs them: a plain command closes it and runs; a command
// with params asks for them the way their shape suits (in the field, as steps, or as a form), then runs with the values.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {commands, flags, bindings} = ui, palette = install(ui, {keymap: km.install(ui)});
    const {steps, narrate} = explain(container);
    container.append(steps(
      `Press <kbd>${bindings.format('Mod+K')}</kbd> (or click <b>Commands</b>) and type <code>prev</code>. Pick <b>Show previews</b>: it runs, and its name now reads <b>Hide previews</b>.`,
      `Pick <b>Sort notes</b> or <b>Text size</b>: each asks for its one parameter in the same field, starting from what the list shows now (<kbd>1</kbd> and <kbd>2</kbd> pick a sort order). <kbd>Esc</kbd> closes.`,
      `Pick <b>Go to chapter</b> (a long list: the field searches it) or <b>Rename note</b> (the field is the name).`,
      `Pick <b>Export notes</b>: it asks for two values in turn, and <b>Back</b> or <kbd>Backspace</kbd> returns to the first one. <b>Share note</b> has several kinds of values, so it asks in one form.`,
      `Click a note, then open the palette: <b>Delete note</b> is listed now, with the reason it applies.`,
      `With the mouse on a row, press its keyboard button (or <kbd>${bindings.format('Alt+Enter')}</kbd>): the shortcut editor opens at that command.`,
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
        <header><b>Notes</b><button class="x3-secondary" id="open">Commands <kbd>${bindings.format('Mod+K')}</kbd></button></header>
        <ul></ul>
      </div>`;
    container.append(app);
    const say = narrate();
    const list = app.querySelector('ul');
    let notes = [{title: 'Groceries', body: 'Eggs, milk, coffee', at: 3}, {title: 'Book club', body: 'Chapter 4 by Thursday', at: 2}, {title: 'Trip ideas', body: 'Lisbon in spring?', at: 1}];
    // the app's view state is cells: the commands read them, and the list repaints when one changes
    const selected = cell(null), previews = cell(false), sort = cell('newest'), size = cell(14);
    const paint = () => {
      const shown = [...notes].sort((a, b) => (sort.getValue() === 'title' ? a.title.localeCompare(b.title) : b.at - a.at));
      list.style.fontSize = `${size.getValue()}px`;
      list.replaceChildren(...shown.map(n => {
        const li = document.createElement('li');
        li.textContent = n.title;
        if (previews.getValue()) li.append(Object.assign(document.createElement('small'), {textContent: n.body}));
        li.setAttribute('aria-current', String(n === selected.getValue()));
        li.onclick = () => selected.setValue(n);
        return li;
      }));
    };

    flags.define('notes.selected', {label: 'A note is selected'});
    flags.set('notes.selected', derive([selected], n => !!n)); // the flag follows the selection
    const offPaint = [selected, previews, sort, size].map(c => c.onDirty(paint));
    const off = commands.register([
      {name: 'notes.new', label: 'New note', icon: 'add', group: 'Notes', keys: ['Alt+N'],
        run: () => { const n = {title: 'Untitled note', body: '', at: notes.length + 1}; notes.push(n); selected.setValue(n); say('Added a note. A plain command closes the palette first, then runs.'); }},
      {name: 'notes.delete', label: 'Delete note', icon: 'delete', group: 'Notes', when: flags.cell('notes.selected'),
        run: () => { const n = selected.getValue(); notes = notes.filter(x => x !== n); say(`Deleted “${n.title}”. With nothing selected, Delete note leaves the palette again.`); selected.setValue(null); }},
      {name: 'notes.previews', label: derive([previews], on => (on ? 'Hide previews' : 'Show previews')), group: 'View',
        run: () => { previews.setValue(!previews.getValue()); say(`Previews ${previews.getValue() ? 'on' : 'off'}. The command holds no state: its label follows the app's own cell.`); }},
      {name: 'notes.sort', label: 'Sort notes', group: 'View', params: [{id: 'order', label: 'Order', type: 'choice', default: sort,
        options: [{value: 'newest', label: 'Newest first'}, {value: 'title', label: 'By title'}]}],
        run: ({order}) => { sort.setValue(order); say('Sorted. Its one parameter was asked in the palette’s own field, starting from the current order.'); }},
      {name: 'notes.export', label: 'Export notes', icon: 'download', group: 'Notes', params: [
        {id: 'format', label: 'File format', type: 'choice', options: [{value: 'md', label: 'Markdown'}, {value: 'html', label: 'HTML'}], default: 'md'},
        {id: 'scope', label: 'Which notes', type: 'choice', options: [{value: 'all', label: 'All notes'}, {value: 'sel', label: 'Selected note'}], default: 'all'},
      ], run: v => say(`Exporting ${v.scope === 'all' ? 'all notes' : 'the selected note'} as ${v.format === 'md' ? 'Markdown' : 'HTML'}. Each parameter is its own step in the same field.`)},
      {name: 'notes.chapter', label: 'Go to chapter', group: 'View', params: [{id: 'n', label: 'Chapter', type: 'choice', default: 1,
        options: Array.from({length: 120}, (_, i) => ({value: i + 1, label: `Chapter ${i + 1}`}))}],
        run: ({n}) => say(`Chapter ${n}. More than seven options: the field says what it searches, and the rows load as the list scrolls.`)},
      {name: 'notes.rename', label: 'Rename note', icon: 'edit', group: 'Notes', when: flags.cell('notes.selected'), params: [{id: 'title', label: 'Title', type: 'text', maxLength: 60}],
        run: ({title}) => { const n = selected.getValue(); if (n) n.title = title; paint(); say('Renamed. One text parameter: the palette’s field is the input.'); }},
      {name: 'notes.share', label: 'Share note', icon: 'share', group: 'Notes', params: [
        {id: 'to', label: 'Email', type: 'text'},
        {id: 'days', label: 'Link lasts (days)', type: 'number', min: 1, max: 30, default: 7},
        {id: 'edit', label: 'Can edit', type: 'toggle', default: false, optional: true},
      ], run: v => say(`Shared with ${v.to || 'nobody'} for ${v.days} days${v.edit ? ', with editing' : ''}. Mixed parameters are one form; the optional one waits under More options.`)},
      {name: 'notes.size', label: 'Text size', group: 'View', params: [{id: 'px', label: 'Text size', type: 'range', min: 12, max: 20, step: 1, bigStep: 4, format: v => `${v}px`, default: size}],
        run: ({px}) => { size.setValue(px); say(`Text size ${px}px. A range parameter offers steps up and down, or type a number.`); }},
    ]);
    // Repaint the list after any notes command; the registry repaints the palette rows itself.
    commands.addEventListener('invoke', ({detail}) => { if (detail.name.startsWith('notes.')) paint(); }, {signal});
    app.querySelector('#open').addEventListener('click', () => palette.open(), {signal});
    paint();

    signal.addEventListener('abort', () => { off(); offPaint.forEach(f => f()); flags.set('notes.selected', false); container.replaceChildren(); });
  });
};

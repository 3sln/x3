import {adopt} from './adopt.js';
import {install} from '@3sln/x3/pick';

// A file browser's "Move to…" picker. Two sources fill it: your folders (a local list, instant) and
// shared drives (a server call that answers later). The folder a file is already in is listed but
// disabled, with the reason. Folders you move to are remembered under "Recent".
const FOLDERS = ['Documents', 'Photos', 'Projects', 'Projects/Website', 'Receipts'];
const SHARED = ['Family photos', 'Team projects', 'Tax papers'];

export default driver => {
  const sheet$ = driver.property('Bottom sheet', {type: 'checkbox', defaultValue: false});
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), picker = install(ui);
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .file{display:flex;gap:var(--x3-space-3);align-items:center;flex-wrap:wrap;max-inline-size:30rem}
        .file .name{flex:1 1 10rem} .file small{display:block;color:var(--x3-fg-muted)}
      </style>
      <div class="file"><x3-icon key="file"></x3-icon><span class="name">Budget 2027.xlsx<small></small></span>
        <button class="x3-secondary" id="open">Move to…</button></div>`;
    container.append(app);
    const file = {name: 'Budget 2027.xlsx', folder: 'Documents'};
    const paint = () => { app.querySelector('small').textContent = `In ${file.folder}`; };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const match = (list, text) => list.filter(f => f.toLowerCase().includes(text.toLowerCase()));

    const sources = [
      {id: 'folders', label: 'Your folders', order: 5, run: text => match(FOLDERS, text).map(f => ({
        id: f, title: f, icon: 'folder', disabled: f === file.folder, why: f === file.folder ? 'Already here' : undefined}))},
      {id: 'shared', label: 'Shared drives', order: 3, run: async (text, {signal: stop}) => {
        await sleep(800);
        return stop.aborted ? [] : match(SHARED, text).map(f => ({id: f, title: f, icon: 'cloud', subtitle: 'Shared drive'}));
      }},
    ];
    let pick = null, presentation = 'auto';
    const make = () => picker.create({
      label: `Move “${file.name}” to…`, placeholder: 'Folder name', sources, presentation,
      recents: {key: 'deck-move-to'},
      onAccept: row => {
        file.folder = row.title;
        paint();
        return 'close';
      },
    });
    const sub = sheet$.subscribe(v => { presentation = v ? 'sheet' : 'auto'; pick?.dispose(); pick = null; });
    app.querySelector('#open').addEventListener('click', () => { (pick ??= make()).open(); }, {signal});
    paint();

    signal.addEventListener('abort', () => { sub.unsubscribe(); pick?.dispose(); container.replaceChildren(); });
  });
};

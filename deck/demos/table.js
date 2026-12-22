import {cell, derive} from '@3sln/dodo/reactive';
import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as table from '@3sln/x3/table';
import * as toast from '@3sln/x3/toast';

// An operator console's accounts: 1,000 rows, sorted and paged by <x3-table>. The app owns the rows, the sort and the
// selection as cells; the table dispatches and the app answers. Suspend and Delete work on one row (its menu) or on the
// selection (the bar), and each offers Undo. "Phone width" is the same table in a 390 px column: it lays out as a list.
const PLANS = ['Free', 'Plus', 'Team'], NAMES = ['Ada', 'Ben', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gia', 'Hugo', 'Ines', 'Jun', 'Kai', 'Lena'];
const accounts = Array.from({length: 1000}, (_, i) => {
  const name = `${NAMES[i % 12]} ${String.fromCharCode(65 + (i * 7) % 26)}. ${1000 + i}`, gb = ((i * 37) % 500) / 10;
  return {id: `a${i}`, name, email: `${name.split(' ')[0].toLowerCase()}${i}@example.com`, plan: PLANS[(i * 5) % 3], storage: {text: `${gb} GB`, value: gb},
    status: i % 23 ? 'Active' : {text: 'Suspended', tone: 'warning'}};
});
const COLUMNS = [{id: 'name', label: 'Name', sort: true}, {id: 'plan', label: 'Plan', sort: true}, {id: 'storage', label: 'Storage', sort: 'descending', align: 'end'},
  {id: 'email', label: 'Email'}, {id: 'status', label: 'Status', sort: true, list: 'end'}];
const ACTIONS = [{id: 'open', label: 'Open', icon: 'external'}, {id: 'suspend', label: 'Suspend', bulk: true}, '-', {id: 'delete', label: 'Delete', icon: 'delete', danger: true, bulk: true}];

function mount(container, signal, {narrow}) {
  const ui = adopt(container), toaster = toast.install(ui);
  table.install(ui);
  container.innerHTML = `<style>.col{max-inline-size:${narrow ? '390px' : 'none'};margin-inline:auto}h3{margin:0 0 var(--x3-space-2);font-size:var(--x3-text-md)}</style>
    <div class="col"><h3>Accounts</h3><x3-table label="Accounts" selectable="multi" page-size="25"><p slot="empty">No accounts yet.</p></x3-table></div>`;
  if (!narrow) container.prepend(explain(container).hint('Right-click a row, or press <kbd>Shift+F10</kbd>, for its menu.'));
  const el = container.querySelector('x3-table');
  const data = cell(accounts), sort = cell({column: 'name', direction: 'ascending'}), selection = cell([]);
  Object.assign(el, {columns: COLUMNS, actions: ACTIONS, sort, selection, rows: derive([data, sort], (rows, s) => table.sortRows(rows, s))});

  const on = (type, fn) => el.addEventListener(type, fn, {signal});
  on('x3-sort', e => sort.setValue(e.detail));
  on('x3-selection', e => selection.setValue(e.detail.ids));
  on('x3-open', e => toaster.show(`Opening ${accounts.find(a => a.id === e.detail.id)?.name}`));
  on('x3-action', ({detail: {action, ids}}) => {
    if (action === 'open') return toaster.show(`Opening ${accounts.find(a => a.id === ids[0])?.name}`);
    const before = data.getValue(), picked = selection.getValue(), hit = new Set(ids);
    data.setValue(action === 'delete' ? before.filter(a => !hit.has(a.id)) : before.map(a => (hit.has(a.id) ? {...a, status: {text: 'Suspended', tone: 'warning'}} : a)));
    selection.setValue(picked.filter(id => !hit.has(id)));
    const n = ids.length === 1 ? '1 account' : `${ids.length} accounts`;
    toaster.show(`${action === 'delete' ? 'Deleted' : 'Suspended'} ${n}`, {undo: () => { data.setValue(before); selection.setValue(picked); }});
  });
  signal.addEventListener('abort', () => container.replaceChildren());
}

export default driver => {
  driver.panel('Console', (container, signal) => mount(container, signal, {narrow: false}));
  driver.panel('Phone width', (container, signal) => mount(container, signal, {narrow: true}));
};

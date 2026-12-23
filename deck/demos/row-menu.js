import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {rowMenu} from '@3sln/x3/row-menu';
import {rovingGrid} from '@3sln/x3/roving-grid';
import * as toast from '@3sln/x3/toast';

// A team settings page: 20 members, each row opening the member and carrying a "⋯" menu (also right-click, a long-press
// and Shift+F10). The list is a roving grid, so it is one tab stop and the arrows reach "⋯". "Phone width" is the same
// list in a 390 px column.
const NAMES = ['Ada Lovelace', 'Ben Okri', 'Cleo Hart', 'Dev Patel', 'Esme Ward', 'Finn Byrne', 'Gia Russo', 'Hugo Lind', 'Ines Mora', 'Jun Sato',
  'Kai Berg', 'Lena Vogt', 'Milo Grant', 'Nia Cole', 'Omar Haddad', 'Pia Kern', 'Quinn Doyle', 'Rosa Lima', 'Sami Aalto', 'Tess Quinn'];
const ROLES = ['Admin', 'Member', 'Viewer'];

const CSS = `.team{max-inline-size:var(--w);margin:0 auto;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);overflow:hidden}
.x3-row+.x3-row{border-block-start:1px solid var(--x3-line)}
.x3-row{padding-inline-end:var(--x3-space-1)}
.who{display:flex;flex-direction:column;align-items:flex-start;inline-size:100%;padding:var(--x3-space-2) var(--x3-space-3);border:0;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.who small{color:var(--x3-fg-muted)}.role{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
h3{max-inline-size:var(--w);margin:0 auto var(--x3-space-2);font-size:var(--x3-text-md)}`;

function mount(container, signal, {narrow}) {
  const ui = adopt(container), toaster = toast.install(ui);
  let team = NAMES.map((name, i) => ({id: `m${i}`, name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, role: ROLES[i < 2 ? 0 : i % 4 ? 1 : 2]}));
  container.innerHTML = `<style>${CSS}</style><div style="--w:${narrow ? '390px' : '40rem'}"><h3>Team</h3><div class="team" role="grid" aria-label="Team"></div></div>`;
  if (!narrow) container.prepend(explain(container).hint('Hover a row for <b>⋯</b>, right-click it, or press <kbd>Shift+F10</kbd>. On touch, long-press it.'));
  const list = container.querySelector('.team');
  const grid = rovingGrid(list);
  const set = (next, said, undo) => { const before = team; team = next; render(); toaster.show(said, undo ? {undo: () => { team = before; render(); }} : undefined); };

  function render() {
    list.replaceChildren(...team.map(m => {
      const row = document.createElement('div');
      row.className = 'x3-row';
      row.setAttribute('role', 'row');
      row.dataset.key = m.id;
      row.innerHTML = `<span role="gridcell"><button type="button" class="who"></button></span><span class="role" role="gridcell"></span>
        <span role="gridcell"><button type="button" class="x3-quiet x3-round x3-row-more"><x3-icon key="more"></x3-icon></button></span>`;
      const who = row.querySelector('.who');
      who.append(m.name, Object.assign(document.createElement('small'), {textContent: m.email}));
      who.addEventListener('click', () => toaster.show(`Opening ${m.name}`));
      row.querySelector('.role').textContent = m.role;
      return row;
    }));
    rows.refresh();
    grid.refresh();
  }

  const rows = rowMenu(ui, list, row => {
    const m = team.find(x => x.id === row.dataset.key);
    return [
      {label: 'Message', run: () => toaster.show(`Message to ${m.name}`)},
      {label: 'Change role', items: ROLES.map(r => ({label: r, checked: m.role === r, run: () => set(team.map(x => (x === m ? {...x, role: r} : x)), `${m.name} is now ${r.toLowerCase()}`)}))},
      '-',
      {label: 'Remove from team', description: 'They lose access right away', danger: true, run: () => set(team.filter(x => x !== m), `Removed ${m.name}`, true)},
    ];
  }, {label: row => team.find(x => x.id === row.dataset.key)?.name});
  render();
  signal.addEventListener('abort', () => { rows.dispose(); grid.dispose(); container.replaceChildren(); });
}

export default driver => {
  driver.panel('Desktop', (container, signal) => mount(container, signal, {narrow: false}));
  driver.panel('Phone width', (container, signal) => mount(container, signal, {narrow: true}));
};

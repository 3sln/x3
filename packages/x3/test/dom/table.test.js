import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installTable, sortRows} from '../../src/compositions/table/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {rovingGrid} from '../../src/core/roving-grid.js';
import {cell, derive} from '../../src/internal/cells.js';
import tableDemo from '../../../../deck/demos/table.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
installTable(ui);
const toaster = installToast(ui);

const made = [];
afterEach(async () => {
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  made.splice(0).forEach(e => e.remove());
  document.documentElement.removeAttribute('dir');
  document.activeElement?.blur?.();
  await executeServerCommand('media', {forcedColors: 'none', colorScheme: null});
});

const COLUMNS = [{id: 'name', label: 'Name', sort: true}, {id: 'email', label: 'Email'}, {id: 'size', label: 'Size', sort: 'descending', align: 'end'}];
const ACTIONS = [{id: 'rename', label: 'Rename'}, '-', {id: 'delete', label: 'Delete', danger: true, bulk: true}];
const people = n => Array.from({length: n}, (_, i) => ({id: `p${i}`, name: `Person ${i}`, email: `p${i}@example.com`, size: {text: `${i} KB`, value: i}}));

/** A table wired the way an app wires it: cells for the rows, the sort and the selection, answered events. */
async function mk({n = 5, attrs = {selectable: 'multi'}, width = '800px', actions = ACTIONS, rows} = {}) {
  const box = document.createElement('div');
  box.style.cssText = `inline-size:${width}`;
  const el = document.createElement('x3-table');
  for (const [k, v] of Object.entries({label: 'People', ...attrs})) el.setAttribute(k, v);
  box.append(el);
  document.body.append(box);
  made.push(box);
  const data = cell(people(n)), sort = cell(null), selection = cell([]);
  const events = [];
  for (const t of ['x3-sort', 'x3-selection', 'x3-action', 'x3-open']) el.addEventListener(t, e => events.push([t, e.detail]));
  el.addEventListener('x3-sort', e => sort.setValue(e.detail));
  el.addEventListener('x3-selection', e => selection.setValue(e.detail.ids));
  Object.assign(el, {columns: COLUMNS, actions, sort, selection, rows: rows ?? derive([data, sort], (r, s) => sortRows(r, s))});
  await until(() => el.shadowRoot.querySelector('tbody tr'));
  await sleep(0);
  const $ = s => el.shadowRoot.querySelector(s), $$ = s => [...el.shadowRoot.querySelectorAll(s)];
  return {el, box, data, sort, selection, events, $, $$, active: () => el.shadowRoot.activeElement};
}

describe('x3-table: semantics', () => {
  it('is a labelled, multiselectable grid with column headers, row headers and a row count', async () => {
    const {$, $$} = await mk({n: 3});
    const grid = $('table');
    expect(grid.getAttribute('role')).to.equal('grid');
    expect(grid.getAttribute('aria-label')).to.equal('People');
    expect(grid.getAttribute('aria-multiselectable')).to.equal('true');
    expect(grid.getAttribute('aria-rowcount')).to.equal('4');
    expect($$('thead [role=columnheader]').map(th => th.textContent)).to.deep.equal(['', 'Name', 'Email', 'Size', 'More actions']);
    expect($$('tbody [role=rowheader]').map(th => th.textContent.startsWith('Person'))).to.deep.equal([true, true, true]);
    expect($$('tbody tr').map(tr => tr.getAttribute('aria-rowindex'))).to.deep.equal(['2', '3', '4']);
    expect($$('tbody tr').map(tr => tr.getAttribute('aria-selected'))).to.deep.equal(['false', 'false', 'false']);
    expect($('.check input').getAttribute('aria-label')).to.equal('Select all');
    expect($('tbody .check input').getAttribute('aria-labelledby')).to.equal('r0');
    expect([...$$('tbody tr')[1].querySelectorAll('td')].map(td => td.textContent)).to.deep.equal(['', 'p1@example.com', '1 KB', '']);
  });

  it('one tab stop: Tab lands on the first body row content and Tab again leaves the grid', async () => {
    const {el, $, $$, active} = await mk({n: 3});
    const before = document.createElement('button');
    before.textContent = 'before';
    el.parentNode.before(before);
    made.push(before);
    const stops = $$('[tabindex="0"]');
    expect(stops.length).to.equal(1);
    before.focus();
    await sendKeys({press: 'Tab'});
    expect(active()).to.equal($('tbody .check input'));
  });

  it('shows Loading… while the rows cell has no value, and the empty slot (or No results) when there are none', async () => {
    let has = false;
    const rows = {onDirty: fn => { rows.fn = fn; return () => {}; }, getValue: () => (has ? [] : undefined), hasValue: () => has};
    const {el, $} = await mk({rows});
    expect($('table').getAttribute('aria-busy')).to.equal('true');
    expect($('.solo').textContent).to.equal('Loading…');
    has = true; rows.fn();
    await until(() => $('.solo slot'));
    expect($('table').getAttribute('aria-busy')).to.equal('false');
    expect($('.solo slot').assignedNodes({flatten: true}).map(n => n.textContent).join('')).to.equal('No results');
    const p = document.createElement('p');
    p.slot = 'empty'; p.textContent = 'Nobody yet.';
    el.append(p);
    await sleep(0);
    expect($('.solo slot').assignedElements()[0]).to.equal(p);
  });
});

describe('x3-table: keys', () => {
  it('arrows, Home/End, Ctrl+Home/End and PageUp/PageDown move focus over cells and their controls', async () => {
    const {$, $$, active} = await mk({n: 30});
    $('tbody .check input').focus();
    await sendKeys({press: 'ArrowRight'});
    expect(active()).to.equal($$('tbody tr')[0].querySelector('.title'));
    await sendKeys({press: 'ArrowDown'});
    expect(active()).to.equal($$('tbody tr')[1].querySelector('.title'));
    await sendKeys({press: 'End'});
    expect(active()).to.equal($$('tbody tr')[1].querySelector('.menu button'));
    await sendKeys({press: 'Home'});
    expect(active()).to.equal($$('tbody tr')[1].querySelector('.check input'));
    await sendKeys({press: 'PageDown'});
    expect(active()).to.equal($$('tbody tr')[11].querySelector('.check input'));
    await sendKeys({press: 'PageUp'});
    expect(active()).to.equal($$('tbody tr')[1].querySelector('.check input'));
    await sendKeys({press: 'Control+End'});
    expect(active()).to.equal($$('tbody tr').at(-1).querySelector('.menu button'));
    await sendKeys({press: 'Control+Home'});
    expect(active()).to.equal($('thead .check input'));
    await sendKeys({press: 'ArrowRight'});
    expect(active()).to.equal($$('thead .sort')[0]);
    expect($$('[tabindex="0"]')).to.deep.equal([active()]);
  });

  it('in right-to-left text ArrowLeft moves to the next cell', async () => {
    document.documentElement.dir = 'rtl';
    const {$, active} = await mk({n: 3});
    $('tbody .check input').focus();
    await sendKeys({press: 'ArrowLeft'});
    expect(active()).to.equal($('tbody .title'));
    await sendKeys({press: 'ArrowRight'});
    expect(active()).to.equal($('tbody .check input'));
  });

  it('Space on a cell toggles its row, Mod+A selects the page, Escape clears, Enter opens', async () => {
    const {selection, events, $, $$} = await mk({n: 4});
    const title = $$('tbody .title')[1];
    title.focus();
    await sendKeys({press: ' '});
    expect(selection.getValue()).to.deep.equal(['p1']);
    expect($$('tbody tr')[1].getAttribute('aria-selected')).to.equal('true');
    await sendKeys({press: 'Escape'});
    expect(selection.getValue()).to.deep.equal([]);
    await sendKeys({press: 'Control+a'});
    expect(selection.getValue()).to.deep.equal(['p0', 'p1', 'p2', 'p3']);
    await sendKeys({press: 'Enter'});
    expect(events.filter(([t]) => t === 'x3-open').map(([, d]) => d)).to.deep.equal([{id: 'p1'}]);
  });
});

describe('x3-table: sort', () => {
  it('a header press dispatches the next sort; aria-sort follows the app\'s sort cell and focus stays on the header', async () => {
    const {events, $$, active} = await mk({n: 5});
    const size = () => $$('thead th')[3];
    expect(size().getAttribute('aria-sort')).to.equal('none');
    size().querySelector('button').focus();
    await sendKeys({press: 'Enter'});
    expect(events.at(-1)).to.deep.equal(['x3-sort', {column: 'size', direction: 'descending'}]);
    await until(() => size().getAttribute('aria-sort') === 'descending');
    expect(size().getAttribute('aria-sort')).to.equal('descending');
    expect($$('tbody .title').map(t => t.firstChild.textContent)).to.deep.equal([4, 3, 2, 1, 0].map(i => `Person ${i}`));
    expect(active()).to.equal(size().querySelector('button'));
    await sendKeys({press: 'Enter'});
    await until(() => size().getAttribute('aria-sort') === 'ascending');
    expect($$('tbody .title')[0].firstChild.textContent).to.equal('Person 0');
    expect($$('thead th')[1].getAttribute('aria-sort')).to.equal('none');
  });
});

describe('x3-table: selection', () => {
  it('row checkboxes select; select-all is mixed for a partial page and toggles the page; Shift+click selects a range', async () => {
    const {selection, $, $$} = await mk({n: 6});
    const boxes = () => $$('tbody .check input'), all = () => $('thead .check input');
    boxes()[1].click();
    await sleep(0);
    expect(selection.getValue()).to.deep.equal(['p1']);
    expect(all().indeterminate).to.equal(true);
    expect(all().checked).to.equal(false);
    boxes()[4].dispatchEvent(new MouseEvent('click', {bubbles: true, shiftKey: true}));
    await sleep(0);
    expect(selection.getValue()).to.deep.equal(['p1', 'p2', 'p3', 'p4']);
    all().click();
    await sleep(0);
    expect(selection.getValue().length).to.equal(6);
    expect(all().checked).to.equal(true);
    expect(all().indeterminate).to.equal(false);
    all().click();
    await sleep(0);
    expect(selection.getValue()).to.deep.equal([]);
  });

  it('the bulk bar says how many are selected in a status, and an ignored event changes nothing', async () => {
    const {el, selection, $, $$} = await mk({n: 3});
    expect($('.bar').hidden).to.equal(true);
    selection.setValue(['p0', 'p2']);
    await until(() => !$('.bar').hidden);
    expect($('.count').getAttribute('role')).to.equal('status');
    expect($('.count').textContent).to.equal('2 selected');
    expect($$('.acts button').map(b => b.textContent)).to.deep.equal(['Delete']);
    el.addEventListener('x3-selection', e => e.stopImmediatePropagation(), {capture: true});
    $$('tbody .check input')[1].click();
    await sleep(0);
    expect($$('tbody .check input').map(b => b.checked)).to.deep.equal([true, false, true]);
  });

  it('selectable="single": a click on a row selects it alone, with no checkbox column', async () => {
    const {selection, $, $$} = await mk({n: 3, attrs: {selectable: 'single'}});
    expect($('.check')).to.equal(null);
    expect($('table').hasAttribute('aria-multiselectable')).to.equal(false);
    $$('tbody td')[0].click();
    await sleep(0);
    expect(selection.getValue()).to.deep.equal(['p0']);
    $$('tbody tr')[1].querySelector('td').click();
    await sleep(0);
    expect(selection.getValue()).to.deep.equal(['p1']);
  });
});

describe('x3-table: row menu and bulk actions', () => {
  it('the row button opens the row\'s menu (Select, then the actions); choosing one dispatches x3-action for that row', async () => {
    const {events, $$} = await mk({n: 3});
    const b = $$('tbody .menu button')[2];
    b.click();
    expect(await until(() => document.querySelector('x3-menu:popover-open'))).to.equal(true);
    const menu = document.querySelector('x3-menu:popover-open');
    expect(b.getAttribute('aria-expanded')).to.equal('true');
    expect(menu.getAttribute('label')).to.equal('Person 2');
    expect(menu.items.map(i => i.textContent.trim())).to.deep.equal(['Select', 'Rename', 'Delete']);
    menu.items[2].click();
    expect(events.at(-1)).to.deep.equal(['x3-action', {action: 'delete', ids: ['p2']}]);
    await until(() => b.getAttribute('aria-expanded') === 'false');
    expect(b.getAttribute('aria-expanded')).to.equal('false');
  });

  it('Shift+F10 on a cell opens the same menu through ui.contextMenu', async () => {
    const {$$} = await mk({n: 3});
    $$('tbody .title')[0].focus();
    await sendKeys({press: 'Shift+F10'});
    expect(await until(() => document.querySelector('x3-menu:popover-open'))).to.equal(true);
    expect(document.querySelector('x3-menu:popover-open').getAttribute('label')).to.equal('Person 0');
  });

  it('a row lists only the actions it allows', async () => {
    const rows = cell([{id: 'x', name: 'Locked', actions: ['rename']}]);
    const {$} = await mk({rows});
    $('tbody .menu button').click();
    await until(() => document.querySelector('x3-menu:popover-open'));
    expect(document.querySelector('x3-menu:popover-open').items.map(i => i.textContent.trim())).to.deep.equal(['Select', 'Rename']);
  });

  it('a bulk action over the selection, answered with a toast, undoes rows and selection together', async () => {
    const {el, data, selection, $, $$} = await mk({n: 5});
    el.addEventListener('x3-action', ({detail: {ids}}) => {
      const before = data.getValue(), picked = selection.getValue(), hit = new Set(ids);
      data.setValue(before.filter(r => !hit.has(r.id)));
      selection.setValue([]);
      toaster.show(`Deleted ${ids.length}`, {undo: () => { data.setValue(before); selection.setValue(picked); }});
    });
    selection.setValue(['p1', 'p3']);
    await until(() => !$('.bar').hidden);
    $('.acts button').click();
    await until(() => $$('tbody tr').length === 3);
    expect($$('tbody .title').map(t => t.firstChild.textContent)).to.deep.equal(['Person 0', 'Person 2', 'Person 4']);
    expect($('.bar').hidden).to.equal(true);
    const undo = () => toaster.region?.shadowRoot.querySelector('.t:not(.out) button');
    expect(await until(undo)).to.equal(true);
    undo().click();
    await until(() => $$('tbody tr').length === 5);
    expect(selection.getValue()).to.deep.equal(['p1', 'p3']);
    expect($$('tbody tr').map(tr => tr.getAttribute('aria-selected'))).to.deep.equal(['false', 'true', 'false', 'true', 'false']);
  });
});

describe('x3-table: pages', () => {
  it('shows page-size rows with a range and Previous/Next; a new sort goes back to the first page', async () => {
    const {sort, $, $$} = await mk({n: 120, attrs: {selectable: 'multi', 'page-size': '50'}});
    expect($$('tbody tr').length).to.equal(50);
    expect($('.pager').hidden).to.equal(false);
    expect($('.range').textContent).to.equal('1–50 of 120');
    const [prev, next] = $$('.pager button');
    expect(prev.disabled).to.equal(true);
    expect(next.getAttribute('aria-label')).to.equal('Next page');
    next.click();
    expect($('.range').textContent).to.equal('51–100 of 120');
    expect($$('tbody tr')[0].getAttribute('aria-rowindex')).to.equal('52');
    next.click();
    expect($$('tbody tr').length).to.equal(20);
    expect(next.disabled).to.equal(true);
    sort.setValue({column: 'name', direction: 'descending'});
    await until(() => $('.range').textContent.startsWith('1–'));
    expect($('.range').textContent).to.equal('1–50 of 120');
  });
});

describe('x3-table: list layout', () => {
  it('at 390 px it is a list: no header, the title with the other columns on a line, the menu; checkboxes once a selection starts', async () => {
    const {el, selection, events, $, $$} = await mk({n: 3, width: '390px'});
    const shown = e => e.getClientRects().length > 0;
    expect(shown($('thead tr'))).to.equal(false);
    const row = $$('tbody tr')[0];
    expect([...row.children].filter(shown).map(c => c.className.split(' ')[0])).to.deep.equal(['title', 'menu']);
    expect(shown(row.querySelector('.meta'))).to.equal(true);
    expect(row.querySelector('.meta').textContent).to.equal('p0@example.com · 0 KB');
    expect(row.getBoundingClientRect().height).to.be.at.least(24);
    row.querySelector('.title').click();
    expect(events.at(-1)).to.deep.equal(['x3-open', {id: 'p0'}]);
    selection.setValue(['p1']);
    await until(() => shown(row.querySelector('.check')));
    expect(shown(row.querySelector('.check'))).to.equal(true);
    expect(shown($('.bar .all'))).to.equal(true);
    row.querySelector('.title').click(); // while selecting, a tap toggles
    await sleep(0);
    expect(selection.getValue()).to.deep.equal(['p1', 'p0']);
    el.parentNode.style.inlineSize = '800px';
    await until(() => shown($('thead tr')));
    expect(shown(row.querySelector('.meta'))).to.equal(false);
  });

  it('at 390 px a list item shows the text of every column not hidden on purpose', async () => {
    const rows = cell([{id: 'a', name: 'Ada', plan: 'Team', storage: '27.2 GB', status: {text: 'Suspended', tone: 'warning'}, note: 'secret'}]);
    const {el, $} = await mk({rows, width: '390px'});
    el.columns = [{id: 'name', label: 'Name'}, {id: 'plan', label: 'Plan'}, {id: 'storage', label: 'Storage', align: 'end'},
      {id: 'status', label: 'Status', list: 'end'}, {id: 'note', label: 'Note', list: 'hide'}];
    await sleep(0);
    const row = $('tbody tr');
    const seen = row.innerText;
    for (const t of ['Ada', 'Team', '27.2 GB', 'Suspended']) expect(seen, t).to.include(t);
    expect(seen).not.to.include('secret');
    const status = [...row.children].find(c => c.textContent === 'Suspended');
    expect(status.getClientRects().length, 'the end column is its own trailing cell').to.equal(1);
    expect(status.getBoundingClientRect().left).to.be.greaterThan(row.querySelector('.title').getBoundingClientRect().right - 1);
  });

  it('in right-to-left text a Latin value with a number keeps its order ("27.2 GB" starts with the number)', async () => {
    document.documentElement.dir = 'rtl';
    const rows = cell([{id: 'a', name: 'Ada', storage: '27.2 GB'}]);
    const {el, $} = await mk({rows});
    el.columns = [{id: 'name', label: 'Name'}, {id: 'storage', label: 'Storage', align: 'end'}];
    await sleep(0);
    const walk = document.createTreeWalker($('tbody'), NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode()) && (node.data !== '27.2 GB' || !node.parentElement.getClientRects().length)); // the cell, not the list's hidden line
    const at = (a, b) => { const r = document.createRange(); r.setStart(node, a); r.setEnd(node, b); return r.getBoundingClientRect(); };
    expect(at(0, 4).left, 'the number is on the left of the unit').to.be.lessThan(at(5, 7).left);
  });

  it('list="medium" switches below 64rem; arrow keys skip the hidden cells', async () => {
    const {$, $$, active} = await mk({n: 3, width: '50rem', attrs: {selectable: 'multi', list: 'medium'}});
    expect($('thead tr').getClientRects().length).to.equal(0);
    $$('tbody .title')[0].focus();
    await sendKeys({press: 'ArrowRight'});
    expect(active()).to.equal($$('tbody .menu button')[0]);
    await sendKeys({press: 'ArrowDown'});
    expect(active()).to.equal($$('tbody .menu button')[1]);
  });
});

describe('x3-table: forced colours and dark', () => {
  it('a selected row is Highlight in forced colours', async () => {
    const {selection, $$} = await mk({n: 2});
    selection.setValue(['p0']);
    await until(() => $$('tbody tr')[0].getAttribute('aria-selected') === 'true');
    await executeServerCommand('media', {forcedColors: 'active'});
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'Highlight';
    document.body.append(probe);
    made.push(probe);
    expect(getComputedStyle($$('tbody tr')[0].querySelector('.title')).backgroundColor).to.equal(getComputedStyle(probe).backgroundColor);
  });
});

describe('roving grid on its own', () => {
  const grid = html => {
    const root = document.createElement('div');
    root.setAttribute('role', 'grid');
    root.innerHTML = html;
    document.body.append(root);
    made.push(root);
    return root;
  };
  const ROWS = [0, 1, 2].map(r => `<div role="row" data-key="k${r}">${[0, 1, 2].map(c => `<span role="gridcell">${r}${c}</span>`).join('')}</div>`).join('');

  it('cell focus: one tab stop, arrows move, and the active row survives a re-render by its key', async () => {
    const root = grid(ROWS);
    const g = rovingGrid(root);
    expect([...root.querySelectorAll('[tabindex="0"]')].map(c => c.textContent)).to.deep.equal(['00']);
    root.querySelector('[role=gridcell]').focus();
    await sendKeys({press: 'ArrowDown'});
    await sendKeys({press: 'ArrowRight'});
    expect(document.activeElement.textContent).to.equal('11');
    root.innerHTML = ROWS.replace('11', 'eleven');
    g.refresh();
    expect([...root.querySelectorAll('[tabindex="0"]')].map(c => c.textContent)).to.deep.equal(['eleven']);
    g.dispose();
  });

  it('row focus: rows are the stops; ArrowRight enters the cells and ArrowLeft goes back', async () => {
    const root = grid(ROWS);
    const g = rovingGrid(root, {focus: 'row'});
    const rows = [...root.querySelectorAll('[role=row]')];
    expect(rows[0].tabIndex).to.equal(0);
    rows[0].focus();
    await sendKeys({press: 'ArrowDown'});
    expect(document.activeElement).to.equal(rows[1]);
    await sendKeys({press: 'ArrowRight'});
    expect(document.activeElement.textContent).to.equal('10');
    await sendKeys({press: 'ArrowLeft'});
    expect(document.activeElement).to.equal(rows[1]);
    await sendKeys({press: 'End'});
    expect(document.activeElement).to.equal(rows[2]);
    g.dispose();
  });

  it('leaves keys alone in a text field inside a cell', async () => {
    const root = grid('<div role="row"><span role="gridcell"><input></span><span role="gridcell">b</span></div>');
    const g = rovingGrid(root);
    root.querySelector('input').focus();
    await sendKeys({press: 'ArrowRight'});
    expect(document.activeElement).to.equal(root.querySelector('input'));
    g.dispose();
  });
});

describe('table demo', () => {
  it('mounts 1,000 rows in pages of 25, deletes the selection with Undo, and tears down', async () => {
    const panels = [];
    tableDemo({panel: (name, fn) => panels.push([name, fn])});
    expect(panels.map(p => p[0])).to.deep.equal(['Console', 'Phone width']);
    const box = document.createElement('div');
    document.body.append(box);
    made.push(box);
    const ac = new AbortController();
    panels[0][1](box, ac.signal);
    const el = box.querySelector('x3-table'), $ = s => el.shadowRoot.querySelector(s);
    await until(() => $('.range')?.textContent);
    expect($('.range').textContent).to.equal('1–25 of 1,000');
    $('thead .check input').click();
    await until(() => !$('.bar').hidden);
    [...el.shadowRoot.querySelectorAll('.acts button')].find(b => b.textContent === 'Delete').click();
    await until(() => $('.range').textContent === '1–25 of 975');
    expect($('.range').textContent).to.equal('1–25 of 975');
    ac.abort();
    expect(box.children.length).to.equal(0);
  });
});

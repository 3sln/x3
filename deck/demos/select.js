import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as select from '@3sln/ui/select';

// An "Add a task" form built from <x3ui-select>: a short list (no search), a long list with icons and details (search
// appears), async options, options drawn by the app (colour swatches), and a required field with Reset. The toggle
// flips the whole form to right-to-left.
const YEARS = {JavaScript: 1995, TypeScript: 2012, Python: 1991, Rust: 2010, Go: 2009, Kotlin: 2011, Swift: 2014, Ruby: 1995, Elixir: 2012, Haskell: 1990, OCaml: 1996, Zig: 2016};
const LANGS = Object.entries(YEARS).map(([label, year]) => ({value: label.toLowerCase(), label, icon: 'code', detail: String(year), ...(label === 'Haskell' ? {disabled: true, why: 'Not supported yet'} : {})}));
const COLORS = [['Ink', '#1f2937'], ['Sea', '#0e7490'], ['Moss', '#4d7c0f'], ['Clay', '#b45309'], ['Plum', '#7e22ce']].map(([label, hex]) => ({value: label.toLowerCase(), label, hex}));
const PEOPLE = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Edsger Dijkstra', 'Barbara Liskov', 'Donald Knuth', 'Margaret Hamilton', 'Linus Torvalds', 'Radia Perlman', 'Ken Thompson'];

export default driver => {
  driver.panel('Form', (container, signal) => {
    const ui = adopt(container);
    select.install(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      '<b>Priority</b> has three options: no search field, just <kbd>↑</kbd> <kbd>↓</kbd> and type-ahead. <b>Language</b> has more than eight: a filter appears, matching the name and the year.',
      '<b>Assignee</b> loads from a pretend server as you type. <b>Label colour</b> draws its own rows. Press <kbd>Reset</kbd> after choosing, or submit with <b>Language</b> left empty.',
      'Flip <b>Right to left</b>: the chevron, the check and the list mirror.'));
    const form = document.createElement('form');
    form.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:26rem;--x3-field-inline-size:100%';
    form.innerHTML = `
      <label style="display:grid;gap:4px">Priority
        <x3ui-select name="priority" value="normal"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></x3ui-select></label>
      <label style="display:grid;gap:4px">Language
        <x3ui-select name="language" required placeholder="Choose a language"></x3ui-select></label>
      <label style="display:grid;gap:4px">Assignee
        <x3ui-select name="assignee" placeholder="Search people"></x3ui-select></label>
      <label style="display:grid;gap:4px">Label colour
        <x3ui-select name="colour" value="sea"></x3ui-select></label>
      <div style="display:flex;gap:var(--x3-space-2);align-items:center;flex-wrap:wrap">
        <button type="submit" class="x3-primary">Add task</button><button type="reset" class="x3-secondary">Reset</button>
        <label style="display:flex;gap:var(--x3-space-2);align-items:center;margin-inline-start:auto"><input type="checkbox" id="rtl"> Right to left</label>
      </div>`;
    container.append(form);
    const say = narrate();
    const $ = n => form.querySelector(`[name=${n}]`);
    $('language').options = LANGS;
    $('assignee').options = async (q, {signal}) => {
      await new Promise((ok, no) => { const t = setTimeout(ok, 350); signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, {once: true}); });
      return PEOPLE.filter(p => p.toLowerCase().includes(q.toLowerCase())).slice(0, 6).map(p => ({value: p, label: p, detail: `${p.split(' ')[0].toLowerCase()}@example.com`}));
    };
    const swatch = hex => Object.assign(document.createElement('span'), {style: `display:inline-block;inline-size:1rem;block-size:1rem;border-radius:50%;background:${hex};flex:none`});
    const colour = $('colour');
    colour.options = COLORS;
    colour.renderOption = (o, {selected}) => {
      const row = document.createElement('span');
      row.style.cssText = 'display:flex;align-items:center;gap:var(--x3-space-2);flex:1';
      row.append(swatch(o.hex), Object.assign(document.createElement('span'), {className: 't', textContent: o.label, style: selected ? 'font-weight:600' : ''}));
      return row;
    };
    colour.renderValue = o => { const r = document.createElement('span'); r.style.cssText = 'display:flex;align-items:center;gap:var(--x3-space-2)'; r.append(swatch(o.hex), o.label); return r; };
    for (const s of form.querySelectorAll('x3ui-select')) s.addEventListener('change', () => say(`${s.name} is now ${JSON.stringify(s.value)}; the form would submit ${s.name}=${s.value}.`));
    form.addEventListener('submit', e => {
      e.preventDefault();
      say(`Submitted ${new URLSearchParams([...new FormData(form)].filter(([, v]) => typeof v === 'string')).toString()}`);
    });
    form.addEventListener('invalid', e => say(`${e.target.name} is required: the browser blocks the submit.`), true);
    form.querySelector('#rtl').addEventListener('change', e => { form.dir = e.target.checked ? 'rtl' : 'ltr'; });
    signal.addEventListener('abort', () => form.remove());
  });
};

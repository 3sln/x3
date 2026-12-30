import {deviceFrame, installOnDevice} from './device.js';
import {explain} from './explain.js';
import * as views from '@3sln/x3/views';
import * as zoom from '@3sln/x3/zoom';

// A phone with the three kinds of change: day and week are siblings, an entry's dialog goes deeper to its category and comes back
// with it, and the receipts are pages to swipe through, each of which can be zoomed.
const CSS = `body{margin:0;background:var(--x3-bg);color:var(--x3-fg);font-family:var(--x3-font-ui)}main{padding:var(--x3-space-4);display:grid;gap:var(--x3-space-5)}
h1,h2{margin:0;font-size:var(--x3-text-lg)}.list{list-style:none;margin:0;padding:0}.list button{inline-size:100%;justify-content:space-between}.bar{display:flex;gap:var(--x3-space-2);align-items:center}.bar output{flex:1;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.week{block-size:9rem}x3-zoom{block-size:15rem;background:var(--x3-surface-1);border-radius:var(--x3-radius-card)}.form{display:grid;gap:var(--x3-space-4)}`;
const ENTRIES = {day: [['Coffee', '3.20'], ['Lunch', '11.50']], week: [['Groceries', '64.10'], ['Train', '28.00'], ['Coffee', '9.60'], ['Cinema', '14.00']]};
const receipt = n => `<svg viewBox="0 0 200 300" role="img" aria-label="Receipt ${n}"><rect width="200" height="300" fill="var(--x3-surface-float)"/><g fill="var(--x3-fg)" font-size="11"><text x="20" y="36" font-size="16">Receipt ${n}</text>${['Bread 2.40', 'Milk 1.10', 'Apples 3.05', 'Total 6.55'].map((t, i) => `<text x="20" y="${70 + i * 24}">${t}</text>`).join('')}</g></svg>`;

export default driver => {
  driver.panel('Phone', (container, signal) => {
    const {frame, stage, bar} = deviceFrame(container, signal, {title: 'Views, a navigator and pages to swipe'});
    container.append(explain(container).hint('Open an entry and change its category, or swipe the receipts. A receipt zooms with a double tap.'), bar, stage);
    stage.layout();
    const doc = frame.contentDocument, ui = installOnDevice(doc, {app: 'views-demo'}), v = views.install(ui), z = zoom.install(ui);
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = `<style>${CSS}</style><main><div class="bar"><h1 style="flex:1">Spending</h1><button class="x3-quiet" id="which">Show the week</button></div>
      <x3-views selected="day" id="when">${Object.entries(ENTRIES).map(([k, rows]) => `<ul class="list" slot="${k}">${rows.map(([n, a]) => `<li><button class="x3-quiet" data-entry="${n}"><span>${n}</span><span>${a}</span></button></li>`).join('')}</ul>`).join('')}</x3-views>
      <section style="display:grid;gap:var(--x3-space-2)"><x3-views swipe selected="1" id="pages">${[1, 2, 3].map(n => `<x3-zoom slot="${n}" label="Receipt ${n}">${receipt(n)}</x3-zoom>`).join('')}</x3-views>
      <div class="bar"><button class="x3-quiet x3-round" id="prev" aria-label="Previous receipt"><x3-icon key="back"></x3-icon></button><output>1 of 3</output><button class="x3-quiet x3-round" id="next" aria-label="Next receipt"><x3-icon key="forward"></x3-icon></button></div></section></main>`;
    const $ = s => doc.querySelector(s), when = $('#when'), pages = $('#pages');
    $('#which').addEventListener('click', e => { when.selected = when.selected === 'day' ? 'week' : 'day'; e.target.textContent = when.selected === 'day' ? 'Show the week' : 'Show the day'; });
    const at = () => { $('output').textContent = `${pages.selected} of 3`; $('#prev').disabled = pages.selected === '1'; $('#next').disabled = pages.selected === '3'; for (const x of doc.querySelectorAll('x3-zoom')) if (x.slot !== pages.selected) x.reset(); };
    const turn = by => { pages.selected = String(+pages.selected + by); at(); };
    $('#prev').addEventListener('click', () => turn(-1));
    $('#next').addEventListener('click', () => turn(1));
    pages.addEventListener('x3-select', at);
    at();
    const kinds = {};
    const categories = (el, nav) => {
      el.innerHTML = `<ul class="list">${['Food', 'Travel', 'Home', 'Fun', 'Health', 'Gifts'].map(c => `<li><button class="x3-quiet">${c}</button></li>`).join('')}</ul>`;
      el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) nav.pop(b.textContent); });
    };
    when.addEventListener('click', e => {
      const name = e.target.closest('button')?.dataset.entry;
      if (!name) return;
      v.dialog({title: name, render(el, {close, nav}) {
        el.innerHTML = `<div class="form"><button class="x3-secondary" id="cat"></button><button class="x3-primary" id="done">Done</button></div>`;
        const cat = el.querySelector('#cat'), say = () => { cat.textContent = `Category: ${kinds[name] ?? 'none'}`; };
        say();
        cat.addEventListener('click', async () => { kinds[name] = await nav.push(categories, {title: 'Category'}) ?? kinds[name]; say(); });
        el.querySelector('#done').addEventListener('click', () => close('done'));
      }});
    });
    signal.addEventListener('abort', () => { v.dispose(); z.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};

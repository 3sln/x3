import {adopt} from './adopt.js';
import * as searchUi from '@3sln/ui/search';
import {lexical, hybrid, semantic} from '@3sln/ui/search/engines';

// Search over four sources, each its own section: a catalogue of books (documents the lexical engine
// indexes), a server that is slow, one that is down, and one that hangs ("still searching…", then timed
// out). A switch makes the "embedding model" fail to load, to watch the hybrid engine drop it and still
// finish. The inline field is <x3ui-search>; the button opens the dialog (also Mod+K); ">" lists commands.
export default driver => {
  driver.panel('Search', (container, signal) => {
    const ui = adopt(container), search = searchUi.install(ui);
    container.innerHTML = `
      <div style="display:grid;gap:12px;font-size:var(--x3-text-sm)">
        <x3ui-search commands placeholder="Search books and commands" keys="Mod+Alt+K" style="max-inline-size:36rem"></x3ui-search>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
          <button class="x3-secondary" id="open">Open the dialog</button>
          <label><input type="checkbox" id="broken"> The embedding model fails to load</label></div>
        <p style="margin:0;max-inline-size:36rem">Try <code>coffee</code> (found by meaning when the model loads), <code>fz</code> (fuzzy), <code>cafe</code> (accents), <code>archive</code> (hangs), <code>&gt;</code> (commands). Tab leaves the field.</p>
        <output id="out" style="font-size:13px;color:var(--x3-fg-muted);min-block-size:1.4em" role="status"></output></div>`;
    const out = container.querySelector('#out');
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let broken = false;
    const books = [
      {id: 1, title: 'Café Society', subtitle: 'A novel', keywords: 'coffee'},
      {id: 2, title: 'Fuzzy Logic', subtitle: 'An essay'},
      {id: 3, title: 'Brewing at Home', subtitle: 'A guide', keywords: 'coffee tea'},
      {id: 4, title: 'Zero to One', subtitle: 'Notes'},
    ];
    const vec = t => [/coffee|café|brew|tea/i.test(t) ? 1 : 0, /fuzz|logic/i.test(t) ? 1 : 0, 0.05];
    const embed = async t => { await sleep(60); if (broken) throw new Error('model not loaded'); return vec(t); };
    search.configure({engine: hybrid([lexical(), semantic({embed})])});

    const off = [
      search.provide({id: 'books', label: 'Books', order: 9, documents: () => books, open: d => { out.textContent = `opened ${d.title}`; }}),
      search.provide({id: 'server', label: 'Server', order: 5, slowAfter: 400, minQuery: 2, async *search(q) { yield [{id: 's1', title: `Server hit for “${q}”`}]; await sleep(700); yield [{id: 's2', title: 'A late result, appended below'}]; }}),
      search.provide({id: 'down', label: 'Catalogue', order: 4, minQuery: 2, search: async () => { await sleep(150); throw new Error('503'); }}),
      search.provide({id: 'archive', label: 'Archive', order: 3, timeout: 2500, slowAfter: 700, search: q => (q === 'archive' ? new Promise(() => {}) : [])}),
      ui.commands.register({name: 'demo.search.hello', label: 'Say hello', group: 'Demo', run: () => { out.textContent = 'hello'; }}),
    ];
    container.querySelector('#broken').addEventListener('change', e => { broken = e.target.checked; search.refresh('books'); });
    container.querySelector('#open').addEventListener('click', () => { search.open(); });
    container.addEventListener('x3ui-pick', e => { out.textContent = `picked ${e.detail.row.title}`; });
    signal.addEventListener('abort', () => { off.forEach(f => f()); container.replaceChildren(); });
  });
};

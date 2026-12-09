import {adopt, sessionScope} from './adopt.js';
import {explain} from './explain.js';
import * as appSearch from '@3sln/x3/app-search';

// An audiobook app's header search. Two parts of the app provide results: the library (documents the
// search engine ranks locally) and the store (a server call that answers later, or fails while the
// app works offline). With `commands`, the app's commands are searchable too, and the app's preferences are a
// source of their own: "Work offline" is a preference in the `session` scope (an in-memory store the app's startup
// declares), so search shows it with its switch, and it is forgotten on reload.
const LIBRARY = [
  {id: 'cafe', title: 'Café Society', subtitle: 'Lena Park', keywords: 'coffee novel'},
  {id: 'tides', title: 'The Long Tides', subtitle: 'Owen Hart', keywords: 'sea sailing'},
  {id: 'garden', title: 'A Year in the Garden', subtitle: 'Mira Sol', keywords: 'plants'},
];
const STORE = ['Coffee and Cardamom', 'The Tide Clock', 'Garden of Small Things', 'Night Café'];

export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {commands} = ui, preferences = sessionScope(ui), search = appSearch.install(ui);
    const {hint, narrate} = explain(container);
    container.append(hint('Try <code>cafe</code>, <code>offline</code>, or <code>&gt;</code> for commands.'));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .books{display:grid;gap:var(--x3-space-2);max-inline-size:36rem}
        .books header{display:flex;gap:var(--x3-space-2);align-items:start;flex-wrap:wrap}
        .books x3-app-search{flex:1 1 14rem}
        .books p{margin:0;color:var(--x3-fg-muted)}
      </style>
      <div class="books">
        <header><x3-app-search commands placeholder="Search books, preferences and commands"></x3-app-search>
          <button class="x3-quiet" data-command="books.next">Play the next book</button></header>
        <p id="now">Nothing playing</p>
      </div>`;
    container.append(app);
    const say = narrate();
    const offs = [preferences.define({id: 'books.offline', label: 'Work offline', group: 'Library', icon: 'offline', type: 'toggle', default: false,
      scope: 'session', keywords: ['network', 'connection'], description: 'Only your library answers'})];
    const offline = preferences.cell('books.offline');
    let next = 0;
    const play = title => { app.querySelector('#now').textContent = `Playing: ${title}`; };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const has = (title, q) => title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(q.toLowerCase());

    offs.push(
      search.provide({id: 'library', label: 'Your library', order: 9, documents: () => LIBRARY, open: doc => play(doc.title)}),
      search.provide({id: 'store', label: 'Store', order: 5, minQuery: 2, slowAfter: 1200,
        search: async (text, {signal: stop}) => {
          await sleep(700);
          if (stop.aborted) return [];
          if (offline.getValue()) throw new Error('offline');
          return STORE.filter(t => has(t, text)).map(t => ({id: t, title: t, subtitle: 'In the store'}));
        },
        open: doc => say(`The app would open the store page for “${doc.title}”.`)}),
      commands.register({name: 'books.next', label: 'Play the next book', group: 'Library', icon: 'play',
        run: () => play(LIBRARY[next++ % LIBRARY.length].title)}),
    );
    const unbind = commands.bindAll(app);

    signal.addEventListener('abort', () => { offs.forEach(f => f()); unbind(); container.replaceChildren(); });
  });
};

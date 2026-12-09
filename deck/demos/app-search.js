import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import * as appSearch from '@3sln/ui/app-search';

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
    const ui = adopt(container), {commands, preferences} = commandSystem(ui), search = appSearch.install(ui, {commands});
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Type <code>cafe</code>. Your library answers at once (accents don’t matter); the store’s results arrive a moment later in their own section, and nothing already shown moves.',
      'Type <code>offline</code>: <b>Work offline</b> is a preference, so it shows in its own section with its switch. Turn it on and search <code>cafe</code> again: the store says it is unavailable, while the library still answers.',
      'Type <code>&gt;</code> to search commands only, and pick <b>Play the next book</b>. Pick a book to play it.',
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .books{display:grid;gap:var(--x3-space-2);max-inline-size:36rem}
        .books header{display:flex;gap:var(--x3-space-2);align-items:start;flex-wrap:wrap}
        .books x3ui-app-search{flex:1 1 14rem}
        .books p{margin:0;color:var(--x3-fg-muted)}
      </style>
      <div class="books">
        <header><x3ui-app-search commands placeholder="Search books, preferences and commands"></x3ui-app-search>
          <button class="x3-secondary" data-command="books.next">Play the next book</button></header>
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
      search.provide(preferences.source()),
      search.provide({id: 'library', label: 'Your library', order: 9, documents: () => LIBRARY,
        open: doc => { play(doc.title); say(`“${doc.title}” is in your library, so it plays straight away.`); }}),
      search.provide({id: 'store', label: 'Store', order: 5, minQuery: 2, slowAfter: 1200,
        search: async (text, {signal: stop}) => {
          await sleep(700);
          if (stop.aborted) return [];
          if (offline.getValue()) throw new Error('offline');
          return STORE.filter(t => has(t, text)).map(t => ({id: t, title: t, subtitle: 'In the store'}));
        },
        open: doc => say(`“${doc.title}” is in the store: the app would open its store page.`)}),
      commands.register({name: 'books.next', label: 'Play the next book', group: 'Library', icon: 'play',
        run: () => { const b = LIBRARY[next++ % LIBRARY.length]; play(b.title); say(`A command runs when asked: now playing “${b.title}”.`); }}),
      offline.onDirty(() => say(offline.getValue() ? 'Offline: the store can’t answer now, and the search shows that instead of “No results”.' : 'Back online: the store answers again.')),
    );
    const unbind = commands.bindAll(app);

    signal.addEventListener('abort', () => { offs.forEach(f => f()); unbind(); container.replaceChildren(); });
  });
};

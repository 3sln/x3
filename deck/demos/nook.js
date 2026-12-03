import {install} from '@3sln/ui';
import {explain} from './explain.js';
import {cell, derive} from '@3sln/dodo/reactive';
import {spine} from './spine.js';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import * as km from '@3sln/ui/keymap';

// A small reading app installed the way an app installs the nook: the frame wraps the app, the tab bar's
// last cell is a dock (More is the fallback), the app's commands carry `quick` slots, and the app's own
// CSS hides the tab bar while the nook floats. The reader is a modal with a nook scope. The app is its own page
// (an iframe) with its own app id, so its nook preferences are its own and the card's other nook demos keep theirs.
export default driver => {
  driver.panel('Reading app', (container, signal) => {
    const outer = container.ownerDocument ?? document;
    const page = outer.createElement('iframe');
    page.title = 'A small reading app with the nook';
    page.style.cssText = 'display:block;inline-size:100%;block-size:27rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)';
    const {steps, narrate} = explain(container);
    container.append(page);
    const doc = page.contentDocument;
    doc.documentElement.style.colorScheme = 'light dark';
    const ui = install(doc, {app: 'nook-reading-demo'}), {commands, settings} = spine(ui), toaster = toast.install(ui), keymap = km.install(ui, {commands});
    const n = nook.install(ui, {commands, settings, toast: toaster, keymap});
    container.insertBefore(steps(
      'Type in the search field, then press <b>Use the nook</b>: it takes the place of More in the tab bar, and the field keeps its text.',
      'Click the nook for everything the app can do. Right-click it for the nook\'s own options: set <b>Button</b> to Floating and the tab bar hides.',
      'Press <b>Read</b> on a book: the nook moves into the reader and holds only the reader\'s items.'), page);
    const app = doc.body;
    app.innerHTML = `
      <style>
        html,body{margin:0}body{padding:var(--x3-space-3);background:var(--x3-bg);color:var(--x3-fg);font-size:var(--x3-text-sm)}
        .rd{display:grid;gap:var(--x3-space-3);max-inline-size:34rem;font-size:var(--x3-text-sm)}
        .rd ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .rd li{display:flex;align-items:center;gap:var(--x3-space-2);padding:var(--x3-space-2);border-radius:var(--x3-radius-2);background:var(--x3-surface-2)}
        .rd li span{flex:1}
        .rd.dark li{background:var(--x3-surface-inverse);color:var(--x3-fg-inverse)}
        .tabbar{display:flex;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);overflow:hidden}
        .tabbar > *{flex:1;display:grid;place-items:center;min-block-size:3rem;text-decoration:none;color:inherit}
        .tabbar [aria-current]{color:var(--x3-accent-text);font-weight:600}
        x3ui-nook-frame:state(floating) .tabbar{display:none}
      </style>
      <x3ui-nook-frame app="nook-reading-demo">
        <div class="rd">
          <div style="display:flex;gap:var(--x3-space-2);flex-wrap:wrap">
            <input type="search" placeholder="Search your books" aria-label="Search your books" style="flex:1 1 12rem">
            <button class="x3-secondary" data-command="nook.enabled">Use the nook</button></div>
          <ul aria-label="Books"></ul>
          <nav class="tabbar" aria-label="Sections"><a href="#library" aria-current="page">Library</a><a href="#search">Search</a>
            <x3ui-nook-dock label="More"><a href="#more">More</a></x3ui-nook-dock></nav>
        </div>
        <dialog aria-label="Reader"><div style="display:grid;gap:var(--x3-space-3);max-inline-size:24rem;padding-block-end:4rem">
          <h2 style="margin:0;font-size:var(--x3-text-lg)"></h2>
          <p style="margin:0">It was late when the last train left. The nook moved into this dialog: open it to change the text size or close the reader.</p></div></dialog>
      </x3ui-nook-frame>`;
    // the tabs are this page's own: they mark the current section and never navigate the deck
    app.addEventListener('click', e => {
      const a = e.target.closest?.('.tabbar a');
      if (!a) return;
      e.preventDefault(); // the page is an about:blank frame: a link would navigate it
      for (const t of app.querySelectorAll('.tabbar a')) t === a ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
      if (a.hash === '#search') app.querySelector('input').focus();
    }, {signal});
    const say = narrate();
    const $ = s => doc.querySelector(s), frame = $('x3ui-nook-frame'), reader = $('dialog');
    const books = ['The Long Road', 'Quiet Rivers', 'Paper Moons'];
    const last = cell(books[0]), dark = cell(false), size = cell('M');
    const read = title => { last.setValue(title); $('h2').textContent = title; reader.showModal(); };
    $('ul').append(...books.map(title => {
      const li = doc.createElement('li');
      li.innerHTML = '<span></span><button class="x3-quiet">Read</button>';
      li.firstChild.textContent = title;
      li.lastChild.addEventListener('click', () => read(title), {signal});
      return li;
    }));
    const offs = [commands.register([
      {name: 'shelf.continue', label: derive([last], t => `Continue “${t}”`), icon: 'book', group: 'Reading', quick: 90, run: () => read(last.getValue())},
      {name: 'shelf.dark', kind: 'toggle', label: 'Dark shelf', icon: 'dark', group: 'Reading', quick: 50, value: dark,
        run: v => { dark.setValue(v); $('.rd').classList.toggle('dark', v); }},
      {name: 'shelf.sync', label: 'Sync library', icon: 'refresh', group: 'Reading', quick: 40, disabled: 'You are offline', run() {}},
      {name: 'go.library', label: 'Library', icon: 'library', group: 'Go to', quick: 20, current: true, run() {}},
      {name: 'go.search', label: 'Search', icon: 'search', group: 'Go to', quick: 10, run: () => $('input').focus()},
    ]), commands.bindAll(app)];
    offs.push(n.scope('reader', [
      // a command that runs and closes the menu, so the text it resizes is in view (a switch would keep the menu over it)
      {name: 'reader.size', label: derive([size], v => (v === 'L' ? 'Smaller text' : 'Larger text')), icon: 'heading', quick: 2,
        run: () => { const v = size.getValue() === 'L' ? 'M' : 'L'; size.setValue(v); reader.style.fontSize = v === 'L' ? '1.25rem' : ''; }},
      {name: 'reader.close', label: 'Close the reader', icon: 'close', quick: 1, run: () => reader.close()},
    ], {layer: reader}));
    const state = () => (frame.mode !== 'off' && frame.scoped ? 'scoped' : frame.mode);
    let was = state();
    frame.addEventListener('x3ui-nook-change', () => {
      const now = state(), back = was === 'scoped';
      if (now === was) return;
      was = now;
      if (back) return say('The reader closed and took its scope with it: the nook is back with the app\'s items.');
      say({docked: 'The nook is docked in the tab bar, where More was. Nothing remounted: the search field kept its text.',
        floating: 'Floating: the nook sits in the bottom corner on your side, and the app\'s CSS (:state(floating)) hides its tab bar.',
        off: 'The nook is off: More is back in the tab bar.',
        scoped: 'The reader registered a nook scope for its dialog, so the nook moved inside with only the text size and Close.'}[now]);
    }, {signal});
    // removing an iframe unloads its document without disconnecting its elements: disconnect the app first
    signal.addEventListener('abort', () => { offs.forEach(f => f()); reader.close(); doc.body.replaceChildren(); for (const d of [n, keymap, toaster]) d.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};

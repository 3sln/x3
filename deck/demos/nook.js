import {install} from '@3sln/ui';
import {explain} from './explain.js';
import {cell, derive} from '@3sln/dodo/reactive';
import {spine} from './spine.js';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import * as km from '@3sln/ui/keymap';

// A small reading app installed the way an app installs the nook: the frame wraps the app, the handle tucks into
// a corner over the app's bars (a top app bar and a bottom tab bar), which pad themselves where it sits with the
// frame's `--x3-nook-inset-<spot>` properties. The tab bar's More tab opens the nook's menu from the app's own
// button (`openMenu`). The app's commands carry `quick` slots; the reader is a modal with a nook scope. The app is
// its own page (an iframe) with its own app id, so its nook preferences are its own and the card's other nook demos keep theirs.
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
      'Press <b>Use the nook</b>: a small handle tucks into the bottom corner, over the tab bar. The bar has a little padding there, so nothing in it is covered.',
      'Click the handle for everything the app can do. Right-click it, then choose <b>Move nook</b>: arrow keys pick another spot, Enter places it, and the bars\' padding follows. On a touch screen, hold it, then drag.',
      '<b>More</b> in the tab bar opens the same menu from the app\'s own button. It is the menu, not the nook: it works with the nook off.',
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
        body{padding:0;display:grid;grid-template-rows:auto 1fr auto;block-size:100dvh}
        /* the bars pad themselves where the nook overlays them: one property per spot, 0px unless it sits there */
        .appbar{display:flex;align-items:center;min-block-size:3rem;padding:0 var(--x3-space-3);font-weight:600;border-block-end:1px solid var(--x3-line);
          padding-left:calc(var(--x3-space-3) + var(--x3-nook-inset-top-left,0px));padding-right:calc(var(--x3-space-3) + var(--x3-nook-inset-top-right,0px))}
        .rd{padding:var(--x3-space-3);overflow:auto}
        .tabbar{display:flex;border-block-start:1px solid var(--x3-line);background:var(--x3-surface-1);
          padding-left:var(--x3-nook-inset-bottom-left,0px);padding-right:var(--x3-nook-inset-bottom-right,0px)}
        .tabbar > *{flex:1;display:grid;place-items:center;min-block-size:3rem;padding:0;border:0;background:none;font:inherit;text-decoration:none;color:inherit;cursor:pointer}
        .tabbar [aria-current]{color:var(--x3-accent-text);font-weight:600}
      </style>
      <x3ui-nook-frame app="nook-reading-demo" style="display:contents">
        <div class="appbar">Reading</div>
        <div class="rd">
          <div style="display:flex;gap:var(--x3-space-2);flex-wrap:wrap">
            <input type="search" placeholder="Search your books" aria-label="Search your books" style="flex:1 1 12rem">
            <button class="x3-secondary" data-command="nook.enabled">Use the nook</button></div>
          <ul aria-label="Books"></ul>
        </div>
        <nav class="tabbar" aria-label="Sections"><a href="#library" aria-current="page">Library</a><a href="#search">Search</a>
          <button type="button" id="more" aria-haspopup="dialog">More</button></nav>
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
    // the app's own control opens the nook's menu: the same menu, anchored to it
    $('#more').addEventListener('click', () => n.openMenu({anchor: $('#more')}), {signal});
    const names = {'bottom-right': 'the bottom right corner', 'bottom-left': 'the bottom left corner', 'top-left': 'the top left corner', 'top-right': 'the top right corner',
      'left-center': 'the middle of the left edge', 'right-center': 'the middle of the right edge', 'top-center': 'the middle of the top edge', 'bottom-center': 'the middle of the bottom edge'};
    const state = () => (frame.mode !== 'off' && frame.scoped ? 'scoped' : frame.mode);
    let was = state(), at = frame.position;
    frame.addEventListener('x3ui-nook-change', () => {
      const now = state(), back = was === 'scoped', moved = frame.position !== at;
      at = frame.position;
      if (now === was && moved && now === 'on') return say(`The nook is in ${names[at]}. The bars pad themselves there with --x3-nook-inset-${at}, so nothing in them is covered.`);
      if (now === was) return;
      was = now;
      if (back) return say('The reader closed and took its scope with it: the nook is back with the app\'s items.');
      say({on: `The nook sits in ${names[at]}, over the app's bars. Only a quarter of its circle shows; the bar pads itself so its last tab stays clear.`,
        off: 'The nook is off. More still opens the same menu.',
        scoped: 'The reader registered a nook scope for its dialog, so the nook moved inside with only the text size and Close.'}[now]);
    }, {signal});
    // removing an iframe unloads its document without disconnecting its elements: disconnect the app first
    signal.addEventListener('abort', () => { offs.forEach(f => f()); reader.close(); doc.body.replaceChildren(); for (const d of [n, keymap, toaster]) d.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};

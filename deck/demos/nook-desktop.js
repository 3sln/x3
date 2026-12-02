import {install} from '@3sln/ui';
import * as nook from '@3sln/ui/nook';
import * as km from '@3sln/ui/keymap';
import * as toast from '@3sln/ui/toast';

// A donki-like flashcard page with the nook on, driven from the keyboard. Decks are `go` items with
// `g 1`..`g 3` sequences, deck verbs are quick items, and a study session is a takeover scope whose
// strip IS the grade bar (Alt+1..4 = Again..Easy, dimmed until the answer shows; plain 1..4 work too).
// The note field lives in a shadow root: typing "s" or "?" there types, it never starts a session.
// The page is an iframe: its own window, so its nook, keys and commands are its own (the card's other
// demos have theirs), and the floating handle sits in this page's corner. Click inside it first.
export default driver => {
  driver.panel('Nook on desktop', (container, signal) => {
    const outer = container.ownerDocument ?? document;
    const page = outer.createElement('iframe');
    page.title = 'A donki-like page with the nook';
    page.style.cssText = 'display:block;inline-size:100%;block-size:28rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)';
    container.append(page);
    const doc = page.contentDocument;
    doc.documentElement.style.colorScheme = 'light dark';
    const ui = install(doc), keymap = km.install(ui), toaster = toast.install(ui), n = nook.install(ui, {keymap, toast: toaster});
    doc.body.innerHTML = `
      <style>
        body{margin:0;padding:16px;background:var(--x3-bg);color:var(--x3-fg)}
        .dk{display:grid;gap:12px;font-size:var(--x3-text-sm);max-inline-size:40rem;min-block-size:0}
        .dk .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
        .dk .card{display:grid;place-items:center;gap:6px;min-block-size:7rem;padding:12px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);font-size:1.4rem}
        .dk .card small{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .dk kbd{font:var(--x3-text-xs) var(--x3-font-mono,ui-monospace,monospace)}
      </style>
      <x3ui-nook-frame app="nook-desktop-demo" default="on">
        <div class="dk">
          <p style="margin:0"><b>Hold <kbd class="alt"></kbd></b> for half a second: the quick items appear by the nook, numbered left to right,
            and <kbd class="alt1"></kbd> runs the first. <kbd class="altm"></kbd> opens everything, <kbd class="altc"></kbd> the nook's own
            options, <kbd>?</kbd> the shortcuts (remap them there), <kbd>g</kbd> then wait shows where <kbd>g</kbd> can take you.
            Tab to the nook button: digits pick, <kbd>↑</kbd> opens the menu.</p>
          <div class="row" id="decks" role="group" aria-label="Decks"></div>
          <div class="card" id="card" aria-live="polite"></div>
          <div class="row"><span id="note-host" style="flex:1 1 16rem;min-inline-size:0"></span><output id="out" style="font-size:var(--x3-text-xs);color:var(--x3-fg-muted)"></output></div>
        </div>
      </x3ui-nook-frame>`;
    const $ = s => doc.querySelector(s);
    const fmt = k => ui.keys.format(k);
    for (const [cls, k] of [['.alt', 'Alt'], ['.alt1', 'Alt+1'], ['.altm', 'Alt+M'], ['.altc', 'Alt+,']]) $(cls).textContent = k === 'Alt' ? (ui.keys.isMac ? '⌥' : 'Alt') : fmt(k);
    const say = t => { $('#out').textContent = t; };

    const decks = [
      {id: 'verbs', name: 'Spanish verbs', cards: [['comer', 'to eat'], ['vivir', 'to live'], ['hablar', 'to speak']]},
      {id: 'kanji', name: 'Kanji N5', cards: [['食べる', 'taberu: to eat'], ['水', 'mizu: water']]},
      {id: 'anatomy', name: 'Anatomy', cards: [['femur', 'thigh bone'], ['ulna', 'forearm bone']]},
    ];
    let deck = decks[0], i = 0, revealed = false, done = [], session = null;
    const paint = () => {
      for (const b of $('#decks').children) b.setAttribute('aria-pressed', String(b.dataset.id === deck.id));
      const [front, back] = deck.cards[i % deck.cards.length];
      $('#card').innerHTML = session ? `<span></span><small></small>` : `<span></span><small>Press S (or Alt+1) to study</small>`;
      $('#card span').textContent = session ? front : deck.name;
      if (session) $('#card small').textContent = revealed ? back : 'Space shows the answer';
      ui.commands.changed();
    };
    $('#decks').append(...decks.map(d => {
      const b = doc.createElement('button');
      b.className = 'x3-secondary';
      b.dataset.id = d.id;
      b.textContent = d.name;
      b.addEventListener('click', () => { deck = d; paint(); }, {signal});
      return b;
    }));

    // the note field: a shadow-DOM textarea (donki renders everything in shadow roots)
    const note = $('#note-host').attachShadow({mode: 'open'});
    note.adoptedStyleSheets = [ui.css.norm, ui.css.base]; // a shadow root does not inherit the document's sheets
    note.innerHTML = '<textarea rows="1" placeholder="A note: typing here never fires single-key shortcuts" style="display:block;inline-size:100%;resize:vertical"></textarea>';

    const grade = g => () => { done.push([deck.id, i, g]); say(`graded ${g}`); revealed = false; i++; paint(); };
    function study() {
      if (session) return;
      i = 0; revealed = false;
      const GRADES = [['again', 'Again', 'replay'], ['hard', 'Hard', 'flag'], ['good', 'Good', 'success'], ['easy', 'Easy', 'star']];
      session = n.scope('study', [
        {name: 'study.reveal', label: 'Show answer', icon: 'show', group: 'Study', keys: ['Space'], disabled: () => (revealed ? 'already shown' : false),
          run: () => { revealed = true; paint(); }},
        ...GRADES.map(([id, label, icon], n) => ({name: `study.${id}`, label, icon, group: 'Study', quick: 104 - n, keys: [`${n + 1}`],
          disabled: () => (revealed ? false : 'after Show answer'), run: grade(id)})),
        {name: 'study.undo', label: 'Undo last grade', icon: 'undo', group: 'Study', keys: ['Mod+Z'], disabled: () => (done.length ? false : 'nothing to undo'),
          run: () => { done.pop(); i = Math.max(0, i - 1); revealed = false; say('undone'); paint(); }},
        {name: 'study.end', label: 'End session', icon: 'stop', group: 'Study', keys: ['E'], run: () => { session?.(); session = null; say('session ended'); paint(); }},
      ], {takeover: true});
      say(`studying ${deck.name}`);
      paint();
    }

    const offs = [ui.commands.register([
      {name: 'deck.study', label: 'Study now', icon: 'study', group: 'Deck', quick: 90, keys: ['S'], disabled: () => (session ? 'already studying' : false), run: study},
      {name: 'deck.add', label: 'Add card', icon: 'edit', group: 'Deck', quick: 85, keys: ['C C'], run: () => { note.querySelector('textarea').focus(); say('add a card'); }},
      {name: 'deck.export', label: 'Export deck', icon: 'download', group: 'Deck', quick: 50, run: () => say(`exported ${deck.name}`)},
      {name: 'go.decks', label: 'All decks', icon: 'layers', group: 'Go to', keys: ['G D'], run: () => { $('#decks button')?.focus(); say('decks'); }},
      ...decks.map((d, n) => ({name: `go.deck.${d.id}`, label: d.name, icon: 'book', group: 'Go to', keys: [`G ${n + 1}`],
        current: () => deck === d, run: () => { deck = d; paint(); say(`went to ${d.name}`); }})),
    ])];
    paint();
    // removing an iframe unloads its document without disconnecting its elements: disconnect the app first
    signal.addEventListener('abort', () => { session?.(); offs.forEach(f => f()); doc.body.replaceChildren(); for (const d of [n, keymap, toaster]) d.dispose(); ui.dispose(); page.remove(); });
  });
};

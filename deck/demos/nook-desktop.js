import {install} from '@3sln/ui';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import {cell, derive} from '@3sln/dodo/reactive';
import * as nook from '@3sln/ui/nook';
import * as km from '@3sln/ui/keymap';
import * as toast from '@3sln/ui/toast';
import * as appSearch from '@3sln/ui/app-search';
import {tutorial} from '@3sln/ui/nook/tutorial';

// A flashcard app driven from the keyboard, with the nook tucked into the corner over its status bar (the bar pads its end). Decks are `g 1`..`g 3`, deck verbs
// are quick items, and a study session is a takeover scope whose strip is the grade bar. The app is its
// own page (an iframe) so its nook, keys and commands don't meet the card's other nook demos.
export default driver => {
  driver.panel('Nook on desktop', (container, signal) => {
    const outer = container.ownerDocument ?? document;
    const page = outer.createElement('iframe');
    page.title = 'A flashcard app with the nook';
    // The app is a desktop window: 704 px wide (the nook's desktop presentations need 40rem), scaled down to a narrower pane
    const W = 704, H = 416, wrap = outer.createElement('div');
    wrap.style.cssText = 'position:relative';
    page.style.cssText = `display:block;position:absolute;inset:0 auto auto 0;box-sizing:border-box;inline-size:${W}px;block-size:${H}px;transform-origin:0 0;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)`;
    wrap.append(page);
    const {steps, narrate} = explain(container);
    container.append(wrap);
    const host = container.host ?? container, fit = () => {
      const k = Math.min(1, ((host.clientWidth || W) - 2) / W);
      page.style.transform = k < 1 ? `scale(${k})` : '';
      wrap.style.inlineSize = `${W * k}px`;
      wrap.style.blockSize = `${H * k}px`;
    };
    const ro = new outer.defaultView.ResizeObserver(fit);
    ro.observe(host);
    fit();
    const doc = page.contentDocument;
    doc.documentElement.style.colorScheme = 'light dark';
    const ui = install(doc, {app: 'nook-desktop-demo'}), {commands, bindings, settings} = commandSystem(ui), keymap = km.install(ui, {commands}), toaster = toast.install(ui), search = appSearch.install(ui, {commands}), n = nook.install(ui, {commands, settings, keymap, toast: toaster, search, tutorial: tutorial({
      steps: [{id: 'study', target: {command: 'deck.study'}, title: 'Study starts here', body: 'Pick a deck, then Study now. The quick items become the grading bar.'}], // the app's own step
    })});
    const replay = Object.assign(outer.createElement('button'), {type: 'button', className: 'x3-secondary', textContent: 'Replay tour'});
    replay.addEventListener('click', () => n.frame.tour(), {signal});
    container.append(replay);
    const k = c => `<kbd>${bindings.format(c)}</kbd>`, alt = `<kbd>${bindings.isMac ? '⌥' : 'Alt'}</kbd>`;
    container.insertBefore(steps(
      `Click the nook, the quarter circle in the bottom right corner over the status bar: everything the app can do, with the quick items in the top row. Or click inside the app, then hold ${alt} for half a second: the quick items appear by the nook, numbered. Press <kbd>1</kbd> while holding to study.`,
      `In the session, <b>Show answer</b> (or ${k('Space')}) shows the answer and the quick items (or ${k('Alt+1')} … ${k('Alt+4')}) grade it.`,
      `Press <kbd>g</kbd> and wait: the keys that can follow appear by the nook. Press <kbd>2</kbd> to go to Kanji.`,
      'Open the menu and type <kbd>size</kbd>: the app\'s settings answer next to its commands, and <b>Card size</b> changes right in its row.',
      'Press <kbd>?</kbd> for the shortcuts, pick <b>Study now</b> and record a new key. It works at once, and the app remembers it.',
      'Right-click the nook and choose <b>Move nook</b>: arrow keys pick a spot, <kbd>Enter</kbd> places it. The status bar pads itself to match.'), wrap);
    const say = narrate();
    doc.body.innerHTML = `
      <style>
        html,body{block-size:100%;margin:0}
        body{background:var(--x3-bg);color:var(--x3-fg);font-size:var(--x3-text-sm)}
        x3ui-nook-frame{display:block;block-size:100%}
        .dk{display:grid;grid-template-rows:auto 1fr auto;gap:12px;block-size:100%;box-sizing:border-box;padding:calc(16px + var(--x3-nook-inset-top-center,0px)) calc(16px + var(--x3-nook-inset-right-center,0px)) 0 calc(16px + var(--x3-nook-inset-left-center,0px))}
        .dk .row{display:flex;gap:8px;flex-wrap:wrap;padding-left:var(--x3-nook-inset-top-left,0px);padding-right:var(--x3-nook-inset-top-right,0px)}
        .dk .card{display:grid;place-content:center;text-align:center;gap:6px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);font-size:1.4rem}
        .dk .card small{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .dk .card button{justify-self:center}
        .dk footer{display:flex;align-items:center;justify-content:space-between;border-block-start:1px solid var(--x3-line);min-block-size:3rem;color:var(--x3-fg-muted);
          padding-left:var(--x3-nook-inset-bottom-left,0px);padding-right:var(--x3-nook-inset-bottom-right,0px);padding-bottom:var(--x3-nook-inset-bottom-center,0px)}
      </style>
      <x3ui-nook-frame app="nook-desktop-demo" default="on">
        <div class="dk">
          <div class="row" id="decks" role="group" aria-label="Decks"></div>
          <div class="card" aria-live="polite"><span></span><small></small><button type="button" class="x3-primary" id="reveal" hidden>Show answer</button></div>
          <footer><span id="status"></span></footer>
        </div>
      </x3ui-nook-frame>`;
    const $ = s => doc.querySelector(s), f = $('x3ui-nook-frame');
    const decks = [
      {id: 'verbs', name: 'Spanish verbs', cards: [['comer', 'to eat'], ['vivir', 'to live'], ['hablar', 'to speak']]},
      {id: 'kanji', name: 'Kanji N5', cards: [['食べる', 'taberu: to eat'], ['水', 'mizu: water']]},
      {id: 'anatomy', name: 'Anatomy', cards: [['femur', 'thigh bone'], ['ulna', 'forearm bone']]},
    ];
    let deck = decks[0], i = 0, revealed = false, session = null;
    // what the commands read: a cell the study screen updates whenever it repaints
    const st = cell({deck, revealed, studying: false}), when = fn => derive([st], fn);
    const paint = () => {
      for (const b of $('#decks').children) b.setAttribute('aria-pressed', String(b.dataset.id === deck.id));
      const [front, back] = deck.cards[i % deck.cards.length];
      $('.card span').textContent = session ? front : deck.name;
      $('.card small').textContent = !session ? `${deck.cards.length} cards` : revealed ? back : `Card ${i + 1} of ${deck.cards.length}`;
      $('#status').textContent = session ? `Studying ${deck.name}` : 'Ready';
      $('#reveal').hidden = !session || revealed;
      st.setValue({deck, revealed, studying: !!session});
    };
    const reveal = () => { revealed = true; paint(); };
    $('#reveal').addEventListener('click', reveal);
    const goTo = d => { deck = d; i = 0; paint(); };
    $('#decks').append(...decks.map(d => {
      const b = Object.assign(doc.createElement('button'), {className: 'x3-secondary', textContent: d.name, onclick: () => goTo(d)});
      b.dataset.id = d.id;
      return b;
    }));
    const end = () => { session?.(); session = null; paint(); say('Session over: the quick strip has the deck\'s items again.'); };
    function study() {
      i = 0; revealed = false;
      const grade = g => () => { revealed = false; if (++i >= Math.min(deck.cards.length, settings.cell('cards.limit').getValue())) end(); else paint(); };
      session = n.scope('study', [
        {name: 'study.reveal', label: 'Show answer', icon: 'show', group: 'Study', keys: ['Space'], disabled: when(s => s.revealed && 'Already shown'), run: reveal},
        ...['Again', 'Hard', 'Good', 'Easy'].map((label, j) => ({name: `study.${label.toLowerCase()}`, label, icon: ['replay', 'flag', 'success', 'star'][j], group: 'Study',
          quick: 104 - j, keys: [`${j + 1}`], disabled: when(s => !s.revealed && 'Show the answer first'), run: grade(label)})),
        {name: 'study.end', label: 'End session', icon: 'stop', group: 'Study', keys: ['E'], run: end},
      ], {takeover: true});
      paint();
      say('A study session took over the quick strip: Alt+1 … Alt+4 now grade the card, dimmed until the answer shows. E ends it.');
    }
    const offs = [commands.register([
      {name: 'deck.study', label: 'Study now', icon: 'study', group: 'Deck', quick: 90, keys: ['S'], disabled: when(s => s.studying && 'Already studying'), run: study},
      {name: 'deck.add', label: 'Add card', icon: 'add', group: 'Deck', quick: 85, keys: ['C C'], run: () => say('Add card ran from c c: by convention c starts something new, g goes somewhere.')},
      {name: 'deck.shuffle', label: 'Shuffle', icon: 'refresh', group: 'Deck', quick: 50, run: () => { deck.cards.reverse(); paint(); }},
      ...decks.map((d, j) => ({name: `go.deck.${d.id}`, label: d.name, icon: 'book', group: 'Go to', keys: [`G ${j + 1}`], current: when(s => s.deck === d), run: () => goTo(d)})),
    ])];
    const on = (t, type, fn) => { t.addEventListener(type, fn); offs.push(() => t.removeEventListener(type, fn)); };
    on(f, 'x3ui-nook-open', e => e.detail.view === 'quick' && say('Holding Alt shows the quick items, numbered from the left like your digit row. Press a digit while holding, or Alt+digit any time.'));
    on(keymap, 'sequence', e => e.detail?.candidates && say(`${e.detail.prefix} is waiting for the next key, with no time limit; Escape cancels. The hints beside the nook list what can follow.`));
    on(keymap, 'change', () => doc.querySelector('x3ui-keymap-editor') && say('Your new shortcut works now, shows in every hint, and is saved for this app.')); // only while the editor is open: loading saved keys says nothing
    // the app's settings: the menu's search finds them and changes them in place (type "card size" or "count")
    offs.push(settings.define([
      {id: 'cards.size', label: 'Card size', group: 'Cards', type: 'choice', default: 'm', keywords: ['font', 'text'], options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}], command: false},
      {id: 'cards.count', label: 'Show card count', group: 'Cards', type: 'toggle', default: true, command: false},
      {id: 'cards.limit', label: 'Cards per session', group: 'Cards', type: 'range', min: 1, max: 3, step: 1, default: 3, command: false},
    ]), search.provide(settings.source()));
    const look = () => { $('.card').style.fontSize = {s: '1rem', m: '', l: '1.9rem'}[settings.cell('cards.size').getValue()]; $('.card small').hidden = !settings.cell('cards.count').getValue(); };
    for (const id of ['cards.size', 'cards.count']) offs.push(settings.cell(id).onDirty(look));
    look();
    paint();
    // removing an iframe unloads its document without disconnecting its elements: disconnect the app first
    signal.addEventListener('abort', () => { ro.disconnect(); session?.(); offs.forEach(o => o()); doc.body.replaceChildren(); for (const d of [n, keymap, toaster]) d.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};

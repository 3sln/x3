import {install} from '@3sln/x3';
import {explain} from './explain.js';
import {cell, derive} from '@3sln/dodo/reactive';
import * as nook from '@3sln/x3/nook';
import * as km from '@3sln/x3/keymap';
import * as toast from '@3sln/x3/toast';
import * as appSearch from '@3sln/x3/app-search';
import {tutorial} from '@3sln/x3/nook/tutorial';

// A flashcard app driven from the keyboard, with the nook over its status bar. Decks are `g 1`..`g 3`, deck verbs are quick
// items, and a study session is a takeover scope whose quick items grade the card. The app is its own page (an iframe), so
// its nook, keys and commands don't meet the card's other nook demos.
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
    const {hint} = explain(container);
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
    const ui = install(doc, {dev: true, app: 'nook-desktop-demo'}), {commands, bindings, prefs: preferences} = ui, keymap = km.install(ui), toaster = toast.install(ui), search = appSearch.install(ui), n = nook.install(ui, {keymap, toast: toaster, search, tutorial: tutorial({
      steps: [{id: 'study', target: {command: 'deck.study'}, text: 'Pick a deck, then Study now: the quick items become the grading bar.'}], // the app's own step
    })});
    const alt = bindings.isMac ? '⌥' : 'Alt';
    container.insertBefore(hint(`Click inside the app, then click the dot at the bottom right or hold <kbd>${alt}</kbd>. Right-click the dot for the nook's options.`), wrap);
    doc.body.innerHTML = `
      <style>
        html,body{block-size:100%;margin:0}
        body{background:var(--x3-bg);color:var(--x3-fg);font-size:var(--x3-text-sm)}
        x3-nook-frame{display:block;block-size:100%}
        .dk{display:grid;grid-template-rows:auto 1fr auto;gap:12px;block-size:100%;box-sizing:border-box;padding:calc(16px + var(--x3-inset-top)) calc(16px + var(--x3-inset-right)) 0 calc(16px + var(--x3-inset-left))}
        .dk .row{display:flex;gap:8px;flex-wrap:wrap}
        .dk .card{display:grid;place-content:center;text-align:center;gap:6px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);font-size:1.4rem}
        .dk .card small{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .dk .card button{justify-self:center}
        .dk footer{display:flex;align-items:center;padding-block-end:var(--x3-inset-bottom);justify-content:space-between;border-block-start:1px solid var(--x3-line);min-block-size:3rem;color:var(--x3-fg-muted)}
      </style>
      <x3-nook-frame app="nook-desktop-demo" default="on">
        <div class="dk">
          <div class="row" id="decks" role="group" aria-label="Decks"></div>
          <div class="card" aria-live="polite"><span></span><small></small><button type="button" class="x3-primary" id="reveal" hidden>Show answer</button></div>
          <footer><span id="status"></span></footer>
        </div>
      </x3-nook-frame>`;
    const $ = s => doc.querySelector(s), f = $('x3-nook-frame');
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
    const end = () => { session?.(); session = null; paint(); };
    function study() {
      i = 0; revealed = false;
      const grade = g => () => { revealed = false; if (++i >= Math.min(deck.cards.length, preferences.cell('cards.limit').getValue())) end(); else paint(); };
      session = n.scope('study', [
        {name: 'study.reveal', label: 'Show answer', icon: 'show', group: 'Study', keys: ['Space'], disabled: when(s => s.revealed && 'Already shown'), run: reveal},
        ...['Again', 'Hard', 'Good', 'Easy'].map((label, j) => ({name: `study.${label.toLowerCase()}`, label, icon: ['replay', 'flag', 'success', 'star'][j], group: 'Study',
          quick: 104 - j, keys: [`${j + 1}`], disabled: when(s => !s.revealed && 'Show the answer first'), run: grade(label)})),
        {name: 'study.end', label: 'End session', icon: 'stop', group: 'Study', keys: ['E'], run: end},
      ], {takeover: true});
      paint();
    }
    const offs = [commands.register([
      {name: 'deck.study', label: 'Study now', icon: 'study', group: 'Deck', quick: 90, keys: ['S'], disabled: when(s => s.studying && 'Already studying'), run: study},
      {name: 'deck.add', label: 'Add card', icon: 'add', group: 'Deck', quick: 85, keys: ['C C'], run: () => { deck.cards.push(['nuevo', 'new']); paint(); }},
      {name: 'deck.shuffle', label: 'Shuffle', icon: 'refresh', group: 'Deck', quick: 50, run: () => { deck.cards.reverse(); paint(); }},
      ...decks.map((d, j) => ({name: `go.deck.${d.id}`, label: d.name, icon: 'book', group: 'Go to', keys: [`G ${j + 1}`], current: when(s => s.deck === d), run: () => goTo(d)})),
    ])];
    // the app's preferences: the menu's search finds them and changes them in place (type "card size" or "count")
    offs.push(preferences.define([
      {id: 'cards.size', label: 'Card size', group: 'Cards', type: 'choice', default: 'm', keywords: ['font', 'text'], options: [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
      {id: 'cards.count', label: 'Show card count', group: 'Cards', type: 'toggle', default: true},
      {id: 'cards.limit', label: 'Cards per session', group: 'Cards', type: 'range', min: 1, max: 3, step: 1, default: 3},
    ]));
    const look = () => { $('.card').style.fontSize = {s: '1rem', m: '', l: '1.9rem'}[preferences.cell('cards.size').getValue()]; $('.card small').hidden = !preferences.cell('cards.count').getValue(); };
    for (const id of ['cards.size', 'cards.count']) offs.push(preferences.cell(id).onDirty(look));
    look();
    paint();
    // removing an iframe unloads its document without disconnecting its elements: disconnect the app first
    signal.addEventListener('abort', () => { ro.disconnect(); session?.(); offs.forEach(o => o()); doc.body.replaceChildren(); for (const d of [n, keymap, toaster]) d.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};

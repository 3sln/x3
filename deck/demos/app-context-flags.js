import {adopt} from './adopt.js';
import {commandSystem} from './command-system.js';
import {explain} from './explain.js';
import {not, holds, compare, chips} from '@3sln/ui/app-context-flags';

// A vocabulary study screen where Space means three things: show the answer (while it is hidden),
// play the pronunciation (while the player is on screen) and move down the word list (while it has
// focus). Each binding's `when` is a UI flag cell; the most specific live one wins. A Space badge marks the winner.
const WORDS = [['la manzana', 'the apple'], ['el pan', 'the bread'], ['la leche', 'the milk']];
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {bindings: kb, flags} = commandSystem(ui);
    const {steps, narrate} = explain(container);
    const space = `<kbd>${kb.format('Space')}</kbd>`;
    container.append(steps(
      `The ${space} badge marks what Space does right now. Press it: the answer shows. Press it again: now it plays the pronunciation.`,
      `Close <b>Pronunciation</b> and press ${space}: with the player off screen, nothing else wants it.`,
      `Click the word list, then press ${space}: it moves down the rows, because focus beats everything else.`,
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .study{display:grid;gap:var(--x3-space-3);max-inline-size:30rem}
        .study .card{padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);display:grid;gap:var(--x3-space-2)}
        .study .word{font-size:var(--x3-text-lg);font-weight:600}
        .study [hidden]{display:none}
        .study table{border-collapse:collapse;inline-size:100%;font-size:var(--x3-text-sm)}
        .study table:focus-visible{outline:2px solid var(--x3-focus)}
        .study td{padding:var(--x3-space-1) var(--x3-space-2)}
        .study tr[aria-current=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
        .study caption kbd{margin-inline-start:var(--x3-space-2)}
      </style>
      <div class="study">
        <div class="card"><div class="word"></div><div class="answer" hidden></div>
          <div><button class="x3-primary" id="reveal">Show answer</button> <button class="x3-secondary" id="next">Next card</button></div></div>
        <details open><summary>Pronunciation</summary><p id="player"><button class="x3-secondary" id="play"><span>Play</span></button></p></details>
        <table tabindex="0" aria-label="Word list"><caption style="text-align:start">Word list</caption><tbody></tbody></table>
      </div>`;
    container.append(app);
    const say = narrate();
    const $ = s => app.querySelector(s);
    let card = 0, row = 0;
    const paint = () => {
      $('.word').textContent = WORDS[card][0];
      $('.answer').textContent = WORDS[card][1];
      $('.answer').hidden = !flags.has('card.revealed');
      $('tbody').innerHTML = WORDS.map(([w, a], i) => `<tr aria-current="${i === row}"><td>${w}</td><td>${a}</td></tr>`).join('');
    };
    // Study buttons don't take focus, so Space keeps going to the shortcuts, as in a study app.
    for (const b of app.querySelectorAll('button')) b.addEventListener('mousedown', e => e.preventDefault(), {signal});

    flags.define('card.revealed', {label: 'Answer is shown', not: 'Answer is hidden'});
    const offs = [
      flags.track($('table'), 'words', {labels: {focused: 'Word list has focus'}}),
      flags.track($('#player'), 'player', {focus: false, visible: true, labels: {visible: 'Player is on screen'}}),
    ];
    const reveal = () => { flags.set('card.revealed', true); paint(); };
    const play = () => { $('#play span').textContent = 'Playing…'; setTimeout(() => { $('#play span').textContent = 'Play'; }, 900); };
    const bindings = [
      {id: 'study.reveal', label: 'Show answer', when: not(flags.cell('card.revealed')), run: reveal, el: '#reveal'},
      {id: 'study.play', label: 'Play pronunciation', when: flags.cell('player.visible'), run: play, el: '#play'},
      {id: 'study.row', label: 'Next row', when: flags.cell('words.focused'), run: () => { row = (row + 1) % WORDS.length; paint(); }, el: 'caption'},
    ];
    const winner = () => bindings.filter(b => holds(b.when)).sort((a, b) => compare(a.when, b.when))[0];
    for (const b of bindings) {
      offs.push(kb.bind({id: b.id, label: b.label, keys: ['Space'], when: b.when, run: () => {
        const rivals = bindings.filter(o => o !== b && holds(o.when)).map(o => chips(o.when)[0].label);
        say(`Space: ${b.label}, because “${chips(b.when)[0].label}”${rivals.length ? ` is more specific than “${rivals.join('”, “')}”` : ' is the only condition that holds'}.`);
        b.run();
      }}));
    }
    const badge = document.createElement('kbd');
    badge.textContent = kb.format('Space');
    const mark = () => { const w = winner(); if (w) $(w.el).append(badge); else badge.remove(); };
    $('#reveal').addEventListener('click', reveal, {signal});
    $('#play').addEventListener('click', play, {signal});
    $('#next').addEventListener('click', () => { card = (card + 1) % WORDS.length; flags.set('card.revealed', false); paint(); }, {signal});
    for (const b of bindings) offs.push(b.when.onDirty(mark)); // re-mark when any condition moves
    paint();
    mark();

    signal.addEventListener('abort', () => { offs.forEach(o => o()); flags.set('card.revealed', false); container.replaceChildren(); });
  });
};

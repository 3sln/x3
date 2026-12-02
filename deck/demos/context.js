import {adopt} from './adopt.js';
import {createContext} from '../../packages/ui/src/core/context.js';

// A table inside a shadow root (focus), a player you can scroll out of view (visibility) and a
// manual flag, all competing for Space. The most specific live binding wins.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    adopt(container);
    const ctx = createContext();
    container.innerHTML = `
      <style>
        .ctx{font-size:var(--x3-text-sm);display:grid;gap:10px}
        .ctx .scroller{height:110px;overflow:auto;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);padding:6px}
        .ctx .spacer{height:140px}
        .ctx .chips span{display:inline-block;margin:2px 4px 2px 0;padding:1px 8px;border-radius:99px;background:var(--x3-surface-3)}
        .ctx .chips .off{background:transparent;color:var(--x3-fg-subtle);text-decoration:line-through}
        .ctx output{font-weight:600}
      </style>
      <div class="ctx">
        <div id="table-host"></div>
        <div class="scroller"><div class="spacer">Scroll down to bring the player into view.</div>
          <div id="player" tabindex="-1">Player (visibility context)</div><div class="spacer"></div></div>
        <label><input type="checkbox" id="revealed"> Answer revealed (manual flag)</label>
        <label><input type="checkbox" id="surface"> Command surface open (freezes focus)</label>
        <div>Live: <span class="chips" id="live"></span></div>
        <div>Press Space with focus in the table, or click out. Space runs: <output id="win">none</output></div>
      </div>`;
    const q = s => container.querySelector(s);
    const root = q('#table-host').attachShadow({mode: 'open'});
    adopt(root);
    root.innerHTML = '<table style="border-collapse:collapse"><tr><td><input value="cell 1" style="width:90px"></td><td><input value="cell 2" style="width:90px"></td></tr></table>';
    const table = root.querySelector('table');

    ctx.define('card.revealed', {label: 'Answer is shown', not: 'Answer hidden'});
    const offs = [
      ctx.track(table, 'table', {labels: {focused: 'Table is focused'}}),
      ctx.track(q('#player'), 'player', {focus: false, visible: true, labels: {visible: 'Player on screen'}}),
    ];
    const bindings = [
      {name: 'Next row', when: 'table.focused'},
      {name: 'Show answer', when: '!card.revealed'},
      {name: 'Play pronunciation', when: 'player.visible'},
    ];
    const winner = () => bindings.filter(b => ctx.matches(b.when)).sort((a, b) => ctx.compare(a.when, b.when))[0]?.name ?? 'none';
    const render = () => {
      q('#live').replaceChildren(...bindings.flatMap(b => ctx.chips(b.when)).map(c => {
        const s = document.createElement('span');
        s.textContent = c.label;
        if (!c.live) s.className = 'off';
        return s;
      }));
      q('#win').textContent = winner();
    };
    let release = null;
    q('#revealed').addEventListener('change', e => ctx.set('card.revealed', e.target.checked), {signal});
    q('#surface').addEventListener('change', e => {
      release?.();
      release = e.target.checked ? ctx.freeze() : null;
    }, {signal});
    const unsub = ctx.subscribe(render);
    render();
    signal.addEventListener('abort', () => {
      unsub(); release?.(); offs.forEach(o => o());
      container.replaceChildren();
    });
  });
};

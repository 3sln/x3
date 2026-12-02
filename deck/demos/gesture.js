import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A podcast player with two custom bars, seek and volume, each built on ui.gesture.drag. A drag
// belongs to the bar it started on until the finger or button lifts; a tap jumps to that spot.
const LENGTH = 42 * 60;
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default driver => {
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .player{display:grid;gap:var(--x3-space-2);max-inline-size:30rem;padding:var(--x3-space-4);border-radius:var(--x3-radius-card);background:var(--x3-surface-1);border:1px solid var(--x3-line)}
        .player .row{display:flex;align-items:center;gap:var(--x3-space-3);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .bar{position:relative;flex:1;block-size:var(--x3-hit,44px);cursor:pointer}
        .bar::before,.bar i{content:'';position:absolute;inset-inline-start:0;inset-block:calc(50% - 3px);border-radius:3px;background:var(--x3-surface-3)}
        .bar::before{inset-inline-end:0}.bar i{background:var(--x3-accent-graphic);inline-size:var(--v)}
        .bar b{position:absolute;inset-block-start:calc(50% - 9px);inset-inline-start:calc(var(--v) - 9px);inline-size:18px;block-size:18px;border-radius:50%;background:var(--x3-accent-graphic)}
      </style>
      <div class="player"><strong>Episode 12: Designing for thumbs</strong>
        <div class="row"><span id="at">0:00</span><div class="bar" id="seek" role="slider" aria-label="Seek" tabindex="0"><i></i><b></b></div><span>${time(LENGTH)}</span></div>
        <div class="row"><x3ui-icon key="volume"></x3ui-icon><div class="bar" id="vol" role="slider" aria-label="Volume" tabindex="0" style="flex:0 1 10rem"><i></i><b></b></div></div></div>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Drag the seek bar, then wander off it (even across the volume bar) before letting go: it keeps following, and volume never moves.',
      'Press outside both bars and slide across them: neither reacts, because a bar only answers drags that start on it.',
      'Tap a bar to jump there. On touch (device toolbar), a sideways drag seeks and an upward one still scrolls the page.',
    ));
    const say = narrate();
    const values = {seek: 0.25, vol: 0.7};
    const set = (bar, v) => {
      values[bar.id] = v = Math.min(1, Math.max(0, v));
      bar.style.setProperty('--v', `${v * 100}%`);
      bar.setAttribute('aria-valuenow', Math.round(v * 100));
      if (bar.id === 'seek') container.querySelector('#at').textContent = time(v * LENGTH);
    };
    const at = (bar, e) => {
      const r = bar.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
      return getComputedStyle(bar).direction === 'rtl' ? 1 - f : f;
    };
    const name = bar => (bar.id === 'seek' ? 'The seek bar' : 'The volume bar');
    const wire = bar => ui.gesture.drag(bar, {
      axis: 'x',
      onStart: () => say(`${name(bar)} claimed the pointer: until it lifts, nothing else reacts to it and the page does not scroll.`),
      onMove: e => set(bar, at(bar, e)),
      onEnd: () => say(`Released${bar.id === 'seek' ? ` at ${time(values.seek * LENGTH)}` : ''}. The click that follows a drag is swallowed, so it does not also count as a tap.`),
      onTap: e => { set(bar, at(bar, e)); say(`A tap, not a drag: ${name(bar).toLowerCase()} jumped to that spot.`); },
    });
    const bars = [...container.querySelectorAll('.bar')];
    bars.forEach(b => set(b, values[b.id]));
    const offs = bars.map(wire);
    container.querySelector('.player').addEventListener('keydown', e => { // role=slider keys; Right is "more" except in RTL
      const dir = getComputedStyle(e.target).direction === 'rtl' ? -1 : 1;
      const step = {ArrowRight: dir, ArrowLeft: -dir, ArrowUp: 1, ArrowDown: -1}[e.key];
      if (!step || !e.target.matches('.bar')) return;
      e.preventDefault();
      set(e.target, values[e.target.id] + step * 0.05);
    }, {signal});
    signal.addEventListener('abort', () => { offs.forEach(off => off()); container.replaceChildren(); });
  });
};

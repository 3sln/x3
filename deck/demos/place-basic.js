import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A task list with a hand-built "due date" picker: a plain [popover] positioned with
// ui.place.track. This is what <x3ui-popover> does for you; build on place directly only for a
// floating element of your own.
const TASKS = ['Send the quarterly report', 'Book the venue', 'Review the icon set'];
const DAYS = ['Today', 'Tomorrow', 'Next week', 'No date'];

export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  driver.panel('Tasks', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .tasks{margin:0;padding:0;list-style:none;max-inline-size:30rem}
        .tasks li{display:flex;align-items:center;gap:var(--x3-space-3);min-block-size:var(--x3-row-h);border-block-end:1px solid var(--x3-line)}
        .tasks li span{flex:1}
        #p:popover-open{display:grid}#p{padding:var(--x3-space-1);min-inline-size:10rem;max-block-size:var(--x3-place-max-block)}
        #p button{justify-content:flex-start}
      </style>
      <ul class="tasks">${TASKS.map((t, i) => `<li><span>${t}</span><button class="x3-secondary" data-due popovertarget="p"${i ? '' : ' id="a"'}>No date</button></li>`).join('')}</ul>
      <div popover id="p" role="dialog" aria-label="Due date">${DAYS.map(d => `<button class="x3-quiet" value="${d}">${d}</button>`).join('')}</div>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Press a task\'s date button: the picker opens below it, lined up with its start edge (Placement in Properties changes the side).',
      'Scroll the page so the button sits near the bottom of the window, then open it again: it flips above to fit.',
      'Scroll with the picker open: it follows the button, and closes once the button leaves the window.',
    ));
    const say = narrate();
    const p = container.querySelector('#p');
    let anchor = null, stop = null, placement = 'bottom-start';

    const track = () => {
      stop?.();
      stop = ui.place.track(p, anchor, {placement, onPlace: r => say(r.flipped
        ? `Flipped to ${r.side}: there was not enough room on the preferred side.`
        : `Placed on the ${r.side}, inside the visible part of the window.`)});
    };
    // Each date button is a popovertarget invoker; a second row's button moves the open picker over.
    container.querySelector('.tasks').addEventListener('click', e => {
      const btn = e.target.closest?.('[data-due]');
      if (!btn) return;
      if (p.matches(':popover-open') && anchor !== btn) { e.preventDefault(); anchor = btn; track(); } else anchor = btn;
    }, {signal});
    p.addEventListener('toggle', e => {
      if (e.newState === 'open') { track(); p.querySelector('button').focus(); } else { stop?.(); stop = null; }
    }, {signal});
    p.addEventListener('click', e => {
      const v = e.target.closest?.('button')?.value;
      if (!v) return;
      anchor.textContent = v;
      p.hidePopover();
      anchor.focus();
    }, {signal});
    const sub = placement$.subscribe(v => { placement = v || 'bottom-start'; });
    signal.addEventListener('abort', () => {
      sub.unsubscribe(); stop?.();
      if (p.matches(':popover-open')) p.hidePopover();
      container.replaceChildren();
    });
  });
};

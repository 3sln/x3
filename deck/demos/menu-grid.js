import {fillMenu} from '@3sln/x3';
import {adopt} from './adopt.js';

// A message with reactions. React opens a grid menu of emoji (<x3-menu grid>); an emoji you already
// added is checked, and choosing it again takes it away. The chips under the message show the counts.
const EMOJI = ['👍', '❤️', '😂', '🎉', '😮', '😢', '👀', '🙏'];

export default driver => {
  driver.panel('Reactions', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>
        .msg{max-inline-size:28rem;padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)}
        .msg p{margin:0 0 var(--x3-space-2)}.msg .who{font-weight:var(--x3-weight-strong)}
        .row{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center}
        .row .chip{--x3-control-h:2rem;padding-inline:var(--x3-space-2);font-size:var(--x3-text-sm)}
      </style>
      <div class="msg"><p class="who">Sam</p><p>The new build is up. Try the reader on your phone?</p>
        <div class="row"><span class="chips row"></span>
          <button class="x3-quiet chip" popovertarget="emoji">React</button></div></div>
      <x3-menu id="emoji" grid label="React" placement="top-start"></x3-menu>`;
    const chips = container.querySelector('.chips'), menu = container.querySelector('#emoji');
    const counts = new Map([['🎉', 2]]), mine = new Set();
    const paint = () => {
      chips.replaceChildren(...[...counts].map(([e, n]) => {
        const b = container.ownerDocument.createElement('button');
        b.className = 'x3-secondary chip';
        b.setAttribute('aria-pressed', String(mine.has(e)));
        b.textContent = `${e} ${n}`;
        b.addEventListener('click', () => toggle(e));
        return b;
      }));
      fillMenu(menu, EMOJI.map(e => ({label: e, checked: mine.has(e), run: () => toggle(e)})));
    };
    const toggle = e => {
      const n = (counts.get(e) ?? 0) + (mine.has(e) ? -1 : 1);
      mine.has(e) ? mine.delete(e) : mine.add(e);
      n ? counts.set(e, n) : counts.delete(e);
      paint();
    };
    paint();
    signal.addEventListener('abort', () => { menu.hide(); container.replaceChildren(); });
  });
};

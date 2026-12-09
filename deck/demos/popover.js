import {adopt} from './adopt.js';

// An inbox with a Filters popover. Ticking a box filters the list behind it at once; the
// popover is anchored to its button on a wide screen and a bottom sheet on a phone.
const MAIL = [['Ana', 'Launch date moved to Friday', 'unread starred'], ['Ben', 'Lunch?', ''],
  ['Design team', 'New icons for the player', 'unread'], ['Chris', 'Invoice #2041', 'starred']];

export default driver => {
  const placement$ = driver.property('Placement', {type: 'text', defaultValue: 'bottom-start'});
  const presentation$ = driver.property('Presentation (auto, popover, sheet)', {type: 'text', defaultValue: 'auto'});
  driver.panel('Inbox', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>
        .inbox{max-inline-size:30rem;padding:var(--x3-space-3)}.inbox ul{margin:var(--x3-space-2) 0 0;padding:0;list-style:none}
        .inbox li{display:flex;gap:var(--x3-space-3);padding:var(--x3-space-2) 0}
        .inbox li b{min-inline-size:7rem;font-weight:var(--x3-weight-strong)}.inbox li:not(.unread) b{font-weight:var(--x3-weight-regular);color:var(--x3-fg-muted)}
        .inbox .empty{color:var(--x3-fg-muted);padding:var(--x3-space-2) 0}
        #filters form{display:grid;gap:var(--x3-space-2);padding:var(--x3-space-2);min-inline-size:13rem}
      </style>
      <div class="inbox"><button class="x3-secondary" id="filter" popovertarget="filters"><x3-icon key="filter"></x3-icon><span>Filters</span></button>
        <x3-popover id="filters" label="Filters"><form>
          <label><input type="checkbox" name="unread"> Unread</label><label><input type="checkbox" name="starred"> Starred</label></form></x3-popover>
        <ul>${MAIL.map(([from, subject, tags]) => `<li class="${tags}"><b>${from}</b><span>${subject}</span></li>`).join('')}</ul>
        <p class="empty" hidden>No messages match.</p></div>`;
    const $ = s => container.querySelector(s);
    const p = $('#filters'), form = p.querySelector('form'), btn = $('#filter');
    const apply = () => {
      const want = ['unread', 'starred'].filter(n => form.elements[n].checked);
      const rows = [...container.querySelectorAll('.inbox li')];
      for (const li of rows) li.hidden = !want.every(t => li.classList.contains(t));
      const shown = rows.filter(li => !li.hidden).length;
      $('.empty').hidden = shown > 0;
      btn.querySelector('span').textContent = want.length ? `Filters · ${shown}` : 'Filters';
    };
    form.addEventListener('change', apply, {signal});
    const subs = [
      placement$.subscribe(v => p.setAttribute('placement', v || 'bottom-start')),
      presentation$.subscribe(v => p.setAttribute('presentation', v || 'auto')),
    ];
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); p.hide(); container.replaceChildren(); });
  });
};

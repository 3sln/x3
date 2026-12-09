import {adopt} from './adopt.js';
import {commandSystem} from './command-system.js';
import {explain} from './explain.js';

// A mailbox you drive from the keyboard: J/K move, the sequences G I and G S switch folders, ? shows
// the shortcuts. Every binding has `when: flags.cell('mail.focused')`, so the keys only work while the mailbox
// has focus and never steal letters from the rest of the page.
const MAIL = {
  Inbox: ['Lunch on Friday?', 'Your invoice for November', 'Re: deck review notes', 'Build passed on main'],
  Sent: ['Draft of the release notes', 'Re: Lunch on Friday?'],
};
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {bindings, flags} = commandSystem(ui);
    const {steps, narrate} = explain(container);
    const k = c => `<kbd>${bindings.format(c)}</kbd>`;
    container.append(steps(
      `Click a message, then press ${k('j')} and ${k('k')} to move through the list.`,
      `Press ${k('g')} and pause: a hint lists what can follow. Finish with ${k('s')} for Sent or ${k('i')} for Inbox, or press <kbd>Esc</kbd> to cancel.`,
      `Press ${k('?')} to see every shortcut, written for your platform.`,
      `Click outside the mailbox and press ${k('j')}: nothing happens there.`,
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .mail{display:grid;gap:var(--x3-space-2);max-inline-size:32rem;padding:var(--x3-space-2);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .mail:focus-within{border-color:var(--x3-focus)}
        .mail h4{margin:0;font-size:var(--x3-text-sm)}
        .mail ul{list-style:none;margin:0;padding:0}
        .mail li{padding:var(--x3-space-1) var(--x3-space-2);border-radius:var(--x3-radius-1);cursor:default}
        .mail li[aria-selected=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
        .mail .hint{margin:0;font-size:var(--x3-text-sm);color:var(--x3-fg-muted);min-block-size:1.5em}
        .mail dl{display:grid;grid-template-columns:auto 1fr;gap:var(--x3-space-1) var(--x3-space-3);margin:0;font-size:var(--x3-text-sm)}
        .mail dd{margin:0}
      </style>
      <div class="mail"><h4></h4><ul role="listbox" tabindex="0" aria-label="Mailbox"></ul><p class="hint"></p><dl hidden></dl></div>`;
    container.append(app);
    const say = narrate();
    const box = app.querySelector('.mail'), list = box.querySelector('ul'), hint = box.querySelector('.hint'), help = box.querySelector('dl');
    hint.setAttribute('role', 'status'); // what can follow a pending key is announced
    let folder = 'Inbox', at = 0;
    const paint = () => {
      box.querySelector('h4').textContent = folder;
      list.replaceChildren(...MAIL[folder].map((subject, i) => {
        const li = document.createElement('li');
        li.textContent = subject;
        li.id = `mail-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === at));
        li.addEventListener('click', () => { at = i; paint(); list.focus(); });
        return li;
      }));
      list.setAttribute('aria-activedescendant', `mail-${at}`); // J and K move the current option: assistive tech follows it
    };
    const move = d => { at = Math.max(0, Math.min(MAIL[folder].length - 1, at + d)); paint(); };
    const go = f => { folder = f; at = 0; paint(); say(`A sequence: ${bindings.format(f === 'Inbox' ? 'g i' : 'g s')} opened ${f}.`); };

    const stop = flags.track(box, 'mail', {labels: {focused: 'Mailbox is focused'}});
    const bind = (id, label, combo, run) => bindings.bind({id, label, group: 'Mail', keys: [combo], when: flags.cell('mail.focused'), run});
    const offs = [
      bind('mail.next', 'Next message', 'j', () => move(1)),
      bind('mail.prev', 'Previous message', 'k', () => move(-1)),
      bind('mail.inbox', 'Go to Inbox', 'g i', () => go('Inbox')),
      bind('mail.sent', 'Go to Sent', 'g s', () => go('Sent')),
      bind('mail.help', 'Show shortcuts', '?', () => {
        help.hidden = !help.hidden;
        if (!help.hidden) say('This list is read from the key registry, so it always matches the keys that actually work.');
      }),
    ];
    help.innerHTML = bindings.list().filter(b => b.group === 'Mail').map(b => `<dt><kbd>${b.display[0]}</kbd></dt><dd>${b.label}</dd>`).join('');

    // While a sequence waits for its next key, `pending` lists what can follow.
    bindings.addEventListener('pending', ({detail: d}) => {
      hint.textContent = !d ? '' : d.deadEnd ? `Nothing follows ${bindings.format(d.prefix)}.`
        : `${bindings.format(d.prefix)} …  ${d.candidates.map(c => `${bindings.format(c.next)} ${c.label}`).join(' · ')}`;
    }, {signal});
    box.addEventListener('focusout', () => setTimeout(() => {
      if (!box.matches(':focus-within')) say('The mailbox lost focus, so its shortcuts are off: the letters are free for the rest of the page.');
    }), {signal});
    paint();

    signal.addEventListener('abort', () => { offs.forEach(o => o()); stop(); container.replaceChildren(); });
  });
};

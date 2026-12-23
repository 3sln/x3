import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as toast from '@3sln/x3/toast';
import {install as installStatus, status} from '@3sln/x3/status';

// An inbox that waits on a live connection. Connecting shows a spinner in place of the list (only after a short
// wait); offline keeps the list and says so in a toast with Retry; open in another tab replaces the list with
// "Use here", a command, so the palette and the nook can run it too.
const MAIL = ['Mira: Draft for Friday', 'Billing: Your invoice for May', 'Jon: Re: offsite dates'];
export default driver => {
  driver.panel('Inbox', (container, signal) => {
    const ui = adopt(container), toaster = toast.install(ui), {hint} = explain(container);
    installStatus(ui);
    adopt(container, status);
    container.append(hint('Pick a connection state to see what the inbox shows.'));
    const app = document.createElement('div');
    app.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:30rem';
    app.innerHTML = `
      <label style="display:flex;gap:var(--x3-space-2);align-items:center;font-size:var(--x3-text-sm)">Connection
        <select><option value="live">Live</option><option value="connecting">Connecting</option>
          <option value="offline">Offline</option><option value="away">Open in another tab</option></select></label>
      <section aria-label="Inbox" style="border:1px solid var(--x3-line);border-radius:var(--x3-radius-card)"></section>
      <p class="x3-sr-only" role="status"></p>`;
    container.append(app);
    const pick = app.querySelector('select'), box = app.querySelector('section'), say = app.querySelector('[role=status]');
    let timer = 0, later = 0, dismiss = null;
    const list = () => `<ul style="padding:var(--x3-space-2) var(--x3-space-4)">${MAIL.map(m => `<li style="padding-block:var(--x3-space-2)">${m}</li>`).join('')}</ul>`;
    const reconnect = () => { show('connecting'); later = setTimeout(() => show('live'), 1500); };
    function show(state) {
      clearTimeout(timer);
      say.textContent = state === 'away' ? 'Open in another tab' : '';
      dismiss?.();
      dismiss = null;
      pick.value = state;
      if (state === 'live') box.innerHTML = list();
      if (state === 'connecting') { // a quick connection never flashes the spinner
        box.innerHTML = '';
        timer = setTimeout(() => {
          box.innerHTML = '<div class="x3-state"><span class="x3-spinner" aria-hidden="true"></span><strong>Connecting…</strong></div>';
          say.textContent = 'Connecting…';
        }, 500);
      }
      if (state === 'offline') {
        box.innerHTML = list();
        dismiss = toaster.show('You’re offline. We’ll retry when you’re back.', {timeout: 0, action: {label: 'Retry', run: reconnect}});
      }
      if (state === 'away') {
        box.innerHTML = `<div class="x3-state"><x3-icon key="warning"></x3-icon><strong>Open in another tab</strong>
          <p>Your inbox is open in another tab. Use it here instead?</p><div><button class="x3-primary" data-command="inbox.useHere">Use here</button></div></div>`;
      }
    }
    const off = ui.commands.register({name: 'inbox.useHere', label: 'Use here', run: reconnect});
    pick.addEventListener('change', () => { clearTimeout(later); show(pick.value); }, {signal});
    show('live');
    signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(later); toaster.clear(); off(); container.replaceChildren(); });
  });
};

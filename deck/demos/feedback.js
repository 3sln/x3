import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as feedback from '@3sln/x3/feedback';
import * as toastDrv from '@3sln/x3/toast';
import {storeShared, inboxName} from '@3sln/x3/feedback/share';

// A small notes app with "Report a problem": the form's submit hook receives the report and the demo prints it.
// Nothing is sent anywhere. "Simulate a shared screenshot" does what the service worker and the page do when someone
// shares a screenshot to the installed app on Android: it writes to the share inbox, then drains it into the draft.
export default driver => {
  driver.panel('Notes', (container, signal) => {
    const ui = adopt(container);
    const {hint} = explain(container);
    container.append(hint('Nothing is sent: the report that <code>submit</code> receives shows below the notes.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .fb{display:grid;gap:var(--x3-space-4);max-inline-size:36rem}
        .fb ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-3)}
        .fb .row{display:flex;gap:var(--x3-space-3);align-items:center;flex-wrap:wrap}
        .fb label{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
        .fb pre{margin:0;padding:var(--x3-space-3);background:var(--x3-surface-2);border-radius:var(--x3-radius-2);font-size:var(--x3-text-xs);white-space:pre-wrap;overflow-wrap:anywhere}
      </style>
      <div class="fb">
        <ul aria-label="Notes"><li>Buy oat milk and coffee filters</li><li>Call the plumber about the sink</li><li>Book train tickets for Friday</li></ul>
        <div class="row"><button class="x3-secondary" id="open">Report a problem</button>
          <button class="x3-quiet" id="share">Simulate a shared screenshot</button>
          <label><input type="checkbox" id="down"> Network down</label></div>
        <pre id="report" hidden aria-label="The report that submit received"></pre>
      </div>`;
    container.append(app);
    const $ = s => app.querySelector(s);
    const show = r => JSON.stringify(r, (k, v) => (v instanceof Blob ? {name: v.name, type: v.type, size: v.size} : v), 2);
    const toast = toastDrv.install(ui);
    const fb = feedback.install(ui, {
      toast,
      notice: {text: 'Your message and attachments go to the Notes team, with this page\'s address and title.', version: 1},
      types: [{value: 'bug', label: 'Bug', placeholder: 'What happened?'}, {value: 'idea', label: 'Idea', placeholder: 'What would make this better?'}, {value: 'other', label: 'Other'}],
      submit: async (report, {signal: s}) => {
        await new Promise(r => setTimeout(r, 600));
        if (s.aborted) return;
        if ($('#down').checked) throw new Error('The network is down');
        $('#report').hidden = false;
        $('#report').textContent = show(report);
      },
    });
    $('#open').addEventListener('click', e => fb.open({anchor: e.currentTarget}), {signal});
    $('#share').addEventListener('click', async () => {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d'); g.fillStyle = '#4a6fa5'; g.fillRect(0, 0, 160, 90); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText('Shared screenshot', 14, 50);
      const blob = await new Promise(r => c.toBlob(r));
      await storeShared(indexedDB, inboxName(ui.app), [new File([blob], `Screenshot-${Date.now() % 10000}.png`, {type: 'image/png'})]);
      await fb.drainShared(); // what the page does when it opens with ?x3-feedback=shared
    }, {signal});
    signal.addEventListener('abort', () => { fb.dispose(); toast.clear(); container.replaceChildren(); });
  });
};

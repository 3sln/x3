import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as feedback from '@3sln/x3/feedback';
import * as toastDrv from '@3sln/x3/toast';
import {storeShared, inboxName} from '@3sln/x3/feedback/share';

// A small notes app with "Report a problem": the form's submit hook receives the report and the demo prints it.
// Nothing is sent anywhere.
export default driver => {
  driver.panel('Notes', (container, signal) => {
    const ui = adopt(container);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>Report a problem</b>: the composer opens under the button (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> opens it at the top of the window). Pick a kind if you like and write a message; <kbd>Enter</kbd> starts a new line.',
      'Press <b>+</b> for <b>Capture app view</b> (desktop Chrome or Edge: choose <i>this tab</i> in the browser’s chooser), <b>File</b> (on a phone, <b>Photo</b>). During a capture the composer steps aside and a small toolbar stays over the app: press <b>Capture</b> for each shot, open the count to review or remove, then <b>Done</b>.',
      'Send with the arrow, or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>. The first time, the app\'s notice asks you to agree; after that it never asks again. The report appears below, with the notice you agreed to in its context. <b>Forget the notice</b> asks again on the next send.',
      'Press <b>Simulate a share</b>: it puts a picture in the app\'s share inbox, as the service worker does when someone shares a screenshot to an installed app on Android, then the composer opens with the picture attached to your draft. This is a simulation: nothing was shared from a phone.',
      'Tick <b>Pretend the network is down</b> and send: the error appears above the box and your draft stays.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .fb{display:grid;gap:var(--x3-space-3);max-inline-size:36rem}
        .fb ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .fb li{padding:var(--x3-space-2) var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .fb .row{display:flex;gap:var(--x3-space-3);align-items:center;flex-wrap:wrap}
        .fb pre{margin:0;padding:var(--x3-space-3);background:var(--x3-surface-2);border-radius:var(--x3-radius-2);font-size:var(--x3-text-xs);white-space:pre-wrap;overflow-wrap:anywhere}
      </style>
      <div class="fb">
        <ul aria-label="Notes"><li>Buy oat milk and coffee filters</li><li>Call the plumber about the sink</li><li>Book train tickets for Friday</li></ul>
        <div class="row"><button class="x3-secondary" id="open">Report a problem</button>
          <button class="x3-secondary" id="share">Simulate a share</button>
          <button class="x3-quiet" id="forget">Forget the notice</button>
          <label><input type="checkbox" id="down"> Pretend the network is down</label></div>
        <p id="got" hidden>The app received this report. Nothing was sent anywhere.</p>
        <pre id="report" hidden aria-label="The report that submit received"></pre>
      </div>`;
    container.append(app);
    const say = narrate(), $ = s => app.querySelector(s);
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
        $('#got').hidden = $('#report').hidden = false;
        $('#report').textContent = show(report);
        say(`submit received ${report.attachments.length} attachment${report.attachments.length === 1 ? '' : 's'}; the app decides where the report goes.`);
      },
    });
    $('#open').addEventListener('click', e => fb.open({anchor: e.currentTarget}), {signal});
    $('#forget').addEventListener('click', async () => {
      const id = 'ack.feedback.notice'; // the acceptance, an unlisted preference in the default store
      await (ui.prefs.storeOf(id) ?? ui.prefs.stores[ui.prefs.scope]).set(id, undefined);
      say('The notice will ask again on the next send.');
    }, {signal});
    $('#share').addEventListener('click', async () => {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d'); g.fillStyle = '#4a6fa5'; g.fillRect(0, 0, 160, 90); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText('Shared screenshot', 14, 50);
      const blob = await new Promise(r => c.toBlob(r));
      await storeShared(indexedDB, inboxName(ui.app), [new File([blob], `Screenshot-${Date.now() % 10000}.png`, {type: 'image/png'})]);
      const r = await fb.drainShared(); // what the page does when it opens with ?x3-feedback=shared
      say(`Simulated share: ${r.added} picture added to the draft.`);
    }, {signal});
    signal.addEventListener('abort', () => { fb.dispose(); toast.clear(); container.replaceChildren(); });
  });
};
